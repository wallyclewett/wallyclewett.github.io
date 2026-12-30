import CoreGraphics
import Foundation

/// What the sky towards a sunrise, sunset, moonrise or moonset is painted from. The brain sends it: see `view` in horizon.js.
struct SkyView: Decodable, Equatable {
    var moon: Bool, to: Double, first: Double, over: String, rating: String?, t: Double
    var low: Double?, mid: Double?, high: Double?, gap: Double?, wet: Bool, sun: Double
    var full: Double?, tilt: Double?, turn: Double?, wide: Double?
    var floor: Double, rem: Double
}

/// Paints what the forecast says you'd see, looking that way from the place it names: the cloud, the hills and the water, with the sun or the moon at its true bearing.
/// It follows the page's skyline.js step for step, so the two look the same. What each number does is written there, and `node apple-tv/tools/skyline.mjs` compares the two.
enum Skyline {
    typealias RGB = Sky.RGB
    private static let across = 59.0, tall = 3.5, rad = Double.pi / 180 // degrees from one side to the other, and how much taller hills are drawn

    /// The hills from Bulcock Beach: a letter for each fifth of a degree from 217 to 323, and a fiftieth of a degree up for each step.
    private static let ridge: [Double] = {
        let steps = Array("0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ".utf8)
        return "ddddeeeeedefggghhiijihhghhhiihiiijkkjijjkkkkkkkkkkjkkoqnlkklmmllmmmmmmllllpsrnllllllpCCskkjjklmmnmnnmmmmmmkjjjjjjhffhhhhhgghhlpqomoooonmllllknqolkjjjiijrBFIFulhgfggghggggjlnqqpliffffffghijklmmmnnmonlmoonppoooppppqqrrrsruuuwwxyyyxAAzzzzzBEJNPOPQNLIHFCCBAAAAzzBEFEDDCBCCDDDBBCCCEIIIIHGHHIJKMQUWVVUSPPOONNOQSTWWVSPLKKLLLKJJJJLLJKJKKKKIGGGFFFFFFGGGHHFEDDCFFFFFEEEFGGFEEDDEEEEDCAAAzzzyzBCCCDDDDDCCCBCCBCCDDDDCDDDCBDDCAAxwwwxxyyzBBzyzzzzzyyyyxxwvvvtttttttttttuuvvvvvuuttsrrrrqqqqppppnoonmnnnmkjjihihiijjkjjkkkkkjjlmnooonnmllllmmlmnnpsttt".utf8.map { Double(steps.firstIndex(of: $0) ?? 0) / 50 }
    }()
    private static func hill(_ b: Double) -> Double {
        if b < 217 || b > 323 { return 0.4 }
        let f = (b - 217) * 5, i = Int(f), last = ridge.count - 1
        return Sky.lerp(ridge[min(i, last)], ridge[min(i + 1, last)], f - Double(i))
    }
    /// A low line of trees along a far shore.
    private static func trees(_ b: Double, _ up: Double) -> Double { up * (0.7 + 0.3 * Sky.noise(b * 0.7, 7) + 0.25 * Sky.noise(b * 2.3, 3)) }

    /// Cloud at three heights, the highest first: kilometres up, how big and how drawn out each cloud is, how solid, and how soft its edge.
    private static let layers: [(up: Double, size: Double, long: Double, solid: Double, soft: Double)] = [(8, 7, 3.4, 0.72, 0.3), (4, 4.4, 1.8, 0.85, 0.2), (1.1, 1.9, 1.4, 0.95, 0.13)]
    private static let rose = RGB(244, 116, 134), amber = RGB(255, 152, 88), worth = ["Great": 1, "Good": 0.8, "Fair": 0.5, "Poor": 0.08]

    /// What the numbers come to: how much of the sun's colour reaches the cloud (`glow`), how grey that leaves things (`dull`), and the colours for the sun's height.
    private struct Mood {
        let cover: [Double], gap: Double, wet: Double, deck: Double, day: Double, glow: Double, dull: Double, open: Double, seed: Double, warm: Double
        let top: RGB, mid: RGB, far: RGB, lit: RGB, dark: RGB, sea: RGB, flat: RGB

