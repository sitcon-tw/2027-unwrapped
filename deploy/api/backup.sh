#!/usr/bin/env bash
# Daily Postgres backup for the unwrapped stack (run by the `backup` service in compose.yaml).
#
# Retention follows PLAN's purge promise: twins, groups and questions are deleted after
# PURGE_AFTER (2027-03-13T23:59:59+08:00), so no backup taken before that moment may outlive
# it. Once PURGE_AFTER + 1 day has passed (the api's hourly purge has run by then), every dump
# older than PURGE_AFTER + 1 day is deleted. Other dumps are kept BACKUP_KEEP_DAYS days.
#
# Dumps: /backups/unwrapped-<UTC timestamp>.dump (pg_dump custom format, mode 600).
# Restore: pg_restore --clean --if-exists -d <db> <file>   (see deploy/README.md#backups)
set -euo pipefail

dir=/backups
keep_days="${BACKUP_KEEP_DAYS:-7}"
purge_after="${PURGE_AFTER:-2027-03-13T23:59:59+08:00}"
umask 077

stamp=$(date -u +%Y%m%dT%H%M%SZ)
tmp="$dir/.unwrapped-$stamp.dump.partial"
pg_dump --format=custom --no-owner --file="$tmp"
mv "$tmp" "$dir/unwrapped-$stamp.dump"
echo "backup: wrote unwrapped-$stamp.dump ($(du -h "$dir/unwrapped-$stamp.dump" | cut -f1))"

# Age-based retention.
find "$dir" -maxdepth 1 -name 'unwrapped-*.dump' -mtime +"$keep_days" -print -delete

# Purge-based retention: after the purge (with a day's margin), drop anything older than it.
cutoff=$(( $(date -d "$purge_after" +%s) + 86400 ))
if [ "$(date +%s)" -gt "$cutoff" ]; then
  find "$dir" -maxdepth 1 -name 'unwrapped-*.dump' ! -newermt "@$cutoff" -print -delete
  find "$dir" -maxdepth 1 -name '.unwrapped-*.partial' -print -delete
fi
