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

if [[ ! -s .deploy-state/pending-release ]]; then
    echo "No unfinished deployment"
    exit 1
fi

if [[ ! -s .deploy-state/current-release ]]; then
    echo "No previous working release."
    echo "First deployment requires manual recovery."
    exit 1
fi

current="$(cat .deploy-state/current-release)"
pending="$(cat .deploy-state/pending-release)"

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

compose() {
    docker compose \
        --project-name oddshop-production \
        --env-file .env.production \
        -f compose.production.yaml \
        -f compose.release.yaml \
        "$@"
}

echo "Unfinished release: $pending"
echo "Recovery target: $current"

echo "[2/6] Validating configuration"
compose config --quiet

echo "[3/6] Pulling working release"
compose pull backend frontend migration

echo "[4/6] Checking database migrations"

compose run --rm --no-deps --pull never migration \
    npx --no-install prisma migrate status

echo "[5/6] Restoring working application"

compose stop frontend backend

compose up -d --no-deps --no-build --pull never \
    --wait --wait-timeout 180 backend

compose up -d --no-deps --no-build --pull never \
    --wait --wait-timeout 120 frontend

echo "[6/6] Checking application health"

compose exec -T backend node -e \
    "fetch('http://127.0.0.1:3001/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

domain="$(compose exec -T frontend printenv SITE_ADDRESS)"

curl --fail --silent --show-error \
    --retry 10 --retry-all-errors \
    --retry-delay 3 --max-time 10 \
    "https://${domain}/api/health" > /dev/null

compose ps

rm -f .deploy-state/pending-release

echo "RECOVERY SUCCESSFUL: $current"
