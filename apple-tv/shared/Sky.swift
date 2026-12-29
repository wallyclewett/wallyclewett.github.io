import CoreGraphics
import Foundation

/// What the sky is painted from. The lists run from `from` to `to`: every hour, or every ten minutes for the sun's height and the sea's surface.
struct SkyScene: Decodable, Equatable {
    var from: Double, to: Double, horizon: Double, rem: Double
    var cloud: [Double?], low: [Double?], mid: [Double?], high: [Double?], rain: [Double?], wave: [Double?], period: [Double?]
    var sun: [Double], sea: [Double]

    private func spot(_ t: Double, _ gap: Double, _ count: Int) -> (Int, Double) {
        let f = min(max((t - from) / gap, 0), Double(count - 1)), i = min(Int(f), max(count - 2, 0))
        return (i, f - Double(i))
    }
    func hourly(_ list: KeyPath<SkyScene, [Double?]>, _ t: Double) -> Double? {
        let l = self[keyPath: list]; guard !l.isEmpty else { return nil }
        let (i, u) = spot(t, 3600, l.count)
        guard let a = l[i], i + 1 < l.count, let b = l[i + 1] else { return l[i] }
        return a + (b - a) * u
    }
    func often(_ list: KeyPath<SkyScene, [Double]>, _ t: Double) -> Double {
        let l = self[keyPath: list]; guard let first = l.first else { return 0 }
        let (i, u) = spot(t, 600, l.count)
        return i + 1 < l.count ? l[i] + (l[i + 1] - l[i]) * u : first
    }
}

/// Paints the sky from the forecast: daylight, cloud at three heights, rain and stars, with the tide as the sea.
/// It follows the page's sky.js step for step, so the two look the same.
enum Sky {
    typealias RGB = SIMD3<Double>

