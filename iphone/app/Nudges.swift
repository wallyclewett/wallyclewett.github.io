import BackgroundTasks
import UIKit
import UserNotifications

/// A word ahead of time when something you've asked about is going to be good, and a good morning if you've asked for one. The page works out what to say and when (wallyweather/nudge.js), and iOS says it, even with the app shut.
/// Now and then iOS also lets the app look again by itself, so what's waiting to be said keeps up with the forecast. When that happens is up to iOS.
@MainActor final class Nudges: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Nudges()
    /// Tells the page whether it's allowed to, and what has been said.
    var tell: (String) -> Void = { _ in }
    /// Opens whatever a nudge was about. One that's pressed while the app is still opening waits for this.
    var go: ((String) -> Void)? { didSet { if let place = pressed, let go { pressed = nil; go(place) } } }

    private struct Nudge: Decodable { let at: Double, about: [String], title, body, go: String, quiet: Bool?; var name: String { about.joined(separator: ", ") } }
    private struct News: Decodable { let list: [Nudge], made, now: Double } // when the forecast came, and the time by the clock that worked this out
    private struct Word: Encodable { let may: String, told: [String: Double], can = ["morning", "where"] } // what this app knows how to do, so the page only offers that
    private let centre = UNUserNotificationCenter.current(), drawer = UserDefaults.standard, look = "io.github.wallyclewett.wallyweather.look"
    private var may = "ask", changed = false, waiting = Set<String>(), pressed: String?
    /// When each thing was said, or will be.
    private var told: [String: Double] {
        get { drawer.string(forKey: "wally-told").flatMap { try? JSONDecoder().decode([String: Double].self, from: Data($0.utf8)) } ?? [:] }
        set { drawer.set((try? JSONEncoder().encode(newValue)).flatMap { String(data: $0, encoding: .utf8) }, forKey: "wally-told") }
    }

    /// Before the app has finished opening. Any later and iOS won't pass on a nudge that was pressed, or let the app look again.
    func start() {
        centre.delegate = self
        BGTaskScheduler.shared.register(forTaskWithIdentifier: look, using: .main) { self.again($0) }
        #if DEBUG
        if drawer.bool(forKey: "WallyFresh") { for name in ["told", "made"] { drawer.removeObject(forKey: "wally-\(name)") } } // for the tests: nothing left from last time
        if drawer.bool(forKey: "WallyLook") { centre.requestAuthorization(options: [.alert, .sound]) { _, _ in DispatchQueue.main.async { self.check { self.think { _ in } } } } } // a pretend iPhone never does it by itself
        #endif
    }
    /// The app's in front again. You may have changed your mind in Settings, and anything said while it was away has done its job.
    func back() { check(); centre.removeAllDeliveredNotifications() }

    /* ---------- What the page says: see wallyweather/phone.js ---------- */
    func hear(_ said: [String: Any]) {
        for (name, text) in said["keep"] as? [String: String] ?? [:] where drawer.string(forKey: "wally-\(name)") != text { drawer.set(text, forKey: "wally-\(name)"); changed = true } // for when it looks again
        if let news = said["nudges"], JSONSerialization.isValidJSONObject(news), let data = try? JSONSerialization.data(withJSONObject: news) { plan(data) }
        switch said["nudge"] as? String {
        case "how": check()
        case "ask": centre.requestAuthorization(options: [.alert, .sound]) { _, _ in DispatchQueue.main.async { self.check() } }
        case "settings": if let url = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(url) }
        default: break
        }
    }
    private func check(then done: @escaping () -> Void = {}) {
        centre.getNotificationSettings { settings in DispatchQueue.main.async { [self] in
            switch settings.authorizationStatus { case .notDetermined: may = "ask"; case .denied: may = "no"; default: may = "yes" }
            if may != "yes" { drawer.removeObject(forKey: "wally-made") } // the page sends its list again when that changes
            report(); done()
        } }
    }
    private func report() { if let word = try? JSONEncoder().encode(Word(may: may, told: told)), let text = String(data: word, encoding: .utf8) { tell(text) } }

    /// Puts these in place of everything still to be said. What has been said already isn't said again.
    private func plan(_ data: Data) {
        guard may == "yes", let news = try? JSONDecoder().decode(News.self, from: data), changed || news.made >= drawer.double(forKey: "wally-made") else { return } // the page opens on an old forecast, and this may have seen a newer one
        changed = false; drawer.set(news.made, forKey: "wally-made")
        var said = told.filter { $0.value <= news.now && $0.value > news.now - 3 * 86400 }
        let list = news.list.filter { nudge in !nudge.about.contains { said[$0] != nil } }
        for nudge in list {
            let words = UNMutableNotificationContent(); words.title = nudge.title; words.body = nudge.body; words.sound = nudge.quiet == true ? nil : .default; words.userInfo = ["go": nudge.go]
            centre.add(UNNotificationRequest(identifier: nudge.name, content: words, trigger: UNTimeIntervalNotificationTrigger(timeInterval: max(nudge.at - news.now, 1), repeats: false))) // it takes the place of any other by that name
            for thing in nudge.about { said[thing] = nudge.at }
        }
        told = said; waiting = Set(list.map(\.name)); report()
        centre.getPendingNotificationRequests { all in DispatchQueue.main.async { [self] in centre.removePendingNotificationRequests(withIdentifiers: all.map(\.identifier).filter { !waiting.contains($0) }) } } // the rest have had their day. Taking them all out first could take these too: iOS does that in its own time
    }

    /* ---------- Looking again, with nobody looking ---------- */
    /// Asks iOS for another look, two hours from now at the soonest. The app asks whenever it goes out of sight.
    func later() {
        guard may == "yes", ["nudge", "morning"].contains(where: { !["", "[]"].contains(drawer.string(forKey: "wally-\($0)") ?? "") }) else { return BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: look) }
        let ask = BGAppRefreshTaskRequest(identifier: look); ask.earliestBeginDate = Date(timeIntervalSinceNow: 2 * 3600)
        try? BGTaskScheduler.shared.submit(ask)
    }
    private func again(_ task: BGTask) {
        var over = false
        let end = { (well: Bool) in if !over { over = true; task.setTaskCompleted(success: well) } }
        task.expirationHandler = { DispatchQueue.main.async { end(false) } }
        check { self.later(); if self.may == "yes" { self.think(then: end) } else { end(true) } }
    }
    /// The page isn't running, so the app's own copy of its sums works it out.
    private func think(then done: @escaping (Bool) -> Void) {
        Brain().ask("nudges", patience: 20) { [self] text in
            if let text, !text.isEmpty { plan(Data(text.utf8)) }
            done(text?.isEmpty == false)
        }
    }

    /* ---------- What iOS says ---------- */
    @objc(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:)
    nonisolated func userNotificationCenter(_ centre: UNUserNotificationCenter, didReceive answer: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
        if let place = answer.notification.request.content.userInfo["go"] as? String { DispatchQueue.main.async { [self] in if let go { go(place) } else { pressed = place } } }
        done()
    }
    /// It still says so with the app in front, though quietly.
    @objc(userNotificationCenter:willPresentNotification:withCompletionHandler:)
    nonisolated func userNotificationCenter(_ centre: UNUserNotificationCenter, willPresent nudge: UNNotification, withCompletionHandler show: @escaping (UNNotificationPresentationOptions) -> Void) { show([.banner, .list]) }
}
