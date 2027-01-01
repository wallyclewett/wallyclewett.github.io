import UIKit

/// Draws what the brain describes, as layers. When something changes, whatever is still right stays put, so movements carry on and the rest slides into place.
final class Stage {
    let layer = CALayer()
    private let look: Look
    private var parts: [Piece] = []

    init(scale: CGFloat, still: Bool) { look = Look(scale: scale, still: still) }

    /// `nodes` are the parts of the screen that changed. On another day (`turning`) the whole screen fades across, because sliding things from one day to the next would mean nothing.
    func show(_ nodes: [Node], turning: Bool) {
        CATransaction.begin(); defer { CATransaction.commit() }
        if turning || parts.isEmpty { CATransaction.setDisableActions(true); layer.fade(0.35) }
        else { CATransaction.setAnimationDuration(0.2); CATransaction.setAnimationTimingFunction(CAMediaTimingFunction(name: .easeOut)) }
        for node in nodes {
            if let part = parts.first(where: { $0.key == node.id }) { part.change(to: node) }
            else { let part = Piece(node, key: node.id, look: look, crisp: true); parts.append(part); layer.addSublayer(part.top) }
        }
    }

    /// Lights up the part of the screen the remote is on.
    func light(_ id: String) {
        if look.focus != id { look.pressed = false } // the press was for where it came from
        look.focus = id; pose(0.25)
    }
    /// Shows a press: whatever is lit gives a little under it, and comes back once it's let go.
    func press(_ down: Bool) { guard look.pressed != down else { return }; look.pressed = down; pose(down ? 0.08 : 0.25) }
    private func pose(_ seconds: Double) {
        CATransaction.begin(); defer { CATransaction.commit() }
        CATransaction.setAnimationDuration(seconds); CATransaction.setAnimationTimingFunction(CAMediaTimingFunction(name: .easeOut))
        parts.forEach { $0.pose() }
    }

    /// Whether things keep still, for people who prefer no movement. Also starts anything that stopped while the app was away.
    func move(still: Bool) { look.still = still; parts.forEach { $0.run() } }

    /// Holds one of the radar's pictures, ready for whatever shows it, or lets them all go. They're a few megabytes each.
    func keep(_ name: String, _ picture: CGImage?) { look.album.keep(name, picture) }

    /// What's written on part of the screen, for VoiceOver.
    func words(on id: String) -> [String] { parts.flatMap { $0.node.words(on: id) } }
    func words(in part: String) -> [String] { parts.first { $0.key == part }?.node.words ?? [] }
}

/// What every piece needs to know.
private final class Look {
    let scale: CGFloat, loops: Loops, skies = Skies(), album = Album(), begun = CACurrentMediaTime() - 1000 // movements count from here, so one that's drawn again carries on from where it was
    var still: Bool, focus = "", pressed = false
    init(scale: CGFloat, still: Bool) { self.scale = scale; self.still = still; loops = Loops(scale: scale) }
}

extension CALayer {
    /// Whatever changes next fades across.
    func fade(_ seconds: Double) { let f = CATransition(); f.type = .fade; f.duration = seconds; add(f, forKey: "fade") }
    /// Fades in from nothing.
    func appear() { let f = CABasicAnimation(keyPath: "opacity"); f.fromValue = 0; f.duration = 0.25; add(f, forKey: "appear") }
}
/// Changes layers without Core Animation easing them there.
func atOnce(_ change: () -> Void) { CATransaction.begin(); CATransaction.setDisableActions(true); change(); CATransaction.commit() }

/// One thing on the screen, the layer that draws it, and the pieces inside it.
private final class Piece {
    private(set) var node: Node
    let key: String
    private let layer: CALayer, drift: CALayer?, look: Look
    private let crisp: Bool // whether its points are the screen's own, and not turned or scaled by a group round it
    private var kids: [Piece] = []
    /// What goes in its parent: its own layer, or the one round it that never stops moving.
    var top: CALayer { drift ?? layer }

