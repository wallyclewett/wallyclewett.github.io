import XCTest

/// Uses the app as you would, with a pretend finger and crown, on a made-up day (see ../../apple-tv/tests/day.txt), and keeps a picture of each screen.
final class WallyTests: XCTestCase {
    @MainActor func testFourScreens() throws {
        let app = try open()
        expect(app, "wind", "Wind 13 knots from the NE, measured, gusts 17"); wait(1); keep("Wind")
        app.swipeLeft(); expect(app, "waves", "Waves 1.0 metres, 9 seconds apart, from the E, measured. Surf, 0 out of 3 stars"); wait(1); keep("Waves")
        app.swipeLeft(); expect(app, "good", "Sail, 3 out of 3 stars. Now to 5:30 pm"); wait(1); keep("What's good")
        app.swipeLeft(); expect(app, "tide", "High at 12:54 pm. Sunset at 6:44 pm, 2 out of 3 stars"); wait(1); keep("Tide and sun")
        app.swipeLeft(); XCTAssertTrue(app.switches["Surf"].waitForExistence(timeout: 10), "The switches aren't there"); keep("Switches")
    }

    /// Turning the crown goes on through today and tomorrow, and every screen goes with it.
    @MainActor func testTurningTheCrown() throws {
        let app = try open()
        expect(app, "wind", "Wind 13 knots"); let ahead = turn(app, 1) ? 1.0 : -1.0
        XCTAssertTrue(ahead > 0 || turn(app, -1), "The crown does nothing. It says “\(says(app, "wind"))”"); wait(1); keep("Wind, later"); print("Turning it \(ahead > 0 ? "up" : "down") goes on through the day")
        let then = String(says(app, "wind").prefix { $0 != "." })
        app.swipeLeft(); expect(app, "waves", then); wait(1); keep("Waves, later"); app.swipeLeft(); expect(app, "good", then); wait(1); keep("What's good, later"); app.swipeLeft(); expect(app, "tide", then); wait(1); keep("Tide and sun, later")
        for _ in 0..<3 { app.swipeRight(); wait(0.5) }; expect(app, "wind", then)
        for _ in 0..<12 where !says(app, "wind").hasPrefix("Wind") { XCUIDevice.shared.rotateDigitalCrown(delta: -ahead); wait(0.5) }
        expect(app, "wind", "Wind 13 knots from the NE, measured") // all the way back is right now
        for _ in 0..<12 where !says(app, "wind").hasPrefix("Wed") { XCUIDevice.shared.rotateDigitalCrown(delta: 3 * ahead); wait(0.5) }
        expect(app, "wind", "Wed"); wait(1); keep("Wind, tomorrow")
    }

    /// A press on an activity says why, and how it goes through today and tomorrow.
    @MainActor func testAnActivity() throws {
        let app = try open()
        expect(app, "wind", "Wind"); app.swipeLeft(); expect(app, "waves", "Waves"); app.swipeLeft(); expect(app, "good", "Sail"); app.buttons["sail"].tap()
        expect(app, "about", "Sail, 3 out of 3 stars. 13 kn NE, gusts 17"); wait(1); keep("Sailing")
        back(app); expect(app, "good", "Sail"); app.buttons["pool"].tap(); expect(app, "about", "Pool, 0 out of 3 stars. Shade from 1:30 pm"); wait(1); keep("Pool")
        back(app); expect(app, "good", "Sail")
    }

    /// What you switch off goes from the screens, and comes back when you switch it on.
    @MainActor func testSwitches() throws {
        let app = try open()
        expect(app, "wind", "Wind"); for _ in 0..<4 { app.swipeLeft(); wait(1) }
        flick(app, "Sail"); wait(2); app.swipeRight(); wait(1); app.swipeRight()
        expect(app, "good", "Swim, 2 out of 3 stars"); XCTAssertFalse(app.buttons["sail"].exists, "Sailing is off, but it's still there"); wait(1); keep("Without sailing")
        app.swipeLeft(); wait(1); app.swipeLeft(); wait(1); flick(app, "Sail"); wait(2); app.swipeRight(); wait(1); app.swipeRight(); expect(app, "good", "Sail, 3 out of 3 stars")
    }

    /* ---------- Helpers ---------- */
    @MainActor private func open() throws -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication(), day = try XCTUnwrap(Bundle(for: Self.self).path(forResource: "day", ofType: "txt"))
        app.launchArguments = ["-WallyPrelude", day]; app.launch(); return app
    }
    @MainActor private func says(_ app: XCUIApplication, _ id: String) -> String { app.descendants(matching: .any)[id].label.replacingOccurrences(of: "\u{a0}", with: " ") } // some of its spaces keep words on one line
    /// Waits for a screen to say something.
    @MainActor private func expect(_ app: XCUIApplication, _ id: String, _ words: String, file: StaticString = #filePath, line: UInt = #line) {
        let spot = app.descendants(matching: .any)[id], end = Date().addingTimeInterval(20)
        while !(spot.exists && says(app, id).contains(words)) {
            if Date() < end { wait(0.3); continue }
            keep("Wrong on line \(line)"); return XCTFail("The \(id) screen should say “\(words)”. \(spot.exists ? "It says “\(says(app, id))”." : "It isn't there.")", file: file, line: line)
        }
    }
    /// Turns the crown some of the way round, and says whether that has gone on from right now.
    @MainActor private func turn(_ app: XCUIApplication, _ way: CGFloat) -> Bool { XCUIDevice.shared.rotateDigitalCrown(delta: way); wait(1.5); return !says(app, "wind").hasPrefix("Wind") }
    @MainActor private func back(_ app: XCUIApplication) { let back = app.navigationBars.buttons.firstMatch; if back.exists { back.tap() } else { app.swipeRight() }; wait(1) }
    @MainActor private func flick(_ app: XCUIApplication, _ name: String) {
        let it = app.switches[name]; XCTAssertTrue(it.waitForExistence(timeout: 10), "There's no switch for \(name)")
        for _ in 0..<4 where !it.isHittable { app.swipeUp(); wait(0.5) }
        it.tap()
    }
    private func wait(_ seconds: TimeInterval) { RunLoop.current.run(until: Date().addingTimeInterval(seconds)) }
    @MainActor private func keep(_ name: String) { let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); shot.name = name; shot.lifetime = .keepAlways; add(shot) }
}