        init(_ s: SkyView) {
            let low = s.low ?? 0, middle = s.mid ?? 0, high = s.high ?? 0
            cover = [high, middle, low]; gap = s.gap ?? 1; wet = s.wet ? 1 : 0; warm = s.moon ? 0 : 1; day = Sky.ease(s.sun, -8, 10)
            deck = 1 - (1 - high * 0.75) * (1 - middle) * (1 - low)
            let through: Double = s.wet ? 0 : gap * pow(1 - low, 0.8), due: Double = s.rating.flatMap { worth[$0] } ?? 0.6, dusk: Double = 0.16 * Sky.ease(s.sun, -9, -3) * (1 - Sky.ease(s.sun, 1, 6))
            glow = through * due * (s.moon ? dusk : 1)
            let poor: Double = s.rating == "Poor" ? 0.8 : 0, grey: Double = (1 - glow) * 0.92 * pow(deck, 1.5)
            dull = s.low == nil ? 0.6 : max(poor, grey); open = Sky.lerp(0.8, 0.5, wet) * gap
            seed = (s.t / 21600).rounded(.down).truncatingRemainder(dividingBy: 997)
            let c = Sky.colours(s.sun); (top, mid, far, lit, dark, sea) = (c[0], c[1], c[2], c[3], c[4], c[5])
            flat = Sky.mix(RGB(44, 56, 74), RGB(168, 184, 198), day)
        }
    }

    /* ---------- The air and the cloud ---------- */
    private struct Row { let away: Double, long: Double, clear: Double, thin: Double }
    private static func row(_ n: Int, _ v: Double, _ gap: Double) -> Row {
        let l = layers[n], away = l.up / tan((2.2 + 34 * pow(v, 1.15)) * rad)
        return Row(away: away / l.size, long: l.long, clear: (n == 2 ? 1 : 0.9) * Sky.ease(away, 60, 160) * gap, thin: 1 - 0.75 * Sky.ease(away, 90, 240))
    }
    private static func byte(_ v: Double) -> UInt8 { UInt8(Sky.clamp(v, 0, 255).rounded(.toNearestOrEven)) }

    /// The sky, and the cloud on a layer of its own so the sun or moon can go behind it. Small, then stretched: soft by nature and quick to paint. Four bytes a dot: red, green, blue and how solid.
    static func air(_ s: SkyView, width w: Int, height h: Int) -> (air: [UInt8], cloud: [UInt8]) {
        let m = Mood(s), shift = m.seed.truncatingRemainder(dividingBy: 31)
        func spot(_ n: Int, _ r: Row, _ sine: Double, _ cosine: Double) -> (Double, Double) { ((r.away * sine + Double(n * 71) + m.seed * 3.7) / r.long, r.away * cosine + Double(n * 19) + shift) }
        func turn(_ i: Int, of n: Int) -> Double { let along: Double = (Double(i) + 0.5) / Double(n) - 0.5; return along * across * rad } // how far round from the middle, across a picture that's `n` wide
        let cuts = (0..<3).map { n -> Double? in // how much of this very picture's pattern sits below each value, so 40% cover paints 40% of it
            guard m.cover[n] >= 0.02 else { return nil }
            let all = (0..<480).map { i -> Double in
                let way = turn(i % 24, of: 24), (x, y) = spot(n, row(n, (Double(i / 24) + 0.5) / 20, m.gap), sin(way), cos(way))
                return Sky.cloudy(x, y)
            }.sorted()
            let below: Double = (1 - m.cover[n] * 0.95) * Double(all.count)
            return all[Int(below)]
        }
        let sines: [Double] = (0..<w).map { sin(turn($0, of: w)) }, cosines: [Double] = (0..<w).map { cos(turn($0, of: w)) }
        let shade = Sky.mix(m.dark, RGB(70, 82, 98), 0.6 * m.wet), bright = Sky.mix(m.lit, m.flat, m.dull * 0.8)
        var air = [UInt8](repeating: 255, count: w * h * 4), cloud = [UInt8](repeating: 0, count: w * h * 4)
        air.withUnsafeMutableBufferPointer { a in cloud.withUnsafeMutableBufferPointer { p in
            for j in 0..<h {
                let v = 1 - (Double(j) + 0.5) / Double(h), u = 1 - v, rows = (0..<3).map { row($0, v, m.gap) }
                let plain = Sky.mix(u < 0.5 ? Sky.mix(m.top, m.mid, u * 2) : Sky.mix(m.mid, m.far, u * 2 - 1), Sky.mix(m.flat, Sky.mix(m.flat, RGB(235, 240, 244), 0.18), u), m.dull * Sky.lerp(1, 1 - m.open, Sky.ease(u, 0.72, 1)))
                let warm = Sky.mix(rose, amber, Sky.ease(u, 0.2, 0.85)), base = Sky.mix(plain, warm, 0.34 * m.glow * m.deck * m.warm) // enough lit cloud colours the air as well
                for i in 0..<w {
                    let o = (j * w + i) * 4, grain = (Sky.hash(i, j + 7) - 0.5) * 1.8; var c: RGB?, solid = 0.0
                    a[o] = byte(base.x + grain); a[o + 1] = byte(base.y + grain); a[o + 2] = byte(base.z + grain)
                    for n in 0..<3 {
                        guard let floor = cuts[n] else { continue }
                        let r = rows[n], (x, y) = spot(n, r, sines[i], cosines[i]), cut = floor + r.clear * 0.5, q = Sky.cloudy(x, y) - cut
                        if q <= 0 { continue }
                        let under = Sky.clamp(0.55 + 2.6 * (q - (Sky.cloudy(x + 0.1 / r.long, y + 0.25) - cut)))
                        let body = Sky.mix(Sky.mix(shade, bright, under * Sky.lerp(1, 0.55, m.wet)), warm, m.glow * Sky.lerp(0.55, 0.92, under)), much = Sky.ease(q, 0, layers[n].soft) * layers[n].solid * r.thin
                        c = c.map { Sky.mix($0, body, much / (much + solid * (1 - much))) } ?? body; solid += (1 - solid) * much
                    }
                    if let c { p[o] = byte(c.x); p[o + 1] = byte(c.y); p[o + 2] = byte(c.z); p[o + 3] = byte(255 * solid) }
                }
            }
        } }
        return (air, cloud)
    }

