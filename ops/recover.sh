#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

cd "$(dirname "${BASH_SOURCE[0]}")/.."

trap 'echo "Recovery failed. Pending release retained." >&2' ERR

if [[ ! -f .env.production ]]; then
    echo "Missing production environment"
    exit 1
fi

mkdir -p .deploy-state

exec 9>.deploy-state/deploy.lock
flock -n 9 || {
    echo "Another deployment is running"
    exit 1
}

if [[ ! -e .deploy-state/pending-release && ! -e .deploy-state/rollback-origin && ! -e .deploy-state/deploy-origin ]]; then
    echo "No unfinished deployment"
    exit 1
fi

if [[ ! -s .deploy-state/current-release ]]; then
    echo "No previous working release."
    echo "First deployment requires manual recovery."
    exit 1
fi

rollback_recovery=0
deploy_recovery=0

if [[ -e .deploy-state/deploy-origin && -e .deploy-state/rollback-origin ]]; then
    echo "Conflicting recovery journals"
    exit 1
fi

if [[ -e .deploy-state/deploy-origin ]]; then
    mapfile -t origin < .deploy-state/deploy-origin

    if [[ "${#origin[@]}" -ne 3 ]]; then
        echo "Invalid deployment journal"
        exit 1
    fi

    current="${origin[0]}"
    original_previous="${origin[1]}"
    pending="${origin[2]}"
    deploy_recovery=1

    if [[ -n "$original_previous" ]]; then
        [[ "$original_previous" =~ ^[a-f0-9]{40}$ ]]
        git cat-file -e "${original_previous}^{commit}"
    fi

    if [[ -e .deploy-state/pending-release ]]; then
        test "$(cat .deploy-state/pending-release)" = "$pending"
    fi

elif [[ -e .deploy-state/rollback-origin ]]; then
    mapfile -t origin < .deploy-state/rollback-origin

    if [[ "${#origin[@]}" -ne 2 ]]; then
        echo "Invalid rollback journal"
        exit 1
    fi

    current="${origin[0]}"
    pending="${origin[1]}"
    rollback_recovery=1

    if [[ -e .deploy-state/pending-release ]]; then
        test "$(cat .deploy-state/pending-release)" = "$pending"
    fi
else
    echo "Legacy pending state requires manual recovery"
    exit 1
fi

for sha in "$current" "$pending"; do
    if [[ ! "$sha" =~ ^[a-f0-9]{40}$ ]]; then
        echo "Invalid release SHA"
        exit 1
    fi

    git cat-file -e "${sha}^{commit}"
done

echo "[1/6] Checking migration compatibility"

if ! git diff --quiet "$current" "$pending" -- backend/prisma backend/prisma.config.ts; then
    echo "Prisma configuration or schema differs."
    echo "Automatic recovery is blocked."
    exit 1
fi

export RELEASE_SHA="$current"

release_config="$PWD/.deploy-state/releases/$RELEASE_SHA"
mkdir -p "$release_config"


git show "${RELEASE_SHA}:compose.production.yaml" \
    > "$release_config/compose.production.yaml"

git show "${RELEASE_SHA}:compose.release.yaml" \
    > "$release_config/compose.release.yaml"

compose() {
    docker compose \
        --project-name oddshop-production \
        --project-directory "$PWD" \
        --env-file "$PWD/.env.production" \
        -f "$release_config/compose.production.yaml" \
        -f "$release_config/compose.release.yaml" \
        "$@"
}

echo "Unfinished release: $pending"
echo "Recovery target: $current"

echo "[2/6] Validating configuration"
compose config --quiet

echo "[3/6] Pulling working release"
compose pull backend frontend migration

echo "[4/6] Checking database migrations"

compose run --rm --no-deps -T --pull never migration \
    npx --no-install prisma migrate status

echo "[5/6] Restoring working application"

compose stop frontend backend

compose up -d --no-deps --no-build --pull never \
    --wait --wait-timeout 180 backend

compose up -d --no-deps --no-build --pull never \
    --wait --wait-timeout 120 frontend

echo "[6/6] Checking application health"

compose exec -T backend node -e \
    "fetch('http://127.0.0.1:3001/api/health',{signal:AbortSignal.timeout(10000),redirect:'error'}).then(async r=>process.exit(r.status===200&&(await r.json()).status==='ok'?0:1)).catch(()=>process.exit(1))"

domain="$(compose exec -T frontend printenv SITE_ADDRESS)"

response="$(curl --fail --silent --show-error \
    --proto '=https' \
    --connect-timeout 5 \
    --retry 10 --retry-all-errors \
    --retry-delay 3 --max-time 10 \
    --write-out '\n%{http_code}' \
    "https://${domain}/api/health")"

http_code="${response##*$'\n'}"
test "$http_code" = 200
response="${response%$'\n'*}"

printf '%s' "$response" | python3 -c '
import json
import sys

data = json.load(sys.stdin)

if not isinstance(data, dict) or data.get("status") != "ok":
    raise SystemExit("Unexpected public API health response")
'

compose ps

if (( rollback_recovery == 1 )); then
    printf '%s\n' "$current" \
        > .deploy-state/current-release.tmp

    printf '%s\n' "$pending" \
        > .deploy-state/previous-release.tmp

    mv .deploy-state/current-release.tmp \
       .deploy-state/current-release

    mv .deploy-state/previous-release.tmp \
       .deploy-state/previous-release

fi

if (( deploy_recovery == 1 )); then
    printf '%s\n' "$current" \
        > .deploy-state/current-release.tmp

    mv .deploy-state/current-release.tmp \
       .deploy-state/current-release

    if [[ -n "$original_previous" ]]; then
        printf '%s\n' "$original_previous" \
            > .deploy-state/previous-release.tmp

        mv .deploy-state/previous-release.tmp \
           .deploy-state/previous-release
    else
        rm -f .deploy-state/previous-release
    fi
fi

rm -f .deploy-state/pending-release

if (( deploy_recovery == 1 )); then
    rm -f .deploy-state/deploy-origin
fi

if (( rollback_recovery == 1 )); then
    rm -f .deploy-state/rollback-origin
fi

echo "RECOVERY SUCCESSFUL: $current"
