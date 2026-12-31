import SwiftUI

/// Something to draw, as the brain describes it. Positions are from the corner of the group it's in, and colours go by name (see brain/inks.js). ../apple-tv/brain/scene.js makes these.
struct Node: Decodable {
    enum Kind: String, Decodable { case group = "g", box = "b", path = "p", words = "w", activity = "a" }
    let t: Kind
    var x: CGFloat?, y: CGFloat?, w: CGFloat?, h: CGFloat?
    /// How solid it is, and whether it takes your colour on a face of one colour. Both go for everything in a group.
    var o: Double?, tint: Int?
    /// A group's contents, how it cuts them off (left, top, width, height and corner), and its size. `r` is its turn in degrees, or a box's corner.
    var k: [Node]?, clip: [CGFloat]?, s: Say?, r: CGFloat?
    /// The colour inside, and of a line. `w` is the line's thickness, or how bold words are.
    var f: String?, c: String?, edge: Edge?
    /// A path's outline, how it's dashed, and a colour that changes from top to bottom.
    var d: String?, dash: [CGFloat]?, ramp: Ramp?
    /// Words: their size, and where `x` falls along them (0, 0.5 or 1). Or the name of an activity.
    var z: CGFloat?, a: CGFloat?, n: String?

    enum Say: Decodable { // 1.5 or "words"
        case size(CGFloat), words(String)
        init(from decoder: Decoder) throws { let one = try decoder.singleValueContainer(); if let size = try? one.decode(CGFloat.self) { self = .size(size) } else { self = .words(try one.decode(String.self)) } }
    }
    struct Edge: Decodable { // [colour, width]
        let colour: String, width: CGFloat
        init(from decoder: Decoder) throws { var list = try decoder.unkeyedContainer(); colour = try list.decode(String.self); width = try list.decode(CGFloat.self) }
    }
    struct Ramp: Decodable { // [from y, to y, [[how far along, colour], …]]
        struct Stop: Decodable {
            let at: CGFloat, colour: String
            init(from decoder: Decoder) throws { var list = try decoder.unkeyedContainer(); at = try list.decode(CGFloat.self); colour = try list.decode(String.self) }
        }
        let from: CGFloat, to: CGFloat, stops: [Stop]
        init(from decoder: Decoder) throws { var list = try decoder.unkeyedContainer(); from = try list.decode(CGFloat.self); to = try list.decode(CGFloat.self); stops = try list.decode([Stop].self) }
    }
}

extension Path {
    /// Reads an outline the brain wrote: M, L, C and Z, always from fixed points.
    init(reading d: String) {
        self.init()
        var n: [CGFloat] = [], code: UInt8 = 0, text = [UInt8]()
        func number() { if !text.isEmpty { n.append(CGFloat(Double(String(decoding: text, as: UTF8.self)) ?? 0)); text.removeAll(keepingCapacity: true) } }
        func finish(_ path: inout Path) {
            number()
            switch code {
            case UInt8(ascii: "M") where n.count == 2: path.move(to: CGPoint(x: n[0], y: n[1]))
            case UInt8(ascii: "L") where n.count == 2: path.addLine(to: CGPoint(x: n[0], y: n[1]))
            case UInt8(ascii: "C") where n.count == 6: path.addCurve(to: CGPoint(x: n[4], y: n[5]), control1: CGPoint(x: n[0], y: n[1]), control2: CGPoint(x: n[2], y: n[3]))
            case UInt8(ascii: "Z"): path.closeSubpath()
            default: break
            }
            n.removeAll(keepingCapacity: true)
        }
        for c in d.utf8 {
            switch c {
            case UInt8(ascii: "M"), UInt8(ascii: "L"), UInt8(ascii: "C"), UInt8(ascii: "Z"): finish(&self); code = c
            case UInt8(ascii: " "): number()
            default: text.append(c)
            }
        }
        finish(&self)
    }
}
