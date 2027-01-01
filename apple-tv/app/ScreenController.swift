import TVServices
import UIKit

/// The whole screen: the map, the stage over it, and an unseen view over each part the remote can go to.
final class ScreenController: UIViewController {
    private let stage = Stage(scale: UIScreen.main.scale, still: ScreenController.still), map = MapView(frame: CGRect(x: 0, y: 0, width: 726, height: 1080)), back = CAGradientLayer()
    private lazy var brain = Brain(painted: { [weak self] in self?.stage.keep($0, $1) }, shown: { [weak self] in self?.take($0) })
    private var spots: [String: Spot] = [:], listed = Set<String>(), home = true, day = "today", set = "", asleep = false
    private var place: String? // where the remote belongs. When the app comes back, the Apple TV puts it where it last was, which may be somewhere else
    private var held = Set<UIPress>(), repeating: Timer?, rising: Timer?, dozing: Timer?, pressed = Date(), swiped: CGFloat = 0, swiping = false
    private let above = UIFocusGuide(), below = UIFocusGuide(), waiting = Spot("") // `waiting` has the remote until there's somewhere to go
    private lazy var deep = above.heightAnchor.constraint(equalToConstant: 58)
    private var said = "" // the last thing VoiceOver was given to say

    /// `day` is the one to open on, if a picture on the home screen has asked for it.
    init(_ day: String?) { place = day; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        back.colors = [Colour("#04304f").cg, Colour("#052a47").cg, Colour("#041d33").cg]; back.locations = [560.0 / 1920, 900.0 / 1920, 1].map { NSNumber(value: $0) }
        back.startPoint = CGPoint(x: 0, y: 0.5); back.endPoint = CGPoint(x: 1, y: 0.5); back.frame = CGRect(x: 0, y: 0, width: 1920, height: 1080)
        view.layer.addSublayer(back); view.addSubview(map); view.layer.addSublayer(stage.layer)
        waiting.frame = CGRect(x: 900, y: 1, width: 1, height: 1); view.addSubview(waiting)

        // Unseen strips above and below the switch between Water and Shore, which send the remote on: see `steer`.
        for (strip, top) in [(above, CGFloat(133)), (below, 191)] {
            view.addLayoutGuide(strip)
            NSLayoutConstraint.activate([strip.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 736), strip.trailingAnchor.constraint(equalTo: view.trailingAnchor), strip.topAnchor.constraint(equalTo: view.topAnchor, constant: top)])
        }
        NSLayoutConstraint.activate([deep, below.heightAnchor.constraint(equalToConstant: 6)])

        let finger = UIPanGestureRecognizer(target: self, action: #selector(swipe(_:)))
        finger.allowedTouchTypes = [NSNumber(value: UITouch.TouchType.indirect.rawValue)]; finger.cancelsTouchesInView = false
        view.addGestureRecognizer(finger)
        NotificationCenter.default.addObserver(self, selector: #selector(calm), name: UIAccessibility.reduceMotionStatusDidChangeNotification, object: nil)
        settle(); brain.start(place, still: Self.still); stir()
    }
    @objc private func calm() { settle(); brain.calm(Self.still) }
    private func settle() { stage.move(still: Self.still); map.move(still: Self.still) }
    /// Whether things keep still, for people who prefer no movement, and for tests, which wait until nothing moves.
    private static var still: Bool {
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "WallyStill") { return true }
        #endif
        return UIAccessibility.isReduceMotionEnabled
    }

