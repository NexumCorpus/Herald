#!/usr/bin/env bash
set -euo pipefail
pin=3237c1496bb7566637d2bacf51c67d8c984d4e56
root="${HERALD_RATTLE_HOME:-$HOME/.local/share/herald-rattle}"
source_dir="$root/upstream-${pin:0:8}"
prefix="$root/bin"
jobs="${HERALD_RATTLE_JOBS:-4}"
export PATH="$prefix:${CARGO_HOME:-$HOME/.cargo}/bin:$PATH"
die(){ printf '%s\n' "$*" >&2; exit 2; }
check_host(){
  [[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || die "Need x86-64 Linux (Ubuntu WSL is suitable)."
  grep -qm1 -w avx2 /proc/cpuinfo || die "CPU/guest does not expose AVX2."
}
sync_source(){
  check_host
  mkdir -p "$root"
  if [[ ! -e "$source_dir" ]]; then
    git init -q "$source_dir"
    git -C "$source_dir" remote add origin https://github.com/anthropics/rattle.git
    git -C "$source_dir" fetch --depth=1 origin "$pin"
    git -C "$source_dir" checkout -q --detach FETCH_HEAD
  fi
  [[ "$(git -C "$source_dir" rev-parse HEAD)" == "$pin" ]] || die "Pinned upstream is not checked out; inspect $source_dir."
}
case "${1:-doctor}" in
  doctor)
    check_host
    printf 'source=%s\npinned=%s\n' "$source_dir" "$pin"
    grep -E '^(MemTotal|MemAvailable|SwapTotal):' /proc/meminfo
    for cmd in git gcc rustup cargo bazelisk bazel; do
      command -v "$cmd" || printf '%s: missing\n' "$cmd"
    done
    for exe in "$prefix/antt" "$prefix/antt-core" "$source_dir/rattle/build/rattle"; do
      if [[ -x "$exe" ]]; then printf 'built %s\n' "$exe"; else printf 'not built %s\n' "$exe"; fi
    done
    ;;
  fetch) sync_source ;;
  bazel)
    check_host
    mkdir -p "$prefix"
    name=bazel-9.3.1-linux-x86_64
    expected=7f775b54bbec487efaf0f49ccda1d2ed02cd34f582edfdd6aeeec76e39ef585c
    download="$(mktemp "$root/bazel-download.XXXXXX")"
    trap 'rm -f -- "$download"' EXIT
    curl -fL --retry 2 "https://releases.bazel.build/9.3.1/release/$name" -o "$download"
    printf '%s  %s\n' "$expected" "$download" | sha256sum -c -
    install -m 0755 "$download" "$prefix/bazel"
    "$prefix/bazel" --version
    ;;
  checker)
    sync_source
    mkdir -p "$prefix"
    (
      cd "$source_dir/antt"
      CARGO_BUILD_JOBS="$jobs" cargo build --locked --release -p antt -p antt-core
      install -m 0755 target/release/antt target/release/antt-core "$prefix"
    )
    ;;
  bootstrap)
    sync_source
    (
      cd "$source_dir/antt"
      rustup target add x86_64-unknown-linux-musl
    )
    (
      cd "$source_dir/rattle"
      CARGO_BUILD_JOBS="$jobs" ./bootstrap.sh
    )
    test -x "$source_dir/rattle/build/rattle"
    ;;
  upstream-smoke)
    sync_source
    [[ -x "$source_dir/rattle/build/rattle" ]] || die "Full compiler not built. Run bootstrap first."
    command -v bazel >/dev/null || die "Need Bazelisk installed as bazel per upstream instructions."
    (
      cd "$source_dir/rattle"
      printf 'herald-rattle\n' | bazel run //tests/programs/cat
    )
    ;;
  *) die 'Usage: toolchain.sh doctor|fetch|bazel|checker|bootstrap|upstream-smoke' ;;
esac
