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
        remote.press(.right); expect(app, "tomorrow", "Tomorrow"); wait(1); keep("Tomorrow")
        XCTAssertTrue(says(app, "sail").contains("11 am to 2 pm"), "Tomorrow's sail says “\(says(app, "sail"))”")
        remote.press(.menu); expect(app, "sail", "Sail, Great, Golden Beach") // Back comes home to right now
    }

    @MainActor func testTimeAlongTheGraph() throws {
        let app = try open()
        expect(app, "sail"); remote.press(.down); expect(app, "wind", "12 knots, Gusts 16"); expect(app, "wind", "Waves 1.0 m, 9 s E, Biggest 1.8 m"); expect(app, "wind", "Cape Moreton 15 kn NE")
        remote.press(.right); remote.press(.right); expect(app, "wind", "12 pm"); keep("Noon") // half an hour each
        remote.press(.right, forDuration: 1.5); wait(1); let later = says(app, "wind")
        XCTAssertFalse(later.contains("12 pm") || later.contains("12:30 pm"), "Holding the button goes on and on, but it got no further than “\(later)”"); keep("Later")
        remote.press(.select); expect(app, "wind", "11:0") // a press comes back to now, a few minutes past 11 at most
    }

    /// What you switch off goes from the screen, and a press brings it all back.
    @MainActor func testSwitches() throws {
        let app = try open()
        expect(app, "sail"); find(app, "today", .up); find(app, "likes", .right); wait(1); keep("Switches")
        find(app, "like Wurtulla Beach", .down); find(app, "like surf", .left); find(app, "like sail", .down) // the beaches are straight below, with the activities on their left
        expect(app, "like sail", "Sail, on"); remote.press(.select); expect(app, "like sail", "Sail, off"); keep("Sailing off")
        remote.press(.menu); expect(app, "swim", "Swim, Good, Currimundi Lake"); wait(1); keep("Without sailing") // the best of what's left
        XCTAssertFalse(app.descendants(matching: .any)["sail"].exists, "Sailing is off, but the remote can still go to it")
        find(app, "today", .up); find(app, "likes", .right); find(app, "like all", .down); remote.press(.select); expect(app, "like walk", "Dog walk, on") // that button goes once there's nothing left to switch on
        remote.press(.menu); expect(app, "sail", "Sail, Great, Golden Beach")
    }

    /// Two hours of rain, a picture at a time.
    @MainActor func testRainRadar() throws {
        let app = try open()
        expect(app, "sail"); find(app, "today", .up); find(app, "radar", .right); expect(app, "radar", "Rain about 11:40 am"); wait(3); keep("Radar")
        remote.press(.down); expect(app, "reel", "11 am. Rain here about 11:40 am")
        remote.press(.left); remote.press(.left); expect(app, "reel", "10:40 am"); keep("Radar, earlier")
        remote.press(.select); expect(app, "reel", "Playing"); wait(3); keep("Radar, playing")
        remote.press(.menu); expect(app, "sail", "Sail, Great, Golden Beach")
    }

    /// The strip of sky opens on what's next worth watching, with the day's other three beside it.
    @MainActor func testSkies() throws {
        let app = try open()
        expect(app, "sail"); find(app, "sky", .down); expect(app, "sky", "Good sunset at 6:44 pm"); remote.press(.right); remote.press(.right); expect(app, "sky", "12 pm"); wait(1); keep("Strip of sky")
        remote.press(.select); expect(app, "sky sunset", "Tonight at 6:44 pm. Good. A little high cloud"); wait(2); keep("Sunset")
        remote.press(.down); expect(app, "sky moonrise", "Tonight at 10:45 pm"); wait(1); keep("Moonrise")
        remote.press(.right); expect(app, "sky moonrise", "Tomorrow at 11:17 pm"); wait(1); keep("Moonrise, tomorrow")
        remote.press(.menu); expect(app, "sky", "12 pm"); remote.press(.menu); expect(app, "sail", "Sail, Great, Golden Beach") // Back goes to the strip as it was, then to right now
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
        func openTomorrow() {
            pick(tomorrow); remote.press(.select); expect(app, "tomorrow", "Tomorrow")
            XCTAssertTrue(says(app, "sail").contains("11 am to 2 pm"), "It opened on tomorrow, but the sail says “\(says(app, "sail"))”")
        }
        pick(tomorrow); let end = Date().addingTimeInterval(20) // about ten seconds after the remote has been off the icon and back, the Apple TV asks for the pictures again
        while Date() < end { XCTAssertTrue(tomorrow.hasFocus, "The home screen went back to its first picture"); wait(0.5) }
        pick(now); keep("Home screen, picked"); pick(tomorrow)
        let label = tomorrow.label, most = try XCTUnwrap(label.range(of: #"\d+(?= MB)"#, options: .regularExpression).flatMap { Int(label[$0]) }, "It didn't say how much memory it took")
        XCTAssertLessThan(most, 22, "A real Apple TV closes this part of the app at about 25 MB")
        keep("Home screen, tomorrow, \(most) MB"); openTomorrow()

        remote.press(.home); pick(now); remote.press(.select); expect(app, "sail", "Sail, Great, Golden Beach") // back to right now
        remote.press(.up); remote.press(.up); expect(app, "today", "Today"); remote.press(.home); openTomorrow() // the Apple TV puts the remote back on Today first
        remote.press(.home); wait(3); app.terminate(); pick(tomorrow); remote.press(.select); expect(app, "tomorrow", "Tomorrow") // from cold, with the real weather
        wait(8); keep("Tomorrow, from cold") // the last of the feeds takes a few seconds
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
    /// Presses one way until the remote gets to part of the screen.
    @MainActor private func find(_ app: XCUIApplication, _ id: String, _ way: XCUIRemote.Button, file: StaticString = #filePath, line: UInt = #line) {
        let spot = app.descendants(matching: .any)[id]
        for _ in 0..<12 where !(spot.exists && spot.hasFocus) { remote.press(way); wait(0.5) }
        expect(app, id, file: file, line: line)
    }
    private func wait(_ seconds: TimeInterval) { RunLoop.current.run(until: Date().addingTimeInterval(seconds)) }
    @MainActor private func keep(_ name: String) { let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); shot.name = name; shot.lifetime = .keepAlways; add(shot) }
}
