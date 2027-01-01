#!/bin/sh
# The Bakery on a Linux server without a screen (Ubuntu 24.04), or on Windows inside WSL2 with that Ubuntu (WSL2: NOT PROVEN yet, it never ran on a real one). First: sudo sh desk/linux/bakery.sh install   After that the command is there: sudo bakery <what>
#   install [--from <git address, bundle or folder>] [--commit <commit>] [--dry-run]    safe to run again: it does what is missing. --dry-run only says the steps
#   update [<commit>] [--from <...>]   to the newest commit, or that one. One that does not work is taken back at once
#   back [--without-chats]             to the one before. It stops where that one cannot read the chats of this one
#   open [--shut]                      a link for your browser, good once; --shut: all browsers out
#   agents                             which agent programs are here, and each maker's own sign-in command
#   fence                              puts the fence round programs that were added since, and tries it from inside
#   health                             up, disk, memory, version, fence, last backup. No words of a chat, no names of files
#   backup --key <age or ssh public key> [--out <file or ->]      everything but sign-ins, for that key's owner only
#   restore <file> --identity <key file> | restore -              - reads one that was opened elsewhere, so that key never comes here
#   remove                             takes the Bakery away. Asks before it deletes projects and chats
# How it stands: /opt/bakery belongs to root, so no agent changes the code that fences it. rel/<commit>/{code,node,tools}; "current" and "previous" point at two of them.
# The user "bakery" has no admin rights and no password; its home holds projects, chats and sign-ins. Both services listen on 127.0.0.1 only; nothing here opens a port or changes a firewall.
set -eu
OPT=/opt/bakery VAR=/var/lib/bakery ME=bakery HOME_=/home/bakery PORT=47911 ENGINE=6767 UNITS='bakery-paseo bakery-desk' LOG=/var/log/bakery-install.log
SELF=$(cd "$(dirname "$0")" && pwd -P)/$(basename "$0"); HERE=$(dirname "$SELF")
DRY=${DRY:-} N=${N:-0}
UPATH=$HOME_/.paseo/bakery-fence/outside:$HOME_/.local/bin:$OPT/current/tools/bin:$OPT/current/node/bin:/usr/local/bin:/usr/bin:/bin

die() { echo "Stopped: $*" >&2; exit 1; }
step() { N=$((N + 1)); echo "$N. $*"; [ -z "$DRY" ]; }
# <what is being done, in words> <command ...>: its output goes to the log, and when it fails its own last error is the reason
quietly() { doing=$1; shift; o=$(mktemp); if "$@" > "$o" 2>&1; then cat "$o" >> "$LOG"; rm -f "$o"; return 0; fi
  cat "$o" >> "$LOG"; e=$(grep -iE 'error|cannot|not found|denied|failed|^E:' "$o" | grep -v 'complete log of this run' | tail -n 1); [ -n "$e" ] || e=$(grep . "$o" | tail -n 1); rm -f "$o"
  die "$doing did not work: $(echo "${e:-it gave no reason}" | cut -c1-300). All of it: $LOG"; }
