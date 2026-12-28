#!/bin/bash
# Runs the built screensaver for real on a GitHub Mac, and takes pictures. It changes the screensaver choice, so don't run it on your own Mac.
# Usage: test.sh <folder holding wally-weather.tgz>
set -u
here=$(cd "$(dirname "$0")" && pwd); out=$(cd "$1" && pwd); savers=~/Library/"Screen Savers"; saver="$savers/Wally Weather.saver"
store=~/Library/"Application Support/com.apple.wallpaper/Store/Index.plist"
say() { echo; echo "== $*"; }
shot() { screencapture -x "$out/$1.png" "$out/$1-second.png" 2>&1; }
running() { ps axo pid,pcpu,rss,command | grep -iE "legacyScreenSaver|ScreenSaverEngine|WebKit.WebContent" | grep -v grep | sed 's|/System.*/||' | cut -c1-120; }
escape() { osascript -e 'tell application "System Events" to key code 53' 2>&1; }
# How much of each display changes in a second.
moving() {
  screencapture -x "$out/a.png" "$out/a-second.png"; sleep 1; screencapture -x "$out/b.png" "$out/b-second.png"
  for d in "" -second; do [ -f "$out/b$d.png" ] || continue
    for f in a b; do sips -s format bmp -z 432 768 "$out/$f$d.png" --out "$out/$f.bmp" >/dev/null; done
    python3 -c "
a, b = (open(f'$out/{f}.bmp', 'rb').read()[-432*768*3:] for f in 'ab')
print('$1$d:', round(100 * sum(abs(x - y) > 10 for x, y in zip(a, b)) / len(a), 2), '% changed in a second')"
  done; rm -f "$out"/[ab].bmp "$out"/[ab].png "$out"/[ab]-second.png
}

say "macOS $(sw_vers -productVersion) ($(sw_vers -buildVersion)) on $(uname -m)"
say "Install, as the instructions do"
mkdir -p "$savers" && tar xzf "$out/wally-weather.tgz" -C "$savers" && codesign --verify --strict "$saver" && echo "signature holds"; xattr -lr "$saver" | grep -i quarantine

say "A second display"
clang -fobjc-arc -framework Cocoa "$here/test-display.m" -o "$out/display" && { "$out/display" & display=$!; sleep 4; }
system_profiler SPDisplaysDataType 2>/dev/null | grep -E "Resolution|Main|UI Looks"

say "Choose it"
python3 - "$store" "$saver" <<'P'
import pathlib, plistlib, sys
store, saver = sys.argv[1:]
pick = {'Configuration': plistlib.dumps({'module': {'relative': pathlib.Path(saver).as_uri()}}, fmt=plistlib.FMT_BINARY), 'Files': [], 'Provider': 'com.apple.wallpaper.choice.screen-saver'}
d = plistlib.load(open(store, 'rb')); n = 0
def choose(x):
    global n
    if isinstance(x, dict):
        if 'Idle' in x: x['Idle']['Content']['Choices'] = [pick]; n += 1
        for v in x.values(): choose(v)
choose(d); plistlib.dump(d, open(store, 'wb'), fmt=plistlib.FMT_BINARY); print('chosen in', n, 'places')
P
killall WallpaperAgent; sleep 5; plutil -convert xml1 -o - "$store" | grep -A1 "Provider" | grep string | sort | uniq -c

say "This branch's page, in a plain window"
(cd "$here/../.." && python3 -m http.server 8124 --bind 127.0.0.1 >/dev/null 2>&1) & server=$!
clang -fobjc-arc -framework Cocoa -framework ScreenSaver -framework WebKit "$here/test-window.m" -o "$out/window" && { "$out/window" "http://127.0.0.1:8124/caloundra/?saver" & sleep 14; shot 1-window; moving window; wait $!; }
kill $server

say "The real thing"
open -a ScreenSaverEngine; was=0; for s in 2 5 9 20; do sleep $((s - was)); was=$s; shot "2-saver-${s}s"; done; moving saver; running

say "Stop it with a key, twice over, and see what stays behind"
for i in 1 2; do escape; sleep 5; echo "after stop $i:"; running; open -a ScreenSaverEngine; sleep 10; shot "3-again-$i"; moving "again $i"; echo "running again $i:"; running; done
escape; sleep 3; shot 4-stopped; kill $display

say "What macOS had to say"
log show --last 4m --style compact --predicate '(process BEGINSWITH "legacyScreenSaver" OR process == "ScreenSaverEngine" OR process == "WallpaperAgent") AND (eventMessage CONTAINS[c] "wally" OR eventMessage CONTAINS[c] "saver" OR messageType >= 16)' 2>&1 | cut -c1-260 | awk '!seen[substr($0, 60)]++' | head -90

say "Pictures"
for f in "$out"/*.png; do n=$(basename "$f" .png); sips -Z 960 -s format jpeg -s formatOptions 45 "$f" --out "$out/$n.jpg" >/dev/null; echo "PICTURE $n"; base64 -b 4000 -i "$out/$n.jpg"; echo "END"; done
