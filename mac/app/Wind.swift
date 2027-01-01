import AppKit

/// The wind in the menu bar: an arrow that points the way it's blowing, and how hard. The page's own sums work it out, run by the iPhone app's Brain.swift, and ../../iphone/brain/glance.js puts it into words.
@MainActor final class Wind: NSObject {
    /// What to put up, the first being for now. Each is good until its time, so a number never outlives its hour, even if nothing newer turns up.
    private struct Bar: Decodable { let until: TimeInterval, text: String, to: Double?, say: String, old: Bool? }
    private struct News: Decodable { let bar: [Bar] }

    /// Opens the window, from the button in the panel.
    var open: () -> Void = {}
    /// Whether it's up, from the switch in the app's menu. While it's down it doesn't look.
    var isShown = false { didSet { if isShown != oldValue { isShown ? begin() : end() } } }
    /// Nothing until the Mac says.
    var isOnline: Bool? { didSet { if isOnline != oldValue { look() } } }

    private static let often: TimeInterval = 5 * 60 // each feed is only asked as often as it has something new: see ../../apple-tv/brain/feeds.js
    private(set) var item: NSStatusItem?, panel: Panel?
    private var news: News?, timer: Timer?, awake: NSObjectProtocol?, next = Date.distantPast, asked = 0, heard = 0

    private func begin() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength), panel = Panel(); item.autosaveName = "wind"; item.isVisible = true // the name keeps its place along the bar
        panel.open = { [weak self] in self?.open() }; self.item = item; self.panel = panel
        if let button = item.button {
            button.target = self; button.action = #selector(press); button.sendAction(on: [.leftMouseDown, .rightMouseDown]) // it opens as a menu would, without waiting for you to let go
            button.imagePosition = .imageLeading; button.font = .monospacedDigitSystemFont(ofSize: NSFont.menuBarFont(ofSize: 0).pointSize, weight: .regular)
        }
        awake = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "The wind is in the menu bar") // or the Mac puts an app with no window to sleep, and an old number would stay up
        let timer = Timer(timeInterval: 60, target: self, selector: #selector(tick), userInfo: nil, repeats: true); timer.tolerance = 5; RunLoop.main.add(timer, forMode: .common); self.timer = timer
        NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(woke), name: NSWorkspace.didWakeNotification, object: nil)
        show(); woke()
    }
    private func end() {
        NSWorkspace.shared.notificationCenter.removeObserver(self); timer?.invalidate(); timer = nil; panel?.close(); panel = nil
        if let awake { ProcessInfo.processInfo.endActivity(awake) }; awake = nil
        if let item { NSStatusBar.system.removeStatusItem(item) }; item = nil
    }

    /* ---------- Looking ---------- */
    @objc private func woke() { look(still: true); look() } // what it knew last time, straight away, then what's new
    @objc private func tick() { show(); if Date() >= next { look() } }
    /// Asks again. `still` goes by what's kept from last time, and asks nobody.
    func look(still: Bool = false) {
        guard isShown, still || isOnline != nil else { return }
        if !still { next = Date().addingTimeInterval(Self.often) }
        asked += 1; let turn = asked
        Brain().ask("glance", patience: 20, how: [true, still, isOnline == false]) { [weak self] words in
            guard let self, turn > heard, let words, !words.isEmpty else { return } // an answer that was overtaken by a newer one is no use
            heard = turn; hear(words)
        }
    }
    /// What the page says to keep: see page.js. The sums go by it, so what's switched off there stays off here.
    func keep(_ list: [String: String]) {
        let drawer = UserDefaults.standard; var changed = false
        for (name, text) in list where drawer.string(forKey: "wally-\(name)") ?? "" != text { drawer.set(text, forKey: "wally-\(name)"); changed = true }
        if changed { look() }
    }
    /// Takes what the sums say. The panel gets all of it, and this keeps its own part.
    private func hear(_ words: String) {
        guard let news = try? JSONDecoder().decode(News.self, from: Data(words.utf8)) else { return }
        self.news = news; show(); panel?.tell(words)
    }

    /* ---------- Showing ---------- */
    /// Puts up what's true at `time`.
    func show(at time: Date = Date()) {
        guard let button = item?.button else { return }
        let it = news?.bar.first { $0.until > time.timeIntervalSince1970 }, say = it?.say ?? (news == nil ? "Loading the wind" : "No wind reading")
        button.image = it?.to.map(Self.arrow) ?? NSImage(systemSymbolName: "wind", accessibilityDescription: nil)
        button.title = it?.text ?? ""; button.appearsDisabled = it == nil || it?.old == true // faint, when it's old or there's nothing to say
        button.toolTip = say; button.setAccessibilityLabel(say)
    }
    /// An arrow that points `to` degrees round from north, which is the way the wind's blowing. It's the page's own, and the Mac turns it black or white to suit the menu bar.
    static func arrow(_ to: Double) -> NSImage {
        let shape: [(Double, Double)] = [(0, 7.2), (5.5, -6.7), (0, -3.8), (-5.5, -6.7)], turn = to * .pi / 180 // its tip first, and its middle at 0, 0
        let spots = shape.map { x, y in NSPoint(x: 9 + x * cos(turn) + y * sin(turn), y: 9 + y * cos(turn) - x * sin(turn)) }
        let image = NSImage(size: NSSize(width: 18, height: 18), flipped: false) { _ in
            let path = NSBezierPath(); path.move(to: spots[0]); for spot in spots.dropFirst() { path.line(to: spot) }; path.close(); NSColor.black.setFill(); path.fill(); return true
        }
        image.isTemplate = true; return image
    }

    @objc private func press() {
        guard let button = item?.button else { return }
        panel?.toggle(under: button); tick()
    }
}
