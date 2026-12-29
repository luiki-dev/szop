#!/usr/bin/env bash
# Runs a command that only one worktree may run at a time, since it uses a
# port, a database or an image that all of them share. When another one runs
# it, says so and waits.
# Usage: scripts/one-at-a-time.sh <lock's name> <command> [argument…]
set -euo pipefail

lock=/tmp/szop-$1.lock
shift

flock -n "$lock" true ||
  echo "Another worktree is running this (or a command that shares the '$lock' lock): waiting until it ends" >&2
# The system frees the lock when flock ends, also when it is killed; -o keeps
# the command's children from holding it on.
exec flock -o "$lock" "$@"
