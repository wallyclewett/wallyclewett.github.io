import XCTest

/// Uses the app as you would, with a pretend remote, on a made-up day (see day.txt), and keeps a picture of each screen.
final class WallyTests: XCTestCase {
    @MainActor private var remote: XCUIRemote { .shared }

    @MainActor func testGettingAround() throws {
        let app = try open()
        expect(app, "sail", "Sail, Great, Golden Beach"); wait(4); keep("Today") // it starts on the best of the six
        remote.press(.up); expect(app, "surf", "Surf, Poor, Too windy, 12 kn")
        remote.press(.right); expect(app, "swim", "Swim, Good, Currimundi Lake")
        remote.press(.up); expect(app, "today", "Today") // the day that's showing, though Tomorrow is nearer
        remote.press(.right); expect(app, "tomorrow", "Tomorrow"); keep("Tomorrow")
        remote.press(.menu); expect(app, "sail", "Sail, Great, Golden Beach") // Back comes home to right now
    }

    @MainActor func testTimeAlongTheGraph() throws {
        let app = try open()
        expect(app, "sail"); remote.press(.down); expect(app, "wind", "12 knots, Gusts 16")
        remote.press(.right); remote.press(.right); expect(app, "wind", "12 pm"); keep("Noon") // half an hour each
        remote.press(.right, forDuration: 1.5); wait(1); let later = says(app, "wind")
        XCTAssertFalse(later.contains("12 pm") || later.contains("12:30 pm"), "Holding the button goes on and on, but it got no further than “\(later)”"); keep("Later")
        remote.press(.select); expect(app, "wind", "11:0") // a press comes back to now, a few minutes past 11 at most
    }

    @MainActor func testLeavingAndComingBack() throws {
        let app = try open()
        expect(app, "sail"); remote.press(.menu); wait(2)
        XCTAssertNotEqual(app.state, .runningForeground, "Back leaves the app from right now")
        app.activate(); expect(app, "sail", "Sail, Great, Golden Beach")
    }

