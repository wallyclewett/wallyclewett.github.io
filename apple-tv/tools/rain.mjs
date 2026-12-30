// Checks that the app's rain sums (shared/Rain.swift) still give exactly what the page's do (rain.js and shots.js). It needs Swift and Node.
// From the repository's root: node apple-tv/tools/rain.mjs [a folder of radar squares, as raw red, green, blue and solid bytes]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { read, track, WIDE } from '../../wallyweather/rain.js';
import { paint, inks } from '../../wallyweather/shots.js';

const ROOT = new URL('../../', import.meta.url).pathname, room = mkdtempSync(join(tmpdir(), 'rain-')), HIGH = WIDE * 2, AREA = [0, 281, 512, 368]; // `AREA` is what the app paints
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

/* ---------- Something to try them on ---------- */
// Made-up rain: blobs that drift, grow and fade, with specks and stray signals. Four pictures, ten minutes apart, in the feed's own colours or near them.
const COLOURS = [[136, 221, 238], [0, 163, 224], [0, 119, 170], [0, 85, 136], [255, 238, 0], [255, 170, 0], [255, 68, 0], [193, 0, 0], [255, 170, 255]];
function weather() {
  const way = [rnd() * 24 - 12, rnd() * 24 - 12], blobs = Array.from({ length: 2 + rnd() * 14 | 0 }, () => ({ x: rnd() * WIDE, y: rnd() * HIGH, r: 2 + rnd() ** 2 * 70, top: 1 + rnd() * 8, grow: rnd() - .5 }));
  return Array.from({ length: 4 }, (_, n) => {
    const d = new Uint8Array(WIDE * HIGH * 4), dot = (x, y, [r, g, b], a) => { if (x >= 0 && y >= 0 && x < WIDE && y < HIGH) d.set([r, g, b, a], (y * WIDE + x) * 4); };
    for (const b of blobs) { const x = b.x + way[0] * n, y = b.y + way[1] * n, r = b.r * (1 + b.grow * n / 3); for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) { const k = 1 - Math.hypot(i - x, j - y) / r + (rnd() - .5) * .15; if (k > 0) dot(i, j, COLOURS[Math.min(k * b.top, 8) | 0].map(v => Math.min(Math.max(v + (rnd() < .02 ? rnd() * 7 - 3 : 0), 0), 255) | 0), k < .08 ? 120 : 255); } }
    for (let i = 0; i < 40; i++) dot(rnd() * WIDE | 0, rnd() * HIGH | 0, COLOURS[rnd() * 9 | 0], 255);
    return d;
  });
}
const cases = Array.from({ length: 24 }, weather), folder = process.argv[2];
if (folder) { // real ones, named <place>-<when>a.rgba for the top square and b.rgba for the foot
  const names = readdirSync(folder).filter(f => f.endsWith('a.rgba')).sort(), places = Map.groupBy(names, f => f.replace(/-\d+a\.rgba$/, ''));
  for (const list of places.values()) for (let i = 3; i < list.length; i += 3) cases.push(list.slice(i - 3, i + 1).map(f => new Uint8Array(Buffer.concat([readFileSync(join(folder, f)), readFileSync(join(folder, f.replace('a.rgba', 'b.rgba')))]))));
}

