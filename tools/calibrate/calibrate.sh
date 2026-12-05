#!/bin/sh
# Run the calibration tool with plain Node 24 (no build step). See tools/calibrate/README.md.
dir=$(cd "$(dirname "$0")" && pwd)
exec node --experimental-transform-types --no-warnings --import "file://$dir/src/register.mjs" "$dir/src/cli.ts" "$@"
