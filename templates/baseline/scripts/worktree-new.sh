#!/usr/bin/env bash
# Creates an isolated checkout in .worktrees/<branch with / as ->, on a new
# branch from the freshly fetched origin/main (local main when there is no
# origin), or on an existing branch as is. It installs dependencies, which also
# installs the Git hooks, and copies no env or local state: each checkout runs
# its own setup and keeps its own local data.
set -euo pipefail

usage() {
  echo "Usage: $0 <branch>   e.g. $0 feature/item-search" >&2
}

if [[ $# -ne 1 || "$1" == -* ]]; then
  usage
  exit 1
fi
BRANCH="$1"
if ! git check-ref-format --branch "$BRANCH" >/dev/null 2>&1; then
  echo "error: invalid branch name: $BRANCH" >&2
  exit 1
fi

COMMON_DIR="$(git rev-parse --path-format=absolute --git-common-dir)"
PRIMARY_ROOT="$(dirname "$COMMON_DIR")"
WORKTREE_DIR="${PRIMARY_ROOT}/.worktrees/${BRANCH//\//-}"
if [[ -e "$WORKTREE_DIR" ]]; then
  echo "error: worktree target already exists: $WORKTREE_DIR" >&2
  exit 1
fi

if git show-ref --verify --quiet "refs/heads/${BRANCH}"; then
  BASE_NOTE="existing branch ${BRANCH} (checked out as is)"
  git worktree add "$WORKTREE_DIR" "$BRANCH"
else
  BASE_REF="main"
  if git remote get-url origin >/dev/null 2>&1; then
    if GIT_TERMINAL_PROMPT=0 git fetch --quiet origin "+refs/heads/main:refs/remotes/origin/main"; then
      BASE_REF="origin/main"
    elif git rev-parse --verify --quiet "refs/remotes/origin/main" >/dev/null; then
      echo "warning: fetch of origin/main failed; using the local origin/main, which may be stale" >&2
      BASE_REF="origin/main"
    fi
  fi
  BASE_NOTE="${BASE_REF} at $(git rev-parse --short "$BASE_REF")"
  git worktree add --no-track -b "$BRANCH" "$WORKTREE_DIR" "$BASE_REF"
fi

(cd "$WORKTREE_DIR" && bun install --frozen-lockfile)

printf '\nWorktree ready:\n  branch: %s\n  base:   %s\n  path:   %s\n' "$BRANCH" "$BASE_NOTE" "$WORKTREE_DIR"
printf '\nNext:\n  cd %q\n  bun run setup\n' "$WORKTREE_DIR"
