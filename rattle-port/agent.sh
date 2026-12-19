#!/usr/bin/env bash
set -euo pipefail
here="$(cd -- "$(dirname -- "$0")" && pwd)"
case "${1:-doctor}" in
  doctor) exec bash "$here/toolchain.sh" doctor ;;
  status) exec cat "${HERALD_RATTLE_HOME:-$HOME/.local/share/herald-rattle}/pipeline.status" ;;
  baseline) exec node "$here/room-parity.mjs" ;;
  model) exec bash "$here/check-model.sh" ;;
  room) exec bash "$here/check-room.sh" ;;
  *) echo 'Usage: herald-rattle doctor|status|baseline|model|room' >&2; exit 2 ;;
esac
