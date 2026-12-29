#!/usr/bin/env bash
# Gets the newest Saga from GitHub (used by update.sh, the 6-hourly update and the website's Update button).
# 0.9.9: a copy installed from the old repository (Banta02112000/Saga, no longer used) is moved to the current one first.
set -euo pipefail
cd "$(dirname "$0")/.."
NEW="https://github.com/Sebastian-Cammilli/Saga.git"
cur="$(git remote get-url origin 2>/dev/null || true)"
case "$cur" in
  *[Bb]anta02112000/[Ss]aga*) git remote set-url origin "$NEW"; echo "Moved to $NEW (the old repository is no longer used)";;
esac
git pull --ff-only
