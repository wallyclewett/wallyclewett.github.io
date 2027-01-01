import AppKit
import WebKit

extension NSColor {
    /// The colour behind everything: the page's own, by day.
    static let deep = NSColor(srgbRed: 4 / 255, green: 38 / 255, blue: 66 / 255, alpha: 1)
}

/// The page. It's the same one the website has, so a new version of it needs no new app, and it fetches the weather itself. With no internet it opens on the last weather it saw, from a copy kept on the Mac (see wallyweather/keep.js).
/// What's here is what a page can't do: a cover while it starts, links that open in your browser, and what to say when there's no internet and no copy.
final class Page: NSObject, WKNavigationDelegate {
    let view = NSView(frame: NSRect(x: 0, y: 0, width: 1280, height: 720)), web: WKWebView
    /// Hears what page.js says.
    var said: ([String: Any]) -> Void = { _ in }
    /// Whether it shows yet, and the day it's showing: 0 is today, and 1 is tomorrow.
    private(set) var isOpen = false, day: Int?
    private let cover = Sheet(), sorry = Trouble()
    private var home = URL(string: "https://wallyclewett.github.io/wallyweather/")!, tried = false, waiting: [() -> Void] = []

    override init() {
        let how = WKWebViewConfiguration()
        how.limitsNavigationsToAppBoundDomains = true // a page can only keep its copy in an app that says which sites it belongs with: they're in config/App-Info.plist
        #if DEBUG
        // For the tests: the page as it is on this Mac, on a made-up day.
        let asked = UserDefaults.standard
        if let other = asked.string(forKey: "WallyPage").flatMap({ URL(string: $0) }) { home = other }
        if let path = asked.string(forKey: "WallyPrelude"), let day = try? String(contentsOfFile: path, encoding: .utf8) { how.userContentController.addUserScript(WKUserScript(source: day, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        #endif
        if let file = Bundle.main.url(forResource: "page", withExtension: "js"), let script = try? String(contentsOf: file, encoding: .utf8) { how.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        web = WKWebView(frame: .zero, configuration: how)
        super.init()
        how.userContentController.add(Ear { [weak self] in self?.hear($0) }, name: "mac")
        web.navigationDelegate = self; web.allowsLinkPreview = false
        sorry.again = { [weak self] in self?.load() }
        for part in [web, cover, sorry] as [NSView] { part.frame = view.bounds; part.autoresizingMask = [.width, .height]; view.addSubview(part) }
        #if DEBUG
        web.isInspectable = true
        #endif
    }

    /// Opens it from scratch, behind the cover.
    func load() { isOpen = false; tried = false; cover.isHidden = false; cover.alphaValue = 1; sorry.isHidden = true; go() }
    private func go(_ policy: URLRequest.CachePolicy = .useProtocolCachePolicy) { web.load(URLRequest(url: home, cachePolicy: policy, timeoutInterval: 10)) }
    /// Fetches it again. What's there stays up until the new one's ready, and for good if there's no answer.
    func reload() { if isOpen { web.reload() } else { load() } }
    /// The internet's back.
    func back() { if trouble != nil { load() } }
    /// What's in the way of it opening, if anything is.
    var trouble: String? { sorry.isHidden ? nil : sorry.title.stringValue }
    /// Shows today or tomorrow, now or as soon as it can.
    func show(day: Int) { let go = { [web] in web.evaluateJavaScript("mac.day(\(day)); 0", completionHandler: nil) }; if isOpen { go() } else { waiting.append(go) } }
    /// Lets the page go, with everything it was doing.
    func stop() { web.stopLoading(); web.configuration.userContentController.removeAllScriptMessageHandlers(); web.navigationDelegate = nil; web.removeFromSuperview() }

    private func hear(_ news: [String: Any]) {
        if let day = news["day"] as? Int { self.day = day }
        said(news)
        if news["ready"] != nil { uncover() }
    }
    private func uncover() {
        guard !isOpen, trouble == nil else { return }
        isOpen = true; waiting.forEach { $0() }; waiting = []
        NSAnimationContext.runAnimationGroup { $0.duration = 0.25; cover.animator().alphaValue = 0 }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in if self?.isOpen == true { self?.cover.isHidden = true } } // or it would go on soaking up clicks
    }

    /* ---------- Loading, and when it can't ---------- */
    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in self?.uncover() } } // whatever happens
    func webView(_ web: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { fail(error) }
    func webView(_ web: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { fail(error) }
    func webViewWebContentProcessDidTerminate(_ web: WKWebView) { load() } // the Mac can close it to free up memory
    private func fail(_ error: Error) {
        let error = error as NSError
        guard error.code != NSURLErrorCancelled, error.code != 102 else { return } // it only went somewhere else
        fail(offline: [NSURLErrorNotConnectedToInternet, NSURLErrorDataNotAllowed, NSURLErrorNetworkConnectionLost].contains(error.code))
    }
    /// No answer. A page that's already up stays, because it says for itself how old its weather is. One that's opening gets a second go, from whatever the Mac kept of it last time.
    private func fail(offline: Bool) {
        guard !isOpen else { return }
        guard tried else { tried = true; return go(.returnCacheDataElseLoad) }
        sorry.say(offline: offline); sorry.isHidden = false
    }
    func webView(_ web: WKWebView, decidePolicyFor answer: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        guard answer.isForMainFrame, let code = (answer.response as? HTTPURLResponse)?.statusCode, code >= 400 else { return .allow }
        DispatchQueue.main.async { self.fail(offline: false) } // once this one has let go
        return .cancel
    }

    /* ---------- Links to anywhere else open in your browser ---------- */
    func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url, action.targetFrame?.isMainFrame != false, url.host != home.host || action.targetFrame == nil else { return .allow }
        if ["http", "https", "mailto"].contains(url.scheme) { NSWorkspace.shared.open(url) }
        return .cancel
    }
}

/// Passes on what a page says, from the page itself and nothing inside it.
final class Ear: NSObject, WKScriptMessageHandler {
    private let heard: ([String: Any]) -> Void
    init(_ heard: @escaping ([String: Any]) -> Void) { self.heard = heard }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) { if message.frameInfo.isMainFrame, let news = message.body as? [String: Any] { heard(news) } }
}

/// A plain sheet of colour. It soaks up clicks, so nothing behind it gets them.
class Sheet: NSView {
    var colour = NSColor.deep { didSet { needsDisplay = true } }
    override func draw(_ dirtyRect: NSRect) { colour.setFill(); bounds.fill() }
    override func mouseDown(with event: NSEvent) {}
}

/// Shows when the page can't open and there's no copy of it yet: in practice, the very first time with no internet.
final class Trouble: Sheet {
    var again: () -> Void = {}
    let title = NSTextField(labelWithString: "")
    private let picture = NSImageView(), words = NSTextField(wrappingLabelWithString: "")

