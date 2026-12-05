#!/usr/bin/env bash
# Resource-limited cargo for local development.
#
# The dev machine has little RAM and several agents compile in parallel, so an
# unrestricted `cargo build` can freeze it. This wrapper:
#   - serializes every cargo run machine-wide with one lock,
#   - shares one target dir across all worktrees (dependencies compile once),
#   - runs cargo in a systemd user scope with hard memory and CPU caps, so the
#     kernel kills the build instead of the machine swapping to death,
#   - lowers its CPU and IO priority.
#
# Usage: scripts/cargo.sh <cargo args...>   e.g. scripts/cargo.sh test -p api
# Tune:  CARGO_MEM_MAX (default 2G), CARGO_CPU_QUOTA (default 200%), CARGO_BUILD_JOBS (default 2)
# In CI (CI=true) it runs plain cargo.
set -euo pipefail

if [[ "${CI:-}" == "true" ]]; then
  exec cargo "$@"
fi

cache="${XDG_CACHE_HOME:-$HOME/.cache}/sitcon-unwrapped"
mkdir -p "$cache"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$cache/target}"
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-2}"

mem_max="${CARGO_MEM_MAX:-2G}"
cpu_quota="${CARGO_CPU_QUOTA:-200%}"

run=(nice -n 19)
command -v ionice >/dev/null && run=(ionice -c 3 "${run[@]}")

if command -v systemd-run >/dev/null && systemd-run --user --scope --quiet true 2>/dev/null; then
  # A scope runs the command as our own child, so it inherits this environment.
  mem_max_bytes="$(numfmt --from=iec "$mem_max")"
  run=(systemd-run --user --scope --quiet
    -p "MemoryMax=$mem_max_bytes" -p "MemoryHigh=$(( mem_max_bytes * 3 / 4 ))" -p MemorySwapMax=512M
    -p "CPUQuota=$cpu_quota"
    "${run[@]}")
fi

# flock is Linux-only (util-linux); without it (e.g. macOS) run unserialized.
if command -v flock >/dev/null; then
  exec flock "$cache/cargo.lock" "${run[@]}" cargo "$@"
fi
exec "${run[@]}" cargo "$@"
