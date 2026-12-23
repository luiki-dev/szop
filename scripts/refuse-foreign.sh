#!/usr/bin/env bash
# Stops an image check that would replace an environment another worktree left
# up: all of them share one Compose project, so the check would silently take
# over its containers and its address, while someone may still be looking at it.
# Usage: scripts/refuse-foreign.sh <service> <command that removes it>
set -euo pipefail

folder=$(docker ps --filter label=com.docker.compose.project=szop \
  --filter "label=com.docker.compose.service=$1" \
  --format '{{.Label "com.docker.compose.project.working_dir"}}')
if [[ -n "$folder" && "$folder" != "$PWD" ]]; then
  echo "$1 is running, started from $folder: someone may be using it." >&2
  echo "Ask whoever started it. When nobody needs it, remove it with: $2" >&2
  exit 1
fi
