import CoreGraphics
import Foundation

/// One thing to draw. The brain describes the whole screen as a tree of these (see brain/scene.js, which makes them),
/// so the app never has to know what any of it means. Positions are in points, from the corner of the group they're in.
struct Node: Decodable, Equatable {
    enum Kind: String, Decodable { case group = "g", box = "b", path = "p", words = "w", activity = "a", picture = "i", sky = "s" }

    let t: Kind
    let id: String
    var x: CGFloat?, y: CGFloat?
    /// How solid it is, from 0 to 1.
    var o: CGFloat?
    /// The part of the screen it belongs to, and how it looks while the remote is there.
    var on: String?, lit: Lit?
    /// A movement that never stops.
    var move: Move?
    /// What VoiceOver says for it, in place of its words.
    var say: String?

    /// A group's contents, and how it cuts them off: left, top, width, height and corner.
    var k: [Node]?, clip: [CGFloat]?
    /// Whether a turn springs, as a compass needle does.
    var spring: Int?

    /// A group's size, or the words themselves.
    var s: Say?
    /// A group's turn in degrees, or a box's corner.
    var r: CGFloat?
    /// The width of a box, a picture or an activity, a line's thickness, or how bold words are.
    var w: CGFloat?
    var h: CGFloat?
    /// The colour inside, and the colour of a line.
    var f: Colour?, c: Colour?

    /// Boxes: a line round the edge, a shadow (words can have one too), or a glow from the middle out.
    var edge: Edge?, shade: Shade?, glow: [Stop]?
    /// Paths: the outline, how it's dashed, and a colour that changes from top to bottom.
    var d: String?, dash: [CGFloat]?, ramp: Ramp?
    /// Words: their size, where `x` falls along them (0, 0.5 or 1), the narrower face, the space between letters, and a line round them to lift them off a picture.
    var z: CGFloat?, a: CGFloat?, face: String?, track: CGFloat?, halo: Edge?
    /// Which activity or picture. One with a slash in it comes with the app, and the rest are the radar's: see `Stage.keep`.
    var n: String?
    /// What to paint the sky from: a day of it, or one evening's. `soon` is what may be wanted next.
    var sky: SkyScene?, view: SkyView?, soon: [SkyView]?

    var at: CGPoint { CGPoint(x: x ?? 0, y: y ?? 0) }
    var scale: CGFloat { if case .size(let v) = s { return v } else { return 1 } }
    var runs: [Run] { if case .words(let v) = s { return v } else { return [] } }
    var weight: Int { Int(w ?? 500) }
    /// A box or a picture, with its corner in points.
    var rect: CGRect { CGRect(x: x ?? 0, y: y ?? 0, width: w ?? 0, height: h ?? 0) }
    var corner: CGFloat { min(r ?? 0, (w ?? 0) / 2, (h ?? 0) / 2) }
    var painting: Painting? { sky.map(Painting.day) ?? view.map(Painting.view) }

    /// Everything it says, for VoiceOver. Words that only show while the remote is there are the same ones in another colour, so they're left out.
    var words: [String] { o == 0 ? [] : say.map { [$0] } ?? (t == .words ? [runs.map(\.text).joined()] : (k ?? []).flatMap(\.words)) }
    /// What it says on one part of the screen.
    func words(on id: String) -> [String] { on == id ? words : (k ?? []).flatMap { $0.words(on: id) } }
}

/// Something the app paints for itself, because the sums are too big for the brain.
enum Painting: Equatable {
    case day(SkyScene), view(SkyView)
    func picture(size: CGSize, scale: CGFloat) -> CGImage? {
        switch self {
        case .day(let sky): return Sky.picture(sky, size: size, scale: scale)
        case .view(let view): return Skyline.picture(view, size: size, scale: scale)
        }
    }
}

struct Lit: Decodable, Equatable { var s: CGFloat?, o: CGFloat? }

/// `d` is seconds for one round and `late` is when it starts. Each list is [how far through the round, value], and the turn and the size are about `at`.
/// With `play` it's something you've asked to see, such as the radar, so it moves even for people who prefer no movement, and `late` is a time on the app's own clock (see `beat` in Brain.swift).
struct Move: Decodable, Equatable {
    var d: Double, late: Double?, ease: Int?, play: Int?, at: [CGFloat]?
    var x: [[CGFloat]]?, y: [[CGFloat]]?, r: [[CGFloat]]?, s: [[CGFloat]]?, o: [[CGFloat]]?
}

