import AppKit
import Network
import ServiceManagement

/// Wally Weather on a Mac: the page in a window of its own, and the wind in the menu bar.
@main final class App: NSObject, NSApplicationDelegate, NSMenuItemValidation {
    static func main() { let app = NSApplication.shared, me = App(); app.delegate = me; withExtendedLifetime(me) { app.run() } }

    private(set) lazy var window = Window()
    private(set) lazy var wind = Wind()
    private let monitor = NWPathMonitor(), drawer = UserDefaults.standard
    #if DEBUG
    private var isTesting: Bool { ProcessInfo.processInfo.environment.keys.contains { $0.hasPrefix("XCTest") } } // the tests start it by themselves, on a made-up day
    #else
    private let isTesting = false
    #endif

    func applicationDidFinishLaunching(_ notification: Notification) { if !isTesting { start() } }
    func start() {
        NSWindow.allowsAutomaticWindowTabbing = false // there's only the one window
        NSApp.mainMenu = menus()
        window.keep = { [weak self] in self?.wind.keep($0) }; wind.open = { [weak self] in self?.window.show() }
        wind.isShown = drawer.object(forKey: "wind") as? Bool ?? true
        if !(atLogin && drawer.object(forKey: "open") as? Bool == false && wind.isShown) { window.show() } // opened by hand, it always comes up. When the Mac starts it, it's as you left it
        monitor.pathUpdateHandler = { [weak self] path in let online = path.status == .satisfied; DispatchQueue.main.async { self?.reach(online) } } // it says how things are as soon as it starts, then whenever that changes
        monitor.start(queue: .main)
    }
    private func reach(_ online: Bool) { wind.isOnline = online; if online { window.page?.back() } }

    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool { window.show(); return false } // a click on its icon in the Dock
    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { !isTesting && !wind.isShown } // the wind stays up when the window's closed. Without it there'd be nothing left
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { window.remember() }

    /// Whether the Mac opened this by itself, because you've just logged in.
    private var atLogin: Bool {
        let event = NSAppleEventManager.shared().currentAppleEvent
        return event?.eventID == AEEventID(kAEOpenApplication) && event?.paramDescriptor(forKeyword: AEKeyword(keyAEPropData))?.enumCodeValue == OSType(keyAELaunchedAsLogInItem)
    }

    /* ---------- The menus ---------- */
    private func menus() -> NSMenu {
        let name = Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? "Wally Weather", bar = NSMenu()
        func item(_ title: String, _ action: Selector, _ key: String = "", _ with: NSEvent.ModifierFlags = .command, mine: Bool = false) -> NSMenuItem {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: key); item.keyEquivalentModifierMask = with; item.target = mine ? self : nil; return item
        }
        @discardableResult func add(_ title: String, _ items: NSMenuItem...) -> NSMenu { let top = NSMenuItem(), list = NSMenu(title: title); for item in items { list.addItem(item) }; top.submenu = list; bar.addItem(top); return list }
        add(name, item("About \(name)", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(),
            item("Show Wind in Menu Bar", #selector(showWind), mine: true), item("Open at Login", #selector(openAtLogin), mine: true), .separator(),
            item("Hide \(name)", #selector(NSApplication.hide(_:)), "h"), item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), item("Show All", #selector(NSApplication.unhideAllApplications(_:))), .separator(),
            item("Quit \(name)", #selector(NSApplication.terminate(_:)), "q"))
        add("Edit", item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "z", [.command, .shift]), .separator(), // without these, copy and paste don't work in the feedback card
            item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"), item("Paste", #selector(NSText.paste(_:)), "v"), item("Select All", #selector(NSText.selectAll(_:)), "a"))
        add("View", item("Today", #selector(today), "1", mine: true), item("Tomorrow", #selector(tomorrow), "2", mine: true), .separator(),
            item("Reload", #selector(reload), "r", mine: true), .separator(),
            item("Keep Screen Awake in Full Screen", #selector(keepAwake), mine: true), item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]))
        NSApp.windowsMenu = add("Window", item("Close", #selector(NSWindow.performClose(_:)), "w"), item("Minimise", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Zoom", #selector(NSWindow.performZoom(_:))), .separator(),
            item(Window.title, #selector(show), "0", mine: true))
        return bar
    }
    func validateMenuItem(_ item: NSMenuItem) -> Bool { // ticks what's on
        let on: Bool
        switch item.action {
        case #selector(showWind): on = wind.isShown
        case #selector(openAtLogin): on = SMAppService.mainApp.status == .enabled
        case #selector(keepAwake): on = window.keepsAwake
        case #selector(today): on = window.page?.day == 0
        case #selector(tomorrow): on = window.page?.day == 1
        default: return true
        }
        item.state = on ? .on : .off; return true
    }
    @objc private func show() { window.show() }
    @objc private func today() { window.show(day: 0) }
    @objc private func tomorrow() { window.show(day: 1) }
    @objc private func reload() { window.page?.reload(); wind.look() }
    @objc private func keepAwake() { window.keepsAwake.toggle() }
    @objc private func showWind() { wind.isShown.toggle(); drawer.set(wind.isShown, forKey: "wind") }
    @objc private func openAtLogin() {
        let login = SMAppService.mainApp
        do { if login.status == .enabled { try login.unregister() } else { try login.register() } } catch {
            let alert = NSAlert(); alert.messageText = "Your Mac wouldn’t change that"; alert.informativeText = "You can do it yourself, in System Settings > General > Login Items."
            alert.addButton(withTitle: "Open Login Items"); alert.addButton(withTitle: "Cancel")
            if alert.runModal() == .alertFirstButtonReturn { SMAppService.openSystemSettingsLoginItems() }
        }
    }
}
