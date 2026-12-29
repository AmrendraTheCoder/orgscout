#!/bin/sh
# Rebuild web/vendor/supabase.js: the official Supabase client bundled as one
# browser module. Loaded only when someone signs in or is signed in.
# Usage: tools/vendor-supabase.sh [version]     (default: latest)
set -eu
VERSION="${1:-latest}"
OUT="$(cd "$(dirname "$0")/.." && pwd)/web/vendor/supabase.js"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/vendor.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --silent "@supabase/supabase-js@$VERSION" esbuild
RESOLVED="$(node -p "JSON.parse(require('fs').readFileSync('node_modules/@supabase/supabase-js/package.json')).version")"
echo 'export { createClient } from "@supabase/supabase-js";' > entry.mjs
npx esbuild entry.mjs --bundle --format=esm --platform=browser --minify --legal-comments=none --outfile=out.js
{ echo "// @supabase/supabase-js $RESOLVED (MIT), bundled for the browser with esbuild. Rebuild with tools/vendor-supabase.sh."; cat out.js; } > "$OUT"
echo "Wrote $OUT (supabase-js $RESOLVED)"
echo "Now set SDK in web/js/sync.js to $RESOLVED, so browsers fetch the new file."
