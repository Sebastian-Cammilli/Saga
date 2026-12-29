#!/usr/bin/env bash
# Gets the newest Saga from GitHub and restarts the website. Your files in /opt/saga/data aren't touched.
# Since 0.7.0 it also turns on updates every 6 hours, unless you turned them off (bash auto-update.sh off).
set -euo pipefail
main() {
  cd "$(dirname "$0")/.."
  bash site/pull.sh
  sudo systemctl restart saga.service
  echo "Updated to: $(git log -1 --format='%h %s')"
  # 0.9.9: also when the 6-hourly update still pulls without site/pull.sh (it couldn't follow the move to the new repository)
  if [ ! -f .no-auto-update ] && { ! systemctl is-enabled saga-update.timer > /dev/null 2>&1 || ! grep -q pull.sh /etc/systemd/system/saga-update.service 2>/dev/null; }; then
    bash site/auto-update.sh on || echo "(automatic updates not turned on: bash site/auto-update.sh on)"
  fi
}
main "$@"