    static func clamp(_ v: Double, _ a: Double = 0, _ b: Double = 1) -> Double { min(max(v, a), b) }
    static func ease(_ v: Double, _ a: Double, _ b: Double) -> Double { let u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u) }
    static func lerp(_ a: Double, _ b: Double, _ u: Double) -> Double { a + (b - a) * u }
    static func mix(_ a: RGB, _ b: RGB, _ u: Double) -> RGB { a + (b - a) * u }

    /// Colours by the sun's height: the sky's top, middle and horizon, then a cloud's lit and shaded sides, then the sea.
    private static let light: [(Double, [RGB])] = [
        (-16, [RGB(5, 12, 28), RGB(9, 20, 42), RGB(16, 32, 58), RGB(40, 54, 78), RGB(15, 24, 42), RGB(9, 38, 62)]),
        (-9, [RGB(12, 26, 58), RGB(27, 44, 88), RGB(58, 68, 112), RGB(66, 74, 108), RGB(24, 32, 60), RGB(14, 48, 76)]),
        (-4, [RGB(32, 58, 112), RGB(92, 94, 142), RGB(214, 134, 116), RGB(226, 142, 124), RGB(74, 68, 108), RGB(36, 76, 108)]),
        (0, [RGB(48, 96, 158), RGB(146, 150, 178), RGB(250, 174, 104), RGB(255, 196, 150), RGB(122, 108, 138), RGB(44, 100, 136)]),
        (6, [RGB(50, 118, 190), RGB(126, 176, 214), RGB(252, 218, 162), RGB(255, 236, 212), RGB(146, 152, 174), RGB(32, 116, 156)]),
        (18, [RGB(36, 118, 204), RGB(98, 174, 228), RGB(198, 228, 240), RGB(255, 255, 255), RGB(158, 178, 196), RGB(20, 122, 168)]),
        (90, [RGB(22, 104, 196), RGB(78, 162, 226), RGB(172, 220, 242), RGB(255, 255, 255), RGB(156, 180, 200), RGB(14, 124, 172)]),
    ]
    static func colours(_ height: Double) -> [RGB] {
        var i = 1; while i < light.count - 1 && height > light[i].0 { i += 1 }
        let (a, b) = (light[i - 1], light[i]), u = clamp((height - a.0) / (b.0 - a.0))
        return zip(a.1, b.1).map { mix($0, $1, u) }
    }

    /// Smooth noise, the same every time, so clouds don't jump when the sky is painted again.
    static func hash(_ x: Int, _ y: Int) -> Double {
        var h = UInt32(truncatingIfNeeded: x) &* 374761393 &+ UInt32(truncatingIfNeeded: y) &* 668265263
        h = (h ^ h >> 13) &* 1274126177
        return Double(h ^ h >> 16) / 4294967296
    }
    static func noise(_ x: Double, _ y: Double) -> Double {
        let i = x.rounded(.down), j = y.rounded(.down), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), m = Int(i), n = Int(j)
        return lerp(lerp(hash(m, n), hash(m + 1, n), u), lerp(hash(m, n + 1), hash(m + 1, n + 1), u), v)
    }
    static func cloudy(_ x: Double, _ y: Double) -> Double {
        let one = 0.5 * noise(x, y), two = 0.25 * noise(1.68 * x - 1.26 * y + 9, 1.26 * x + 1.68 * y)
        let three = 0.15 * noise(1.89 * x - 3.86 * y + 3, 3.86 * x + 1.89 * y + 5), four = 0.1 * noise(7.82 * x + 3.81 * y, 7.82 * y - 3.81 * x + 1)
        return one + two + three + four
    }
    /// How much noise sits below each value, so 40% cover paints 40% of the band.
    private static let ranked: [Double] = (0..<4000).map { cloudy(Double($0) * 0.37 + 0.11, (Double($0) * 0.713).truncatingRemainder(dividingBy: 40)) }.sorted()
    private static func cutoff(_ cover: Double) -> Double { ranked[min(ranked.count - 1, Int((1 - cover) * Double(ranked.count)))] }

    /// Each layer of cloud: where it sits (0 is the top, 1 the horizon), how thick, how stretched, and how solid.
    /// A bank thins out towards its edges, billowing at the top and flatter underneath, so even a full one never looks cut off.
    private struct Layer { let list: KeyPath<SkyScene, [Double?]>, mid, deep, sx, sy, solid, soft: Double }
    private static let layers = [
        Layer(list: \.high, mid: 0.2, deep: 0.288, sx: 0.3, sy: 7, solid: 0.5, soft: 0.3),
        Layer(list: \.mid, mid: 0.4, deep: 0.312, sx: 0.55, sy: 5.5, solid: 0.85, soft: 0.17),
        Layer(list: \.low, mid: 0.66, deep: 0.36, sx: 0.8, sy: 5, solid: 0.97, soft: 0.12),
    ]
    private struct Column { var hour: Double, day: Double, wet: Double, top: RGB, middle: RGB, low: RGB, lit: RGB, dark: RGB, cut: [Double] }

    /// The air, a dot at a time but small, to be stretched: soft by nature and quick to paint. Four bytes a dot: blue, green, red and 255.
    static func air(_ s: SkyScene, width w: Int, height h: Int, wide: Double, floor: Double) -> [UInt8] {
        let columns: [Column] = (0..<w).map { i in
            let t = s.from + (Double(i) + 0.5) / Double(w) * (s.to - s.from), up = s.often(\.sun, t), c = colours(up), day = ease(up, -8, 10)
            func soft(_ list: KeyPath<SkyScene, [Double?]>, _ weights: [Double]) -> Double? {
                var sum = 0.0, n = 0.0
                for (i, w) in weights.enumerated() where w > 0 { if let v = s.hourly(list, t + Double(i - 2) * 2700) { sum += w * v; n += w } }
                return n > 0 ? sum / n : nil
            }
            let all = soft(\.cloud, [0, 1, 2, 1, 0]) ?? 0, cover = clamp((soft(\.cloud, [1, 2, 3, 2, 1]) ?? 0) / 100) // cloud comes and goes gently, and it takes more than one cloudy hour to grey the sky
            let flat = mix(RGB(26, 38, 56), RGB(176, 192, 204), day), grey = 0.85 * pow(cover, 2.4) // an overcast day has no blue in it
            return Column(hour: (t / 3600).truncatingRemainder(dividingBy: 5000), day: day, wet: ease(s.hourly(\.rain, t) ?? 0, 0.25, 0.8),
                top: mix(c[0], mix(flat, RGB(96, 116, 134), 0.5 * day), grey), middle: mix(c[1], flat, grey), low: mix(c[2], mix(flat, RGB(216, 224, 228), day), grey), lit: c[3], dark: c[4],
                cut: layers.map { l in let v = soft(l.list, [0, 1, 2, 1, 0]) ?? all; return v < 1 ? 2 : cutoff(clamp(v / 100 * 0.92 + 0.02 * min(1, v / 4))) })
        }
        let zoom = wide / s.rem / ((s.to - s.from) / 3600) / 1.67 // clouds keep their shape however wide an hour is
        var out = [UInt8](repeating: 255, count: w * h * 4)
        out.withUnsafeMutableBufferPointer { px in
            for i in 0..<w {
                let col = columns[i]
                for j in 0..<h {
                    let v = min((Double(j) + 0.5) / Double(h) / floor, 1.02)
                    var c = v < 0.5 ? mix(col.top, col.middle, v * 2) : mix(col.middle, col.low, (v - 0.5) * 2)
                    for k in 0..<3 {
                        let l = layers[k], band = 1 - abs(v - l.mid) / l.deep
                        if band <= 0 || col.cut[k] > 1 { continue }
                        let thin = 1 - min(1, band * (v < l.mid ? 1.2 : 1.8)), lift = thin * (0.22 + thin * thin * thin * max(0, 0.68 - col.cut[k]))
                        let x = col.hour * zoom * l.sx + Double(k * 71), y = v * l.sy + Double(k * 19), d = cloudy(x, y) - col.cut[k] - lift
                        if d <= 0 { continue }
                        // Light falls from the upper left.
                        let thick = ease(d, 0, l.soft), shade = clamp(0.62 + 3.4 * (d - (cloudy(x - 0.35, y - 0.05 * l.sy) - col.cut[k] - lift)) - 1.1 * d * (1 + col.wet))
                        c = mix(c, mix(mix(col.dark, RGB(70, 84, 100), 0.35 * col.wet * col.day), col.lit, shade), thick * l.solid)
                    }
                    let grain = (hash(i, j + 7) - 0.5) * 1.6, o = (j * w + i) * 4 // a touch of grain hides banding
                    px[o] = UInt8(clamp((c.z + grain).rounded(), 0, 255)); px[o + 1] = UInt8(clamp((c.y + grain).rounded(), 0, 255)); px[o + 2] = UInt8(clamp((c.x + grain).rounded(), 0, 255))
                }
            }
        }
        return out
    }

    private static func ink(_ c: RGB, _ a: Double = 1) -> CGColor { CGColor(srgbRed: c.x / 255, green: c.y / 255, blue: c.z / 255, alpha: a) }

    /// The whole picture, `size` in points.
    static func picture(_ s: SkyScene, size: CGSize, scale: CGFloat) -> CGImage? {
        guard let c = Paper.sheet(size, scale: scale) else { return nil }
        draw(s, size: size, air: air(s, size: size), in: c)
        return c.makeImage()
    }

    /// The air as a picture, about half size.
    static func air(_ s: SkyScene, size: CGSize) -> CGImage? {
        let W = Double(size.width), H = Double(size.height), w = min(1240, Int((W / 2).rounded())), h = Int((Double(w) * H / W * 1.15).rounded())
        var small = air(s, width: w, height: h, wide: W, floor: s.horizon / H)
        return small.withUnsafeMutableBytes { CGContext(data: $0.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: Paper.space, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)?.makeImage() }
    }

    /// Draws it all into a context whose y goes down.
    static func draw(_ s: SkyScene, size: CGSize, air: CGImage?, in c: CGContext) {
        let W = Double(size.width), H = Double(size.height), rem = s.rem, horizon = s.horizon
        func time(_ x: Double) -> Double { s.from + x / W * (s.to - s.from) }
        if let air {
            c.saveGState(); c.interpolationQuality = .high
            c.translateBy(x: 0, y: size.height); c.scaleBy(x: 1, y: -1) // pictures are drawn from the bottom up
            c.draw(air, in: CGRect(origin: .zero, size: size)); c.restoreGState()
        }

        // Stars. The cloud's cover decides how much shows.
        for i in 0..<Int((W * 0.6).rounded(.up)) {
            let x = hash(i, 3) * W, y = pow(hash(i, 8), 1.3) * horizon * 0.92, t = time(x), dark = ease(-s.often(\.sun, t), 7, 14), clear = 1 - clamp((s.hourly(\.cloud, t) ?? 0) / 100) * 0.92
            if dark * clear < 0.05 { continue }
            let r = (0.03 + 0.05 * pow(hash(i, 13), 3)) * rem
            c.setFillColor(ink(RGB(255, 255, 255), dark * clear * (0.25 + 0.7 * hash(i, 21)))); c.fillEllipse(in: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r))
        }

        // Rain falls from the low cloud, thicker as it gets likelier.
        c.setLineCap(.round)
        for x in stride(from: 0, to: W, by: rem * 0.12) {
            let t = time(x), p = ease(s.hourly(\.rain, t) ?? 0, 0.22, 0.85), k = Int(x.rounded())
            if p <= 0 { continue }
            for n in 0..<5 where hash(k, n * 7 + 1) < p * 0.75 {
                let y = horizon * lerp(0.6, 0.98, hash(k, n * 13 + 2)), long = rem * lerp(0.35, 0.95, hash(k, n + 40)), day = ease(s.often(\.sun, t), -8, 8)
                c.setStrokeColor(ink(mix(RGB(168, 200, 228), RGB(58, 108, 158), day), lerp(0.3, 0.75, hash(k, n + 60) * p))); c.setLineWidth(rem * 0.055)
                c.move(to: CGPoint(x: x, y: y)); c.addLine(to: CGPoint(x: x - long * 0.22, y: min(y + long, horizon + rem))); c.strokePath()
            }
        }

        // The sea: its surface is the tide.
        let line = CGMutablePath(); line.move(to: CGPoint(x: 0, y: s.often(\.sea, s.from)))
        for x in stride(from: 0, through: W, by: 2) { line.addLine(to: CGPoint(x: x, y: s.often(\.sea, time(x)))) }
        let body = CGMutablePath(); body.addPath(line); body.addLine(to: CGPoint(x: W, y: H)); body.addLine(to: CGPoint(x: 0, y: H)); body.closeSubpath()
        c.saveGState(); c.addPath(body); c.clip()
        let along = (0...96).map { i -> CGColor in
            let t = lerp(s.from, s.to, Double(i) / 96), sea = colours(s.often(\.sun, t))[5]
            return ink(mix(sea, mix(sea, RGB(84, 112, 128), 0.5), pow(clamp((s.hourly(\.cloud, t) ?? 0) / 100), 2)))
        }
        if let g = CGGradient(colorsSpace: Paper.space, colors: along as CFArray, locations: nil) { c.drawLinearGradient(g, start: .zero, end: CGPoint(x: W, y: 0), options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]) }
        let down = [ink(RGB(2, 20, 40), 0), ink(RGB(2, 20, 40), 0.62)]
        if let g = CGGradient(colorsSpace: Paper.space, colors: down as CFArray, locations: nil) { c.drawLinearGradient(g, start: CGPoint(x: 0, y: horizon - rem), end: CGPoint(x: 0, y: H), options: []) }
        for n in 1...7 { // swell under the surface, as high and as long as the forecast waves
            var a = 0.0, started = false
            for x in stride(from: 0, through: W, by: 2) {
                let t = time(x)
                a += 2 / (rem * lerp(1.1, 2.4, clamp(((s.hourly(\.period, t) ?? 8) - 4) / 10)))
                let y = s.often(\.sea, t) + Double(n) * rem * 0.62 + sin(a * 2 * .pi / 1.6 + Double(n) * 1.9) * rem * 0.13 * clamp(s.hourly(\.wave, t) ?? 1, 0.3, 2.5)
                if started { c.addLine(to: CGPoint(x: x, y: y)) } else { c.move(to: CGPoint(x: x, y: y)); started = true }
            }
            c.setStrokeColor(ink(RGB(190, 232, 248), 0.2 - Double(n) * 0.022)); c.setLineWidth(rem * 0.06); c.strokePath()
        }
        c.restoreGState()
        c.setStrokeColor(ink(RGB(255, 255, 255), 0.85)); c.setLineWidth(rem * 0.11); c.setLineJoin(.round); c.addPath(line); c.strokePath()
    }
}
