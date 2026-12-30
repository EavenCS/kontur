#!/bin/bash
set -eo pipefail
cd "$(dirname "$0")/.."
dest="$1"
if [[ -z "$dest" ]]; then dest=../Kontur.app; fi
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
app="$temp/Kontur.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources" "$temp/AppIcon.iconset"
swiftc -swift-version 6 -module-cache-path "$temp/ModuleCache" -O mac/Kontur.swift -o "$app/MacOS/Kontur"
node --input-type=module - "$temp/AppIcon.iconset" <<'JS'
import fs from 'node:fs'
import sharp from 'sharp'
const svg = fs.readFileSync('app/icon.svg','utf8').replace('0 0 36 36','-4 -4 44 44')
for (const n of [16,32,128,256,512]) for (const scale of [1,2])
await sharp(Buffer.from(svg),{density:2400}).resize(n*scale,n*scale).png()
.toFile(process.argv[2]+'/icon_'+n+'x'+n+(scale==2?'@2x':'')+'.png')
JS
iconutil -c icns "$temp/AppIcon.iconset" -o "$app/Resources/AppIcon.icns"
info="$app/Info.plist"
plutil -create xml1 "$info"
function kontur_plist(){ plutil -insert "$1" -string "$2" "$info"; }
kontur_plist CFBundleIdentifier de.kontur.betrieb
kontur_plist CFBundleExecutable Kontur
kontur_plist CFBundleName Kontur
kontur_plist CFBundleDisplayName Kontur
kontur_plist CFBundleVersion 140
kontur_plist CFBundleShortVersionString 1.4
kontur_plist CFBundlePackageType APPL
kontur_plist CFBundleIconFile AppIcon
kontur_plist NSPrincipalClass NSApplication
kontur_plist KonturRoot "$PWD"
kontur_plist KonturNode "$(command -v node)"
plutil -insert NSHighResolutionCapable -bool YES "$info"
codesign --force --sign - "$temp/Kontur.app"
codesign --verify --deep --strict "$temp/Kontur.app"
ditto "$temp/Kontur.app" "$dest"
# Finder kann am Ziel die Bundle-Markierung im erweiterten Attribut FinderInfo setzen.
codesign --verify --deep "$dest"
echo "$dest ist bereit."
