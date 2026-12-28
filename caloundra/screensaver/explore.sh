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
  NSArray *off = n > 2 ? [@(a[2]) componentsSeparatedByString:@","] : @[];
  for (id f in [WKPreferences _features]) { NSString *k = [f valueForKey:@"key"]; if ([off containsObject:k]) { [c.preferences _setEnabled:NO forFeature:f]; printf("  %s is %s\n", k.UTF8String, [c.preferences _isEnabledForFeature:f] ? "still on" : "off"); } }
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
try() { say "$1: without $3"; "$out/w" "$2" "$3" & sleep 10; shot "$1"; wait $!; }
bare=http://localhost:8125/plain.html; page="http://localhost:8124/caloundra/?saver"
try 1-bare-a "$bare" AcceleratedDrawingEnabled
try 2-bare-b "$bare" AcceleratedDrawingEnabled,CanvasUsesAcceleratedDrawing,UseGPUProcessForCanvasRenderingEnabled
try 3-page-b "$page" AcceleratedDrawingEnabled,CanvasUsesAcceleratedDrawing,UseGPUProcessForCanvasRenderingEnabled
try 4-page-c "$page" CanvasUsesAcceleratedDrawing,UseGPUProcessForCanvasRenderingEnabled
kill $one $two
say "Pictures"; for f in "$out"/*.png; do n=$(basename "$f" .png); sips -Z 960 -s format jpeg -s formatOptions 45 "$f" --out "$out/$n.jpg" >/dev/null; echo "PICTURE $n"; base64 -b 4000 -i "$out/$n.jpg"; echo "END"; done
