#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

cd "$(dirname "${BASH_SOURCE[0]}")/.."

trap 'echo "Deployment failed. Inspect logs before retrying." >&2' ERR

if [[ $# -ne 1 || ! "$1" =~ ^[a-f0-9]{40}$ ]]; then
    echo "Usage: bash ops/deploy.sh <commit-sha>"
    exit 1
fi

export RELEASE_SHA="$1"

if [[ ! -f .env.production ]]; then
    echo "Missing .env.production"
    exit 1
fi

mkdir -p .deploy-state backups

exec 9>.deploy-state/deploy.lock
flock -n 9 || {
    echo "Another deployment is running"
    exit 1
}



if [[ -e .deploy-state/pending-release || -e .deploy-state/rollback-origin || -e .deploy-state/deploy-origin ]]; then
    echo "An unfinished deployment exists."
    echo "Recover the previous working release first."
    exit 1
fi

git cat-file -e "${RELEASE_SHA}^{commit}"

if [[ -n "$(git status --porcelain)" ]]; then
    echo "Server working tree is not clean"
    exit 1
fi

if [[ ! -s .deploy-state/current-release ]]; then
    echo "Initial deployment requires manual bootstrap"
    exit 1
fi

current="$(cat .deploy-state/current-release)"
previous=""

if [[ -f .deploy-state/previous-release ]]; then
    previous="$(cat .deploy-state/previous-release)"
fi

[[ "$current" =~ ^[a-f0-9]{40}$ ]]
git cat-file -e "${current}^{commit}"

if [[ -n "$previous" ]]; then
    [[ "$previous" =~ ^[a-f0-9]{40}$ ]]
    git cat-file -e "${previous}^{commit}"
fi

if [[ "$current" == "$RELEASE_SHA" ]]; then
    echo "Requested release is already deployed"
    exit 0
fi

if ! git diff --quiet "$current" "$RELEASE_SHA" -- \
    compose.production.yaml compose.release.yaml; then
    echo "Compose changes require manual deployment review"
    exit 1
fi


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


echo "[1/8] Validating configuration"
compose config --quiet

echo "[2/8] Pulling release images"
compose pull backend migration frontend

echo "Checking existing production database"
compose exec -T db pg_isready -U oddshop -d oddshop

printf '%s\n%s\n%s\n' "$current" "$previous" "$RELEASE_SHA" \
    > .deploy-state/deploy-origin.tmp

mv .deploy-state/deploy-origin.tmp \
   .deploy-state/deploy-origin

printf '%s\n' "$RELEASE_SHA" \
    > .deploy-state/pending-release.tmp

mv .deploy-state/pending-release.tmp \
   .deploy-state/pending-release

echo "[3/8] Verifying existing database"
compose exec -T db pg_isready -U oddshop -d oddshop

echo "[4/8] Stopping application traffic"
compose stop frontend backend

echo "[5/8] Creating database backup"

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup="backups/oddshop-${timestamp}.dump"

compose exec -T db \
    pg_dump -U oddshop -d oddshop -Fc \
    > "${backup}.tmp"

test -s "${backup}.tmp"

compose exec -T db \
    pg_restore --list \
    < "${backup}.tmp" > /dev/null

mv "${backup}.tmp" "$backup"

echo "Backup saved: $backup"

echo "[6/8] Applying migrations"
compose run --rm --no-deps -T --pull never migration < /dev/null

echo "[7/8] Starting new release"
compose up -d --no-deps --no-build --pull never \
    --wait --wait-timeout 180 backend

compose up -d --no-deps --no-build --pull never \
    --wait --wait-timeout 120 frontend

echo "[8/8] Checking backend health"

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

printf '%s\n' "$current" \
    > .deploy-state/previous-release.tmp

mv .deploy-state/previous-release.tmp \
   .deploy-state/previous-release

printf '%s\n' "$RELEASE_SHA" \
    > .deploy-state/current-release.tmp

mv .deploy-state/current-release.tmp \
   .deploy-state/current-release

compose ps

rm -f .deploy-state/pending-release
rm -f .deploy-state/deploy-origin

echo "DEPLOYMENT SUCCESSFUL: $RELEASE_SHA"
