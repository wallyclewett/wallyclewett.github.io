import Foundation
#if canImport(ImageIO)
import CoreGraphics
import ImageIO
#endif

/// The rain radar's heavy sums: reading its pictures, working out which way the rain is going, and painting it. An Apple TV runs JavaScript
/// too slowly for these, so they're here as well. They follow the page's rain.js and shots.js step for step: see those for why, and run
/// tools/rain.mjs after changing either, to check that they still agree.
///
/// A picture is `wide` dots across, a byte a dot. A dot holds how strong the echo is in dBZ, and 0 is dry.
enum Rain {
    static let wide = 512
    private static let speck = 12, shower = 30, storm = 90, reach = 20 // dots, for what's too small to be rain

    /* ---------- Reading a picture ---------- */
    private static let ink: [(from: Double, r: Double, g: Double, b: Double)] = [(15, 136, 221, 238), (20, 0, 163, 224), (25, 0, 119, 170), (30, 0, 85, 136), (35, 0, 68, 96), (35, 255, 238, 0), (40, 255, 170, 0), (45, 255, 119, 0), (45, 255, 68, 0), (50, 193, 0, 0), (55, 68, 0, 0), (55, 255, 170, 255), (60, 255, 119, 255), (65, 255, 68, 255), (65, 255, 255, 255)]
    private static func dbz(_ r: Double, _ g: Double, _ b: Double) -> UInt8 { // the nearest of the feed's colours
        var best = Double.infinity, found = 0.0
        for (i, a) in ink.enumerated() {
            let c = i + 1 < ink.count ? ink[i + 1] : (from: a.from + 1, r: a.r, g: a.g, b: a.b)
            var n = a.from
            repeat {
                let f = (n - a.from) / max(c.from - a.from, 1), x = r - a.r - (c.r - a.r) * f, y = g - a.g - (c.g - a.g) * f, z = b - a.b - (c.b - a.b) * f, off = x * x + y * y + z * z
                if off < best { best = off; found = n }
                n += 1
            } while n < c.from
        }
        return UInt8(found)
    }
    /// From red, green, blue and how solid it is, a byte each, with the first three already multiplied by the last.
    static func read(_ rgba: [UInt8]) -> [UInt8] {
        var out = [UInt8](repeating: 0, count: rgba.count / 4), known: [UInt32: UInt8] = [:], last: UInt32 = 0, value: UInt8 = 0 // most dots are the same as the one before
        rgba.withUnsafeBufferPointer { p in
            for i in out.indices {
                let j = i * 4, solid = Int(p[j + 3]); if solid <= 230 { continue }
                func whole(_ k: Int) -> UInt32 { solid == 255 ? UInt32(p[j + k]) : UInt32(min((Int(p[j + k]) * 255 + solid / 2) / solid, 255)) }
                let (r, g, b) = (whole(0), whole(1), whole(2)), key = 1 << 24 | r << 16 | g << 8 | b
                if key != last { last = key; value = known[key] ?? { let v = dbz(Double(r), Double(g), Double(b)); known[key] = v; return v }() }
                out[i] = value
            }
        }
        return out
    }

    /// Hands over every patch of echo in turn, as a list of its dots.
    private static func patches(_ d: [UInt8], _ each: (ArraySlice<Int32>) -> Void) {
        var list: [Int32] = [], left = d // what's still to find
        for i in d.indices where left[i] != 0 {
            let first = list.count; list.append(Int32(i)); left[i] = 0
            var n = first
            while n < list.count {
                let j = Int(list[n]), x = j % wide; n += 1
                for y in [-wide, 0, wide] where j + y >= 0 && j + y < d.count {
                    for k in j + y - (x > 0 ? 1 : 0)...j + y + (x < wide - 1 ? 1 : 0) where left[k] != 0 { left[k] = 0; list.append(Int32(k)) }
                }
            }
            each(list[first...]); list.removeAll(keepingCapacity: true)
        }
    }
    /// The picture without planes, ships and stray signals.
    static func tidy(_ d: [UInt8], _ before: [UInt8]?, least: Int = speck) -> [UInt8] {
        let w = wide + 1, high = d.count / wide
        var out = [UInt8](repeating: 0, count: d.count), sums: [Int32] = [] // `sums` has how many of the dots before were wet, above and left of each
        if let before, before.count == d.count {
            var was = [UInt8](repeating: 0, count: d.count)
            patches(before) { p in if p.count >= speck { for i in p { was[Int(i)] = 1 } } }
            sums = [Int32](repeating: 0, count: w * (high + 1))
            for y in 0..<high { var row: Int32 = 0; for x in 0..<wide { row += Int32(was[y * wide + x]); sums[(y + 1) * w + x + 1] = sums[y * w + x + 1] + row } }
        }
        func near(_ i: Int32) -> Bool { // whether any were, close to this one
            let x = Int(i) % wide, y = Int(i) / wide, x0 = max(x - reach, 0), y0 = max(y - reach, 0), x1 = min(x + reach + 1, wide), y1 = min(y + reach + 1, high)
            return sums[y1 * w + x1] - sums[y0 * w + x1] - sums[y1 * w + x0] + sums[y0 * w + x0] > 0
        }
        patches(d) { p in
            guard sums.isEmpty ? p.count >= shower : p.count >= least && (p.count >= storm || p.contains(where: near)) else { return }
            for i in p { out[Int(i)] = d[Int(i)] }
        }
        return out
    }

