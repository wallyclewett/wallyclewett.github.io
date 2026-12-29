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

        func pick(_ picture: XCUIElement) { // from wherever the remote is on the home screen
            XCTAssertTrue(picture.waitForExistence(timeout: 40)); wait(1)
            for _ in 0..<2 where !icon.hasFocus { remote.press(.down); wait(0.5) }
            remote.press(.up); wait(1)
            for way in [XCUIRemote.Button.right, .right, .left, .left] where !picture.hasFocus { remote.press(way); wait(1.5) }
        }
        let now = pictures.matching(NSPredicate(format: "NOT label BEGINSWITH 'To'")).firstMatch, tomorrow = pictures.matching(NSPredicate(format: "label BEGINSWITH 'Tomorrow'")).firstMatch
        pick(now); keep("Home screen, picked"); pick(tomorrow)
        let label = tomorrow.label, most = try XCTUnwrap(label.range(of: #"\d+(?= MB)"#, options: .regularExpression).flatMap { Int(label[$0]) }, "It didn't say how much memory it took")
        XCTAssertLessThan(most, 22, "A real Apple TV closes this part of the app at about 25 MB")
        keep("Home screen, tomorrow, \(most) MB"); remote.press(.select); expect(app, "tomorrow", "Tomorrow")
        XCTAssertTrue(says(app, "sail").contains("11 am to 2 pm"), "It opened on tomorrow, but the sail says “\(says(app, "sail"))”")

        remote.press(.home); pick(now); remote.press(.select); expect(app, "sail", "Sail, Great, Golden Beach") // back to right now
        remote.press(.home); wait(3); app.terminate(); pick(tomorrow); remote.press(.select); expect(app, "tomorrow", "Tomorrow") // from cold, with the real weather
        keep("Tomorrow, from cold")
    }

    /// A trial: left on Today with slow sums, the old way and the new; then whether the home screen always opens the picture that's picked.
    @MainActor func testTrial() throws {
        let notes = URL(fileURLWithPath: "/tmp/wally-app.txt"), slowly = "/tmp/wally-slow.txt", home = XCUIApplication(bundleIdentifier: "com.apple.HeadBoard"), icon = home.icons["Wally Weather"]
        let pictures = home.cells.matching(identifier: "BannerTopShelfCell"), picture = pictures.matching(NSPredicate(format: "label BEGINSWITH 'Tomorrow'")).firstMatch
        let day = try String(contentsOfFile: try XCTUnwrap(Bundle(for: Self.self).path(forResource: "day", ofType: "txt")), encoding: .utf8)
        try (day + "\n{ const show = tv.show; tv.show = text => { const end = Date.now() + 500; while (Date.now() < end); show(text); }; }\n").write(toFile: slowly, atomically: true, encoding: .utf8)
        var sums = ""
        func note(_ text: String) {
            let line = Data((String(format: "%9.3f  ", ProcessInfo.processInfo.systemUptime) + text + "\n").utf8)
            if let old = try? FileHandle(forWritingTo: notes) { old.seekToEndOfFile(); old.write(line); try? old.close() } else { try? line.write(to: notes) }
        }
        func stamp(_ e: XCUIElement) -> String { let l = e.label; return (l.split(separator: ",").first.map(String.init) ?? "?") + " " + (l.range(of: #"#\d+"#, options: .regularExpression).map { String(l[$0]) } ?? "-") }
        func ending(_ app: XCUIApplication, _ name: String) -> Bool {
            let today = app.descendants(matching: .any)["today"], tomorrow = app.descendants(matching: .any)["tomorrow"]
            let on = today.hasFocus ? "today" : tomorrow.hasFocus ? "tomorrow" : "something else", shows = says(app, "sail"), right = on == "tomorrow" && shows.contains("to 2 pm")
            if !right { keep(name) }
            note("TEST: \(right ? "right" : "WRONG"), it's on \(on), and the sail card says “\(shows)”"); return right
        }
        for way in ["OLD", "NEW"] {
            let app = try open(["-WallyOldWay", way == "OLD" ? "YES" : "NO", "-WallyPrelude", slowly]), today = app.descendants(matching: .any)["today"], tomorrow = app.descendants(matching: .any)["tomorrow"]; var wrong = 0
            expect(app, "sail"); wait(3)
            for round in 1...4 {
                if tomorrow.hasFocus { remote.press(.left) } else { for _ in 0..<2 where !today.hasFocus { remote.press(.up); wait(0.5) } }
                wait(2); note("===== \(way) WAY, round \(round), leaving from \(today.hasFocus ? "today" : "somewhere else")"); remote.press(.home)
                XCTAssertTrue(picture.waitForExistence(timeout: 40)); wait(2)
                for _ in 0..<2 where !icon.hasFocus { remote.press(.down); wait(0.5) }
                remote.press(.up); wait(0.6)
                for _ in 0..<3 where !picture.hasFocus { remote.press(.right); wait(0.6) }
                note("TEST: select, on \(stamp(picture))"); remote.press(.select); wait(5)
                if !ending(app, "\(way) \(round)") { wrong += 1 }
            }
            sums += "\(way) WAY, left on Today, slow: \(wrong) of 4 wrong\n"
        }
        let app = try open(); var wrong = 0
        expect(app, "sail"); wait(2)
        for round in 0..<18 {
            let quick = round % 2 == 1 // picked at once and held while the new pictures come, or in the test's own time
            note("===== HOME SCREEN, round \(round), \(quick ? "picked at once" : "as in the test")"); remote.press(.home); wait(quick ? 2 : 3)
            for _ in 0..<3 { remote.press(.left) }
            for _ in 0..<6 where !icon.hasFocus { remote.press(.right); wait(quick ? 0.2 : 0.5) }
            XCTAssertTrue(pictures.firstMatch.waitForExistence(timeout: 40)); if !quick { wait(4) }
            remote.press(.up); wait(quick ? 0.6 : 2); note("TEST: up, first is \(stamp(pictures.firstMatch))")
            for _ in 0..<3 where !picture.hasFocus { remote.press(.right); wait(0.6) }
            note("TEST: picked \(stamp(picture))"); wait(Double(round / 2) * 0.45)
            note("TEST: select, on \(stamp(picture)), \(picture.hasFocus ? "still picked" : "NOT picked")"); remote.press(.select); wait(3)
            if !ending(app, "Home \(round)") { wrong += 1 }
            if app.state != .runningForeground { app.activate(); wait(2) }
        }
        sums += "HOME SCREEN: \(wrong) of 18 wrong\n"
        let paper = XCTAttachment(string: sums + "\n" + ((try? String(contentsOf: notes, encoding: .utf8)) ?? "no notes")); paper.name = "Trial"; paper.lifetime = .keepAlways; add(paper)
    }

    /* ---------- Helpers ---------- */
    @MainActor private func open(_ more: [String] = []) throws -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication(), day = try XCTUnwrap(Bundle(for: Self.self).path(forResource: "day", ofType: "txt"))
        app.launchArguments = (more.contains("-WallyPrelude") ? [] : ["-WallyPrelude", day]) + ["-WallyStill", "YES"] + more; app.launch()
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
