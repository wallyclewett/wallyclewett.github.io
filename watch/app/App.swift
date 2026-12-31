import SwiftUI
import WatchKit

@main struct WallyApp: App {
    @WKApplicationDelegateAdaptor(Keeper.self) private var keeper
    var body: some Scene { WindowGroup { Main(model: keeper.model) } }
}

/// Keeps the complications fresh while the app is shut. The watch allows an app with one on your face about four looks an hour, so this asks for two: just after each of the airport's reports comes in.
@MainActor final class Keeper: NSObject, WKApplicationDelegate {
    let model = Model()

    func applicationDidFinishLaunching() { Task { await plan() } }

    func handle(_ tasks: Set<WKRefreshBackgroundTask>) {
        for task in tasks {
            switch task {
            case let look as WKApplicationRefreshBackgroundTask:
                var open = true; let finish = { if open { open = false; look.setTaskCompletedWithSnapshot(false) } }
                look.expirationHandler = finish
                Task { await plan(); await model.update(patience: 8); finish() } // the next look first, so one that goes wrong isn't the last. The watch allows a few seconds
            case let shot as WKSnapshotRefreshBackgroundTask: shot.setTaskCompleted(restoredDefaultState: true, estimatedSnapshotExpiration: .distantFuture, userInfo: nil)
            default: task.setTaskCompletedWithSnapshot(false)
            }
        }
    }
    private func plan() async {
        let next: Double? = await model.brain.ask("next")
        WKApplication.shared().scheduleBackgroundRefresh(withPreferredDate: Date(timeIntervalSince1970: next ?? Date.now.timeIntervalSince1970 + 30 * 60), userInfo: nil) { _ in }
    }
}
