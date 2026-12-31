import Foundation

/// Fetches the news while the app is shut. A shut app can't use the internet: it books things ahead of time, the watch gets them when it suits, and wakes the app once they've come. What to book, and for when, is up to brain/post.js.
/// https://developer.apple.com/documentation/clockkit/keeping-your-complications-up-to-date
/// There are two sessions, and the looks take turns. The watch may only wake the app once a session has nothing left to fetch, so the next look can't go in with one that's still on its way. And a look that's running late has until the next one's in to turn up, half an hour or so.
final class Post: NSObject, URLSessionDownloadDelegate, @unchecked Sendable { // what changes in it only does so on `line`
    private let arrived: @Sendable () -> Void, line = OperationQueue()
    private var webs: [URLSession] = [], landed: [(due: Date, it: Brain.Landed)] = [], bodies: [URLSessionTask: Data] = [:]

    /// It says so once everything that's due has come, or given up. Making a `Post` is enough to hear about what came while the app wasn't even running.
    init(arrived: @escaping @Sendable () -> Void) {
        self.arrived = arrived; super.init(); line.maxConcurrentOperationCount = 1
        webs = ["news", "more news"].map { name in
            let how = URLSessionConfiguration.background(withIdentifier: name)
            how.requestCachePolicy = .reloadIgnoringLocalCacheData
            how.timeoutIntervalForResource = 3 * 3600 // by then it's better to start again
            return URLSession(configuration: how, delegate: self, delegateQueue: line)
        }
    }

    /// When the next look is, if it's booked already and comes before this.
    func booked(before date: Date) async -> Date? { (await left(in: webs[0]) + left(in: webs[1])).map(\.due).filter { $0 > .now && $0 < date }.min() }
    /// Books a look: feeds, as [name, address], for a time. It takes the place of one that isn't due yet. Otherwise it goes in the session that's free, or has been waiting longer.
    func book(_ feeds: [[String]], for date: Date) async {
        let waiting = [await left(in: webs[0]), await left(in: webs[1])], newest = waiting.map { $0.map(\.due).max() ?? .distantPast }
        let n = newest.firstIndex { $0 > .now } ?? (newest[0] <= newest[1] ? 0 : 1)
        waiting[n].forEach { $0.cancel() }
        for feed in feeds where feed.count == 2 {
            guard let url = URL(string: feed[1]) else { continue }
            let task = webs[n].downloadTask(with: url)
            task.taskDescription = "\(feed[0]) \(Int(date.timeIntervalSince1970))"; task.earliestBeginDate = date; task.countOfBytesClientExpectsToReceive = 40_000; task.resume()
        }
    }
    private func left(in web: URLSession) async -> [URLSessionTask] { await withCheckedContinuation { done in web.getAllTasks { done.resume(returning: $0.filter(\.pending)) } } }
    /// What has come since the last time, in the order it was booked for. Anything else is still on its way.
    func take() async -> [Brain.Landed] { await withCheckedContinuation { done in line.addOperation { [self] in done.resume(returning: landed.sorted { $0.due < $1.due }.map(\.it)); landed = [] } } }

    func urlSession(_ session: URLSession, downloadTask task: URLSessionDownloadTask, didFinishDownloadingTo file: URL) { bodies[task] = try? Data(contentsOf: file) } // the file goes after this
    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        let body = bodies.removeValue(forKey: task) ?? Data(), answer = error == nil ? task.response as? HTTPURLResponse : nil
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
