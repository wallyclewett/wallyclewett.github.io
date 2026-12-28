#!/bin/bash
# Runs the built screensaver for real on a GitHub Mac, and takes pictures. It changes the screensaver choice, so don't run it on your own Mac.
# Usage: test.sh <folder holding wally-weather.tgz>
set -u
out=$(cd "$1" && pwd); savers=~/Library/"Screen Savers"; store=~/Library/"Application Support/com.apple.wallpaper/Store/Index.plist"
say() { echo; echo "== $*"; }
shot() { screencapture -x "$out/$1.png" "$out/$1-second.png" 2>&1; }
running() { ps axo pid,pcpu,rss,command | grep -iE "legacyScreenSaver|ScreenSaverEngine|WebKit.WebContent" | grep -v grep | cut -c1-170; }

say "macOS $(sw_vers -productVersion) ($(sw_vers -buildVersion)) on $(uname -m). $(csrutil status) Gatekeeper: $(spctl --status 2>&1)"
system_profiler SPDisplaysDataType 2>/dev/null | grep -E "Resolution|Main|UI Looks" ; shot 0-desktop

say "Install, as the instructions do"
mkdir -p "$savers" && tar xzf "$out/wally-weather.tgz" -C "$savers" && ls -la@ "$savers"; codesign -dv "$savers/Wally Weather.saver" 2>&1 | grep -E "Identifier|Signature"; codesign --verify --strict "$savers/Wally Weather.saver" && echo "signature holds"

say "Choose it"
ls -la "$(dirname "$store")"; plutil -p "$store" 2>&1 | head -60
python3 - "$store" "$savers/Wally Weather.saver" <<'P'
import copy, datetime, os, pathlib, plistlib, sys
store, saver = sys.argv[1:]; now = datetime.datetime.now()
pick = {'Configuration': plistlib.dumps({'module': {'relative': pathlib.Path(saver).as_uri()}}, fmt=plistlib.FMT_BINARY), 'Files': [], 'Provider': 'com.apple.wallpaper.choice.screen-saver'}
idle = {'Content': {'Choices': [pick], 'Shuffle': '$null'}, 'LastSet': now, 'LastUse': now}
d = plistlib.load(open(store, 'rb')) if os.path.exists(store) else {'AllSpacesAndDisplays': {'Type': 'individual'}, 'Displays': {}, 'Spaces': {}, 'SystemDefault': {'Type': 'individual'}}
def choose(n):
    if not isinstance(n, dict): return
    if 'Type' in n:
        if 'Linked' in n: n['Desktop'] = n.pop('Linked')
        n['Idle'] = copy.deepcopy(idle); n['Type'] = 'individual'
    else:
        for v in n.values(): choose(v)
for v in d.values(): choose(v)
os.makedirs(os.path.dirname(store), exist_ok=True); plistlib.dump(d, open(store, 'wb'), fmt=plistlib.FMT_BINARY); print('chosen')
P
killall WallpaperAgent 2>/dev/null; sleep 4

say "In a plain window: does the page draw in Apple's browser engine?"
cat > "$out/window.m" <<'M'
#import <ScreenSaver/ScreenSaver.h>
int main(int n, char **a) { @autoreleasepool {
  NSApplication *app = NSApplication.sharedApplication; [app setActivationPolicy:NSApplicationActivationPolicyRegular];
  Class c = [NSBundle bundleWithPath:@(a[1])].principalClass; NSRect f = NSScreen.mainScreen.frame;
  NSWindow *w = [[NSWindow alloc] initWithContentRect:f styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
  ScreenSaverView *v = [[c alloc] initWithFrame:w.contentView.bounds isPreview:NO]; w.level = NSScreenSaverWindowLevel;
  [w.contentView addSubview:v]; [w makeKeyAndOrderFront:nil]; [v startAnimation]; NSLog(@"principal class %@, frame %@", c, NSStringFromRect(f));
  [NSTimer scheduledTimerWithTimeInterval:25 repeats:NO block:^(NSTimer *t) { exit(0); }]; [app run];
} }
M
clang -fobjc-arc -framework Cocoa -framework ScreenSaver "$out/window.m" -o "$out/window" && ("$out/window" "$savers/Wally Weather.saver" & sleep 18; shot 1-window; running; wait)

say "The real thing"
open -a ScreenSaverEngine; for s in 2 6 7 20 45; do sleep $((s - ${was:-0})); was=$s; shot "2-saver-${s}s"; done; running

say "Stop it with a key, twice over, and see what stays behind"
for i in 1 2; do osascript -e 'tell application "System Events" to key code 53' 2>&1; sleep 4; echo "after stop $i:"; running; open -a ScreenSaverEngine; sleep 12; shot "3-again-$i"; echo "running again $i:"; running; done
osascript -e 'tell application "System Events" to key code 53' 2>&1; sleep 3; shot 4-stopped

log show --last 6m --style compact --predicate 'process BEGINSWITH "legacyScreenSaver" OR process == "ScreenSaverEngine" OR process == "WallpaperAgent"' > "$out/log.txt" 2>&1; wc -l "$out/log.txt"
rm -f "$out/window" "$out/window.m"; ls -la "$out"
