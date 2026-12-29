import CoreGraphics
import CoreText
import Foundation

/// Sets words in the page's own fonts. Letters are drawn as outlines, so the line round them follows their shape.
enum Words {
    private static let files: [String: CTFontDescriptor] = {
        var found: [String: CTFontDescriptor] = [:]
        for name in ["Barlow-500", "Barlow-600", "BarlowSemiCondensed-500", "BarlowSemiCondensed-600"] {
            guard let url = Bundle.main.url(forResource: name, withExtension: "ttf"), let list = CTFontManagerCreateFontDescriptorsFromURL(url as CFURL) as? [CTFontDescriptor] else { continue }
            found[name] = list.first
        }
        return found
    }()

    static func font(_ size: CGFloat, weight: Int, face: String?) -> CTFont {
        let name = "\(face == "semi" ? "BarlowSemiCondensed" : "Barlow")-\(weight >= 600 ? 600 : 500)"
        guard let file = files[name] else { return CTFontCreateUIFontForLanguage(.system, size, nil)! }
        return CTFontCreateWithFontDescriptor(file, size, nil)
    }

    private static func line(_ runs: [Run], size: CGFloat, weight: Int, face: String?, track: CGFloat) -> CTLine {
        let text = NSMutableAttributedString(string: "")
        for run in runs {
            var look: [NSAttributedString.Key: Any] = [NSAttributedString.Key(kCTFontAttributeName as String): font(size, weight: run.weight ?? weight, face: face)]
            if track != 0 { look[NSAttributedString.Key(kCTTrackingAttributeName as String)] = track * size }
            text.append(NSAttributedString(string: run.text, attributes: look))
        }
        return CTLineCreateWithAttributedString(text as CFAttributedString)
    }

    /// How wide words are, in points. The brain lays the screen out with this.
    static func width(_ text: String, size: CGFloat, weight: Int, face: String?) -> CGFloat {
        CGFloat(CTLineGetTypographicBounds(line([Run(text: text, weight: nil)], size: size, weight: weight, face: face, track: 0), nil, nil, nil))
    }

    /// The letters' outlines, with y going down and the words' anchor at zero.
    static func outline(_ node: Node) -> CGPath {
        let line = line(node.runs, size: node.z ?? 24, weight: node.weight, face: node.face, track: node.track ?? 0), path = CGMutablePath()
        let left = -(node.a ?? 0) * CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
        for run in CTLineGetGlyphRuns(line) as! [CTRun] {
            let font = (CTRunGetAttributes(run) as NSDictionary)[kCTFontAttributeName as String] as! CTFont, count = CTRunGetGlyphCount(run)
            var glyphs = [CGGlyph](repeating: 0, count: count), places = [CGPoint](repeating: .zero, count: count)
            CTRunGetGlyphs(run, CFRange(location: 0, length: 0), &glyphs); CTRunGetPositions(run, CFRange(location: 0, length: 0), &places)
            for (glyph, place) in zip(glyphs, places) {
                guard let shape = CTFontCreatePathForGlyph(font, glyph, nil) else { continue } // a space
                path.addPath(shape, transform: CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: left + place.x, ty: -place.y))
            }
        }
        return path
    }

    /// Draws them into a context whose y goes down. `scale` is dots to a point, because shadows are measured in dots.
    static func draw(_ node: Node, _ path: CGPath, in c: CGContext, scale: CGFloat) {
        if let halo = node.halo {
            c.setStrokeColor(halo.colour.cg); c.setLineWidth(halo.width); c.setLineJoin(.round); c.addPath(path); c.strokePath()
        }
        c.saveGState()
        if let shade = node.shade { c.setShadow(offset: CGSize(width: 0, height: -shade.down * scale), blur: shade.blur * scale, color: shade.colour.cg) }
        c.setFillColor((node.f ?? .white).cg); c.addPath(path); c.fillPath()
        c.restoreGState()
    }

    /// A picture of the words, and where it goes from their anchor. Its edges fall on whole dots, so the letters stay crisp.
    static func picture(_ node: Node, scale: CGFloat) -> (image: CGImage, frame: CGRect)? {
        let path = outline(node), room = (node.halo?.width ?? 0) / 2 + (node.shade.map { $0.blur + $0.down } ?? 0) + 1 / scale, ink = path.boundingBoxOfPath
        guard !ink.isNull, !ink.isEmpty else { return nil }
        let all = ink.insetBy(dx: -room, dy: -room), left = (all.minX * scale).rounded(.down) / scale, top = (all.minY * scale).rounded(.down) / scale
        let frame = CGRect(x: left, y: top, width: ((all.maxX - left) * scale).rounded(.up) / scale, height: ((all.maxY - top) * scale).rounded(.up) / scale)
        guard let c = Paper.sheet(frame.size, scale: scale) else { return nil }
        c.translateBy(x: -left, y: -top); draw(node, path, in: c, scale: scale)
        return c.makeImage().map { ($0, frame) }
    }
}
