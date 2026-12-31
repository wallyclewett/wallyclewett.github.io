import SwiftUI
import WatchKit

@main struct WallyApp: App {
    @WKApplicationDelegateAdaptor(Keeper.self) private var keeper
    var body: some Scene { WindowGroup { Main(model: keeper.model, run: keeper.run) } }
}

/// Keeps the news coming, so the complications can be trusted. While the app is open it asks for what's due, every minute. While it's shut it lives by bookings (see Post.swift). Apple lets an app with a complication on your watch face have four things an hour, so there's a look just after each of the airport's reports.
@MainActor final class Keeper: NSObject, WKApplicationDelegate {
    let model = Model()
    private lazy var post = Post { [weak self] in Task { await self?.arrived() } }
    /// What the watch has woken the app for, and is waiting to hear is done. It allows about 15 seconds, and 4 of its processor's.
    private var woken: Set<WKRefreshBackgroundTask> = [], reading: Task<Bool, Never>?, booking: Task<Void, Never>?

    func applicationDidFinishLaunching() { _ = post } // to hear what came while it was shut

    /// While the app is open.
    func run() async {
        await model.begin(); await book()
        while !Task.isCancelled {
            await read() // what was booked goes first, so it can't take the place of anything newer
            if await model.ask() { await book() }
            try? await Task.sleep(nanoseconds: 60_000_000_000)
        }
    }

    func handle(_ tasks: Set<WKRefreshBackgroundTask>) {
        for task in tasks {
            if let shot = task as? WKSnapshotRefreshBackgroundTask { shot.setTaskCompleted(restoredDefaultState: true, estimatedSnapshotExpiration: .distantFuture, userInfo: nil); continue }
            woken.insert(task); task.expirationHandler = { [weak self, weak task] in Task { @MainActor in if let task { self?.done(task) } } }
            Task {
                switch task {
                case is WKURLSessionRefreshBackgroundTask: // something that was booked has come. If the rest is slow, this goes without it
                    await pause(); if woken.contains(task) { await read() }
                case is WKApplicationRefreshBackgroundTask: // it's 20 minutes after something was due. If none of it has come, the watch may only be running late, so the next look is booked beside it
                    await pause(); if await !read() { await book() }
                default: break
                }
                done(task)
            }
        }
    }
    /// Long enough to hear about whatever has already come, if the watch has only just started the app.
    private func pause() async { try? await Task.sleep(nanoseconds: 3_000_000_000) }
    private func arrived() async { let these = woken; await read(); these.forEach(done) }
    private func done(_ task: WKRefreshBackgroundTask) { if woken.remove(task) != nil { task.setTaskCompletedWithSnapshot(false) } }

    /// Reads what has come, and books the next lot before it draws anything, in case that takes longer than the watch allows. One at a time, so nothing's called done before it has been drawn. It says whether anything had come.
    @discardableResult private func read() async -> Bool {
        let woke = Work(), last = reading
        let this: Task<Bool, Never> = Task {
            _ = await last?.value; let all = await post.take(); if all.isEmpty { return false }
            await model.brain.read(all); await book()
            switch WKApplication.shared().applicationState { case .active: await model.show(); case .background: await model.hurry(since: woke); default: await model.show(since: woke) } // with your wrist down the screen's still there, but the watch is as strict
            return true
        }
        reading = this; return await this.value
    }

    /// Books the next look, and asks to be woken 20 minutes after it, to see that it came. Each of those takes the place of the last, so if all goes well it never happens.
    private func book() async {
        guard !Brain.pretending else { return }
        let last = booking, this = Task {
            await last?.value; let next: Double? = await model.brain.ask("next"); var date = next.map { Date(timeIntervalSince1970: $0) } ?? .now // if it can't say, it still gets another go
            if let sooner = await post.booked(before: date) { date = sooner } // a late one landed just before the next was due, so that one stays
            else if let next, let feeds: [[String]] = await model.brain.ask("wanted", next) { await post.book(feeds, for: date) }
            check(after: date)
        }
        booking = this; await this.value
    }
    private func check(after date: Date) { WKApplication.shared().scheduleBackgroundRefresh(withPreferredDate: date + 20 * 60, userInfo: nil) { _ in } }
}
