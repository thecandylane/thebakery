#!/bin/sh
# sh desk/install.sh [folder]: makes "Bakery OS.app" (default: in ~/Applications). It is Electron with this checkout as its app, so a change here shows at the next start.
# Run it again only when Electron itself changes. ELECTRON names the Electron.app to copy.
set -e
REPO=$(cd "$(dirname "$0")/.." && pwd)
FROM=${ELECTRON:-$REPO/app/node_modules/electron/dist/Electron.app}
APP="${1:-$HOME/Applications}/Bakery OS.app"
WORK=$(mktemp -d)
[ -d "$FROM" ] || { echo "No Electron at $FROM"; exit 1; }
[ ! -e "$APP" ] || { echo "$APP is there already: move it to the Trash first"; exit 1; }
mkdir -p "$(dirname "$APP")"
NEW="$WORK/Bakery OS.app"
cp -Rc "$FROM" "$NEW" 2>/dev/null || cp -R "$FROM" "$NEW"
mkdir -p "$NEW/Contents/Resources/app"
printf '{ "name": "bakery-os", "productName": "Bakery OS", "version": "1.0.0", "type": "module", "main": "main.mjs" }\n' > "$NEW/Contents/Resources/app/package.json"
printf 'import %s;\n' "$(node -p 'JSON.stringify(require("node:url").pathToFileURL(process.argv[1]).href)' "$REPO/desk/app.mjs")" > "$NEW/Contents/Resources/app/main.mjs"
node --no-warnings "$REPO/desk/icon.ts" "$WORK/bakery.iconset"
iconutil -c icns "$WORK/bakery.iconset" -o "$NEW/Contents/Resources/bakery.icns"
P="$NEW/Contents/Info.plist"
plutil -replace CFBundleName -string "Bakery OS" "$P"
plutil -replace CFBundleDisplayName -string "Bakery OS" "$P"
plutil -replace CFBundleIdentifier -string "dev.bakery.os" "$P"
plutil -replace CFBundleIconFile -string "bakery.icns" "$P"
plutil -replace NSMicrophoneUsageDescription -string "To dictate a message to an agent" "$P"
plutil -replace CFBundleIdentifier -string "dev.bakery.os.helper" "$NEW/Contents/Frameworks/Electron Helper.app/Contents/Info.plist"
codesign --force --deep --sign - "$NEW" 2>/dev/null
codesign --verify --deep "$NEW"
mv "$NEW" "$APP"
rm -r "$WORK"
echo "$APP"
