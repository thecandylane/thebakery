#!/bin/sh
# sh desk/mac/build.sh [--arch arm64|x64] [--out <folder>]: makes "The Bakery.app" and its disk image from the last commit. Needs a Mac with Apple's command line tools, and nothing else: no Node, no Bun, no packager.
# The app is Electron's own prebuilt one with our name, our code in Contents/Resources/app, and beside it Node and Bun, each checked by its maker's checksum (versions).
# Either processor's app can be made on either. Signing and notarising: sign.sh, which does it only where a certificate is.
# BAKERY_CACHE: where the downloads stay (about 200 MB for one processor). It installs nothing, starts nothing of what it made, and never writes over an earlier build: that one is yours to move away.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd -P); REPO=$(cd "$HERE/../.." && pwd -P); . "$HERE/versions"
die() { echo "Stopped: $*" >&2; exit 1; }
[ "$(uname)" = Darwin ] || die "this needs a Mac"
case $(uname -m) in arm64) MINE=arm64 ;; *) MINE=x64 ;; esac
ARCH=$MINE OUT=$REPO/dist
while [ $# -gt 0 ]; do case $1 in --arch) ARCH=${2:?}; shift 2 ;; --out) OUT=${2:?}; shift 2 ;; *) die "unknown: $1" ;; esac; done
case $ARCH in arm64|x64) ;; *) die "no build for $ARCH" ;; esac
CACHE=${BAKERY_CACHE:-$HOME/Library/Caches/bakery-mac-build}; mkdir -p "$CACHE" "$OUT"; OUT=$(cd "$OUT" && pwd -P)
TO=$OUT/$ARCH DMG=$OUT/The-Bakery-$VERSION-$ARCH.dmg
for f in "$TO" "$DMG"; do [ ! -e "$f" ] || die "$f is there already: move it to the Trash first"; done
[ "$(df -Pm "$OUT" | awk 'NR==2 {print $4}')" -ge 3000 ] || die "it needs 3 GB of free disk"
COMMIT=$(git -C "$REPO" rev-parse HEAD) || die "no git repository at $REPO"
[ -z "$(git -C "$REPO" status --porcelain --untracked-files=no --ignore-submodules=all)" ] || echo "Changes that are not committed are not in it."
W=$(mktemp -d "$OUT/.work.XXXXXX"); trap 'rm -rf "${W:?}"' EXIT; trap 'exit 1' HUP INT TERM

get() {   # <address> <name> <checksum>: into the cache, and only when it is the file its maker published
  f=$CACHE/$2; [ -f "$f" ] || { echo "Fetching $2"; curl -fsSL --retry 3 -o "$f.part" "$1" || die "could not fetch $1"; mv "$f.part" "$f"; }
  echo "$3  $f" | shasum -a 256 -c - > /dev/null 2>&1 || { rm -f "$f"; die "$2 is not the file it should be. It was thrown away"; }
}
of() { eval "printf %s \"\$$1_SHA_$2\""; }
node_() { get "https://nodejs.org/dist/$NODE/node-$NODE-darwin-$1.tar.xz" "node-$NODE-darwin-$1.tar.xz" "$(of NODE "$1")"; mkdir "$W/node-$1"; tar -xJf "$CACHE/node-$NODE-darwin-$1.tar.xz" -C "$W/node-$1" --strip-components=1; }

node_ "$ARCH"; [ "$ARCH" = "$MINE" ] || node_ "$MINE"   # one of them draws the icon here
case $ARCH in arm64) b=aarch64 ;; *) b=x64 ;; esac
get "https://github.com/oven-sh/bun/releases/download/bun-v$BUN/bun-darwin-$b.zip" "bun-v$BUN-darwin-$b.zip" "$(of BUN "$ARCH")"
get "https://raw.githubusercontent.com/oven-sh/bun/bun-v$BUN/LICENSE.md" "bun-v$BUN-LICENSE.md" "$BUN_LICENSE_SHA"
get "https://github.com/electron/electron/releases/download/v$ELECTRON/electron-v$ELECTRON-darwin-$ARCH.zip" "electron-v$ELECTRON-darwin-$ARCH.zip" "$(of ELECTRON "$ARCH")"
mkdir "$W/bun" "$W/electron"; ditto -xk "$CACHE/bun-v$BUN-darwin-$b.zip" "$W/bun"; ditto -xk "$CACHE/electron-v$ELECTRON-darwin-$ARCH.zip" "$W/electron"

