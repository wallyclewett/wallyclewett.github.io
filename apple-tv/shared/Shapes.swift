import CoreGraphics
import Foundation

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

    /// A box with its corners rounded off as far as they'll go.
    static func box(_ rect: CGRect, corner: CGFloat) -> CGPath {
        let r = min(corner, rect.width / 2, rect.height / 2)
        return r > 0 ? CGPath(roundedRect: rect, cornerWidth: r, cornerHeight: r, transform: nil) : CGPath(rect: rect, transform: nil)
    }
}

enum Paper {
    static let space = CGColorSpace(name: CGColorSpace.sRGB)!
    /// Somewhere to draw, `width` by `height` in dots. Zero is at the bottom left, as Core Graphics has it.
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
}
