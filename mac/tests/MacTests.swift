import AppKit
import WebKit
import XCTest
@testable import WallyWeather

/// Starts the real app on a made-up day (11:05 am, with a sea breeze: see page.txt and day.txt), works it by its own menus and buttons, and keeps a picture of each thing.
/// The page comes from this Mac, so the tests see the version that's here and not the one on the website. They serve it themselves, and can stop, which is how "no internet" gets tested.
/// None of it touches the app you use: the build that's tested has a name and settings of its own. It does open windows, and one test fills the screen for a few seconds.
@MainActor final class MacTests: XCTestCase {
    private let here = "http://localhost:8126/wallyweather/", nowhere = "http://localhost:8199/" // where nothing answers
    private let drawer = UserDefaults.standard, noon = ISO8601DateFormatter().date(from: "2026-12-29T12:00:00+10:00")!
    private var server: Process?
    private var app: App { NSApp.delegate as! App }
    private var page: Page { app.window.page! }

    /// The website's monitor layout with nothing to scroll, both days from the View menu, and the same place on the screen after it's been closed.
    func testTheWindow() async throws {
        try await serve(); try start(here); try await until("It should open") { app.window.page?.isOpen == true }
        try await until("It should have the made-up day on it") { await page.says("Right now") }
        let fits = await page.is("matchMedia('(min-width: 1000px) and (min-aspect-ratio: 5/4)').matches && document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth")
        XCTAssertTrue(fits, "It should have the monitor's layout, with nothing to scroll"); try await pause(2); await keep(page.web, "The window")
        XCTAssertTrue(isTicked("View", "Today")); try press("View", "Tomorrow"); try await until("It should show tomorrow") { page.day == 1 }; XCTAssertTrue(isTicked("View", "Tomorrow")); XCTAssertFalse(isTicked("View", "Today")); try await pause(1); await keep(page.web, "Tomorrow")
        try press("View", "Today"); try await until("It should show today again") { page.day == 0 }
        let own = await page.is("'serviceWorker' in navigator"); note("Does macOS let the page keep a copy of itself? \(own ? "Yes" : "No, so it opens from the Mac's own copy")")

        let window = try XCTUnwrap(page.view.window), place = NSRect(x: window.frame.minX + 24, y: window.frame.minY - 12, width: window.frame.width - 40, height: window.frame.height - 30)
        window.setFrame(place, display: true); try await pause(1.5); window.close(); XCTAssertNil(app.window.page, "Closing it should let the page go")
        try press("Window", Window.title); XCTAssertEqual(page.view.window?.frame, place, "It should come back where it was")
    }

    /// With no internet it opens on the last copy the Mac kept, tide tables and all.
    func testNoInternet() async throws {
        try await serve(); try start(here); try await until("It should open") { await page.says("Right now") }
        try await until("All of it should be here") { await page.is("document.readyState === 'complete' && [...document.images].every(i => i.complete)") }; try await pause(10) // it keeps its copy a few seconds after it opens
        page.view.window?.close(); stop()
        let later = "{ const was = Date.now, on = 6e5; Date.now = () => was() + on; Object.defineProperty(navigator, 'onLine', { get: () => false }); const own = fetch; window.fetch = (url, how) => /^https:/.test(url) ? Promise.reject(new TypeError('No internet')) : own(url, how); }" // ten minutes on
        try start(here, later); try await until("It should open with no internet", within: 40) { app.window.page?.isOpen == true }
        XCTAssertNil(page.trouble); try await until("It should show the last weather it saw") { await page.says("Right now") }; try await pause(2); await keep(page.web, "No internet")
        let whole = await page.is("document.styleSheets.length > 0 && getComputedStyle(document.documentElement).getPropertyValue('--deep') !== '' && [...document.images].every(i => i.complete && i.naturalWidth)"); XCTAssertTrue(whole, "It should have its colours and its pictures")
        for words in ["No internet, showing data from 11:05 am", "High at 12:54 pm"] { let said = await page.says(words); XCTAssertTrue(said, "It should say “\(words)”") }
    }

    /// The very first time, with nothing to open, it says so. Once there's something, its button opens it.
    func testNothingToOpen() async throws {
        try start(here); try await until("It should say it can't open", within: 40) { page.trouble == "Can’t reach Wally Weather" }; XCTAssertFalse(page.isOpen); keep(page.view, "Can't open")
        func find(_ view: NSView) -> NSButton? { for it in view.subviews { if let it = it as? NSButton ?? find(it), it.title == "Try Again" { return it } }; return nil }
        try await serve(); try XCTUnwrap(find(page.view), "There's no Try Again button").performClick(nil); try await until("It should open") { page.isOpen }; XCTAssertNil(page.trouble)
    }

    /// The screen stays on while the page fills it, and it opens that way next time.
    func testFullScreen() async throws {
        try await serve(); try start(here); try await until("It should open") { app.window.page?.isOpen == true }; XCTAssertFalse(try isHeldAwake())
        try press("View", "Enter Full Screen"); try await until("It should fill the screen") { drawer.bool(forKey: "full") }; try await until("The screen should stay on") { (try? isHeldAwake()) == true }; try await pause(1); await keep(page.web, "Full screen")
        try press("View", "Keep Screen Awake in Full Screen"); XCTAssertFalse(try isHeldAwake(), "The switch should let it go to sleep"); try press("View", "Keep Screen Awake in Full Screen"); XCTAssertTrue(try isHeldAwake())
        page.view.window?.close(); XCTAssertFalse(try isHeldAwake()); try await pause(2)
        try press("Window", Window.title); try await until("It should open full screen") { page.view.window?.styleMask.contains(.fullScreen) == true }; try await until("And settle") { (try? isHeldAwake()) == true }
        try press("View", "Enter Full Screen"); try await until("It should come back to a window") { !drawer.bool(forKey: "full") }; XCTAssertFalse(try isHeldAwake())
    }

    /// The wind on the Passage, for the first hour. After that it says what time it's from, and then it says nothing.
    func testTheWind() async throws {
        try start(nowhere); let button = try XCTUnwrap(app.wind.item?.button); try await until("It should find the wind") { button.toolTip != "Loading the wind" }
        func expect(_ minutes: Double, _ title: String, _ said: String, faint: Bool, line: UInt = #line) {
            app.wind.show(at: noon.addingTimeInterval(minutes * 60)); XCTAssertEqual(plain(button.title), title, line: line); XCTAssertEqual(plain(button.accessibilityLabel()), said, line: line); XCTAssertEqual(plain(button.toolTip), said, line: line)
            XCTAssertEqual(button.appearsDisabled, faint, line: line); XCTAssertNotNil(button.image, line: line); button.superview?.layoutSubtreeIfNeeded(); keep(button, "Menu bar: \(said)")
        }
        expect(-55, "13", "Wind on the Passage 13 knots NE at 11 am", faint: false)
        expect(1, "13 at 11 am", "Wind on the Passage 13 knots NE at 11 am, and nothing since", faint: true)
        expect(121, "", "No wind reading since 11 am", faint: true)
    }

    /// The panel opens under the wind, as tall as what's in it, and its button opens the window.
    func testThePanel() async throws {
        try await serve(); try start(here); let button = try XCTUnwrap(app.wind.item?.button), web = try XCTUnwrap(app.wind.panel?.web); try await until("The panel should have the day on it") { await web.says("Right now") }
        for words in ["On the Passage", "Gusts to 17", "Airport 12 kn NE, 11 am", "Cape Moreton 18 kn NE", "Sail", "Golden Beach, until 5:30 pm", "Later today", "Open Wally Weather"] { let said = await web.says(words); XCTAssertTrue(said, "The panel should say “\(words)”") }
        page.view.window?.close(); button.performClick(nil); try await until("The panel should open") { web.window?.isVisible == true }; try await pause(1)
        let fits = await web.is("Math.abs(document.body.getBoundingClientRect().height - innerHeight) < 1.5 && innerWidth === 340"); XCTAssertTrue(fits, "The panel should be as tall as what's in it"); await keep(web, "The panel")
        _ = await web.is("document.getElementById('open').click(), true"); try await until("Its button should open the window") { app.window.page != nil }; try await until("And shut the panel") { web.window?.isVisible != true }
    }

    /// What you switch off on the page stays off in the panel.
    func testSwitchedOff() async throws {
        try await serve(); try start(here); let web = try XCTUnwrap(app.wind.panel?.web); try await until("The panel should have the day on it") { await web.says("Golden Beach, until 5:30 pm") }; try await until("It should open") { app.window.page?.isOpen == true }
        _ = await page.is("localStorage.setItem('off', '[\"sail\",\"surf\",\"pool\"]'), true"); try await until("Sailing should go from the panel") { await !web.says("Sail") }; let still = await web.says("Swim"); XCTAssertTrue(still); XCTAssertEqual(drawer.string(forKey: "wally-off"), #"["sail","surf","pool"]"#); await keep(web, "Sailing, surfing and the pool switched off")
    }

    /// The menus have what they should, and nothing else.
    func testTheMenus() throws {
        try start(nowhere); func titles(_ name: String) throws -> [String] { try list(name).items.filter { !$0.isSeparatorItem && !$0.isHidden }.map(\.title) }
        XCTAssertEqual(try titles("View"), ["Today", "Tomorrow", "Reload", "Keep Screen Awake in Full Screen", "Enter Full Screen"]); XCTAssertEqual(Array(try titles("Wally Weather").prefix(3)), ["About Wally Weather", "Show Wind in Menu Bar", "Open at Login"])
        XCTAssertTrue(isTicked("Wally Weather", "Show Wind in Menu Bar")); try press("Wally Weather", "Show Wind in Menu Bar"); XCTAssertNil(app.wind.item, "The wind should go from the menu bar"); XCTAssertFalse(isTicked("Wally Weather", "Show Wind in Menu Bar"))
        try press("Wally Weather", "Show Wind in Menu Bar"); XCTAssertNotNil(app.wind.item, "And come back")
    }

    /* ---------- Starting and stopping ---------- */
    override func setUp() async throws {
        await WKWebsiteDataStore.default().removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast); drawer.removePersistentDomain(forName: try XCTUnwrap(Bundle.main.bundleIdentifier))
    }
    override func tearDown() async throws {
        if let window = app.window.page?.view.window { if window.styleMask.contains(.fullScreen) { window.toggleFullScreen(nil); try await pause(2) }; window.close() }
        app.wind.isShown = false; stop()
    }
    /// Starts the app as it starts by itself. `more` goes after the made-up day, for the page. The sums behind the wind have a day of their own, but go by the real list of what's switched off.
    private func start(_ home: String, _ more: String = "") throws {
        func words(_ name: String) throws -> String { try String(contentsOf: XCTUnwrap(Bundle(for: Self.self).url(forResource: name, withExtension: "txt")), encoding: .utf8) }
        func write(_ parts: String..., to name: String) throws -> String { let file = FileManager.default.temporaryDirectory.appendingPathComponent(name); try parts.joined(separator: "\n").write(to: file, atomically: true, encoding: .utf8); return file.path }
        drawer.set(home, forKey: "WallyPage"); drawer.set(try write(words("page"), words("day"), more, to: "page.js"), forKey: "WallyPrelude")
        drawer.set(try write("const saved = tv.saved;", words("day"), "tv.saved = saved;", to: "day.js"), forKey: "WallyDay"); app.start()
    }
    /// Serves the repository, the way the website does.
    private func serve() async throws {
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent(), it = Process(); it.executableURL = URL(fileURLWithPath: "/usr/bin/python3")
        it.arguments = ["-m", "http.server", "8126", "--bind", "localhost", "--directory", root.path]; it.standardOutput = FileHandle.nullDevice; it.standardError = FileHandle.nullDevice; try it.run(); server = it
        let url = try XCTUnwrap(URL(string: here)); try await until("This Mac should serve the page") { ((try? await URLSession.shared.data(from: url))?.1 as? HTTPURLResponse)?.statusCode == 200 }
    }
    private func stop() { server?.terminate(); server?.waitUntilExit(); server = nil }

    /* ---------- The menus ---------- */
    private func list(_ name: String) throws -> NSMenu { let list = try XCTUnwrap(NSApp.mainMenu?.items.first { $0.submenu?.title == name }?.submenu, "There's no \(name) menu"); list.update(); return list }
    private func press(_ menu: String, _ item: String) throws {
        let list = try list(menu), at = list.items.firstIndex { $0.title == item || item == "Enter Full Screen" && $0.title == "Exit Full Screen" }; list.performActionForItem(at: try XCTUnwrap(at, "There's no \(item) in \(menu)"))
    }
    private func isTicked(_ menu: String, _ item: String) -> Bool { (try? list(menu).items.first { $0.title == item })?.state == .on }

    /* ---------- Helpers ---------- */
    private struct Missing: LocalizedError { let errorDescription: String? }
    private func until(_ what: String, within seconds: TimeInterval = 20, _ done: () async -> Bool) async throws {
        let end = Date().addingTimeInterval(seconds); while await !done() { if Date() > end { throw Missing(errorDescription: what) }; try await pause(0.1) }
    }
    private func pause(_ seconds: TimeInterval) async throws { try await Task.sleep(nanoseconds: UInt64(seconds * 1e9)) }
    /// Whether this app is keeping the screen on, by the Mac's own list.
    private func isHeldAwake() throws -> Bool {
        let ask = Process(), pipe = Pipe(); ask.executableURL = URL(fileURLWithPath: "/usr/bin/pmset"); ask.arguments = ["-g", "assertions"]; ask.standardOutput = pipe; try ask.run()
        return String(decoding: pipe.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self).contains("The page fills the screen")
    }
    private func keep(_ web: WKWebView, _ name: String) async { await withCheckedContinuation { (then: CheckedContinuation<Void, Never>) in web.takeSnapshot(with: nil) { image, _ in if let image { self.keep(image, name) }; then.resume() } } }
    private func keep(_ view: NSView, _ name: String) { if let dots = view.bitmapImageRepForCachingDisplay(in: view.bounds) { view.cacheDisplay(in: view.bounds, to: dots); let image = NSImage(size: view.bounds.size); image.addRepresentation(dots); keep(image, name) } }
    private func keep(_ image: NSImage, _ name: String) { let shot = XCTAttachment(image: image); shot.name = name; shot.lifetime = .keepAlways; add(shot) }
    private func note(_ words: String) { let note = XCTAttachment(string: words); note.name = "Note"; note.lifetime = .keepAlways; add(note); print(words) }
}

/// Some spaces keep words on one line ("11 am"), so any space will do.
private func plain(_ words: String?) -> String { (words ?? "").replacingOccurrences(of: "\u{a0}", with: " ") }
@MainActor private extension WKWebView {
    func `is`(_ what: String) async -> Bool { await withCheckedContinuation { then in evaluateJavaScript(what) { answer, _ in then.resume(returning: answer as? Bool == true) } } }
    func says(_ words: String) async -> Bool { await withCheckedContinuation { then in evaluateJavaScript("document.body.innerText") { answer, _ in then.resume(returning: plain(answer as? String).contains(words)) } } }
}
@MainActor private extension Page { func `is`(_ what: String) async -> Bool { await web.is(what) }; func says(_ words: String) async -> Bool { await web.says(words) } }
