#!/bin/bash
# Builds "Wally Weather.saver" for Apple and Intel Macs. Needs Apple's command line tools: xcode-select --install
# Usage: build.sh <folder>. The tests also set PAGE (an address to show instead) and EXTRA (another source file).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1"; out=$(cd "$1" && pwd); saver="$out/Wally Weather.saver"

rm -rf "$saver"; mkdir -p "$saver/Contents/MacOS" "$saver/Contents/Resources"
clang -bundle -fobjc-arc -O2 -Wall -Werror -arch arm64 -arch x86_64 -mmacosx-version-min=13.0 \
  -framework Cocoa -framework ScreenSaver -framework WebKit \
  ${PAGE:+"-DPAGE=\"$PAGE\""} "$here/WallyWeather.m" ${EXTRA:+"$EXTRA"} -o "$saver/Contents/MacOS/WallyWeather"
cp "$here/Info.plist" "$saver/Contents/"
cp "$here"/thumbnail*.png "$here/still.jpg" "$saver/Contents/Resources/"
codesign --force --sign - "$saver"
tar czf "$out/wally-weather.tgz" -C "$out" "Wally Weather.saver"
echo "Built $saver ($(du -sh "$saver" | cut -f1 | xargs))"
