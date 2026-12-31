import Foundation
import WidgetKit

/// A complication's pictures, from when they were drawn to the end of tomorrow. That's what keeps it honest: if the next update is late, or never comes, it moves on by itself.
struct Drawn: Decodable {
    /// How it looks from `at` on. `k` is the drawing, still packed, so only the one being shown is ever unpacked. `label` goes round the edge of the watch face, and `behind` is a card's own colour.
    struct Face: Decodable {
        let at: Double, say: String, label: String?, behind: String?, k: String
        var nodes: [Node] { (try? JSONDecoder().decode([Node].self, from: Data(k.utf8))) ?? [] }
    }
    let made: Double, next: Double, list: [Face]
    /// When it should be drawn again.
    var due: Date { Date(timeIntervalSince1970: next) }

    /// The ones still to come, starting with the one for right now.
    func left(_ now: Double) -> [Face] { Array(list[(list.lastIndex { $0.at <= now } ?? 0)...]) }

    static func read(_ name: String) -> Drawn? { Shelf.read(name).flatMap { try? JSONDecoder().decode(Drawn.self, from: $0) } }
    /// What each looks like where you pick them, until there's a real one.
    static func sample(_ name: String) -> Face? { (try? Data(contentsOf: Shelf.carried("sample.json"))).flatMap { try? JSONDecoder().decode([String: Face].self, from: $0) }?[name] }

    /// "wind circle", as the brain has it.
    static func name(_ kind: String, _ family: WidgetFamily) -> String { "\(kind) \(shape(family))" }
    static func shape(_ family: WidgetFamily) -> String { family == .accessoryCorner ? "corner" : family == .accessoryRectangular ? "wide" : family == .accessoryInline ? "inline" : "circle" }
    /// The ones on your watch face, or in its pile of widgets.
    static func worn() async -> Set<String> { await withCheckedContinuation { done in WidgetCenter.shared.getCurrentConfigurations { all in done.resume(returning: Set(((try? all.get()) ?? []).map { name($0.kind, $0.family) })) } } }
}

/// When a card is worth seeing: see brain/worth.js.
struct Worth: Decodable {
    let from: Date, to: Date
    static func times(_ kind: String) -> [Worth] {
        let reader = JSONDecoder(); reader.dateDecodingStrategy = .secondsSince1970
        return Shelf.read("worth").flatMap { try? reader.decode([String: [Worth]].self, from: $0) }?[kind] ?? []
    }
}

extension Brain {
    /// What has come: when it was looked at, how far ahead it goes, and when the latest of it arrived.
    struct Glance: Decodable { let made: Double, end: Double, news: Double? }

    /// Draws a complication from the last glance, and leaves it on the shelf.
    @discardableResult func draw(_ name: String) async -> Drawn? {
        guard let data = await say("face", name) else { return nil }
        Shelf.write(data, name); return try? JSONDecoder().decode(Drawn.self, from: data)
    }
    /// Works out when each card is worth seeing, and has the watch ask about it again.
    func weigh() async {
        guard let data = await say("worth") else { return }
        Shelf.write(data, "worth"); guard #available(watchOS 11.0, *) else { return }
        for kind in ["wind", "waves", "best", "sun"] { WidgetCenter.shared.invalidateRelevance(ofKind: kind) }
    }
}
