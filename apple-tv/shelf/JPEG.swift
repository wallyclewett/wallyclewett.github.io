import Foundation

/// Writes a JPEG a strip at a time, from the top, so a big picture never sits in memory whole.
/// Apple's own writer wants all of it at once, and a real Apple TV closes anything on its home screen that takes more than about 25 MB.
struct JPEG {
    private let width: Int, shrink: [[Float]], codes: [[UInt32]]
    private var bytes: [UInt8], hold: UInt64 = 0, held = 0, last: [Int32] = [0, 0, 0]

    /// `quality` runs from 50 to 100.
    init(width: Int, height: Int, quality: Int) {
        self.width = width
        let steps = [Self.bright, Self.tint].map { $0.map { UInt8(clamping: max(1, ($0 * (200 - 2 * quality) + 50) / 100)) } } // how finely each frequency is kept
        shrink = steps.map { s in (0..<64).map { i in 1 / (Float(s[i]) * Self.lean[i / 8] * Self.lean[i % 8] * 8) } }
        codes = Self.tables.map { table in
            var next: UInt32 = 0, at = 0, all = [UInt32](repeating: 0, count: 256) // each one's bits, then how many
            for (n, count) in table.counts.enumerated() { for _ in 0..<count { all[Int(table.values[at])] = next << 8 | UInt32(n + 1); next += 1; at += 1 }; next <<= 1 }
            return all
        }
        func two(_ n: Int) -> [UInt8] { [UInt8(n >> 8), UInt8(n & 255)] }
        bytes = [0xff, 0xd8, 0xff, 0xe0, 0, 16] + Array("JFIF".utf8) + [0, 1, 1, 0, 0, 1, 0, 1, 0, 0]
        for (i, s) in steps.enumerated() { bytes += [0xff, 0xdb, 0, 67, UInt8(i)] + Self.zigzag.map { s[$0] } }
        bytes += [0xff, 0xc0, 0, 17, 8] + two(height) + two(width) + [3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1] // colour at half the detail of brightness
        for (i, t) in Self.tables.enumerated() { bytes += [0xff, 0xc4] + two(19 + t.values.count) + [[0, 1, 0x10, 0x11][i]] + t.counts + t.values }
        bytes += [0xff, 0xda, 0, 12, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0]
        bytes.reserveCapacity(1 << 20)
    }

    /// Adds rows of dots, each blue, green, red and a spare. Every strip but the last has a multiple of 16 rows.
    mutating func add(_ dots: UnsafePointer<UInt8>, rowBytes: Int, rows: Int) {
        var light = [Float](repeating: 0, count: 256), blue = light, red = light
        for top in stride(from: 0, to: rows, by: 16) {
            for left in stride(from: 0, to: width, by: 16) {
                for y in 0..<16 { // past the edges, the last dot goes on
                    let row = dots + min(top + y, rows - 1) * rowBytes
                    for x in 0..<16 {
                        let p = row + min(left + x, width - 1) * 4, b = Float(p[0]), g = Float(p[1]), r = Float(p[2]), i = y * 16 + x
                        light[i] = 0.299 * r + 0.587 * g + 0.114 * b - 128
                        blue[i] = -0.168736 * r - 0.331264 * g + 0.5 * b; red[i] = 0.5 * r - 0.418688 * g - 0.081312 * b
                    }
                }
                for (y, x) in [(0, 0), (0, 8), (8, 0), (8, 8)] { write(Block { j, i in light[(y + j) * 16 + x + i] }, 0) }
                for (k, part) in [(1, blue), (2, red)] { write(Block { j, i in let n = j * 32 + i * 2; return (part[n] + part[n + 1] + part[n + 16] + part[n + 17]) / 4 }, k) }
            }
        }
    }

    /// The finished file.
    mutating func end() -> Data {
        put(0x7f, 7) // fills up the last byte
        bytes += [0xff, 0xd9]
        return Data(bytes)
    }

