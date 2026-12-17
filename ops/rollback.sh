#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

cd "$(dirname "${BASH_SOURCE[0]}")/.."

trap 'echo "Rollback failed. Inspect logs and pending release before retrying." >&2' ERR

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

if [[ -e .deploy-state/pending-release || -e .deploy-state/rollback-origin || -e .deploy-state/deploy-origin ]]; then
    echo "An unfinished deployment exists."
    echo "Use ops/recover.sh instead."
    exit 1
fi

for file in current-release previous-release; do
    if [[ ! -s ".deploy-state/$file" ]]; then
        echo "Missing release state: $file"
        exit 1
    fi
done

current="$(cat .deploy-state/current-release)"
previous="$(cat .deploy-state/previous-release)"

for sha in "$current" "$previous"; do
    if [[ ! "$sha" =~ ^[a-f0-9]{40}$ ]]; then
        echo "Invalid release SHA"
        exit 1
    fi

    git cat-file -e "${sha}^{commit}"
done

if [[ "$current" == "$previous" ]]; then
    echo "Release versions are identical"
    exit 1
fi

echo "[1/6] Checking migration compatibility"

if ! git diff --quiet "$previous" "$current" -- backend/prisma backend/prisma.config.ts; then
    echo "Prisma schema or migrations differ."
    echo "Automatic rollback is blocked."
    exit 1
fi

export RELEASE_SHA="$previous"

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

echo "Current release: $current"
echo "Rollback target: $previous"

echo "[2/6] Validating configuration"
compose config --quiet

echo "[3/6] Pulling previous images"
compose pull backend frontend

echo "[4/6] Checking database migrations"

compose pull migration

compose run --rm --no-deps -T --pull never migration \
    npx --no-install prisma migrate status

echo "[5/6] Restoring application version"

printf '%s\n%s\n' "$current" "$previous" \
    > .deploy-state/rollback-origin.tmp

mv .deploy-state/rollback-origin.tmp \
   .deploy-state/rollback-origin

printf '%s\n' "$previous" \
    > .deploy-state/pending-release.tmp

mv .deploy-state/pending-release.tmp \
   .deploy-state/pending-release

compose stop frontend backend

compose up -d --no-deps --no-build --pull never \
    --wait --wait-timeout 180 backend

compose up -d --no-deps --no-build --pull never \
    --wait --wait-timeout 120 frontend

echo "[6/6] Checking application health"

domain="$(compose exec -T frontend printenv SITE_ADDRESS)"

echo "Checking public HTTPS endpoint"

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

compose exec -T backend node -e \
    "fetch('http://127.0.0.1:3001/api/health',{signal:AbortSignal.timeout(10000),redirect:'error'}).then(async r=>process.exit(r.status===200&&(await r.json()).status==='ok'?0:1)).catch(()=>process.exit(1))"

printf '%s\n' "$previous" \
    > .deploy-state/current-release.tmp

printf '%s\n' "$current" \
    > .deploy-state/previous-release.tmp

mv .deploy-state/current-release.tmp \
   .deploy-state/current-release

mv .deploy-state/previous-release.tmp \
   .deploy-state/previous-release

compose ps

rm -f .deploy-state/pending-release
rm -f .deploy-state/rollback-origin

echo "ROLLBACK SUCCESSFUL: $previous"
