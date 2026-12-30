// Checks that the app paints the sky towards a sunset or a moonrise (shared/Skyline.swift) just as the page does (skyline.js): the same dots in the air, the cloud and the moon, then the same steps in the same order.
// It can't see what Apple's own drawing makes of the steps, which takes a look on a Mac. It needs Swift and Node.
// From the repository's root: node apple-tv/tools/skyline.mjs [how many]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname, room = mkdtempSync(join(tmpdir(), 'skyline-')), W = 1104, H = 440, FLOOR = 290, REM = 36.8, many = +(process.argv[2] ?? 60);
let seed = 11; const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = seed * 16807 % 2147483647) / 2147483647), pick = l => l[Math.floor(rnd(0, l.length))];

/* ---------- Something to paint ---------- */
const cases = Array.from({ length: many }, (_, n) => {
  const key = ['sunset', 'moonrise', 'sunrise', 'moonset'][n % 4], moon = key.startsWith('moon'), rise = key.endsWith('rise'), to = Math.round(rise ? rnd(58, 122) : rnd(238, 302)), known = n % 11 !== 7, part = () => known ? pick([0, .01, rnd(), rnd(), rnd() ** 3, 1]) : null;
  return { key, to, t: 1798000000 + Math.round(rnd(0, 6e7)), over: rise ? pick(['sea', 'sea', 'strip']) : pick(['hills', 'hills', 'land']), rating: !known || moon && rnd() < .5 ? null : pick(['Great', 'Good', 'Fair', 'Poor']),
    sky: { low: part(), mid: part(), high: part(), gap: rnd() < .2 ? null : rnd(), wet: rnd() < .25, sun: moon ? pick([rnd(-40, 60), rnd(-14, 8)]) : rnd(-2.2, -.5), ...moon && { full: pick([rnd(), rnd(.9, 1), .02]), tilt: rnd(-180, 180), turn: rnd(-180, 180), wide: rnd(.49, .56) } } };
}).map(e => ({ ...e, first: 45 * Math.floor(e.to / 45) - 7 }));

/* ---------- The page's steps ---------- */
const colour = text => { const [r, g, b, a = 1] = text.match(/[\d.e-]+/g).map(Number); return [r, g, b, a]; };
class Pen { // stands in for a browser's canvas, and writes down what it's asked to draw
  steps = []; state = { globalAlpha: 1, globalCompositeOperation: 'source-over', clip: null }; kept = []; path = [];
  constructor() { for (const k of ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'globalAlpha', 'globalCompositeOperation', 'imageSmoothingQuality']) Object.defineProperty(this, k, { get: () => this.state[k], set: v => { this.state[k] = v; } }); }
  save() { this.kept.push({ ...this.state }); } restore() { this.state = this.kept.pop(); } scale() {} roundRect() { this.path = null; }
  beginPath() { this.path = []; } moveTo(x, y) { this.path.push([x, y]); } lineTo(x, y) { this.path.push([x, y]); } closePath() {} arc(x, y, r) { this.path = { x, y, r }; } rect(...r) { this.path = { rect: r }; } clip() { if (this.path) this.state.clip = this.path.rect; }
  createImageData(w, h) { return new ImageData(w, h); } putImageData(d) { this.image = d; } drawImage(c, x, y, w, h) { const d = c.getContext().image; this.note('picture', [x, y, w, h, this.state.globalAlpha], d); }
  createRadialGradient(x, y, r, _x, _y, wide) { return this.gradient('halo', [x, y, r, wide]); } createLinearGradient(_x, y, _z, to) { return this.gradient('water', [y, to]); }
  gradient(kind, at) { const stops = []; return { kind, at, stops, addColorStop: (q, c) => stops.push([q, ...colour(c)]) }; }
  fill() { const p = this.path, c = colour(this.fillStyle); if (Array.isArray(p)) this.note('shape', p.flat(), null, c); else this.note('disc', [p.x, p.y, p.r], null, c); }
  stroke() { this.note(`line ${this.lineCap}`, [...this.path.flat(), this.lineWidth], null, colour(this.strokeStyle)); }
  fillRect(x, y, w, h) { const g = this.fillStyle; this.note(g.kind, g.kind === 'water' ? [...g.at, x, y, w, h] : g.at, null, g.stops.flat()); }
  note(what, at, picture, inks = []) { this.steps.push({ what: `${what}${this.state.globalCompositeOperation === 'screen' ? ' screen' : ''}${this.state.clip ? ' clipped' : ''}`, at, inks, picture: picture && { w: picture.width, h: picture.height, dots: picture.data } }); }
}
class Sheet { getContext() { return this.pen ??= new Pen(); } }
Object.assign(globalThis, { devicePixelRatio: 2, matchMedia: () => ({ matches: true }), ResizeObserver: class { observe() {} unobserve() {} }, ImageData: class { constructor(w, h) { Object.assign(this, { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }); } }, document: { documentElement: { dataset: {} }, createElement: () => new Sheet() } });
const { paint } = await import('../../wallyweather/skyline.js'), page = cases.map(e => { const c = new Sheet(); paint(c, e, e.first, W, H, FLOOR, REM); return c.pen.steps; });

