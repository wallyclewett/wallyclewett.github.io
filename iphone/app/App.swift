import UIKit

@main final class App: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool { Nudges.shared.start(); return true }
}

final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var main: Main? { window?.rootViewController as? Main }

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene), main = Main()
        window.rootViewController = main; window.makeKeyAndVisible(); self.window = window
        if let place = options.shortcutItem?.type ?? options.urlContexts.first?.url.host { main.go(place) }
        Nudges.shared.go = { [weak main] in main?.go($0) }
    }
    func sceneDidBecomeActive(_ scene: UIScene) { Nudges.shared.back(); Where.shared.back() }
    func sceneDidEnterBackground(_ scene: UIScene) { Nudges.shared.later(); Where.shared.away() }
    /// wallyweather://map opens the map, and so on: see `go`.
    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) { if let place = contexts.first?.url.host { main?.go(place) } }
    /// The menu under the app's icon, on the home screen. It's in config/App-Info.plist.
    func windowScene(_ windowScene: UIWindowScene, performActionFor item: UIApplicationShortcutItem, completionHandler done: @escaping (Bool) -> Void) { main?.go(item.type); done(true) }
}
