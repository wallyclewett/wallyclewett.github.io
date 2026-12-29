import TVServices
import UIKit

/// The whole screen: the map, the stage over it, and an unseen view over each part the remote can go to.
final class ScreenController: UIViewController {
    private let stage = Stage(scale: UIScreen.main.scale, still: ScreenController.still), map = MapView(frame: CGRect(x: 0, y: 0, width: 726, height: 1080)), back = CAGradientLayer()
    private lazy var brain = Brain { [weak self] in self?.take($0) }
    private var spots: [String: Spot] = [:], home = true, day = "today", asleep = false
    private var wanted: String?, asked: String? // where the remote should go next, when it's up to the brain or the home screen
    private var place: String?, active = false // where the remote belongs, and whether it's in your hands yet
    private let old = UserDefaults.standard.bool(forKey: "WallyOldWay")
    private var held = Set<UIPress>(), repeating: Timer?, dozing: Timer?, swiped: CGFloat = 0, swiping = false
    private let above = UIFocusGuide(), waiting = Spot("") // `waiting` has the remote until there's somewhere to go

    override func viewDidLoad() {
        super.viewDidLoad()
        back.colors = [Colour("#04304f").cg, Colour("#052a47").cg, Colour("#041d33").cg]; back.locations = [560.0 / 1920, 900.0 / 1920, 1].map { NSNumber(value: $0) }
        back.startPoint = CGPoint(x: 0, y: 0.5); back.endPoint = CGPoint(x: 1, y: 0.5); back.frame = CGRect(x: 0, y: 0, width: 1920, height: 1080)
        view.layer.addSublayer(back); view.addSubview(map); view.layer.addSublayer(stage.layer)
        waiting.frame = CGRect(x: 900, y: 1, width: 1, height: 1); view.addSubview(waiting)

        // Up from any card goes to the day that's showing, not to whichever is nearer, because going to a day shows it.
        view.addLayoutGuide(above)
        NSLayoutConstraint.activate([above.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 736), above.trailingAnchor.constraint(equalTo: view.trailingAnchor), above.topAnchor.constraint(equalTo: view.topAnchor, constant: 134), above.heightAnchor.constraint(equalToConstant: 58)])

        let finger = UIPanGestureRecognizer(target: self, action: #selector(swipe(_:)))
        finger.allowedTouchTypes = [NSNumber(value: UITouch.TouchType.indirect.rawValue)]; finger.cancelsTouchesInView = false
        view.addGestureRecognizer(finger)
        NotificationCenter.default.addObserver(self, selector: #selector(calm), name: UIAccessibility.reduceMotionStatusDidChangeNotification, object: nil)
        calm(); brain.start(); stir()
    }
    @objc private func calm() { stage.move(still: Self.still); map.move(still: Self.still) }
    /// Whether things keep still, for people who prefer no movement, and for tests, which wait until nothing moves.
    private static var still: Bool {
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "WallyStill") { return true }
        #endif
        return UIAccessibility.isReduceMotionEnabled
    }

    /* ---------- What the brain says ---------- */
    private func take(_ news: News) {
        if let places = news.spots { place(places) }
        if let sea = news.sea { map.show(sea) }
        if let parts = news.parts { stage.show(parts, turning: news.turn ?? false) }
        if let home = news.home { self.home = home }
        if let day = news.day { self.day = day }
        if news.spots != nil || news.day != nil {
            above.preferredFocusEnvironments = spots[day].map { [$0] } ?? []
            for (id, spot) in spots { spot.accessibilityTraits = id == day ? [.button, .selected] : .button }
        }
        if let go = asked.flatMap({ spots[$0]?.id }) ?? news.go { note("the brain says \(news.go ?? "-"), the home screen \(asked ?? "-")"); asked = nil; send(to: go) }
        if focused == "wind", UIAccessibility.isVoiceOverRunning, news.parts?.contains(where: { $0.id == "cursor" }) ?? false { UIAccessibility.post(notification: .announcement, argument: words(on: "wind")) }
    }
    private func send(to id: String) {
        note("send to \(id), from \(focused ?? "nowhere")"); place = id
        guard id != focused else { return }
        wanted = id; stage.light(id); setNeedsFocusUpdate(); updateFocusIfNeeded()
        note("sent to \(id), now on \(focused ?? "nowhere")")
        if focused != id { brain.focus(id, moved: false) } // it can't go there while the app is away, but it will when it's back
    }
    private func place(_ places: [String: [CGFloat]]) {
        for (id, r) in places {
            let spot = spots[id] ?? { let s = Spot(id) { [weak self] in self?.words(on: id) }; view.addSubview(s); spots[id] = s; return s }()
            spot.frame = CGRect(x: r[0], y: r[1], width: r[2], height: r[3])
        }
    }
    /// What VoiceOver says for each part of the screen, which is what's written there.
    private func words(on id: String) -> String { (id == "wind" ? ["Wind and tide"] + stage.words(in: "cursor") : stage.words(on: id)).joined(separator: ", ") }