echo "Putting it together: $NAME $VERSION for $ARCH, commit $(echo "$COMMIT" | cut -c1-10)"
mkdir "$W/image"; APP="$W/image/$NAME.app"; mv "$W/electron/Electron.app" "$APP"; C=$APP/Contents; R=$C/Resources
# Electron's docs (application-distribution): the app, its helpers and their programs carry one name, and Electron finds the helpers by it.
put() { plutil -replace "$2" -string "$3" "$1"; }
name() { put "$1" CFBundleName "$2"; put "$1" CFBundleDisplayName "$2"; put "$1" CFBundleExecutable "$2"; put "$1" CFBundleIdentifier "$3"; put "$1" CFBundleShortVersionString "$VERSION"; put "$1" CFBundleVersion "$VERSION"; }
mv "$C/MacOS/Electron" "$C/MacOS/$NAME"; P=$C/Info.plist; name "$P" "$NAME" "$ID"
for h in '' ' (GPU)' ' (Plugin)' ' (Renderer)'; do
  to="$C/Frameworks/$NAME Helper$h.app"; mv "$C/Frameworks/Electron Helper$h.app" "$to"; mv "$to/Contents/MacOS/Electron Helper$h" "$to/Contents/MacOS/$NAME Helper$h"
  name "$to/Contents/Info.plist" "$NAME Helper$h" "$ID.helper$(printf %s "$h" | tr -d ' ()' | sed 's/^./.&/')"
done
put "$P" NSMicrophoneUsageDescription "To dictate a message to an agent"
plutil -remove ElectronAsarIntegrity "$P"; rm "$R/default_app.asar" "$R/electron.icns"
"$W/node-$MINE/bin/node" --no-warnings "$REPO/desk/icon.ts" "$W/icon.iconset"; iconutil -c icns "$W/icon.iconset" -o "$R/bakery.icns"; put "$P" CFBundleIconFile bakery.icns

# The code as it was committed, without what only its makers need.
mkdir "$R/app"
git -C "$REPO" archive -o "$W/code.tar" "$COMMIT" -- . ':(exclude)portal' ':(exclude)desk/e2e' ':(exclude)client/smoke' ':(exclude,glob)desk/linux/*' ':(exclude)desk/get.sh' ':(exclude)desk/line.sh' ':(exclude)desk/mac/prove.mjs' ':(exclude)desk/mac/the-bakery.rb' ':(exclude)desk/mac/*.sh' ':(exclude)*.check.ts' ':(exclude)*.smoke.ts' ':(exclude)*.fixture.ts' \
  ':(exclude)AGENTS.md' ':(exclude)CLAUDE.md' ':(exclude).gitignore' ':(exclude)app/package.json' ':(exclude)app/package-lock.json'
