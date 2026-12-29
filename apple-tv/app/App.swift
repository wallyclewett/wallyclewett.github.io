import UIKit

@main final class App: UIResponder, UIApplicationDelegate {}

final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var screen: ScreenController? { window?.rootViewController as? ScreenController }

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = ScreenController(); window.overrideUserInterfaceStyle = .dark; window.makeKeyAndVisible()
        self.window = window
        open(options.urlContexts)
    }
    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) { open(contexts) }
    func sceneWillEnterForeground(_ scene: UIScene) { screen?.wake() }
    func sceneDidEnterBackground(_ scene: UIScene) { screen?.sleep() }

    /// A picture on the home screen opens the day it shows: wallyweather://today or wallyweather://tomorrow.
    private func open(_ contexts: Set<UIOpenURLContext>) { if let day = contexts.first?.url.host { screen?.open(day) } }
}
