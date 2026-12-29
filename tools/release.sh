#!/bin/sh
# Release to production safely: test, deploy, check the live site, and go back to
# the previous version by itself if the check fails.
#   tools/release.sh
set -eu
cd "$(dirname "$0")/.."
SITE=https://orgscout.vercel.app
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first."; exit 1; }
if git grep -nE 'sb_secret_[A-Za-z0-9_]{20,}' -- . ; then echo "A secret key is in the repository."; exit 1; fi
python3 -m pytest -q
npm test --silent
BEFORE="$(vercel inspect "$SITE" 2>&1 | grep -oE 'https://orgscout-[a-z0-9]+-[a-z0-9-]+\.vercel\.app' | head -1)"
echo "Live now: ${BEFORE:-unknown}"
vercel deploy --prod --yes >/dev/null
# Live means every script and stylesheet on the site is the one in this commit.
live() {
  for f in $(git ls-files web/js web/css); do
    curl -fsS -m 15 "$SITE/${f#web/}" | cmp -s - "$f" || return 1
  done
}
for try in 1 2 3 4 5; do sleep 5; if live; then break; fi; done
if live && node tools/health.mjs "$SITE"; then
  echo "Released $(git rev-parse --short HEAD)."
else
  echo "The new version failed its check."
  [ -n "$BEFORE" ] || { echo "No earlier version found. Roll back in the Vercel dashboard."; exit 1; }
  vercel rollback "$BEFORE" --yes && echo "Went back to $BEFORE."
  exit 1
fi
