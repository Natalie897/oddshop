#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

cd "$(dirname "${BASH_SOURCE[0]}")/.."

mkdir -p .deploy-state

exec 9>.deploy-state/deploy.lock

if ! flock -n -s 9; then
    echo "Monitoring skipped: maintenance in progress"
    exit 0
fi

issues=0

warn() {
    printf 'WARNING: %s\n' "$1"
    issues=$((issues + 1))
}

ok() {
    printf 'OK: %s\n' "$1"
}

echo "ODD SHOP monitoring"
date -u

disk=$(df -P . | awk 'NR==2 {gsub(/%/,"",$5); print $5}')

if (( disk >= 80 )); then
    warn "Disk usage: ${disk}%"
else
    ok "Disk usage: ${disk}%"
fi

memory=$(awk '
    /MemTotal:/ {total=$2}
    /MemAvailable:/ {available=$2}
    END {
        if (total > 0)
            printf "%d", (total-available)*100/total
        else
            exit 1
    }
' /proc/meminfo)

if (( memory >= 85 )); then
    warn "RAM usage: ${memory}%"
else
    ok "RAM usage: ${memory}%"
fi

read_cpu() {
    awk '/^cpu / {
        total=0
        for(i=2;i<=9;i++) total+=$i
        print total, $5+$6
        exit
    }' /proc/stat
}

read -r total1 idle1 < <(read_cpu)
sleep 2
read -r total2 idle2 < <(read_cpu)

delta=$((total2-total1))

if (( delta > 0 )); then
    cpu=$((100*(delta-idle2+idle1)/delta))

    if (( cpu >= 90 )); then
        warn "CPU usage: ${cpu}%"
    else
        ok "CPU usage: ${cpu}%"
    fi
else
    warn "CPU measurement unavailable"
fi

if [[ -f .deploy-state/pending-release ]]; then
    warn "Unfinished deployment"
fi

if [[ -d backups ]] && \
    [[ -n "$(find backups -maxdepth 1 \
        -type f -name 'daily-*.dump' \
        -size +0c -mmin -1560 -print -quit)" ]]; then
    ok "Recent database backup exists"
else
    warn "Database backup missing or older than 26 hours"
fi

if docker info > /dev/null 2>&1; then
    for service in db backend frontend; do
        if ! ids=$(docker ps -aq \
            --filter "label=com.docker.compose.project=oddshop-production" \
            --filter "label=com.docker.compose.service=$service"); then
            warn "$service inspection failed"
            continue
        fi

        if [[ -z "$ids" ]]; then
            warn "$service container missing"
            continue
        fi

        while IFS= read -r id; do
            if ! state=$(docker inspect \
                --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' \
                "$id"); then
                warn "$service inspection failed"
                continue
            fi

            if [[ "$state" == "running healthy" ]]; then
                ok "$service is healthy"
            else
                warn "$service: $state"
            fi
        done <<< "$ids"
    done
else
    warn "Docker daemon unavailable"
fi

echo "Total warnings: $issues"

if (( issues > 0 )); then
    exit 1
fi

echo "ALL MONITORING CHECKS PASSED"