    /// Eight rows of eight.
    private struct Block {
        var rows: (SIMD8<Float>, SIMD8<Float>, SIMD8<Float>, SIMD8<Float>, SIMD8<Float>, SIMD8<Float>, SIMD8<Float>, SIMD8<Float>)
        @inline(__always) init(_ at: (Int, Int) -> Float) {
            @inline(__always) func row(_ j: Int) -> SIMD8<Float> { SIMD8(at(j, 0), at(j, 1), at(j, 2), at(j, 3), at(j, 4), at(j, 5), at(j, 6), at(j, 7)) }
            rows = (row(0), row(1), row(2), row(3), row(4), row(5), row(6), row(7))
        }
        /// Turns heights into frequencies, down every column at once (Arai, Agui and Nakajima's way, which leaves each one scaled by `lean`).
        @inline(__always) mutating func turn() {
            let a = rows, s0 = a.0 + a.7, s1 = a.1 + a.6, s2 = a.2 + a.5, s3 = a.3 + a.4, d0 = a.0 - a.7, d1 = a.1 - a.6, d2 = a.2 - a.5, d3 = a.3 - a.4
            let e0 = s0 + s3, e1 = s1 + s2, e2 = s1 - s2, e3 = s0 - s3, z = (e2 + e3) * 0.707106781
            let o0 = d3 + d2, o1 = (d2 + d1) * 0.707106781, o2 = d1 + d0, t = (o0 - o2) * 0.382683433, u = o0 * 0.5411961 + t, v = o2 * 1.306562965 + t, p = d0 + o1, q = d0 - o1
            rows = (e0 + e1, p + v, e3 + z, q - u, e0 - e1, q + u, e3 - z, p - v)
        }
        @inline(__always) var flipped: Block { withUnsafeBytes(of: rows) { let f = $0.bindMemory(to: Float.self); return Block { j, i in f[i * 8 + j] } } }
    }

    /// Writes one block of brightness (0), blue (1) or red (2).
    private mutating func write(_ block: Block, _ part: Int) {
        var b = block; b.turn(); b = b.flipped; b.turn(); b = b.flipped
        let kind = min(part, 1), steady = codes[kind], busy = codes[kind + 2]
        var n = [Int32](repeating: 0, count: 64)
        withUnsafeBytes(of: b.rows) { let f = $0.bindMemory(to: Float.self); for i in 0..<64 { n[i] = Int32((f[Self.zigzag[i]] * shrink[kind][Self.zigzag[i]]).rounded()) } }
        func size(_ v: Int32) -> Int { 32 - v.magnitude.leadingZeroBitCount }
        func bits(_ v: Int32, _ size: Int) -> UInt32 { UInt32(bitPattern: v < 0 ? v - 1 : v) & (1 << UInt32(size) - 1) }
        let step = n[0] - last[part], big = size(step); last[part] = n[0]
        put(steady[big] >> 8, Int(steady[big] & 255)); put(bits(step, big), big)
        var none = 0
        for v in n.dropFirst() {
            if v == 0 { none += 1; continue }
            while none > 15 { put(busy[0xf0] >> 8, Int(busy[0xf0] & 255)); none -= 16 }
            let s = size(v), code = busy[none << 4 | s]
            put(code >> 8, Int(code & 255)); put(bits(v, s), s); none = 0
        }
        if none > 0 { put(busy[0] >> 8, Int(busy[0] & 255)) }
    }
    private mutating func put(_ bits: UInt32, _ count: Int) {
        hold = hold << UInt64(count) | UInt64(bits); held += count
        while held >= 8 { held -= 8; let byte = UInt8(truncatingIfNeeded: hold >> UInt64(held)); bytes.append(byte); if byte == 0xff { bytes.append(0) } }
    }

    /* ---------- What the standard suggests ---------- */
    private static let zigzag = (0..<64).sorted { let a = $0 / 8 + $0 % 8, b = $1 / 8 + $1 % 8; return a == b ? (a % 2 == 1 ? $0 < $1 : $0 > $1) : a < b }
    private static let lean: [Float] = [1, 1.387039845, 1.306562965, 1.175875602, 1, 0.785694958, 0.5411961, 0.275899379]
    private static let bright = [
        16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
        18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99,
    ]
    private static let tint = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66] + [Int](repeating: 99, count: 38)
    /// How many codes have each length from 1 to 16, and what they stand for: brightness then colour, first for each block's level, then for the rest.
    private static let tables: [(counts: [UInt8], values: [UInt8])] = {
        func rest(_ first: [UInt8]) -> [UInt8] { first + (0...255).filter { ((1...10).contains($0 & 15) || $0 == 0 || $0 == 0xf0) && !first.contains($0) } } // the common ones first, then the others in order
        return [
            ([0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], Array(0...11)),
            ([0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], Array(0...11)),
            ([0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125], rest([
                0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14,
                0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72, 0x82])),
            ([0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 119], rest([
                0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21, 0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71, 0x13, 0x22, 0x32, 0x81, 0x08, 0x14,
                0x42, 0x91, 0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0, 0x15, 0x62, 0x72, 0xd1, 0x0a, 0x16, 0x24, 0x34, 0xe1, 0x25, 0xf1])),
        ]
    }()
}
