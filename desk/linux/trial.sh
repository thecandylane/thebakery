#!/bin/sh
# The Linux installer, tried in throwaway virtual machines on this Mac: sh desk/linux/trial.sh [--x64] <commit> [part ...]
# --x64: on an emulated x64 machine, which needs qemu here and is slow; its output is /tmp/bakery-trial-x64-<part>.txt. Its machines are named bakery-trial-x64*.
# Parts, in this order when none is named: install fence wsl reboot update back backup restore remove line. (line: the one line of ../get.sh on a machine of its own, for the newest commit only.) (wsl plays Windows with stand-ins: it is no proof for a real WSL2.) Each runs alone too, on the machine as the part before left it; install begins with a fresh one.
# It needs limactl, so it runs outside a fence. Every check is one line, ok or FAIL with the reason; all of it is also in /tmp/bakery-trial-<part>.txt, and the last line is TRIAL-END.
# Machines: bakery-trial-clean is made once and never started; the others are clones of it. bakery-trial is the one that is worked on, bakery-trial-2 the second one of "restore", deleted after it.
# One runs at a time, with 2 GB, and none after the end, also when the run is killed (trial-lima.sh; /tmp/bakery-trial-watch.txt). With less than 6 GB of memory free on this Mac nothing starts. No folder is shared, no port is forwarded (--plain). It touches no machine of another name. To take all of it away: sh desk/linux/trial.sh --delete
set -u
ROOT=$(cd "$(dirname "$0")/../.." && pwd); X= ARCH= PATIENCE=1 START=6m
if [ "${1:-}" = --x64 ]; then shift; X=-x64; [ "$(uname -m)" = x86_64 ] || { ARCH='--arch=x86_64 --vm-type=qemu' PATIENCE=6 START=40m; }; fi
CLEAN=bakery-trial$X-clean ONE=bakery-trial$X TWO=bakery-trial$X-2 FILES=/tmp/bakery-trial-files T=/var/tmp/bt
ALL='install fence wsl reboot update back backup restore remove line'
LIMA_SH=$ROOT/desk/linux/trial-lima.sh; . "$LIMA_SH"
command -v limactl > /dev/null || { echo "FAIL limactl is not here"; echo TRIAL-END; exit 1; }
if [ "${1:-}" = --delete ]; then for m in bakery-trial bakery-trial-x64; do for n in $m-2 $m $m-clean; do gone $n; done; done; rm -rf $FILES; limactl list; exit 0; fi
[ -z "$ARCH" ] || command -v qemu-system-x86_64 > /dev/null || { echo "FAIL an x64 machine is emulated by qemu, and qemu-system-x86_64 is not here"; echo TRIAL-END; exit 1; }
COMMIT=$(git -C "$ROOT" rev-parse -q --verify "${1:-none}^{commit}") || { echo "Say which commit: sh $0 <commit> [part ...]"; exit 1; }
git -C "$ROOT" merge-base --is-ancestor "$COMMIT" HEAD || { echo "That commit is not in this work tree's branch"; exit 1; }
shift; PARTS=${*:-$ALL}; for p in $PARTS; do case " $ALL " in *" $p "*) ;; *) echo "No part $p. There are: $ALL"; exit 1 ;; esac; done
room 6000 || { echo TRIAL-END; exit 1; }
RUN=/tmp/bakery-trial$X-run
trap 'e=$?; stop $ONE $TWO; stopped; over $e $RUN; echo TRIAL-END; exit $e' EXIT; trap 'exit 130' INT TERM HUP; watch /tmp/bakery-trial-watch.txt $RUN $ONE $TWO
# What a broken run left: one that still runs, the second machine always, and the first where a fresh one is made anyway
for m in $(trials Running); do stop $m; done; gone $TWO; case " $PARTS " in *' install '*) gone $ONE ;; esac
mkdir -p $FILES; chmod 700 $FILES
# The code as one file: this commit and what it is made of, and no other branch. A clone of our own, so nothing is written in the work tree.
SRC=$FILES/src.git; rm -rf $SRC $FILES/code.bundle; git clone -q --bare --shared "$ROOT" $SRC && git -C $SRC update-ref --no-deref HEAD "$COMMIT" && git -C $SRC bundle create -q $FILES/code.bundle HEAD || { echo "FAIL the code was not put in one file"; exit 1; }
rm -rf $SRC; for f in bakery.sh trial-in.sh; do git -C "$ROOT" show "$COMMIT:desk/linux/$f" > $FILES/$f || exit 1; done

