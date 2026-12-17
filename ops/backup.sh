#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

cd "$(dirname "${BASH_SOURCE[0]}")/.."

mkdir -p backups .deploy-state

exec 9>.deploy-state/deploy.lock
flock -w 300 9 || {
    echo "Could not acquire deployment lock" >&2
    exit 1
}

if [[ ! -f .env.production ]]; then
    echo "Missing production environment" >&2
    exit 1
fi

if [[ -e .deploy-state/pending-release || -e .deploy-state/rollback-origin || -e .deploy-state/deploy-origin ]]; then
    echo "Unfinished deployment or rollback detected" >&2
    exit 1
fi

if [[ ! -f .deploy-state/current-release ]]; then
    echo "No deployed release found" >&2
    exit 1
fi

export RELEASE_SHA
RELEASE_SHA="$(cat .deploy-state/current-release)"

if [[ ! "$RELEASE_SHA" =~ ^[a-f0-9]{40}$ ]]; then
    echo "Invalid release SHA" >&2
    exit 1
fi

release_config="$(mktemp -d)"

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


timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup="backups/daily-${timestamp}.dump"
tmp="${backup}.tmp"

trap 'rm -f -- "$tmp"; rm -rf -- "$release_config"' EXIT

echo "Creating PostgreSQL backup"

compose exec -T db \
    pg_dump -U oddshop -d oddshop -Fc > "$tmp"

test -s "$tmp"

compose exec -T db \
    pg_restore --list < "$tmp" > /dev/null

mv "$tmp" "$backup"

sha256sum "$backup" > "${backup}.sha256"

echo "Verifying backup checksum"

sha256sum --check "${backup}.sha256"

echo "Removing expired daily backups"

while IFS= read -r -d '' old_backup; do
    rm -f -- "$old_backup" "${old_backup}.sha256"
done < <(
    find backups -maxdepth 1 -type f \
        -name 'daily-*.dump' \
        -mmin +20160 -print0
)

echo "BACKUP SUCCESSFUL: $backup"
du -h "$backup"
