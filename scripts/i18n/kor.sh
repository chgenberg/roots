#!/bin/bash
# Kör ett av språkskripten: ut, in eller kontroll. Se README.md i samma mapp.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
cmd="${1:?ut, in eller kontroll}"; shift
exec node "$(ls -d "$root"/node_modules/.pnpm/tsx@*/node_modules/tsx | head -1)/dist/cli.mjs" \
  --tsconfig "$root/apps/web/tsconfig.json" "$here/$cmd.ts" "$@"
