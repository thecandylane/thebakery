#!/bin/sh
# Gets The Bakery:  curl -fsSL https://bakery.lookit.space/install | sh      Run it again to update.
# On a Mac: the app, into Applications, without admin rights. On an Ubuntu 24.04 server: the Bakery as two services; that needs sudo.
# The files come from the release on GitHub that has the version as its tag, and each is checked against the sum written here. Nothing is counted and nothing is sent. desk/line.sh fills in what stands in the first lines.
the_bakery() {
  set -eu
  FROM=${BAKERY_FROM:-https://github.com/thecandylane/thebakery/releases/download} VERSION=0.0.0
  MAC_arm64=none MAC_x64=none LINUX=none
  APPS=${BAKERY_APPS:-/Applications} OS_FILE=${BAKERY_OS_FILE:-/etc/os-release}   # a trial names its own, as it does the address

  stop() { echo "Stopped: $*" >&2; exit 1; }
  get() {   # <name> <sum>: into $W, and only when it is the file it should be
    [ "$2" != none ] || stop "there is no build for this computer yet."
    echo "Getting The Bakery $VERSION..."
    # Without --retry: with it the curl of macOS 27.3 (8.14.1) says a download that was cut went well
    curl -fL --progress-bar -o "$W/$1" "$FROM/$VERSION/$1" || stop "the download broke off. Check your connection and run the line again."
    if command -v sha256sum > /dev/null; then sum=$(sha256sum < "$W/$1"); else sum=$(shasum -a 256 < "$W/$1"); fi
    [ "${sum%% *}" = "$2" ] || stop "the download is not the file it should be. Nothing was installed."
  }
  mac() {
    [ "$(id -u)" != 0 ] || stop "on a Mac, run it without sudo."
    [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 13 ] || stop "The Bakery needs macOS 13 or newer."
    case $(uname -m) in arm64) cpu=arm64 ;; *) cpu=x64; [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = 0 ] || cpu=arm64 ;; esac   # a terminal under Rosetta says x86_64
    to=$APPS; [ -w "$APPS" ] || to=$HOME/Applications
    [ -e "$APPS/The Bakery.app" ] || [ ! -e "$HOME/Applications/The Bakery.app" ] || to=$HOME/Applications   # an update goes where it is
    mkdir -p "$to"; app="$to/The Bakery.app" new="$to/.The Bakery.new" old="$to/.The Bakery.old"
    [ "$(df -Pm "$to" | awk 'NR==2 {print $4}')" -ge 2000 ] || stop "it needs 2 GB of free disk."
    eval "sum=\$MAC_$cpu"; name=The-Bakery-$VERSION-$cpu.dmg; get "$name" "$sum"
    mkdir "$W/disk"; DISK=$W/disk
    # Without its own check of the image, which ours has done. It may say it failed and open the disk a moment later: the disk itself is looked at
    for _ in 1 2 3; do hdiutil attach -noverify -nobrowse -readonly -mountpoint "$DISK" "$W/$name" > /dev/null 2>&1 || sleep 1; [ ! -d "$DISK/The Bakery.app" ] || break; done
    [ -d "$DISK/The Bakery.app" ] || stop "the disk image did not open."
    rm -rf "$new" "$old"; ditto "$DISK/The Bakery.app" "$new" || { rm -rf "$new"; stop "the app could not be copied to $to."; }
    # The window of the version before closes. Its server goes on, and the new app ends it.
    pid=$(pgrep -U "$(id -u)" -f "^$app/Contents/MacOS/The Bakery" || true); [ -z "$pid" ] || { kill $pid 2> /dev/null || true; sleep 2; }
    if [ -e "$app" ]; then mv "$app" "$old" || { rm -rf "$new"; stop "macOS did not let me replace $app. Move it to the Trash and run the line again."; }; fi
    mv "$new" "$app" || { [ ! -e "$old" ] || mv "$old" "$app"; stop "the app could not be put in $to."; }
    rm -rf "$old"
    echo "The Bakery is in $to. It opens now."; open "$app"
  }
  linux() {
    [ -r "$OS_FILE" ] || stop "$ONLY"
    # shellcheck disable=SC1090
    ( . "$OS_FILE"; [ "${ID:-}" = ubuntu ] && [ "${VERSION_ID:-}" = 24.04 ] ) || stop "$ONLY"
    case $(uname -m) in aarch64|arm64|x86_64) ;; *) stop "$ONLY" ;; esac
    SUDO=; if [ "$(id -u)" != 0 ]; then command -v sudo > /dev/null || stop "it needs sudo, or run it as root."; SUDO=sudo; fi
    echo "This needs admin rights (sudo). It installs packages from Ubuntu, makes a user named bakery and starts two services. Nothing is open to the network."
    get "the-bakery-$VERSION-linux.tar" "$LINUX"; tar -xf "$W/the-bakery-$VERSION-linux.tar" -C "$W"
    had=; [ ! -e /usr/local/sbin/bakery ] || had=1
    # What it reads is not this script, which still comes in through the pipe; sudo asks for the password on the terminal itself
    $SUDO sh "$W/bakery.sh" install --from "$W/code.bundle" < /dev/null
    [ -n "$had" ] || { echo; $SUDO bakery open < /dev/null; }
  }
  ONLY="The Bakery runs on a Mac (macOS 13 or newer) and on Ubuntu 24.04."
  W=$(mktemp -d "${TMPDIR:-/tmp}/bakery.XXXXXX") DISK=
  trap '[ -z "$DISK" ] || hdiutil detach "$DISK" -force > /dev/null 2>&1 || true; rm -rf "$W"' EXIT; trap 'exit 130' HUP INT TERM
  case $(uname) in Darwin) mac ;; Linux) linux ;; *) stop "$ONLY" ;; esac
}
the_bakery