tar -xf "$W/code.tar" -C "$R/app"
printf '{ "name": "the-bakery", "productName": "%s", "version": "%s", "type": "module", "main": "desk/mac/main.mjs" }\n' "$NAME" "$VERSION" > "$R/app/package.json"
printf '{ "commit": "%s", "subject": "%s %s", "at": "%s", "source": "", "app": "%s+%s" }\n' "$COMMIT" "$NAME" "$VERSION" "$(git -C "$REPO" log -1 --format=%cI "$COMMIT")" "$VERSION" "$(echo "$COMMIT" | cut -c1-10)" > "$R/app/build.json"
# Node with npm (a workflow's first run fetches its libraries with it), without its headers and manuals.
mkdir -p "$R/node/lib/node_modules" "$R/bun" "$R/licenses"
mv "$W/node-$ARCH/bin" "$R/node/bin"; mv "$W/node-$ARCH/lib/node_modules/npm" "$R/node/lib/node_modules/npm"
mv "$W/bun/bun-darwin-$b/bun" "$R/bun/bun"
cp "$W/node-$ARCH/LICENSE" "$R/licenses/Node.txt"; cp "$CACHE/bun-v$BUN-LICENSE.md" "$R/licenses/Bun.txt"; cp "$W/electron/LICENSE" "$R/licenses/Electron.txt"; cp "$W/electron/LICENSES.chromium.html" "$R/licenses/Chromium.html"
# The LGPL wants its text and the source of what it covers named. lgpl.txt names exact versions, so it must fit the ones above.
for v in "Bun $BUN " "Electron $ELECTRON "; do grep -qF "$v" "$HERE/lgpl.txt" || die "desk/mac/lgpl.txt is of another version than $v"; done
cp "$HERE/lgpl.txt" "$R/licenses/LGPL-parts.txt"; cp "$HERE/LGPL-2.1.txt" "$R/licenses/LGPL-2.1.txt"
chmod -R u=rwX,go=rX "$APP"; chmod 755 "$R/bun/bun"; xattr -cr "$APP"

sh "$HERE/sign.sh" app "$APP"
# Made without "hdiutil create", which needs rights a fenced program has not, and with nothing to see in the Finder. makehybrid leaves a mark of the Finder on every file, which the strict check of a signature refuses: it is taken off again.
# hdiutil may say it failed after a pause of its process (heavy makes those), with its work done: so the disk itself is looked at, and nothing is cleared while it is open.
held() { mount | grep -qF " on $W/disk ("; }
hd() { hdiutil "$@" > /dev/null 2> "$W/said" || hdiutil "$@" > /dev/null 2> "$W/said" || die "hdiutil $1: $(cat "$W/said")"; }
shut() { for _ in 1 2 3 4 5; do held || return 0; hdiutil detach "$W/disk" "$@" > /dev/null 2>&1 || sleep 1; done; ! held; }
trap 'if shut -force; then rm -rf "${W:?}"; else echo "Still open: $W/disk" >&2; fi' EXIT
ln -s /Applications "$W/image/Applications"; mkdir "$W/disk"
hd makehybrid -ov -hfs -hfs-volume-name "$NAME" -o "$W/raw.dmg" "$W/image"; hd convert -ov "$W/raw.dmg" -format UDRW -o "$W/rw.dmg"
hd resize -size "$(($(stat -f %z "$W/rw.dmg") / 1048576 + 64))m" "$W/rw.dmg"   # it is made without any room, and taking the marks off needs some
hdiutil attach -nobrowse -readwrite -mountpoint "$W/disk" "$W/rw.dmg" > /dev/null 2>&1 || for _ in 1 2 3 4 5 6 7 8 9 10; do held && break; sleep 1; done   # it may still be on its way
held || die "the image did not open"
xattr -cr "$W/disk"; codesign --verify --deep --strict "$W/disk/$NAME.app" || die "the app in the image is not the one that was signed"
shut || die "the image did not close"; hd convert -ov "$W/rw.dmg" -format ULMO -o "$DMG"
sh "$HERE/sign.sh" image "$DMG"
hd verify "$DMG"
mkdir "$TO"; mv "$APP" "$TO/"
echo "$TO/$NAME.app   $(du -sm "$TO/$NAME.app" | cut -f1) MB"; echo "$DMG   $(du -m "$DMG" | cut -f1) MB"; echo "sha256 $(shasum -a 256 "$DMG" | cut -d' ' -f1)"
BAKERY_ADDRESS=${BAKERY_ADDRESS:-} sh "$REPO/desk/line.sh" "$OUT"   # and what the one line needs (get.sh)
