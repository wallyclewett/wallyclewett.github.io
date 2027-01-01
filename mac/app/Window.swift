import AppKit

/// The window. It opens where you left it, full screen if it was, and while it fills the screen the display stays awake.
final class Window: NSObject, NSWindowDelegate {
    static let title = "Caloundra and Golden Beach"
    /// Hears what the page says to keep.
    var keep: ([String: String]) -> Void = { _ in }
    /// The page, while the window's open. Closing it lets the page go, so nothing runs behind your back.
    private(set) var page: Page?
    private var window: NSWindow?, turning = false, goes = 0, held: NSObjectProtocol?
    private let drawer = UserDefaults.standard

    /// Brings it up, whether it was closed, in the Dock, hidden, or behind something else.
    func show() {
        if window == nil { open() }
        guard let window else { return }
        if NSApp.isHidden { NSApp.unhide(nil) }
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil); window.orderFrontRegardless(); NSApp.activate()
    }
    func show(day: Int) { show(); page?.show(day: day) }

    private func open() {
        let page = Page(), window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 720), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: true)
        window.title = Self.title; window.contentView = page.view; window.backgroundColor = .deep
        window.contentMinSize = NSSize(width: 1120, height: 630) // any smaller and the photo's credit doesn't fit
        window.collectionBehavior = .fullScreenPrimary; window.isReleasedWhenClosed = false; window.isRestorable = false; window.isExcludedFromWindowsMenu = true // it has a line of its own there
        self.window = window; self.page = page; place(window); window.delegate = self
        page.said = { [weak self] in self?.hear($0) }; page.load(); window.makeFirstResponder(page.web) // so the arrow keys walk along the graphs
        drawer.set(true, forKey: "open")
        if drawer.bool(forKey: "full") { goes = 3; DispatchQueue.main.async { [weak self] in self?.fill() } }
    }
    /// Goes full screen by itself. The Mac can refuse while it's busy with something else, so it gets a few goes.
    private func fill() { guard let window, goes > 0, !turning, !window.styleMask.contains(.fullScreen) else { return }; goes -= 1; window.toggleFullScreen(nil) }
    private func hear(_ news: [String: Any]) {
        if let list = news["keep"] as? [String: String] { keep(list) }
        if let dark = news["dark"] as? Bool { window?.appearance = NSAppearance(named: dark ? .darkAqua : .aqua) } // the title bar goes light and dark with the page
    }

    /* ---------- Where it goes ---------- */
    /// There's a place for each set of screens, so unplugging the big one doesn't lose where it was.
    private var spot: String { "window on " + NSScreen.screens.map { "\(Int($0.frame.width))x\(Int($0.frame.height))" }.joined(separator: " and ") }
    /// Where you left it. The first time it's in the middle of the biggest screen, as big as fits comfortably, and the shape the page was drawn for.
    private func place(_ window: NSWindow) {
        guard !window.setFrameUsingName(spot), let room = NSScreen.screens.max(by: { $0.frame.width < $1.frame.width })?.visibleFrame else { return }
        let bar = window.frameRect(forContentRect: .zero).height, wide = min(room.width * 0.85, (room.height * 0.85 - bar) * 16 / 9).rounded(), tall = (wide * 9 / 16).rounded() + bar
        window.setFrame(NSRect(x: room.midX - wide / 2, y: room.midY - tall / 2, width: wide, height: tall), display: false)
    }
    func windowDidMove(_ notification: Notification) { moved() }
    func windowDidResize(_ notification: Notification) { moved() }
    private func moved() { // once it's still, and once the Mac has settled which screens it has
        NSObject.cancelPreviousPerformRequests(withTarget: self, selector: #selector(remember), object: nil); perform(#selector(remember), with: nil, afterDelay: 1)
    }
    @objc func remember() { if let window, !turning, !window.styleMask.contains(.fullScreen) { window.saveFrame(usingName: spot) } }

    /* ---------- Full screen ---------- */
    func windowWillEnterFullScreen(_ notification: Notification) { remember(); turning = true } // so it comes back to the screen it was on
    func windowWillExitFullScreen(_ notification: Notification) { turning = true }
    func windowDidEnterFullScreen(_ notification: Notification) { turning = false; goes = 0; drawer.set(true, forKey: "full"); wake() }
    func windowDidExitFullScreen(_ notification: Notification) { turning = false; goes = 0; drawer.set(false, forKey: "full"); wake(); moved() }
    func windowDidFailToEnterFullScreen(_ window: NSWindow) { turning = false; DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in self?.fill() } }
    func windowDidFailToExitFullScreen(_ window: NSWindow) { turning = false }

    /// The switch in the View menu. It starts on.
    var keepsAwake: Bool {
        get { drawer.object(forKey: "awake") as? Bool ?? true }
        set { drawer.set(newValue, forKey: "awake"); wake() }
    }
    func windowDidChangeOcclusionState(_ notification: Notification) { wake() }
    /// Keeps the display on while the page fills it and you can see it. Any other time the Mac goes by its own settings.
    private func wake() {
        let hold = keepsAwake && window.map { $0.styleMask.contains(.fullScreen) && $0.occlusionState.contains(.visible) } == true
        if hold, held == nil { held = ProcessInfo.processInfo.beginActivity(options: .idleDisplaySleepDisabled, reason: "The page fills the screen") }
        if !hold, let was = held { ProcessInfo.processInfo.endActivity(was); held = nil }
    }

    func windowWillClose(_ notification: Notification) {
        let old = window; DispatchQueue.main.asyncAfter(deadline: .now() + 2) { withExtendedLifetime(old) {} } // the Mac may not be done with it yet
        remember(); drawer.set(false, forKey: "open")
        window?.delegate = nil; window = nil; page?.stop(); page = nil; wake() // closed from full screen, it opens that way next time
    }
}
