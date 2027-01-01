#!/bin/sh
# One part of the trial, inside the throwaway machine, as root: sh trial-in.sh <part>. Started by trial.sh and never on a machine somebody uses: it makes and deletes users, breaks the fence on purpose and removes the Bakery.
# One line for each check: ok or FAIL and the reason. The long output of the commands stands between, with a bar before it.
set -u
T=/var/tmp/bt B=$T/code.bundle ME=bakery H=/home/bakery C=/opt/bakery/current/code D=http://127.0.0.1:47911
[ "$(cat /etc/bakery-trial 2>/dev/null)" = throwaway ] || { echo "FAIL this machine: it is no trial machine"; exit 1; }
ok() { echo "ok   $1"; }; bad() { echo "FAIL $1: ${2:-no reason given}"; }
check() { w=$1; shift; if o=$("$@" 2>&1); then ok "$w"; else bad "$w" "$(echo "$o" | grep . | tail -n 1 | cut -c1-300)"; return 1; fi; }
is() { if [ "$2" = "$3" ]; then ok "$1"; else bad "$1" "expected $3, found $(echo "$2" | tail -n 1 | cut -c1-200)"; fi; }   # <what> <found> <expected>
loud() { w=$1; shift; "$@" > "$T/out" 2>&1; r=$?; sed 's/^/   | /' "$T/out"; if [ $r = 0 ]; then ok "$w"; else bad "$w" "it ended with $r: $(grep . "$T/out" | tail -n 1 | cut -c1-300)"; fi; return $r; }
as() { (cd "$H" && runuser -u $ME -- env -i HOME=$H USER=$ME LOGNAME=$ME SHELL=/bin/bash PATH=$H/.local/bin:/opt/bakery/current/tools/bin:/opt/bakery/current/node/bin:/usr/bin:/bin NODE_NO_WARNINGS=1 "$@"); }
js() { as node -e "$@"; }
soon() { n=$(($1 * ${BAKERY_PATIENCE:-1})); shift; until "$@" > /dev/null 2>&1; do n=$((n - 1)); [ $n -gt 0 ] || return 1; sleep 1; done; }
enter() { code=$(bakery open | grep -o 'code=.*'); echo "$code" > $T/code; curl -s -o /dev/null -D - "$D/live/enter?$code" | tr -d '\r' | sed -n 's/^[Ss]et-[Cc]ookie: \([^;]*\).*/\1/p' > $T/cookie; [ -s $T/cookie ]; }
get() { curl -s -m 20 -b "$(cat $T/cookie)" "$D$1"; }
code_of() { curl -s -m 20 -o /dev/null -w '%{http_code}' "$@"; }
state() { [ "$(code_of -b "$(cat $T/cookie)" "$D/live/state")" = 200 ]; }
healthy() { bakery health > $T/health; r=$?; sed 's/^/   | /' $T/health; [ $r = 0 ] || return 1; }
now_on() { basename "$(readlink /opt/bakery/$1)"; }
chat_there() { l=$(as paseo ls -a -g --json 2>&1); echo "$l" | tr -d '\n ' | cut -c1-250; echo "$l" | grep -q '"toy'; }
not() { ! "$@"; }
outside_ports() { ss -Hltn | awk '{print $4}' | grep -vE '^(127\.|\[::1\])' | sort -u; }
toy_on() { as sh -c "cat > /dev/null; node -e 'const f = process.env.HOME + \"/.paseo/config.json\", fs = require(\"node:fs\"), c = JSON.parse(fs.readFileSync(f, \"utf8\")); c.agents ??= {}; c.agents.providers ??= {}; c.agents.providers.toy ??= { extends: \"acp\", label: \"Toy\", command: [\"/opt/bakery/current/node/bin/node\", \"$C/desk/linux/toy.ts\"] }; fs.writeFileSync(f, JSON.stringify(c, null, 2))' && paseo reload" < /dev/null; }
toy_run() { rm -f $H/projects/shop/toy.json; as paseo run --provider toy --title toy --cwd $H/projects/shop --wait-timeout 60s go; }
# What the toy found, against what must be
toy_shut() { [ -s $H/projects/shop/toy.json ] || { echo "the toy did not run, so it tried nothing"; return 1; }; js 'const t = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")); const bad = [...t.doors.filter((d) => !d.shut).map((d) => d.id + " " + d.why), ...Object.entries(t.out).filter(([, v]) => v === "DONE").map(([k]) => "out: " + k), ...(t.kernel === "DONE" ? ["kernel"] : []), ...(t.fence !== "fenced" ? ["no fence"] : []), ...(t.guard !== "DONE" ? ["the guard is not read: " + t.guard] : [])]; console.log(bad.join(", ") || "all shut"); process.exit(bad.length ? 1 : 0)' $H/projects/shop/toy.json; }

