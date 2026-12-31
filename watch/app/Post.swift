import Foundation

/// Fetches the news while the app is shut. A shut app can't use the internet: it books things ahead of time, the watch gets them when it suits, and wakes the app once they've come. What to book, and for when, is up to brain/post.js.
/// https://developer.apple.com/documentation/clockkit/keeping-your-complications-up-to-date
final class Post: NSObject, URLSessionDownloadDelegate, @unchecked Sendable { // what changes in it only does so on the session's own queue
    private let arrived: @Sendable () -> Void
    private var web: URLSession!, landed: [(due: Date, it: Brain.Landed)] = [], bodies: [Int: Data] = [:]

    /// It says so once everything that's due has come, or given up. Making a `Post` is enough to hear about what came while the app wasn't even running.
    init(how: URLSessionConfiguration = .background(withIdentifier: "news"), arrived: @escaping @Sendable () -> Void) {
        self.arrived = arrived; super.init()
        how.requestCachePolicy = .reloadIgnoringLocalCacheData
        how.timeoutIntervalForResource = 3 * 3600 // by then it's better to start again
        web = URLSession(configuration: how, delegate: self, delegateQueue: nil)
    }

    /// Books feeds for a time, as [name, address], in place of whatever was booked before. Anything that's late, but by less than `patience` seconds, may only be slow, so that can still come too.
    func book(_ feeds: [[String]], for date: Date, patience: Double) async {
        await withCheckedContinuation { done in
            web.getAllTasks { [self] old in
                let slow = old.filter { $0.pending && (-patience...0).contains($0.due.timeIntervalSinceNow) }
                old.filter { !slow.contains($0) }.forEach { $0.cancel() }
                for feed in feeds where feed.count == 2 {
                    guard let url = URL(string: feed[1]) else { continue }
                    let task = web.downloadTask(with: url)
                    task.taskDescription = "\(feed[0]) \(Int(date.timeIntervalSince1970))"; task.earliestBeginDate = date; task.countOfBytesClientExpectsToReceive = 40_000; task.resume()
                }
                done.resume()
            }
        }
    }
    /// What has come since the last time, in the order it was booked for. Anything else is still on its way.
    func take() async -> [Brain.Landed] { await withCheckedContinuation { done in web.getAllTasks { [self] _ in done.resume(returning: landed.sorted { $0.due < $1.due }.map(\.it)); landed = [] } } }

    func urlSession(_ session: URLSession, downloadTask task: URLSessionDownloadTask, didFinishDownloadingTo file: URL) { bodies[task.taskIdentifier] = try? Data(contentsOf: file) } // the file goes after this
    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        let body = bodies.removeValue(forKey: task.taskIdentifier) ?? Data(), answer = error == nil ? task.response as? HTTPURLResponse : nil
        if (error as? URLError)?.code == .cancelled { return } // something else was booked in its place
        landed.append((task.due, Brain.Landed(feed: task.feed, status: answer?.statusCode ?? 0, body: body, retry: answer?.value(forHTTPHeaderField: "Retry-After") ?? "")))
        session.getAllTasks { [self] left in
            if !landed.isEmpty, !left.contains(where: { $0.pending && $0.due <= .now && $0.taskIdentifier != task.taskIdentifier }) { arrived() }
        }
    }
}

private extension URLSessionTask {
    var pending: Bool { state == .running || state == .suspended }
    // The feed it's for, and when it's due, are written on it. The watch gives that back when it starts the app afresh, and Apple doesn't say it gives back `earliestBeginDate`.
    private var note: [Substring] { (taskDescription ?? "").split(separator: " ") }
    var feed: String { String(note.first ?? "") }
    var due: Date { note.last.flatMap { Double($0) }.map { Date(timeIntervalSince1970: $0) } ?? .distantPast }
}
