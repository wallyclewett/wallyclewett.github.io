// The rain radar in numbers: what each picture shows, which way the rain is going, and when it gets here.
// A picture is a grid of dots, WIDE across, each about half a kilometre. A dot holds how strong the echo is in dBZ:
// 15 is drizzle, 25 light rain, 35 heavy, 45 a storm, and 0 is dry.
export const WIDE = 512, KM = .546, STEP = 600; // KM is one dot here, STEP the seconds between pictures
export const HERE = [226, 465];                 // Caloundra and Golden Beach, in dots from the top left of the two map squares
export const WET = 20;                          // what counts as rain: enough to feel
export const AHEAD = 40, LIKELY = .65;          // how many minutes ahead a time holds up, and how much of the next 20 must look wet to say so outright
const { min, max, abs, hypot, round, floor } = Math;

/* ---------- Reading a picture ---------- */
// The feed only comes painted, in its "Universal Blue" colours, so this turns them back. The see-through beige under 15 dBZ is
// mostly birds, insects, spray and hills, never enough to wet you, and reads as dry. The nearest colour will do: private browsing nudges them.
const INK = [[15, 136, 221, 238], [20, 0, 163, 224], [25, 0, 119, 170], [30, 0, 85, 136], [35, 0, 68, 96], [35, 255, 238, 0], [40, 255, 170, 0], [45, 255, 119, 0], [45, 255, 68, 0], [50, 193, 0, 0], [55, 68, 0, 0], [55, 255, 170, 255], [60, 255, 119, 255], [65, 255, 68, 255], [65, 255, 255, 255]];
const known = new Map();
function dbz(r, g, b) {
  const key = r << 16 | g << 8 | b; let v = known.get(key);
  if (v == null) {
    let best = Infinity;
    INK.forEach(([from, ...a], i) => { const [to, ...c] = INK[i + 1] ?? [from + 1, ...a]; for (let n = from; n === from || n < to; n++) { const f = (n - from) / max(to - from, 1), off = hypot(r - a[0] - (c[0] - a[0]) * f, g - a[1] - (c[1] - a[1]) * f, b - a[2] - (c[2] - a[2]) * f); if (off < best) { best = off; v = n; } } });
    known.set(key, v);
  }
  return v;
}
export function read(rgba) {
  const out = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < out.length; i++) if (rgba[i * 4 + 3] > 230) out[i] = dbz(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  return out;
}

// Sums over any box in four sums, however big it is.
function sums(d, of) {
  const w = WIDE + 1, h = d.length / WIDE, s = new Float32Array(w * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < WIDE; x++) { row += of(d[y * WIDE + x]); s[(y + 1) * w + x + 1] = s[y * w + x + 1] + row; }
  return (x0, y0, x1, y1) => { x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, WIDE); y1 = min(y1, h); return x1 > x0 && y1 > y0 ? s[y1 * w + x1] - s[y0 * w + x1] - s[y1 * w + x0] + s[y0 * w + x0] : 0; };
}
// Every patch of echo, as a list of its dots.
export function patches(d) {
  const seen = new Uint8Array(d.length), out = [];
  for (let i = 0; i < d.length; i++) if (d[i] && !seen[i]) {
    const list = [i]; seen[i] = 1;
    for (let n = 0; n < list.length; n++) { const j = list[n], x = j % WIDE; for (let y = -WIDE; y <= WIDE; y += WIDE) for (let a = x ? -1 : 0; a <= (x < WIDE - 1 ? 1 : 0); a++) { const k = j + y + a; if (d[k] && !seen[k]) { seen[k] = 1; list.push(k); } } }
    out.push(list);
  }
  return out;
}
// Planes, ships and stray signals make small patches that show up once and vanish, even at the strength of a storm.
// So a patch needs something near it in the picture before, at least `seed` dots of it, unless it's big. The words also need it to be a proper shower, `least` dots of it.
const SPECK = 12, SHOWER = 30, STORM = 90, REACH = 20; // dots: 30 is 9 square km
export function tidy(d, before, least = SPECK, seed = SPECK) {
  const out = new Uint8Array(d.length), was = before && new Uint8Array(before.length);
  if (was) for (const p of patches(before)) if (p.length >= seed) for (const i of p) was[i] = 1;
  const then = was && sums(was, v => v);
  for (const p of patches(d)) if (p.length >= (then ? least : SHOWER) && (!then || p.length >= STORM || p.some(i => { const x = i % WIDE, y = floor(i / WIDE); return then(x - REACH, y - REACH, x + REACH + 1, y + REACH + 1); }))) for (const i of p) out[i] = d[i];
  return out;
}

