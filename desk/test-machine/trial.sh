#!/bin/sh
# Test machines with the real Lima, outside any fence: sh desk/test-machine/trial.sh [linux|linux-x64|macos]
# It makes a clean one, opens machines from it with the engine's own code (desk/engine/server/testmachine.ts), and looks from inside for a way to this Mac, the house's network and the tailnet, where listeners of its own stand.
# Every check is one line, ok or FAIL with the reason, and the last line is TRIAL-END. Linux takes about ten minutes, and the first time it downloads 600 MB (Lima keeps that file). Nothing of the Bakery that runs here is touched,
# and not ~/.lima: all of it is in one folder in /tmp, which goes at the end; what a killed run left goes at the next start.
set -u
HERE=$(cd "$(dirname "$0")" && pwd); KIND=${1:-linux}
no() { echo "FAIL $1"; echo TRIAL-END; exit 1; }
case $KIND in linux|linux-x64|macos) ;; *) no "no such kind: linux, linux-x64 or macos" ;; esac
[ -z "${BAKERY_FENCE:-}" ] || no "this shell is behind a fence: start it in a terminal of this Mac"
command -v node > /dev/null || no "node is not here"
# folders of runs that are over: their number is that of a process that is gone
for d in /tmp/bk-test-*; do [ -d "$d" ] && [ -O "$d" ] && [ ! -L "$d" ] || continue; p=${d##*-}; case $p in *[!0-9]*|'') continue ;; esac; kill -0 "$p" 2> /dev/null || rm -rf "$d"; done
DIR=/tmp/bk-test-$$; mkdir -m 700 "$DIR" || no "no folder in /tmp"   # a short path: Lima's sockets stand in it
trap 'rm -rf "$DIR"; echo TRIAL-END' EXIT; trap 'kill "$N" 2> /dev/null; wait "$N"; exit 130' INT TERM HUP
NODE_NO_WARNINGS=1 node "$HERE/trial.ts" "$DIR" "$KIND" & N=$!
wait "$N"; E=$?
# The same in the Bakery: an engine and a desk of its own, toys for Lima. Here because an engine has no terminals of its own inside a fence. Without the number of the chat that runs this: that engine would take its own programs for those of a chat
env -u PASEO_AGENT_ID NODE_NO_WARNINGS=1 node "$HERE/../e2e/test-machine.e2e.ts" > "$DIR/bakery.txt" 2>&1 & N=$!
if wait "$N"; then echo "ok   in an engine and a desk of its own: page, tab, chat, and a tab from another machine"; else E=1; echo "FAIL in an engine and a desk of its own: $(tail -25 "$DIR/bakery.txt")"; fi
exit "$E"
