import UIKit

@main final class App: UIResponder, UIApplicationDelegate {}

final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var main: Main? { window?.rootViewController as? Main }

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene), main = Main()
        window.rootViewController = main; window.makeKeyAndVisible(); self.window = window
        if let place = options.shortcutItem?.type ?? options.urlContexts.first?.url.host { main.go(place) }
    }
    /// wallyweather://map opens the map, and so on: see `go`.
    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) { if let place = contexts.first?.url.host { main?.go(place) } }
    /// The menu under the app's icon, on the home screen. It's in config/App-Info.plist.
    func windowScene(_ windowScene: UIWindowScene, performActionFor item: UIApplicationShortcutItem) async -> Bool { main?.go(item.type); return true }
}
