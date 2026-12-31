// The rain radar's pictures: two hours of the coast from RainViewer, one every ten minutes. This loads them, paints them and says where
// the towns are on them. The page and the TV app share it (see radar.js, and apple-tv/brain/radar.js).
import { getJSON } from './data.js';
import { tidy, track, WIDE, STEP } from './rain.js';

const LIST = 'https://api.rainviewer.com/public/weather-maps.json', X = 118, Y = [73, 74], ZOOM = 7; // the two map squares that cover the coast, as close in as it goes
const { min, max, floor, log, tan, cos, PI } = Math;

/* ---------- Loading ---------- */
// `square` fetches one map square and reads its dots, and `follow` is track(), or something quicker that does the same.
export function pictures(square, follow = track) {
  const shots = new Map(); let list = [], host = '', now = null; // `shots` by time: when it was taken (`t`) and its dots as they came (`d`)
  async function shot({ time, path }) {
    if (shots.has(time)) return;
    const [top, foot] = await Promise.all(Y.map(y => square(`${host}${path}/${WIDE}/${ZOOM}/${X}/${y}/2/0_0.png`))), d = new Uint8Array(top.length * 2);
    d.set(top); d.set(foot, top.length); shots.set(time, { t: time, d });
  }
  return {
    // The newest picture tidied up, when it was taken, and which way the rain's going. That only takes the last few.
    async load() {
      const feed = await getJSON(LIST), past = feed.radar?.past ?? []; if (!past.length) throw new Error('no radar pictures');
      let last = past.slice(-4); last = last.slice(max(last.findLastIndex((p, i) => i && p.time - last[i - 1].time !== STEP), 0)); // a gap would spoil the sums
      list = past; host = feed.host;
      for (const t of shots.keys()) if (!past.some(p => p.time === t)) shots.delete(t);
      await Promise.all(last.map(shot));
      const t = last.at(-1).time; if (now?.t !== t) now = { t, ...follow(last.map(p => shots.get(p.time).d)) };
      return now;
    },
    // The rest, from the newest back, for as long as they're `wanted`. `came` hears about each.
    async more(wanted, came) {
      const next = [...list].reverse().filter(p => !shots.has(p.time));
      await Promise.all([1, 2, 3].map(async () => { while (wanted() && next.length) { try { await shot(next.shift()); came(); } catch (e) { console.warn('radar', e); } } }));
    },
    ready: () => list.map(p => shots.get(p.time)).filter(Boolean), // what's here so far, oldest first
    offered: () => ({ host, past: list }), // what the feed has, oldest first
    before: s => shots.get(s.t - STEP)?.d,
    get go() { return now?.go ?? { x: 0, y: 0 }; },
  };
}

/* ---------- Painting ---------- */
// Pale blue drizzle to blue rain, then yellow, orange and red for heavy: [dBZ, red, green, blue, how solid].
const INKS = [[15, 160, 220, 255, 0], [19, 150, 214, 255, .5], [26, 92, 178, 255, .82], [34, 40, 122, 240, .92], [37, 255, 220, 84, .95], [44, 255, 150, 46, .96], [50, 240, 62, 88, .97], [58, 206, 40, 170, 1], [71, 255, 220, 255, 1]];
export const inks = new Uint8ClampedArray(72 * 4 * 4); // four shades to each dBZ
for (let i = 0; i < inks.length / 4; i++) { const v = i / 4, n = INKS.findLastIndex(k => k[0] <= v); if (n < 0 || n === INKS.length - 1) continue; const [a, b] = [INKS[n], INKS[n + 1]], f = (v - a[0]) / (b[0] - a[0]); for (let c = 1; c < 5; c++) inks[i * 4 + c - 1] = (a[c] + (b[c] - a[c]) * f) * (c === 4 ? 255 : 1); }
export const KEY = [22, 29, 39, 45, 52].map(v => `#${[...inks.slice(v * 16, v * 16 + 3)].map(n => n.toString(16).padStart(2, '0')).join('')}`); // light to heavy
export const FINE = 2; // how many times finer than the pictures to paint
const DRY = 9;         // what a dry dot counts as beside a wet one, so the edges come out soft
// Paints part of a picture: `w` by `h` dots of it from `west` and `north`. `before` is the picture ten minutes earlier. Gives its colours, or nothing if it's dry.
export function paint(shot, before, [west, north, w, h]) {
  const d = tidy(shot, before), f = new Float32Array(w * h), g = new Float32Array(w * h); let wet = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = d[(y + north) * WIDE + x + west]; if (v) wet = true; f[y * w + x] = v || DRY; }
  if (!wet) return null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; g[i] = (f[i - (x > 0)] + 2 * f[i] + f[i + (x < w - 1)]) / 4; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; f[i] = (g[y ? i - w : i] + 2 * g[i] + g[y < h - 1 ? i + w : i]) / 4; }
  const [W, H] = [w * FINE, h * FINE], out = new Uint32Array(W * H), ink = new Uint32Array(inks.buffer);
  for (let y = 0, o = 0; y < H; y++) {
    const v = min(max((y + .5) / FINE - .5, 0), h - 1), y0 = floor(v), fy = v - y0, a = y0 * w, b = min(y0 + 1, h - 1) * w;
    for (let x = 0; x < W; x++, o++) { const u = min(max((x + .5) / FINE - .5, 0), w - 1), x0 = floor(u), fx = u - x0, x1 = min(x0 + 1, w - 1); out[o] = ink[((f[a + x0] * (1 - fx) + f[a + x1] * fx) * (1 - fy) + (f[b + x0] * (1 - fx) + f[b + x1] * fx) * fy) * 4 | 0]; }
  }
  return new Uint8ClampedArray(out.buffer);
}

/* ---------- Where things are ---------- */
// In dots from the top left of the two squares.
export const spotAt = (lat, lon) => { const r = lat * PI / 180; return [((lon + 180) / 360 * 2 ** ZOOM - X) * WIDE, ((1 - log(tan(r) + 1 / cos(r)) / PI) / 2 * 2 ** ZOOM - Y[0]) * WIDE]; };
// `left` goes on the left of its dot, `out` only when the map's narrow, and `off` isn't there then.
export const TOWNS = [['Noosa', -26.384, 153.09], ['Gympie', -26.19, 152.665, 'left off'], ['Maroochydore', -26.65, 153.1], ['Maleny', -26.76, 152.853, 'left'], ['Kilcoy', -26.94, 152.564, 'left off'], ['Caboolture', -27.085, 152.951, 'left'], ['Redcliffe', -27.23, 153.115, 'left'], ['Brisbane', -27.47, 153.025, 'left'], ['Cape Moreton', -27.03, 153.466, 'out'], ['Point Lookout', -27.427, 153.545, 'out']];
