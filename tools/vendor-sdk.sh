#!/bin/sh
# Rebuild web/vendor/anthropic-sdk.js: the official Anthropic SDK bundled as one
# browser module, so the site needs no build step and loads no third-party CDN.
# Usage: tools/vendor-sdk.sh [version]     (default: latest)
set -eu
VERSION="${1:-latest}"
OUT="$(cd "$(dirname "$0")/.." && pwd)/web/vendor/anthropic-sdk.js"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/vendor.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --silent "@anthropic-ai/sdk@$VERSION" esbuild
RESOLVED="$(node -e "console.log(require('@anthropic-ai/sdk/package.json').version)")"
echo 'export { default } from "@anthropic-ai/sdk";' > entry.mjs
npx esbuild entry.mjs --bundle --format=esm --platform=browser --minify --legal-comments=none --outfile=out.js
{ echo "// @anthropic-ai/sdk $RESOLVED, bundled for the browser with esbuild. Rebuild with tools/vendor-sdk.sh."; cat out.js; } > "$OUT"
echo "Wrote $OUT (SDK $RESOLVED)"
echo "Now set the ?v= value in web/js/assistant.js to $RESOLVED, so browsers fetch the new file."
