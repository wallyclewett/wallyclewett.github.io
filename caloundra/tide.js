// Golden Beach tide predictions, in metres above Lowest Astronomical Tide.
// tides/<year>.json holds hourly heights built by tools/make_tides.py.
import { getJSON } from './data.js';

const STEP = 600, DAY = 86400;
const yearOf = t => new Date((t + 10 * 3600) * 1000).getUTCFullYear(); // Queensland time

// Hermite interpolation between hourly heights: height and slope at time t.
function sample(year, t) {
  const f = (t - year.start) / year.step, i = Math.floor(f), u = f - i, h = year.mm;
  if (i < 1 || i + 2 >= h.length) return null;
  const a = h[i], b = h[i + 1], m = (b - h[i - 1]) / 2, n = (h[i + 2] - a) / 2;
  const height = a + u * (m + u * (3 * (b - a) - 2 * m - n + u * (2 * (a - b) + m + n)));
  const slope = m + u * (2 * (3 * (b - a) - 2 * m - n) + u * 3 * (2 * (a - b) + m + n));
  return [height / 1000, slope / 1000];
}

export async function loadTide() {
  const now = Date.now() / 1000, from = now - 8 * DAY, to = now + 9 * DAY;
  const wanted = [...new Set([yearOf(from), yearOf(to)])];
  const files = Object.fromEntries(await Promise.all(wanted.map(async y => [y, await getJSON(`tides/${y}.json`)])));
  const raw = [];
  for (let t = Math.ceil(from / STEP) * STEP; t <= to; t += STEP) raw.push([t, ...sample(files[yearOf(t)], t)]);
  return calibrate({ raw });
}

// The gauge feed carries the official prediction for the past week. Fit a small
// offset, scale and time shift to it, so the forecast tracks the changing Passage.
export function calibrate(tide, gauge) {
  const { raw } = tide, byTime = new Map(raw.map(r => [r[0], r]));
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
  const points = raw.map(([t, h, d]) => ({ t, h: k[0] + k[1] * h + k[2] * d }));
  return { raw, points, extremes: turns(points) };
}

function solve(A) { // Gaussian elimination, 3 unknowns
  for (let i = 0; i < 3; i++) for (let r = 0; r < 3; r++) if (r !== i) {
    const f = A[r][i] / A[i][i];
    for (let c = i; c < 4; c++) A[r][c] -= f * A[i][c];
  }
  return A.map((row, i) => row[3] / row[i]);
}

function turns(p) { // highs and lows: the extreme of the two hours around it
  const out = [], W = 6;
  for (let i = W; i < p.length - W; i++) {
    const near = p.slice(i - W, i + W + 1).map(q => q.h), v = p[i].h;
    const high = v === Math.max(...near);
    if (!high && v !== Math.min(...near)) continue;
    const a = p[i - 1].h, b = p[i + 1].h, bend = a - 2 * v + b;
    out.push({ t: p[i].t + (bend ? STEP * (a - b) / (2 * bend) : 0), h: v, high });
  }
  return out;
}
