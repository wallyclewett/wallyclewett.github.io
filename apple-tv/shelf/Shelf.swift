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
        Diary.say("asked for \(TVTopShelfInsetContent.imageSize)")
        #endif
        let brain = Brain()
        brain.start()
        #if DEBUG
        for s in [0.3, 1, 2] { DispatchQueue.global().asyncAfter(deadline: .now() + s) { Diary.say("\(s) s on") } }
        #endif
        brain.banners(TVTopShelfInsetContent.imageSize, patience: 8) { banners in
            #if DEBUG
            Diary.say("\(banners.count) pictures described, brain let go")
            defer { Diary.say("given"); if let first = banners.first { DispatchQueue.global().asyncAfter(deadline: .now() + 1) { Diary.say("a second later"); Diary.compare(first) } } }
            #endif
            let items = banners.compactMap(Self.item)
            completionHandler(items.isEmpty ? nil : TVTopShelfInsetContent(items: items)) // without any, the Apple TV shows the picture that comes with the app
        }
    }

    private static func item(_ banner: Banner) -> TVTopShelfItem? {
        let room = os_proc_available_memory() // zero where there's no limit
        guard let file = Painter(scale: room > 0 && room < 9 << 20 ? 1 : 2).jpeg(banner), let picture = URL(string: "data:image/jpeg;base64,\(file.base64EncodedString())") else { return nil }
        #if DEBUG
        Diary.say("painted \(banner.id), \(file.count) bytes")
        #endif
        let item = TVTopShelfItem(identifier: banner.id)
        item.setImageURL(picture, for: .screenScale1x); item.setImageURL(picture, for: .screenScale2x)
        item.title = banner.k.flatMap(\.words).joined(separator: ", ")
        if let link = URL(string: "wallyweather://\(banner.day)") { let open = TVTopShelfAction(url: link); item.displayAction = open; item.playAction = open }
        return item
    }
}

#if DEBUG
import ImageIO
/// What happened, when, and how much memory it took, for the tests to read.
enum Diary {
    static func say(_ text: String) {
        var memory = ""
        #if canImport(Darwin)
        var info = task_vm_info_data_t(), count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        _ = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
        memory = String(format: "%.1f MB, most so far %.1f", Double(info.phys_footprint) / 1048576, Double(info.ledger_phys_footprint_peak) / 1048576)
        #endif
        let line = Data("\(String(format: "%.2f", Date().timeIntervalSince1970.truncatingRemainder(dividingBy: 10000))) [\(ProcessInfo.processInfo.processIdentifier)] \(memory): \(text), room for \(os_proc_available_memory())\n".utf8), path = "/tmp/wally-shelf.txt"
        if let pen = FileHandle(forWritingAtPath: path) { pen.seekToEndOfFile(); pen.write(line); try? pen.close() } else { _ = FileManager.default.createFile(atPath: path, contents: line) }
    }
    /// Painted in strips or whole, is it the same?
    static func compare(_ banner: Banner) {
        #if canImport(Darwin)
        let w = Int(banner.w * 2), h = Int(banner.h * 2), all = CGRect(x: 0, y: 0, width: w, height: h)
        guard let file = Painter(scale: 2).jpeg(banner), let whole = Painter(scale: 2).whole(banner), let source = CGImageSourceCreateWithData(file as CFData, nil), let strips = CGImageSourceCreateImageAtIndex(source, 0, nil),
              let a = Paper.sheet(w, h), let b = Paper.sheet(w, h) else { return say("couldn't compare") }
        try? file.write(to: URL(fileURLWithPath: "/tmp/wally-strips.jpg"))
        a.draw(whole, in: all); b.draw(strips, in: all)
        let p = a.data!.assumingMemoryBound(to: UInt8.self), q = b.data!.assumingMemoryBound(to: UInt8.self); var rows = [Double](), most = 0
        for y in 0..<h { var sum = 0; for x in 0..<w { for k in 0..<3 { let d = abs(Int(p[y * a.bytesPerRow + x * 4 + k]) - Int(q[y * b.bytesPerRow + x * 4 + k])); sum += d; most = max(most, d) } }; rows.append(Double(sum) / Double(w * 3)) }
        let seam = rows.indices.filter { $0 > 3 && ($0 % 128 < 2 || $0 % 128 > 125) }.map { rows[$0] }, mean = { (l: [Double]) in l.reduce(0, +) / Double(max(l.count, 1)) }
        say(String(format: "strips and whole differ by %.3f a dot, %.3f at the seams, %.3f in the worst row, %d at the most; \(strips.width) by \(strips.height), whole \(whole.width) by \(whole.height)", mean(rows), mean(seam), rows.max() ?? 0, most))
        #endif
    }
}
#endif
