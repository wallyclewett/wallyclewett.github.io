import CoreGraphics
import Foundation
import ImageIO

extension CGPath {
    /// Reads an outline the brain wrote: M, L, C and Z, always from fixed points.
    static func reading(_ d: String) -> CGPath {
        let path = CGMutablePath()
        var n: [CGFloat] = [], code: UInt8 = 0, text = [UInt8]()
        func number() { if !text.isEmpty { n.append(CGFloat(Double(String(decoding: text, as: UTF8.self)) ?? 0)); text.removeAll(keepingCapacity: true) } }
        func finish() {
            number()
            switch code {
            case UInt8(ascii: "M") where n.count == 2: path.move(to: CGPoint(x: n[0], y: n[1]))
            case UInt8(ascii: "L") where n.count == 2: path.addLine(to: CGPoint(x: n[0], y: n[1]))
            case UInt8(ascii: "C") where n.count == 6: path.addCurve(to: CGPoint(x: n[4], y: n[5]), control1: CGPoint(x: n[0], y: n[1]), control2: CGPoint(x: n[2], y: n[3]))
            case UInt8(ascii: "Z"): path.closeSubpath()
            default: break
            }
            n.removeAll(keepingCapacity: true)
        }
        for c in d.utf8 {
            switch c {
            case UInt8(ascii: "M"), UInt8(ascii: "L"), UInt8(ascii: "C"), UInt8(ascii: "Z"): finish(); code = c
            case UInt8(ascii: " "): number()
            default: text.append(c)
            }
        }
        finish()
        return path
    }

    /// A box with its corners rounded off, as far as they'll go.
    static func box(_ rect: CGRect, corner: CGFloat) -> CGPath {
        let r = min(corner, rect.width / 2, rect.height / 2)
        return r > 0 ? CGPath(roundedRect: rect, cornerWidth: r, cornerHeight: r, transform: nil) : CGPath(rect: rect, transform: nil)
    }
}

extension Bundle {
    /// Something that comes with the app, such as "tides/2026.json". Its folders are the ones in the project.
    static func carried(_ path: String) -> URL { main.bundleURL.appendingPathComponent(path) }
}

/// Somewhere to draw, and the pictures that come with the app.
enum Paper {
    static let space = CGColorSpace(name: CGColorSpace.sRGB)!

    /// A sheet `width` by `height` dots. Zero is at the bottom left, as Core Graphics has it.
    static func sheet(_ width: Int, _ height: Int) -> CGContext? {
        CGContext(data: nil, width: max(width, 1), height: max(height, 1), bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
    }
    /// The same with zero at the top left, in points, as the brain has it.
    static func sheet(_ size: CGSize, scale: CGFloat) -> CGContext? {
        let height = (size.height * scale).rounded(.up)
        guard let c = sheet(Int((size.width * scale).rounded(.up)), Int(height)) else { return nil }
        c.translateBy(x: 0, y: height); c.scaleBy(x: scale, y: -scale)
        return c
    }

    /// A greyscale picture, one byte a dot.
    struct Grey { let bytes: [UInt8], width: Int, height: Int }
    static func grey(_ path: String) -> Grey? {
        guard let source = CGImageSourceCreateWithURL(Bundle.carried("\(path).png") as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { return nil }
        let (w, h) = (image.width, image.height); var bytes = [UInt8](repeating: 0, count: w * h)
        if image.bitsPerPixel == 8, let data = image.dataProvider?.data as Data?, data.count >= image.bytesPerRow * (h - 1) + w {
            for y in 0..<h { let from = data.startIndex + y * image.bytesPerRow; bytes.replaceSubrange(y * w..<(y + 1) * w, with: data[from..<from + w]) }
        } else { // it was kept some other way
            bytes.withUnsafeMutableBytes { CGContext(data: $0.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)?.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h)) }
        }
        return Grey(bytes: bytes, width: w, height: h)
    }
    /// The same as a stencil, which lets paint through where it's light.
    static func mask(_ grey: Grey) -> CGImage? {
        guard let bytes = CGDataProvider(data: Data(grey.bytes) as CFData) else { return nil }
        return CGImage(width: grey.width, height: grey.height, bitsPerComponent: 8, bitsPerPixel: 8, bytesPerRow: grey.width, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: [], provider: bytes, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
    }
    static let lit = CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1)
    /// White, as solid as the greyscale picture is light.
    static func white(_ grey: Grey) -> CGImage? {
        guard let c = sheet(grey.width, grey.height), let to = c.data else { return nil }
        for y in 0..<grey.height {
            let row = (to + y * c.bytesPerRow).assumingMemoryBound(to: UInt32.self)
            for x in 0..<grey.width { row[x] = UInt32(grey.bytes[y * grey.width + x]) &* 0x01010101 }
        }
        return c.makeImage()
    }
}
