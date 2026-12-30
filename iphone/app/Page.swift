import UIKit
import WebKit
import Network
import SafariServices

extension UIColor {
    /// The colour behind everything: the page's own, by day.
    static let deep = UIColor(named: "Deep") ?? .black
    convenience init?(css: String) { // "#f5f9fa"
        guard css.count == 7, css.hasPrefix("#"), let n = UInt32(css.dropFirst(), radix: 16) else { return nil }
        self.init(red: CGFloat(n >> 16) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1)
    }
}

/// The page, edge to edge. It's the same one the website has, so a new version of it needs no new app. It opens at once from a copy kept on the phone (see wallyweather/keep.js),
/// and it fetches the weather itself. What's here is what a page can't do: a cover while it starts, pulling down to refresh, and what to say when there's no internet.
final class Page: NSObject, WKNavigationDelegate, UIScrollViewDelegate {
    /// The page, with what goes over it. They sit side by side: iOS keeps anything inside a web view from VoiceOver, and moving something in there while you pull the page down sends it back to the top.
    let view = UIView(), web: WKWebView
    /// Hears everything the page tells the app, shows another website over the top, and says when the cover's off.
    var said: ([String: Any]) -> Void = { _ in }, leave: (UIViewController) -> Void = { _ in }, opened: () -> Void = {}
    private(set) var isOpen = false { didSet { web.isOpaque = isOpen } } // see-through until it shows: iOS matches the bar to the page, even behind the cover, and a blank white one turned it pale
    private let cover = UIView(), sky = UIView(), spinner = UIActivityIndicatorView(style: .medium), trouble = Trouble(), monitor = NWPathMonitor()
    private var home = URL(string: "https://wallyclewett.github.io/wallyweather/")!, up = false, heard = false, pulled = false, clean = false, waiting: [() -> Void] = []
    private let knock = UIImpactFeedbackGenerator(style: .medium)

