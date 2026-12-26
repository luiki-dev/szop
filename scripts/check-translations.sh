#!/usr/bin/env bash
# Checks that the committed catalogs of texts hold what the code says: extracts
# the texts again, compiles the server's, and fails when a catalog changed or a
# text has no Polish or Ukrainian. The change is left in place, ready to
# translate and commit. Locally: pnpm check:translations; CI's lint job runs it
# too.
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
# An empty msgstr with no line of text below it: a text without a translation.
missing=$(for file in "${catalogs[@]/%//pl.po}" "${catalogs[@]/%//uk.po}"; do
  awk -v file="$file" '
    empty && !/^"/ { print file ": " id }
    /^msgid / { id = $0 }
    { empty = ($0 == "msgstr \"\"") }
    END { if (empty) print file ": " id }
  ' "$file"
done)
if [ -n "$missing" ]; then
  echo "FAIL: these texts have no translation:" >&2
  echo "$missing" >&2
  exit 1
fi
echo "The catalogs match the code, and every text is translated."