    /* ---------- What the brain says ---------- */
    private func take(_ news: News) {
        if let places = news.spots { arrange(places) }
        if let sea = news.sea { map.show(sea) }
        if let parts = news.parts { stage.show(parts, turning: news.turn ?? false) }
        if let home = news.home { self.home = home }
        if let day = news.day { self.day = day }
        if let set = news.set { self.set = set }
        if news.spots != nil || news.day != nil || news.set != nil {
            if let focused, let spot = spots[focused] { steer(from: spot) }
            for (id, spot) in spots { spot.accessibilityTraits = id == day || id == set ? [.button, .selected] : .button }
        }
        if let go = news.go { send(to: go) }
        if let focused, UIAccessibility.isVoiceOverRunning, news.parts?.contains(where: { written(on: focused).contains($0.id) }) ?? false, words(on: focused) != said {
            said = words(on: focused); UIAccessibility.post(notification: .announcement, argument: said) // it has only changed under the remote, so VoiceOver wouldn't notice
        }
    }
    private func send(to id: String) {
        place = id; guard id != focused else { return }
        stage.light(id); setNeedsFocusUpdate(); updateFocusIfNeeded()
        if focused != id { brain.focus(id, moved: false) } // it can't go there while the app is away, but it will when it's back
    }
    /// Up from any card goes to the half of the switch that's showing, and from there to the tab that's showing, not to whichever is nearer, because going to one shows it. Down from the tabs comes back through the switch.
    private func steer(from spot: UIView) {
        let y = spot.frame.minY, half = spots[set]
        above.preferredFocusEnvironments = [y < 134 ? half : spots[day]].compactMap { $0 }; above.isEnabled = y > 134 || half != nil
        below.preferredFocusEnvironments = [half].compactMap { $0 }; below.isEnabled = y > 192 && half != nil
        deep.constant = half == nil ? 58 : 11 // with no switch there, it's one strip
    }
    private func arrange(_ places: [String: [CGFloat]]) {
        for (id, r) in places {
            let spot = spots[id] ?? { let s = Spot(id) { [weak self] in self?.words(on: id) }; view.addSubview(s); spots[id] = s; return s }()
            spot.frame = CGRect(x: r[0], y: r[1], width: r[2], height: r[3])
        }
        listed = Set(places.keys); clear()
    }
    /// Takes away anywhere the remote can no longer go. One that it's on stays until it has left, which the brain will see to.
    private func clear() { for (id, spot) in spots where !listed.contains(id) && !spot.isFocused { spot.removeFromSuperview(); spots[id] = nil } }
    /// What VoiceOver says for each part of the screen, which is what's written there.
    private func words(on id: String) -> String { (id == "wind" ? ["Wind and tide"] + stage.words(in: "cursor") : (id == "sky" ? ["Sky"] : []) + stage.words(on: id)).joined(separator: ", ") }
    /// The parts of the screen where the words can change while the remote stays put.
    private func written(on id: String) -> [String] { id == "wind" ? ["cursor"] : id == "sky" ? ["cursor", "aim"] : id == "reel" || id.hasPrefix("like") || id.hasPrefix("sky ") ? ["panel"] : [] }

    /* ---------- The remote ---------- */
    private var focused: String? { (UIFocusSystem.focusSystem(for: view)?.focusedItem as? Spot)?.id }
    override var preferredFocusEnvironments: [UIFocusEnvironment] { place.flatMap { spots[$0] }.map { [$0] } ?? super.preferredFocusEnvironments }
    override func shouldUpdateFocus(in context: UIFocusUpdateContext) -> Bool { !swiping && super.shouldUpdateFocus(in: context) } // swiping along the graph doesn't wander off it
    override func didUpdateFocus(in context: UIFocusUpdateContext, with coordinator: UIFocusAnimationCoordinator) {
        super.didUpdateFocus(in: context, with: coordinator)
        guard let spot = context.nextFocusedItem as? Spot, spot !== waiting else { return }
        if spot.id != place, !(context.previouslyFocusedItem is Spot) { return setNeedsFocusUpdate() } // nobody moved it from nowhere: that was the Apple TV, so send it where it belongs
        waiting.removeFromSuperview(); steer(from: spot)
        stage.light(spot.id); brain.focus(spot.id, moved: spot.id != place); place = spot.id; said = words(on: spot.id); clear(); stir()
    }

