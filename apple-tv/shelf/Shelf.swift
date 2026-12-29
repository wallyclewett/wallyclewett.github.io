import Foundation
import os
import TVServices

/// The pictures along the top of the home screen, while Wally Weather is in the top row: right now, today and tomorrow.
///
/// A real Apple TV is strict with this part of an app, in ways the simulator isn't. It's closed if it takes more than about 25 MB,
/// so the brain lets go of its memory before the painting starts, and the painting goes a strip at a time. And the home screen
/// can't open files this part keeps for itself, so each picture travels inside its own address.
final class Shelf: TVTopShelfContentProvider {
    override func loadTopShelfContent(completionHandler: @escaping (TVTopShelfContent?) -> Void) {
        #if DEBUG
        setenv("JSC_useJIT", "0", 1) // as on a real Apple TV
        let asked = 1000 + Int(Date().timeIntervalSince1970) % 9000
        jot("     home screen asks for pictures, #\(asked)")
        #endif
        Brain().banners(TVTopShelfInsetContent.imageSize, patience: 10) { banners in
            let items = banners.compactMap { banner in autoreleasepool { Self.item(banner) } }
            #if DEBUG
            items.last?.title? += ", \(Self.most) MB" // the tests check it
            for item in items { item.title? += " #\(asked)" }
            jot("     home screen gets \(items.count) pictures, #\(asked)")
            #endif
            completionHandler(items.isEmpty ? nil : TVTopShelfInsetContent(items: items)) // without any, the Apple TV shows the picture that comes with the app
        }
    }

    private static func item(_ banner: Banner) -> TVTopShelfItem? {
        let room = os_proc_available_memory() // zero where there's no limit
        guard let file = Painter(scale: room > 0 && room < 9 << 20 ? 1 : 2).jpeg(banner), let picture = URL(string: "data:image/jpeg;base64,\(file.base64EncodedString())") else { return nil }
        let item = TVTopShelfItem(identifier: banner.id)
        item.setImageURL(picture, for: .screenScale1x); item.setImageURL(picture, for: .screenScale2x)
        item.title = banner.k.flatMap(\.words).joined(separator: ", ")
        if let link = URL(string: "wallyweather://\(banner.id)") { let open = TVTopShelfAction(url: link); item.displayAction = open; item.playAction = open }
        return item
    }

    #if DEBUG
    /// The most memory this has taken so far, in megabytes.
    private static var most: Int {
        var info = task_vm_info_data_t(), count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        _ = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
        return Int(info.ledger_phys_footprint_peak >> 20)
    }
    #endif
}

#if DEBUG
private func jot(_ text: String) {
    let line = Data((String(format: "%9.3f  ", ProcessInfo.processInfo.systemUptime) + text + "\n").utf8), file = URL(fileURLWithPath: "/tmp/wally-app.txt")
    if let old = try? FileHandle(forWritingTo: file) { old.seekToEndOfFile(); old.write(line); try? old.close() } else { try? line.write(to: file) }
}
#endif
