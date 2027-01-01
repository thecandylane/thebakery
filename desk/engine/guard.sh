#!/bin/sh
# The last word on a fenced space, for when the fence's plugin does not run (it broke, an update did not load it, it is switched off): Paseo would start the agent with no fence then.
# setup.ts puts this in front of each agent program in Paseo's own settings: guard.sh <program> <args>. In a fence, or for anything but an agent's own start, it only gets out of the way.
# Beside it lies "levels", the same book in plain lines: open<TAB>/folder or fenced<TAB>/folder. A folder that is in no line is a new space, and a new space is fenced.
[ -n "$PASEO_AGENT_ID" ] && [ -z "$BAKERY_FENCE" ] || exec "$@"
levels=$(dirname "$0")/levels
[ -e "$levels" ] || exec "$@"
case $(uname) in Darwin|Linux) ;; *) exec "$@" ;; esac
d=$(cd "${PASEO_AGENT_CWD:-$PWD}" 2>/dev/null && pwd -P)
tab=$(printf '\t')
while [ -n "$d" ]; do
  grep -Fxq "open$tab$d" "$levels" && exec "$@"
  grep -Fxq "fenced$tab$d" "$levels" && break
  { [ -e "$d/.git" ] || [ "$d" = / ]; } && break
  d=$(dirname "$d")
done
echo "Not started: this space is fenced and the Bakery's fence does not run. Look at: paseo plugin ls" >&2
exit 78