    init(_ node: Node, key: String, look: Look, crisp: Bool) {
        self.node = node; self.key = key; self.look = look; self.crisp = crisp
        switch node.t {
        case .box where node.glow != nil: layer = CAGradientLayer()
        case .box where node.edge != nil: layer = CAShapeLayer()
        case .path: layer = node.ramp == nil ? CAShapeLayer() : CAGradientLayer()
        default: layer = CALayer()
        }
        drift = node.move == nil ? nil : CALayer()
        atOnce {
            layer.anchorPoint = .zero
            if let drift { // turns and grows about the point it's given
                let at = CGPoint(x: node.move?.at?[0] ?? 0, y: node.move?.at?[1] ?? 0)
                drift.bounds = CGRect(origin: at, size: .zero); drift.position = at; drift.addSublayer(layer)
            }
            dress(nil); pose(from: nil); fill(node.k ?? [])
        }
        start()
    }

    /// Whether this piece can become `new`, or needs making again.
    private func suits(_ new: Node) -> Bool {
        new.t == node.t && new.n == node.n && new.move == node.move && (new.glow == nil) == (node.glow == nil) && (new.edge == nil) == (node.edge == nil) && (new.ramp == nil) == (node.ramp == nil)
    }
    func change(to new: Node) {
        guard new != node else { return }
        let old = node; node = new
        dress(old); pose(from: old); fill(new.k ?? [])
    }

    private func fill(_ nodes: [Node]) {
        guard !nodes.isEmpty || !kids.isEmpty else { return }
        let inside = crisp && node.scale == 1 && (node.r ?? 0) == 0, first = kids.isEmpty
        var old = Dictionary(kids.map { ($0.key, $0) }) { first, _ in first }, count: [String: Int] = [:]
        let next = nodes.map { n -> Piece in
            let number = count[n.id, default: 0], key = number == 0 ? n.id : "\(n.id) \(number)"; count[n.id] = number + 1
            if let kid = old[key], kid.suits(n) { old[key] = nil; kid.change(to: n); return kid }
            let kid = Piece(n, key: key, look: look, crisp: inside), was = old[key]?.node
            if !first, n.t != .picture, n.move?.o == nil, was == nil || was?.move == n.move { kid.top.appear() } // the rest are there at once: the radar's pictures, what fades by itself, and what has only stopped or started moving
            return kid
        }
        atOnce {
            for gone in old.values { gone.top.removeFromSuperlayer() }
            for (i, kid) in next.enumerated() where i >= layer.sublayers?.count ?? 0 || layer.sublayers?[i] !== kid.top { layer.insertSublayer(kid.top, at: UInt32(i)) }
        }
        kids = next
    }

