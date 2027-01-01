import AppKit
import WebKit

/// What opens under the wind. It's a small page of its own, ../panel/panel.js, which only draws what it's told.
final class Panel: NSObject, NSPopoverDelegate, WKNavigationDelegate {
    /// Opens the window.
    var open: () -> Void = {}
    let web: WKWebView
    private static let wide: CGFloat = 340 // as in ../panel/panel.css
    private let popover = NSPopover(), sheet = Sheet()
    private var words: String?, ready = false, shut = Date.distantPast, outside: Any?
    private weak var button: NSStatusBarButton?
    private var tall: CGFloat = 600
    private var pointer: CGFloat = 0 { didSet { if pointer != oldValue { fit() } } }

    override init() {
        let how = WKWebViewConfiguration(), box = NSViewController()
        how.limitsNavigationsToAppBoundDomains = true // without this, an app that names its sites can't talk to its web views. A file of its own counts as one of them
        web = Eager(frame: NSRect(x: 0, y: 0, width: Self.wide, height: 600), configuration: how)
        super.init()
        how.userContentController.add(Ear { [weak self] in self?.hear($0) }, name: "mac")
        web.navigationDelegate = self; web.allowsLinkPreview = false
        sheet.frame = web.frame; sheet.addSubview(web); web.translatesAutoresizingMaskIntoConstraints = false
        let room = sheet.safeAreaLayoutGuide // the sheet goes up into the pointer, and the page keeps below it
        NSLayoutConstraint.activate([web.topAnchor.constraint(equalTo: room.topAnchor), web.bottomAnchor.constraint(equalTo: room.bottomAnchor), web.leadingAnchor.constraint(equalTo: room.leadingAnchor), web.trailingAnchor.constraint(equalTo: room.trailingAnchor)])
        box.view = sheet; popover.contentViewController = box; popover.hasFullSizeContent = true; popover.behavior = .transient; popover.delegate = self
        fit(); load()
    }
    private func fit() { popover.contentSize = NSSize(width: Self.wide, height: tall + pointer) }
    private func load() { ready = false; if let file = Bundle.main.url(forResource: "panel", withExtension: "html") { web.loadFileURL(file, allowingReadAccessTo: file) } }
    func webViewWebContentProcessDidTerminate(_ web: WKWebView) { load() }

    /// Draws this, now or as soon as it can.
    func tell(_ words: String) {
        self.words = words
        guard ready, let list = (try? JSONEncoder().encode([words])).flatMap({ String(data: $0, encoding: .utf8) }) else { return } // as a list, so nothing in it can be taken for code
        web.evaluateJavaScript("show(...\(list)); 0", completionHandler: nil)
    }
    private func hear(_ news: [String: Any]) {
        if news["ready"] != nil { ready = true; if let words { tell(words) } }
        if let tall = news["tall"] as? Double { self.tall = tall; fit() }
        if let top = news["top"] as? [Double], top.count == 3 { sheet.colour = NSColor(srgbRed: top[0] / 255, green: top[1] / 255, blue: top[2] / 255, alpha: 1) }
        if news["open"] != nil { close(); open() }
        if news["shut"] != nil { close() }
    }

    func toggle(under button: NSStatusBarButton) {
        if popover.isShown { return close() }
        guard Date().timeIntervalSince(shut) > 0.3 else { return } // this same press just closed it
        popover.appearance = NSApp.effectiveAppearance // light or dark with the Mac, and not with the picture behind the menu bar
        popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
        sheet.layoutSubtreeIfNeeded(); pointer = max(0, pointer + tall - web.frame.height) // if the pointer took its room from the page, give it back
        web.window?.makeKey(); web.window?.makeFirstResponder(web) // so Escape closes it
        self.button = button; perform(#selector(light), with: nil, afterDelay: 0) // once you've let go, because the Mac puts it out then
        outside = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] _ in self?.close() } // and so does a press anywhere else
    }
    /// The wind stays lit while the panel's open, as a menu's name does.
    @objc private func light() { button?.highlight(popover.isShown) }
    func close() { if popover.isShown { popover.performClose(nil) } }
    func popoverWillClose(_ notification: Notification) { shut = Date(); button?.highlight(false); if let outside { NSEvent.removeMonitor(outside) }; outside = nil }
}

/// Takes the first press, even while another app is in front.
private final class Eager: WKWebView { override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true } }
