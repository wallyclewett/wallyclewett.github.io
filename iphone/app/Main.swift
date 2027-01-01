import UIKit
import WebKit

/// One of the screens the bar along the bottom picks between. The page says what they are, so a change to them needs no new app.
struct Tab: Codable, Equatable {
    let id, name, icon: String

    init(id: String, name: String, icon: String) { self.id = id; self.name = name; self.icon = icon }
    init?(_ said: [String: Any]) {
        guard let id = said["id"] as? String, let name = said["name"] as? String, let icon = said["icon"] as? String else { return nil }
        self.init(id: id, name: name, icon: icon)
    }
    /// As they were last time, so the bar is there from the start.
    static var kept: [Tab] {
        get { UserDefaults.standard.data(forKey: "tabs").flatMap { try? JSONDecoder().decode([Tab].self, from: $0) } ?? [] }
        set { UserDefaults.standard.set(try? JSONEncoder().encode(newValue), forKey: "tabs") }
    }
}

/// The bar along the bottom, with the page behind it. All the tabs share the one page, which moves into whichever is showing.
/// On an iPad, or with a phone on its side, the page asks for no tabs, and the bar goes away.
final class Main: UITabBarController, UITabBarControllerDelegate, UIViewControllerAnimatedTransitioning {
    private let page = Page()
    private var places: [Tab] = [], bare = true, covered = false, asking = 0 // the bar's tabs, whether the page wants no bar, or has one of its own cards open, and how many tabs it's yet to show
    private var style = UIUserInterfaceStyle.dark { didSet { if page.isOpen { overrideUserInterfaceStyle = style } } } // it's dark until the page is up, to go with the cover
    private let tick = UISelectionFeedbackGenerator(), tap = UIImpactFeedbackGenerator(style: .light)

    override func viewDidLoad() {
        super.viewDidLoad()
        delegate = self; view.backgroundColor = .deep; overrideUserInterfaceStyle = style
        tabBar.tintColor = UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.18, green: 0.78, blue: 0.59, alpha: 1) : UIColor(red: 0.03, green: 0.47, blue: 0.36, alpha: 1) }
        if #available(iOS 26, *) { tabBarMinimizeBehavior = .never } else { let solid = UITabBarAppearance(); solid.configureWithDefaultBackground(); tabBar.scrollEdgeAppearance = solid }
        page.said = { [weak self] in self?.hear($0) }; page.leave = { [weak self] in self?.present($0, animated: true) }; page.opened = { [weak self] in if let self { overrideUserInterfaceStyle = style } }
        Nudges.shared.tell = { [weak self] in self?.page.ask("nudged", $0) }; Where.shared.tell = { [weak self] in self?.page.ask("where", $0) }
        fit(UIDevice.current.userInterfaceIdiom == .phone ? Tab.kept : [])
        page.load()
    }
    override var childForStatusBarStyle: UIViewController? { nil }
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent } // the top of every screen is dark

    /// Opens one of the tabs, or one of the page's cards ("radar", say), as soon as the page is up.
    func go(_ place: String) {
        if let i = places.firstIndex(where: { $0.id == place }) { selectedIndex = i }
        page.ask("show", place); page.ask("open", place) // it only does the one it knows
    }

    /* ---------- The bar ---------- */
    private func fit(_ next: [Tab]) {
        bare = next.isEmpty; defer { hide(animated: false) }
        guard viewControllers == nil || !bare && next != places else { return } // on its side a phone only hides them
        let was = places.indices.contains(selectedIndex) ? places[selectedIndex].id : nil
        places = next
        setViewControllers((bare ? [Tab(id: "", name: "Wally Weather", icon: "sun.max.fill")] : next).map { tab in
            let frame = Frame(page)
            frame.tabBarItem = UITabBarItem(title: tab.name, image: UIImage(systemName: tab.icon) ?? UIImage(systemName: "circle.fill"), selectedImage: nil)
            return frame
        }, animated: false)
        selectedIndex = next.firstIndex { $0.id == was } ?? 0
    }
    private func hide(animated: Bool = true) {
        let away = bare || covered
        if #available(iOS 18, *) { setTabBarHidden(away, animated: animated) } else { tabBar.isHidden = away }
    }
    /// Press the tab you're on and it goes back to the top.
    func tabBarController(_ bar: UITabBarController, shouldSelect next: UIViewController) -> Bool { if next === selectedViewController { page.ask("top") }; return true }
    func tabBarController(_ bar: UITabBarController, didSelect next: UIViewController) {
        guard places.indices.contains(selectedIndex) else { return }
        asking += 1; page.ask("show", places[selectedIndex].id) { [weak self] in self?.asking -= 1 }
    }
    // The page changes at once by itself. The bar's own fade would show the empty tab the page has just left.
    func tabBarController(_ bar: UITabBarController, animationControllerForTransitionFrom old: UIViewController, to next: UIViewController) -> UIViewControllerAnimatedTransitioning? { self }
    func transitionDuration(using context: UIViewControllerContextTransitioning?) -> TimeInterval { 0 }
    func animateTransition(using context: UIViewControllerContextTransitioning) {
        if let next = context.view(forKey: .to) { next.frame = context.containerView.bounds; context.containerView.addSubview(next) }
        context.completeTransition(true)
    }

    /* ---------- What the page says: see wallyweather/phone.js ---------- */
    private func hear(_ said: [String: Any]) {
        Nudges.shared.hear(said); Where.shared.hear(said)
        if let list = said["tabs"] as? [[String: Any]] {
            let next = list.compactMap(Tab.init); fit(next)
            if !next.isEmpty { Tab.kept = next }
        }
        if asking == 0, let id = said["tab"] as? String, let i = places.firstIndex(where: { $0.id == id }), i != selectedIndex { selectedIndex = i }
        if let open = said["sheet"] as? Bool, open != covered { covered = open; hide() }
        if let look = said["look"] as? [String: Any] { style = look["dark"] as? Bool == true ? .dark : .light }
        switch said["feel"] as? String { case "tick": tick.selectionChanged(); case "tap": tap.impactOccurred(); default: break }
    }
}

/// One tab. It has nothing of its own: the page moves in when it's about to show.
final class Frame: UIViewController {
    private let page: Page

    init(_ page: Page) { self.page = page; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { fatalError("Not from a storyboard") }

    override func viewDidLoad() { super.viewDidLoad(); view.backgroundColor = .deep }
    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        guard page.view.superview !== view else { return }
        page.view.frame = view.bounds; page.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]; view.addSubview(page.view)
        setContentScrollView(page.web.scrollView, for: .bottom)
    }
}