    /* ---------- The moon ---------- */
    /// The full moon's face: its seas (latitude, longitude and width in kilometres) and its brightest craters, where they really are.
    private static let maria: [(Double, Double, Double)] = [
        (33, -16, 1130), (18, -57, 900), (20, -40, 560), (12, -47, 760), (5, -52, 760), (30, -62, 600),
        (40, -42, 420), (-3, -44, 640), (46, -56, 420), (7, -30, 560), (4, -17, 330), (-10, -23, 440),
        (-21, -17, 660), (-15, -9, 340), (-24, -39, 410), (28, 17.5, 690), (8, 31, 800), (15, 24, 520),
        (2, 36, 520), (17, 58, 430), (-3, 50, 640), (-13, 53, 440), (-15, 35, 340), (-8, 34, 260),
        (13, 4, 260), (47, -31, 240), (57, -26, 240), (58, -6, 260), (57, 14, 240), (54, 29, 240),
    ]
    private static let rays: [(Double, Double, Double, Double)] = [(-43, -11, 2.2, 1), (10, -20, 2, 0.75), (8, -38, 1.3, 0.6), (24, -47, 1.2, 0.8), (16, 47, 1, 0.5)]
    private static let seas: [(RGB, Double, Double)] = maria.map { (point($0.0, $0.1), $0.2 / 60.6, min(1, 0.45 + $0.2 / 900)) }, craters: [(RGB, Double, Double)] = rays.map { (point($0.0, $0.1), $0.2, $0.3) }
    private static func point(_ la: Double, _ lo: Double) -> RGB { RGB(cos(la * rad) * sin(lo * rad), sin(la * rad), cos(la * rad) * cos(lo * rad)) }
    private static func away(_ a: RGB, _ b: RGB) -> Double { acos(Sky.clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1)) / rad }

    /// The moon, `size` dots across, lit as it'll be. Four bytes a dot, as for the sky.
    static func face(_ s: SkyView, size: Int) -> [UInt8] {
        let day = Sky.ease(s.sun, -8, 10), full = s.full ?? 1, tilt = (s.tilt ?? 0) * rad, turn = (s.turn ?? 0) * rad, half = Double(size) / 2, R = half - 1, co = cos(turn), si = sin(turn)
        let phase = acos(Sky.clamp(2 * full - 1, -1, 1)), sun = RGB(sin(phase) * sin(tilt), sin(phase) * cos(tilt), cos(phase)), ash = RGB(150, 166, 190)
        var p = [UInt8](repeating: 0, count: size * size * 4)
        p.withUnsafeMutableBufferPointer { p in
            for j in 0..<size {
                let tint = Sky.mix(Sky.mix(RGB(255, 244, 218), RGB(255, 208, 146), pow((Double(j) + 0.5) / Double(size), 1.3)), RGB(244, 248, 252), day)
                for i in 0..<size {
                    let x = (Double(i) + 0.5 - half) / R, y = -(Double(j) + 0.5 - half) / R, d = hypot(x, y), o = (j * size + i) * 4
                    if d > 1.03 { continue }
                    let e = min(d, 0.999), k = d > 0 ? e / d : 0, z = (1 - e * e).squareRoot(), lit = full > 0.985 ? 1 : Sky.ease(x * k * sun.x + y * k * sun.y + z * sun.z, -0.03, 0.3), u = (x * co - y * si) * k, v = (x * si + y * co) * k
                    let n = Sky.cloudy(u * 5 + 20, v * 5 + 30) - 0.5, fine = Sky.cloudy(u * 15 + 50, v * 15 + 9) - 0.5; var sea = 0.0, glow = 0.0
                    if lit > 0.02 {
                        let q = RGB(u, v, z)
                        for (at, r, deep) in seas { sea = max(sea, deep * (1 - Sky.ease(away(q, at) / r + n * 0.8 + fine * 0.3, 0.7, 1.36))) }
                        for (at, r, b) in craters { let a = away(q, at); glow += b * (0.22 * (1 - Sky.ease(a, r * 0.6, r * 2)) + 0.1 * (1 - Sky.ease(a, r, r * 7))) }
                    }
                    let w = Sky.clamp((Sky.lerp(1.02, 0.7, sea * 0.94) + fine * Sky.lerp(0.14, 0.06, sea) + n * 0.05 + glow) * Sky.lerp(1, 0.93, Sky.ease(d, 0.8, 1)), 0.4, 1.12), edge = Sky.clamp((1 - d) * R + 0.5)
                    p[o] = byte(tint.x * Sky.lerp(w, 1, 0.12)); p[o + 1] = byte(tint.y * w); p[o + 2] = byte(tint.z * pow(w, 1.12))
                    p[o + 3] = byte(255 * edge * Sky.lerp(lit, lit * Sky.lerp(0.86, w, 0.55), day))
                    if lit < 1 && day < 1 { // the rest of a thin moon, just showing
                        let faint = 0.075 * (1 - full) * (1 - day) * edge * (1 - lit), all = Double(p[o + 3]) / 255 + faint
                        if all > 0 { for n in 0..<3 { p[o + n] = byte(Sky.lerp(Double(p[o + n]), ash[n], faint / all)) } }
                        p[o + 3] = byte(255 * all)
                    }
                }
            }
        }
        return p
    }

    /* ---------- The picture ---------- */
    /// The whole picture, `size` in points.
    static func picture(_ s: SkyView, size: CGSize, scale: CGFloat) -> CGImage? {
        guard let c = Paper.sheet(size, scale: scale) else { return nil }
        draw(s, size: size, scale: Double(scale), in: c)
        return c.makeImage()
    }
    private static func image(_ dots: [UInt8], _ w: Int, _ h: Int) -> CGImage? {
        var d = dots
        for o in stride(from: 0, to: d.count, by: 4) { let a = Double(d[o + 3]) / 255, red = d[o]; d[o] = byte(Double(d[o + 2]) * a); d[o + 1] = byte(Double(d[o + 1]) * a); d[o + 2] = byte(Double(red) * a) } // as Core Graphics has them
        return d.withUnsafeMutableBytes { CGContext(data: $0.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: Paper.space, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)?.makeImage() }
    }

    /// Draws it all into a context whose y goes down.
    static func draw(_ s: SkyView, size: CGSize, scale: Double, in c: CGContext) {
        let W = Double(size.width), H = Double(size.height), floor = s.floor, rem = s.rem, m = Mood(s), hills = s.over == "hills", land = s.over == "land", px = W / across * tall, at = (s.to - s.first) / across * W
        let w = Int(min(W * 1.2, 520).rounded()), h = Int((floor / W * Double(w)).rounded()), (air, cloud) = Skyline.air(s, width: w, height: h), all = CGRect(x: 0, y: 0, width: W, height: floor)
        func put(_ dots: [UInt8], _ w: Int, _ h: Int, _ r: CGRect, solid: Double = 1) { // pictures are drawn from the bottom up
            guard let picture = image(dots, w, h) else { return }
            c.saveGState(); c.setAlpha(solid); c.interpolationQuality = .high; c.translateBy(x: 0, y: r.minY + r.maxY); c.scaleBy(x: 1, y: -1); c.draw(picture, in: r); c.restoreGState()
        }
        func round(_ x: Double, _ y: Double, _ r: Double, _ colour: CGColor) { c.setFillColor(colour); c.fillEllipse(in: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r)) }

        put(air, w, h, all)
        let night = Sky.ease(-s.sun, 3, 13) * (1 - m.deck * 0.9)
        if night > 0.03 { for i in 0..<60 { round(Sky.hash(i, 3) * W, pow(Sky.hash(i, 8), 1.4) * floor * 0.72, (0.025 + 0.035 * pow(Sky.hash(i, 13), 3)) * rem, Sky.ink(RGB(255, 255, 255), (0.15 + 0.65 * Sky.hash(i, 21)) * night)) } }

        // The sun just going behind what's there, or the moon just clear of it.
        let up = (hills ? hill(s.to) : land ? 0.8 : s.over == "strip" ? 0.36 : 0) * px, veil = (1 - m.cover[2] * 0.9) * (1 - m.cover[1] * 0.6) * (1 - m.cover[0] * 0.25), seen = veil * Sky.lerp(0.4, 1, m.gap) * (s.wet ? 0.15 : s.low == nil ? 0.5 : 1)
        let r = s.moon ? 1.35 * rem * pow((s.wide ?? 0.52) / 0.52, 3) : 0.64 * rem, y = floor - up - r * (s.moon ? 0.8 : 0.3), shine = s.moon ? (1 - m.day) * seen * pow(s.full ?? 1, 1.6) : seen
        func halo(_ from: Double, _ to: Double, _ stops: [(Double, RGB, Double)]) {
            guard let g = CGGradient(colorsSpace: Paper.space, colors: stops.map { Sky.ink($0.1, $0.2) } as CFArray, locations: stops.map { CGFloat($0.0) }) else { return }
            c.drawRadialGradient(g, startCenter: CGPoint(x: at, y: y), startRadius: from, endCenter: CGPoint(x: at, y: y), endRadius: to, options: .drawsBeforeStartLocation)
        }
        c.saveGState(); c.clip(to: all)
        if s.moon {
            halo(r * 0.8, r * 4.6, [(0, RGB(255, 220, 164), 0.44 * shine), (0.35, RGB(255, 206, 150), 0.16 * shine), (1, RGB(255, 200, 140), 0)])
            let dots = Int((2 * r * min(scale, 2)).rounded()); put(face(s, size: dots), dots, dots, CGRect(x: at - r, y: y - r, width: 2 * r, height: 2 * r), solid: Sky.lerp(0.25, 1, seen))
        } else {
            halo(0, r * 7.5, [(0, RGB(255, 228, 164), 0.8 * shine), (0.3, RGB(255, 192, 112), 0.36 * shine), (1, RGB(255, 170, 90), 0)])
            round(at, y, r, Sky.ink(RGB(255, 240, 202), Sky.lerp(0.12, 1, Sky.ease(shine, 0, 0.6))))
        }
        put(cloud, w, h, all)
        c.setBlendMode(.screen); halo(0, r * (s.moon ? 3.4 : 9), [(0, RGB(255, 196, 124), (s.moon ? 0.16 : 0.42) * shine), (1, RGB(255, 160, 90), 0)])
        c.restoreGState()

        // The hills, the shore in front of them, and the water.
        func shape(_ colour: RGB, _ up: (Double) -> Double) {
            c.setFillColor(Sky.ink(colour)); c.move(to: CGPoint(x: 0, y: floor + 0.5))
            for i in 0...300 { let u = Double(i) / 300; c.addLine(to: CGPoint(x: W * u, y: floor - up(s.first + across * u) * px)) }
            c.addLine(to: CGPoint(x: W, y: floor + 0.5)); c.closePath(); c.fillPath()
        }
        if hills { shape(Sky.mix(Sky.mix(Sky.mix(m.dark, m.far, 0.16), RGB(52, 70, 94), 0.55), m.flat, 0.3 * m.dull), hill) }
        if hills || land || s.over == "strip" { shape(Sky.mix(Sky.mix(m.dark, RGB(20, 40, 46), 0.75), m.far, 0.05)) { trees($0, land ? 0.9 : hills ? 0.24 : 0.4) } }
        let near = Sky.mix(Sky.mix(m.sea, m.flat, 0.35 * m.dull), amber, 0.16 * m.glow * m.deck * m.warm)
        let water: [(Double, RGB)] = land ? [(0, Sky.mix(m.dark, RGB(20, 40, 46), 0.75)), (1, Sky.mix(m.dark, RGB(8, 22, 28), 0.9))] : [(0, Sky.mix(near, m.far, 0.42 * (1 - m.dull) + 0.1)), (0.35, Sky.mix(near, m.mid, 0.12)), (1, Sky.mix(near, RGB(4, 22, 40), 0.45))]
        if let g = CGGradient(colorsSpace: Paper.space, colors: water.map { Sky.ink($0.1) } as CFArray, locations: water.map { CGFloat($0.0) }) {
            c.saveGState(); c.clip(to: CGRect(x: 0, y: floor, width: W, height: H - floor)); c.drawLinearGradient(g, start: CGPoint(x: 0, y: floor), end: CGPoint(x: 0, y: H), options: []); c.restoreGState()
        }
        c.setLineCap(.round)
        func line(_ x: Double, _ y: Double, _ toX: Double, _ toY: Double, _ colour: CGColor, _ thick: Double) { c.setStrokeColor(colour); c.setLineWidth(thick * rem); c.move(to: CGPoint(x: x, y: y)); c.addLine(to: CGPoint(x: toX, y: toY)); c.strokePath() }
        if !land { // its light on the water, in broken bands that widen towards you, and ripples
            for i in 0..<46 {
                let q = Sky.hash(i, 71), half = Sky.lerp(r * 0.5, r * 1.15, q) * (0.35 + 0.75 * Sky.hash(i, 72)), x = at + (Sky.hash(i, 73) - 0.5) * r * 0.7 - half, y = floor + rem * (0.1 + 2.5 * pow(q, 1.25))
                line(x, y, x + 2 * half, y, Sky.ink(s.moon ? RGB(255, 216, 156) : RGB(255, 214, 160), (s.moon ? 0.66 : 0.72) * shine * Sky.lerp(0.9, 0.35, q)), Sky.lerp(0.056, 0.12, q))
            }
            let ripple = Sky.mix(m.far, RGB(255, 255, 255), 0.4)
            for i in 0..<90 {
                let q = Sky.hash(i, 31), x = Sky.hash(i, 47) * W, y = floor + rem * 0.13 + (H - floor) * pow(q, 1.7)
                line(x, y, x + Sky.lerp(0.3, 1.6, q) * (0.5 + Sky.hash(i, 5)) * rem, y, Sky.ink(ripple, 0.05 + 0.1 * Sky.hash(i, 9)), Sky.lerp(0.03, 0.08, q))
            }
        }
        if s.wet { for i in 0..<230 { // rain
            let x = Sky.hash(i, 61) * W * 1.1, y = floor * Sky.lerp(0.12, 1, Sky.hash(i, 62)), long = Sky.lerp(0.5, 1.25, Sky.hash(i, 63)) * rem
            line(x, y, x - long * 0.2, y + long, Sky.ink(RGB(214, 228, 240), 0.1 + 0.26 * Sky.hash(i, 64)), 0.05)
        } }
    }
}
