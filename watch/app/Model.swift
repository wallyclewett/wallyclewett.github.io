import SwiftUI
import WatchKit
import WidgetKit

/// What's on the app's screens, for whatever time you've turned to.
@MainActor final class Model: ObservableObject {
    /// `made` is when it was drawn, in seconds.
    struct Screen: Decodable { let made: Double, size: [CGFloat], k: [Node], say: String, spots: [Spot]? }
    /// Somewhere to press, and what for.
    struct Spot: Decodable, Identifiable { let a: String, say: String, x: CGFloat, y: CGFloat, d: CGFloat; var id: String { a } }
    struct Switch: Decodable, Identifiable { let k: String, name: String; var on: Bool; var id: String { k } }
    static let pages = ["wind", "waves", "good", "tide"], quarter = 900.0
    /// How much smaller than it's drawn a screen is on this watch, the same as in `Sheet`. The brain makes the small words larger to suit.
    private static let scale: Double = { let room = WKInterfaceDevice.current().screenBounds.size; return Double(min(room.width / 198, room.height / 242)) }()

    let brain = Brain()
    @Published private(set) var screens: [String: Screen] = [:]
    @Published private(set) var switches: [Switch] = []
    @Published private(set) var looks: (count: Int, longest: Int)?
    /// How many quarter hours ahead the crown has been turned, and how many there are before the end of tomorrow.
    @Published var turned = 0 { didSet { if turned != oldValue { draw() } } }
    @Published private(set) var most = 1
    /// The screen that's showing, and the activity that's been opened from it.
    @Published var page = "wind"
    @Published var path: [String] = [] { didSet { if path != oldValue { if !path.isEmpty { screens["about"] = nil }; draw() } } }
    private var drawing: Task<Void, Never>?, again = false, begun = 0, drawn = 0.0, left = Date.distantPast, flips = 0

    /// The time that's showing, or nothing for right now.
    private var time: Double? { turned == 0 ? nil : Double(begun + turned) * Self.quarter }

    /// What was there last time, straight away, unless that's too long ago to be any use. It's back to right now if you've been gone for a couple of minutes.
    func begin() async {
        if left.timeIntervalSinceNow < -120 { turned = 0; path = [] }
        if left.timeIntervalSinceNow < -45 * 60 { screens = [:] }
        for name in Self.pages where screens[name] == nil { screens[name] = Shelf.read("screen \(name)", within: 45 * 60).flatMap { try? JSONDecoder().decode(Screen.self, from: $0) } }
        let presses = flips, all: [Switch] = await brain.ask("switches") ?? []; if presses == flips { switches = all } // one you've pressed since is already right
        looks = Looks.sum(); await look()
    }
    /// Asks the internet for whatever is due, while the app is open, and draws it. It says whether anything came.
    func ask() async -> Bool { await brain.gather(patience: 20); left = .now; return await show() }
    /// Draws what has come: this app's screens, then the complications on your watch face if there's anything new. If the watch woke the app for it, there are only a few seconds.
    @discardableResult func show(since woke: Work? = nil) async -> Bool {
        guard let glance = await look(anyway: true), isNew(glance) else { return false }
        await complications { woke?.early ?? true }; return true
    }
    /// While the app is shut there are only a few seconds, so it's just the complications.
    func hurry(since woke: Work) async {
        guard let glance: Brain.Glance = await brain.ask("glance"), isNew(glance) else { return }
        await complications { woke.early }
    }
    private func isNew(_ glance: Brain.Glance) -> Bool {
        guard let news = glance.news, news > drawn + 5 else { return false } // a copy on the shelf can say it's a moment newer
        drawn = news; if glance.made - news < 60 { Looks.add() }; looks = Looks.sum(); return true
    }
    /// The one drawn longest ago goes first, and any there's no time for draw themselves.
    private func complications(while able: () -> Bool = { true }) async {
        for name in await Drawn.worn().sorted(by: { Shelf.made($0) < Shelf.made($1) }) where able() { await brain.draw(name) }
        if able() { await brain.weigh() }
        WidgetCenter.shared.reloadAllTimelines()
    }
    /// Thinks again about what has come, and draws it. If nothing ever has, it waits until the internet's had a go.
    @discardableResult private func look(anyway: Bool = false) async -> Brain.Glance? {
        guard let glance: Brain.Glance = await brain.ask("glance"), anyway || glance.news != nil else { return nil }
        let now = Int(glance.made / Self.quarter), on = turned > 0 ? now - begun : 0
        begun = now; most = max(1, Int(glance.end / Self.quarter) - now - 1); turned = min(max(turned - on, 0), most) // still the time you'd turned to
        draw(); await drawing?.value; return glance
    }

    /// Draws what's showing, then the screens beside it. If the crown has moved on by then, it starts again from where the crown is now.
    private func draw() {
        again = true; guard drawing == nil else { return }
        drawing = Task {
            while again {
                again = false; let time = time
                if let a = path.last { let it: Screen? = await brain.ask("about", a, time, Self.scale); if path.last == a { screens["about"] = it } }
                for name in [page] + Self.pages.filter({ $0 != page }) where !again && Self.pages.contains(name) {
                    guard let data = await brain.say("screen", name, time, Self.scale), let it = try? JSONDecoder().decode(Screen.self, from: data) else { continue }
                    screens[name] = it; if time == nil { Shelf.write(data, "screen \(name)") }
                }
            }
            drawing = nil
        }
    }

    /// The switch moves straight away. Press a few in a row, and it only draws after the last.
    func flip(_ k: String) {
        if let i = switches.firstIndex(where: { $0.k == k }) { switches[i].on.toggle() }
        flips += 1; let this = flips
        Task { _ = await brain.say("flip", k); guard this == flips else { return }; await look(); await complications() }
    }

    /// A press on a complication opens the screen it's about.
    func go(to url: URL) { page = ["waves": "waves", "best": "good", "tide": "tide", "sun": "tide"][url.host ?? ""] ?? "wind"; path = []; turned = 0 }
}

/// How long something has taken, in seconds, and how much of the watch's processor. A shut app gets stopped if it takes more than about 15 seconds, or 4 of the processor's.
struct Work {
    private let start = Date.now, used = clock()
    var time: Double { -start.timeIntervalSinceNow }
    var effort: Double { Double(clock() &- used) / Double(CLOCKS_PER_SEC) }
    /// There's still time to start another picture, and to finish it.
    var early: Bool { time < 8 && effort < 2.2 }
}
