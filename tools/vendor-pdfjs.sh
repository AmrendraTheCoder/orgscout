#!/bin/sh
# Copy Mozilla's pdf.js (Apache-2.0) into web/vendor. The site uses it to read
# the text of an uploaded resume inside the browser. Loaded only when needed.
# Usage: tools/vendor-pdfjs.sh [version]     (default: latest)
set -eu
VERSION="${1:-latest}"
OUT="$(cd "$(dirname "$0")/.." && pwd)/web/vendor"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/vendor.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --silent --ignore-scripts --omit=optional "pdfjs-dist@$VERSION"
cp node_modules/pdfjs-dist/legacy/build/pdf.min.mjs "$OUT/pdf.js"
cp node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs "$OUT/pdf.worker.js"
echo "Copied pdf.js $(node -p "require('./node_modules/pdfjs-dist/package.json').version")"
echo "Now set PDFJS in web/js/resume.js to that version, so browsers fetch the new files."
