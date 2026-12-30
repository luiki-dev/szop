#!/usr/bin/env bash
# Makes the worktree of a branch, with settings and a database of its own in
# the containers every checkout shares, and removes it once the branch is
# merged. When the private repository szop-priv lies beside the main checkout,
# its worktree of the same branch, ../szop-priv-<name>, is made and removed too.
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
private=$(dirname "$main")/szop-priv
[[ -e "$private/.git" ]] || private=""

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

# Makes the worktree $3 of the repository $1 on the branch $2.
checkout() {
  if git -C "$1" show-ref --verify --quiet "refs/heads/$2"; then
    git -C "$1" worktree add "$3" "$2"
  elif git -C "$1" show-ref --verify --quiet "refs/remotes/origin/$2"; then
    git -C "$1" worktree add --track -b "$2" "$3" "origin/$2"
  else
    git -C "$1" worktree add --no-track -b "$2" "$3" origin/main
  fi
}

add() {
  local branch=$1 name dir private_dir database
  [[ "$branch" == ?*/?* ]] || usage
  git check-ref-format --branch "$branch" > /dev/null || usage
  name=${branch#*/}
  name=${name//\//-}
  dir=$(dirname "$main")/szop-$name
  private_dir=$(dirname "$main")/szop-priv-$name
  database=szop_${name//[^a-z0-9]/_}
  database=${database:0:40}
  [[ ! -e "$dir" ]] || fail "$dir already exists"
  # Also refused: names of the tests' databases, of this worktree or another, the
  # end-to-end suite's and check:scale's.
  if other_databases "" | grep -Fxq "$database" || [[ "$database" =~ ^szop_(e2e|scale)$|_test(_|$) ]]; then
    fail "The database name $database is taken: give the branch another name"
  fi

  if [[ -n "$private" ]]; then
    [[ ! -e "$private_dir" ]] || fail "$private_dir already exists"
    # Any other path is missing in a new worktree, and git then runs no hook.
    [[ $(git -C "$private" config core.hooksPath) == .husky ]] ||
      fail "The git hooks would not run in $private_dir. Run first: git -C $private config core.hooksPath .husky"
    git -C "$private" fetch --quiet origin
  fi

  git fetch --quiet origin
  checkout "$main" "$branch" "$dir"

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
  # Last, so that after any failure only $dir is there to remove.
  [[ -z "$private" ]] || checkout "$private" "$branch" "$private_dir"
  trap - EXIT
  echo "Ready: $dir (branch $branch, database $database)"
  [[ -z "$private" ]] || echo "Ready: $private_dir (branch $branch)"
}

# Ends the script unless the worktree $2 of the repository $1 is clean and its
# branch is merged. Leaves the branch in $merged.
check_merged() {
  local changes
  changes=$(git -C "$2" status --porcelain)
  [[ -z "$changes" ]] || fail "$2 has uncommitted changes:"$'\n'"$changes"
  merged=$(git -C "$2" branch --show-current)
  [[ -n "$merged" && "$merged" != main ]] || fail "$2 is not on a branch of its own"
  git -C "$1" fetch --quiet origin main
  git -C "$1" merge-base --is-ancestor "refs/heads/$merged" origin/main ||
    fail "$merged in $2 is not in origin/main: its commits would be lost"
}

remove() {
  local dir branch private_dir="" private_branch merged database others names="" roles="" name
  dir=$(realpath -e -- "$1") || usage
  [[ "$dir" != "$main" ]] || fail "$dir is the main checkout"
  # Its half in szop-priv lies elsewhere and would stay.
  [[ $(basename "$dir") != szop ]] || fail "$dir was made by T3 Code, which removes it once its thread is settled"
  printf '%s\n' "${checkouts[@]}" | grep -Fxq -- "$dir" || fail "$dir is not a worktree of this repository"
  check_merged "$main" "$dir"
  branch=$merged
  if [[ -n "$private" ]]; then
    name=$(basename "$dir")
    # Nothing when this worktree was made without one.
    private_dir=$(git -C "$private" worktree list --porcelain | sed -n 's/^worktree //p' |
      grep -Fx -- "$(dirname "$main")/szop-priv-${name#szop-}" || true)
  fi
  if [[ -n "$private_dir" ]]; then
    check_merged "$private" "$private_dir"
    private_branch=$merged
  fi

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
  if [[ -n "$private_dir" ]]; then
    git -C "$private" worktree remove "$private_dir"
    git -C "$private" branch -D "$private_branch"
  fi
  for name in $names; do
    # A worktree "a-test-b" has a database that looks like a test one of "a".
    grep -Fxq "$name" <<< "$others" || psql "DROP DATABASE $name WITH (FORCE)"
  done
  [[ -z "$roles" ]] || psql "DROP ROLE $roles"
  echo "Removed: $dir${private_dir:+ and $private_dir}"
}

[[ $# == 2 ]] || usage
case "$1" in
  add) add "$2" ;;
  remove) remove "$2" ;;
  *) usage ;;
esac
