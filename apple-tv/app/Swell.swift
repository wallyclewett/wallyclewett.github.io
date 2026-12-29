import Foundation

/// Works out when each wave reaches each patch of water, slowing in the shallows and bending round the headlands.
/// It follows the page's swell.js step for step. The seabed is a guess: a metre deeper for every 90 m from shore.
struct Swell {
    static let wide = 7200.0, tall = 16400.0, cell = 40.0, nx = 180, ny = 410, n = 180 * 410 // the map's water, in metres

    /// Which patches are water, and how far each is from land.
    let wet: [Bool]
    private(set) var far: [Float]

    init(wet: [Bool]) {
        let (nx, ny, cell) = (Self.nx, Self.ny, Float(Self.cell))
        var far = wet.map { $0 ? Float(1e6) : 0 }
        func near(_ i: Int, _ x: Int, _ y: Int, _ dx: Int, _ dy: Int) {
            if x + dx >= 0 && x + dx < nx && y + dy >= 0 && y + dy < ny { far[i] = min(far[i], far[i + dx + dy * nx] + cell * (dx != 0 && dy != 0 ? Float(2).squareRoot() : 1)) }
        }
        for y in 0..<ny { for x in 0..<nx { for (dx, dy) in [(-1, 0), (0, -1), (-1, -1), (1, -1)] { near(x + y * nx, x, y, dx, dy) } } }
        for y in (0..<ny).reversed() { for x in (0..<nx).reversed() { for (dx, dy) in [(1, 0), (0, 1), (1, 1), (-1, 1)] { near(x + y * nx, x, y, dx, dy) } } }
        self.wet = wet; self.far = far
    }

    /// From a picture of the water, one byte a dot: a patch is water when more than half of it is.
    init(water: UnsafeBufferPointer<UInt8>, width: Int, height: Int, row: Int) {
        var wet = [Bool](repeating: false, count: Self.n)
        for y in 0..<Self.ny {
            for x in 0..<Self.nx {
                let left = x * width / Self.nx, right = max((x + 1) * width / Self.nx, left + 1), top = y * height / Self.ny, bottom = max((y + 1) * height / Self.ny, top + 1)
                var sum = 0; for b in top..<bottom { for a in left..<right { sum += Int(water[b * row + a]) } }
                wet[x + y * Self.nx] = sum > 127 * (right - left) * (bottom - top)
            }
        }
        self.init(wet: wet)
    }

    /// How far a flat front from the open sea travels to reach each patch, where `slow` stretches the distance.
    private func travel(_ way: (Double, Double), _ slow: [Float]) -> [Float] {
        let (nx, ny, n, cell) = (Self.nx, Self.ny, Self.n, Self.cell)
        var T = [Float](repeating: .infinity, count: n)
        for i in 0..<n where wet[i] {
            let x = i % nx, y = i / nx
            if x == 0 && way.0 > 0 || x == nx - 1 && way.0 < 0 || y == 0 && way.1 > 0 || y == ny - 1 && way.1 < 0 { T[i] = Float(Double(x) * cell * way.0 + Double(y) * cell * way.1) }
        }
        T.withUnsafeMutableBufferPointer { T in
            for pass in 0..<8 { // each pass sweeps from a different corner
                let right = pass & 1 != 0, up = pass & 2 != 0
                for b in 0..<ny {
                    for a in 0..<nx {
                        let x = right ? nx - 1 - a : a, y = up ? ny - 1 - b : b, i = x + y * nx
                        if !wet[i] { continue }
                        let h = min(x > 0 ? T[i - 1] : .infinity, x < nx - 1 ? T[i + 1] : .infinity), v = min(y > 0 ? T[i - nx] : .infinity, y < ny - 1 ? T[i + nx] : .infinity)
                        let s = Double(slow[i]), gap = abs(Double(h) - Double(v)), low = Double(min(h, v))
                        let t = gap < s ? (Double(h) + Double(v) + (2 * s * s - gap * gap).squareRoot()) / 2 : low + s // when both are infinite the gap isn't a number, and this stays infinite
                        if Float(t) < T[i] { T[i] = Float(t) }
                    }
                }
            }
        }
        return T
    }

    /// Four numbers for each patch: how far the front has come, how strong it still is, how far off the land it is, and whether it got there at all.
    func field(from dir: Double, period: Double) -> [Float] {
        let (nx, ny, n, cell) = (Self.nx, Self.ny, Self.n, Self.cell)
        let way = (-sin(dir * .pi / 180), cos(dir * .pi / 180)), long = 1.56 * period * period // east and south, and the wavelength in deep water
        let drag = far.map { d -> Float in let a = 2 * .pi * (1 + min(Double(d), 9000) / 90) / long; return Float(cell / tanh(a / tanh(a).squareRoot())) }
        let T = travel(way, drag), open = travel(way, [Float](repeating: Float(cell), count: n))
        var out = [Float](repeating: 0, count: n * 4)
        for i in 0..<n {
            let flat = Double(i % nx) * cell * way.0 + Double(i / nx) * cell * way.1, round = 2 * (max(0, Double(open[i]) - flat - cell) / long).squareRoot() // the longer way round the land, the weaker
            if T[i].isFinite { out[i * 4] = T[i]; out[i * 4 + 1] = Float(pow(1 + round, -1.6)); out[i * 4 + 3] = 1 }
            out[i * 4 + 2] = far[i]
        }
        for _ in 0..<3 { // carry the edges a little way inland, so crests run right up to the sand
            let was = out
            for y in 1..<ny - 1 {
                for x in 1..<nx - 1 {
                    let i = x + y * nx
                    if was[i * 4 + 3] != 0 { continue }
                    var count = 0.0, t = 0.0, a = 0.0
                    for j in [i - 1, i + 1, i - nx, i + nx] where was[j * 4 + 3] != 0 { count += 1; t += Double(was[j * 4]) + Double(drag[j]); a += Double(was[j * 4 + 1]) }
                    if count > 0 { out[i * 4] = Float(t / count); out[i * 4 + 1] = Float(a / count); out[i * 4 + 2] = 0; out[i * 4 + 3] = 1 }
                }
            }
        }
        return out
    }
}
