#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

cd "$(dirname "${BASH_SOURCE[0]}")/.."

config="$HOME/.config/oddshop-backup/rclone.conf"
remote="beget:3ba62eea114a-oddshop-backups/production/postgresql"
marker=".deploy-state/offsite-backup-success"
max_age=93600

fail() {
    printf 'WARNING: %s\n' "$1" >&2
    exit 1
}

echo "===== ODD SHOP OFFSITE MONITOR ====="
date -u

[[ -s "$marker" ]] || fail "Success marker missing"
[[ -s "$config" ]] || fail "S3 configuration missing"

verified_at="$(sed -n 's/^verified_at=//p' "$marker")"
source="$(sed -n 's/^source=//p' "$marker")"
object="$(sed -n 's/^object=//p' "$marker")"
hash="$(sed -n 's/^sha256=//p' "$marker")"

[[ "$verified_at" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]] \
    || fail "Invalid verification timestamp"

[[ "$source" =~ ^daily-[0-9]{8}T[0-9]{6}Z\.dump$ ]] \
    || fail "Invalid source filename"

[[ "$object" =~ ^daily-[0-9]{8}T[0-9]{6}Z-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.dump\.age$ ]] \
    || fail "Invalid remote object name"

[[ "$object" == "${source%.dump}-"* ]] \
    || fail "Source and remote object mismatch"

[[ "$hash" =~ ^[a-f0-9]{64}$ ]] \
    || fail "Invalid checksum metadata"

now="$(date +%s)"

verified_epoch="$(date -u -d "$verified_at" +%s)" \
    || fail "Invalid verification date"

stamp="${source#daily-}"
stamp="${stamp%.dump}"

source_date="${stamp:0:4}-${stamp:4:2}-${stamp:6:2} ${stamp:9:2}:${stamp:11:2}:${stamp:13:2} UTC"

source_epoch="$(date -u -d "$source_date" +%s)" \
    || fail "Invalid source date"

verified_age=$((now-verified_epoch))
source_age=$((now-source_epoch))

(( verified_age >= 0 && verified_age <= max_age )) \
    || fail "Offsite verification stale or in the future"

(( source_age >= 0 && source_age <= max_age )) \
    || fail "Source backup stale or in the future"

(( verified_epoch >= source_epoch )) \
    || fail "Verification predates source backup"

echo "OK: Verification age: $((verified_age/60)) minutes"
echo "OK: Source backup age: $((source_age/60)) minutes"

if ! metadata="$(rclone lsjson "$remote/$object" \
    --stat \
    --config "$config" \
    --s3-no-check-bucket \
    --contimeout 15s \
    --timeout 30s \
    --retries 1)"; then
    fail "S3 object inspection failed"
fi

if ! printf '%s' "$metadata" | python3 -c '
import json
import sys

obj = json.load(sys.stdin)

if not isinstance(obj, dict):
    sys.exit(1)

if obj.get("IsDir") is not False:
    sys.exit(1)

if obj.get("Name") != sys.argv[1]:
    sys.exit(1)

size = obj.get("Size")

if not isinstance(size, int) or size <= 0:
    sys.exit(1)

print(f"OK: Remote object exists ({size} bytes)")
' "$object"; then
    fail "Remote object missing or invalid"
fi

for service in oddshop-backup oddshop-offsite-backup; do
    result="$(systemctl show "$service.service" \
        -p Result --value)" \
        || fail "$service status unavailable"

    status="$(systemctl show "$service.service" \
        -p ExecMainStatus --value)" \
        || fail "$service exit status unavailable"

    [[ "$result" == "success" && "$status" == "0" ]] \
        || fail "$service failed"

    echo "OK: $service"
done

echo "ALL OFFSITE MONITORING CHECKS PASSED"