    /* ---------- The remote ---------- */
    private var focused: String? { (UIFocusSystem.focusSystem(for: view)?.focusedItem as? Spot)?.id }
    override var preferredFocusEnvironments: [UIFocusEnvironment] {
        let id = old ? wanted ?? focused : place
        note("where should it go? \(id ?? "anywhere") (wanted \(wanted ?? "-"), on \(focused ?? "nowhere"), belongs on \(place ?? "-"))")
        return id.flatMap { spots[$0] }.map { [$0] } ?? super.preferredFocusEnvironments
    }
    override func shouldUpdateFocus(in context: UIFocusUpdateContext) -> Bool { !swiping && super.shouldUpdateFocus(in: context) } // swiping along the graph doesn't wander off it
    override func didUpdateFocus(in context: UIFocusUpdateContext, with coordinator: UIFocusAnimationCoordinator) {
        super.didUpdateFocus(in: context, with: coordinator)
        note("moved from \((context.previouslyFocusedItem as? Spot)?.id ?? "nowhere") to \((context.nextFocusedItem as? Spot)?.id ?? "nowhere"), \(active ? "active" : "not active")")
        guard let spot = context.nextFocusedItem as? Spot, spot !== waiting else { return }
        waiting.removeFromSuperview(); above.isEnabled = spot.frame.minY > 134 // from the days themselves, down goes to the cards
        if old { stage.light(spot.id); brain.focus(spot.id, moved: spot.id != wanted); wanted = nil; place = spot.id; stir(); return }
        guard active || place == nil || spot.id == place else { return } // the Apple TV put it there while the app was on its way: see arrive()
        stage.light(spot.id); brain.focus(spot.id, moved: spot.id != place); wanted = nil; place = spot.id; stir()
    }
    /// The remote is in your hands. The Apple TV may have put it somewhere else on the way, so make sure it's where it belongs.
    func arrive() { active = true; guard !old, let place, place != focused else { return }; note("belongs on \(place)"); setNeedsFocusUpdate(); updateFocusIfNeeded(); note("so now on \(focused ?? "nowhere")") }
    func leave() { active = false }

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
        case .select: guard let focused else { return false }; brain.press(focused)
        case .menu: guard !home else { return false }; home = true; brain.home()
        case .leftArrow where focused == "wind": walk(-1)
        case .rightArrow where focused == "wind": walk(1)
        default: return false
        }
        return true
    }
    /// The presses that weren't the app's.
    private func letGo(_ presses: Set<UIPress>) -> Set<UIPress> {
        if !held.isDisjoint(with: presses) { repeating?.invalidate(); repeating = nil }
        let rest = presses.subtracting(held); held.subtract(presses)
        return rest
    }
    /// Half an hour along the graph, then on and on while the button is held.
    private func walk(_ way: Int) {
        brain.step(way); repeating?.invalidate()
        let more = Timer(fire: Date().addingTimeInterval(0.4), interval: 0.09, repeats: true) { [weak self] _ in MainActor.assumeIsolated { if let self { self.brain.step(way) } } }
        RunLoop.main.add(more, forMode: .common); repeating = more
    }
    /// A finger along the remote moves the time as well, half an hour for each little way.
    @objc private func swipe(_ pan: UIPanGestureRecognizer) {
        let across = pan.translation(in: view).x, down = pan.translation(in: view).y
        switch pan.state {
        case .began: swiped = 0; stir()
        case .changed:
            guard focused == "wind", swiping || abs(across) > 60 && abs(across) > 2 * abs(down) else { return }
            swiping = true
            let steps = Int((across - swiped) / 80); if steps != 0 { swiped += CGFloat(steps) * 80; brain.step(steps) }
        default: swiping = false
        }
    }

    /* ---------- Awake and asleep ---------- */
    func open(_ day: String) { guard day == "today" || day == "tomorrow" else { return }; loadViewIfNeeded(); wake(); asked = day; brain.focus(day, moved: true); stir() }
    /// Back to right now, unless a picture on the home screen has asked for a day.
    func wake() { guard asleep else { return }; asleep = false; map.rest(false); calm(); brain.wake(); stir() }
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
