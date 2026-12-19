#!/usr/bin/env bash
set -euo pipefail
here="$(cd -- "$(dirname -- "$0")" && pwd)"
root="${HERALD_RATTLE_HOME:-$HOME/.local/share/herald-rattle}"
mkdir -p "$root"
exec 9>"$root/pipeline.lock"
flock -n 9 || { echo 'Rattle pipeline is already running.' >&2; exit 2; }
jobs="${HERALD_RATTLE_JOBS:-4}"
[[ "$jobs" =~ ^[1-8]$ ]] || { echo 'Use 1 through 8 build jobs.' >&2; exit 2; }
cpus="$(python3 - "$jobs" <<'PY'
import os,sys
print(','.join(map(str,sorted(os.sched_getaffinity(0))[:int(sys.argv[1])])))
PY
)"
status="$root/pipeline.status"
step=starting
report(){ printf 'stage=%s\nresult=%s\nutc=%s\n' "$step" "$1" "$(date -u +%FT%TZ)" > "$status.tmp"; mv -- "$status.tmp" "$status"; }
trap 'rc=$?; if ((rc)); then report "failed:$rc"; else report passed; fi' EXIT
export HERALD_RATTLE_JOBS="$jobs"
step=checker
report running
if [[ ! -x "$root/bin/antt" || ! -x "$root/bin/antt-core" ]]; then
  taskset -c "$cpus" bash "$here/toolchain.sh" checker
fi
step=bootstrap
report running
export JOBS="$jobs"
if [[ ! -x "$root/upstream-3237c149/rattle/build/rattle" ]]; then
  nice -n 10 taskset -c "$cpus" bash "$here/toolchain.sh" bootstrap
fi
step=room-contract
report running
nice -n 10 taskset -c "$cpus" bash "$here/check-room.sh"
