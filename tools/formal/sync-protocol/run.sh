#!/usr/bin/env bash
# Run the sync protocol model check. Exits nonzero unless the current protocol
# passes and the regression control still fails.
# TLA+ 1.8.0 is pinned by URL and SHA-256, so a rerun is reproducible on any host
# with Java 21. Read a violated run with the pstack /statechart skill.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
version="1.8.0"
sha="67f9575c3b9ef7a0787b1bded34812862ffe79d711298e5a75b1a77720b19928"
cache="${XDG_CACHE_HOME:-$HOME/.cache}/study-tracker-formal"
jar="$cache/tla2tools-$version.jar"

mkdir -p "$cache"

# Conformance gate: current.cfg states that saveSnapshot pulls the delta before
# it reads the payload. If that stops being true, a verdict is meaningless.
engine="$root/apps/app/src/sync/SyncEngine.ts"
snapshot_body="$(awk '/async saveSnapshot\(\)/,/^  }$/' "$engine")"
pull_at="$(printf '%s\n' "$snapshot_body" | grep -n 'await this.pullAndMerge()' | head -1 | cut -d: -f1)"
read_at="$(printf '%s\n' "$snapshot_body" | grep -n 'this.eventStore.getAll()' | head -1 | cut -d: -f1)"
if [ -z "$pull_at" ] || [ -z "$read_at" ] || [ "$pull_at" -ge "$read_at" ]; then
  echo "conformance: saveSnapshot no longer pulls before reading the payload." >&2
  echo "Re-read saveSnapshot, set PullBeforeSnapshot, then rerun." >&2
  exit 2
fi
echo "conformance: saveSnapshot pulls before reading the payload, so PullBeforeSnapshot=TRUE matches"

if [ ! -f "$jar" ]; then
  curl -fsSL --retry 3 -o "$jar" \
    "https://github.com/tlaplus/tlaplus/releases/download/v$version/tla2tools.jar"
fi
if ! echo "$sha  $jar" | sha256sum -c - >/dev/null 2>&1; then
  echo "tla2tools checksum mismatch, refusing to run: $jar" >&2
  exit 1
fi

failed=0

check() {
  local cfg="$1" label="$2" want="$3" log="$cache/$1.log"
  java -cp "$jar" tlc2.TLC \
    -config "$here/$cfg" \
    -metadir "$cache/states-$cfg" \
    -teSpecOutDir "$cache/traces" \
    -workers auto \
    "$here/SyncProtocol.tla" >"$log" 2>&1 || true

  if [ "$want" = "pass" ]; then
    if grep -q 'No error has been found' "$log"; then
      echo "$label: pass"
    else
      echo "$label: FAILED, expected no violation. Read $log" >&2
      failed=1
    fi
  else
    if grep -q 'Invariant NoDuplicateHistory is violated' "$log"; then
      echo "$label: expected violation reproduced"
      sed -n '/The behavior up to this point is/,$p' "$log" | head -60
    else
      echo "$label: FAILED, expected the duplicate-history violation. Read $log" >&2
      failed=1
    fi
  fi
  echo "log: $log"
}

check current.cfg "current code" pass
echo
check regression.cfg "regression control (no pull before snapshot)" fail

exit "$failed"
