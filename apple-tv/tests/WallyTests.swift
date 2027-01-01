import XCTest

/// Uses the app as you would, with a pretend remote, on a made-up day (see day.txt), and keeps a picture of each screen.
final class WallyTests: XCTestCase {
    @MainActor private var remote: XCUIRemote { .shared }

    @MainActor func testGettingAround() throws {
        let app = try open()
        expect(app, "sail", "Sail, 3 out of 3 stars, Golden Beach"); wait(4); keep("Today") // it starts on the best of the six
        remote.press(.up); expect(app, "surf", "Surf, 0 out of 3 stars, Too windy, 13 kn")
        remote.press(.right); expect(app, "swim", "Swim, 2 out of 3 stars, Currimundi Lake")
        remote.press(.up); expect(app, "water", "Water"); remote.press(.up); expect(app, "today", "Today") // the half and the day that are showing, though others are nearer
        remote.press(.right); expect(app, "tomorrow", "Tomorrow"); wait(1); keep("Tomorrow")
        XCTAssertTrue(says(app, "sail").contains("1 to 4 pm"), "Tomorrow's sail says “\(says(app, "sail"))”")
        remote.press(.menu); expect(app, "sail", "Sail, 3 out of 3 stars, Golden Beach") // Back comes home to right now
    }

    /// A press on a card goes to when it's next good, later today or tomorrow, and another comes back.
    @MainActor func testPressingACard() throws {
        let app = try open()
        expect(app, "sail"); remote.press(.up); expect(app, "surf", "Surf, 0 out of 3 stars, Too windy, 13 kn")
        remote.press(.select); expect(app, "surf", "Surf, 2 out of 3 stars, Happy Valley"); wait(1); keep("When the surf's next good")
        XCTAssertTrue(says(app, "wind").contains("5 am"), "The surf's next good at 5 am tomorrow, but the graph says “\(says(app, "wind"))”")
        remote.press(.select); expect(app, "surf", "Surf, 0 out of 3 stars, Too windy, 13 kn")
        remote.press(.down); expect(app, "sail"); remote.press(.right); expect(app, "bank"); remote.press(.right); expect(app, "boat", "Boat, 1 out of 3 stars")
        remote.press(.select); expect(app, "boat", "Boat, 2 out of 3 stars"); XCTAssertTrue(says(app, "wind").contains("5 pm"), "The boat's next good at 5 pm, but the graph says “\(says(app, "wind"))”")
        remote.press(.down); expect(app, "wind", "5 pm"); remote.press(.select); expect(app, "wind", "11:0") // a press on the graph comes back to now as well
    }

    /// The shore's six take the water's place, and each one's spots take the beaches' place on the map while the remote is on it.
    @MainActor func testWaterAndShore() throws {
        let app = try open()
        expect(app, "sail"); find(app, "water", .up); remote.press(.right); expect(app, "shore", "Shore"); wait(1); keep("Shore")
        XCTAssertTrue(says(app, "water").contains("something there has 3 stars"), "Sailing has three stars and nothing on the shore does, but the switch says “\(says(app, "water"))”")
        remote.press(.down); expect(app, "fish", "Fish, 1 out of 3 stars, Golden Beach"); wait(1); keep("Fishing")
        remote.press(.right); expect(app, "run", "Run, 0 out of 3 stars, Too hot, 32°"); wait(1); keep("Running")
        remote.press(.right); expect(app, "bike", "Bike, 0 out of 3 stars, Sun and wind"); remote.press(.down); expect(app, "pool", "Pool, 0 out of 3 stars, Shade from 1:30 pm")
        remote.press(.left); expect(app, "walk", "Dog walk, 0 out of 3 stars, From 5 pm"); remote.press(.left); expect(app, "play", "Play, 1 out of 3 stars, Ayliffe Park"); wait(1); keep("Playgrounds")
        find(app, "today", .up); remote.press(.down); expect(app, "shore") // down from the tabs goes to the half that's showing, though Water is nearer
        remote.press(.up); expect(app, "today"); remote.press(.right); expect(app, "tomorrow", "Tomorrow"); wait(1); keep("Shore, tomorrow")
        remote.press(.menu); expect(app, "fish", "Fish, 1 out of 3 stars, Golden Beach") // back to right now, and still on the shore
        find(app, "shore", .up); remote.press(.left); expect(app, "water", "Water"); remote.press(.down); expect(app, "surf", "Surf, 0 out of 3 stars")
    }

    @MainActor func testTimeAlongTheGraph() throws {
        let app = try open()
        expect(app, "sail"); remote.press(.down); expect(app, "wind", "13 knots, Gusts 17"); expect(app, "wind", "Waves 1.0 m, 9 s E, Biggest 1.8 m"); expect(app, "wind", "Cape Moreton 18 kn NE")
        remote.press(.right); remote.press(.right); expect(app, "wind", "12 pm"); keep("Noon") // half an hour each
        remote.press(.right, forDuration: 1.5); wait(1); let later = says(app, "wind")
        XCTAssertFalse(later.contains("12 pm") || later.contains("12:30 pm"), "Holding the button goes on and on, but it got no further than “\(later)”"); keep("Later")
        remote.press(.select); expect(app, "wind", "11:0") // a press comes back to now, a few minutes past 11 at most
    }

