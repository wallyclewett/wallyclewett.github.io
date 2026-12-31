import SwiftUI
import UIKit
import WidgetKit

/// Shows a drawing, as large as there's room for, in the colours that suit: all of them, only yours, or dimmed while your wrist is down. An `old` one gives its time where it said "Now".
struct Picture: View {
    let nodes: [Node], size: CGSize
    var old = false
    @Environment(\.widgetRenderingMode) private var mode
    @Environment(\.isLuminanceReduced) private var down

    var body: some View {
        if mode == .accented { // a face of one colour. What takes yours has to be a view of its own, so this is a pile of them, in the order they're drawn
            ZStack { ForEach(0..<Painter.layers(nodes), id: \.self) { layer in canvas("tint", layer).widgetAccentable(layer % 2 == 1) } }
        } else { canvas(down ? "dim" : old ? "old" : "colour", nil) }
    }
    private func canvas(_ look: String, _ layer: Int?) -> some View {
        Canvas { context, room in
            let scale = min(room.width / size.width, room.height / size.height)
            context.translateBy(x: (room.width - size.width * scale) / 2, y: (room.height - size.height * scale) / 2); context.scaleBy(x: scale, y: scale)
            var painter = Painter(look: look, only: layer); painter.draw(nodes, in: context)
        }
    }
}

/// Draws what the brain describes, all of it or one layer at a time. The odd layers take your colour, and the even ones don't.
struct Painter {
    let look: String, only: Int?
    private var layer = 0
    init(look: String, only: Int?) { self.look = look; self.only = only }

    static func layers(_ nodes: [Node]) -> Int {
        var layer = 0
        func count(_ nodes: [Node], _ tint: Bool) { for n in nodes { let tint = tint || n.tint == 1; if n.t == .group { count(n.k ?? [], tint) } else if (layer % 2 == 1) != tint { layer += 1 } } }
        count(nodes, false); return layer + 1
    }

    mutating func draw(_ nodes: [Node], in context: GraphicsContext, tint: Bool = false) {
        for n in nodes {
            let tint = tint || n.tint == 1, x = n.x ?? 0, y = n.y ?? 0
            var here = context; here.opacity *= n.o ?? 1
            if n.t == .group {
                here.translateBy(x: x, y: y); here.rotate(by: .degrees(n.r ?? 0)); if case .size(let s) = n.s { here.scaleBy(x: s, y: s) }
                if let c = n.clip { here.clip(to: box(CGRect(x: c[0], y: c[1], width: c[2], height: c[3]), c[4])) }
                draw(n.k ?? [], in: here, tint: tint); continue
            }
            if (layer % 2 == 1) != tint { layer += 1 }
            guard only == nil || only == layer else { continue }
            switch n.t {
            case .group: break
            case .box:
                let shape = box(CGRect(x: x, y: y, width: n.w ?? 0, height: n.h ?? 0), n.r ?? 0)
                here.fill(shape, with: ink(n.f))
                if let edge = n.edge { here.stroke(shape, with: ink(edge.colour), style: pen(edge.width)) }
            case .path:
                let shape = Path(reading: n.d ?? ""), ramp = n.ramp.map(fade)
                if n.w == nil, let ramp { here.fill(shape, with: ramp) } else if n.f != nil { here.fill(shape, with: ink(n.f)) }
                if let w = n.w { here.stroke(shape, with: ramp ?? ink(n.c), style: pen(w, n.dash ?? [])) }
            case .words: // `y` is the foot of the letters
                guard case .words(let text) = n.s, !text.isEmpty else { break }
                var words = here.resolve(Text(verbatim: text).font(Lettering.font(n.z ?? 12, weight: Int(n.w ?? 500)))); words.shading = ink(n.f)
                let room = words.measure(in: CGSize(width: 1000, height: 1000))
                here.draw(words, at: CGPoint(x: x, y: y), anchor: UnitPoint(x: n.a ?? 0, y: words.firstBaseline(in: room) / max(room.height, 1)))
            case .activity:
                var picture = here.resolve(Image(n.n ?? "").renderingMode(.template)); picture.shading = ink(n.f)
                here.draw(picture, in: CGRect(x: x, y: y, width: n.w ?? 0, height: n.w ?? 0))
            }
        }
    }
    private func ink(_ name: String?) -> GraphicsContext.Shading { .color(Inks.colour(name ?? "ink", look)) }
    private func pen(_ width: CGFloat, _ dash: [CGFloat] = []) -> StrokeStyle { StrokeStyle(lineWidth: width, lineCap: .round, lineJoin: .round, dash: dash) }
    private func box(_ r: CGRect, _ corner: CGFloat) -> Path { Path(roundedRect: r, cornerRadius: min(corner, r.width / 2, r.height / 2), style: .circular) }
    private func fade(_ ramp: Node.Ramp) -> GraphicsContext.Shading { .linearGradient(Gradient(stops: ramp.stops.map { Gradient.Stop(color: Inks.colour($0.colour, look), location: $0.at) }), startPoint: CGPoint(x: 0, y: ramp.from), endPoint: CGPoint(x: 0, y: ramp.to)) }
}

/// Every colour the brain can name, in each of the four looks, and the size each complication is drawn at: see brain/inks.js.
struct Inks: Decodable {
    let inks: [String: [String: String]], sizes: [String: [CGFloat]]
    private static let all = (try? Data(contentsOf: Shelf.carried("inks.json"))).flatMap { try? JSONDecoder().decode(Inks.self, from: $0) }
    static func colour(_ name: String, _ look: String) -> Color {
        let digits = (all?.inks[look]?[name] ?? name).dropFirst(), value = UInt32(digits, radix: 16) ?? 0xffffff, whole = digits.count == 8 ? value : value << 8 | 255
        func part(_ shift: UInt32) -> Double { Double(whole >> shift & 255) / 255 }
        return Color(.sRGB, red: part(24), green: part(16), blue: part(8), opacity: part(0))
    }
    static func size(_ shape: String) -> CGSize { let s = all?.sizes[shape] ?? [50, 50]; return CGSize(width: s[0], height: s[1]) }
}

/// The watch's own rounded letters.
enum Lettering {
    private static func bold(_ weight: Int) -> (Font.Weight, UIFont.Weight) { weight >= 700 ? (.bold, .bold) : weight >= 600 ? (.semibold, .semibold) : weight >= 500 ? (.medium, .medium) : (.regular, .regular) }
    static func font(_ size: CGFloat, weight: Int) -> Font { .system(size: size, weight: bold(weight).0, design: .rounded) }
    /// How wide words are, for each point of their size. Small letters are set a little wider, so this measures them small: it's better to leave too much room than too little.
    static func width(_ words: String, weight: Int) -> CGFloat {
        let plain = UIFont.systemFont(ofSize: 14, weight: bold(weight).1), font = plain.fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: 14) } ?? plain
        return NSAttributedString(string: words, attributes: [.font: font]).size().width / 14
    }
}
