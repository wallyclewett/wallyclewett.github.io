import SwiftUI
import WidgetKit

/// What's on the app's screens, for whatever time you've turned to.
@MainActor final class Model: ObservableObject {
    struct Screen: Decodable { let size: [CGFloat], k: [Node], say: String, spots: [Spot]? }
    /// Somewhere to press, and what for.
    struct Spot: Decodable, Identifiable { let a: String, say: String, x: CGFloat, y: CGFloat, d: CGFloat; var id: String { a } }
    struct Switch: Decodable, Identifiable { let k: String, name: String, on: Bool; var id: String { k } }
    static let pages = ["wind", "good", "tide"], quarter = 900.0

    let brain = Brain()
    @Published private(set) var screens: [String: Screen] = [:]
    @Published private(set) var switches: [Switch] = []
    /// How many quarter hours ahead the crown has been turned, and how many there are before the end of tomorrow.
    @Published var turned = 0 { didSet { if turned != oldValue { draw() } } }
    @Published private(set) var most = 1
    /// The screen that's showing, and the activity that's been opened from it.
    @Published var page = "wind"
    @Published var path: [String] = [] { didSet { if path != oldValue { screens["about"] = nil; draw() } } }
    private var drawing: Task<Void, Never>?, again = false, begun = 0, drawn = 0.0, left = Date.distantPast

    /// The time that's showing, or nothing for right now.
    private var time: Double? { turned == 0 ? nil : Double(begun + turned) * Self.quarter }

    /// While the app is open: what was there last time straight away, then the news, then a look every minute at what's due.
    func run() async {
        if left.timeIntervalSinceNow < -120 { turned = 0; path = [] }
        for name in Self.pages where screens[name] == nil { screens[name] = Shelf.read("screen \(name)", within: 45 * 60).flatMap { try? JSONDecoder().decode(Screen.self, from: $0) } }
        switches = await brain.ask("switches") ?? []
        await look()
        while !Task.isCancelled { await update(patience: 20); left = .now; try? await Task.sleep(nanoseconds: 60_000_000_000) }
    }

    /// Gets the news and draws from it: this app's screens, then the complications on your watch face.
    func update(patience: TimeInterval) async {
        await brain.gather(patience: patience)
        guard let news = await look(), news > drawn else { return }
        drawn = news; await complications()
    }
    private func complications() async {
        for name in await Drawn.worn().sorted() { await brain.draw(name) }
        WidgetCenter.shared.reloadAllTimelines()
    }
    /// Thinks again about what has come, and draws it. It says when the latest of that came, or nothing if there's none yet.
    @discardableResult private func look() async -> Double? {
        guard let glance: Brain.Glance = await brain.ask("glance"), let news = glance.news else { return nil }
        let now = Int(glance.made / Self.quarter), on = turned > 0 ? now - begun : 0
        begun = now; most = max(1, Int(glance.end / Self.quarter) - now - 1); turned = min(max(turned - on, 0), most) // still the time you'd turned to
        draw(); await drawing?.value; return news
    }

    /// Draws what's showing, then the screens beside it. If the crown has moved on by then, it starts again from where the crown is now.
    private func draw() {
        again = true; guard drawing == nil else { return }
        drawing = Task {
            while again {
                again = false; let time = time
                if let a = path.last { let it: Screen? = await brain.ask("about", a, time); if path.last == a { screens["about"] = it } }
                for name in [page] + Self.pages.filter({ $0 != page }) where !again && Self.pages.contains(name) {
                    guard let data = await brain.say("screen", name, time), let it = try? JSONDecoder().decode(Screen.self, from: data) else { continue }
                    screens[name] = it; if time == nil { Shelf.write(data, "screen \(name)") }
                }
            }
            drawing = nil
        }
    }

    func flip(_ k: String) async { _ = await brain.say("flip", k); switches = await brain.ask("switches") ?? switches; await look(); await complications() }

    /// A press on a complication opens the screen it's about.
    func go(to url: URL) { page = ["best": "good", "tide": "tide", "sun": "tide"][url.host ?? ""] ?? "wind"; path = []; turned = 0 }
}
