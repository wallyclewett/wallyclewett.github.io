import Foundation
import JavaScriptCore
import Network
import os

/// Runs the app's brain, which is the page's own sums in JavaScript (see brain/main.js), on a queue of its own.
/// It gives them what a browser would: the internet, a clock, and somewhere to keep things.
final class Brain {
    private let queue = DispatchQueue(label: "brain", qos: .userInitiated, autoreleaseFrequency: .workItem), log = Logger(subsystem: "io.github.wallyclewett.wallyweather", category: "brain")
    #if DEBUG
    nonisolated(unsafe) static var note: (String) -> Void = { _ in }
    #else
    static let note: (String) -> Void = { _ in }
    #endif
    private let reader = JSONDecoder(), shown: (News) -> Void
    private var context: JSContext?, ready: (() -> Void)?
    private lazy var monitor = NWPathMonitor()
    private let web: URLSession = {
        let how = URLSessionConfiguration.default
        how.requestCachePolicy = .reloadRevalidatingCacheData
        how.timeoutIntervalForRequest = 20; how.timeoutIntervalForResource = 20
        return URLSession(configuration: how)
    }()

    /// `shown` gets whatever has changed on the screen, on the main queue.
    init(shown: @escaping (News) -> Void = { _ in }) { self.shown = shown }

    func start() {
        queue.async { [self] in
            begin("start")
            monitor.pathUpdateHandler = { [weak self] in self?.call("online", $0.status != .unsatisfied) } // it answers on the brain's queue
            monitor.start(queue: queue)
        }
    }
    private func begin(_ first: String) {
        let file = Bundle.carried("brain.txt")
        guard let context = JSContext(), let code = try? String(contentsOf: file, encoding: .utf8) else { return log.fault("The brain is missing") }
        self.context = context
        context.exceptionHandler = { [log] _, error in log.error("\(error?.toString() ?? "", privacy: .public) \(error?.objectForKeyedSubscript("stack")?.toString() ?? "", privacy: .public)") }
        lend(to: context)
        Self.note("an empty engine")
        context.evaluateScript(code, withSourceURL: file)
        Self.note("the brain loaded")
        call(first)
        Self.note("asked for the feeds")
    }

    /* What the app tells the brain: see the foot of brain/main.js. */
    func wake() { tell("wake") }
    func home() { tell("home") }
    func press(_ id: String) { tell("press", id) }
    func step(_ count: Int) { tell("step", count) }
    /// `moved` is false when it was the brain that sent the remote there.
    func focus(_ id: String, moved: Bool) { tell("focus", id, moved) }

    private func tell(_ name: String, _ more: Any...) { queue.async { self.call(name, more) } }
    @discardableResult private func call(_ name: String, _ more: Any...) -> JSValue? { call(name, more) }
    @discardableResult private func call(_ name: String, _ more: [Any]) -> JSValue? { context?.objectForKeyedSubscript("wally")?.invokeMethod(name, withArguments: more) }

    /// The pictures for the home screen, once the feeds are in, or after `patience` seconds with whatever has arrived.
    /// A brain that does this does nothing else, and it lets go of all it holds before `done`, because painting them needs the room.
    func banners(_ size: CGSize, patience: TimeInterval, _ done: @escaping ([Banner]) -> Void) {
        queue.async { [self] in
            ready = { [self] in
                ready = nil; Self.note("the feeds are in")
                let banners: [Banner] = autoreleasepool {
                    defer { context = nil; web.invalidateAndCancel() }
                    let text = call("banner", Double(size.width), Double(size.height))?.toString() ?? ""; Self.note("the sums are done, \(text.utf8.count) letters")
                    do { return try reader.decode([Banner].self, from: Data(text.utf8)) } catch { log.error("No pictures: \(String(describing: error), privacy: .public)"); return [] }
                }
                Self.note("let go")
                queue.asyncAfter(deadline: .now() + 0.3) { done(banners) } // the memory takes a moment to come back
            }
            begin("gather")
            queue.asyncAfter(deadline: .now() + patience) { self.ready?() }
        }
    }

    /* What the brain asks of the app: `tv`, in brain/host.js. */
    private func lend(to context: JSContext) {
        let ask: @convention(block) (Int, String) -> Void = { [weak self] in self?.ask($0, $1) }
        let wait: @convention(block) (Int, Double) -> Void = { [weak self] id, ms in self?.queue.asyncAfter(wallDeadline: .now() + ms / 1000) { [weak self] in self?.call("rang", id) } }
        let file: @convention(block) (String) -> String? = { try? String(contentsOf: Bundle.carried($0), encoding: .utf8) } // the tide tables
        let keep: @convention(block) (String, String) -> Void = { name, text in try? Data(text.utf8).write(to: Self.shelf.appendingPathComponent("\(name).json"), options: .atomic) }
        let kept: @convention(block) (String) -> String? = { try? String(contentsOf: Self.shelf.appendingPathComponent("\($0).json"), encoding: .utf8) }
        let measure: @convention(block) (String, Double, Int, String) -> Double = { Double(Words.width($0, size: $1, weight: $2, face: $3)) }
        let note: @convention(block) (String) -> Void = { [log] in log.notice("\($0, privacy: .public)") }
        let show: @convention(block) (String) -> Void = { [weak self] in self?.show($0) }
        let gathered: @convention(block) () -> Void = { [weak self] in self?.queue.async { [weak self] in self?.ready?() } } // for `banners`
        guard let tv = JSValue(newObjectIn: context) else { return }
        tv.setObject(ask, forKeyedSubscript: "ask" as NSString); tv.setObject(wait, forKeyedSubscript: "wait" as NSString)
        tv.setObject(file, forKeyedSubscript: "file" as NSString); tv.setObject(keep, forKeyedSubscript: "keep" as NSString); tv.setObject(kept, forKeyedSubscript: "kept" as NSString)
        tv.setObject(measure, forKeyedSubscript: "measure" as NSString); tv.setObject(note, forKeyedSubscript: "log" as NSString); tv.setObject(show, forKeyedSubscript: "show" as NSString)
        tv.setObject(gathered, forKeyedSubscript: "gathered" as NSString)
        context.setObject(tv, forKeyedSubscript: "tv" as NSString)
        #if DEBUG
        // For tests: a script that can set the clock, or answer in place of the internet. See tests/.
        if let path = UserDefaults.standard.string(forKey: "WallyPrelude"), let text = try? String(contentsOfFile: path, encoding: .utf8) { context.evaluateScript(text) }
        #endif
    }

    private func ask(_ id: Int, _ address: String) {
        guard let url = URL(string: address) else { call("failed", id, "a bad address"); return }
        web.dataTask(with: url) { [queue] data, answer, error in
            queue.async { [weak self] in
                guard let self else { return }
                defer { Self.note("\(url.host ?? "") \(data?.count ?? 0) bytes") }
                if let answer = answer as? HTTPURLResponse, let data { self.call("answered", id, answer.statusCode, String(decoding: data, as: UTF8.self), answer.value(forHTTPHeaderField: "Retry-After") ?? "") }
                else { self.call("failed", id, error?.localizedDescription ?? "no answer") }
            }
        }.resume()
    }

    private func show(_ text: String) {
        do { let news = try reader.decode(News.self, from: Data(text.utf8)); DispatchQueue.main.async { self.shown(news) } }
        catch { log.error("Unreadable: \(String(describing: error), privacy: .public)") }
    }

    /// Where the last good copy of each feed is kept. The Apple TV may clear it when it's short of space.
    private static let shelf: URL = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
}
