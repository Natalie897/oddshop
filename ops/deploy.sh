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

compose() {
    docker compose \
        --project-name oddshop-production \
        --env-file .env.production \
        -f compose.production.yaml \
        -f compose.release.yaml \
        "$@"
}

if [[ -e .deploy-state/pending-release ]]; then
    echo "An unfinished deployment exists."
    echo "Recover the previous working release first."
    exit 1
fi

git cat-file -e "${RELEASE_SHA}^{commit}"

if [[ -n "$(git status --porcelain)" ]]; then
    echo "Server working tree is not clean"
    exit 1
fi

echo "Switching Git release under deployment lock"

git checkout --detach "$RELEASE_SHA"


echo "[1/8] Validating configuration"
compose config --quiet

echo "[2/8] Pulling release images"
compose pull backend migration frontend

printf '%s\n' "$RELEASE_SHA" \
    > .deploy-state/pending-release.tmp

mv .deploy-state/pending-release.tmp \
   .deploy-state/pending-release

echo "[3/8] Starting database"
compose up -d --wait --wait-timeout 120 db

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
compose run --rm --no-deps --pull never migration

echo "[7/8] Starting new release"
compose up -d --no-deps --no-build --pull never \
    --wait --wait-timeout 180 backend

compose up -d --no-deps --no-build --pull never \
    --wait --wait-timeout 120 frontend

echo "[8/8] Checking backend health"

domain="$(compose exec -T frontend printenv SITE_ADDRESS)"

echo "Checking public HTTPS endpoint"

curl --fail --silent --show-error \
    --retry 10 --retry-all-errors \
    --retry-delay 3 --max-time 10 \
    "https://${domain}/api/health" > /dev/null

compose exec -T backend node -e \
    "fetch('http://127.0.0.1:3001/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

if [[ -f .deploy-state/current-release ]] && [[ "$(cat .deploy-state/current-release)" != "$RELEASE_SHA" ]]; then
    cp .deploy-state/current-release \
       .deploy-state/previous-release
fi

printf '%s\n' "$RELEASE_SHA" \
    > .deploy-state/current-release.tmp

mv .deploy-state/current-release.tmp \
   .deploy-state/current-release

compose ps

rm -f .deploy-state/pending-release

echo "DEPLOYMENT SUCCESSFUL: $RELEASE_SHA"
