// With an address: shows it in a plain full-screen window for 20 seconds, on the widest display. With nothing: lists the windows on show.
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
int main(int n, char **a) { @autoreleasepool {
  if (n < 2) {
    for (NSDictionary *w in CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly, kCGNullWindowID))) {
      NSDictionary *b = w[(id)kCGWindowBounds];
      printf("layer %-11s see-through %-4s capture %s  %sx%s at %s,%s  %s\n", [w[(id)kCGWindowLayer] stringValue].UTF8String, [w[(id)kCGWindowAlpha] stringValue].UTF8String, [w[(id)kCGWindowSharingState] intValue] ? "allowed" : "refused",
        [b[@"Width"] stringValue].UTF8String, [b[@"Height"] stringValue].UTF8String, [b[@"X"] stringValue].UTF8String, [b[@"Y"] stringValue].UTF8String, [w[(id)kCGWindowOwnerName] UTF8String]);
    }
    return 0;
  }
  NSApplication *app = NSApplication.sharedApplication; [app setActivationPolicy:NSApplicationActivationPolicyRegular];
  printf("Reduce motion is %s\n", NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion ? "on" : "off"); fflush(stdout);
  NSScreen *s = [NSScreen.screens sortedArrayUsingComparator:^(NSScreen *x, NSScreen *y) { return [@(NSWidth(y.frame)) compare:@(NSWidth(x.frame))]; }][0];
  NSWindow *w = [[NSWindow alloc] initWithContentRect:s.frame styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO]; w.level = NSScreenSaverWindowLevel;
  WKWebView *v = [[WKWebView alloc] initWithFrame:w.contentView.bounds]; [w.contentView addSubview:v]; [v loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@(a[1])]]];
  [w makeKeyAndOrderFront:nil];
  [NSTimer scheduledTimerWithTimeInterval:20 repeats:NO block:^(NSTimer *t) { exit(0); }]; [app run];
} }
