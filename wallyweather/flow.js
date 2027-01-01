// How the rain moves from one radar picture to the next, all over the map: a coarse grid of arrows, because a band of rain can turn as it goes.
// The radar card slides each picture along its own arrows, and follows the newest one's for the hour ahead.
import { WIDE } from './rain.js';
const { min, max, round, floor, hypot, exp } = Math;

const K = 4;                        // it looks at blocks of 4 by 4 dots
export const NODE = 64, FEW = WIDE / NODE; // an arrow every 64 dots, so 8 across
const HALF = 20, REACH = 3;         // each arrow looks at 20 blocks either side of it, and up to 3 from where the rest is going

function blocks(d, k) { // the strength of the rain in each, leaving out the faintest
  const w = WIDE / k, h = d.length / WIDE / k, out = new Float32Array(w * h);
  for (let y = 0; y < h * k; y++) for (let x = 0, r = y * WIDE, o = floor(y / k) * w; x < WIDE; x++) { const v = d[r + x]; if (v > 12) out[o + floor(x / k)] += min(v, 45) - 12; }
  return { d: out, w, h };
}
// How alike two pictures are around a spot with the first one slid this far: 1 is the same.
function alike(a, b, cx, cy, half, dx, dy) {
  const { w, h } = a, A = a.d, B = b.d, x0 = max(cx - half, -dx, 0), x1 = min(cx + half, w - dx, w), y0 = max(cy - half, -dy, 0), y1 = min(cy + half, h - dy, h); let ab = 0, aa = 0, bb = 0;
  for (let y = y0; y < y1; y++) for (let x = x0, i = y * w + x, j = (y + dy) * w + x + dx; x < x1; x++, i++, j++) { const p = A[i], q = B[j]; ab += p * q; aa += p * p; bb += q * q; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}
// The slide that suits a spot best over every pair of pictures given, to a part of a block. `pull` holds it near where it started.
function best(pairs, k, cx, cy, half, x0, y0, reach, pull = 0) {
  const seen = new Map(), score = (x, y) => { const key = x * 1000 + y; if (!seen.has(key)) seen.set(key, pairs.reduce((s, p) => s + p.much * known(p, k, cx, cy, half, x, y), 0) - pull * hypot(x - x0, y - y0) ** 2); return seen.get(key); };
  let top = -9, X = round(x0), Y = round(y0); const mx = X, my = Y;
  for (let y = my - reach; y <= my + reach; y++) for (let x = mx - reach; x <= mx + reach; x++) { const s = score(x, y); if (s > top) { top = s; X = x; Y = y; } }
  const part = (a, c) => { const bend = a - 2 * top + c; return bend < -1e-6 ? min(max((a - c) / (2 * bend), -.5), .5) : 0; };
  return [top, X + part(score(X - 1, Y), score(X + 1, Y)), Y + part(score(X, Y - 1), score(X, Y + 1))];
}
// Neighbouring steps look at the same pairs, so each answer is kept with its picture.
const small = new WeakMap(), worked = new WeakMap();
function shrunk(d, k) { let all = small.get(d); if (!all) small.set(d, all = {}); return all[k] ??= blocks(d, k); }
function known({ a, b }, k, cx, cy, half, x, y) {
  let all = worked.get(b); if (all?.a !== a) worked.set(b, all = { a, at: new Map() });
  const key = `${k},${cx},${cy},${half},${x},${y}`; let v = all.at.get(key); if (v === undefined) all.at.set(key, v = alike(shrunk(a, k), shrunk(b, k), cx, cy, half, x, y)); return v;
}

// The arrows from one picture to the next. Give it every pair that has a say, as `{ a, b, much }`: the pair in question first, then the ones around it, which
// steady it. The pictures are tidied. The arrows are in dots for each step, east and south, row by row from the top left.
// `sure` is how well the pictures line up, and `go` where the rain's going as a whole.
export function flow(pairs) {
  const whole = pairs.reduce((s, p) => s + p.much, 0), h = pairs[0].a.length / WIDE, rows = h / NODE, x = new Float32Array(FEW * rows), y = new Float32Array(FEW * rows); pairs = pairs.map(p => ({ ...p, much: p.much / whole }));
  const all = k => [WIDE / k / 2, h / k / 2, WIDE], [, x8, y8] = best(pairs, 2 * K, ...all(2 * K), 0, 0, 5), [sure, gx, gy] = best(pairs, K, ...all(K), x8 * 2, y8 * 2, 1), at = [];
  if (sure > 0) for (let r = 0; r < rows; r++) for (let c = 0; c < FEW; c++) {
    const cx = (c + .5) * NODE / K, cy = (r + .5) * NODE / K, { d, w, h } = shrunk(pairs[0].b, K); let wet = 0;
    for (let v = max(cy - HALF, 0); v < min(cy + HALF, h); v += 2) for (let u = max(cx - HALF, 0); u < min(cx + HALF, w); u += 2) if (d[v * w + u]) wet++;
    if (wet < 6) continue; // too little to go by
    const [s, dx, dy] = best(pairs, K, cx, cy, HALF, round(gx), round(gy), REACH, .004); at.push([c, r, max(s, 0) ** 2 * min(wet / 40, 1), dx, dy]);
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < FEW; c++) { // each leans on its neighbours, and on the whole where there's nothing near
    let u = gx * .12, v = gy * .12, w = .12;
    for (const [a, b, m, dx, dy] of at) { const q = m * exp(-((a - c) ** 2 + (b - r) ** 2) / 1.6); u += q * dx; v += q * dy; w += q; }
    x[r * FEW + c] = u / w * K; y[r * FEW + c] = v / w * K;
  }
  return { rows, x, y, sure: max(sure, 0), go: { x: gx * K, y: gy * K } };
}
// The arrow at any dot, joined smoothly from the four around it.
export function arrow({ rows, x, y }, px, py) {
  const u = min(max(px / NODE - .5, 0), FEW - 1), v = min(max(py / NODE - .5, 0), rows - 1), c = min(floor(u), FEW - 2), r = min(floor(v), rows - 2), a = u - c, b = v - r, i = r * FEW + c;
  const mix = d => (d[i] * (1 - a) + d[i + 1] * a) * (1 - b) + (d[i + FEW] * (1 - a) + d[i + FEW + 1] * a) * b; return [mix(x), mix(y)];
}
