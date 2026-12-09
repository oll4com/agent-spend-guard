#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../agent"
if [[ ! -d node_modules ]]; then npm ci --no-fund; fi
if [[ "${1:-}" == "--simulate" ]]; then
  exec node --import tsx src/main.ts --simulate --require-mixed
fi
if [[ $# -ne 0 ]]; then echo 'Usage: demo/run-demo.sh [--simulate]' >&2; exit 2; fi
if [[ -f .env ]]; then
  exec node --env-file=.env --import tsx src/main.ts --require-mixed
fi
exec node --import tsx src/main.ts --require-mixed