    /* ---------- Which way it's going ---------- */
    /// How far it moves between pictures, in dots east and south, and how well they line up: 1 is perfectly.
    typealias Drift = (x: Double, y: Double, sure: Double)
    private struct Blocks { let w: Int, h: Int, d: [Int32] }
    private static func shrink(_ d: [UInt8], _ k: Int) -> Blocks { // the strength over each k by k block
        let w = wide / k, h = d.count / wide / k; var out = [Int32](repeating: 0, count: w * h)
        for y in 0..<h * k { for x in 0..<wide { out[y / k * w + x / k] += max(Int32(min(d[y * wide + x], 45)) - 12, 0) } }
        return Blocks(w: w, h: h, d: out)
    }
    private static func match(_ a: Blocks, _ b: Blocks, _ dx: Int, _ dy: Int) -> Double { // how alike they are with `a` slid this far
        var ab = 0, aa = 0, bb = 0; let (w, h) = (a.w, a.h), left = max(0, -dx), wide = min(w, w - dx) - left
        guard wide > 0 else { return 0 }
        a.d.withUnsafeBufferPointer { a in b.d.withUnsafeBufferPointer { b in
            for y in stride(from: max(0, -dy), to: min(h, h - dy), by: 1) {
                let i = y * w + left, j = (y + dy) * w + left + dx
                for x in 0..<wide { let p = Int(a[i + x]), q = Int(b[j + x]); ab &+= p &* q; aa &+= p &* p; bb &+= q &* q }
            }
        } }
        return aa != 0 && bb != 0 ? Double(ab) / (Double(aa) * Double(bb)).squareRoot() : 0
    }
    static func drift(_ list: [[UInt8]]) -> Drift? {
        guard list.count > 1 else { return nil }
        func best(_ k: Int, _ x0: Int, _ y0: Int, _ reach: Int) -> Drift { // the shift that suits every pair
            let small = list.map { shrink($0, k) }; var known: [Int: Double] = [:]
            func score(_ x: Int, _ y: Int) -> Double {
                let key = x * 1000 + y; if let s = known[key] { return s }
                let s = (1..<small.count).reduce(0) { $0 + match(small[$1 - 1], small[$1], x, y) } / Double(small.count - 1)
                known[key] = s; return s
            }
            var top = (s: -1.0, x: x0, y: y0)
            for y in y0 - reach...y0 + reach { for x in x0 - reach...x0 + reach { let s = score(x, y); if s > top.s { top = (s, x, y) } } }
            func peak(_ a: Double, _ c: Double) -> Double { let bend = a - 2 * top.s + c; return bend < -1e-6 ? min(max((a - c) / (2 * bend), -0.5), 0.5) : 0 }
            return (Double(top.x) + peak(score(top.x - 1, top.y), score(top.x + 1, top.y)), Double(top.y) + peak(score(top.x, top.y - 1), score(top.x, top.y + 1)), top.s)
        }
        func twice(_ v: Double) -> Int { Int((v * 2 + 0.5).rounded(.down)) }
        let far = best(8, 0, 0, 4), near = best(4, twice(far.x), twice(far.y), 2), fine = best(2, twice(near.x), twice(near.y), 2)
        return (fine.x * 2, fine.y * 2, fine.sure)
    }
    /// The last few pictures, oldest first, give the newest one tidied, and which way it's going if that's clear.
    static func track(_ list: [[UInt8]]) -> (dots: [UInt8], go: Drift?) {
        let clean = list.enumerated().map { i, d in tidy(d, i > 0 ? list[i - 1] : nil, least: shower) }, go = drift(clean)
        return (clean.last ?? [], go.flatMap { $0.sure >= 0.5 ? $0 : nil })
    }

