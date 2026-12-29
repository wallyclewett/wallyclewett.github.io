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
        if let lately = Self.lately { return completionHandler(TVTopShelfInsetContent(items: lately.compactMap { picture in autoreleasepool { Self.item(picture) } })) }
        Brain().banners(TVTopShelfInsetContent.imageSize, patience: 10) { banners in
            var pictures = banners.compactMap { banner in autoreleasepool { Self.paint(banner) } }
            let items = pictures.compactMap { picture in autoreleasepool { Self.item(picture) } }
            #if DEBUG
            if let last = items.last { last.title? += ", \(Self.most) MB"; pictures[pictures.count - 1].says = last.title ?? "" } // the tests check it
            #endif
            if !items.isEmpty, items.count == banners.count { try? PropertyListEncoder().encode(pictures).write(to: Self.drawer, options: .atomic) }
            completionHandler(items.isEmpty ? nil : TVTopShelfInsetContent(items: items)) // without any, the Apple TV shows the picture that comes with the app
        }
    }

    private struct Picture: Codable { let day: String; var says: String; let jpeg: Data }
    private static func paint(_ banner: Banner) -> Picture? {
        let room = os_proc_available_memory() // zero where there's no limit
        return Painter(scale: room > 0 && room < 9 << 20 ? 1 : 2).jpeg(banner).map { Picture(day: banner.id, says: banner.k.flatMap(\.words).joined(separator: ", "), jpeg: $0) }
    }
    private static func item(_ picture: Picture) -> TVTopShelfItem? {
        guard let address = URL(string: "data:image/jpeg;base64,\(picture.jpeg.base64EncodedString())") else { return nil }
        let item = TVTopShelfItem(identifier: picture.day)
        item.setImageURL(address, for: .screenScale1x); item.setImageURL(address, for: .screenScale2x)
        item.title = picture.says
        if let link = URL(string: "wallyweather://\(picture.day)") { let open = TVTopShelfAction(url: link); item.displayAction = open; item.playAction = open }
        return item
    }

    /// The pictures from less than two minutes ago. The home screen often asks twice in a row, and anything new sends it back to the first picture, wherever the remote is. It stays put if it gets the same ones again.
    private static var lately: [Picture]? {
        guard let made = try? FileManager.default.attributesOfItem(atPath: drawer.path)[.modificationDate] as? Date, 0..<120 ~= -made.timeIntervalSinceNow else { return nil }
        return (try? Data(contentsOf: drawer, options: .mappedIfSafe)).flatMap { try? PropertyListDecoder().decode([Picture].self, from: $0) }
    }
    private static let drawer = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("pictures.plist")

    #if DEBUG
    /// The most memory this has taken so far, in megabytes.
    private static var most: Int {
        var info = task_vm_info_data_t(), count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        _ = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
        return Int(info.ledger_phys_footprint_peak >> 20)
    }
    #endif
}
