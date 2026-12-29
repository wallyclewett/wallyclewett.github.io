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
        XCTAssertTrue(says(app, "sail").contains("11 am to 2 pm"), "Tomorrow's sail says “\(says(app, "sail"))”")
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
        XCTAssertTrue(says(app, "sail").contains("11 am to 2 pm"), "It opened on tomorrow, but the sail says “\(says(app, "sail"))”")
    }

    /// A trial: what the app does as a picture opens it, the old way and the new.
    @MainActor func testTrial() throws {
        let notes = URL(fileURLWithPath: "/tmp/wally-app.txt"), home = XCUIApplication(bundleIdentifier: "com.apple.HeadBoard"), icon = home.icons["Wally Weather"]
        let pictures = home.cells.matching(identifier: "BannerTopShelfCell"), picture = pictures.matching(NSPredicate(format: "label BEGINSWITH 'Tomorrow'")).firstMatch
        var sums = ""
        func note(_ text: String) {
            let line = Data((String(format: "%9.3f  ", ProcessInfo.processInfo.systemUptime) + text + "\n").utf8)
            if let old = try? FileHandle(forWritingTo: notes) { old.seekToEndOfFile(); old.write(line); try? old.close() } else { try? line.write(to: notes) }
        }
        for way in ["OLD", "NEW"] {
            var wrong = 0
            let app = try open(["-WallyOldWay", way == "OLD" ? "YES" : "NO"]), today = app.descendants(matching: .any)["today"], tomorrow = app.descendants(matching: .any)["tomorrow"]
            expect(app, "sail")
            for round in 1...14 {
                note("===== \(way) WAY, round \(round)"); remote.press(.home)
                _ = pictures.firstMatch.waitForExistence(timeout: 40); wait(Double(round % 7) * 0.9)
                for _ in 0..<2 where !icon.hasFocus { remote.press(.down); wait(0.5) }
                remote.press(.up); wait(0.6)
                for _ in 0..<3 where !picture.hasFocus { remote.press(.right); wait(0.6) }
                note("TEST: select, with the remote on \(picture.hasFocus ? "tomorrow's picture" : "another picture")"); remote.press(.select); wait(3)
                let on = today.hasFocus ? "today" : tomorrow.hasFocus ? "tomorrow" : "something else", shows = says(app, "sail"), right = on == "tomorrow" && shows.contains("to 2 pm")
                if !right { wrong += 1 }
                note("TEST: \(right ? "right" : "WRONG"), it's on \(on), and the sail card says “\(shows)”")
                if app.state != .runningForeground { app.activate(); wait(1) }
            }
            sums += "\(way) WAY: \(wrong) of 14 wrong\n"
        }
        let paper = XCTAttachment(string: sums + "\n" + ((try? String(contentsOf: notes, encoding: .utf8)) ?? "no notes")); paper.name = "Trial"; paper.lifetime = .keepAlways; add(paper)
    }

    /* ---------- Helpers ---------- */
    @MainActor private func open(_ more: [String] = []) throws -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication(), day = try XCTUnwrap(Bundle(for: Self.self).path(forResource: "day", ofType: "txt"))
        app.launchArguments = ["-WallyPrelude", day, "-WallyStill", "YES"] + more; app.launch()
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
