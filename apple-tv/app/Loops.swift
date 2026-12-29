import UIKit

/// The activities' moving pictures. Each is a film strip folded into rows, and a layer shows one frame of it after another.
final class Loops {
    private struct Sheet: Decodable { struct Loop: Decodable { let frames: Int, across: Int, still: Int }; let fps: Double, gap: Int, loops: [String: Loop] }
    private struct Strip { let picture: CGImage, frames: [CGRect], still: CGRect, seconds: Double }
    private var strips: [String: Strip] = [:], waiting: [(layer: CALayer, name: String, begun: CFTimeInterval, still: Bool)] = []

    init(scale: CGFloat) {
        DispatchQueue.global(qos: .userInitiated).async {
            guard let data = try? Data(contentsOf: Bundle.carried("Activities/activities.json")), let sheet = try? JSONDecoder().decode(Sheet.self, from: data) else { return }
            let size = scale > 1 ? 144 : 72
            for (name, loop) in sheet.loops {
                guard let grey = Paper.grey("Activities/\(name)-\(size)"), let picture = Paper.white(grey) else { continue }
                let step = size + sheet.gap, wide = Double(grey.width), high = Double(grey.height)
                let frames = (0..<loop.frames).map { i in CGRect(x: Double(i % loop.across * step + sheet.gap / 2) / wide, y: Double(i / loop.across * step + sheet.gap / 2) / high, width: Double(size) / wide, height: Double(size) / high) }
                let strip = Strip(picture: picture, frames: frames, still: frames[loop.still], seconds: Double(loop.frames) / sheet.fps)
                DispatchQueue.main.async { [weak self] in self?.arrived(name, strip) }
            }
        }
    }

    private func arrived(_ name: String, _ strip: Strip) {
        strips[name] = strip
        let ready = waiting.filter { $0.name == name }
        waiting.removeAll { $0.name == name }
        for w in ready { play(name, on: w.layer, begun: w.begun, still: w.still); w.layer.appear() }
    }

    /// Keeps every layer showing the same activity in step, by counting from `begun`.
    func play(_ name: String, on layer: CALayer, begun: CFTimeInterval, still: Bool) {
        guard let strip = strips[name] else { return waiting.append((layer, name, begun, still)) }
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