clean() { [ -n "$(status $CLEAN)" ] || lima create --name=$CLEAN $ARCH --cpus=4 --memory=2 --disk=20 --plain --mount-none --tty=false template:ubuntu-24.04; }
fresh() { clean && gone "$1" && lima clone --tty=false --memory=2 $CLEAN "$1"; }   # <machine>
up() { [ -n "$(status "$1")" ] || { echo "FAIL there is no machine $1: run the part install first"; return 1; }; begin "$1" $START 4000; }
give() { m=$1; shift; lima shell --workdir / "$m" sudo sh -c "mkdir -p $T && chmod 777 $T && echo throwaway > /etc/bakery-trial" || return 1; for f in "$@"; do lima copy --backend=scp "$FILES/$f" "$m:$T/$f" || { echo "FAIL $f did not get into $m"; return 1; }; done; }
in_() { lima shell --workdir / "$1" sudo env BAKERY_PATIENCE=$PATIENCE sh $T/trial-in.sh "$2"; }

part() {
  case $1 in
    install) fresh $ONE && up $ONE && give $ONE code.bundle bakery.sh trial-in.sh && in_ $ONE install ;;
    reboot) up $ONE && give $ONE trial-in.sh && stop $ONE && up $ONE && in_ $ONE reboot ;;
    backup) up $ONE && give $ONE trial-in.sh && in_ $ONE backup && for f in b.age key other; do lima copy --backend=scp "$ONE:$T/$f" "$FILES/$f" || echo "FAIL $f did not come out"; done ;;
    restore) [ -s $FILES/b.age ] || { echo "FAIL there is no backup: run the part backup first"; return 1; }
      stop $ONE; fresh $TWO && up $TWO && give $TWO code.bundle bakery.sh trial-in.sh b.age key other && in_ $TWO restore; r=$?; stop $TWO; gone $TWO; return $r ;;
    line) [ "$COMMIT" = "$(git -C "$ROOT" rev-parse HEAD)" ] || { echo "FAIL the one line is made from the newest commit only"; return 1; }
      rm -rf $FILES/line; BAKERY_ADDRESS=http://127.0.0.1:8099 sh "$ROOT/desk/line.sh" $FILES/line && COPYFILE_DISABLE=1 tar -cf $FILES/line.tar -C $FILES/line . || return 1
      stop $ONE; fresh $TWO && up $TWO && give $TWO line.tar trial-in.sh && in_ $TWO line; r=$?; stop $TWO; gone $TWO; return $r ;;
    *) up $ONE && give $ONE trial-in.sh bakery.sh code.bundle && in_ $ONE "$1" ;;
  esac
}
failed=
for p in $PARTS; do
  o=/tmp/bakery-trial$X-$p.txt; echo "== $p ($(echo "$COMMIT" | cut -c1-10), $(date '+%H:%M:%S'))" | tee "$o"
  { part "$p" || echo "== $p ended before its end"; } 2>&1 | tee -a "$o"
  good=$(grep -c '^ok ' "$o"); no=$(grep -c '^FAIL ' "$o"); grep -q "ended before its end" "$o" && [ "$no" = 0 ] && { echo "FAIL $p: it broke off, see above" | tee -a "$o"; no=1; }
  echo "== $p: $good ok, $no failed" | tee -a "$o"
  if [ "$no" != 0 ] || grep -q "ended before its end" "$o"; then failed="$failed $p"; if [ "$p" = install ] && grep -q "ended before its end" "$o"; then echo "The other parts need this one."; break; fi; fi
done
stop $ONE $TWO
echo "Disk of the trial machines: $(du -shc "$HOME"/.lima/bakery-trial* 2>/dev/null | tail -n 1 | cut -f1). To take them away: sh $0 --delete"
[ -z "$failed" ] || { echo "Failed:$failed"; exit 1; }