struct Run: Equatable { let text: String, weight: Int? }

enum Say: Decodable, Equatable {
    case size(CGFloat), words([Run])
    init(from decoder: Decoder) throws { // 1.5, "words", or [["some", 600], [" words", 500]]
        let one = try decoder.singleValueContainer()
        if let size = try? one.decode(CGFloat.self) { self = .size(size); return }
        if let text = try? one.decode(String.self) { self = .words([Run(text: text, weight: nil)]); return }
        var list = try decoder.unkeyedContainer(), runs: [Run] = []
        while !list.isAtEnd {
            var pair = try list.nestedUnkeyedContainer()
            runs.append(Run(text: try pair.decode(String.self), weight: pair.isAtEnd ? nil : try pair.decode(Int.self)))
        }
        self = .words(runs)
    }
}

struct Edge: Decodable, Equatable { // [colour, width]
    let colour: Colour, width: CGFloat
    init(from decoder: Decoder) throws {
        var list = try decoder.unkeyedContainer()
        colour = try list.decode(Colour.self); width = try list.decode(CGFloat.self)
    }
}

struct Shade: Decodable, Equatable { // [colour, how far down, how soft]
    let colour: Colour, down: CGFloat, blur: CGFloat
    init(from decoder: Decoder) throws {
        var list = try decoder.unkeyedContainer()
        colour = try list.decode(Colour.self); down = try list.decode(CGFloat.self); blur = try list.decode(CGFloat.self)
    }
}

struct Stop: Decodable, Equatable { // [how far along, colour]
    let at: CGFloat, colour: Colour
    init(from decoder: Decoder) throws {
        var list = try decoder.unkeyedContainer()
        at = try list.decode(CGFloat.self); colour = try list.decode(Colour.self)
    }
}

struct Ramp: Decodable, Equatable { // [from y, to y, stops]
    let from: CGFloat, to: CGFloat, stops: [Stop]
    init(from decoder: Decoder) throws {
        var list = try decoder.unkeyedContainer()
        from = try list.decode(CGFloat.self); to = try list.decode(CGFloat.self); stops = try list.decode([Stop].self)
    }
}

/// "#rrggbb", or "#rrggbbaa" when it's see-through.
struct Colour: Decodable, Equatable {
    let red, green, blue, alpha: CGFloat
    static let white = Colour("#ffffff")
    init(_ text: String) {
        let digits = text.dropFirst(), value = UInt32(digits, radix: 16) ?? 0, all = digits.count == 8 ? value : value << 8 | 255
        func part(_ shift: UInt32) -> CGFloat { CGFloat(all >> shift & 255) / 255 }
        (red, green, blue, alpha) = (part(24), part(16), part(8), part(0))
    }
    init(from decoder: Decoder) throws { self.init(try decoder.singleValueContainer().decode(String.self)) }
    var cg: CGColor { CGColor(srgbRed: red, green: green, blue: blue, alpha: alpha) }
    /// The same colour, as solid as you like. Shadows take that separately.
    func at(_ alpha: CGFloat) -> CGColor { CGColor(srgbRed: red, green: green, blue: blue, alpha: alpha) }
}

/// What the brain says each time something changes. Anything missing is as it was.
struct News: Decodable {
    var parts: [Node]?
    var sea: Sea?
    /// Where the remote can go: left, top, width and height.
    var spots: [String: [CGFloat]]?
    /// The day that's showing: "today" or "tomorrow".
    var day: String?
    /// The set of activities that's showing, "water" or "shore", or nothing when there's no switch between them.
    var set: String?
    /// Whether the screen shows right now, where the Back button leaves the app.
    var home: Bool?
    /// Where the remote should be, when it's up to the brain.
    var go: String?
    /// Whether it's another day from the one that was showing.
    var turn: Bool?
}

/// The map, the swell and the wind.
struct Sea: Decodable, Equatable {
    var photo: [CGFloat], water: [CGFloat], rem: CGFloat
    var dir: Double?, period: Double?, high: Double?
    var wind: Double, from: Double, night: Double
}

/// A picture for the home screen.
struct Banner: Decodable { let id: String, w: CGFloat, h: CGFloat, k: [Node] }
