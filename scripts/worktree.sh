#!/usr/bin/env bash
# Makes the worktree of a branch, with settings and a database of its own in
# the containers every checkout shares, and removes it once the branch is
# merged.
#
# Usage: pnpm worktree:add <type>/<name>    makes ../szop-<name>
#        pnpm worktree:remove ../szop-<name>
set -euo pipefail
# Otherwise [a-z] takes capitals in some languages.
export LC_ALL=C

fail() {
  echo "$1" >&2
  exit 1
}
usage() { fail "Usage: pnpm worktree:add <type>/<name>, or pnpm worktree:remove ../szop-<name>"; }

# The first one listed is the main checkout.
mapfile -t checkouts < <(git worktree list --porcelain | sed -n 's/^worktree //p')
main=${checkouts[0]:?not in a git repository}

# The database a checkout's settings name; nothing when it has none.
database_of() { sed -n 's/^DATABASE_NAME=//p' "$1/apps/api/.env" 2> /dev/null || true; }

# The databases of every checkout but $1.
other_databases() {
  local dir
  for dir in "${checkouts[@]}"; do
    [[ "$dir" == "$1" ]] || database_of "$dir"
  done
}

psql() {
  docker compose exec -T postgres psql -U szop -d postgres -v ON_ERROR_STOP=1 -qtA -c "$1" < /dev/null
}

add() {
  local branch=$1 name dir database
  [[ "$branch" == ?*/?* ]] || usage
  git check-ref-format --branch "$branch" > /dev/null || usage
  name=${branch#*/}
  name=${name//\//-}
  dir=$(dirname "$main")/szop-$name
  database=szop_${name//[^a-z0-9]/_}
  database=${database:0:40}
  [[ ! -e "$dir" ]] || fail "$dir already exists"
  # Also refused: names of the tests' databases, of this worktree or another, the
  # end-to-end suite's and check:scale's.
  if other_databases "" | grep -Fxq "$database" || [[ "$database" =~ ^szop_(e2e|scale)$|_test(_|$) ]]; then
    fail "The database name $database is taken: give the branch another name"
  fi

  git fetch --quiet origin
  if git show-ref --verify --quiet "refs/heads/$branch"; then
    git worktree add "$dir" "$branch"
  elif git show-ref --verify --quiet "refs/remotes/origin/$branch"; then
    git worktree add --track -b "$branch" "$dir" "origin/$branch"
  else
    git worktree add --no-track -b "$branch" "$dir" origin/main
  fi

  unfinished=$dir
  # A second run would find the folder and stop, so it says how to go on.
  trap 'echo "Not finished. Settle the error above, run: git worktree remove $unfinished, then this command again" >&2' EXIT
  cd "$dir"
  sed "s/^DATABASE_NAME=.*/DATABASE_NAME=$database/" apps/api/.env.example > apps/api/.env
  pnpm install
  docker compose up -d --wait
  if [[ -z $(psql "SELECT 1 FROM pg_database WHERE datname = '$database'") ]]; then
    psql "CREATE DATABASE $database"
  fi
  if command -v graphify > /dev/null && [[ -d "$main/graphify-out" ]]; then
    cp -r "$main/graphify-out" .
    graphify update .
  fi
  trap - EXIT
  echo "Ready: $dir (branch $branch, database $database)"
}

remove() {
  local dir branch changes database others names="" roles="" name
  dir=$(realpath -e -- "$1") || usage
  [[ "$dir" != "$main" ]] || fail "$dir is the main checkout"
  printf '%s\n' "${checkouts[@]}" | grep -Fxq -- "$dir" || fail "$dir is not a worktree of this repository"
  changes=$(git -C "$dir" status --porcelain)
  [[ -z "$changes" ]] || fail "$dir has uncommitted changes:"$'\n'"$changes"
  branch=$(git -C "$dir" branch --show-current)
  [[ -n "$branch" && "$branch" != main ]] || fail "$dir is not on a branch of its own"
  git fetch --quiet origin main
  git merge-base --is-ancestor "refs/heads/$branch" origin/main ||
    fail "$branch is not in origin/main: its commits would be lost"

  # Read before anything is removed, so a stopped PostgreSQL ends it here.
  cd "$main"
  database=$(database_of "$dir")
  others=$(other_databases "$dir")
  if [[ "$database" =~ ^szop_[a-z0-9_]{1,35}$ ]] && ! grep -Fxq "$database" <<< "$others"; then
    names=$(psql "SELECT datname FROM pg_database WHERE datname = '$database' OR starts_with(datname, '${database}_test_')")
    roles=$(psql "SELECT string_agg(rolname, ', ') FROM pg_roles WHERE starts_with(rolname, '${database}_test_')")
  else
    echo "Leaving the databases: '$database' is not this worktree's own"
  fi

  git worktree remove "$dir"
  git branch -D "$branch"
  for name in $names; do
    # A worktree "a-test-b" has a database that looks like a test one of "a".
    grep -Fxq "$name" <<< "$others" || psql "DROP DATABASE $name WITH (FORCE)"
  done
  [[ -z "$roles" ]] || psql "DROP ROLE $roles"
  echo "Removed: $dir"
}

[[ $# == 2 ]] || usage
case "$1" in
  add) add "$2" ;;
  remove) remove "$2" ;;
  *) usage ;;
esac
