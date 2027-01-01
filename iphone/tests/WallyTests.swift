import CoreLocation
import UIKit
import XCTest

/// Uses the app as you would, with a pretend finger, on a made-up day (see page.txt), and keeps a picture of each screen.
/// The page comes from this Mac, so the tests see the version that's here and not the one on the website. Serve the repository's root first: python3 -m http.server 8124
/// They run on an iPhone or an iPad. An iPad has a test of its own, and skips the ones about the bar.
final class WallyTests: XCTestCase {
    private let here = "http://localhost:8124/wallyweather/", nowhere = "http://localhost:8199/" // where nothing answers

    @MainActor func testFourScreens() throws {
        try only(.phone); let app = try open()
        expect(app, "Right now"); expect(app, "Golden Beach"); XCTAssertEqual(app.tabBars.buttons.allElementsBoundByIndex.map { $0.label }, ["Now", "Map", "Today", "Tomorrow"]); keep("Now")
        app.swipeUp(); wait(1); keep("Now, further down"); tab(app, "Now").tap(); wait(1); XCTAssertTrue(spot(app, "Options").isHittable, "Press the tab you're on and it goes back to the top")
        tab(app, "Map").tap(); XCTAssertTrue(app.webViews.buttons["Rain radar"].waitForExistence(timeout: 5)); wait(3); keep("Map")
        tab(app, "Today").tap(); expect(app, "Today"); wait(1); keep("Today")
        tab(app, "Tomorrow").tap(); expect(app, "Best times tomorrow"); wait(1); keep("Tomorrow")
        tab(app, "Now").tap(); expect(app, "Right now"); app.swipeUp(); wait(1); spot(app, "Tomorrow", in: app.webViews.buttons).tap() // the card at the foot of it, up from behind the bar
        expect(app, "Best times tomorrow"); XCTAssertTrue(tab(app, "Tomorrow").isSelected, "The bar should follow the page")
    }

    @MainActor func testPullingDown() throws {
        let app = try open()
        expect(app, "Right now"); drag(app, from: CGVector(dx: 0.5, dy: 0.3), to: CGVector(dx: 0.5, dy: 0.85)); expect(app, "Updated 11:0"); keep("Updated")
    }

    /// A finger along the graph says how everything rates at that time.
    @MainActor func testTimeAlongTheGraph() throws {
        try only(.phone); let app = try open()
        expect(app, "Right now"); tab(app, "Today").tap(); expect(app, "Today"); wait(1)
        drag(app, from: CGVector(dx: 0.4, dy: 0.5), to: CGVector(dx: 0.8, dy: 0.5), hold: 1); expect(app, "At "); keep("Along the graph")
    }

    /// A card has the whole screen, so the bar goes away until it's closed.
    @MainActor func testCards() throws {
        try only(.phone); let app = try open()
        expect(app, "Right now"); spot(app, "Swim", in: app.webViews.buttons).tap(); XCTAssertTrue(app.webViews.buttons["Close"].waitForExistence(timeout: 5)); wait(1); keep("A card")
        XCTAssertFalse(reach(app, "Map"), "The bar is still there, over the card"); app.webViews.buttons["Close"].tap(); wait(1); XCTAssertTrue(reach(app, "Map"), "The bar should come back")
    }

    /// Turn it on its side and the day's graphs fill the screen, with a button in the corner for the other day.
    @MainActor func testOnItsSide() throws {
        try only(.phone); let app = try open()
        expect(app, "Right now"); XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(app.webViews.buttons["Show tomorrow"].waitForExistence(timeout: 5)); wait(1); keep("On its side"); XCTAssertFalse(reach(app, "Map"), "The graphs have the whole screen, so there's no bar")
        app.webViews.buttons["Show tomorrow"].tap(); XCTAssertTrue(app.webViews.buttons["Show today"].waitForExistence(timeout: 5)); wait(1); keep("On its side, tomorrow")
        drag(app, from: CGVector(dx: 0.4, dy: 0.6), to: CGVector(dx: 0.7, dy: 0.6), hold: 1); expect(app, "At "); keep("On its side, along the graph")
        XCUIDevice.shared.orientation = .portrait; wait(2); XCTAssertTrue(reach(app, "Map"), "The bar should come back"); XCTAssertTrue(tab(app, "Now").isSelected, "And it's on the screen you left"); expect(app, "Right now")
    }

