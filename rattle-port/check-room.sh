#!/usr/bin/env bash
set -euo pipefail
here="$(cd -- "$(dirname -- "$0")" && pwd)"
root="${HERALD_RATTLE_HOME:-$HOME/.local/share/herald-rattle}"
pinned=3237c1496bb7566637d2bacf51c67d8c984d4e56
up="$root/upstream-${pinned:0:8}"
work="$up/rattle/herald_room_boundary"
bazel="$root/bin/bazel"
[[ -d "$up/.git" ]] || { echo "missing pinned source; run toolchain.sh fetch" >&2; exit 2; }
[[ "$(git -C "$up" rev-parse HEAD)" == "$pinned" ]] || { echo "upstream revision mismatch" >&2; exit 2; }
[[ -x "$bazel" ]] || { echo "missing Bazel; run toolchain.sh bazel" >&2; exit 2; }
[[ -x "$up/rattle/build/rattle" ]] || { echo "Rattle compiler not built; no Rattle proof was run" >&2; exit 3; }
mkdir -p "$work"/{src,specs,proofs}
for component in BUILD.bazel src/lib.rt specs/Lib.antt proofs/Lib.antt; do
  install -m 0644 "$here/room/$component" "$work/$component"
done
(
  cd "$up/rattle"
  "$bazel" build --jobs="${HERALD_RATTLE_JOBS:-4}" //herald_room_boundary:herald_room_boundary
)
printf '{"contract":"room-handle","status":"bazel-build-passed","upstream":"%s","scope":"Rattle crate contract only"}\n' "$pinned"
