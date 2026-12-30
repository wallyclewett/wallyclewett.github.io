import XCTest

/// Uses the app as you would, with a pretend finger, on a made-up day (see page.txt), and keeps a picture of each screen.
/// The page comes from this Mac, so the tests see the version that's here and not the one on the website. Serve the repository's root first: python3 -m http.server 8124
final class WallyTests: XCTestCase {
    private let here = "http://localhost:8124/wallyweather/"

    @MainActor func testFourScreens() throws {
        let app = try open()
        expect(app, "Right now"); expect(app, "Golden Beach"); XCTAssertEqual(app.tabBars.buttons.allElementsBoundByIndex.map { $0.label }, ["Now", "Map", "Today", "Tomorrow"]); keep("Now")
        app.swipeUp(); wait(1); keep("Now, further down"); tab(app, "Now").tap(); wait(1); XCTAssertTrue(spot(app, "Options").isHittable, "Press the tab you're on and it goes back to the top")
        tab(app, "Map").tap(); XCTAssertTrue(app.webViews.buttons["Rain radar"].waitForExistence(timeout: 5)); wait(3); keep("Map")
        tab(app, "Today").tap(); expect(app, "Today"); wait(1); keep("Today")
        tab(app, "Tomorrow").tap(); expect(app, "Best times tomorrow"); wait(1); keep("Tomorrow")
        tab(app, "Now").tap(); expect(app, "Right now"); spot(app, "Tomorrow", in: app.webViews.buttons).tap() // the card at the foot of it
        expect(app, "Best times tomorrow"); XCTAssertTrue(tab(app, "Tomorrow").isSelected, "The bar should follow the page")
    }

    @MainActor func testPullingDown() throws {
        let app = try open()
        expect(app, "Right now"); drag(app, from: CGVector(dx: 0.5, dy: 0.3), to: CGVector(dx: 0.5, dy: 0.85)); expect(app, "Updated 11:0"); keep("Updated")
    }

    /// A finger along the graph says how everything rates at that time.
    @MainActor func testTimeAlongTheGraph() throws {
        let app = try open()
        expect(app, "Right now"); tab(app, "Today").tap(); expect(app, "Today"); wait(1)
        drag(app, from: CGVector(dx: 0.4, dy: 0.5), to: CGVector(dx: 0.8, dy: 0.5), hold: 1); expect(app, "At "); keep("Along the graph")
    }

    /// A card has the whole screen, so the bar goes away until it's closed.
    @MainActor func testCards() throws {
        let app = try open()
        expect(app, "Right now"); spot(app, "Swim", in: app.webViews.buttons).tap(); XCTAssertTrue(app.webViews.buttons["Close"].waitForExistence(timeout: 5)); wait(1); keep("A card")
        XCTAssertFalse(tab(app, "Map").isHittable, "The bar is still there, over the card"); app.webViews.buttons["Close"].tap(); wait(1); XCTAssertTrue(tab(app, "Map").isHittable, "The bar should come back")
    }

    @MainActor func testOnItsSide() throws {
        let app = try open()
        expect(app, "Right now"); XCUIDevice.shared.orientation = .landscapeLeft; wait(2); keep("On its side")
        XCTAssertFalse(tab(app, "Map").isHittable, "There's no bar on its side: the page shows whole")
        XCUIDevice.shared.orientation = .portrait; wait(2); XCTAssertTrue(tab(app, "Map").isHittable, "The bar should come back")
    }

    @MainActor func testLeavingAndComingBack() throws {
        let app = try open()
        expect(app, "Right now"); tab(app, "Today").tap(); wait(1); XCUIDevice.shared.press(.home); wait(2); app.activate(); wait(1)
        XCTAssertTrue(tab(app, "Today").isSelected); expect(app, "Today"); keep("Back again")
    }

    /// With nothing to open, it says so and tries again when asked.
    @MainActor func testNoInternet() throws {
        let app = try open("http://localhost:9/")
        XCTAssertTrue(app.staticTexts["Can’t reach Wally Weather"].waitForExistence(timeout: 30)); keep("Can't open"); app.buttons["Try again"].tap()
        XCTAssertTrue(app.staticTexts["Can’t reach Wally Weather"].waitForExistence(timeout: 30))
    }

    /* ---------- Helpers ---------- */
    @MainActor private func open(_ page: String? = nil) throws -> XCUIApplication {
        continueAfterFailure = false; XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication(), day = FileManager.default.temporaryDirectory.appendingPathComponent("day.js")
        try ["page", "day"].map { try String(contentsOf: XCTUnwrap(Bundle(for: Self.self).url(forResource: $0, withExtension: "txt")), encoding: .utf8) }.joined(separator: "\n").write(to: day, atomically: true, encoding: .utf8)
        app.launchArguments = ["-WallyPage", page ?? here, "-WallyPrelude", day.path, "-WallyFresh", "YES"]; app.launch()
        return app
    }
    @MainActor private func tab(_ app: XCUIApplication, _ name: String) -> XCUIElement { app.tabBars.buttons[name] }
    /// The first thing on the page that says something. (Some of its spaces keep words on one line, so any space will do.)
    @MainActor private func spot(_ app: XCUIApplication, _ words: String, in list: XCUIElementQuery? = nil) -> XCUIElement {
        (list ?? app.webViews.descendants(matching: .any)).matching(NSPredicate(format: "label LIKE %@", "*\(words.replacingOccurrences(of: " ", with: "?"))*")).firstMatch
    }
    @MainActor private func expect(_ app: XCUIApplication, _ words: String, file: StaticString = #filePath, line: UInt = #line) {
        if !spot(app, words).waitForExistence(timeout: 20) { keep("Wrong on line \(line)"); XCTFail("The page should say “\(words)”", file: file, line: line) }
    }
    @MainActor private func drag(_ app: XCUIApplication, from: CGVector, to: CGVector, hold: TimeInterval = 0) {
        app.coordinate(withNormalizedOffset: from).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: to), withVelocity: .default, thenHoldForDuration: hold)
    }
    private func wait(_ seconds: TimeInterval) { RunLoop.current.run(until: Date().addingTimeInterval(seconds)) }
    @MainActor private func keep(_ name: String) { let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); shot.name = name; shot.lifetime = .keepAlways; add(shot) }
}