    /// An iPad has room for everything at once, so there's no bar, upright or on its side. The strip behind its clock and battery stays dark, whatever's below it.
    @MainActor func testOnAnIPad() throws {
        try only(.pad); let app = try open()
        expect(app, "Right now"); expect(app, "Golden Beach"); wait(2); keep("iPad"); XCTAssertFalse(reach(app, "Map"), "Everything's on show, so there's no bar"); app.swipeUp(); wait(1); keep("iPad, further down")
        XCUIDevice.shared.orientation = .landscapeLeft; wait(2); expect(app, "Right now"); keep("iPad, on its side"); XCTAssertFalse(reach(app, "Map"), "There's no bar on its side either")
        spot(app, "Swim", in: app.webViews.buttons).tap(); XCTAssertTrue(app.webViews.buttons["Close"].waitForExistence(timeout: 5)); wait(1); keep("iPad, a card"); app.webViews.buttons["Close"].tap(); XCUIDevice.shared.orientation = .portrait
    }

    @MainActor func testLeavingAndComingBack() throws {
        try only(.phone); let app = try open()
        expect(app, "Right now"); tab(app, "Today").tap(); wait(1); XCUIDevice.shared.press(.home); wait(2); app.activate(); wait(1)
        XCTAssertTrue(tab(app, "Today").isSelected); expect(app, "Today"); keep("Back again")
    }

