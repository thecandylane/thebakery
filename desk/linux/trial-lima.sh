# The trials' virtual machines on this Mac, for trial.sh and for other trials that clone the same clean one. Read in by "." and never run. It touches no machine whose name does not begin with bakery-trial.
lima() { limactl --log-level=warn "$@" < /dev/null; }
status() { limactl list --format '{{.Name}} {{.Status}}' 2>/dev/null | awk -v n="$1" '$1 == n {print $2}'; }
trials() { limactl list --format '{{.Name}} {{.Status}}' 2>/dev/null | awk -v s="${1:-}" '$1 ~ /^bakery-trial/ && (s == "" || $2 == s) {print $1}'; }   # [state]
own_() { case $1 in bakery-trial*) ;; *) echo "FAIL $1 is no trial machine: it is left alone"; return 1 ;; esac; }
stop() { for m in "$@"; do own_ "$m" || return 1; [ "$(status "$m")" != Running ] || lima stop "$m" || lima stop --force "$m"; done; }
gone() { own_ "$1" || return 1; [ -z "$(status "$1")" ] || lima delete --force "$1"; }
# One at a time, each with 2 GB, which is what the installer asks for. No other trial machine may run when one starts, and the Mac must have room for it.
begin() {   # <machine> <timeout> <free memory it needs, MB>
  [ "$(status "$1")" != Running ] || return 0
  for m in $(trials Running); do stop "$m"; done; r=$(trials Running); [ -z "$r" ] || { echo "FAIL $1 was not started: $(echo $r) still runs"; return 1; }
  room "$3" || return 1; lima start --tty=false --timeout="$2" "$1" || { echo "FAIL $1 did not start"; return 1; }
}
# What macOS itself calls free: its share of all memory. Too little is said at once; nothing waits for it.
room() { free=$(memory_pressure -Q 2>/dev/null | awk '/free percentage/ {print $NF + 0}'); all=$(($(sysctl -n hw.memsize) / 1048576)); [ -n "$free" ] || { echo "FAIL this Mac does not say how much memory is free"; return 1; }
  free=$((all * free / 100)); [ "$free" -ge "$1" ] || { echo "FAIL too little memory: $free MB of $all is free, and this needs $1. Close something, or stop other virtual machines, and start again"; return 1; }; }
# A trial can be killed with no word (heavy gives a second and then kills its whole group; a trap cannot run then). So a small watcher in a session of its own looks for this shell, and when it is gone
# stops this run's machines that still run and writes down what it did. The run's file says which run is on: a good end takes it away (over), a newer run writes itself in, and in both cases the watcher
# ends at once and touches nothing, because the machines of that name may be the next run's.
watch() {   # <file for its words> <the run's file> <this run's machines...>
  w=$1; shift; echo $$ > "$1" || return 1
  perl -MPOSIX -e 'exit if fork; POSIX::setsid(); my $w = shift; open STDIN, "<", "/dev/null"; open STDOUT, ">>", $w; open STDERR, ">&", \*STDOUT; exec "/bin/sh", @ARGV' "$w" "$LIMA_SH" --watch $$ "$@"
}
over() { [ "$1" = 130 ] || [ -n "$(trials Running)" ] || rm -f "$2"; }   # <how the trial ended> <the run's file>: after a run that was cut off, a machine may still come up, so its watcher goes on
stopped() { r=$(trials Running); if [ -z "$r" ]; then echo "ok   no trial machine runs"; else echo "FAIL still running: $(echo $r)"; return 1; fi; }
if [ "${1:-}" = --watch ]; then   # <the trial's process> <the run's file> <machines...>: the one way this file is started by itself
  id=$2 run=$3; shift 3; mine() { [ "$(cat "$run" 2>/dev/null)" = "$id" ]; }
  while kill -0 "$id" 2>/dev/null; do sleep 1; done
  # one that was just being started may come up after its starter is gone: look again for a while
  for i in 1 2 3 4 5 6; do
    for m in "$@"; do mine || exit 0; [ "$(status "$m")" != Running ] || { echo "$(date '+%H:%M:%S') the trial $id was ended, and $m still ran: stopping it"; stop "$m"; }; done; sleep "${WATCH_STEP:-5}"
  done
  mine || exit 0; rm -f "$run"; left=; for m in "$@"; do [ "$(status "$m")" != Running ] || left="$left $m"; done
  echo "$(date '+%H:%M:%S') after the trial $id: $([ -z "$left" ] && echo "ok   none of its machines runs" || echo "FAIL still running:$left")"; exit
fi
