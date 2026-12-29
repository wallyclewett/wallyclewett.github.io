import CoreGraphics
import Foundation
import ImageIO
import TVServices
import UniformTypeIdentifiers

/// The pictures along the top of the home screen, while Wally Weather is in the top row: right now, today and tomorrow.
final class Shelf: TVTopShelfContentProvider {
    private let brain = Brain()

    override func loadTopShelfContent(completionHandler: @escaping (TVTopShelfContent?) -> Void) {
        #if DEBUG
        let way = (try? String(contentsOfFile: "/tmp/wally-way.txt", encoding: .utf8)) ?? "real"
        Diary.say("asked, by way of \(way); pictures should be \(TVTopShelfInsetContent.imageSize); at home in \(NSHomeDirectory())")
        if way != "real" { return Self.trial(way, completionHandler) }
        #endif
        brain.start()
        brain.banners(patience: 8) { banners in
            #if DEBUG
            Diary.say("the feeds are in, \(banners.count) pictures to paint")
            defer { Diary.say("given") }
            #endif
            let items = banners.compactMap(Self.item)
            completionHandler(items.isEmpty ? nil : TVTopShelfInsetContent(items: items)) // without any, the Apple TV shows the picture that comes with the app
        }
    }

    private static func item(_ banner: Banner) -> TVTopShelfItem? {
        let item = TVTopShelfItem(identifier: banner.id)
        for (scale, traits) in [(1, .screenScale1x), (2, .screenScale2x)] as [(CGFloat, TVTopShelfItem.ImageTraits)] {
            guard let file = autoreleasepool(invoking: { Painter(scale: scale).picture(banner).flatMap { save($0, as: "\(banner.id)@\(Int(scale))x") } }) else { return nil } // one at a time, to go easy on memory
            item.setImageURL(file, for: traits)
            #if DEBUG
            Diary.say("painted \(banner.id) at \(Int(scale))x: \(file.path), \((try? Data(contentsOf: file))?.count ?? 0) bytes")
            #endif
        }
        item.title = banner.k.flatMap(\.words).joined(separator: ", ")
        if let link = URL(string: "wallyweather://\(banner.day)") { let open = TVTopShelfAction(url: link); item.displayAction = open; item.playAction = open }
        return item
    }
    private static func save(_ picture: CGImage, as name: String) -> URL? {
        let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0], file = folder.appendingPathComponent("\(name) \(UUID().uuidString.prefix(8)).jpg")
        for old in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] where old.lastPathComponent.hasPrefix("\(name) ") { try? FileManager.default.removeItem(at: old) }
        guard let out = CGImageDestinationCreateWithURL(file as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(out, picture, [kCGImageDestinationLossyCompressionQuality: 0.9] as CFDictionary)
        return CGImageDestinationFinalize(out) ? file : nil
    }
}

#if DEBUG
/// What happened and when, for the tests to read.
enum Diary {
    static func say(_ text: String) {
        let line = Data("\(String(format: "%.2f", Date().timeIntervalSince1970.truncatingRemainder(dividingBy: 10000))) \(ProcessInfo.processInfo.processIdentifier) \(text)\n".utf8), path = "/tmp/wally-shelf.txt"
        if let pen = FileHandle(forWritingAtPath: path) { pen.seekToEndOfFile(); pen.write(line); try? pen.close() } else { _ = FileManager.default.createFile(atPath: path, contents: line) }
    }
}
extension Shelf {
    /// Two plain pictures, handed over in different ways.
    fileprivate static func trial(_ way: String, _ done: @escaping (TVTopShelfContent?) -> Void) {
        let items = ["#e64d66", "#33cc66"].enumerated().compactMap { (i, tint) -> TVTopShelfItem? in
            let item = TVTopShelfItem(identifier: "\(way)-\(i)")
            for (scale, traits) in [(1, .screenScale1x), (2, .screenScale2x)] as [(CGFloat, TVTopShelfItem.ImageTraits)] {
                guard let c = Paper.sheet(CGSize(width: 1940, height: 692), scale: scale) else { return nil }
                c.setFillColor(Colour(tint).cg); c.fill(CGRect(x: 0, y: 0, width: 1940, height: 692))
                guard let picture = c.makeImage(), let file = save(picture, as: "\(way)-\(i)@\(Int(scale))x") else { return nil }
                switch way {
                case "bundle": item.setImageURL(Bundle.main.url(forResource: "trial", withExtension: "jpg", subdirectory: "Stills"), for: traits)
                case "web": item.setImageURL(URL(string: "https://wallyclewett.github.io/wallyweather/icon-512.png"), for: traits)
                case "data": item.setImageURL((try? Data(contentsOf: file)).flatMap { URL(string: "data:image/jpeg;base64,\($0.base64EncodedString())") }, for: traits)
                default: item.setImageURL(file, for: traits)
                }
                Diary.say("picture \(i) at \(Int(scale))x: \(file.path), \((try? Data(contentsOf: file))?.count ?? 0) bytes")
            }
            item.title = "Trial \(i)"; return item
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + (way == "slow" ? 12 : 0)) { done(TVTopShelfInsetContent(items: items)); Diary.say("given") }
    }
}
#endif
