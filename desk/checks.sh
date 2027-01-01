#!/bin/sh
# Every check of the desk and its page: sh desk/checks.sh <folder for the logs>. MOST at a time (4), and behind whatever the owner is doing: this Mac is theirs. What measures time runs alone, at the end.
# Every line ends by itself (limit.sh): a check file after ten minutes, anything else after an hour. A check file has a line and a log of its own.
D=$(mkdir -p "$1" && cd "$1" && pwd)
cd "$(dirname "$0")/.." || exit 1; L=$D/exit.log; : > "$L"
export NODE_NO_WARNINGS=1 D L
# What they leave in the temp folder goes with them: all of them share one of their own.
TMPDIR=$(mktemp -d "${TMPDIR:-/tmp}/c.XXXX") || exit 1; export TMPDIR
trap 'chmod -R u+rwX "$TMPDIR" 2>/dev/null; rm -rf "$TMPDIR"' EXIT; trap 'exit 1' HUP INT TERM
TIMED='client/baker-tools.check.ts desk/unix-socket.check.ts'
# reads lines of a name and a command, and runs so many of them at once
run() { nice -n 10 xargs -L 1 -P "$1" sh -c 'n=$1; shift; "$@" > "$D/$n.log" 2>&1; echo "$n $?" >> "$L"' one; }
each() { for f in "$@"; do echo "$(echo "${f%.check.ts}" | tr / -) sh desk/limit.sh 600 node --test $f"; done; }
most=${MOST:-4}
# The check files one after another, beside the rest: two of them never at once.
each $(ls desk/*.check.ts desk/engine/*.check.ts client/*.check.ts client/windows/*.check.ts client/world/schools.check.ts client/world/realm.check.ts client/world/worlds.check.ts node/trash.check.ts | grep -vxF "$(echo "$TIMED" | tr ' ' '\n')") | run 1 &
{
  [ -n "$SHORT" ] || echo "long sh desk/limit.sh 3600 node --test --test-name-pattern='twenty minutes' client/world/core.check.ts"   # the longest one first
  for s in wide phone reduced saved garbage away gone; do echo "desktop-$s sh desk/limit.sh 3600 node client/smoke/desktop.smoke.ts $s"; done
  for t in pages sidebar center space project agent agent-real agent-live baker; do echo "$t sh desk/limit.sh 3600 node client/smoke/$t.smoke.ts"; done
  echo "core sh desk/limit.sh 3600 node --test --test-skip-pattern='twenty minutes' client/world/core.check.ts"
  echo "live sh desk/limit.sh 3600 node desk/live.smoke.ts"
  echo "press sh desk/limit.sh 3600 node desk/live-press.ts"
} | run "$((most > 1 ? most - 1 : 1))"
wait
each $TIMED | run 1
sort "$L"
! grep -qv " 0$" "$L"   # one line that failed is a failure of the whole
