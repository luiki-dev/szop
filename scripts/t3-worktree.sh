#!/usr/bin/env bash
# Makes and removes the worktrees of a T3 Code thread: the counterpart of
# worktree.sh for threads that T3 starts with "New worktree". T3 runs it in the
# main checkout, as the `worktreeLayout` commands of its t3.json, and tells it
# through T3_* variables where the folders go.
#
# The database is named after T3's folder, not the branch: T3 may rename the
# branch after the first message, while the folder keeps its name.
#
# Usage: scripts/t3-worktree.sh create|remove
set -euo pipefail
# Otherwise [a-z] takes capitals in some languages.
export LC_ALL=C

fail() {
  echo "$1" >&2
  exit 1
}

main=${T3_PROJECT_ROOT:?run by T3 Code, not by hand}
root=${T3_WORKTREE_ROOT:?}
dir=${T3_WORKTREE_PROJECT_PATH:?}
# T3's folder is <branch>-<16 hexadecimal digits>, with -2, -3… after a clash.
[[ $(basename "$root") =~ -([0-9a-f]{16})(-([0-9]+))?$ ]] || fail "Not a folder made by T3: $root"
database=szop_t3_${BASH_REMATCH[1]}${BASH_REMATCH[3]:+_${BASH_REMATCH[3]}}

cd "$main"

psql() {
  docker compose exec -T postgres psql -U szop -d postgres -v ON_ERROR_STOP=1 -qtA -c "$1" < /dev/null
}

# Makes the worktree $2 of the repository $1, unless it is there already: T3
# runs create again when a part of its folder is gone.
checkout() {
  local branch=${T3_WORKTREE_BRANCH:?} base=${T3_WORKTREE_BASE:-main}
  [[ ! -e "$2/.git" ]] || return 0
  git -C "$1" fetch --quiet origin
  # Forgets worktrees whose folder is gone, or git refuses to make this one again.
  git -C "$1" worktree prune
  if git -C "$1" show-ref --verify --quiet "refs/heads/$branch"; then
    git -C "$1" worktree add "$2" "$branch"
    return
  fi
  base=${base#origin/}
  # A base that only the other repository has.
  git -C "$1" show-ref --verify --quiet "refs/remotes/origin/$base" || base=main
  git -C "$1" worktree add --no-track -b "$branch" "$2" "origin/$base"
}

create() {
  local private
  # The repositories chosen in T3, one path a line; without szop-priv, nothing.
  private=$(grep -E '/szop-priv$' <<< "${T3_WORKTREE_REPOSITORIES:-}" || true)
  # With any other path git finds no hooks in a new worktree, and runs none.
  [[ -z "$private" || $(git -C "$private" config core.hooksPath) == .husky ]] ||
    fail "The git hooks would not run in szop-priv. Run first: git -C $private config core.hooksPath .husky"

  checkout "$main" "$dir"
  [[ -z "$private" ]] || checkout "$private" "$(dirname "$dir")/szop-priv"

  cd "$dir"
  [[ -e apps/api/.env ]] ||
    sed "s/^DATABASE_NAME=.*/DATABASE_NAME=$database/" apps/api/.env.example > apps/api/.env
  pnpm install
  if command -v graphify > /dev/null && [[ -d "$main/graphify-out" && ! -e graphify-out ]]; then
    cp -r "$main/graphify-out" .
    graphify update .
  fi
  # Last, so that no failure after it leaves a database behind.
  docker compose up -d --wait
  if [[ -z $(psql "SELECT 1 FROM pg_database WHERE datname = '$database'") ]]; then
    psql "CREATE DATABASE $database"
  fi
}

# Only the databases and the tests' roles: T3 removes the worktrees itself, and
# runs this only when it is about to remove all of them.
remove() {
  local names roles name
  docker compose up -d --wait postgres
  names=$(psql "SELECT datname FROM pg_database WHERE datname = '$database' OR starts_with(datname, '${database}_test_')")
  roles=$(psql "SELECT string_agg(rolname, ', ') FROM pg_roles WHERE starts_with(rolname, '${database}_test_')")
  for name in $names; do
    psql "DROP DATABASE $name WITH (FORCE)"
  done
  [[ -z "$roles" ]] || psql "DROP ROLE $roles"
}

case "${1:-}" in
  create) create ;;
  remove) remove ;;
  *) fail "Usage: scripts/t3-worktree.sh create|remove" ;;
esac
