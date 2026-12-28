// Goes into the test copy of the screensaver only. Every few seconds it writes to the Mac's log what each page inside the screensaver is doing.
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>
#import <os/log.h>

static void find(NSView *v, NSMutableArray<WKWebView *> *pages) {
  if ([v isKindOfClass:WKWebView.class]) [pages addObject:(WKWebView *)v]; else for (NSView *s in v.subviews) find(s, pages);
}
static NSString *const ASK = @"let n = 0, on = true; const beat = () => { n++; if (on) requestAnimationFrame(beat); }; requestAnimationFrame(beat);"
  "await new Promise(done => setTimeout(done, 1000)); on = false; const $ = q => document.querySelector(q)?.textContent.replace(/\\s+/g, ' ').trim();"
  "return JSON.stringify({ frames: n, seen: document.visibilityState, still: matchMedia('(prefers-reduced-motion: reduce)').matches, size: innerWidth + 'x' + innerHeight, time: $('#time'), wind: $('.from'), foot: $('#sources'), feeds: performance.getEntriesByType('resource').filter(r => !r.name.startsWith(location.origin)).map(r => new URL(r.name).hostname.split('.')[0] + ' ' + (r.responseStatus ?? '?') + ' ' + Math.round(r.duration) + ' ms').join(', '), waiting: (await navigator.locks.query()).held.map(l => l.name).join(' ') });";

// GitHub's macOS 27 Macs can't show drawn web content, not even in Safari. There, draw without the graphics chip.
@interface WKPreferences (Private)
+ (NSArray *)_features; - (void)_setEnabled:(BOOL)on forFeature:(id)f;
@end
static id (*usual)(id, SEL, NSRect, WKWebViewConfiguration *);
static id plain(id me, SEL s, NSRect f, WKWebViewConfiguration *c) {
  NSArray *off = @[@"AcceleratedDrawingEnabled", @"CanvasUsesAcceleratedDrawing", @"UseGPUProcessForCanvasRenderingEnabled"];
  for (id x in [WKPreferences _features]) if ([off containsObject:[x valueForKey:@"key"]]) [c.preferences _setEnabled:NO forFeature:x];
  return usual(me, s, f, c);
}

@interface WallyProbe : NSObject
@end
@implementation WallyProbe
+ (void)load {
  if (NSProcessInfo.processInfo.operatingSystemVersion.majorVersion >= 27) usual = (void *)method_setImplementation(class_getInstanceMethod(WKWebView.class, @selector(initWithFrame:configuration:)), (IMP)plain);
  dispatch_async(dispatch_get_main_queue(), ^{ [NSTimer scheduledTimerWithTimeInterval:3 repeats:YES block:^(NSTimer *t) { [self look]; }]; });
}
+ (void)look {
  static int round; round++;
  for (NSWindow *w in NSApp.windows) {
    NSMutableArray<WKWebView *> *pages = [NSMutableArray new]; find(w.contentView, pages);
    for (WKWebView *p in pages) {
      int r = round; NSString *on = [NSString stringWithFormat:@"%@ on %@", w.className, w.screen.localizedName];
      [p callAsyncJavaScript:ASK arguments:nil inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:^(id said, NSError *e) { os_log(OS_LOG_DEFAULT, "PROBE %d %{public}@: %{public}@", r, on, said ?: e.description); printf("%s: %s\n", on.UTF8String, [said ?: e.description UTF8String]); fflush(stdout); }];
      if (r % 4 == 3) [p takeSnapshotWithConfiguration:nil completionHandler:^(NSImage *i, NSError *e) {
        NSString *f = [NSTemporaryDirectory() stringByAppendingFormat:@"wally-%.0f.png", NSWidth(p.bounds)];
        BOOL ok = i && [[[NSBitmapImageRep imageRepWithData:i.TIFFRepresentation] representationUsingType:NSBitmapImageFileTypePNG properties:@{}] writeToFile:f atomically:YES];
        os_log(OS_LOG_DEFAULT, "PROBE %d picture %{public}@ %{public}@", r, ok ? @"saved" : @"failed", ok ? f : e.description);
      }];
    }
  }
}
@end
