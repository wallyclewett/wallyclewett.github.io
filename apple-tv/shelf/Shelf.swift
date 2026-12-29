import CoreGraphics
import Foundation
import ImageIO
import TVServices
import UniformTypeIdentifiers

/// The pictures along the top of the home screen, while Wally Weather is in the top row: right now, today and tomorrow.
final class Shelf: TVTopShelfContentProvider {
    private let brain = Brain()

    override func loadTopShelfContent(completionHandler: @escaping (TVTopShelfContent?) -> Void) {
        brain.start()
        brain.banners(patience: 8) { banners in
            let items = banners.compactMap(Self.item)
            completionHandler(items.isEmpty ? nil : TVTopShelfInsetContent(items: items)) // without any, the Apple TV shows the picture that comes with the app
        }
    }

    private static func item(_ banner: Banner) -> TVTopShelfItem? {
        let item = TVTopShelfItem(identifier: banner.id)
        for (scale, traits) in [(1, .screenScale1x), (2, .screenScale2x)] as [(CGFloat, TVTopShelfItem.ImageTraits)] {
            guard let file = autoreleasepool(invoking: { Painter(scale: scale).picture(banner).flatMap { save($0, as: "\(banner.id)@\(Int(scale))x") } }) else { return nil } // one at a time, to go easy on memory
            item.setImageURL(file, for: traits)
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