root() { [ "$(id -u)" = 0 ] || die "run it with sudo"; }
as() { (cd "$HOME_" && exec runuser -u "$ME" -- env -i HOME="$HOME_" USER="$ME" LOGNAME="$ME" SHELL=/bin/bash LANG=C.UTF-8 PATH="$UPATH" NODE_NO_WARNINGS=1 BAKERY_SERVICE=1 "$@"); }
here() { [ -L "$OPT/current" ] || die "the Bakery is not installed here"; }
rel() { basename "$(readlink "$OPT/$1" 2>/dev/null)" 2>/dev/null || true; }
arch() { case $(uname -m) in aarch64|arm64) echo arm64 ;; x86_64) echo x64 ;; *) die "no build for this processor: $(uname -m)" ;; esac; }
until_ok() { t=$(($1 * ${BAKERY_PATIENCE:-1})); shift; while ! "$@" > /dev/null 2>&1; do t=$((t - 1)); [ "$t" -gt 0 ] || return 1; sleep 1; done; }
wsl() { grep -qi microsoft /proc/sys/kernel/osrelease; }
# Whether this system keeps namespaces from ordinary programs, as Ubuntu's own kernel does. WSL's does not know the rule.
restricts() { [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" != 0 ]; }
# One at a time. The lock is held by this shell and goes with it.
lock() { [ -n "${BAKERY_LOCKED:-}" ] || { exec 9> /run/bakery.lock; flock -n 9 || die "another bakery command is at work"; export BAKERY_LOCKED=1; }; }

# ---- what an installation needs
checks() {
  [ "$(uname)" = Linux ] || die "this is not Linux"
  . /etc/os-release; [ "${ID:-}" = ubuntu ] && [ "${VERSION_ID:-}" = 24.04 ] || die "this needs Ubuntu 24.04, and here is ${PRETTY_NAME:-something else}"
  ! wsl || grep -qi wsl2 /proc/sys/kernel/osrelease || [ "$(uname -r | cut -d. -f1)" -ge 5 ] || die "this is WSL 1, which has no fence. In Windows: wsl --set-version ${WSL_DISTRO_NAME:-Ubuntu-24.04} 2"
  if [ ! -d /run/systemd/system ]; then ! wsl || die "systemd is off in this WSL. Put the two lines [boot] and systemd=true in /etc/wsl.conf, then in Windows: wsl --shutdown, and open Ubuntu again"; die "systemd does not run here"; fi
  ! restricts || [ -d /sys/kernel/security/apparmor ] || die "AppArmor does not run here"
  arch > /dev/null
  [ "$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)" -ge 1800 ] || die "it needs 2 GB of memory"
  [ "$(df -Pm /opt | awk 'NR==2 {print $4}')" -ge 4000 ] || die "it needs 4 GB of free disk"
  if [ ! -e "$VAR/ours" ]; then
    ! getent passwd "$ME" > /dev/null || die "a user named $ME is here already, and it is not ours"
    [ ! -e "$OPT" ] || die "$OPT is here already, and it is not ours"
    for p in $PORT $ENGINE; do [ -z "$(ss -Hltn "sport = :$p")" ] || die "port $p is taken by another program"; done
  fi
}
# What the bundled programs need from Ubuntu: libatomic1 is Node's, and a plain server lacks it; the others are there mostly. Read from every program in Node, Paseo and Bun, for arm64 and x64;
# libraries() asks again on the machine itself, for all of them at once.
PACKAGES='bubblewrap git curl ca-certificates xz-utils age apparmor libatomic1 libstdc++6 libgcc-s1 procps iproute2 python3'
libraries() {   # <folder with programs>: names what they need and this machine lacks
  as find "$1" -type f \( -name node -o -name bun -o -name claude -o -name '*.node' -o -name '*.so' -o -name '*.so.*' \) ! -name '*musl*' ! -path '*musl*' > "$OPT/look"
  lacks=; while read -r p; do for l in $(as ldd "$p" 2>/dev/null < /dev/null | awk '/not found/ {print $1}' | sort -u); do
    case " $lacks " in *" $l "*) continue ;; esac; [ -n "$(as find "$1" -name "$l" < /dev/null | head -n 1)" ] || lacks="$lacks $l"; done; done < "$OPT/look"; rm -f "$OPT/look"
  [ -z "$lacks" ] || die "Ubuntu lacks these libraries, which the Bakery's programs need:$lacks"
}
# The code: a bare copy of the repository, and from it one folder for each commit that ran here. Root's, readable by all.
fetch() {   # <from>
  src=$1
  [ -d "$OPT/repo.git" ] || git init -q --bare "$OPT/repo.git"
  if [ -d "$src" ]; then   # a folder may be another user's: git reads it only by this word, and only here
    git -c safe.directory='*' -C "$src" bundle create -q "$OPT/from.bundle" HEAD >> "$LOG" 2>&1 || die "no git repository at $src"; src=$OPT/from.bundle
  fi
  [ -e "$src" ] && [ "${src#/}" = "$src" ] && src=$(pwd)/$src
  git --git-dir="$OPT/repo.git" fetch -q --no-tags "$src" '+refs/heads/*:refs/heads/*' '+HEAD:refs/bakery/head' >> "$LOG" 2>&1 || die "could not fetch the code from $1"
  rm -f "$OPT/from.bundle"
}
commit() { git --git-dir="$OPT/repo.git" rev-parse -q --verify "${1:-refs/bakery/head}^{commit}" 2>/dev/null || die "no commit $1 there"; }
release() {   # <commit>: rel/<commit>, whole or not there
  r=$OPT/rel/$1; [ ! -d "$r" ] || return 0
  rm -rf "$r.new"; mkdir -p "$r.new/code"
  git --git-dir="$OPT/repo.git" archive "$1" > "$r.new/code.tar" || die "could not read commit $1"
  tar -xf "$r.new/code.tar" -C "$r.new/code"; rm "$r.new/code.tar"
  [ -f "$r.new/code/desk/linux/versions" ] || die "commit $1 is from before the Bakery ran on Linux"
  . "$r.new/code/desk/linux/versions"
  node_ "$NODE"; ln -s "../../node/$NODE" "$r.new/node"
  tools "$r.new/code/desk/linux/tools" "$NODE"; ln -s "../../tools/$TOOLS" "$r.new/tools"
  git --git-dir="$OPT/repo.git" log -1 --format='%H%n%s%n%cI' "$1" | "$OPT/node/$NODE/bin/node" -e 'const [commit, subject] = require("node:fs").readFileSync(0, "utf8").split("\n"); process.stdout.write(JSON.stringify({ commit, subject, at: new Date().toISOString(), source: process.argv[1] }))' "$OPT/repo.git" > "$r.new/code/build.json"
  chown -Rh root:root "$r.new"; chmod -R u=rwX,go=rX "$r.new"; mv "$r.new" "$r"
}
node_() {
  [ ! -d "$OPT/node/$1" ] || return 0
  a=$(arch); f=$OPT/node/$1.tar.xz; eval "sha=\$NODE_SHA_$a"; mkdir -p "$OPT/node"
  curl -fsSL --retry 3 -o "$f" "https://nodejs.org/dist/$1/node-$1-linux-$a.tar.xz" || die "nodejs.org did not give Node $1"
  echo "$sha  $f" | sha256sum -c --quiet - >> "$LOG" 2>&1 || { rm -f "$f"; die "Node $1 is not the file it should be"; }
  rm -rf "$OPT/node/$1.new"; mkdir "$OPT/node/$1.new"; tar -xJf "$f" -C "$OPT/node/$1.new" --strip-components=1 --no-same-owner; rm "$f"; chmod -R u=rwX,go=rX "$OPT/node" "$OPT/node/$1.new"
  libraries "$OPT/node/$1.new"; quietly "Starting Node $1" as "$OPT/node/$1.new/bin/node" --version; mv "$OPT/node/$1.new" "$OPT/node/$1"
}
# Paseo and Bun, from npm, each file by its checksum in the lock (../engine-get.ts, the same as on a Mac). Fetched and tried as the user without rights; then they are root's.
tools() {   # <folder with the lock> <node version>
  TOOLS=$(cat "$1/package-lock.json" "$1/../../engine-get.ts" | sha256sum | cut -c1-12)-$2; t=$OPT/tools/$TOOLS; [ ! -d "$t" ] || return 0
  w=$HOME_/.cache/bakery-tools; rm -rf "$w" "$t.new"; mkdir -p "$OPT/tools"; as mkdir -p "$w"
  for f in "$1/package-lock.json" "$1/../../engine-get.ts"; do cat "$f" | as sh -c "cat > '$w/$(basename "$f")'"; done
  quietly "Fetching Paseo and Bun from npm" as env PATH="$OPT/node/$2/bin:/usr/bin:/bin" node "$w/engine-get.ts" "$w/package-lock.json" "$w/engine" bun
  libraries "$w/engine"
  quietly "Starting Paseo" as env PATH="$OPT/node/$2/bin:/usr/bin:/bin" "$w/engine/bin/paseo" --version
  quietly "Starting Bun" as env PATH="$OPT/node/$2/bin:/usr/bin:/bin" "$w/engine/bin/bun" --version
  cp -a "$w/engine" "$t.new"; chown -Rh root:root "$t.new"; chmod -R u=rwX,go=rX "$t.new"; mv "$t.new" "$t"; rm -rf "$w"
}
point() { ln -sfn "rel/$2" "$OPT/$1.new"; mv -T "$OPT/$1.new" "$OPT/$1"; }

# ---- puts one release to work: run from that release's own copy of this file, by install, update, back and restore
desk_up() { p=$(systemctl show -p MainPID --value bakery-desk); [ "$p" != 0 ] && [ "$(curl -fsS -m 5 "http://127.0.0.1:$PORT/live/mac" | tr -dc 0-9)" = "$p" ]; }
engine_up() { [ "$(systemctl is-active bakery-paseo)" = active ] && as paseo plugin ls --json; }
fence_on() { as sh -c 'paseo plugin ls --json | node -e "const p = JSON.parse(require(\"node:fs\").readFileSync(0, \"utf8\")).find((x) => x.id === \"bakery-fence\"); process.exit(p?.status === \"running\" ? 0 : 1)"'; }
# Whatever the Bakery's user listens on, by any program: this machine only
inside_only() { for p in $PORT $ENGINE; do [ -n "$(ss -Hltn "sport = :$p")" ] || die "nothing listens on port $p"; done
  for x in $(ss -Hltne | grep -E "uid:$(id -u "$ME")( |$)" | awk '{print $4}'); do case $x in 127.*:*|'[::1]:'*) ;; *) systemctl stop $UNITS; die "it is open to the network at $x, so it was stopped" ;; esac; done; }
holds() { if ! said=$(as node "$OPT/current/code/desk/linux/prove.ts" 2>&1); then echo "$said" >&2; systemctl stop $UNITS 2>/dev/null || true; die "the fence does not hold, or no agent can start in it"; fi; echo "$said" | sed 's/^/   /'; }
# Another Paseo may move its chats as it starts, and the one before would then show none. So what it knows is kept until all of the new one works, and put back when it does not (engine-state.ts).
state_of() { as node "$OPT/rel/$1/code/desk/engine-state.ts" "$2" "$HOME_/.paseo"; }
undo() { c=$?; trap - EXIT; systemctl stop $UNITS 2>/dev/null || true; state_of "$1" back || echo "The chats could not be put back. They are in $HOME_/.paseo/before-update" >&2; exit "$c"; }
activate() {   # <commit> <engine too: yes or empty>
  kept=
  if step "Allow the fence's own program its namespaces: an AppArmor profile for $OPT/bin/bwrap"; then
    mkdir -p "$OPT/bin"; printf '#!/bin/sh\n# The system'\''s bubblewrap, by a path that has a profile (/etc/apparmor.d/bakery-bwrap).\nexec /usr/bin/bwrap "$@"\n' > "$OPT/bin/bwrap.new"
    chown root:"$ME" "$OPT/bin/bwrap.new"; chmod 750 "$OPT/bin/bwrap.new"; mv "$OPT/bin/bwrap.new" "$OPT/bin/bwrap"
    if restricts; then install -m 644 "$HERE/bakery-bwrap.apparmor" /etc/apparmor.d/bakery-bwrap; quietly "Loading the AppArmor profile" apparmor_parser -r -W /etc/apparmor.d/bakery-bwrap; else echo "   No profile needed: this system does not keep namespaces from programs"; fi
  fi
  if step "Use this version: ${1:-the newest commit}"; then
    eng=${2:-}; [ -e /etc/systemd/system/bakery-paseo.service ] && cmp -s "$HERE/bakery-paseo.service" /etc/systemd/system/bakery-paseo.service || eng=yes
    point current "$1"
  fi
  if step "Try the fence from inside. If it does not hold, nothing starts"; then holds; fi
  if step "Start Paseo as a service, on this machine only (127.0.0.1:$ENGINE), with its relay off"; then
    as sh -c 'umask 077; mkdir -p "$HOME/.paseo" "$HOME/projects"; [ -e "$HOME/.paseo/config.json" ] || printf "%s\n" "{\"version\":1,\"daemon\":{\"listen\":\"127.0.0.1:6767\",\"relay\":{\"enabled\":false}},\"features\":{\"dictation\":{\"enabled\":false},\"voiceMode\":{\"enabled\":false}}}" > "$HOME/.paseo/config.json"'
    for u in $UNITS; do install -m 644 "$HERE/$u.service" "/etc/systemd/system/$u.service"; done
    systemctl daemon-reload; quietly "Setting up the two services" systemctl enable $UNITS
    if [ -n "$eng" ] && [ -e "$HOME_/.paseo/paseo.db" ]; then
      systemctl stop bakery-paseo 2>/dev/null || true; state_of "$1" keep || die "there is no room to keep the chats safe while Paseo changes"
      kept=$1; trap 'undo "$kept"' EXIT
    fi
    if [ -n "$eng" ] || ! engine_up > /dev/null 2>&1; then systemctl restart bakery-paseo || die "Paseo did not start. See: journalctl -u bakery-paseo"; fi
    until_ok 90 engine_up || die "Paseo did not answer. See: journalctl -u bakery-paseo"
  fi
  if step "Put the fence round every agent program, and make Paseo refuse to run without it"; then
    said=$(as node "$OPT/current/code/desk/engine/setup.ts" 2>&1) || { echo "$said" >&2; die "the fence was not set up"; }
    echo "   $said"; quietly "Making Paseo refuse to run without the fence" as paseo plugin require bakery-fence
    until_ok 60 fence_on || die "Paseo runs without the fence"
  fi
  if step "Try the fence once more, now the way an agent starts"; then holds; fi
  if step "Start the desk as a service, on this machine only (127.0.0.1:$PORT)"; then
    systemctl restart bakery-desk || die "the desk did not start. See: journalctl -u bakery-desk"
    until_ok 90 desk_up || die "the desk did not answer. See: journalctl -u bakery-desk"
    until_ok 30 engine_up || die "Paseo did not stay up. See: journalctl -u bakery-paseo"
    inside_only
  fi
  [ -z "$kept" ] || { trap - EXIT; state_of "$kept" drop || true; }
}
self() { printf '#!/bin/sh\nexec sh %s/current/code/desk/linux/bakery.sh "$@"\n' "$OPT" > /usr/local/sbin/bakery.new; chmod 755 /usr/local/sbin/bakery.new; mv /usr/local/sbin/bakery.new /usr/local/sbin/bakery
  printf '# The Bakery'\''s own user finds its programs in a login shell too\n[ "$(id -un)" != %s ] || PATH="$HOME/.local/bin:%s/current/tools/bin:%s/current/node/bin:$PATH"\n' "$ME" "$OPT" "$OPT" > /etc/profile.d/bakery.sh; }
works() { N=$N sh "$OPT/rel/$1/code/desk/linux/bakery.sh" _activate "$1" "${2:-}"; }
same_engine() { [ -n "$1" ] && [ "$(readlink "$OPT/rel/$1/node")" = "$(readlink "$OPT/rel/$2/node")" ] && [ "$(readlink "$OPT/rel/$1/tools")" = "$(readlink "$OPT/rel/$2/tools")" ]; }
# From one release to another; back to the first when the second does not work.
go() {   # <commit>
  old=$(rel current); if same_engine "$old" "$1"; then e=; else e=yes; fi
  if works "$1" "$e"; then [ -z "$old" ] || [ "$old" = "$1" ] || point previous "$old"; self; tidy; return 0; fi
  [ -n "$old" ] && [ "$old" != "$1" ] || die "it does not run. Nothing was deleted; run install again once the reason is gone"
  echo "It does not work. Going back to $(name "$old")" >&2
  N=0 works "$old" yes || die "and the one before did not start either. See: journalctl -u bakery-desk -u bakery-paseo"
  die "the new version did not work, and $(name "$old") runs again"
}
name() { echo "$(echo "$1" | cut -c1-10) ($(git --git-dir="$OPT/repo.git" log -1 --format=%cs "$1" 2>/dev/null))"; }
# Only the two that are named stay, with their programs.
tidy() { for d in "$OPT"/rel/*; do b=$(basename "$d"); [ "$b" = "$(rel current)" ] || [ "$b" = "$(rel previous)" ] || rm -rf "$d"; done
  for k in node tools; do for d in "$OPT/$k"/*; do [ -d "$d" ] || continue; u=; for r in "$OPT"/rel/*; do [ "$(readlink -f "$r/$k")" != "$(readlink -f "$d")" ] || u=1; done; [ -n "$u" ] || rm -rf "$d"; done; done; }

install_() {
  from= want=
  while [ $# -gt 0 ]; do case $1 in --from) from=${2:?}; shift 2 ;; --commit) want=${2:?}; shift 2 ;; --dry-run) DRY=1; shift ;; *) die "unknown: $1" ;; esac; done
  [ -n "$from" ] || { [ -r "$VAR/from" ] && from=$(cat "$VAR/from"); } || { up=$(cd "$HERE/../.." && pwd -P); [ -e "$up/.git" ] && from=$up; } || true
  [ -n "$from" ] || die "say where the code is: --from <git address, bundle or folder>"
  [ -z "$DRY" ] || echo "Only the steps. Nothing is changed."
  if [ -z "$DRY" ]; then root; lock; fi
  if step "Look at this machine: Ubuntu 24.04, 2 GB of memory, 4 GB of free disk, two free ports"; then checks; : >> "$LOG"; chmod 600 "$LOG"; fi
  if step "Install from Ubuntu: $PACKAGES"; then
    # needrestart, which a server has, neither asks nor restarts anything: other programs here are not ours to restart
    export DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1 NEEDRESTART_MODE=l
    until_ok 60 apt-get update -q || quietly "Loading Ubuntu's list of packages" apt-get update -q
    quietly "Installing packages from Ubuntu" apt-get install -y -q -o DPkg::Lock::Timeout=300 $PACKAGES
  fi
  if step "Make the user \"$ME\", without admin rights and without a password"; then
    mkdir -p "$VAR" "$OPT"; : > "$VAR/ours"
    getent passwd "$ME" > /dev/null || quietly "Making the user $ME" useradd --create-home --user-group --shell /bin/bash --comment 'The Bakery' "$ME"
    chmod 750 "$HOME_"; ! id -nG "$ME" | tr ' ' '\n' | grep -Eqx 'sudo|admin|adm|docker|lxd|root' || die "the user $ME has admin rights here"
  fi
  if step "Fetch the code from $from"; then case $from in /*|*:*) ;; *) from=$(cd "$(dirname "$from")" && pwd -P)/$(basename "$from") ;; esac; fetch "$from"; echo "$from" > "$VAR/from"; want=$(commit "$want"); fi
  if step "Fetch Node from nodejs.org, and Paseo and Bun from npm, each checked by its checksum"; then release "$want"; fi
  if [ -n "$DRY" ]; then activate "$want"; echo "Then it says which agent programs are here. It installs none and signs in to none."; return 0; fi
  go "$want"
  echo; echo "The Bakery runs: $(name "$want")"; agents; echo; echo "To open it in your browser: sudo bakery open"
  ! wsl || echo "Keep projects in Linux, not on C:. When Windows stops WSL, the Bakery stops too, and comes back when you open Ubuntu."
}
update() {
  from= want=
  while [ $# -gt 0 ]; do case $1 in --from) from=${2:?}; shift 2 ;; --dry-run) DRY=1; shift ;; -*) die "unknown: $1" ;; *) want=$1; shift ;; esac; done
  root; here; lock; [ -n "$from" ] || from=$(cat "$VAR/from"); case $from in /*) [ -e "$from" ] || die "to update, run the line again that you installed it with" ;; esac
  old=$(rel current); echo "Now: $(name "$old")"
  if step "Fetch the code from $from"; then fetch "$from"; echo "$from" > "$VAR/from"; want=$(commit "$want"); [ "$want" != "$old" ] || { echo "This is the newest already."; return 0; }; echo "   $(name "$want"), $(git --git-dir="$OPT/repo.git" rev-list --count "$old..$want") commits newer"; fi
  if step "Fetch the programs it needs, where they are others"; then release "$want"; fi
  if [ -n "$DRY" ]; then activate "$want"; return 0; fi
  go "$want"; echo "Updated to $(name "$want"). To go back: sudo bakery back"
}
# Paseo 0.23 moves the chats to where 0.22 does not look
old_paseo() { grep -qE '"version": *"0\.([0-9]|1[0-9]|2[0-2])\.' "$OPT/rel/$1/tools/node_modules/@getpaseo/cli/package.json"; }
back() { root; here; lock; to=$(rel previous); [ -n "$to" ] && [ -d "$OPT/rel/$to" ] || die "there is no earlier version"
  [ "${1:-}" = --without-chats ] || [ ! -e "$HOME_/.paseo/agents.migrated" ] || ! old_paseo "$to" || die "the version before cannot read your chats, and would show none. They are not deleted, and show again after an update. To go back all the same: sudo bakery back --without-chats"
  echo "Back to $(name "$to")"; go "$to"; echo "Back on $(name "$to")"; }

# ---- the way in, the agent programs, health
open_() {
  root; here
  if [ "${1:-}" = --shut ]; then as node "$OPT/current/code/desk/enter.ts" --shut; echo "All browsers are out."; return 0; fi
  code=$(as node "$OPT/current/code/desk/enter.ts") || die "the desk gave no link"
  if wsl; then echo "In your browser in Windows, within ten minutes, once:  http://localhost:$PORT/live/enter?code=$code"; return 0; fi
  echo "1. On your own computer, and leave it open:  ssh -N -L 47921:127.0.0.1:$PORT ${SUDO_USER:-root}@$(hostname)"
  echo "2. In your browser there, within ten minutes, once:  http://127.0.0.1:47921/live/enter?code=$code"
}
has() { as sh -c "command -v $1" > /dev/null 2>&1; }
agents() {
  echo "Agent programs here. You sign in to each yourself, with its maker's own command, after: sudo -iu $ME"
  for l in 'claude|Claude Code|claude auth login' 'codex|Codex|codex login --device-auth' 'grok|Grok|grok login' 'omp|Oh My Pi|omp login'; do
    p=${l%%|*} r=${l#*|}; if has "$p"; then echo "  ${r%%|*}: here. To sign in: ${r#*|}"; else echo "  ${r%%|*}: not here"; fi
  done
}
health() {
  root; here; ok=0; line() { echo "$1: $2"; }
  if desk_up; then line up yes; else line up NO; ok=1; fi
  if engine_up > /dev/null 2>&1; then line paseo yes; else line paseo NO; ok=1; fi
  d=$(df -P "$HOME_" | awk 'NR==2 {print $5}' | tr -d %); line disk "$d% used"; [ "$d" -lt 90 ] || ok=1
  line memory "$(awk '/MemTotal/ {t=$2} /MemAvailable/ {a=$2} END {print int((t-a)*100/t)}' /proc/meminfo)% used"
  line version "$(rel current | cut -c1-10)"
  if as node "$OPT/current/code/desk/linux/prove.ts" --quiet > /dev/null 2>&1 && fence_on; then line fence proven; else line fence 'NOT PROVEN'; ok=1; fi
  line backup "$(cat "$VAR/last-backup" 2>/dev/null || echo none)"
  return $ok
}
fence_() { root; here; lock; N=0; as node "$OPT/current/code/desk/engine/setup.ts" || die "the fence was not set up"; as node "$OPT/current/code/desk/linux/prove.ts" || die "the fence does not hold"; }

# ---- a backup, for the owner of a key only. Sign-ins and keys stay out: after a restore the person signs in again.
LEFT_OUT='.cache .npm .bun .ssh .gnupg .aws .azure .kube .docker .netrc .npmrc .pypirc .git-credentials .gemini .cursor .wrangler .vercel .supabase .talos .password-store .terraformrc .config/gh .config/git/credentials .config/gcloud .config/op .config/stripe .config/sops .cargo/credentials .cargo/credentials.toml .claude.json .claude/.credentials.json .codex/auth.json .grok/auth.json .omp/agent/agent.db .omp/agent/agent.db-wal .omp/agent/agent.db-shm .omp/profiles .local/share/keyrings .paseo/paseo.pid .local/share/bakery-desk/server/door.json .local/share/bakery-desk/server/enter.json .local/share/bakery-desk/server/browsers.json'
backup() {
  key= out=
  while [ $# -gt 0 ]; do case $1 in --key) key=${2:?}; shift 2 ;; --out) out=${2:?}; shift 2 ;; *) die "unknown: $1" ;; esac; done
  root; here; lock; umask 077
  case $key in age1*|'ssh-ed25519 '*) ;; '') die "say for whose key: --key <age or ssh-ed25519 public key>" ;; *) die "that is no public key of age or ssh-ed25519" ;; esac
  at=$(date -u +%Y-%m-%dT%H:%M:%SZ); [ -n "$out" ] || { mkdir -p /var/backups/bakery; out=/var/backups/bakery/bakery-$at.age; }
  w=$(mktemp -d); trap 'for u in $UNITS; do systemctl thaw $u 2>/dev/null || true; done; rm -rf "$w"' EXIT; trap 'exit 1' INT TERM HUP
  printf 'bakery-backup 1\ncommit %s\nat %s\n' "$(rel current)" "$at" > "$w/bakery-backup.txt"
  for x in $LEFT_OUT; do echo "bakery/$x"; done > "$w/out"
  # Everything of the Bakery stands still while it is read, agents too; they go on afterwards and notice nothing but the pause.
  for u in $UNITS; do [ "$(systemctl is-active $u)" != active ] || systemctl freeze $u >&2 || die "$u did not stand still"; done
  part=$out; [ "$out" = - ] || part=$out.part
  pack() { { tar -cz --anchored --no-wildcards --exclude-from="$w/out" --warning=no-file-ignored -C "$w" bakery-backup.txt -C /home bakery 2> "$w/err"; echo $? > "$w/rc"; } | age -r "$key"; }
  if [ "$out" = - ]; then pack || die "age did not encrypt it"; else pack > "$part" || { rm -f "$part"; die "age did not encrypt it"; }; fi
  [ "$(cat "$w/rc")" = 0 ] || { [ "$out" = - ] || rm -f "$part"; die "not all could be read"; }
  if [ "$out" != - ]; then mv "$part" "$out"; echo "Backup: $out, $(du -h "$out" | cut -f1). Only the owner of that key can open it."; fi
  echo "$at" > "$VAR/last-backup"
}
restore() {
  file=${1:-}; id=; [ -n "$file" ] || die "which file?"; shift; while [ $# -gt 0 ]; do case $1 in --identity) id=${2:?}; shift 2 ;; *) die "unknown: $1" ;; esac; done
  root; here; lock; new=/home/bakery.new; kept=/home/bakery.before-$(date -u +%Y%m%d%H%M%S)
  [ "$file" = - ] || { [ -r "$file" ] || die "no file $file"; [ -n "$id" ] || die "with which key? --identity <key file>"; }
  rm -rf "$new"; install -d -o "$ME" -g "$ME" -m 750 "$new"
  # Opened as the user without rights, so nothing in it lands elsewhere
  unpack() { runuser -u "$ME" -- tar -xz --no-same-owner -C "$new"; }
  if [ "$file" = - ]; then unpack || { rm -rf "$new"; die "that is no backup, or it is not whole"; }
  else w=$(mktemp -d); { age -d -i "$id" "$file"; echo $? > "$w/rc"; } | unpack || { rm -rf "$new" "$w"; die "that key does not open it, or it is not whole"; }; r=$(cat "$w/rc"); rm -rf "$w"; [ "$r" = 0 ] || { rm -rf "$new"; die "that key does not open it, or it is not whole"; }; fi
  [ "$(head -n 1 "$new/bakery-backup.txt" 2>/dev/null)" = 'bakery-backup 1' ] && [ -d "$new/bakery/.paseo" ] || { rm -rf "$new"; die "that is no backup of a Bakery"; }
  echo "A backup of $(sed -n 's/^at //p' "$new/bakery-backup.txt"). What is here now is kept in $kept"
  systemctl stop $UNITS; pkill -KILL -u "$ME" || true
  mv "$HOME_" "$kept"; mv "$new/bakery" "$HOME_"; rm -rf "$new"; chown "$ME:$ME" "$HOME_"; chmod 750 "$HOME_"
  if works "$(rel current)" yes; then echo "Restored. Sign in to your agent programs again: sudo bakery agents"; return 0; fi
  systemctl stop $UNITS; pkill -KILL -u "$ME" || true; mv "$HOME_" "$HOME_.failed"; mv "$kept" "$HOME_"; N=0 works "$(rel current)" yes || true; rm -rf "$HOME_.failed"
  die "it did not run with that backup. What was here before is back"
}
# Typed at a terminal, the person's Enter ends the line; from a pipe nothing does
answer() { read -r a || a=; [ -t 0 ] || echo; }
remove() {
  root; [ -e "$VAR/ours" ] || die "the Bakery is not installed here"; lock
  echo "This takes the Bakery off this machine: its two services, its programs in $OPT and its AppArmor profile. Ubuntu's own packages stay."
  printf 'Go on? Type yes: '; answer; [ "$a" = yes ] || die "nothing was removed"
  printf 'Delete the projects, chats and sign-ins in %s too? They cannot be brought back. Type DELETE, or press Enter to keep them: ' "$HOME_"; answer
  step "Stop the services"; for u in $UNITS; do systemctl disable --now $u 2>/dev/null || true; rm -f "/etc/systemd/system/$u.service"; done; systemctl daemon-reload; pkill -KILL -u "$ME" || true
  step "Take away the profile, the programs and the command"
  [ ! -e /etc/apparmor.d/bakery-bwrap ] || { apparmor_parser -R /etc/apparmor.d/bakery-bwrap 2>/dev/null || true; rm -f /etc/apparmor.d/bakery-bwrap; }
  rm -rf "$OPT" /usr/local/sbin/bakery /etc/profile.d/bakery.sh "$LOG" /tmp/bk-heavy.lock
  if [ "$a" = DELETE ]; then step "Delete the user $ME and $HOME_"; sleep 1; userdel -r "$ME" 2>/dev/null || true; ! getent passwd "$ME" > /dev/null || die "the user $ME is still here"; rm -rf "$VAR" "$HOME_" "$HOME_".before-*
  else echo "Kept: $HOME_ and the user $ME. Install again and all is there."; fi
  [ ! -d /var/backups/bakery ] || echo "Your backups stay in /var/backups/bakery."
  echo "Removed."
}

main() {
  what=${1:-}; [ $# = 0 ] || shift
  case $what in
    install) install_ "$@" ;; update) update "$@" ;; back) back "$@" ;; open) open_ "$@" ;; agents) root; here; agents ;; fence) fence_ ;; health) health ;;
    backup) backup "$@" ;; restore) restore "$@" ;; remove) remove ;;
    _activate) root; [ -n "${BAKERY_LOCKED:-}" ] || die "not by hand"; activate "$@" ;;
    *) sed -n '2,12p' "$SELF" | sed 's/^# \{0,1\}//'; [ -z "$what" ] || exit 1 ;;
  esac
}
main "$@"; exit