    init() {
        super.init(frame: .zero)
        isHidden = true; appearance = NSAppearance(named: .darkAqua)
        picture.symbolConfiguration = .init(pointSize: 44, weight: .medium); picture.contentTintColor = .white
        title.font = .systemFont(ofSize: 22, weight: .bold); title.textColor = .white
        words.font = .systemFont(ofSize: 14); words.textColor = .white.withAlphaComponent(0.8); words.alignment = .center
        let button = NSButton(title: "Try Again", target: self, action: #selector(press)); button.controlSize = .large
        let stack = NSStackView(views: [picture, title, words, button]); stack.orientation = .vertical; stack.spacing = 10; stack.setCustomSpacing(24, after: words)
        stack.translatesAutoresizingMaskIntoConstraints = false; addSubview(stack)
        NSLayoutConstraint.activate([stack.centerXAnchor.constraint(equalTo: centerXAnchor), stack.centerYAnchor.constraint(equalTo: centerYAnchor), words.widthAnchor.constraint(equalToConstant: 380)])
    }
    required init?(coder: NSCoder) { fatalError("Not from a nib") }
    @objc private func press() { again() }

    func say(offline: Bool) {
        picture.image = NSImage(systemSymbolName: offline ? "wifi.slash" : "cloud.bolt.fill", accessibilityDescription: nil)
        title.stringValue = offline ? "No internet" : "Can’t reach Wally Weather"
        words.stringValue = offline ? "It needs the internet the first time. After that it opens anywhere, on the last weather it saw." : "It may be busy. Give it a minute, then try again."
    }
}