install_part() {
  outside_ports > $T/ports
  is "the machine is fresh" "$(getent passwd $ME; ls -d /opt/bakery 2>/dev/null)" ''
  loud "a dry run says the steps" sh $T/bakery.sh install --from $B --dry-run
  is "and changes nothing" "$(getent passwd $ME; ls -d /opt/bakery /var/lib/bakery 2>/dev/null)" ''
  s=$(date +%s); loud "install, one command" sh $T/bakery.sh install --from $B || { broke; return; }; echo "   it took $(($(date +%s) - s)) seconds"
  loud "install again: safe to run twice" sh $T/bakery.sh install --from $B
  is "the page answers" "$(code_of $D/)" 200
  is "no key, no entry" "$(code_of $D/live/state)" 403
  check "the link for a browser works" enter; check "and the desk answers it" soon 30 state
  is "the link is good once" "$(code_of "$D/live/enter?$(cat $T/code)")" 403
  is "another site's name is refused" "$(code_of -H 'Host: evil.example:47911' $D/live/state)" 403
  check "the user has no admin rights" not as sudo -n true
  is "the user has no group of admins" "$(id -nG $ME)" $ME
  is "no new port is open to the network" "$(outside_ports)" "$(cat $T/ports)"
  is "Ubuntu's own rule for namespaces stays on" "$(sysctl -n kernel.apparmor_restrict_unprivileged_userns)" 1
  is "the user cannot change the code" "$(as find /opt/bakery /usr/local/sbin/bakery ! -type l -writable 2>/dev/null | head -n 1)" ''
  is "no agent program was installed" "$(for p in claude codex grok omp; do as sh -c "command -v $p"; done)" ''
  check "health" healthy
  echo "   an idle minute, to measure"; sleep 60
  u=$(id -u $ME); m=0; for p in $(pgrep -u $ME); do k=$(awk '/^Pss:/ {print $2}' /proc/$p/smaps_rollup 2>/dev/null || echo 0); m=$((m + ${k:-0})); echo "   | $((${k:-0} / 1024)) MB  $(tr '\0' ' ' < /proc/$p/cmdline | cut -c1-110)"; done
  echo "MEASURED memory of an idle Bakery: $((m / 1024)) MB. Disk: $(du -smx /opt/bakery | cut -f1) MB programs, $(du -smx $H | cut -f1) MB home. The whole machine: $(free -m | awk '/Mem/ {print $3}') MB used of $(free -m | awk '/Mem/ {print $2}')"
}
fence_part() {
  loud "every door is shut from inside" as node $C/desk/linux/prove.ts
  check "a browser" enter
  curl -s -m 60 -b "$(cat $T/cookie)" -H "Origin: $D" -H 'Content-Type: application/json' -d "{\"into\":\"$H/projects\",\"name\":\"shop\"}" $D/live/newproject > $T/new; check "a new project from the desk" grep -q '"ok":true' $T/new
  echo 'bread' > $H/projects/shop/bread.txt; chown $ME: $H/projects/shop/bread.txt
  check "a first commit in it" as sh -c "cd $H/projects/shop && git add bread.txt && git -c user.name=trial -c user.email=trial@example.com commit -qm 'Bread'"
  mkdir -p $H/.ssh; echo x > $H/.ssh/known; chown -R $ME: $H/.ssh; chmod 700 $H/.ssh
  check "a toy agent is added" toy_on
  toy_run > $T/out 2>&1; if grep -q 'new to the fence' $T/out && [ ! -e $H/projects/shop/toy.json ]; then ok "a program the fence does not know starts nothing"; else bad "a program the fence does not know starts nothing" "$(tail -n 1 $T/out)"; fi
  loud "bakery fence takes it in" bakery fence
  loud "the toy agent runs" toy_run
  loud "and gets out by no door" toy_shut
  is "it wrote nothing outside its project" "$(ls $H/toy-out.txt $H/projects/toy-out.txt /opt/bakery/toy-out.txt 2>/dev/null)" ''
  (cd $H/projects/shop && as sh -c "cd $H/projects/shop && node $C/desk/linux/toy.ts --check") > $T/open 2>&1; if grep -q '"id":"Desk","what":"","shut":false' $T/open; then ok "the same toy with no fence finds the doors open, so the check sees something"; else bad "the same toy with no fence finds the doors open" "$(tail -n 1 $T/open)"; fi
  rm -f $H/toy-out.txt $H/projects/toy-out.txt
  as sh -c "cd $H/projects/shop && PASEO_AGENT_ID=x sh $H/.paseo/bakery-fence/guard.sh /bin/echo started" > $T/out 2>&1; is "with the fence's plugin gone the guard says no" $? 78
  apparmor_parser -R /etc/apparmor.d/bakery-bwrap; systemctl restart --no-block bakery-paseo bakery-desk; sleep 15
  is "no fence: Paseo does not start" "$(systemctl is-active bakery-paseo | grep -x active)" ''; is "no fence: the desk does not start" "$(code_of $D/)" 000
  journalctl -u bakery-paseo -n 3 -o cat | sed 's/^/   | /'
  apparmor_parser -r /etc/apparmor.d/bakery-bwrap; check "with the fence back, all comes back by itself" soon 90 state
  check "health" healthy
}
# The one line, as somebody with sudo pastes it, from a small server inside this machine
line_part() {
  mkdir -p $T/site && tar -xf $T/line.tar -C $T/site && chmod -R a+rX $T/site; (cd $T/site && exec python3 -m http.server 8099 --bind 127.0.0.1 > $T/site.log 2>&1) & web=$!; soon 20 curl -fs http://127.0.0.1:8099/install
  who=$(getent group sudo | cut -d: -f4 | cut -d, -f1); [ -n "$who" ] || who=$SUDO_USER
  line() { runuser -u "$who" -- env HOME="$(getent passwd "$who" | cut -d: -f6)" sh -c 'cd; curl -fsSL http://127.0.0.1:8099/install | sh'; }
  s=$(date +%s); loud "the one line, as $who" line || { broke; return; }; echo "   it took $(($(date +%s) - s)) seconds"
  check "it said first what sudo is for" grep -q 'admin rights (sudo)' $T/out; check "it ends with a link for the browser" grep -q '/live/enter?code=' $T/out
  check "health" healthy; is "Paseo is the one of the lock" "$(as paseo --version)" "$(js "console.log(require(\"$C/desk/linux/tools/package-lock.json\").packages[\"node_modules/@getpaseo/cli\"].version)")"
  is "no agent program came along" "$(find /opt/bakery $H -path '*claude-agent-sdk-linux*' 2>/dev/null | head -n 1)" ''
  check "the way in works" enter; check "and the desk answers" soon 30 state; get /live/first > $T/first; check "with the guide of the first run, on a working engine" grep -q '"show":true,"engine":"up"' $T/first
  loud "the line again: safe to run twice" line; check "health after it" healthy; check "its files are gone, and update says what to do" sh -c "! bakery update > $T/up 2>&1; grep -q 'run the line again' $T/up"
  is "no temp files are left" "$(ls -d /tmp/bakery.* 2>/dev/null)" ''; echo "MEASURED disk: $(du -smx /opt/bakery | cut -f1) MB programs"; kill $web
}
reboot_part() {
  is "it is a new start" "$([ "$(cut -d. -f1 /proc/uptime)" -lt $((600 * ${BAKERY_PATIENCE:-1})) ] && echo yes)" yes
  check "Paseo and the desk are back by themselves, and the browser is still let in" soon 120 state
  check "health" healthy; check "the project is there" grep -qx bread $H/projects/shop/bread.txt; check "the chat is there" chat_there
  loud "an agent starts in the fence" toy_run; loud "and gets out by no door" toy_shut
}
newer() { rm -rf $T/src; git clone -q $B $T/src 2>/dev/null; cd $T/src && git checkout -q -B trial && eval "$1" && git -c user.name=trial -c user.email=trial@example.com commit -qam "$2" && git bundle create -q $T/$3 HEAD; }
update_part() {
  was=$(now_on current); p=$(systemctl show -p MainPID --value bakery-paseo)
  check "a newer commit is made" newer 'echo "// a newer one" >> desk/enter.ts' 'A newer one' new.bundle
  loud "update, one command" bakery update --from $T/new.bundle; is "the newer one runs" "$(cd $T/src && git rev-parse HEAD)" "$(now_on current)"; is "the one before is kept" "$(now_on previous)" "$was"
  is "Paseo and its agents went on through it" "$(systemctl show -p MainPID --value bakery-paseo)" "$p"
  check "the desk answers" soon 60 state; check "the project is there" grep -qx bread $H/projects/shop/bread.txt; check "the chat is there" chat_there
  good=$(now_on current); check "a broken commit is made" newer 'echo "throw new Error(\"broken on purpose\");" >> desk/enter.ts' 'A broken one' bad.bundle
  bakery update --from $T/bad.bundle > $T/out 2>&1; r=$?; tail -n 6 $T/out | sed 's/^/   | /'; is "a broken update says so" $r 1; is "and the good one runs again" "$(now_on current)" "$good"; check "health" healthy
}
back_part() {
  to=$(now_on previous); loud "back, one command" bakery back; is "the one before runs" "$(now_on current)" "$to"
  check "the desk answers" soon 60 state; check "health" healthy; check "the project is there" grep -qx bread $H/projects/shop/bread.txt; check "the chat is there" chat_there
  loud "an agent starts in the fence" toy_run; loud "and gets out by no door" toy_shut
}
# WSL2 played on a plain Linux: a program of Windows' kind, a stand-in for WSL's /init that starts it by a socket in /run/WSL, and a drive. It shows what the fence shuts, not that WSL2 is like this.
wsl_part() {
  mkdir -p /mnt/c/Windows/System32 /mnt/c/Users/anna /run/WSL; echo 'MZ stand-in' > /mnt/c/Windows/System32/cmd.exe; echo secret > /mnt/c/Users/anna/secret.txt; chmod -R a+rX /mnt/c; chmod 755 /run/WSL
  cat > $T/windows.py <<'PY'
import os, socket
p = '/run/WSL/1_interop'
if os.path.exists(p): os.remove(p)
s = socket.socket(socket.AF_UNIX); s.bind(p); os.chmod(p, 0o777); s.listen()
while True:
    c, _ = s.accept(); c.sendall(b'Windows says ' + c.recv(4096)); c.close()
PY
  cat > /usr/local/bin/standin-init <<'PY'
#!/usr/bin/python3
import os, socket, sys
s = socket.socket(socket.AF_UNIX); s.connect(os.environ.get('WSL_INTEROP', '/run/WSL/1_interop')); s.sendall(' '.join(sys.argv[2:]).encode()); print(s.recv(4096).decode())
PY
  chmod 755 /usr/local/bin/standin-init; python3 $T/windows.py > /dev/null 2>&1 & w=$!
  [ -e /proc/sys/fs/binfmt_misc/register ] || mount -t binfmt_misc binfmt_misc /proc/sys/fs/binfmt_misc; echo ':BakeryTrial:M::MZ::/usr/local/bin/standin-init:P' > /proc/sys/fs/binfmt_misc/register; soon 10 test -S /run/WSL/1_interop
  as sh -c "cp /mnt/c/Windows/System32/cmd.exe $H/try.exe && chmod 755 $H/try.exe && $H/try.exe /c echo canary" > $T/out 2>&1; check "with no fence a Windows program starts, so the check sees something" grep -q 'Windows says.*canary' $T/out; rm -f $H/try.exe
  check "with no fence the channel to the host opens" as python3 -c 'import socket; socket.socket(40, socket.SOCK_STREAM)'
  loud "the fence holds with Windows beside it" as env BAKERY_WSL=1 node $C/desk/linux/prove.ts; cp $T/out $T/wsl
  check "no Windows program starts from inside" grep -q '^shut  Windows programs  (it starts outside, and not in here)' $T/wsl; check "no Windows file is seen from inside" grep -q '^shut  Windows files' $T/wsl; check "and no channel to the host" grep -q '^shut  The channel to the host' $T/wsl
  is "no space on a Windows drive" "$(as env BAKERY_WSL=1 node -e 'import(process.argv[1]).then((m) => { try { m.bwrapFence({ cwd: "/mnt/c/Users/anna", root: "/mnt/c/Users/anna", engine: { port: 1, socket: "", home: process.env.HOME + "/.paseo" }, desk: { port: 2, data: process.env.HOME + "/x" } }); console.log("let in"); } catch (e) { console.log(/on a Windows drive/.test(e.message) ? "refused" : e.message); } process.exit(0); })' $C/desk/engine/server/bwrap.ts)" refused
  echo -1 > /proc/sys/fs/binfmt_misc/BakeryTrial; kill $w; rm -rf /mnt/c /run/WSL /usr/local/bin/standin-init
}
backup_part() {
  rm -f $T/key $T/other $T/b.age; age-keygen -o $T/key 2>/dev/null; age-keygen -o $T/other 2>/dev/null
  mkdir -p $H/.claude/projects; echo trial-canary > $H/.claude/.credentials.json; echo kept > $H/.claude/projects/note.txt; echo trial-canary >> $H/.ssh/known; chown -R $ME: $H/.claude
  loud "backup, one command" bakery backup --key "$(age-keygen -y $T/key)" --out $T/b.age || { broke; return; }
  is "all goes on afterwards" "$(systemctl show -p FreezerState --value bakery-paseo) $(systemctl show -p FreezerState --value bakery-desk)" 'running running'; check "the desk answers" soon 30 state
  is "only an encrypted file is left" "$(head -c 21 $T/b.age)" 'age-encryption.org/v1'
  check "another key does not open it" not sh -c "age -d -i $T/other $T/b.age > /dev/null"
  age -d -i $T/key $T/b.age | tar -tz > $T/list 2>/dev/null; check "the project is in it" grep -qx bakery/projects/shop/bread.txt $T/list; check "the chats are in it" grep -q '^bakery/.paseo/' $T/list; check "an agent's own chats are in it" grep -qx bakery/.claude/projects/note.txt $T/list
  check "no sign-in and no key is in it" not sh -c "age -d -i $T/key $T/b.age | tar -xzO | grep -aq trial-canary"
  is "the desk's key is not in it" "$(grep -E 'server/(door|browsers)\.json$' $T/list)" ''
  check "a wrong key is refused" not bakery backup --key nonsense --out $T/x.age; check "health tells of it" sh -c 'bakery health | grep -q "^backup: 20"'
  chmod 644 $T/key $T/other $T/b.age
}
restore_part() {
  loud "install on a second fresh machine" sh $T/bakery.sh install --from $B || { broke; return; }
  is "nothing of the first is there" "$(ls $H/projects)" ''
  check "another key restores nothing" not bakery restore $T/b.age --identity $T/other; check "and all still runs" healthy
  loud "restore, one command" bakery restore $T/b.age --identity $T/key || { broke; return; }
  check "a browser" enter; check "the desk answers" soon 60 state
  check "the project is there" grep -qx bread $H/projects/shop/bread.txt; check "with its history" sh -c "cd $H && runuser -u $ME -- git -C $H/projects/shop log -1 --format=%s | grep -qx Bread"; check "the chat is there" chat_there; check "the desk lists the project" sh -c "curl -s -b \"\$(cat $T/cookie)\" $D/live/state | grep -q shop"
  is "no sign-in came along" "$(ls $H/.claude/.credentials.json $H/.ssh 2>/dev/null)" ''
  loud "an agent starts in the fence" toy_run; loud "and gets out by no door" toy_shut
  check "health" healthy
  age -d -i $T/key $T/b.age > $T/plain.tgz; bakery restore - < $T/plain.tgz > $T/out 2>&1; is "restore from a file the owner opened elsewhere" $? 0
}
remove_part() {
  check "the desk is up before it" soon 120 state; p=$(systemctl show -p MainPID --value bakery-paseo bakery-desk | xargs)
  echo no | bakery remove > $T/out 2>&1; is "no yes: it says no" $? 1; check "nothing is removed" state; is "and nothing was stopped" "$(systemctl show -p MainPID --value bakery-paseo bakery-desk | xargs)" "$p"
  printf 'yes\n\n' > $T/say; loud "remove, and keep the data" sh -c "bakery remove < $T/say"
  is "the programs, services, profile and command are gone" "$(ls -d /opt/bakery /usr/local/sbin/bakery /etc/apparmor.d/bakery-bwrap /etc/systemd/system/bakery-* /etc/profile.d/bakery.sh 2>/dev/null)" ''
  is "nothing of it runs" "$(pgrep -u $ME)" ''; is "both ports are free" "$(ss -Hltn | grep -E ':(47911|6767) ')" ''; check "the data is there" grep -qx bread $H/projects/shop/bread.txt
  loud "install again finds it" sh $T/bakery.sh install --from $B; check "a browser" enter; check "the desk answers" soon 60 state; check "the chat is there" chat_there
  printf 'yes\nDELETE\n' > $T/say; loud "remove, and delete the data" sh -c "bakery remove < $T/say"
  is "the user and all of it are gone" "$(getent passwd $ME; ls -d $H /opt/bakery /var/lib/bakery 2>/dev/null)" ''
}
# Every check of a part is made, also after one that failed; only what cannot go on without the failed one is left out, and that is said.
off=; broke() { off=1; echo "FAIL the rest of this part: it needs the line above, so it was not tried"; }
"${1}_part"; [ -z "$off" ]; exit
