#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

cd "$(dirname "${BASH_SOURCE[0]}")/.."

config="$HOME/.config/oddshop-backup"
remote="beget:3ba62eea114a-oddshop-backups/production/postgresql"

mkdir -p .deploy-state

exec 9>.deploy-state/deploy.lock
flock -w 300 9

if [[ -e .deploy-state/pending-release || -e .deploy-state/rollback-origin || -e .deploy-state/deploy-origin ]]; then
    echo "Unfinished deployment detected" >&2
    exit 1
fi

test -s "$config/recipient.txt"
test -s "$config/rclone.conf"

rclone_cmd() {
    rclone "$@" \
        --config "$config/rclone.conf" \
        --s3-no-check-bucket \
        --contimeout 15s \
        --timeout 120s \
        --retries 3
}

echo "===== SELECTING DAILY BACKUP ====="

backup="$(find backups -maxdepth 1 \
    -type f \
    -name 'daily-*.dump' \
    -size +0c \
    -mmin -1560 \
    -printf '%p\n' | sort | tail -n 1)"

if [[ -z "$backup" ]]; then
    echo "No recent daily backup found" >&2
    exit 1
fi

test -s "${backup}.sha256"

sha256sum --check "${backup}.sha256"

name="$(basename "$backup")"

if [[ ! "$name" =~ ^daily-[0-9]{8}T[0-9]{6}Z\.dump$ ]]; then
    echo "Unexpected backup filename" >&2
    exit 1
fi

workdir="$(mktemp -d)"
trap 'rm -rf -- "$workdir"' EXIT

unique="$(cat /proc/sys/kernel/random/uuid)"
object="${name%.dump}-${unique}.dump.age"

encrypted="$workdir/$object"

echo "===== ENCRYPTING BACKUP ====="

/usr/local/bin/age \
    -R "$config/recipient.txt" \
    -o "$encrypted" \
    "$backup"

test -s "$encrypted"

echo "===== UPLOADING ENCRYPTED BACKUP ====="

rclone_cmd copyto \
    "$encrypted" \
    "$remote/$object" \
    --immutable

echo "===== VERIFYING REMOTE BACKUP ====="

rclone_cmd copyto \
    "$remote/$object" \
    "$workdir/downloaded.age"

cmp "$encrypted" "$workdir/downloaded.age"

hash="$(sha256sum "$encrypted" | awk '{print $1}')"

echo "Remote object: $object"
echo "SHA256: $hash"

echo "===== RECORDING SUCCESS ====="

{
    printf 'verified_at=%s\n' "$(date -u +%FT%TZ)"
    printf 'source=%s\n' "$name"
    printf 'object=%s\n' "$object"
    printf 'sha256=%s\n' "$hash"
} > "$workdir/last-success"

install -m 600 \
    "$workdir/last-success" \
    .deploy-state/offsite-backup-success.tmp

mv .deploy-state/offsite-backup-success.tmp \
    .deploy-state/offsite-backup-success

echo "OFFSITE BACKUP SUCCESSFUL"
