// Wally Weather as a macOS screensaver: the live page, full screen, on every display.

#import <ScreenSaver/ScreenSaver.h>
#import <WebKit/WebKit.h>

#ifndef PAGE // the tests show a copy of the page that isn't live yet
#define PAGE "https://wallyclewett.github.io/caloundra/?saver"
#endif

@interface WKWebView (Private)
- (void)_setWindowOcclusionDetectionEnabled:(BOOL)on;
@end

@interface WallyWeatherView : ScreenSaverView <WKNavigationDelegate>
@end

@implementation WallyWeatherView {
  WKWebView *_page;
  NSTextField *_note;
}

// macOS keeps this process, and every view it ever made, alive between runs. Only the newest view on a display may show the page.
static NSHashTable<WallyWeatherView *> *views;

- (instancetype)initWithFrame:(NSRect)frame isPreview:(BOOL)isPreview {
  if (!(self = [super initWithFrame:frame isPreview:isPreview])) return nil;
  if (!views) views = [NSHashTable weakObjectsHashTable];
  self.animationTimeInterval = 60; // the page moves by itself
  self.wantsLayer = YES;
  self.layer.backgroundColor = [NSColor colorWithSRGBRed:.016 green:.118 blue:.212 alpha:1].CGColor;
  return self;
}

- (void)startAnimation {
  [super startAnimation];
  [self end];
  [NSDistributedNotificationCenter.defaultCenter addObserver:self selector:@selector(end) name:@"com.apple.screensaver.willstop" object:nil];
  // With the display asleep there's nobody to see it, so rest until it wakes.
  NSNotificationCenter *mac = NSWorkspace.sharedWorkspace.notificationCenter;
  [mac addObserver:self selector:@selector(clear) name:NSWorkspaceScreensDidSleepNotification object:nil];
  [mac addObserver:self selector:@selector(begin) name:NSWorkspaceScreensDidWakeNotification object:nil];
  [self performSelector:@selector(begin) withObject:nil afterDelay:.1]; // let the window settle first
}

- (void)stopAnimation {
  [super stopAnimation];
  [self end];
}

- (void)begin {
  [self clear];
  if (NSWidth(self.bounds) < 800) return [self showStill]; // the small picture in System Settings
  NSScreen *here = self.window.screen;
  for (WallyWeatherView *v in views.allObjects) if (v != self && here && v.window.screen == here) [v end];
  [views addObject:self];

  _page = [[WKWebView alloc] initWithFrame:self.bounds configuration:[WKWebViewConfiguration new]];
  _page.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
  _page.navigationDelegate = self;
  [_page setValue:@NO forKey:@"drawsBackground"];
  _page.alphaValue = 0; // until it's drawn, so nothing half-made flashes up
  // macOS calls a screensaver's window covered, and WebKit stops drawing covered pages. So stop it checking.
  if ([_page respondsToSelector:@selector(_setWindowOcclusionDetectionEnabled:)]) [_page _setWindowOcclusionDetectionEnabled:NO];
  [self addSubview:_page];
  [self load];
  [self performSelector:@selector(show) withObject:nil afterDelay:15]; // on a slow connection, show what there is
}

- (void)show {
  [NSAnimationContext runAnimationGroup:^(NSAnimationContext *c) { c.duration = .8; self->_page.animator.alphaValue = 1; }];
}

- (void)clear {
  [NSObject cancelPreviousPerformRequestsWithTarget:self];
  for (NSView *v in self.subviews.copy) [v removeFromSuperview];
  _page.navigationDelegate = nil;
  _page = nil; _note = nil;
}

- (void)end {
  [self clear];
  [views removeObject:self];
  [NSDistributedNotificationCenter.defaultCenter removeObserver:self];
  [NSWorkspace.sharedWorkspace.notificationCenter removeObserver:self];
}

- (void)showStill {
  NSImage *still = [[NSBundle bundleForClass:self.class] imageForResource:@"still"];
  NSImageView *v = [NSImageView imageViewWithImage:still];
  v.frame = self.bounds;
  v.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
  v.imageScaling = NSImageScaleProportionallyUpOrDown;
  [self addSubview:v];
}

#pragma mark - Loading

- (void)load {
  [_page loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@PAGE] cachePolicy:NSURLRequestUseProtocolCachePolicy timeoutInterval:20]];
}

- (void)retry:(NSError *)why {
  if (why.code == NSURLErrorCancelled) return; // another load took its place
  if (!_note) {
    _note = [NSTextField labelWithString:@"Wally Weather is waiting for the internet"];
    _note.font = [NSFont systemFontOfSize:NSWidth(self.bounds) / 70];
    _note.textColor = [NSColor colorWithWhite:1 alpha:.75];
    [_note sizeToFit];
    [_note setFrameOrigin:NSMakePoint((NSWidth(self.bounds) - NSWidth(_note.frame)) / 2, NSHeight(self.bounds) / 2)];
    [self addSubview:_note];
  }
  [self performSelector:@selector(load) withObject:nil afterDelay:10];
}

// If the website answers with an error page, wait and try again rather than show it.
- (void)webView:(WKWebView *)w decidePolicyForNavigationResponse:(WKNavigationResponse *)r decisionHandler:(void (^)(WKNavigationResponsePolicy))say {
  BOOL bad = [r.response isKindOfClass:NSHTTPURLResponse.class] && ((NSHTTPURLResponse *)r.response).statusCode >= 400;
  say(bad ? WKNavigationResponsePolicyCancel : WKNavigationResponsePolicyAllow);
}
- (void)webView:(WKWebView *)w didCommitNavigation:(WKNavigation *)n { [_note removeFromSuperview]; _note = nil; }
- (void)webView:(WKWebView *)w didFinishNavigation:(WKNavigation *)n { [self show]; }
- (void)webView:(WKWebView *)w didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)e { [self retry:e]; }
- (void)webView:(WKWebView *)w didFailNavigation:(WKNavigation *)n withError:(NSError *)e { [self retry:e]; }
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)w { [self load]; }

#pragma mark - Any key or movement belongs to macOS, not the page

- (NSView *)hitTest:(NSPoint)p { return self; }
- (BOOL)acceptsFirstResponder { return NO; }

@end
