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
say "Then put the test copy in its place: this branch's page, and a probe that reports from inside"
PAGE="http://localhost:8124/caloundra/?saver" EXTRA="$here/test-probe.m" "$here/build.sh" "$out/probe" 2>&1 | tail -2 && rm -rf "$saver" && tar xzf "$out/probe/wally-weather.tgz" -C "$savers"
(cd "$here/../.." && exec python3 -m http.server 8124 --bind 127.0.0.1 >/dev/null 2>&1) & server=$!

say "A second display"
clang -fobjc-arc -framework Cocoa "$here/test-display.m" -o "$out/display" && { "$out/display" & display=$!; sleep 4; }
system_profiler SPDisplaysDataType 2>/dev/null | grep -E "Resolution|Main|UI Looks|Metal"
echo "Reduce motion was: $(defaults read com.apple.universalaccess reduceMotion 2>&1), $(defaults read com.apple.Accessibility ReduceMotionEnabled 2>&1)"
defaults write com.apple.universalaccess reduceMotion -bool false; defaults write com.apple.Accessibility ReduceMotionEnabled -bool false

say "Choose it"
cat > "$out/choose.py" <<'P'
import pathlib, plistlib, sys
store, saver = sys.argv[1:]
pick = {'Configuration': b'', 'Files': [], 'Provider': 'default'} if saver == 'default' else {'Configuration': plistlib.dumps({'module': {'relative': pathlib.Path(saver).as_uri()}}, fmt=plistlib.FMT_BINARY), 'Files': [], 'Provider': 'com.apple.wallpaper.choice.screen-saver'}
d = plistlib.load(open(store, 'rb')); n = 0
def choose(x):
    global n
    if isinstance(x, dict):
        if 'Idle' in x: x['Idle']['Content']['Choices'] = [pick]; n += 1
        for v in x.values(): choose(v)
choose(d); plistlib.dump(d, open(store, 'wb'), fmt=plistlib.FMT_BINARY); print('chosen in', n, 'places')
P
python3 "$out/choose.py" "$store" "$saver"; killall WallpaperAgent; sleep 4

clang -fobjc-arc -framework Cocoa -framework WebKit "$here/test-window.m" "$here/test-probe.m" -o "$out/window"

say "This branch's page, in a plain window"
"$out/window" "http://localhost:8124/caloundra/?saver" | cut -c1-900 & sleep 12; shot 1-window; moving window; wait $!

say "What System Settings shows"
settings() { open "x-apple.systempreferences:com.apple.$2"; sleep 6; shot "$1"; }
settings 1-settings-saver ScreenSaver-Settings.extension; settings 1-settings-lock Lock-Screen-Settings.extension; killall "System Settings"; sleep 1
echo "Loads anyone's screensaver: $(codesign -d --entitlements - --xml /System/Library/Frameworks/ScreenSaver.framework/PlugIns/legacyScreenSaver.appex 2>/dev/null | plutil -convert xml1 -o - - | grep -A1 -E 'library-validation|network.client' | xargs)"

say "The real thing"
open -a ScreenSaverEngine; was=0; for s in 1 2 3 4 6 12 30; do sleep $((s - was)); was=$s; shot "2-saver-${s}s"; done; moving saver; running
box=~/Library/Containers/com.apple.ScreenSaver.Engine.legacyScreenSaver/Data; for f in "$box"/tmp/wally-*.png; do [ -f "$f" ] && cp "$f" "$out/2-inside-$(basename "$f")"; done

say "Stop it with a key, and see what stays behind"
escape; sleep 5; running; open -a ScreenSaverEngine; for s in 1 2 3; do sleep 1; shot "3-again-${s}s"; done; moving again

say "The display goes to sleep with the screensaver on"
pmset displaysleepnow; for i in 1 2 3; do sleep 5; running; echo; done; echo "wake"; caffeinate -u -t 1; sleep 4; shot 4-woken; running; escape; sleep 2; shot 5-stopped
kill $server $display

say "What the page said from inside the screensaver"
log show --last 5m --style compact --predicate 'process BEGINSWITH "legacyScreenSaver" AND eventMessage BEGINSWITH "PROBE"' 2>&1 | cut -c1-600 | head -60

[ "$(sw_vers -productVersion | cut -d. -f1)" = 26 ] && { say "The built screensaver"; shasum -a 256 "$out/wally-weather.tgz" | cut -d' ' -f1; echo "PICTURE wally-weather-tgz"; base64 -b 4000 -i "$out/wally-weather.tgz"; echo "END"; }

say "Pictures"
for f in "$out"/*.png; do n=$(basename "$f" .png); sips -Z 960 -s format jpeg -s formatOptions 45 "$f" --out "$out/$n.jpg" >/dev/null; echo "PICTURE $n"; base64 -b 4000 -i "$out/$n.jpg"; echo "END"; done
