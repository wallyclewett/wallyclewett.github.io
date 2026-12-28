// Shows an address in a plain full-screen window for 20 seconds, on the widest display.
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
int main(int n, char **a) { @autoreleasepool {
  NSApplication *app = NSApplication.sharedApplication; [app setActivationPolicy:NSApplicationActivationPolicyRegular];
  NSScreen *s = [NSScreen.screens sortedArrayUsingComparator:^(NSScreen *x, NSScreen *y) { return [@(NSWidth(y.frame)) compare:@(NSWidth(x.frame))]; }][0];
  NSWindow *w = [[NSWindow alloc] initWithContentRect:s.frame styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO]; w.level = NSScreenSaverWindowLevel;
  WKWebView *v = [[WKWebView alloc] initWithFrame:w.contentView.bounds]; [w.contentView addSubview:v]; [v loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@(a[1])]]];
  [w makeKeyAndOrderFront:nil];
  [NSTimer scheduledTimerWithTimeInterval:20 repeats:NO block:^(NSTimer *t) { exit(0); }]; [app run];
} }
