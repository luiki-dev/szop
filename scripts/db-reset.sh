#!/usr/bin/env bash
# Empties the development database of this checkout, the one its apps/api/.env
# names. The other worktrees' databases, in the same container, stay. The API
# runs the migrations when it starts.
# Locally: pnpm db:reset.
set -euo pipefail
export LC_ALL=C
cd "$(dirname "$0")/.."

database=$(sed -n 's/^DATABASE_NAME=//p' apps/api/.env)
if [[ ! "$database" =~ ^[a-z][a-z0-9_]{0,39}$ ]]; then
  echo "DATABASE_NAME in apps/api/.env must be a plain name of at most 40 characters, got '$database'" >&2
  exit 1
fi

docker compose up -d --wait
for statement in "DROP DATABASE IF EXISTS $database WITH (FORCE)" "CREATE DATABASE $database"; do
  docker compose exec -T postgres psql -U szop -d postgres -v ON_ERROR_STOP=1 -q -c "$statement"
done
echo "Reset: $database"