    /// What you switch off goes from the screen, and a press brings it all back.
    @MainActor func testSwitches() throws {
        let app = try open()
        expect(app, "sail"); find(app, "today", .up); find(app, "likes", .right); wait(1); keep("Switches")
        find(app, "like swim", .down); find(app, "like surf", .left); find(app, "like sail", .down) // in threes, each in the same place as its card
        expect(app, "like sail", "Sail, on"); remote.press(.select); expect(app, "like sail", "Sail, off"); keep("Sailing off")
        remote.press(.menu); expect(app, "swim", "Swim, 2 out of 3 stars, Currimundi Lake"); wait(1); keep("Without sailing") // the best of what's left
        XCTAssertFalse(app.descendants(matching: .any)["sail"].exists, "Sailing is off, but the remote can still go to it")
        find(app, "today", .up); find(app, "likes", .right); find(app, "like all", .down); remote.press(.select); expect(app, "like Bribie Island South", "Bribie Island South, on") // that button goes once there's nothing left to switch on
        remote.press(.menu); expect(app, "sail", "Sail, 3 out of 3 stars, Golden Beach")
    }

    /// Two hours of rain, a picture at a time.
    @MainActor func testRainRadar() throws {
        let app = try open()
        expect(app, "sail"); find(app, "today", .up); find(app, "radar", .right); expect(app, "radar", "Rain about 11:40 am"); wait(3); keep("Radar")
        remote.press(.down); expect(app, "reel", "11 am. Rain here about 11:40 am")
        remote.press(.left); remote.press(.left); expect(app, "reel", "10:40 am"); keep("Radar, earlier")
        remote.press(.select); expect(app, "reel", "Playing"); wait(3); keep("Radar, playing")
        remote.press(.menu); expect(app, "sail", "Sail, 3 out of 3 stars, Golden Beach")
    }

    /// The strip of sky opens on what's next worth watching, with the day's other three beside it.
    @MainActor func testSkies() throws {
        let app = try open()
        expect(app, "sail"); find(app, "sky", .down); expect(app, "sky", "Sunset at 6:44 pm, 2 out of 3 stars"); remote.press(.right); remote.press(.right); expect(app, "sky", "12 pm"); wait(1); keep("Strip of sky")
        remote.press(.select); expect(app, "sky sunset", "Tonight at 6:44 pm. 2 out of 3 stars. A little high cloud"); wait(2); keep("Sunset")
        remote.press(.down); expect(app, "sky moonrise", "Tonight at 10:45 pm"); wait(1); keep("Moonrise")
        remote.press(.right); expect(app, "sky moonrise", "Tomorrow at 11:17 pm"); wait(1); keep("Moonrise, tomorrow")
        remote.press(.menu); expect(app, "sky", "12 pm"); remote.press(.menu); expect(app, "sail", "Sail, 3 out of 3 stars, Golden Beach") // Back goes to the strip as it was, then to right now
    }

    @MainActor func testLeavingAndComingBack() throws {
        let app = try open()
        expect(app, "sail"); remote.press(.menu); wait(2)
        XCTAssertNotEqual(app.state, .runningForeground, "Back leaves the app from right now")
        app.activate(); expect(app, "sail", "Sail, 3 out of 3 stars, Golden Beach")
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
            XCTAssertTrue(says(app, "sail").contains("1 to 4 pm"), "It opened on tomorrow, but the sail says “\(says(app, "sail"))”")
        }
        pick(tomorrow); let end = Date().addingTimeInterval(20) // about ten seconds after the remote has been off the icon and back, the Apple TV asks for the pictures again
        while Date() < end { XCTAssertTrue(tomorrow.hasFocus, "The home screen went back to its first picture"); wait(0.5) }
        pick(now); keep("Home screen, picked"); pick(tomorrow)
        let label = tomorrow.label, most = try XCTUnwrap(label.range(of: #"\d+(?= MB)"#, options: .regularExpression).flatMap { Int(label[$0]) }, "It didn't say how much memory it took")
        XCTAssertLessThan(most, 22, "A real Apple TV closes this part of the app at about 25 MB")
        keep("Home screen, tomorrow, \(most) MB"); openTomorrow()

        remote.press(.home); pick(now); remote.press(.select); expect(app, "sail", "Sail, 3 out of 3 stars, Golden Beach") // back to right now
        find(app, "today", .up); remote.press(.home); openTomorrow() // the Apple TV puts the remote back on Today first
        remote.press(.home); wait(3); app.terminate(); pick(tomorrow); remote.press(.select); expect(app, "tomorrow", "Tomorrow") // from cold, with the real weather
        wait(8); keep("Tomorrow, from cold") // the last of the feeds takes a few seconds
    }

    /* ---------- Helpers ---------- */
    @MainActor private func open() throws -> XCUIApplication {
        continueAfterFailure = false
        let app = XCUIApplication(), day = try XCTUnwrap(Bundle(for: Self.self).path(forResource: "day", ofType: "txt"))
        app.launchArguments = ["-WallyPrelude", day, "-WallyStill", "YES", "-wally-set", "water"]; app.launch() // the last two start it on the water, whatever an earlier test left showing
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
