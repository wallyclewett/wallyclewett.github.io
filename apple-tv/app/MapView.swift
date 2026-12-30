import MetalKit
import UIKit

/// The left of the screen: Caloundra from above, with the swell rolling in and the wind blowing across. The names and the pins are the stage's.
final class MapView: UIView, MTKViewDelegate {
    private struct Weather { // the same as in Shader.swift
        var photo = SIMD4<Float>(), water = SIMD4<Float>(), size = SIMD2<Float>(), way = SIMD2<Float>(), blow = SIMD2<Float>()
        var rem: Float = 1, gap: Float = 1, beat: Float = 0, time: Float = 0, height: Float = 0, cover: Float = 0, night: Float = 0, swell: Float = 0, dots: Float = 1
    }
    private struct Streak { var head: SIMD2<Float>, way: SIMD2<Float>, tail: Float } // and this
    private struct Kit { let orders: MTLCommandQueue, map: MTLRenderPipelineState, wind: MTLRenderPipelineState, photo: MTLTexture, water: MTLTexture, swell: Swell }

    private let sheet = MTKView(), work = DispatchQueue(label: "map", qos: .userInitiated)
    private var kit: Kit?, plain: UIImageView?, field: MTLTexture?, solved = "", sea: Sea?, still = false, away = false
    private var speed = 0.0, height = 1.0, night = 0.0, rising = 0.0, photo = [Double](repeating: 0, count: 4), water = [Double](repeating: 0, count: 4), last: CFTimeInterval = 0, begun: CFTimeInterval = 0 // what's showing, which eases towards what `sea` says
    private var dust = (0..<190).map { _ in (x: Double.random(in: 0..<1), y: Double.random(in: 0..<1), age: Double.random(in: 0..<1), pace: Double.random(in: 0.75..<1.35)) }

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        guard let chip = MTLCreateSystemDefaultDevice() else { settle(); return }
        sheet.frame = bounds; sheet.autoresizingMask = [.flexibleWidth, .flexibleHeight]; sheet.device = chip; sheet.delegate = self
        sheet.isOpaque = false; sheet.backgroundColor = .clear; sheet.clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0); sheet.colorPixelFormat = .bgra8Unorm
        sheet.preferredFramesPerSecond = 30; sheet.isPaused = true; sheet.enableSetNeedsDisplay = true; sheet.alpha = 0
        addSubview(sheet)
        work.async {
            do { let kit = try Self.prepare(chip); DispatchQueue.main.async { [weak self] in self?.begin(kit) } }
            catch { NSLog("No moving map: %@", "\(error)"); DispatchQueue.main.async { [weak self] in self?.settle() } }
        }
    }
    required init?(coder: NSCoder) { fatalError() }

    private struct Missing: Error {}
    private nonisolated static let photograph = Bundle.carried("Map/photo.jpg")
    private nonisolated static func prepare(_ chip: MTLDevice) throws -> Kit {
        let code = try chip.makeLibrary(source: Shader.code, options: nil)
        func way(_ points: String, _ dots: String, over: Bool) throws -> MTLRenderPipelineState {
            let plan = MTLRenderPipelineDescriptor(); plan.vertexFunction = code.makeFunction(name: points); plan.fragmentFunction = code.makeFunction(name: dots)
            guard let ink = plan.colorAttachments[0] else { throw Missing() }
            ink.pixelFormat = .bgra8Unorm; ink.isBlendingEnabled = over
            ink.sourceRGBBlendFactor = .one; ink.sourceAlphaBlendFactor = .one; ink.destinationRGBBlendFactor = .oneMinusSourceAlpha; ink.destinationAlphaBlendFactor = .oneMinusSourceAlpha
            return try chip.makeRenderPipelineState(descriptor: plan)
        }
        guard let orders = chip.makeCommandQueue(), let grey = Paper.grey("Map/water") else { throw Missing() }
        let photo = try MTKTextureLoader(device: chip).newTexture(URL: photograph, options: [.SRGB: false, .generateMipmaps: true])
        let shape = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .r8Unorm, width: grey.width, height: grey.height, mipmapped: false)
        guard let water = chip.makeTexture(descriptor: shape) else { throw Missing() }
        water.replace(region: MTLRegionMake2D(0, 0, grey.width, grey.height), mipmapLevel: 0, withBytes: grey.bytes, bytesPerRow: grey.width)
        return Kit(orders: orders, map: try way("sheet", "map", over: false), wind: try way("blow", "streak", over: true), photo: photo, water: water, swell: Swell(water: grey.bytes, width: grey.width, height: grey.height))
    }
    private func begin(_ kit: Kit) { self.kit = kit; solve(); play(); UIView.animate(withDuration: 0.6) { self.sheet.alpha = 1 } }

    /// The photo on its own, if the graphics chip can't help.
    private func settle() {
        func ramp(_ colours: [CGColor], _ places: [Double], across: Bool, _ frame: CGRect) -> CAGradientLayer {
            let g = CAGradientLayer(); g.frame = frame; g.colors = colours; g.locations = places.map { NSNumber(value: $0) }
            if across { g.startPoint = CGPoint(x: 0, y: 0.5); g.endPoint = CGPoint(x: 1, y: 0.5) }
            return g
        }
        let dark = Colour("#04213a")
        still = true; clipsToBounds = true; plain = UIImageView(image: UIImage(contentsOfFile: Self.photograph.path)); if let sea { show(sea) }
        guard let plain else { return }
        addSubview(plain)
        layer.addSublayer(ramp([dark.at(0.96), dark.at(0.72), dark.at(0)], [0.3, 0.62, 1], across: false, CGRect(x: 0, y: 0, width: bounds.width, height: 300)))
        layer.addSublayer(ramp([dark.at(0), dark.at(0.7)], [0, 1], across: false, CGRect(x: 0, y: bounds.height - 90, width: bounds.width, height: 90)))
        layer.mask = ramp([dark.at(1), dark.at(0)], [500 / 726, 722 / 726], across: true, bounds)
    }

    func show(_ sea: Sea) {
        if self.sea == nil { (speed, height, night, photo, water) = (sea.wind, sea.high ?? 1, sea.night, sea.photo.map(Double.init), sea.water.map(Double.init)) }
        self.sea = sea; solve()
        if let plain { plain.frame = CGRect(x: sea.photo[0], y: sea.photo[1], width: sea.photo[2], height: sea.photo[3]); plain.alpha = 0.88 - 0.4 * sea.night }
        if still { sheet.setNeedsDisplay() }
    }
    /// Whether it keeps still, for people who prefer no movement.
    func move(still: Bool) { self.still = still; play() }
    func rest(_ away: Bool) { self.away = away; play() }
    private func play() {
        let moving = kit != nil && !still && !away
        last = 0; sheet.enableSetNeedsDisplay = !moving; sheet.isPaused = !moving
        if still, !away { sheet.setNeedsDisplay() }
    }

    /// Works out how the swell comes in, whenever its direction or period changes.
    private func solve() {
        guard let kit, let chip = sheet.device, let sea, let (dir, period) = swell(of: sea), solved != "\(dir) \(period)" else { return }
        let now = "\(dir) \(period)"; solved = now
        work.async {
            let numbers = kit.swell.field(from: dir, period: period), shape = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba32Float, width: Swell.nx, height: Swell.ny, mipmapped: false)
            guard let next = chip.makeTexture(descriptor: shape) else { return }
            next.replace(region: MTLRegionMake2D(0, 0, Swell.nx, Swell.ny), mipmapLevel: 0, withBytes: numbers, bytesPerRow: Swell.nx * 16)
            DispatchQueue.main.async { [weak self] in guard let self, self.solved == now else { return }; self.field = next; if self.still { self.sheet.setNeedsDisplay() } }
        }
    }
    private func swell(of sea: Sea) -> (dir: Double, period: Double)? { sea.dir.map { (($0 / 5).rounded() * 5, min(max((sea.period ?? 8).rounded(), 3), 20)) } }

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}
    func draw(in view: MTKView) {
        guard let kit, let sea, let pass = view.currentRenderPassDescriptor, let drawable = view.currentDrawable, let order = kit.orders.makeCommandBuffer(), let pen = order.makeRenderCommandEncoder(descriptor: pass) else { return }
        let now = CACurrentMediaTime(); if begun == 0 { begun = now }
        let gone = last == 0 ? 0 : min(now - last, 0.1), soon = still ? 1 : min(gone * 4, 1), quick = still ? 1 : min(gone * 12, 1); last = now
        speed += (sea.wind - speed) * soon; height += ((sea.high ?? 1) - height) * soon; night += (sea.night - night) * soon
        for i in 0..<4 { photo[i] += (Double(sea.photo[i]) - photo[i]) * quick; water[i] += (Double(sea.water[i]) - water[i]) * quick } // the map moves over when beaches come and go, in step with their names
        rising = still ? 1 : min(rising + (field == nil ? 0 : gone), 1) // the swell fades in once it's worked out

        let dots = view.drawableSize.width / view.bounds.width, seconds = still ? 0 : (now - begun).truncatingRemainder(dividingBy: 21600), blow = (sea.from + 180) * .pi / 180, share = min(max((speed - 8) / 18, 0), 1)
        func place(_ box: [Double]) -> SIMD4<Float> { SIMD4(Float(box[0] * dots), Float(box[1] * dots), Float(box[2] * dots), Float(box[3] * dots)) }
        var weather = Weather()
        weather.photo = place(photo); weather.water = place(water); weather.size = SIMD2(Float(view.drawableSize.width), Float(view.drawableSize.height)); weather.dots = Float(dots)
        weather.blow = SIMD2(Float(sin(blow)), Float(-cos(blow))); weather.rem = Float(sea.rem * dots); weather.time = Float(seconds); weather.height = Float(height); weather.night = Float(night)
        weather.cover = Float(share * share * (3 - 2 * share) * 0.75)
        if let (dir, period) = swell(of: sea), field != nil {
            weather.way = SIMD2(Float(-sin(dir * .pi / 180)), Float(cos(dir * .pi / 180))); weather.gap = Float(Double(sea.rem) * (0.62 + period * 0.075) * Swell.wide / water[2])
            weather.beat = Float(seconds / period); weather.swell = Float(rising)
        }
        let size = MemoryLayout<Weather>.stride
        pen.setRenderPipelineState(kit.map); pen.setFragmentBytes(&weather, length: size, index: 0)
        pen.setFragmentTexture(kit.photo, index: 0); pen.setFragmentTexture(kit.water, index: 1); pen.setFragmentTexture(field ?? kit.water, index: 2)
        pen.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
        let streaks = breath(gone, at: now, over: view.bounds.size, from: blow, rem: Double(sea.rem))
        if !streaks.isEmpty {
            pen.setRenderPipelineState(kit.wind); pen.setVertexBytes(&weather, length: size, index: 0)
            for start in stride(from: 0, to: streaks.count, by: 150) { // as many as can be handed over at once
                let some = Array(streaks[start..<min(start + 150, streaks.count)])
                pen.setVertexBytes(some, length: MemoryLayout<Streak>.stride * some.count, index: 1); pen.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4, instanceCount: some.count)
            }
        }
        pen.endEncoding(); order.present(drawable); order.commit()
    }

    /// Moves the streaks along: they barely drift in light air, stride through a sailing breeze and race in a blow. The sums are the page's, in map.js.
    private func breath(_ gone: Double, at now: Double, over size: CGSize, from blow: Double, rem: Double) -> [Streak] {
        guard speed >= 0.5 else { return [] }
        let (w, h) = (Double(size.width), Double(size.height)), pace = 7.5 * rem * pow(min(speed, 40) / 15, 1.5), tail = rem * (0.4 + speed * 0.15)
        func wrap(_ v: Double) -> Double { (v + 1).truncatingRemainder(dividingBy: 1) }
        var out: [Streak] = []
        for i in dust.indices {
            var p = dust[i]; p.age += gone * (0.16 + speed * 0.012) * p.pace
            if p.age > 1 { (p.age, p.x, p.y) = (0, .random(in: 0..<1), .random(in: 0..<1)) }
            let a = blow + 0.17 * sin(p.y * 7 + p.x * 4 + now / 4.2), (dx, dy) = (sin(a), -cos(a))
            p.x = wrap(p.x + dx * pace * p.pace * gone / w); p.y = wrap(p.y + dy * pace * p.pace * gone / h); dust[i] = p
            let fade = sin(p.age * .pi); if fade < 0.1 { continue }
            out.append(Streak(head: SIMD2(Float(p.x * w), Float(p.y * h)), way: SIMD2(Float(dx), Float(dy)), tail: Float(tail * p.pace * fade)))
        }
        return out
    }
}
