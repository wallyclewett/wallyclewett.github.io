// Adds a pretend 1920 by 1080 display to a Mac for as long as this runs, using the private class Apple's own tools use.
#import <Cocoa/Cocoa.h>
@interface CGVirtualDisplayDescriptor : NSObject
@property (retain) dispatch_queue_t queue; @property (retain) NSString *name; @property CGPoint whitePoint, bluePrimary, greenPrimary, redPrimary;
@property unsigned maxPixelsHigh, maxPixelsWide, serialNum, productID, vendorID; @property CGSize sizeInMillimeters;
@end
@interface CGVirtualDisplayMode : NSObject
- (instancetype)initWithWidth:(unsigned)w height:(unsigned)h refreshRate:(double)r;
@end
@interface CGVirtualDisplaySettings : NSObject
@property unsigned hiDPI; @property (retain) NSArray *modes;
@end
@interface CGVirtualDisplay : NSObject
- (instancetype)initWithDescriptor:(CGVirtualDisplayDescriptor *)d; - (BOOL)applySettings:(CGVirtualDisplaySettings *)s;
@property (readonly) unsigned displayID;
@end
int main(void) { @autoreleasepool {
  Class D = NSClassFromString(@"CGVirtualDisplayDescriptor"), V = NSClassFromString(@"CGVirtualDisplay"), S = NSClassFromString(@"CGVirtualDisplaySettings"), M = NSClassFromString(@"CGVirtualDisplayMode");
  CGVirtualDisplayDescriptor *d = [D new]; d.queue = dispatch_get_main_queue(); d.name = @"Test monitor"; d.maxPixelsWide = 1920; d.maxPixelsHigh = 1080; d.sizeInMillimeters = CGSizeMake(600, 340);
  d.whitePoint = CGPointMake(.3125, .3291); d.redPrimary = CGPointMake(.6797, .3203); d.greenPrimary = CGPointMake(.2559, .6983); d.bluePrimary = CGPointMake(.1494, .0557); d.serialNum = 1; d.productID = 0x1234; d.vendorID = 0x3456;
  CGVirtualDisplay *v = [[V alloc] initWithDescriptor:d]; CGVirtualDisplaySettings *s = [S new]; s.modes = @[[[M alloc] initWithWidth:1920 height:1080 refreshRate:60]];
  NSLog(@"second display: %@, number %u", v && [v applySettings:s] ? @"added" : @"refused", v.displayID);
  [NSApplication.sharedApplication setActivationPolicy:NSApplicationActivationPolicyProhibited]; [NSApp run];
} }