    /// Press the arrow on the map and say yes, and a blue dot shows where you are. The pretend iPhone is at Golden Beach.
    @MainActor func testWhereYouAre() throws {
        try only(.phone); XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: -26.8149, longitude: 153.1221)); let app = try open()
        expect(app, "Right now"); tab(app, "Map").tap(); let arrow = spot(app, "Show where I am", in: app.webViews.buttons); XCTAssertTrue(arrow.waitForExistence(timeout: 10)); arrow.tap(); allow("Allow While Using App")
        expect(app, "You’re at Golden Beach"); wait(1); keep("Where you are")
    }

    /// Flip the switch on a card, and iOS says when it's good, ahead of time and with the app shut. Press what it says and that card opens.
    @MainActor func testNudges() throws {
        let app = try open(at: "2026-12-30T11:59:20+10:00")
        expect(app, "Right now"); spot(app, "Sail", in: app.webViews.buttons).tap(); XCTAssertTrue(app.webViews.switches.firstMatch.waitForExistence(timeout: 5)); app.webViews.switches.firstMatch.tap(); allow()
        expect(app, "Next at 12 pm"); wait(1); keep("Nudge me"); XCUIDevice.shared.press(.home)
        nudge("Great sail from 1 pm").tap(); expect(app, "Nudge me when"); expect(app, "at Golden Beach"); keep("What it opened")
    }

    /// With no page to ask, the app's own copy of its sums finds what to say. A real iPhone picks when it looks, so here it's told to as soon as it opens, and the page is kept out of it.
    @MainActor func testLookingAgain() throws { _ = try open(nowhere, at: "2026-12-29T19:20:00+10:00", more: ["-WallyLook", "YES"], asked: #"["surf","swim","sail"]"#); allow(); nudge("Tomorrow: surf and swim") }

    /// Say yes to a good morning at the foot of the Now screen, and it's there at 6. Press it and the Now screen opens.
    @MainActor func testGoodMorning() throws {
        try only(.phone); let app = try open(at: "2026-12-30T05:58:00+10:00")
        expect(app, "Right now"); let yes = spot(app, "Turn on", in: app.webViews.buttons); XCTAssertTrue(yes.waitForExistence(timeout: 10)); for _ in 0..<5 where !yes.isHittable { app.swipeUp() }
        keep("The offer"); yes.tap(); allow(); expect(app, "6 am today"); wait(1); keep("A good morning, switched on"); XCUIDevice.shared.press(.home)
        nudge("Good morning", within: 130).tap(); expect(app, "Right now")
    }

    /// And by itself, with no page: the hour's only just gone, so it's said at once.
    @MainActor func testGoodMorningByItself() throws { _ = try open(nowhere, at: "2026-12-30T06:20:00+10:00", more: ["-WallyLook", "YES"], morning: "6"); allow(); nudge("Good morning") }

    /// With nothing to open, it says so and tries again when asked.
    @MainActor func testNoInternet() throws {
        let app = try open(nowhere)
        XCTAssertTrue(app.staticTexts["Can’t reach Wally Weather"].waitForExistence(timeout: 30)); keep("Can't open"); app.buttons["Try again"].tap()
        XCTAssertTrue(app.staticTexts["Can’t reach Wally Weather"].waitForExistence(timeout: 30))
    }

    /* ---------- Helpers ---------- */
    @MainActor private func only(_ kind: UIUserInterfaceIdiom) throws { try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == kind, "For the other kind of device") }
    /// The made-up day starts at 11:05 am. `at` starts it at another time. The page and the app's own sums each get a copy, and `asked` and `morning` are what the sums find you've asked to be told about.
    @MainActor private func open(_ page: String? = nil, at time: String? = nil, more: [String] = [], asked: String = "[]", morning: String = "") throws -> XCUIApplication {
        continueAfterFailure = false; XCUIDevice.shared.orientation = .portrait
        func words(_ name: String) throws -> String { try String(contentsOf: XCTUnwrap(Bundle(for: Self.self).url(forResource: name, withExtension: "txt")), encoding: .utf8) }
        func write(_ parts: String..., to name: String) throws -> String { let file = FileManager.default.temporaryDirectory.appendingPathComponent(name); try parts.joined(separator: "\n").write(to: file, atomically: true, encoding: .utf8); return file.path }
        let app = XCUIApplication(), clock = time.map { "{ const was = Date.now, on = Date.parse('\($0)') - was(); Date.now = () => was() + on; }" } ?? "", kept = "tv.saved = name => name === 'nudge' ? '\(asked)' : name === 'morning' ? '\(morning)' : null;"
        app.launchArguments = ["-WallyPage", page ?? here, "-WallyPrelude", try write(words("page"), words("day"), clock, to: "page.js"), "-WallyDay", try write(words("day"), clock, kept, to: "day.js"), "-WallyFresh", "YES"] + more; app.launch()
        return app
    }
    @MainActor private var home: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.springboard") }
    /// iOS only asks the first time.
    @MainActor private func allow(_ words: String = "Allow") { let yes = home.buttons[words]; if yes.waitForExistence(timeout: 6) { yes.tap() } }
    @discardableResult @MainActor private func nudge(_ words: String, within time: TimeInterval = 70, file: StaticString = #filePath, line: UInt = #line) -> XCUIElement {
        let found = home.descendants(matching: .any).matching(says(words)).firstMatch
        if found.waitForExistence(timeout: time) { keep("A nudge") } else { keep("No nudge"); XCTFail("iOS should have said “\(words)”", file: file, line: line) }
        return found
    }
    @MainActor private func tab(_ app: XCUIApplication, _ name: String) -> XCUIElement { app.tabBars.buttons[name] }
    /// Whether that tab is there to press.
    @MainActor private func reach(_ app: XCUIApplication, _ name: String) -> Bool { let it = tab(app, name); return it.exists && it.isHittable }
    /// Some spaces keep words on one line ("11 am"), so any space will do.
    private func says(_ words: String) -> NSPredicate { NSPredicate(format: "label LIKE %@", "*\(words.replacingOccurrences(of: " ", with: "?"))*") }
    /// The first thing on the page that says something.
    @MainActor private func spot(_ app: XCUIApplication, _ words: String, in list: XCUIElementQuery? = nil) -> XCUIElement {
        (list ?? app.webViews.descendants(matching: .any)).matching(says(words)).firstMatch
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
