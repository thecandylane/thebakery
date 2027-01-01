#!/bin/sh
# sh desk/line.sh [folder]: makes what the one line needs from the last commit, in <folder> (dist): "install" (get.sh with address, version and sums filled in) and <version>/ with the files it gets. mac/build.sh runs it after each image.
# The files of <version>/ go to the release on GitHub with the version as its tag, and "install" to the website (INSTALL in portal/build.ts). BAKERY_ADDRESS names another place for the files, https only. Both images are taken from <folder>, and only one that was made from this commit; without one, that Mac hears there is no build for it yet.
# The code for Linux goes out as one commit without a past: who gets the Bakery gets no history of how it was made.
set -eu
REPO=$(cd "$(dirname "$0")/.." && pwd -P); . "$REPO/desk/mac/versions"
die() { echo "Stopped: $*" >&2; exit 1; }
OUT=${1:-$REPO/dist}; mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd -P); HOST=https://github.com/thecandylane/thebakery/releases/download; ADDRESS=${BAKERY_ADDRESS:-$HOST}
case $ADDRESS in *[!A-Za-z0-9.:/_-]*) die "that is no address" ;; https://*|http://127.0.0.1:*) ;; *) die "the address begins with https://" ;; esac
COMMIT=$(git -C "$REPO" rev-parse HEAD) TO=$OUT/$VERSION; mkdir -p "$TO"
W=$(mktemp -d "${TMPDIR:-/tmp}/bakery.XXXXXX"); trap 'rm -rf "${W:?}"' EXIT; trap 'exit 1' HUP INT TERM
sum() { shasum -a 256 < "$1" | cut -d' ' -f1; }

mkdir "$W/code" "$W/tar"
git -C "$REPO" archive "$COMMIT" -- . ':(exclude)portal' ':(exclude)desk/e2e' ':(exclude)client/smoke' ':(exclude)desk/linux/trial*' ':(exclude)desk/mac/prove.mjs' ':(exclude)*.check.ts' ':(exclude)*.smoke.ts' ':(exclude)*.fixture.ts' ':(exclude)AGENTS.md' ':(exclude)CLAUDE.md' > "$W/code.tar"
tar -xf "$W/code.tar" -C "$W/code"
WHEN=$(git -C "$REPO" log -1 --format=%cI "$COMMIT")
g() { GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_AUTHOR_NAME="$NAME" GIT_AUTHOR_EMAIL=bakery@localhost GIT_COMMITTER_NAME="$NAME" GIT_COMMITTER_EMAIL=bakery@localhost GIT_AUTHOR_DATE=$WHEN GIT_COMMITTER_DATE=$WHEN git -C "$W/code" -c core.hooksPath=/dev/null "$@"; }
g init -q -b main; g add -Af .; g commit -q -m "$NAME $VERSION"; g bundle create -q "$W/tar/code.bundle" HEAD
cp "$W/code/desk/linux/bakery.sh" "$W/tar/bakery.sh"
LINUX=$TO/the-bakery-$VERSION-linux.tar; COPYFILE_DISABLE=1 tar -cf "$LINUX" -C "$W/tar" bakery.sh code.bundle

mac() {   # <processor>: the image's sum, or none
  dmg=$OUT/The-Bakery-$VERSION-$1.dmg its=$OUT/$1/$NAME.app/Contents/Resources/app/build.json
  if [ -e "$dmg" ] && grep -q "\"commit\": \"$COMMIT\"" "$its" 2>/dev/null; then cp -c "$dmg" "$TO/" 2>/dev/null || cp "$dmg" "$TO/"; sum "$dmg"; else rm -f "$TO/The-Bakery-$VERSION-$1.dmg"; echo none; fi
}
A=$(mac arm64) X=$(mac x64)
git -C "$REPO" show "$COMMIT:desk/get.sh" | sed -e "s|$HOST|$ADDRESS|" -e "s|VERSION=0.0.0|VERSION=$VERSION|" -e "s|MAC_arm64=none MAC_x64=none LINUX=none|MAC_arm64=$A MAC_x64=$X LINUX=$(sum "$LINUX")|" > "$W/install"
for x in "BAKERY_FROM:-$ADDRESS}" "VERSION=$VERSION" "LINUX=$(sum "$LINUX")"; do grep -qF "$x" "$W/install" || die "the script was not filled in: $x"; done
sh -n "$W/install"; cp "$W/install" "$OUT/install"
echo "Lay the files of $TO at $ADDRESS/$VERSION/, and $OUT/install on the website."
for l in "arm64 $A" "x64 $X"; do case $l in *none) echo "No image of this commit for ${l%% *}: sh desk/mac/build.sh --arch ${l%% *}" ;; esac; done
