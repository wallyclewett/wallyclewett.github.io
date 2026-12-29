import CoreGraphics
import Foundation

/// Paints what the brain describes as a picture, for the home screen. The app itself uses layers, so things can move: see Stage.swift.
/// It paints a strip at a time, because there's little memory to do it in: see JPEG.swift.
final class Painter {
    private let scale: CGFloat
    private var air: CGImage?, stills: [String: CGImage] = [:] // slow to make, so they're kept from strip to strip

    init(scale: CGFloat) { self.scale = scale }

    func jpeg(_ banner: Banner) -> Data? {
        let width = Int((banner.w * scale).rounded()), height = Int((banner.h * scale).rounded()), strip = 64
        guard let c = Paper.sheet(width, strip), let dots = c.data?.assumingMemoryBound(to: UInt8.self) else { return nil }
        var file = JPEG(width: width, height: height, quality: 88)
        for top in stride(from: 0, to: height, by: strip) {
            autoreleasepool {
                c.saveGState(); defer { c.restoreGState() }
                c.translateBy(x: 0, y: CGFloat(strip + top)); c.scaleBy(x: scale, y: -scale) // from the top down, in points
                banner.k.forEach { draw($0, in: c) }
            }
            file.add(dots, rowBytes: c.bytesPerRow, rows: min(strip, height - top))
        }
        air = nil
        return file.end()
    }

    #if DEBUG
    func whole(_ banner: Banner) -> CGImage? {
        guard let c = Paper.sheet(CGSize(width: banner.w, height: banner.h), scale: scale) else { return nil }
        banner.k.forEach { draw($0, in: c) }; air = nil
        return c.makeImage()
    }
    #endif
    private func draw(_ n: Node, in c: CGContext) {
        guard n.o != 0 else { return }
        c.saveGState(); defer { c.restoreGState() }
        if let o = n.o { c.setAlpha(o) }
        c.translateBy(x: n.at.x, y: n.at.y)
        switch n.t {
        case .group:
            if let turn = n.r { c.rotate(by: turn * .pi / 180) }
            c.scaleBy(x: n.scale, y: n.scale)
            if let b = n.clip { c.addPath(CGPath.box(CGRect(x: b[0], y: b[1], width: b[2], height: b[3]), corner: b[4])); c.clip() }
            n.k?.forEach { draw($0, in: c) }
        case .box:
            let all = CGRect(origin: .zero, size: n.rect.size), shape = CGPath.box(all, corner: n.corner)
            c.saveGState()
            if let s = n.shade { c.setShadow(offset: CGSize(width: 0, height: -s.down * scale), blur: s.blur * scale, color: s.colour.cg) } // shadows are measured in dots, going up
            if let f = n.f, f.alpha > 0 { c.setFillColor(f.cg); c.addPath(shape); c.fillPath() }
            c.restoreGState()
            if let glow = n.glow, let g = ramp(glow) { c.drawRadialGradient(g, startCenter: CGPoint(x: all.midX, y: all.midY), startRadius: 0, endCenter: CGPoint(x: all.midX, y: all.midY), endRadius: all.width / 2, options: []) }
            if let edge = n.edge { c.setStrokeColor(edge.colour.cg); c.setLineWidth(edge.width); c.addPath(shape); c.strokePath() }
        case .path:
            let path = CGPath.reading(n.d ?? ""); c.setLineCap(.round); c.setLineJoin(.round)
            if let r = n.ramp, let g = ramp(r.stops) { // only filled shapes have one here
                c.addPath(path); c.clip(); c.drawLinearGradient(g, start: CGPoint(x: 0, y: r.from), end: CGPoint(x: 0, y: r.to), options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]); return
            }
            if let f = n.f { c.setFillColor(f.cg); c.addPath(path); c.fillPath() }
            if let line = n.c { c.setStrokeColor(line.cg); c.setLineWidth(n.w ?? 1); if let dash = n.dash { c.setLineDash(phase: 0, lengths: dash) }; c.addPath(path); c.strokePath() }
        case .words: Words.draw(n, Words.outline(n), in: c, scale: scale)
        case .activity:
            guard let name = n.n, let still = stills[name] ?? Paper.grey("Stills/\(name)").flatMap(Paper.mask) else { return }
            stills[name] = still
            let all = CGRect(x: 0, y: 0, width: n.w ?? 0, height: n.w ?? 0)
            c.addPath(CGPath.box(all, corner: all.width / 2)); c.clip()
            c.translateBy(x: 0, y: all.height); c.scaleBy(x: 1, y: -1); c.interpolationQuality = .high // pictures are drawn from the bottom up
            c.clip(to: all, mask: still); c.setFillColor(Paper.lit); c.fill(all)
        case .sky:
            guard let sky = n.sky else { return }
            air = air ?? Sky.air(sky, size: n.rect.size)
            Sky.draw(sky, size: n.rect.size, air: air, in: c)
        }
    }
    private func ramp(_ stops: [Stop]) -> CGGradient? { CGGradient(colorsSpace: Paper.space, colors: stops.map { $0.colour.cg } as CFArray, locations: stops.map(\.at)) }
}
