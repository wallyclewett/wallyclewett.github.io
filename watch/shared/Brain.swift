import Foundation
import os

/// Runs the watch's brain, which is the page's own sums in JavaScript (see brain/main.js), in the small engine in engine/, on a queue of its own.
/// It gives them what a browser would: the internet, a clock, and somewhere to keep things.
final class Brain: @unchecked Sendable { // everything in it is only touched on the queue
    private let queue = DispatchQueue(label: "brain", qos: .userInitiated, autoreleaseFrequency: .workItem), log = Logger(subsystem: "io.github.wallyclewett.wallyweather", category: "brain")
    private var wally: OpaquePointer?, waiting: [Int: CheckedContinuation<Void, Never>] = [:], turn = 0, busy = false
    private let web: URLSession = {
        let how = URLSessionConfiguration.default
        how.requestCachePolicy = .reloadRevalidatingCacheData
        how.timeoutIntervalForRequest = 20; how.timeoutIntervalForResource = 20
        return URLSession(configuration: how)
    }()
    deinit { web.invalidateAndCancel(); wally_close(wally) }

    /// Asks for every feed that's due, and comes back once they've all answered, or after `patience` seconds with whatever has come.
    func gather(patience: TimeInterval) async {
        await withCheckedContinuation { done in
            queue.async { [self] in
                turn += 1; let mine = turn; waiting[mine] = done
                queue.asyncAfter(deadline: .now() + patience) { [weak self] in self?.waiting.removeValue(forKey: mine)?.resume() }
                if !busy { busy = true; call("gather"); if wally == nil { gathered() } }
            }
        }
    }
    private func gathered() { busy = false; let all = waiting; waiting = [:]; all.values.forEach { $0.resume() } }

    /// One of the feeds that was booked while the app was shut. A status of 0 is one that never made it.
    struct Landed: Sendable { let feed: String, status: Int, body: Data, retry: String }
    /// Has the brain read what was booked, now that it has come.
    func read(_ all: [Landed]) async {
        await withCheckedContinuation { done in
            queue.async { [self] in
                if let wally = open() { for it in all { Brain.lend(it.body) { wally_landed(wally, it.feed, Int32(it.status), $0, it.body.count, $1, it.retry) } }; call("read") }
                done.resume()
            }
        }
    }
    private static func lend(_ body: Data, to use: (UnsafePointer<CChar>?, Int32) -> Void) { let packed: Int32 = String(data: body, encoding: .utf8) == nil ? 1 : 0; body.withUnsafeBytes { use($0.bindMemory(to: CChar.self).baseAddress, packed) } }

    /// What the brain says to one of the questions at the foot of brain/main.js, as JSON.
    func say(_ name: String, _ things: Any?...) async -> Data? { await withCheckedContinuation { done in queue.async { [self] in done.resume(returning: call(name, things)) } } }
    func ask<Answer: Decodable>(_ name: String, _ things: Any?...) async -> Answer? {
        await withCheckedContinuation { done in
            queue.async { [self] in
                guard let data = call(name, things) else { return done.resume(returning: nil) }
                do { done.resume(returning: try JSONDecoder().decode(Answer.self, from: data)) } catch { log.error("Unreadable: \(String(describing: error), privacy: .public)"); done.resume(returning: nil) }
            }
        }
    }

    @discardableResult private func call(_ name: String, _ things: [Any?] = []) -> Data? {
        guard let wally = open(), let list = try? JSONSerialization.data(withJSONObject: things.map { $0 ?? NSNull() }), let out = wally_call(wally, name, String(decoding: list, as: UTF8.self)) else { return nil }
        return Data(bytesNoCopy: out, count: strlen(out), deallocator: .free)
    }

    /// For tests: whether there's a script to run first, which can set the clock and answer in place of the internet. See tests/.
    static var pretending: Bool {
        #if DEBUG
        UserDefaults.standard.string(forKey: "WallyPrelude") != nil
        #else
        false
        #endif
    }

    /// Starts it, the first time it's wanted. The watch hands out memory sparingly, and the brain needs about 6 MB, so 12 is plenty.
    private func open() -> OpaquePointer? {
        if let wally { return wally }
        guard var code = try? String(contentsOf: Shelf.carried("brain.txt"), encoding: .utf8) else { log.fault("The brain is missing"); return nil }
        #if DEBUG
        if let path = UserDefaults.standard.string(forKey: "WallyPrelude"), let day = try? String(contentsOfFile: path, encoding: .utf8) { code = "\(day)\n\(code)" }
        #endif
        // What the brain asks of the app: `tv`, in ../apple-tv/brain/host.js.
        let host = WallyHost(
            me: Unmanaged.passUnretained(self).toOpaque(),
            ask: { me, id, address in Brain.at(me).fetch(Int(id), String(cString: address!)) },
            wait: { me, id, ms in let it = Brain.at(me); it.queue.asyncAfter(wallDeadline: .now() + ms / 1000) { [weak it] in it?.call("rang", [Int(id)]) } },
            file: { _, name in (try? String(contentsOf: Shelf.carried(String(cString: name!)), encoding: .utf8)).flatMap { strdup($0) } }, // the tide tables
            kept: { _, name in Shelf.read(String(cString: name!)).flatMap { strdup(String(decoding: $0, as: UTF8.self)) } },
            keep: { _, name, text in Shelf.write(Data(bytes: text!, count: strlen(text!)), String(cString: name!)) },
            saved: { _, name in Shelf.drawer.string(forKey: "wally-\(String(cString: name!))").flatMap { strdup($0) } },
            save: { _, name, text in Shelf.drawer.set(String(cString: text!), forKey: "wally-\(String(cString: name!))") },
            measure: { _, words, size, weight, _ in Double(Lettering.width(String(cString: words!), weight: Int(weight))) * size },
            note: { me, text in let words = String(cString: text!); Brain.at(me).log.notice("\(words, privacy: .public)") },
            gathered: { me in Brain.at(me).gathered() })
        wally = code.withCString { wally_open(host, $0, strlen($0), 12 << 20) }
        return wally
    }
    private static func at(_ me: UnsafeMutableRawPointer?) -> Brain { Unmanaged<Brain>.fromOpaque(me!).takeUnretainedValue() }

    private func fetch(_ id: Int, _ address: String) {
        guard let url = URL(string: address) else { return queue.async { self.call("failed", [id, "a bad address"]) } }
        web.dataTask(with: url) { [weak self, queue] data, answer, error in
            queue.async { [weak self] in
                guard let self, let wally = self.wally else { return }
                guard let answer = answer as? HTTPURLResponse, let data else { self.call("failed", [id, error?.localizedDescription ?? "no answer"]); return }
                Brain.lend(data) { wally_answered(wally, Int32(id), Int32(answer.statusCode), $0, data.count, $1, answer.value(forHTTPHeaderField: "Retry-After") ?? "") }
            }
        }.resume()
    }
}
