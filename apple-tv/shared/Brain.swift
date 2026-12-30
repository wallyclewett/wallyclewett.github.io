import Foundation
import JavaScriptCore
import Network
import QuartzCore
import os

/// Runs the app's brain, which is the page's own sums in JavaScript (see brain/main.js), on a queue of its own.
/// It gives them what a browser would: the internet, a clock, and somewhere to keep things. It also does the radar's heavy sums for them (see Rain.swift).
final class Brain {
    private let queue = DispatchQueue(label: "brain", qos: .userInitiated, autoreleaseFrequency: .workItem), log = Logger(subsystem: "io.github.wallyclewett.wallyweather", category: "brain")
    private let reader = JSONDecoder(), shown: (News) -> Void, painted: (String, CGImage?) -> Void
    private var context: JSContext?, ready: (() -> Void)?
    private lazy var monitor = NWPathMonitor()
    private let web: URLSession = {
        let how = URLSessionConfiguration.default
        how.requestCachePolicy = .reloadRevalidatingCacheData
        how.timeoutIntervalForRequest = 20; how.timeoutIntervalForResource = 20
        return URLSession(configuration: how)
    }()

    /// `shown` gets whatever has changed on the screen. `painted` gets each of the radar's pictures, by name, ahead of anything that shows it, and nothing when they're all done with. Both are on the main queue.
    init(painted: @escaping (String, CGImage?) -> Void = { _, _ in }, shown: @escaping (News) -> Void = { _ in }) { self.painted = painted; self.shown = shown }

    /// `day` is the one to start on, if a picture on the home screen has asked for it. The same goes for `wake`. With `still`, nothing plays until it's asked to.
    func start(_ day: String?, still: Bool) {
        queue.async { [self] in
            begin("start", day ?? "", still)
            monitor.pathUpdateHandler = { [weak self] in self?.call("online", $0.status != .unsatisfied) } // it answers on the brain's queue
            monitor.start(queue: queue)
        }
    }
    private func begin(_ first: String, _ more: Any...) {
        let file = Bundle.carried("brain.txt")
        guard let context = JSContext(), let code = try? String(contentsOf: file, encoding: .utf8) else { return log.fault("The brain is missing") }
        self.context = context
        context.exceptionHandler = { [log] _, error in log.error("\(error?.toString() ?? "", privacy: .public) \(error?.objectForKeyedSubscript("stack")?.toString() ?? "", privacy: .public)") }
        lend(to: context)
        context.evaluateScript(code, withSourceURL: file)
        call(first, more)
    }

