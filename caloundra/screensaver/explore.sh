#!/bin/bash
# Temporary: why are pictures of web pages blank on GitHub's macOS 27 Macs?
set -u
here=$(cd "$(dirname "$0")" && pwd); out=$(cd "$1" && pwd); say() { echo; echo "== $*"; }
shot() { screencapture -x "$out/$1.png" 2>&1; }
say "macOS $(sw_vers -productVersion) ($(sw_vers -buildVersion))"; system_profiler SPDisplaysDataType 2>/dev/null | head -30
defaults write com.apple.universalaccess reduceMotion -bool false; defaults write com.apple.Accessibility ReduceMotionEnabled -bool false
cat > "$out/w.m" <<'M'
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <Metal/Metal.h>
@interface WKPreferences (Private)
+ (NSArray *)_features; - (void)_setEnabled:(BOOL)v forFeature:(id)f; - (BOOL)_isEnabledForFeature:(id)f;
@end
int main(int n, char **a) { @autoreleasepool {
  NSApplication *app = NSApplication.sharedApplication; [app setActivationPolicy:NSApplicationActivationPolicyRegular];
  id<MTLDevice> gpu = MTLCreateSystemDefaultDevice(); printf("graphics: %s\n", gpu ? gpu.name.UTF8String : "none");
  WKWebViewConfiguration *c = [WKWebViewConfiguration new];
  for (id f in [WKPreferences _features]) { NSString *k = [f valueForKey:@"key"];
    if ([k containsString:@"GPUProcess"] || [k containsString:@"AcceleratedDrawing"] || [k containsString:@"AcceleratedCompositing"]) {
      if (n > 2 && [k containsString:@"GPUProcess"]) [c.preferences _setEnabled:NO forFeature:f];
      printf("  %s is %s\n", k.UTF8String, [c.preferences _isEnabledForFeature:f] ? "on" : "off"); } }
  fflush(stdout);
  NSWindow *w = [[NSWindow alloc] initWithContentRect:NSScreen.mainScreen.frame styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO]; w.level = NSScreenSaverWindowLevel;
  WKWebView *v = [[WKWebView alloc] initWithFrame:w.contentView.bounds configuration:c]; [w.contentView addSubview:v];
  [v loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@(a[1])]]]; [w makeKeyAndOrderFront:nil]; [app activateIgnoringOtherApps:YES];
  [NSTimer scheduledTimerWithTimeInterval:14 repeats:NO block:^(NSTimer *t) { exit(0); }]; [app run];
} }
M
clang -fobjc-arc -framework Cocoa -framework WebKit -framework Metal "$out/w.m" -o "$out/w" || exit 1
cat > "$out/plain.html" <<'H'
<!doctype html><body style="background:#c22;color:#fff;font:80px sans-serif"><p>Plain words<div style="width:300px;height:200px;background:#fc0;will-change:transform"></div><canvas id=c width=600 height=300></canvas><script>const x=c.getContext('2d');x.fillStyle='#0c6';x.fillRect(0,0,600,300);x.fillStyle='#000';x.fillText('canvas',50,150)</script>
H
(cd "$here/../.." && exec python3 -m http.server 8124 --bind 127.0.0.1 >/dev/null 2>&1) & one=$!
(cd "$out" && exec python3 -m http.server 8125 --bind 127.0.0.1 >/dev/null 2>&1) & two=$!; sleep 1
say "A bare page"; "$out/w" http://localhost:8125/plain.html & sleep 9; shot 1-bare; wait $!
say "A bare page, graphics helper off"; "$out/w" http://localhost:8125/plain.html off & sleep 9; shot 2-bare-off; wait $!
say "Wally Weather, graphics helper off"; "$out/w" "http://localhost:8124/caloundra/?saver" off & sleep 12; shot 3-page-off; wait $!
say "Safari itself"; open -a Safari "http://localhost:8125/plain.html"; sleep 10; shot 4-safari-bare; open -a Safari "https://wallyclewett.github.io/caloundra/"; sleep 12; shot 5-safari-page
say "Complaints"; log show --last 2m --style compact --predicate 'process BEGINSWITH "com.apple.WebKit" AND messageType >= 16' 2>&1 | cut -c25-240 | awk '!seen[substr($0, 40, 90)]++' | head -40
kill $one $two
say "Pictures"; for f in "$out"/*.png; do n=$(basename "$f" .png); sips -Z 960 -s format jpeg -s formatOptions 45 "$f" --out "$out/$n.jpg" >/dev/null; echo "PICTURE $n"; base64 -b 4000 -i "$out/$n.jpg"; echo "END"; done
