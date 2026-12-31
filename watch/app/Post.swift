import Foundation

/// Fetches the news while the app is shut. A shut app can't use the internet: it books things ahead of time, the watch gets them when it suits, and wakes the app once they've come. What to book, and for when, is up to brain/post.js.
/// https://developer.apple.com/documentation/clockkit/keeping-your-complications-up-to-date
final class Post: NSObject, URLSessionDownloadDelegate, @unchecked Sendable { // what changes in it only does so on the session's own queue
    private let arrived: @Sendable () -> Void
    private var web: URLSession!, landed: [Brain.Landed] = [], bodies: [Int: Data] = [:]

    /// It says so once everything that's due has come, or given up. Making a `Post` is enough to hear about what came while the app wasn't even running.
    init(how: URLSessionConfiguration = .background(withIdentifier: "news"), arrived: @escaping @Sendable () -> Void) {
        self.arrived = arrived; super.init()
        how.requestCachePolicy = .reloadIgnoringLocalCacheData
        how.timeoutIntervalForResource = 3 * 3600 // by then it's better to start again
        web = URLSession(configuration: how, delegate: self, delegateQueue: nil)
    }

    /// Books feeds for a time, as [name, address], in place of whatever was booked before. Anything that was due in the last quarter hour may only be slow, so that can still come.
    func book(_ feeds: [[String]], for date: Date) async {
        await withCheckedContinuation { done in
            web.getAllTasks { [self] old in
                let slow = old.filter { $0.pending && (-900...0).contains($0.due.timeIntervalSinceNow) }
                old.filter { !slow.contains($0) }.forEach { $0.cancel() }
                for feed in feeds where feed.count == 2 && !slow.contains(where: { $0.taskDescription == feed[0] }) {
                    guard let url = URL(string: feed[1]) else { continue }
                    let task = web.downloadTask(with: url)
                    task.taskDescription = feed[0]; task.earliestBeginDate = date; task.countOfBytesClientExpectsToReceive = 40_000; task.resume()
                }
                done.resume()
            }
        }
    }
    /// When what's still to come was booked for, or nothing if there isn't any.
    func waiting() async -> Date? { await withCheckedContinuation { done in web.getAllTasks { left in done.resume(returning: left.filter(\.pending).map(\.due).min()) } } }
    /// What has come since the last time. Anything else is still on its way.
    func take() async -> [Brain.Landed] { await withCheckedContinuation { done in web.getAllTasks { [self] _ in done.resume(returning: landed); landed = [] } } }

    func urlSession(_ session: URLSession, downloadTask task: URLSessionDownloadTask, didFinishDownloadingTo file: URL) { bodies[task.taskIdentifier] = try? Data(contentsOf: file) } // the file goes after this
    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        let body = bodies.removeValue(forKey: task.taskIdentifier) ?? Data(), answer = error == nil ? task.response as? HTTPURLResponse : nil
        if (error as? URLError)?.code == .cancelled { return } // something else was booked in its place
        landed.append(Brain.Landed(feed: task.taskDescription ?? "", status: answer?.statusCode ?? 0, body: body, retry: answer?.value(forHTTPHeaderField: "Retry-After") ?? ""))
        session.getAllTasks { [self] left in
            if !landed.isEmpty, !left.contains(where: { $0.pending && $0.due <= .now && $0.taskIdentifier != task.taskIdentifier }) { arrived() }
        }
    }
}

private extension URLSessionTask {
    var pending: Bool { state == .running || state == .suspended }
    var due: Date { earliestBeginDate ?? .distantPast }
}