    /* What the app tells the brain: see the foot of brain/main.js. */
    func wake(_ day: String?) { tell("wake", day ?? "") }
    func home() { tell("home") }
    func calm(_ still: Bool) { tell("calm", still) }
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
                ready = nil
                let banners: [Banner] = autoreleasepool {
                    defer { context = nil; web.invalidateAndCancel() }
                    let text = call("banner", Double(size.width), Double(size.height))?.toString() ?? ""
                    do { return try reader.decode([Banner].self, from: Data(text.utf8)) } catch { log.error("No pictures: \(String(describing: error), privacy: .public)"); return [] }
                }
                queue.asyncAfter(deadline: .now() + 0.3) { done(banners) } // the memory takes a moment to come back
            }
            begin("gather")
            queue.asyncAfter(deadline: .now() + patience) { self.ready?() }
        }
    }

    /* What the brain asks of the app: `tv`, in brain/host.js. */
    private func lend(to context: JSContext) {
        let ask: @convention(block) (Int, String) -> Void = { [weak self] id, address in self?.ask(id, address) { data in String(data: data, encoding: .utf8).map(Answer.words) ?? .bytes([UInt8](data)) } }
        let picture: @convention(block) (Int, String) -> Void = { [weak self] id, address in self?.ask(id, address) { data in Rain.read(square: data).map(Answer.bytes) } }
        let track: @convention(block) (JSValue) -> JSValue? = { list in
            guard let context = list.context, let count = list.forProperty("length")?.toInt32(), let out = JSValue(newObjectIn: context) else { return nil }
            let found = Rain.track((0..<Int(count)).compactMap { list.atIndex($0)?.bytes })
            out.setObject(JSValue.bytes(found.dots, in: context), forKeyedSubscript: "d" as NSString)
            out.setObject(found.go.map { ["x": $0.x, "y": $0.y, "sure": $0.sure] as Any } ?? NSNull(), forKeyedSubscript: "go" as NSString)
            return out
        }
        let paint: @convention(block) (String, JSValue, JSValue, Int, Int, Int, Int) -> Bool = { [weak self] name, shot, before, west, north, w, h in
            guard let dots = shot.bytes, let paint = Rain.paint(dots, before.bytes, west: west, north: north, w: w, h: h), let picture = Rain.picture(paint, w) else { return false }
            DispatchQueue.main.async { self?.painted(name, picture) }
            return true
        }
        let wipe: @convention(block) () -> Void = { [weak self] in DispatchQueue.main.async { self?.painted("", nil) } }
        let beat: @convention(block) () -> Double = { CACurrentMediaTime() }
        let wait: @convention(block) (Int, Double) -> Void = { [weak self] id, ms in self?.queue.asyncAfter(wallDeadline: .now() + ms / 1000) { [weak self] in self?.call("rang", id) } }
        let file: @convention(block) (String) -> String? = { try? String(contentsOf: Bundle.carried($0), encoding: .utf8) } // the tide tables
        let keep: @convention(block) (String, String) -> Void = { name, text in try? Data(text.utf8).write(to: Self.shelf.appendingPathComponent("\(name).json"), options: .atomic) }
        let kept: @convention(block) (String) -> String? = { try? String(contentsOf: Self.shelf.appendingPathComponent("\($0).json"), encoding: .utf8) }
        let save: @convention(block) (String, String) -> Void = { Self.drawer.set($1, forKey: "wally-\($0)") }
        let saved: @convention(block) (String) -> String? = { Self.drawer.string(forKey: "wally-\($0)") }
        let measure: @convention(block) (String, Double, Int, String) -> Double = { Double(Words.width($0, size: $1, weight: $2, face: $3)) }
        let note: @convention(block) (String) -> Void = { [log] in log.notice("\($0, privacy: .public)") }
        let show: @convention(block) (String) -> Void = { [weak self] in self?.show($0) }
        let gathered: @convention(block) () -> Void = { [weak self] in self?.queue.async { [weak self] in self?.ready?() } } // for `banners`
        guard let tv = JSValue(newObjectIn: context) else { return }
        tv.setObject(ask, forKeyedSubscript: "ask" as NSString); tv.setObject(wait, forKeyedSubscript: "wait" as NSString)
        tv.setObject(file, forKeyedSubscript: "file" as NSString); tv.setObject(keep, forKeyedSubscript: "keep" as NSString); tv.setObject(kept, forKeyedSubscript: "kept" as NSString)
        tv.setObject(measure, forKeyedSubscript: "measure" as NSString); tv.setObject(note, forKeyedSubscript: "log" as NSString); tv.setObject(show, forKeyedSubscript: "show" as NSString)
        tv.setObject(gathered, forKeyedSubscript: "gathered" as NSString); tv.setObject(save, forKeyedSubscript: "save" as NSString); tv.setObject(saved, forKeyedSubscript: "saved" as NSString)
        tv.setObject(picture, forKeyedSubscript: "picture" as NSString); tv.setObject(track, forKeyedSubscript: "track" as NSString); tv.setObject(paint, forKeyedSubscript: "paint" as NSString)
        tv.setObject(wipe, forKeyedSubscript: "wipe" as NSString); tv.setObject(beat, forKeyedSubscript: "beat" as NSString)
        context.setObject(tv, forKeyedSubscript: "tv" as NSString)
        #if DEBUG
        // For tests: a script that can set the clock, or answer in place of the internet. See tests/.
        if let path = UserDefaults.standard.string(forKey: "WallyPrelude"), let text = try? String(contentsOfFile: path, encoding: .utf8) { context.evaluateScript(text) }
        #endif
    }

    private enum Answer { case words(String), bytes([UInt8]) }
    /// Fetches something. `reading` makes sense of it, out of the brain's way.
    private func ask(_ id: Int, _ address: String, _ reading: @escaping (Data) -> Answer?) {
        guard let url = URL(string: address) else { call("failed", id, "a bad address"); return }
        web.dataTask(with: url) { [queue] data, answer, error in
            let reply = answer as? HTTPURLResponse, right = 200..<300 ~= reply?.statusCode ?? 0, body = right ? data.flatMap(reading) : .words("")
            queue.async { [weak self] in
                guard let self, let context = self.context else { return }
                guard let reply, let body else { self.call("failed", id, error?.localizedDescription ?? (reply == nil ? "no answer" : "unreadable")); return }
                let what: Any
                switch body {
                case .words(let text): what = text
                case .bytes(let list): what = JSValue.bytes(list, in: context) as Any
                }
                self.call("answered", id, reply.statusCode, what, reply.value(forHTTPHeaderField: "Retry-After") ?? "")
            }
        }.resume()
    }

    private func show(_ text: String) {
        do { let news = try reader.decode(News.self, from: Data(text.utf8)); DispatchQueue.main.async { self.shown(news) } }
        catch { log.error("Unreadable: \(String(describing: error), privacy: .public)") }
    }

    /// Where the last good copy of each feed is kept. The Apple TV may clear it when it's short of space.
    private static let shelf: URL = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    /// Where what you've switched off is kept, for good. The home screen's pictures can only see it if the app was signed with the group in config/Group.entitlements. Without that each part has a drawer of its own, and they show everything.
    private static let drawer: UserDefaults = {
        let group = "group.io.github.wallyclewett.wallyweather"
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group).flatMap { _ in UserDefaults(suiteName: group) } ?? .standard
    }()
}

private extension JSValue {
    /// What's in a Uint8Array, or nothing if this isn't one.
    var bytes: [UInt8]? {
        guard let context = context?.jsGlobalContextRef, let me = jsValueRef, JSValueGetTypedArrayType(context, me, nil) == kJSTypedArrayTypeUint8Array, let start = JSObjectGetTypedArrayBytesPtr(context, me, nil) else { return nil }
        return [UInt8](UnsafeRawBufferPointer(start: start + JSObjectGetTypedArrayByteOffset(context, me, nil), count: JSObjectGetTypedArrayByteLength(context, me, nil)))
    }
    /// A Uint8Array.
    static func bytes(_ list: [UInt8], in context: JSContext) -> JSValue? {
        let room = UnsafeMutableRawPointer.allocate(byteCount: max(list.count, 1), alignment: 16)
        list.withUnsafeBytes { if let from = $0.baseAddress { room.copyMemory(from: from, byteCount: $0.count) } }
        let me = JSObjectMakeTypedArrayWithBytesNoCopy(context.jsGlobalContextRef, kJSTypedArrayTypeUint8Array, room, list.count, { room, _ in room?.deallocate() }, nil, nil)
        return me.flatMap { JSValue(jsValueRef: $0, in: context) }
    }
}
