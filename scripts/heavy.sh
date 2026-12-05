#!/usr/bin/env bash
# Resource-limited runner for heavy JS commands (whole-repo lint, typecheck,
# test, build, Playwright) during local development.
#
# Type-aware ESLint over the whole repo peaks above 1 GB and several agents run
# at once on a small-RAM machine. This wrapper serializes heavy commands
# machine-wide with one lock and runs each in a systemd user scope with hard
# memory and CPU caps, so the kernel kills it instead of the machine swapping.
#
# Usage: scripts/heavy.sh pnpm lint     |   scripts/heavy.sh pnpm --filter web e2e
# Tune:  HEAVY_MEM_MAX (default 2500M), HEAVY_NODE_HEAP_MB (default 2048), HEAVY_CPU_QUOTA (default 300%)
# In CI (CI=true) it runs the command directly.
set -euo pipefail

if [[ "${CI:-}" == "true" ]]; then
  exec "$@"
fi

cache="${XDG_CACHE_HOME:-$HOME/.cache}/sitcon-unwrapped"
mkdir -p "$cache"

mem_max="${HEAVY_MEM_MAX:-2500M}"
cpu_quota="${HEAVY_CPU_QUOTA:-300%}"

# Node sizes its heap from the cgroup limit; give V8 an explicit ceiling below
# the scope cap so whole-repo type-aware lint fits.
case " ${NODE_OPTIONS:-} " in
  *--max-old-space-size*) ;;
  *) export NODE_OPTIONS="${NODE_OPTIONS:-} --max-old-space-size=${HEAVY_NODE_HEAP_MB:-2048}" ;;
esac

run=(nice -n 19)
command -v ionice >/dev/null && run=(ionice -c 3 "${run[@]}")

if command -v systemd-run >/dev/null && systemd-run --user --scope --quiet true 2>/dev/null; then
  mem_max_bytes="$(numfmt --from=iec "$mem_max")"
  run=(systemd-run --user --scope --quiet
    -p "MemoryMax=$mem_max_bytes" -p "MemoryHigh=$(( mem_max_bytes * 3 / 4 ))" -p MemorySwapMax=512M
    -p "CPUQuota=$cpu_quota"
    "${run[@]}")
fi

# flock is Linux-only (util-linux); without it (e.g. macOS) run unserialized.
if command -v flock >/dev/null; then
  exec flock "$cache/heavy.lock" "${run[@]}" "$@"
fi
exec "${run[@]}" "$@"