/* ---------- The app's answers beside the page's ---------- */
writeFileSync(join(room, 'main.swift'), `import Foundation
let room = CommandLine.arguments[1], cases = Int(CommandLine.arguments[2])!, area = CommandLine.arguments[3...6].map { Int($0)! }
func file(_ name: String) -> URL { URL(fileURLWithPath: room).appendingPathComponent(name) }
func bytes<T>(_ list: [T]) -> Data { list.withUnsafeBytes { Data($0) } }
var spent = [0.0, 0, 0], shots = 0, painted = 0
func time<T>(_ n: Int, _ job: () -> T) -> T { let from = DispatchTime.now().uptimeNanoseconds; defer { spent[n] += Double(DispatchTime.now().uptimeNanoseconds - from) / 1e6 }; return job() }
for n in 0..<cases {
    let raw = try! Data(contentsOf: file("in-\\(n)")), size = raw.count / 4, list = (0..<4).map { i in let one = [UInt8](raw[i * size..<(i + 1) * size]); return time(0) { Rain.read(one) } }
    let found = time(1) { Rain.track(list) }; shots += 4; painted += 4
    let go = found.go.map { [$0.x, $0.y, $0.sure] } ?? []
    var out = Data(); for d in list { out.append(bytes(d)) }; out.append(bytes(found.dots)); out.append(bytes([Double(go.count)] + go + Array(repeating: 0, count: 3 - go.count)))
    for i in 0..<4 { let p = time(2) { Rain.paint(list[i], i > 0 ? list[i - 1] : nil, west: area[0], north: area[1], w: area[2], h: area[3]) }; out.append(p == nil ? 0 : 1); if let p { out.append(bytes(p)) } }
    try! out.write(to: file("out-\\(n)"))
}
print(String(format: "The app takes %.1f ms to read a picture, %.1f to follow the rain and %.1f to paint one", spent[0] / Double(shots), spent[1] / Double(cases), spent[2] / Double(painted)))
`);
let wrong = 0; const say = (n, what) => { wrong++; console.log(`WRONG in case ${n}: ${what}`); };
try {
  // The app's reader takes colours already multiplied by how solid they are, as Apple's own code gives them.
  cases.forEach((list, n) => writeFileSync(join(room, `in-${n}`), Buffer.concat(list.map(d => { const b = Buffer.from(d); for (let i = 0; i < b.length; i += 4) if (b[i + 3] < 255) for (let c = 0; c < 3; c++) b[i + c] = Math.round(b[i + c] * b[i + 3] / 255); return b; }))));
  execFileSync(process.env.SWIFTC ?? 'swiftc', ['-O', '-swift-version', '5', join(ROOT, 'apple-tv/shared/Rain.swift'), join(room, 'main.swift'), '-o', join(room, 'rain')], { stdio: 'inherit' });
  console.log(execFileSync(join(room, 'rain'), [room, String(cases.length), ...AREA.map(String)]).toString().trim());
  const solid = v => { const [r, g, b, a] = [v & 255, v >> 8 & 255, v >> 16 & 255, v >>> 24], m = c => Math.round(c * a / 255); return (a << 24 | m(r) << 16 | m(g) << 8 | m(b)) >>> 0; }, shade = new Map([...new Uint32Array(inks.buffer)].map(v => [v, solid(v)]));
  let moving = 0, wet = 0;
  cases.forEach((list, n) => {
    const out = readFileSync(join(room, `out-${n}`)), size = WIDE * HIGH, dots = list.map(read), found = track(dots); let at = 0; const next = k => out.subarray(at, at += k);
    dots.forEach((d, i) => { if (next(size).compare(d)) say(n, `picture ${i} reads differently`); });
    if (next(size).compare(found.d)) say(n, 'the newest is tidied differently');
    const go = new Float64Array(new Uint8Array(next(32)).buffer), mine = found.go ? [3, found.go.x, found.go.y, found.go.sure] : [0, 0, 0, 0]; if (found.go) moving++;
    if (mine.some((v, i) => Math.abs(v - go[i]) > 1e-9)) say(n, `it's going ${[...go]}, not ${mine}`);
    dots.forEach((d, i) => {
      const p = paint(d, dots[i - 1], AREA), has = next(1)[0]; if (!!p !== !!has) return say(n, `picture ${i} is ${has ? 'wet' : 'dry'}`); if (!p) return; wet++;
      const a = new Uint32Array(new Uint8Array(next(p.length)).buffer), b = new Uint32Array(p.buffer); let off = 0; for (let k = 0; k < b.length; k++) if (a[k] !== shade.get(b[k])) off++;
      if (off) say(n, `picture ${i} is painted differently in ${off} dots`);
    });
  });
  console.log(`${cases.length} cases, ${moving} of them going somewhere, and ${wet} pictures painted: ${wrong ? `${wrong} differences` : 'every byte the same'}`);
} finally { rmSync(room, { recursive: true, force: true }); }
process.exit(wrong ? 1 : 0);