/* ---------- Which way it's going ---------- */
function shrink(d, k) { // the strength over each k by k block
  const h = d.length / WIDE, w = WIDE / k, out = new Float32Array(w * h / k);
  for (let y = 0; y < h; y++) for (let x = 0; x < WIDE; x++) out[floor(y / k) * w + floor(x / k)] += max(min(d[y * WIDE + x], 45) - 12, 0);
  return { w, h: h / k, d: out };
}
function match(a, b, dx, dy) { // how alike they are with `a` slid this far: 1 is the same
  let ab = 0, aa = 0, bb = 0; const { w, h } = a;
  for (let y = max(0, -dy); y < min(h, h - dy); y++) for (let x = max(0, -dx), i = y * w + x, j = (y + dy) * w + x + dx; x < min(w, w - dx); x++, i++, j++) { const p = a.d[i], q = b.d[j]; ab += p * q; aa += p * p; bb += q * q; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}
// How far the rain moves between pictures, in dots east and south, from how the last few line up. `sure` is how well they do.
export function drift(list) {
  const pairs = k => { const s = list.map(d => shrink(d, k)); return s.slice(1).map((b, i) => [s[i], b]); };
  const best = (all, x0, y0, reach) => { // the shift that suits every pair
    const at = new Map(), score = (x, y) => { const key = x * 1000 + y; if (!at.has(key)) at.set(key, all.reduce((s, [a, b]) => s + match(a, b, x, y), 0) / all.length); return at.get(key); }; let top = [-1, x0, y0];
    for (let y = y0 - reach; y <= y0 + reach; y++) for (let x = x0 - reach; x <= x0 + reach; x++) { const s = score(x, y); if (s > top[0]) top = [s, x, y]; }
    const [s, x, y] = top, peak = (a, c) => { const bend = a - 2 * s + c; return bend < -1e-6 ? min(max((a - c) / (2 * bend), -.5), .5) : 0; };
    return [s, x + peak(score(x - 1, y), score(x + 1, y)), y + peak(score(x, y - 1), score(x, y + 1))];
  };
  if (list.length < 2) return null;
  const [, x8, y8] = best(pairs(8), 0, 0, 4), [, x4, y4] = best(pairs(4), round(x8 * 2), round(y8 * 2), 2), [sure, x, y] = best(pairs(2), round(x4 * 2), round(y4 * 2), 2);
  return { x: x * 2, y: y * 2, sure };
}

// The heavy part, once for each new picture: the last few, oldest first, give the newest one tidied, and which way it's going if that's clear.
export function track(list) {
  const clean = list.map((d, i) => tidy(d, list[i - 1], SHOWER)), go = drift(clean);
  return { d: clean.at(-1), go: go?.sure >= .5 ? go : null };
}

/* ---------- When it gets here ---------- */
// How much of a small circle is rain, each two minutes from the picture: the rain that will be here then is upwind now.
// The circle grows with how far it has to come, because rain changes on the way.
export function coming(d, [hx, hy], go, minutes = 60) {
  const h = d.length / WIDE, out = [];
  for (let t = 0; t <= minutes; t += 2) {
    const cx = hx - go.x * t / 10, cy = hy - go.y * t / 10, r = 1.6 + .1 * hypot(cx - hx, cy - hy); let wet = 0, all = 0;
    for (let y = floor(cy - r); y <= cy + r + 1; y++) for (let x = floor(cx - r); x <= cx + r + 1; x++) if (hypot(x - cx, y - cy) <= r) { all++; if (x >= 0 && y >= 0 && x < WIDE && y < h && d[y * WIDE + x] >= WET) wet++; }
    out.push(wet / all);
  }
  return out;
}
export const bearing = (x, y) => (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360;
export function nearest(d, [hx, hy], reach = 100) { // the closest rain within `reach` km, and which way it is
  let best = reach / KM, at = null;
  for (let y = max(0, floor(hy - best)), h = d.length / WIDE; y < min(h, hy + reach / KM); y++) for (let x = 0; x < WIDE; x++) if (d[y * WIDE + x] >= WET) { const far = hypot(x - hx, y - hy); if (far < best) { best = far; at = [x - hx, y - hy]; } }
  return at && { km: best * KM, way: bearing(...at) };
}
// What to expect at a spot, `age` minutes after the newest picture. The times it gives are minutes from that picture too.
// `later` is where rain is that's coming, but too far off to put a time on.
// It's `sure` when most of the 20 minutes after it starts looks wet: rain wide enough to fill them seldom misses.
// Tried on two hours of real rain at 46 places around the world, 4,968 looks: when it was sure, rain came 77% of the time, half of it within
// 5 minutes of the time given. When it wasn't, 64%. "Here" was right 91% of the time, and after it said nothing, rain came within 50 minutes 13% of the time.
export function expect({ d, go }, home, age = 0) {
  age = min(age, 60); // an older picture says nothing about now, and following its rain for a day would take a minute's work
  const near = nearest(d, home), out = { near, go, here: false, from: null, to: null, sure: false, later: null };
  if (!near) return out;
  const p = coming(d, home, go ?? { x: 0, y: 0 }, age + 110), at = min(round(age / 2), p.length - 1), end = round(at + AHEAD / 2);
  const dries = i => { const k = p.findIndex((v, n) => n > i && p.slice(n, n + 5).every(q => q < .35)); return k < 0 || k > end + 5 ? null : k * 2; };
  out.here = p[at] >= .5;
  if (!go) return out; // no telling which way it's going
  if (out.here) { out.to = dries(at); return out; }
  const i = p.findIndex((v, n) => n > at && v >= .35), fill = i < 0 ? 0 : p.slice(i, i + 10).reduce((a, b) => a + b, 0) / 10;
  if (fill >= .35) if (i <= end) { out.from = i * 2; out.to = dries(i); out.sure = fill >= LIKELY; } else out.later = { km: hypot(go.x, go.y) * i / 5 * KM, way: bearing(-go.x, -go.y) };
  return out;
}
