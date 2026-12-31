import UIKit

/// The activities' moving pictures. Each is a film strip folded into rows, and a layer shows one frame of it after another.
final class Loops {
    private struct Sheet: Decodable {
        struct Loop: Decodable { let frames: Int, across: Int, still: Int }
        let fps: Double, gap: Int, stills: [String], loops: [String: Loop]
        /// Where frame `i` is in a picture with `across` of them to a row, as parts of the whole.
        func frame(_ i: Int, across: Int, size: Int, in grey: Paper.Grey) -> CGRect {
            let wide = Double(grey.width), high = Double(grey.height), step = size + gap
            return CGRect(x: Double(i % across * step + gap / 2) / wide, y: Double(i / across * step + gap / 2) / high, width: Double(size) / wide, height: Double(size) / high)
        }
    }
    private struct Strip { let picture: CGImage, frames: [CGRect], still: CGRect, seconds: Double }
    private let sheet: Sheet?, size: Int, bench = DispatchQueue(label: "strips", qos: .userInitiated)
    private var strips: [String: Strip] = [:], asked = Set<String>()
    private var stills: [String: (picture: CGImage, at: CGRect)] = [:] // one of each, in a small picture that's quick to unpack, to show until its strip is ready
    private var waiting: [(layer: CALayer, name: String, begun: CFTimeInterval, still: Bool)] = []

    init(scale: CGFloat) {
        size = scale > 1 ? 144 : 72
        sheet = (try? Data(contentsOf: Bundle.carried("Activities/activities.json"))).flatMap { try? JSONDecoder().decode(Sheet.self, from: $0) }
        guard let sheet, let grey = Paper.grey("Activities/stills-\(size)"), let picture = Paper.white(grey) else { return }
        for (i, name) in sheet.stills.enumerated() { stills[name] = (picture, sheet.frame(i, across: sheet.stills.count, size: size, in: grey)) }
    }

    /// Unpacks a strip the first time it's wanted. All twelve would take a lot of memory, and only half of them show at once.
    private func unpack(_ name: String) {
        guard let sheet, let loop = sheet.loops[name], asked.insert(name).inserted else { return }
        bench.async { [size, weak self] in
            guard let grey = Paper.grey("Activities/\(name)-\(size)"), let picture = Paper.white(grey) else { return }
            let frames = (0..<loop.frames).map { sheet.frame($0, across: loop.across, size: size, in: grey) }
            let strip = Strip(picture: picture, frames: frames, still: frames[loop.still], seconds: Double(loop.frames) / sheet.fps)
            DispatchQueue.main.async { [weak self] in self?.arrived(name, strip) }
        }
    }

    private func arrived(_ name: String, _ strip: Strip) {
        strips[name] = strip
        let ready = waiting.filter { $0.name == name }
        waiting.removeAll { $0.name == name }
        for w in ready { w.layer.fade(0.25); play(name, on: w.layer, begun: w.begun, still: w.still) }
    }

    /// Keeps every layer showing the same activity in step, by counting from `begun`.
    func play(_ name: String, on layer: CALayer, begun: CFTimeInterval, still: Bool) {
        guard let strip = strips[name] else {
            if let first = stills[name] { atOnce { layer.contents = first.picture; layer.contentsRect = first.at } }
            waiting.append((layer, name, begun, still)); return unpack(name)
        }
        atOnce { layer.contents = strip.picture; layer.contentsRect = strip.still } // or it would zoom in from the whole strip
        guard !still else { return layer.removeAnimation(forKey: "loop") }
        let reel = CAKeyframeAnimation(keyPath: "contentsRect")
        reel.values = strip.frames.map { NSValue(cgRect: $0) }
        reel.keyTimes = (0...strip.frames.count).map { NSNumber(value: Double($0) / Double(strip.frames.count)) } // when each frame starts, and the end of the last
        reel.calculationMode = .discrete
        reel.duration = strip.seconds; reel.repeatCount = .infinity; reel.beginTime = begun; reel.isRemovedOnCompletion = false
        layer.add(reel, forKey: "loop")
    }
}
