import Foundation
import JavaScriptCore
import os

/// Runs the page's own sums when there's no page to ask. They're in brain.txt, made from ../brain/main.js. This lends them what a browser would: the internet, a clock, and somewhere to keep things.
/// Each of these answers one question, then lets go of everything. The Mac app runs it too: see ../../mac/README.md.
final class Brain {
    private let queue = DispatchQueue(label: "brain", qos: .utility, autoreleaseFrequency: .workItem), log = Logger(subsystem: "io.github.wallyclewett.wallyweather", category: "brain")
    private var context: JSContext?, ready: (() -> Void)?
    private let web: URLSession = {
        let how = URLSessionConfiguration.default
        how.requestCachePolicy = .reloadRevalidatingCacheData; how.timeoutIntervalForRequest = 15; how.timeoutIntervalForResource = 15
        return URLSession(configuration: how)
    }()

    /// What `wally` says to `question`, once the feeds are in, or after `patience` seconds with whatever has arrived. It answers on the main queue, with nothing if it can't.
    /// `how` is what to tell `gather`, in ../brain/main.js.
    func ask(_ question: String, patience: TimeInterval, how: [Any] = [], then answer: @escaping (String?) -> Void) {
        queue.async { [self] in
            ready = { [self] in
                ready = nil
                let words = call(question).flatMap { $0.isString ? $0.toString() : nil }
                context = nil; web.invalidateAndCancel()
                DispatchQueue.main.async { answer(words) }
            }
            begin(); call("gather", with: how)
            queue.asyncAfter(deadline: .now() + (context == nil ? 0 : patience)) { [self] in ready?() }
        }
    }
    private func begin() {
        guard let file = Bundle.main.url(forResource: "brain", withExtension: "txt"), let code = try? String(contentsOf: file, encoding: .utf8), let context = JSContext() else { return log.fault("The brain is missing") }
        self.context = context
        context.exceptionHandler = { [log] _, error in log.error("\(error?.toString() ?? "", privacy: .public) \(error?.objectForKeyedSubscript("stack")?.toString() ?? "", privacy: .public)") }
        lend(to: context)
        context.evaluateScript(code, withSourceURL: file)
    }
    @discardableResult private func call(_ name: String, _ more: Any...) -> JSValue? { call(name, with: more) }
    @discardableResult private func call(_ name: String, with more: [Any]) -> JSValue? { context?.objectForKeyedSubscript("wally")?.invokeMethod(name, withArguments: more) }

    /// What the brain asks of the app: `tv`, in ../../apple-tv/brain/host.js.
    private func lend(to context: JSContext) {
        let ask: @convention(block) (Int, String) -> Void = { [weak self] id, address in self?.fetch(id, address) }
        let wait: @convention(block) (Int, Double) -> Void = { [weak self] id, ms in self?.queue.asyncAfter(wallDeadline: .now() + ms / 1000) { [weak self] in self?.call("rang", id) } }
        let file: @convention(block) (String) -> String? = { try? String(contentsOf: (Bundle.main.resourceURL ?? Bundle.main.bundleURL).appendingPathComponent($0), encoding: .utf8) } // the tide tables
        let keep: @convention(block) (String, String) -> Void = { name, text in try? Data(text.utf8).write(to: Self.shelf.appendingPathComponent("\(name).json"), options: .atomic) }
        let kept: @convention(block) (String) -> String? = { try? String(contentsOf: Self.shelf.appendingPathComponent("\($0).json"), encoding: .utf8) }
        let saved: @convention(block) (String) -> String? = { UserDefaults.standard.string(forKey: "wally-\($0)") } // what the page said to keep: see Nudges.swift
        let note: @convention(block) (String) -> Void = { [log] in log.notice("\($0, privacy: .public)") }
        let gathered: @convention(block) () -> Void = { [weak self] in self?.queue.async { [weak self] in self?.ready?() } }
        guard let tv = JSValue(newObjectIn: context) else { return }
        tv.setObject(ask, forKeyedSubscript: "ask" as NSString); tv.setObject(wait, forKeyedSubscript: "wait" as NSString); tv.setObject(file, forKeyedSubscript: "file" as NSString)
        tv.setObject(keep, forKeyedSubscript: "keep" as NSString); tv.setObject(kept, forKeyedSubscript: "kept" as NSString); tv.setObject(saved, forKeyedSubscript: "saved" as NSString)
        tv.setObject(note, forKeyedSubscript: "log" as NSString); tv.setObject(gathered, forKeyedSubscript: "gathered" as NSString)
        context.setObject(tv, forKeyedSubscript: "tv" as NSString)
        #if DEBUG
        if let path = UserDefaults.standard.string(forKey: "WallyDay"), let day = try? String(contentsOfFile: path, encoding: .utf8) { context.evaluateScript(day) } // for the tests: a made-up day
        #endif
    }
    private func fetch(_ id: Int, _ address: String) {
        guard let url = URL(string: address) else { call("failed", id, "a bad address"); return }
        web.dataTask(with: url) { [weak self, queue] data, answer, error in queue.async { [weak self] in
            guard let reply = answer as? HTTPURLResponse, let data else { self?.call("failed", id, error?.localizedDescription ?? "no answer"); return }
            let what = String(data: data, encoding: .utf8) as Any? ?? [UInt8](data) // words, or the numbers in it when it isn't words, as Cape Moreton's wind isn't
            self?.call("answered", id, reply.statusCode, what, reply.value(forHTTPHeaderField: "Retry-After") ?? "")
        } }.resume()
    }

    /// Where the last good copy of each feed is kept. iOS may clear it when it's short of space. On a Mac every app shares the one place, so there it gets a folder of its own.
    private static let shelf: URL = {
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        #if os(macOS)
        let own = caches.appendingPathComponent(Bundle.main.bundleIdentifier ?? "WallyWeather").appendingPathComponent("feeds")
        try? FileManager.default.createDirectory(at: own, withIntermediateDirectories: true); return own
        #else
        return caches
        #endif
    }()
}
