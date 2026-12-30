#!/usr/bin/env bash
# The private source zip (never for GitHub). 0.9.10: without any signing key: those are kept in a backup of their own.
# Usage: bash scripts/source_zip.sh OUT.zip
set -euo pipefail
OUT="$(realpath -m "${1:?where to write the zip}")"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; N="$(basename "$ROOT")"
rm -f "$OUT"; cd "$ROOT/.."
zip -qr "$OUT" "$N" -x "$N/out/*" "$N/app/*" "$N/classes/*" "$N/dexout/*" "$N/tools/*" '*/node_modules/*' '*.jks' '*.keystore' "$N/private/*.pem" "$N/site/data/*" '*/__pycache__/*' '*/.git/*'
# looked at from the outside too: a private key under any name, or a keystore, stops it
CHECK="$(mktemp -d)"; trap 'rm -rf "$CHECK"' EXIT; unzip -q "$OUT" -d "$CHECK"
if grep -rlE -- '^-----BEGIN ([A-Z]+ )?PRIVATE KEY-----' "$CHECK" || find "$CHECK" -name '*.jks' -o -name '*.keystore' | grep .; then rm -f "$OUT"; echo "A signing key was in the zip: deleted"; exit 1; fi
echo "$OUT: no signing keys inside"
