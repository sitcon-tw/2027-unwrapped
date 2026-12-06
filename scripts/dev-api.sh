#!/usr/bin/env bash
# Run the API locally for manual testing: loads .env (or .env.example), starts Postgres via
# docker compose, builds through scripts/cargo.sh and runs the binary directly (so the build
# lock is not held while the server runs).
#
# Usage: scripts/dev-api.sh   (or: DB_PORT=55432 scripts/dev-api.sh when 5432 is taken)
#        then open http://localhost:8080/v1/health
set -euo pipefail
cd "$(dirname "$0")/.."

env_file=.env
[[ -f "$env_file" ]] || env_file=.env.example
echo "using $env_file"
# A DB_PORT given on the command line wins over the env file.
cli_db_port="${DB_PORT:-}"
set -a
# shellcheck disable=SC1090
. "./$env_file"
set +a
[[ -n "$cli_db_port" ]] && export DB_PORT="$cli_db_port"
# Keep DATABASE_URL in step with DB_PORT (handy when 5432 is taken).
export DATABASE_URL="postgres://unwrapped:unwrapped@localhost:${DB_PORT:-5432}/unwrapped"
# Let the Vite dev server on this machine's LAN address (phones, other devices) call the API.
if lan_ip="$(ipconfig getifaddr en0 2>/dev/null)" && [[ -n "$lan_ip" ]]; then
  export CORS_ALLOWED_ORIGINS="${CORS_ALLOWED_ORIGINS:+$CORS_ALLOWED_ORIGINS,}http://$lan_ip:5173"
fi

docker compose up -d db
echo "waiting for Postgres on port ${DB_PORT:-5432}..."
for _ in $(seq 1 30); do
  if docker compose exec -T db pg_isready -U unwrapped >/dev/null 2>&1; then break; fi
  sleep 1
done

scripts/cargo.sh build -p unwrapped-api
if [[ "${CI:-}" == "true" ]]; then
  target="${CARGO_TARGET_DIR:-target}"
else
  target="${CARGO_TARGET_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/sitcon-unwrapped/target}"
fi
exec "$target/debug/unwrapped-api"
