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

    /// Which pictures will the home screen take? Each way in turn, with the extension's own diary.
    @MainActor func testTrials() throws {
        let app = try open(), diary = "/tmp/wally-shelf.txt"; expect(app, "sail")
        for way in ["plain", "slow", "bundle", "web", "data", "real"] {
            try? FileManager.default.removeItem(atPath: diary); try Data(way.utf8).write(to: URL(fileURLWithPath: "/tmp/wally-way.txt"))
            app.activate(); wait(3); remote.press(.home); wait(3)
            for _ in 0..<5 { remote.press(.left) }; remote.press(.right); remote.press(.right) // past Settings and the app that runs these tests
            let end = Date().addingTimeInterval(25); func said() -> String { (try? String(contentsOfFile: diary, encoding: .utf8)) ?? "nothing" }
            while Date() < end, !said().contains("given") { wait(0.5) }
            wait(5); keep("Trial \(way)"); note("Trial \(way)", "\(Date().timeIntervalSince1970.truncatingRemainder(dividingBy: 10000)) looked\n\(said())\n\(XCUIApplication(bundleIdentifier: "com.apple.HeadBoard").debugDescription.prefix(6000))")
        }
        for n in 1...3 { remote.press(n == 1 ? .up : .right); wait(3); keep("Shelf \(n)") } // up into the pictures, then along them
        remote.press(.select); wait(6); keep("Shelf opened"); expect(app, "tomorrow", "Tomorrow")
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
    @MainActor private func note(_ name: String, _ text: String) { let note = XCTAttachment(string: text); note.name = name; note.lifetime = .keepAlways; add(note) }
}
