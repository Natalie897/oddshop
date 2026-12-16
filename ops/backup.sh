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

compose() {
    docker compose \
        --project-name oddshop-production \
        --env-file .env.production \
        -f compose.production.yaml \
        -f compose.release.yaml \
        "$@"
}

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup="backups/daily-${timestamp}.dump"
tmp="${backup}.tmp"

trap 'rm -f -- "$tmp"' EXIT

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
