#!/bin/sh
# sh desk/mac/sign.sh app <The Bakery.app> | image <file.dmg>: signs for people who download it, and has Apple notarise the image. Only where a certificate is; without one the app gets a mark that says nothing about who made it
# (ad hoc: Apple's processors start nothing without one), and this says what is missing.
# The certificate is a "Developer ID Application" one in this Mac's keychain; BAKERY_SIGN names it where there are several. BAKERY_NOTARY names the keychain entry that notarytool made:
#   xcrun notarytool store-credentials <name> --apple-id <Apple ID> --team-id <team>      it asks for the app-specific password itself, so that is never on a command line, in a file or in what this prints
# From Apple's "Notarizing macOS software before distribution": every program signed, hardened runtime, secure timestamp, no get-task-allow. Node's own signature has that last one, so Node and Bun are signed anew too.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd -P); what=${1:?}; at=${2:?}
WHO=${BAKERY_SIGN:-$(security find-identity -v -p codesigning 2>/dev/null | sed -n 's/.*"\(Developer ID Application: .*\)".*/\1/p' | head -n 1)}

if [ "$what" = app ]; then
  sign() { if [ -n "$WHO" ]; then set -- --timestamp --options runtime --sign "$WHO" "$@"; else set -- --sign - "$@"; fi; said=$(codesign --force "$@" 2>&1) || { echo "$said" >&2; exit 1; }; }
  C=$at/Contents; F=$C/Frameworks; list=$(mktemp); trap 'rm -f "$list"' EXIT
  # From the inside out: what lies in a bundle is sealed by the bundle's own signature.
  for f in "$C/Resources/node/bin/node" "$C/Resources/bun/bun"; do sign --entitlements "$HERE/tool.entitlements" "$f"; done
  find "$F"/*.framework -type f -perm +111 -path '*/Versions/*/*/*' > "$list"   # each program and library in there, also the ones a later Electron adds; its own program is signed with it
  while IFS= read -r f; do case $(file -b "$f") in *Mach-O*) sign "$f" ;; esac; done < "$list"
  for f in "$F"/*.framework; do sign "$f"; done
  for f in "$F"/*.app; do sign --entitlements "$HERE/app.entitlements" "$f"; done
  sign --entitlements "$HERE/app.entitlements" "$at"
  codesign --verify --deep --strict "$at"
  if [ -n "$WHO" ]; then echo "Signed."; else echo "Not signed: this Mac's keychain has no \"Developer ID Application\" certificate. It comes with the Apple Developer Program."; fi
elif [ "$what" = image ]; then
  if [ -z "$WHO" ]; then echo "Not notarised: that needs the certificate first."; exit 0; fi
  codesign --force --timestamp --sign "$WHO" "$at"
  if [ -z "${BAKERY_NOTARY:-}" ]; then echo "Not notarised: BAKERY_NOTARY does not name a notarytool entry in the keychain. The first lines of sign.sh say how to make one."; exit 0; fi
  said=$(xcrun notarytool submit "$at" --keychain-profile "$BAKERY_NOTARY" --wait 2>&1) || true
  case $said in *'status: Accepted'*) ;; *) echo "Apple did not take it:" >&2; echo "$said" | grep -E 'id:|status:|rror' | sort -u >&2; echo "The reasons: xcrun notarytool log <id> --keychain-profile <name>" >&2; exit 1 ;; esac
  xcrun stapler staple -q "$at"; spctl --assess --type open --context context:primary-signature "$at"; echo "Notarised."
else echo "unknown: $what" >&2; exit 1; fi
