import SwiftUI
import WatchKit

@main struct WallyApp: App {
    @WKApplicationDelegateAdaptor(Keeper.self) private var keeper
    var body: some Scene { WindowGroup { Main(model: keeper.model, run: keeper.run) } }
}

/// Keeps the news coming, so the complications can be trusted. While the app is open it asks for what's due, every minute. While it's shut it lives by bookings (see Post.swift). Apple lets an app with a complication on your watch face have four things an hour, so there's a look just after each of the airport's reports.
@MainActor final class Keeper: NSObject, WKApplicationDelegate {
    let model = Model()
    private lazy var post = Post { [weak self] in Task { await self?.read() } }
    /// What the watch has woken the app for, and is waiting to hear is done. It allows about 15 seconds, and 4 of its processor's.
    private var woken: [WKRefreshBackgroundTask] = []
    private var open = 0, reading = 0

    func applicationDidFinishLaunching() { _ = post } // to hear what came while it was shut

    /// While the app is open.
    func run() async {
        open += 1; defer { open -= 1 }
        await model.begin(); await book()
        while !Task.isCancelled {
            if await model.ask() { await book() }
            try? await Task.sleep(nanoseconds: 60_000_000_000)
        }
    }

    func handle(_ tasks: Set<WKRefreshBackgroundTask>) {
        for task in tasks {
            switch task {
            case is WKURLSessionRefreshBackgroundTask: // something that was booked has come. If the rest is slow, `read` goes without it
                woken.append(task); task.expirationHandler = { [weak self] in Task { @MainActor in self?.done() } }
                Task { try? await Task.sleep(nanoseconds: 3_000_000_000); await read() }
            case is WKApplicationRefreshBackgroundTask: // it hasn't come, 20 minutes on. After an hour, book it again
                Task {
                    if let due = await post.waiting(), due.timeIntervalSinceNow > -3600 { check(after: .now) } else { await book() }
                    task.setTaskCompletedWithSnapshot(false)
                }
            case let shot as WKSnapshotRefreshBackgroundTask: shot.setTaskCompleted(restoredDefaultState: true, estimatedSnapshotExpiration: .distantFuture, userInfo: nil)
            default: task.setTaskCompletedWithSnapshot(false)
            }
        }
    }
    private func done() { woken.forEach { $0.setTaskCompletedWithSnapshot(false) }; woken = [] }

    /// Reads what has come, and books the next lot before it draws anything, in case that takes longer than the watch allows.
    private func read() async {
        reading += 1; defer { reading -= 1; if reading == 0 { done() } }
        let woke = Work(), all = await post.take(); guard !all.isEmpty else { return }
        await model.brain.read(all); await book()
        if open > 0 { await model.show() } else { await model.hurry(since: woke) }
    }

    /// Books the next look, and asks to be woken 20 minutes after it, to see that it came. Each of those takes the place of the last, so if all goes well it never happens.
    private func book() async {
        guard !Brain.pretending, let next: Double = await model.brain.ask("next"), let feeds: [[String]] = await model.brain.ask("wanted", next) else { return }
        let date = Date(timeIntervalSince1970: next); await post.book(feeds, for: date); check(after: date)
    }
    private func check(after date: Date) { WKApplication.shared().scheduleBackgroundRefresh(withPreferredDate: date + 20 * 60, userInfo: nil) { _ in } }
}
