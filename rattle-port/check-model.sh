#!/usr/bin/env bash
set -euo pipefail
here="$(cd -- "$(dirname -- "$0")" && pwd)"
root="${HERALD_RATTLE_HOME:-$HOME/.local/share/herald-rattle}"
up="$root/upstream-3237c149"
bin="$root/bin"
[[ -x "$bin/antt" ]] || { echo 'AnTT not installed; run toolchain.sh checker.' >&2; exit 3; }
project="$(mktemp -d "$root/model-check.XXXXXX")"
mkdir -p "$project/src"
printf 'pub mod Policy\npub mod Boundary\n' > "$project/src/Lib.antt"
install -m 0644 "$here/room/specs/Lib.antt" "$project/src/Policy.antt"
install -m 0644 "$here/model/Boundary.antt" "$project/src/Boundary.antt"
python3 - "$project" "$up" <<'PY'
import json, sys
from pathlib import Path
p,u=map(Path,sys.argv[1:])
(p/'antt-project.json').write_text(json.dumps({
  'name':'herald_room_model','native-extensions':['nat'],
  'mounts':{'std':str(u/'antt/lib'),'native':str(u/'antt/lib/native')},
}))
PY
(
  cd "$project"
  export ANTT_CACHE_DIR="$project/cache"
  "$bin/antt" check src
)
printf '{"scope":"AnTT visibility specification only; not compiled Rattle","status":"antt-check-passed"}\n'