    /* ---------- Painting ---------- */
    static let fine = 2 // how many times finer than the pictures to paint
    private static let dry: Float = 9
    /// Four shades to each dBZ, as Core Animation likes them: how solid, then red, green and blue multiplied by that.
    private static let inks: [UInt32] = {
        let ways: [[Double]] = [[15, 160, 220, 255, 0], [19, 150, 214, 255, 0.5], [26, 92, 178, 255, 0.82], [34, 40, 122, 240, 0.92], [37, 255, 220, 84, 0.95], [44, 255, 150, 46, 0.96], [50, 240, 62, 88, 0.97], [58, 206, 40, 170, 1], [71, 255, 220, 255, 1]]
        return (0..<72 * 4).map { i in
            let v = Double(i) / 4; guard let n = ways.lastIndex(where: { $0[0] <= v }), n < ways.count - 1 else { return 0 }
            let (a, b) = (ways[n], ways[n + 1]), f = (v - a[0]) / (b[0] - a[0]), solid = ((a[4] + (b[4] - a[4]) * f) * 255).rounded(.toNearestOrEven)
            func part(_ c: Int) -> UInt32 { UInt32(((a[c] + (b[c] - a[c]) * f).rounded(.toNearestOrEven) * solid / 255).rounded()) }
            return UInt32(solid) << 24 | part(1) << 16 | part(2) << 8 | part(3)
        }
    }()
    /// Paints `w` by `h` dots of a picture, from `west` and `north`. `before` is the one from ten minutes earlier. There's nothing to give if it's dry.
    static func paint(_ shot: [UInt8], _ before: [UInt8]?, west: Int, north: Int, w: Int, h: Int) -> [UInt32]? {
        guard west >= 0, north >= 0, w > 0, h > 0, west + w <= wide, (north + h) * wide <= shot.count else { return nil }
        let d = tidy(shot, before); var f = [Float](repeating: dry, count: w * h), g = f, wet = false
        for y in 0..<h { for x in 0..<w { let v = d[(y + north) * wide + x + west]; if v != 0 { wet = true; f[y * w + x] = Float(v) } } }
        guard wet else { return nil }
        for y in 0..<h { for x in 0..<w { let i = y * w + x; g[i] = (f[i - (x > 0 ? 1 : 0)] + 2 * f[i] + f[i + (x < w - 1 ? 1 : 0)]) / 4 } } // softens it, so the edges don't look like steps
        for y in 0..<h { for x in 0..<w { let i = y * w + x; f[i] = (g[y > 0 ? i - w : i] + 2 * g[i] + g[y < h - 1 ? i + w : i]) / 4 } }
        func along(_ i: Int, _ end: Int) -> (Int, Int, Float) { let v = min(max((Float(i) + 0.5) / Float(fine) - 0.5, 0), Float(end - 1)), n = Int(v); return (n, min(n + 1, end - 1), v - Float(n)) } // the dots either side, and how far it is between them
        let across = (0..<w * fine).map { along($0, w) }
        var out = [UInt32](repeating: 0, count: w * h * fine * fine)
        out.withUnsafeMutableBufferPointer { out in f.withUnsafeBufferPointer { f in inks.withUnsafeBufferPointer { ink in
            for y in 0..<h * fine {
                let (a, b, v) = along(y, h), top = a * w, foot = b * w, row = y * w * fine
                for x in 0..<w * fine {
                    let (l, r, u) = across[x], up: Float = f[top + l] * (1 - u) + f[top + r] * u, down: Float = f[foot + l] * (1 - u) + f[foot + r] * u
                    out[row + x] = ink[Int((up * (1 - v) + down * v) * 4)]
                }
            }
        } } }
        return out
    }
}

#if canImport(ImageIO)
extension Rain {
    /// Reads one of the radar's map squares, just as it came.
    static func read(square: Data) -> [UInt8]? {
        guard let source = CGImageSourceCreateWithData(square as CFData, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { return nil }
        let space = image.colorSpace.flatMap { $0.model == .rgb ? $0 : $0.baseColorSpace } ?? CGColorSpaceCreateDeviceRGB() // its own, so the colours don't change
        var rgba = [UInt8](repeating: 0, count: wide * wide * 4)
        let done = rgba.withUnsafeMutableBytes { room -> Bool in
            guard let c = CGContext(data: room.baseAddress, width: wide, height: wide, bitsPerComponent: 8, bytesPerRow: wide * 4, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            c.interpolationQuality = .none; c.setBlendMode(.copy); c.draw(image, in: CGRect(x: 0, y: 0, width: wide, height: wide))
            return true
        }
        return done ? read(rgba) : nil
    }
    /// What `paint` painted, `w` dots across, as a picture.
    static func picture(_ paint: [UInt32], _ w: Int) -> CGImage? {
        let across = w * fine, how = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue
        guard let from = CGDataProvider(data: paint.withUnsafeBytes { Data($0) } as CFData) else { return nil }
        return CGImage(width: across, height: paint.count / across, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: across * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGBitmapInfo(rawValue: how), provider: from, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
    }
}
#endif
