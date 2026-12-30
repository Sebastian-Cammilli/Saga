#!/usr/bin/env bash
# Gets the newest Saga from GitHub (used by update.sh, the 6-hourly update and the website's Update button).
# 0.9.9: a copy installed from the old repository (Banta02112000/Saga, no longer used) is moved to the current one first.
# 0.9.10: nothing is applied unless the whole new version is signed with Saga's update key, checked by the copy that is
# installed now (verify-update.js, with the key in Ota.java). Without a valid signature this stops and changes nothing.
set -euo pipefail
main() {
  cd "$(dirname "$0")/.."
  local NEW="https://github.com/Sebastian-Cammilli/Saga.git" cur node commit
  cur="$(git remote get-url origin 2>/dev/null || true)"
  case "$cur" in
    *[Bb]anta02112000/[Ss]aga*) git remote set-url origin "$NEW"; echo "Moved to $NEW (the old repository is no longer used)";;
  esac
  # the node the website runs on (a timer's PATH may not have it)
  node="${SAGA_NODE:-$(command -v node || true)}"
  [ -n "$node" ] || node="$(sed -n 's/^ExecStart=\([^ ]*\) .*/\1/p' /etc/systemd/system/saga.service 2>/dev/null || true)"
  [ -n "$node" ] || { echo "Node.js wasn't found, so the update can't be checked: nothing was changed" >&2; exit 1; }
  git fetch --quiet origin
  commit="$(git rev-parse --verify '@{u}^{commit}')"
  if [ "$commit" = "$(git rev-parse HEAD)" ]; then echo "Already up to date."; exit 0; fi
  "$node" site/verify-update.js "$commit"
  git merge --ff-only "$commit" # exactly the commit that was checked
}
main "$@"
