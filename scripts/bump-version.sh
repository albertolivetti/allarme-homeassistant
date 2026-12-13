#!/usr/bin/env bash
# Allinea la versione di Allarme in manifest.json, const.py e frontend/src/const.ts.
# Uso: scripts/bump-version.sh 0.1.9   (poi ricompila il frontend: cd custom_components/allarme/frontend && npm run build)
set -euo pipefail
V="${1:?versione mancante, es. 0.1.9}"
D="$(cd "$(dirname "$0")/.." && pwd)/custom_components/allarme"
perl -pi -e "s/\"version\": \"[^\"]*\"/\"version\": \"$V\"/" "$D/manifest.json"
perl -pi -e "s/^VERSION = \"[^\"]*\"/VERSION = \"$V\"/" "$D/const.py"
perl -pi -e "s/^export const VERSION = '[^']*'/export const VERSION = '$V'/" "$D/frontend/src/const.ts"
grep -H "version\"" "$D/manifest.json"; grep -H "^VERSION" "$D/const.py"; grep -H "^export const VERSION" "$D/frontend/src/const.ts"