    /* ---------- What it looks like ---------- */
    private func dress(_ old: Node?) {
        let n = node
        switch n.t {
        case .group:
            guard let c = n.clip, c != old?.clip else { return }
            atOnce { hold(CGRect(x: c[0], y: c[1], width: c[2], height: c[3])); layer.cornerRadius = c[4]; layer.masksToBounds = true }
        case .box:
            if let glow = n.glow, let g = layer as? CAGradientLayer {
                g.type = .radial; g.startPoint = CGPoint(x: 0.5, y: 0.5); g.endPoint = CGPoint(x: 1, y: 1); paint(g, glow)
            } else if let edge = n.edge, let s = layer as? CAShapeLayer {
                s.path = CGPath.box(CGRect(origin: .zero, size: n.rect.size), corner: n.corner); s.fillColor = n.f?.cg; s.strokeColor = edge.colour.cg; s.lineWidth = edge.width
            } else { layer.backgroundColor = n.f?.cg; layer.cornerRadius = n.corner }
            if n.edge == nil { layer.bounds = CGRect(origin: .zero, size: n.rect.size) }
            if let s = n.shade {
                layer.shadowColor = s.colour.at(1); layer.shadowOpacity = Float(s.colour.alpha); layer.shadowOffset = CGSize(width: 0, height: s.down); layer.shadowRadius = s.blur / 2
                let more = (n.edge?.width ?? 0) / 2; layer.shadowPath = CGPath.box(CGRect(origin: .zero, size: n.rect.size).insetBy(dx: -more, dy: -more), corner: n.corner + more)
            }
        case .path:
            let path = CGPath.reading(n.d ?? "")
            guard let ramp = n.ramp, let g = layer as? CAGradientLayer else { if let s = layer as? CAShapeLayer { ink(s, path, fill: n.f?.cg, line: n.c?.cg) }; return }
            atOnce { // the ramp, showing only through the line or the shape
                let reach = path.boundingBoxOfPath.insetBy(dx: -(n.w ?? 0), dy: -(n.w ?? 0)), room = reach.union(CGRect(x: reach.minX, y: min(ramp.from, ramp.to), width: reach.width, height: abs(ramp.to - ramp.from)))
                guard !reach.isNull, room.height > 0 else { return }
                hold(room); g.startPoint = CGPoint(x: 0, y: (ramp.from - room.minY) / room.height); g.endPoint = CGPoint(x: 0, y: (ramp.to - room.minY) / room.height); paint(g, ramp.stops)
                let shape = g.mask as? CAShapeLayer ?? CAShapeLayer(), solid = Colour.white.cg
                ink(shape, path, fill: n.w == nil ? solid : nil, line: n.w == nil ? nil : solid); g.mask = shape
            }
        case .words:
            if var same = old { (same.x, same.y, same.o) = (n.x, n.y, n.o); if same == n { return } }
            atOnce {
                guard let (picture, frame) = Words.picture(n, scale: look.scale) else { layer.contents = nil; return }
                layer.contents = picture; layer.contentsScale = look.scale
                hold(CGRect(origin: .zero, size: frame.size), about: CGPoint(x: -frame.minX, y: -frame.minY))
            }
        case .picture:
            layer.bounds = CGRect(origin: .zero, size: n.rect.size)
            guard old == nil, let name = n.n else { return } // another picture is another piece: see `suits`
            look.album.find(name) { [weak self] picture, late in
                guard let self else { return }
                if late { self.layer.fade(0.3) }
                atOnce { self.layer.contents = picture }
            }
        case .activity:
            guard old?.w != n.w else { return }
            layer.bounds = CGRect(x: 0, y: 0, width: n.w ?? 0, height: n.w ?? 0); layer.cornerRadius = (n.w ?? 0) / 2; layer.masksToBounds = true
        case .sky:
            guard let painting = n.painting, painting != old?.painting || n.rect.size != old?.rect.size else { return }
            atOnce { layer.bounds = CGRect(origin: .zero, size: n.rect.size); layer.cornerRadius = n.corner; layer.masksToBounds = true }
            look.skies.paint(painting, size: n.rect.size, scale: look.scale) { [weak self] picture, late in
                guard let self, self.node.painting == painting else { return } // it changed again meanwhile
                if late || n.view != nil { self.layer.fade(late ? 0.4 : 0.25) }
                atOnce { self.layer.contents = picture }
            }
            n.soon?.forEach { look.skies.paint(.view($0), size: n.rect.size, scale: look.scale) { _, _ in } }
        }
    }
    private func ink(_ s: CAShapeLayer, _ path: CGPath, fill: CGColor?, line: CGColor?) {
        s.path = path; s.fillColor = fill; s.strokeColor = line; s.lineWidth = node.w ?? 0; s.lineCap = .round; s.lineJoin = .round
        s.lineDashPattern = node.dash.map { $0.map { NSNumber(value: Double($0)) } }
    }
    private func paint(_ g: CAGradientLayer, _ stops: [Stop]) { g.colors = stops.map { $0.colour.cg }; g.locations = stops.map { NSNumber(value: Double($0.at)) } }
    /// Gives the layer room, keeping `about` (or its own zero) at the point where it's put.
    private func hold(_ room: CGRect, about: CGPoint = .zero) { layer.bounds = room; layer.anchorPoint = CGPoint(x: (about.x - room.minX) / room.width, y: (about.y - room.minY) / room.height) }

    /* ---------- Where it is ---------- */
    /// Puts everything where it goes, lit up or not.
    func pose() { if node.on != nil { pose(from: node) }; kids.forEach { $0.pose() } }
    private func pose(from old: Node?) {
        let lit = node.on == look.focus ? node.lit : nil, dips = look.pressed && lit?.s != nil // for people who prefer no movement, it dims instead
        let grown = (node.t == .group ? node.scale : 1) * (lit?.s ?? 1) * (dips && !look.still ? 0.95 : 1), turn = node.t == .group ? (node.r ?? 0) * .pi / 180 : 0
        let at = crisp && (node.t == .words || node.t == .group) ? CGPoint(x: (node.at.x * look.scale).rounded() / look.scale, y: (node.at.y * look.scale).rounded() / look.scale) : node.at // letters are crisp on whole dots
        if node.t == .words, let old, old.a != node.a { atOnce { layer.position = at }; layer.appear() } else { layer.position = at } // words that change sides don't slide across
        layer.opacity = Float((lit?.o ?? node.o ?? 1) * (dips && look.still ? 0.75 : 1))
        let way = CGAffineTransform(rotationAngle: turn).scaledBy(x: grown, y: grown)
        guard node.spring != nil, let old, old.r != node.r, !look.still else { layer.setAffineTransform(way); return }
        let was = (layer.presentation() ?? layer).value(forKeyPath: "transform.rotation.z") as? Double ?? Double(old.r ?? 0) * .pi / 180
        atOnce { layer.setAffineTransform(way) }
        let swing = CASpringAnimation(keyPath: "transform.rotation.z")
        swing.fromValue = Double(turn) - remainder(Double(turn) - was, 2 * .pi); swing.toValue = Double(turn) // the short way round
        swing.stiffness = 40; swing.damping = 7; swing.duration = swing.settlingDuration
        layer.add(swing, forKey: "swing")
    }