    /// While the app is picked in the top row, the home screen shows your weather (the real thing, not the made-up day). Each picture opens the app on its day.
    @MainActor func testHomeScreen() throws {
        let app = try open(), home = XCUIApplication(bundleIdentifier: "com.apple.HeadBoard"), icon = home.icons["Wally Weather"], pictures = home.cells.matching(identifier: "BannerTopShelfCell")
        expect(app, "sail"); remote.press(.home); wait(3)
        for _ in 0..<6 { remote.press(.left) }
        for _ in 0..<6 where !icon.hasFocus { remote.press(.right); wait(0.5) }
        XCTAssertTrue(icon.hasFocus, "The app isn't in the top row")
        XCTAssertTrue(pictures.firstMatch.waitForExistence(timeout: 40), "The home screen has no weather on it"); wait(4); keep("Home screen")
        XCTAssertTrue(pictures.firstMatch.label.contains("knots"), "The first picture says “\(pictures.firstMatch.label)”")
        remote.press(.up); wait(2); keep("Home screen, picked")
        let tomorrow = pictures.matching(NSPredicate(format: "label BEGINSWITH 'Tomorrow'")).firstMatch
        for _ in 0..<3 where !tomorrow.hasFocus { remote.press(.right); wait(1.5) }
        let label = tomorrow.label, most = try XCTUnwrap(label.range(of: #"\d+(?= MB)"#, options: .regularExpression).flatMap { Int(label[$0]) }, "It didn't say how much memory it took")
        XCTAssertLessThan(most, 22, "A real Apple TV closes this part of the app at about 25 MB")
        keep("Home screen, tomorrow, \(most) MB"); remote.press(.select); expect(app, "tomorrow", "Tomorrow")
    }

    /// A trial: how the home screen turns the pictures, and which one it opens.
    @MainActor func testTrial() throws {
        let app = try open(), home = XCUIApplication(bundleIdentifier: "com.apple.HeadBoard"), icon = home.icons["Wally Weather"], began = Date()
        var diary = ""
        func note(_ text: String) { diary += String(format: "%6.2f  ", Date().timeIntervalSince(began)) + text + "\n" }
        func tree(_ top: XCUIElementSnapshot) -> [XCUIElementSnapshot] { [top] + top.children.flatMap { tree($0) } }
        func look(_ why: String) -> String { // the pictures from left to right, with the picked one starred, and the set each belongs to
            guard let top = try? home.snapshot() else { note(why + ": nothing to see"); return "" }
            let all = tree(top), cells = all.filter { $0.identifier == "BannerTopShelfCell" }.sorted { $0.frame.minX < $1.frame.minX }
            let focus = all.last { $0.hasFocus }.map { "\($0.identifier) “\($0.label.prefix(12))”" } ?? "nothing"
            note(why + ": " + cells.map { "\($0.hasFocus ? "*" : "")\($0.label.prefix(8))#\($0.label.components(separatedBy: " #").last?.prefix(4) ?? "") at \(Int($0.frame.minX))" }.joined(separator: " | ") + "; the remote is on \(focus)")
            return cells.first { $0.hasFocus }?.label ?? ""
        }
        func looks(_ why: String, for seconds: TimeInterval, every gap: TimeInterval) { let end = Date().addingTimeInterval(seconds); while Date() < end { _ = look(why); wait(gap) } }
        expect(app, "sail")
        for (round, pause) in [14.0, 4, 6, 2, 8, 5].enumerated() {
            remote.press(.home); note("ROUND \(round + 1), left the app"); wait(2); _ = look("home")
            for _ in 0..<2 where !icon.hasFocus { remote.press(.down); wait(0.5) }
            for _ in 0..<6 where !icon.hasFocus { remote.press(.left); wait(0.3) }
            for _ in 0..<6 where !icon.hasFocus { remote.press(.right); wait(0.3) }
            note("on the icon: \(icon.hasFocus)")
            _ = home.cells.matching(identifier: "BannerTopShelfCell").firstMatch.waitForExistence(timeout: 40)
            looks("unpicked", for: pause, every: 0.7)
            remote.press(.up); note("UP"); looks("picked", for: round == 0 ? 20 : 2, every: 0.3)
            for press in 1...(round == 0 ? 7 : 3) {
                if round > 0, look("before").hasPrefix("Tomorrow") { break }
                remote.press(.right); note("RIGHT \(press)"); looks("after right", for: 1.5, every: 0.1)
            }
            let was = look("last look"); remote.press(.select); note("SELECT on \(was.prefix(8))"); wait(4)
            let today = app.descendants(matching: .any)["today"], tomorrow = app.descendants(matching: .any)["tomorrow"]
            note("the app is \(app.state == .runningForeground ? "open" : "not open"), on \(today.hasFocus ? "today" : tomorrow.hasFocus ? "tomorrow" : "something else"): \(tomorrow.hasFocus == was.hasPrefix("Tomorrow") ? "right" : "WRONG")")
            if app.state != .runningForeground { app.activate(); wait(2) }
        }
        let paper = XCTAttachment(string: diary); paper.name = "Trial"; paper.lifetime = .keepAlways; add(paper)
    }

    /* ---------- Helpers ---------- */
    @MainActor private func open() throws -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication(), day = try XCTUnwrap(Bundle(for: Self.self).path(forResource: "day", ofType: "txt"))
        app.launchArguments = ["-WallyPrelude", day, "-WallyStill", "YES"]; app.launch()
        return app
    }
    @MainActor private func says(_ app: XCUIApplication, _ id: String) -> String { spoken(app.descendants(matching: .any)[id]) }
    @MainActor private func spoken(_ spot: XCUIElement) -> String { spot.label.replacingOccurrences(of: "\u{a0}", with: " ") } // some of its spaces keep words on one line
    /// Waits for the remote to be on part of the screen, and for that to say something.
    @MainActor private func expect(_ app: XCUIApplication, _ id: String, _ words: String = "", file: StaticString = #filePath, line: UInt = #line) {
        let spot = app.descendants(matching: .any)[id], end = Date().addingTimeInterval(15)
        func right() -> Bool { spot.exists && spot.hasFocus && (words.isEmpty || spoken(spot).contains(words)) }
        while !right() {
            if Date() < end { wait(0.2); continue }
            keep("Wrong on line \(line)"); return XCTFail("The remote should be on \(id)\(words.isEmpty ? "" : ", saying “\(words)”"). \(!spot.exists ? "It isn't there." : "It says “\(spoken(spot))”\(spot.hasFocus ? "" : ", and the remote is somewhere else").")", file: file, line: line)
        }
    }
    private func wait(_ seconds: TimeInterval) { RunLoop.current.run(until: Date().addingTimeInterval(seconds)) }
    @MainActor private func keep(_ name: String) { let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); shot.name = name; shot.lifetime = .keepAlways; add(shot) }
}
