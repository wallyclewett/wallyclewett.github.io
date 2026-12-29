import XCTest

/// Uses the app as you would, with a pretend remote, on a made-up day (see day.txt), and keeps a picture of each screen.
final class WallyTests: XCTestCase {
    @MainActor private var remote: XCUIRemote { .shared }

    @MainActor func testGettingAround() throws {
        let app = try open()
        expect(app, "sail", "Sail, Good, Golden Beach"); keep("Today") // it starts on the best of the six
        remote.press(.up); expect(app, "surf", "Surf, Poor, Too windy, 12 kn")
        remote.press(.right); expect(app, "swim", "Swim, Good, Currimundi Lake")
        remote.press(.up); expect(app, "today", "Today") // the day that's showing, though Tomorrow is nearer
        remote.press(.right); expect(app, "tomorrow", "Tomorrow"); keep("Tomorrow")
        remote.press(.menu); expect(app, "sail", "Sail, Good, Golden Beach") // Back comes home to right now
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
        app.activate(); expect(app, "sail", "Sail, Good, Golden Beach")
    }

    /* ---------- Helpers ---------- */
    @MainActor private func open() throws -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication(), day = try XCTUnwrap(Bundle(for: Self.self).path(forResource: "day", ofType: "txt"))
        app.launchArguments = ["-WallyPrelude", day, "-WallyStill", "YES"]; app.launch()
        return app
    }
    @MainActor private func says(_ app: XCUIApplication, _ id: String) -> String { app.descendants(matching: .any)[id].label }
    /// Waits for the remote to be on part of the screen, and for that to say something.
    @MainActor private func expect(_ app: XCUIApplication, _ id: String, _ words: String = "", file: StaticString = #filePath, line: UInt = #line) {
        let spot = app.descendants(matching: .any)[id], end = Date().addingTimeInterval(15)
        func right() -> Bool { spot.exists && spot.hasFocus && spot.label.contains(words) }
        while !right(), Date() < end { wait(0.2) }
        XCTAssert(right(), "The remote should be on \(id), saying “\(words)”. \(spot.exists ? "It says “\(spot.label)”." : "It isn't there.")", file: file, line: line)
    }
    private func wait(_ seconds: TimeInterval) { RunLoop.current.run(until: Date().addingTimeInterval(seconds)) }
    @MainActor private func keep(_ name: String) { let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); shot.name = name; shot.lifetime = .keepAlways; add(shot) }
}
