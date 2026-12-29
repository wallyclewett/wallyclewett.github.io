import UIKit

@main final class App: UIResponder, UIApplicationDelegate {}

final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var screen: ScreenController? { window?.rootViewController as? ScreenController }

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = ScreenController(asked(options.urlContexts)); window.overrideUserInterfaceStyle = .dark; window.makeKeyAndVisible()
        self.window = window; note("connected, asked for \(asked(options.urlContexts) ?? "nothing")")
    }
    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) { note("ASKED FOR \(contexts.first?.url.host ?? "nothing")"); if let day = asked(contexts) { screen?.wake(day) } }
    func sceneWillEnterForeground(_ scene: UIScene) { note("coming to the front"); screen?.wake() }
    func sceneDidBecomeActive(_ scene: UIScene) { note("active") }
    func sceneWillResignActive(_ scene: UIScene) { note("no longer active") }
    func sceneDidEnterBackground(_ scene: UIScene) { note("in the background"); screen?.sleep() }

    /// The day that a picture on the home screen opens: wallyweather://today or wallyweather://tomorrow. The one for right now only opens the app, which starts there anyway.
    private func asked(_ contexts: Set<UIOpenURLContext>) -> String? { contexts.first?.url.host.flatMap { ["today", "tomorrow"].contains($0) ? $0 : nil } }
}

func note(_ text: String) {
    #if DEBUG
    let line = Data((String(format: "%9.3f  ", ProcessInfo.processInfo.systemUptime) + text + "\n").utf8), file = URL(fileURLWithPath: "/tmp/wally-app.txt")
    if let old = try? FileHandle(forWritingTo: file) { old.seekToEndOfFile(); old.write(line); try? old.close() } else { try? line.write(to: file) }
    #endif
}
