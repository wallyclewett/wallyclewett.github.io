// Golden Beach tides, in metres above Lowest Astronomical Tide.
// tides/<year>.json holds hourly heights built by tools/make_tides.py.
import { getJSON } from './data.js';

const STEP = 600, HOUR = 3600, DAY = 86400;
const LAG = 24.83 * HOUR; // two tides: the same point in the cycle, a day earlier
const yearOf = t => new Date((t + 10 * HOUR) * 1000).getUTCFullYear(); // Queensland time

// Hermite interpolation between hourly heights: height and slope at time t.
function sample(year, t) {
  const f = (t - year.start) / year.step, i = Math.floor(f), u = f - i, h = year.mm;
  if (i < 1 || i + 2 >= h.length) return null;
  const a = h[i], b = h[i + 1], m = (b - h[i - 1]) / 2, n = (h[i + 2] - a) / 2;
  const height = a + u * (m + u * (3 * (b - a) - 2 * m - n + u * (2 * (a - b) + m + n)));
  const slope = m + u * (2 * (3 * (b - a) - 2 * m - n) + u * 3 * (2 * (a - b) + m + n));
  return [height / 1000, slope / 1000];
}

// Eight days back, to compare with the gauge, and three ahead.
export async function loadTide() {
  const now = Date.now() / 1000, from = now - 8 * DAY, to = now + 3 * DAY;
  const wanted = [...new Set([yearOf(from), yearOf(to)])];
  const files = Object.fromEntries(await Promise.all(wanted.map(async y => [y, await getJSON(`tides/${y}.json`)])));
  const raw = [];
  for (let t = Math.ceil(from / STEP) * STEP; t <= to; t += STEP) raw.push([t, ...sample(files[yearOf(t)], t)]);
  return raw;
}

// Two corrections, both from the past week at the gauge.
// 1. A small offset, scale and time shift, so these heights match the official prediction.
// 2. Whatever the sea is doing beyond the prediction, assumed to repeat a day later. In the week
//    to 27 December 2026 that put the tide 2 cm out on average, where the prediction alone was 13.
export function settle(raw, gauge) {
  const byTime = new Map(raw.map(r => [r[0], r]));
  let k = [0, 1, 0];
  const pairs = (gauge ?? []).filter(g => g.pred != null && byTime.has(g.t));
  if (pairs.length > 400) { // about three days
    const A = [0, 1, 2].map(() => [0, 0, 0, 0]);
    for (const g of pairs) {
      const [, h, d] = byTime.get(g.t), row = [1, h, d, g.pred];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) A[i][j] += row[i] * row[j];
    }
    const fit = solve(A);
    if (fit.every(Number.isFinite) && Math.abs(fit[0]) < .3 && fit[1] > .7 && fit[1] < 1.3 && Math.abs(fit[2]) < .75) k = fit;
  }
  const said = new Map(raw.map(([t, h, d]) => [t, k[0] + k[1] * h + k[2] * d]));
  const extra = new Map((gauge ?? []).filter(g => g.level != null && said.has(g.t)).map(g => [g.t, g.level - said.get(g.t)]));
  const last = Math.max(...extra.keys()), smooth = t => { // half an hour either side
    let sum = 0, n = 0;
    for (let s = -3; s <= 3; s++) { const v = extra.get(Math.round(t / STEP) * STEP + s * STEP); if (v != null) { sum += v; n++; } }
    return n ? sum / n : null;
  };
  const jump = extra.size ? (smooth(last) ?? 0) - (smooth(last - LAG) ?? smooth(last) ?? 0) : 0;
  const beyond = t => {
    if (!extra.size) return 0;
    if (t <= last) return smooth(t) ?? 0;
    const then = smooth(t - Math.ceil((t - last) / LAG) * LAG);
    return then == null ? smooth(last) ?? 0 : then + jump * Math.exp((last - t) / (1.5 * HOUR));
  };
  const points = [...said].map(([t, h]) => ({ t, h: h + beyond(t) }));
  const level = t => {
    const f = (t - points[0].t) / STEP, i = Math.floor(f);
    return i < 0 || i + 1 >= points.length ? null : points[i].h + (points[i + 1].h - points[i].h) * (f - i);
  };
  return { level, turns: turns(points), above: extra.size && Date.now() / 1000 - last < 3 * HOUR ? smooth(last) : null };
}

function solve(A) { // Gaussian elimination, 3 unknowns
  for (let i = 0; i < 3; i++) for (let r = 0; r < 3; r++) if (r !== i) {
    const f = A[r][i] / A[i][i];
    for (let c = i; c < 4; c++) A[r][c] -= f * A[i][c];
  }
  return A.map((row, i) => row[3] / row[i]);
}

function turns(p) { // highs and lows: the extreme of the four hours around it
  const out = [], W = 12;
  for (let i = W; i < p.length - W; i++) {
    const near = p.slice(i - W, i + W + 1).map(q => q.h), v = p[i].h, high = v === Math.max(...near);
    if (!high && v !== Math.min(...near)) continue;
    if (out.length && p[i].t - out.at(-1).t < 2 * HOUR) continue;
    const a = p[i - 1].h, b = p[i + 1].h, bend = a - 2 * v + b;
    out.push({ t: p[i].t + (bend ? STEP * (a - b) / (2 * bend) : 0), h: v, high });
  }
  return out;
}