    override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        let ours = presses.filter { began($0.type) }
        held.formUnion(ours); if !ours.isEmpty { stir() }
        if ours.count < presses.count { super.pressesBegan(presses.subtracting(ours), with: event) }
    }
    override func pressesEnded(_ presses: Set<UIPress>, with event: UIPressesEvent?) { let rest = letGo(presses); if !rest.isEmpty { super.pressesEnded(rest, with: event) } }
    override func pressesCancelled(_ presses: Set<UIPress>, with event: UIPressesEvent?) { let rest = letGo(presses); if !rest.isEmpty { super.pressesCancelled(rest, with: event) } }

    /// Whether a press is one the app uses. The rest are the Apple TV's, such as Back from the first screen.
    private func began(_ kind: UIPress.PressType) -> Bool {
        switch kind {
        case .select: guard let focused else { return false }; rising?.invalidate(); pressed = Date(); stage.press(true); brain.press(focused)
        case .menu: guard !home else { return false }; home = true; brain.home()
        case .leftArrow where along: walk(-1)
        case .rightArrow where along: walk(1)
        default: return false
        }
        return true
    }
    /// The presses that weren't the app's.
    private func letGo(_ presses: Set<UIPress>) -> Set<UIPress> {
        if !held.isDisjoint(with: presses) { repeating?.invalidate(); repeating = nil; release() }
        let rest = presses.subtracting(held); held.subtract(presses)
        return rest
    }
    /// Lets what was pressed come back, once it has been down for long enough to see.
    private func release() {
        rising?.invalidate()
        rising = Timer.scheduledTimer(withTimeInterval: max(0, 0.12 - Date().timeIntervalSince(pressed)), repeats: false) { [weak self] _ in MainActor.assumeIsolated { self?.stage.press(false) } }
    }
    /// Whether left and right go through time, as they do along the graphs, the sky and the radar.
    private var along: Bool { focused.map { ["wind", "sky", "reel"].contains($0) || $0.hasPrefix("sky ") } ?? false }
    /// Half an hour along the graph, to the radar's next picture or to the sky's other day, then on and on while the button is held.
    private func walk(_ way: Int) {
        brain.step(way); repeating?.invalidate()
        let more = Timer(fire: Date().addingTimeInterval(0.4), interval: 0.09, repeats: true) { [weak self] _ in MainActor.assumeIsolated { if let self { self.brain.step(way) } } }
        RunLoop.main.add(more, forMode: .common); repeating = more
    }
    /// A finger along the remote moves the time as well, a step for each little way.
    @objc private func swipe(_ pan: UIPanGestureRecognizer) {
        let across = pan.translation(in: view).x, down = pan.translation(in: view).y
        switch pan.state {
        case .began: swiped = 0; stir()
        case .changed:
            guard along, swiping || abs(across) > 60 && abs(across) > 2 * abs(down) else { return }
            swiping = true
            let steps = Int((across - swiped) / 80); if steps != 0 { swiped += CGFloat(steps) * 80; brain.step(steps) }
        default: swiping = false
        }
    }

    /* ---------- Awake and asleep ---------- */
    /// Back to right now, or to the day that a picture on the home screen has asked for.
    func wake(_ day: String? = nil) { guard asleep || day != nil else { return }; asleep = false; place = day ?? place; map.rest(false); calm(); brain.wake(day); stir() }
    func sleep() { asleep = true; map.rest(true); UIApplication.shared.isIdleTimerDisabled = false; TVTopShelfContentProvider.topShelfContentDidChange() }
    /// Holds the screen saver off for an hour after the remote was last touched.
    private func stir() {
        UIApplication.shared.isIdleTimerDisabled = true; dozing?.invalidate()
        dozing = Timer.scheduledTimer(withTimeInterval: 3600, repeats: false) { _ in MainActor.assumeIsolated { UIApplication.shared.isIdleTimerDisabled = false } }
    }
}

/// Somewhere the remote can go. There's nothing to see: the stage lights up what's under it.
final class Spot: UIView {
    let id: String
    private let words: () -> String?
    init(_ id: String, words: @escaping () -> String? = { nil }) { self.id = id; self.words = words; super.init(frame: .zero); isAccessibilityElement = true; accessibilityIdentifier = id }
    required init?(coder: NSCoder) { fatalError() }
    override var canBecomeFocused: Bool { true }
    override var accessibilityLabel: String? { get { words() } set {} } // worked out only when VoiceOver asks
}