    override init() {
        let how = WKWebViewConfiguration()
        how.limitsNavigationsToAppBoundDomains = true // the page can only keep its copy in an app that says which sites it belongs with: they're in config/App-Info.plist
        how.dataDetectorTypes = []
        web = WKWebView(frame: .zero, configuration: how)
        super.init()
        #if DEBUG
        // For the tests: the page as it is on this Mac, on a made-up day, with nothing left from last time.
        let asked = UserDefaults.standard
        if let other = asked.string(forKey: "WallyPage").flatMap({ URL(string: $0) }) { home = other }
        if let path = asked.string(forKey: "WallyPrelude"), let day = try? String(contentsOfFile: path, encoding: .utf8) { how.userContentController.addUserScript(WKUserScript(source: day, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        if asked.bool(forKey: "WallyFresh") { clean = true }
        web.isInspectable = true
        #endif
        how.userContentController.add(Ear { [weak self] in self?.hear($0) }, name: "wally")
        web.navigationDelegate = self; web.allowsLinkPreview = false; web.isOpaque = false; web.backgroundColor = .deep; web.underPageBackgroundColor = .deep
        let scroll = web.scrollView
        scroll.contentInsetAdjustmentBehavior = .never // the page keeps clear of the notch and the bar by itself
        sky.backgroundColor = .deep; sky.frame = CGRect(x: 0, y: -1000, width: 0, height: 1000); sky.autoresizingMask = .flexibleWidth; scroll.addSubview(sky) // what shows above the page when it's pulled down
        spinner.color = .white; spinner.hidesWhenStopped = false; spinner.alpha = 0
        scroll.delegate = self
        cover.backgroundColor = .deep; trouble.isHidden = true; trouble.again = { [weak self] in self?.load() }
        for part in [web, spinner, cover, trouble] as [UIView] { view.addSubview(part) }
        for part in [web, cover, trouble] as [UIView] { part.frame = view.bounds; part.autoresizingMask = [.flexibleWidth, .flexibleHeight] }
        monitor.pathUpdateHandler = { [weak self] path in if path.status == .satisfied { DispatchQueue.main.async { self?.back() } } }
        monitor.start(queue: .main)
    }

    func load() {
        shut(); trouble.isHidden = true
        if clean { clean = false; return web.configuration.websiteDataStore.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) { [weak self] in self?.load() } }
        web.load(URLRequest(url: home, timeoutInterval: 20))
    }
    /// Asks the page to do something, now or as soon as it can.
    func ask(_ what: String, _ which: String? = nil, then done: (() -> Void)? = nil) {
        guard let with = try? JSONEncoder().encode([which].compactMap { $0 }), let list = String(data: with, encoding: .utf8) else { return } // as a list, so nothing in it can be taken for code
        let go = { [web] in web.evaluateJavaScript("window.wally?.\(what)?.(...\(list)); 0") { _, _ in done?() } }
        if up { go() } else { waiting.append(go) }
    }

    /* ---------- What the page says ---------- */
    private func hear(_ news: [String: Any]) {
        heard = true
        if news["ready"] != nil { start() }
        if let look = news["look"] as? [String: Any] { dress(look) }
        said(news)
    }
    private func shut() { up = false; isOpen = false; cover.alpha = 1 }
    /// The page can do as it's asked now. The cover stays on a moment longer: the page is ready just before iOS has drawn it and told it about the notch, so taking it off at once would show a blank sheet, then a jump.
    private func start() {
        guard !up else { return }
        up = true; note("The page is ready"); waiting.forEach { $0() }; waiting = []; settle()
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak self] in self?.uncover() } // whatever happens
    }
    private func settle(_ tries: Int = 20) {
        web.evaluateJavaScript("['t', 'l'].map(side => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--notch-' + side)) || 0)") { [weak self] answer, _ in
            guard let self else { return }
            let known = answer as? [Double] ?? [], real = web.safeAreaInsets
            if tries > 0, known.count == 2, abs(known[0] - real.top) > 1 || abs(known[1] - real.left) > 1 { return DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { self.settle(tries - 1) } }
            note("It knows the notch")
            let dot = WKSnapshotConfiguration(); dot.rect = CGRect(x: 0, y: 0, width: 1, height: 1)
            web.takeSnapshot(with: dot) { [weak self] _, _ in self?.uncover() } // iOS answers once it has drawn what's there
        }
    }
    private func uncover() {
        guard up, !isOpen else { return }
        isOpen = true; note("It shows"); opened(); UIView.animate(withDuration: 0.25) { self.cover.alpha = 0 }
    }
    #if DEBUG
    /// How long it takes to open: xcrun simctl launch --console booted io.github.wallyclewett.wallyweather
    private let began = Date()
    private func note(_ what: String) { print(what, String(format: "after %.2f s", Date().timeIntervalSince(began))) }
    #else
    private func note(_ what: String) {}
    #endif
    private func dress(_ look: [String: Any]) {
        if let top = look["top"] as? [Double], top.count == 3 { sky.backgroundColor = UIColor(red: top[0] / 255, green: top[1] / 255, blue: top[2] / 255, alpha: 1) }
        if let bottom = (look["bottom"] as? String).flatMap(UIColor.init(css:)) { web.underPageBackgroundColor = bottom }
        let still = look["still"] as? Bool == true; web.scrollView.isScrollEnabled = !still // the map fills the screen, so there's nothing to scroll
        if #available(iOS 26, *) { web.scrollView.bottomEdgeEffect.isHidden = still } // or iOS fades the foot of the map to the colour of the page
    }

    /* ---------- Pulling down to refresh ---------- */
    func scrollViewDidScroll(_ scroll: UIScrollView) {
        guard scroll.isDragging, up else { return }
        let far = -scroll.contentOffset.y, share = min(max((far - 12) / 60, 0), 1)
        spinner.center = CGPoint(x: web.bounds.midX, y: web.safeAreaInsets.top + (far + 16) / 2); spinner.alpha = share; spinner.transform = CGAffineTransform(rotationAngle: share * .pi) // in the gap that opens above the page, turning as it opens
        if share == 1, !pulled { pulled = true; spinner.startAnimating(); knock.impactOccurred() }
    }
    func scrollViewDidEndDragging(_ scroll: UIScrollView, willDecelerate: Bool) {
        if pulled { if heard { ask("refresh") } else { web.reload() } } // the page says how it's going
        pulled = false; UIView.animate(withDuration: 0.2) { self.spinner.alpha = 0 } completion: { _ in self.spinner.stopAnimating() }
    }