/* ---------- The app's ---------- */
// The same, standing in for the parts of Core Graphics that it uses.
writeFileSync(join(room, 'stand-in.swift'), `import Foundation
struct CGColor { let v: [Double]; init(srgbRed r: CGFloat, green g: CGFloat, blue b: CGFloat, alpha a: CGFloat) { v = [Double(r) * 255, Double(g) * 255, Double(b) * 255, Double(a)] } }
struct CGColorSpace {}; struct CGGradientDrawingOptions: OptionSet { let rawValue: Int; static let drawsBeforeStartLocation = Self(rawValue: 1), drawsAfterEndLocation = Self(rawValue: 2) }
struct CGGradient { let v: [Double]; init?(colorsSpace: CGColorSpace, colors: [CGColor], locations: [CGFloat]?) { v = colors.enumerated().flatMap { [Double(locations?[$0.offset] ?? 0)] + $0.element.v } } }
enum CGImageAlphaInfo: UInt32 { case premultipliedFirst = 2 }; enum CGBitmapInfo: UInt32 { case byteOrder32Little = 8192 }; enum CGInterpolationQuality { case high }; enum CGLineCap { case round }; enum CGLineJoin { case round }; enum CGBlendMode { case normal, screen }
struct CGImage { let dots: [UInt8], w: Int, h: Int }
class CGPath {}; final class CGMutablePath: CGPath { func move(to: CGPoint) {}; func addLine(to: CGPoint) {}; func addPath(_ p: CGPath) {}; func closeSubpath() {} }
struct Step: Encodable { var what: String, at: [Double], inks: [Double], w = 0, h = 0, from = 0 }
final class CGContext {
    static var pictures = Data()
    struct State { var alpha = 1.0, blend = "", clip = "", box = CGRect.zero, fill = [Double](), line = [Double](), wide = 0.0, cap = "", y = (1.0, 0.0) }
    var steps: [Step] = [], s = State(), kept: [State] = [], path: [Double] = [], image: CGImage?
    init() {}
    init?(data: UnsafeMutableRawPointer?, width: Int, height: Int, bitsPerComponent: Int, bytesPerRow: Int, space: CGColorSpace, bitmapInfo: UInt32) { image = CGImage(dots: data.map { [UInt8](UnsafeRawBufferPointer(start: $0, count: height * bytesPerRow)) } ?? [], w: width, h: height) }
    func makeImage() -> CGImage? { image }
    func note(_ what: String, _ at: [Double], _ inks: [Double] = []) { steps.append(Step(what: what + s.blend + s.clip, at: at, inks: inks)) }
    func saveGState() { kept.append(s) }; func restoreGState() { s = kept.removeLast() }
    func translateBy(x: CGFloat, y: CGFloat) { s.y.1 += s.y.0 * Double(y) }; func scaleBy(x: CGFloat, y: CGFloat) { s.y.0 *= Double(y) }
    func setAlpha(_ a: CGFloat) { s.alpha = Double(a) }; func setBlendMode(_ m: CGBlendMode) { s.blend = m == .screen ? " screen" : "" }; var interpolationQuality = CGInterpolationQuality.high
    func setFillColor(_ c: CGColor) { s.fill = c.v }; func setStrokeColor(_ c: CGColor) { s.line = c.v }; func setLineWidth(_ w: CGFloat) { s.wide = Double(w) }; func setLineCap(_ c: CGLineCap) { s.cap = " round" }; func setLineJoin(_ j: CGLineJoin) {}
    func clip(to r: CGRect) { s.clip = " clipped"; s.box = r }; func clip() {}; func addPath(_ p: CGPath) {}
    func draw(_ i: CGImage, in r: CGRect) { let a = s.y.0 * Double(r.minY) + s.y.1, b = s.y.0 * Double(r.maxY) + s.y.1; note(s.y.0 < 0 ? "picture" : "picture upside down", [Double(r.minX), min(a, b), Double(r.width), abs(b - a), s.alpha]); steps[steps.count - 1].w = i.w; steps[steps.count - 1].h = i.h; steps[steps.count - 1].from = Self.pictures.count; Self.pictures.append(contentsOf: i.dots) }
    func fillEllipse(in r: CGRect) { note("disc", [Double(r.midX), Double(r.midY), Double(r.width) / 2], s.fill) }; func fill(_ r: CGRect) {}
    func move(to p: CGPoint) { path = [Double(p.x), Double(p.y)] }; func addLine(to p: CGPoint) { path += [Double(p.x), Double(p.y)] }; func closePath() {}
    func fillPath() { note("shape", path, s.fill); path = [] }; func strokePath() { note("line" + s.cap, path + [s.wide], s.line); path = [] }
    func drawRadialGradient(_ g: CGGradient, startCenter c: CGPoint, startRadius r: CGFloat, endCenter: CGPoint, endRadius: CGFloat, options: CGGradientDrawingOptions) { note(options == .drawsBeforeStartLocation ? "halo" : "halo with a hole", [Double(c.x), Double(c.y), Double(r), Double(endRadius)], g.v) }
    func drawLinearGradient(_ g: CGGradient, start: CGPoint, end: CGPoint, options: CGGradientDrawingOptions) { let c = s.clip; s.clip = ""; note("water", [Double(start.y), Double(end.y), Double(s.box.minX), Double(s.box.minY), Double(s.box.width), Double(s.box.height)], g.v); s.clip = c }
}
enum Paper { static let space = CGColorSpace(); static func sheet(_ size: CGSize, scale: CGFloat) -> CGContext? { CGContext() } }
`);
writeFileSync(join(room, 'main.swift'), `import Foundation
let room = URL(fileURLWithPath: CommandLine.arguments[1]), views = try! JSONDecoder().decode([SkyView].self, from: try! Data(contentsOf: room.appendingPathComponent("in")))
var all: [[Step]] = []; let from = DispatchTime.now().uptimeNanoseconds
for v in views { let c = CGContext(); Skyline.draw(v, size: CGSize(width: ${W}, height: ${H}), scale: 2, in: c); all.append(c.steps) }
print(String(format: "The app takes %.0f ms to work one out", Double(DispatchTime.now().uptimeNanoseconds - from) / 1e6 / Double(views.count)))
try! JSONEncoder().encode(all).write(to: room.appendingPathComponent("steps")); try! CGContext.pictures.write(to: room.appendingPathComponent("pictures"))
`);
let wrong = 0, dots = 0, steps = 0; const say = (n, what) => { if (++wrong < 30) console.log(`WRONG in case ${n}, a ${cases[n].key}: ${what}`); };
try {
  writeFileSync(join(room, 'in'), JSON.stringify(cases.map(({ key, sky, ...e }) => ({ ...e, ...sky, moon: key.startsWith('moon'), floor: FLOOR, rem: REM }))));
  for (const f of ['Sky', 'Skyline']) writeFileSync(join(room, `${f}.swift`), readFileSync(join(ROOT, `apple-tv/shared/${f}.swift`), 'utf8').replace('import CoreGraphics\n', '').replaceAll(' as CFArray', ''));
  execFileSync(process.env.SWIFTC ?? 'swiftc', ['-O', '-swift-version', '5', ...['Sky', 'Skyline', 'stand-in', 'main'].map(f => join(room, `${f}.swift`)), '-o', join(room, 'skyline')], { stdio: 'inherit' });
  console.log(execFileSync(join(room, 'skyline'), [room]).toString().trim());
  const app = JSON.parse(readFileSync(join(room, 'steps'), 'utf8')), pictures = readFileSync(join(room, 'pictures')), off = (a, b, by) => a.length !== b.length || a.some((v, i) => Math.abs(v - b[i]) > (by[i % by.length] ?? by[0]));
  page.forEach((list, n) => {
    if (list.length !== app[n].length) return say(n, `${app[n].length} steps, not ${list.length}`);
    list.forEach((p, i) => {
      const a = app[n][i], step = `step ${i + 1}, a ${p.what}`; steps++; if (a.what !== p.what) return say(n, `${step}, is a ${a.what}`);
      if (off(a.at, p.at, [1e-6])) say(n, `${step}, is at ${a.at.slice(0, 8)}, not ${p.at.slice(0, 8)}`); if (off(a.inks, p.inks, p.inks.length > 4 ? [1e-6, .51, .51, .51, 1e-6] : [.51, .51, .51, 1e-6])) say(n, `${step}, is coloured ${a.inks}, not ${p.inks}`);
      if (!p.picture) return; const { w, h, dots: d } = p.picture; if (a.w !== w || a.h !== h) return say(n, `${step}, is ${a.w} by ${a.h}, not ${w} by ${h}`);
      let bad = 0, most = 0; for (let o = 0; o < d.length; o += 4) { const s = d[o + 3] / 255, q = a.from + o; for (const [k, v] of [[2, d[o] * s], [1, d[o + 1] * s], [0, d[o + 2] * s], [3, d[o + 3]]]) { const gap = Math.abs(pictures[q + k] - v); if (gap > .51) { bad++; most = Math.max(most, gap); } } } // the app's are already multiplied by how solid they are, blue first
      dots += d.length / 4; if (bad) say(n, `${step}, has ${bad} dots that differ, by up to ${most.toFixed(1)} of 255`);
    });
  });
  console.log(`${cases.length} skies, ${steps} steps and ${(dots / 1e6).toFixed(1)} million dots: ${wrong ? `${wrong} differences` : 'every one the same'}`);
} finally { rmSync(room, { recursive: true, force: true }); }
process.exit(wrong ? 1 : 0);
