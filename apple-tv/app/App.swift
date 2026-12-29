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
        note("connected")
        open(options.urlContexts)
    }
    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) { open(contexts) }
    func sceneWillEnterForeground(_ scene: UIScene) { note("coming to the front"); screen?.wake() }
    func sceneDidBecomeActive(_ scene: UIScene) { note("active"); screen?.arrive() }
    func sceneWillResignActive(_ scene: UIScene) { note("no longer active"); screen?.leave() }
    func sceneDidEnterBackground(_ scene: UIScene) { note("in the background"); screen?.sleep() }

    /// A picture on the home screen opens the day it shows: wallyweather://today or wallyweather://tomorrow.
    private func open(_ contexts: Set<UIOpenURLContext>) { if let day = contexts.first?.url.host { note("ASKED FOR \(day)"); screen?.open(day) } }
}

func note(_ text: String) {
    #if DEBUG
    let line = Data((String(format: "%9.3f  ", ProcessInfo.processInfo.systemUptime) + text + "\n").utf8), file = URL(fileURLWithPath: "/tmp/wally-app.txt")
    if let old = try? FileHandle(forWritingTo: file) { old.seekToEndOfFile(); old.write(line); try? old.close() } else { try? line.write(to: file) }
    #endif
}