    /* ---------- Loading, and when it can't ---------- */
    func webView(_ web: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) { shut(); heard = false } // the page starts itself again after a few hours away
    func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [self] in if !heard { said(["tabs": [[String: Any]]()]) }; start() } // one that hasn't said a word knows nothing of the app: it's shown whole, with no bar
    }
    func webView(_ web: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { fail(error) }
    func webView(_ web: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { fail(error) }
    func webViewWebContentProcessDidTerminate(_ web: WKWebView) { load() } // iOS can close it to free up memory
    private func fail(_ error: Error) {
        let error = error as NSError
        guard error.code != NSURLErrorCancelled, error.code != 102 else { return } // it only went somewhere else
        trouble.say(offline: [NSURLErrorNotConnectedToInternet, NSURLErrorDataNotAllowed, NSURLErrorNetworkConnectionLost].contains(error.code)); trouble.isHidden = false
    }
    private func back() { if !trouble.isHidden { load() } } // the internet's back
    func webView(_ web: WKWebView, decidePolicyFor answer: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        guard answer.isForMainFrame, let code = (answer.response as? HTTPURLResponse)?.statusCode, code >= 400 else { return .allow }
        trouble.say(offline: false); trouble.isHidden = false; return .cancel
    }

    /* ---------- Links to anywhere else open in the app they belong to, or over the top in Safari's own view ---------- */
    func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url, action.targetFrame?.isMainFrame != false, url.host != home.host || action.targetFrame == nil else { return .allow }
        UIApplication.shared.open(url, options: [.universalLinksOnly: true]) { [weak self] opened in if !opened, ["http", "https"].contains(url.scheme) { self?.leave(SFSafariViewController(url: url)) } }
        return .cancel
    }
}

/// Passes on what the page says, from the page itself and nothing inside it.
private final class Ear: NSObject, WKScriptMessageHandler {
    private let heard: ([String: Any]) -> Void
    init(_ heard: @escaping ([String: Any]) -> Void) { self.heard = heard }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) { if message.frameInfo.isMainFrame, let news = message.body as? [String: Any] { heard(news) } }
}

/// Shows when the page can't open and there's no copy of it yet: in practice, the very first time with no internet.
private final class Trouble: UIView {
    var again: () -> Void = {}
    private let picture = UIImageView(), title = UILabel(), words = UILabel()

    init() {
        super.init(frame: .zero)
        backgroundColor = .deep; accessibilityViewIsModal = true
        picture.tintColor = .white; picture.contentMode = .scaleAspectFit; picture.preferredSymbolConfiguration = .init(pointSize: 44, weight: .medium)
        title.font = .preferredFont(forTextStyle: .title2).bold; words.font = .preferredFont(forTextStyle: .body); words.numberOfLines = 0
        for label in [title, words] { label.textColor = .white; label.textAlignment = .center; label.adjustsFontForContentSizeCategory = true }
        words.textColor = UIColor(white: 1, alpha: 0.8)
        var look = UIButton.Configuration.filled(); look.title = "Try again"; look.baseBackgroundColor = .white; look.baseForegroundColor = .deep; look.cornerStyle = .capsule; look.contentInsets = .init(top: 13, leading: 28, bottom: 13, trailing: 28)
        let button = UIButton(configuration: look, primaryAction: UIAction { [weak self] _ in self?.again() })
        let stack = UIStackView(arrangedSubviews: [picture, title, words, button]); stack.axis = .vertical; stack.alignment = .center; stack.spacing = 12; stack.setCustomSpacing(26, after: words)
        stack.translatesAutoresizingMaskIntoConstraints = false; addSubview(stack)
        NSLayoutConstraint.activate([stack.centerYAnchor.constraint(equalTo: centerYAnchor), stack.leadingAnchor.constraint(equalTo: layoutMarginsGuide.leadingAnchor, constant: 24), stack.trailingAnchor.constraint(equalTo: layoutMarginsGuide.trailingAnchor, constant: -24)])
        say(offline: true)
    }
    required init?(coder: NSCoder) { fatalError("Not from a storyboard") }

    func say(offline: Bool) {
        picture.image = UIImage(systemName: offline ? "wifi.slash" : "cloud.bolt.fill")
        title.text = offline ? "No internet" : "Can’t reach Wally Weather"
        words.text = offline ? "It needs the internet the first time. After that it opens anywhere, on the last weather it saw." : "It may be busy. Give it a minute, then try again."
    }
}
private extension UIFont { var bold: UIFont { fontDescriptor.withSymbolicTraits(.traitBold).map { UIFont(descriptor: $0, size: 0) } ?? self } }
