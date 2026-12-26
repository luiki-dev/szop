#!/usr/bin/env bash
# Checks that the committed catalogs of texts hold what the code says: extracts
# the texts again, compiles the server's, and fails when a catalog changed. The
# change is left in place, ready to translate and commit. Locally:
# pnpm check:translations; CI's lint job runs it too.
set -euo pipefail
cd "$(dirname "$0")/.."

catalogs=(apps/web/src/locales apps/api/src/i18n/locales)
state() { find "${catalogs[@]}" -type f -exec sha256sum {} + | sort; }

before=$(state)
pnpm --filter @szop/web exec lingui extract --clean > /dev/null
pnpm --filter @szop/api exec lingui extract --clean > /dev/null
pnpm --filter @szop/api exec lingui compile > /dev/null
if [ "$(state)" != "$before" ]; then
  echo "FAIL: the catalogs were behind the code. They are up to date now: translate the new texts, run this again and commit the catalogs." >&2
  exit 1
fi
echo "The catalogs match the code."
