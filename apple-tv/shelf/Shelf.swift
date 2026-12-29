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
        #endif
        let same = FileManager.default.fileExists(atPath: "/tmp/wally-same"), ago = Self.last.map { -$0.at.timeIntervalSinceNow }
        jot("     asks, process \(getpid()), \(ago.map { String(format: "%.1f s after the last", $0) } ?? "nothing kept in memory")")
        if same, let last = Self.last, let ago, ago < 120 { jot("     gets the same \(last.items.count), from memory"); return completionHandler(TVTopShelfInsetContent(items: last.items)) }
        if same, let old = try? Data(contentsOf: Self.paper), let kept = try? JSONDecoder().decode([Kept].self, from: old), let at = kept.first?.at, -at.timeIntervalSinceNow < 120 {
            let items = kept.compactMap(Self.item); Self.last = (items, at); jot("     gets the same \(items.count), from the disk"); return completionHandler(TVTopShelfInsetContent(items: items))
        }
        Brain().banners(TVTopShelfInsetContent.imageSize, patience: 10) { banners in
            var keep: [Kept] = []
            let items = banners.compactMap { banner in autoreleasepool { () -> TVTopShelfItem? in guard let kept = Self.painted(banner) else { return nil }; keep.append(kept); return Self.item(kept) } }
            try? JSONEncoder().encode(keep).write(to: Self.paper)
            #if DEBUG
            items.last?.title? += ", \(Self.most) MB" // the tests check it
            #endif
            Self.last = (items, Date()); jot("     gets \(items.count) new")
            completionHandler(items.isEmpty ? nil : TVTopShelfInsetContent(items: items)) // without any, the Apple TV shows the picture that comes with the app
        }
    }

    private struct Kept: Codable { var id: String, title: String, picture: String, at: Date }
    private static let paper = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("pictures.json")
    private static var last: (items: [TVTopShelfItem], at: Date)?
    private static func painted(_ banner: Banner) -> Kept? {
        let room = os_proc_available_memory() // zero where there's no limit
        guard let file = Painter(scale: room > 0 && room < 9 << 20 ? 1 : 2).jpeg(banner) else { return nil }
        return Kept(id: banner.id, title: banner.k.flatMap(\.words).joined(separator: ", "), picture: "data:image/jpeg;base64,\(file.base64EncodedString())", at: Date())
    }
    private static func item(_ kept: Kept) -> TVTopShelfItem? {
        guard let picture = URL(string: kept.picture) else { return nil }
        let item = TVTopShelfItem(identifier: kept.id)
        item.setImageURL(picture, for: .screenScale1x); item.setImageURL(picture, for: .screenScale2x)
        item.title = kept.title
        if let link = URL(string: "wallyweather://\(kept.id)") { let open = TVTopShelfAction(url: link); item.displayAction = open; item.playAction = open }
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
func jot(_ text: String) {
    let line = Data((String(format: "%9.3f  ", ProcessInfo.processInfo.systemUptime) + text + "\n").utf8), file = URL(fileURLWithPath: "/tmp/wally-app.txt")
    if let old = try? FileHandle(forWritingTo: file) { old.seekToEndOfFile(); old.write(line); try? old.close() } else { try? line.write(to: file) }
}
#else
func jot(_ text: String) {}
#endif