    /* ---------- What never stops moving ---------- */
    func run() { kids.forEach { $0.run() }; start() }
    private func start() {
        if node.t == .activity, let name = node.n { look.loops.play(name, on: layer, begun: look.begun, still: look.still) }
        guard let move = node.move, let drift else { return }
        guard !look.still || move.play != nil else { return drift.removeAllAnimations() }
        guard drift.animation(forKey: "drift") == nil else { return }
        let all = CAAnimationGroup(), ease = CAMediaTimingFunction(name: [.linear, .easeInEaseOut, .easeOut][move.ease ?? 0])
        all.animations = [("transform.translation.x", move.x, 1), ("transform.translation.y", move.y, 1), ("transform.rotation.z", move.r, Double.pi / 180), ("transform.scale", move.s, 1), ("opacity", move.o, 1)].compactMap { path, ways, unit in
            guard let ways else { return nil }
            let one = CAKeyframeAnimation(keyPath: path)
            one.keyTimes = ways.map { NSNumber(value: Double($0[0])) }; one.values = ways.map { NSNumber(value: Double($0[1]) * unit) }
            one.timingFunctions = Array(repeating: ease, count: ways.count - 1); one.duration = move.d
            return one
        }
        all.duration = move.d; all.beginTime = (move.play == nil ? look.begun : 0) + (move.late ?? 0); all.repeatCount = .infinity; all.isRemovedOnCompletion = false
        drift.add(all, forKey: "drift")
    }
}

/// Paints skies out of the way, and keeps the last few, so going back to one is quick.
private final class Skies {
    private let queue = DispatchQueue(label: "sky", qos: .userInitiated)
    private var kept: [(what: Painting, picture: CGImage)] = [], waiting: [(what: Painting, done: (CGImage, Bool) -> Void)] = []

    /// `done` hears whether the picture is `late`, or was ready at once.
    func paint(_ what: Painting, size: CGSize, scale: CGFloat, done: @escaping (CGImage, _ late: Bool) -> Void) {
        if let ready = kept.first(where: { $0.what == what }) { return done(ready.picture, false) }
        let coming = waiting.contains { $0.what == what }
        waiting.append((what, done)); if coming { return }
        queue.async {
            let picture = what.picture(size: size, scale: scale)
            DispatchQueue.main.async {
                let told = self.waiting.filter { $0.what == what }; self.waiting.removeAll { $0.what == what }
                guard let picture else { return }
                self.kept = [(what, picture)] + self.kept.prefix(5); told.forEach { $0.done(picture, true) }
            }
        }
    }
}

/// The radar's pictures, by name, and the ones that come with the app, which it unpacks out of the way the first time.
private final class Album {
    private let queue = DispatchQueue(label: "album", qos: .userInitiated)
    private var kept: [String: CGImage] = [:]

    func keep(_ name: String, _ picture: CGImage?) { if let picture { kept[name] = picture } else { kept = [:] } }
    /// `done` hears whether the picture is `late`, or was ready at once.
    func find(_ name: String, done: @escaping (CGImage, _ late: Bool) -> Void) {
        if let ready = kept[name] { return done(ready, false) }
        guard name.contains("/") else { return }
        queue.async {
            guard let picture = UIImage(contentsOfFile: Bundle.carried(name).path)?.preparingForDisplay()?.cgImage else { return }
            DispatchQueue.main.async { self.kept[name] = picture; done(picture, true) }
        }
    }
}
