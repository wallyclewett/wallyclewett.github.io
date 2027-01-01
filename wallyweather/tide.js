// Golden Beach tides, in metres above Lowest Astronomical Tide.
// tides/<year>.json holds hourly heights built by tools/make_tides.py.
import { getJSON } from './data.js';
import { sun } from './model.js';
import { midnight } from './format.js';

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
// `mouth` says whether Currimundi Lake is open to the sea: see mouth.js.
export function settle(raw, gauge, mouth) {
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
    const days = Math.ceil((t - last) / LAG), then = smooth(t - days * LAG), since = t - last - (days - 1) * LAG;
    return then == null ? smooth(last) ?? 0 : then + jump * Math.exp(-since / (1.5 * HOUR)); // easing across each join
  };
  const points = [...said].map(([t, h]) => ({ t, h: h + beyond(t) })), level = between(points), ends = turns(points);
  const predicted = [...said].map(([t, h]) => ({ t, h })), coast = turns(predicted);
  return { level, turns: ends, lake: mouth?.open === false ? CLOSED : lake(level, ends), bank: bank(level, ends), walk: walk(coast), ocean: ocean(between(predicted), coast) };
}
const between = points => t => { // the height at any time
  const f = (t - points[0].t) / STEP, i = Math.floor(f);
  return i < 0 || i + 1 >= points.length ? null : points[i].h + (points[i + 1].h - points[i].h) * (f - i);
};

// Currimundi Lake fills once the sea can get over the sand at its mouth: from about when Golden Beach's tide passes .6 m on the way
// up until three quarters of an hour after it turns, as the lake is still the lower of the two. Small tides hardly get in.
// Worked out from 43 clear satellite passes between April and December 2026, by when the water inside turns from brown to blue.
// The sand moves, so it's only good to the half hour. Now and then it closes the lake off altogether, and then nothing gets in.
const CLOSED = { fills: [], at: () => ({ no: 'mouth closed' }) };
const BAR = .6, LATE = .75 * HOUR, HALF = HOUR / 2, half = t => Math.round(t / HALF) * HALF;
function lake(level, ends) {
  const fills = ends.filter(e => e.high && e.h > BAR + .15).map(({ t, h }) => {
    let from = t;
    while (t - from < 5 * HOUR && level(from - STEP) > BAR) from -= STEP;
    return { from: half(from), to: half(t + LATE), high: h };
  }).map(f => { const [dawn, dusk] = light(f, 'rise', 'set'); return { ...f, dawn, dusk }; }).filter(f => f.to > f.dawn && f.from < f.dusk); // nobody swims there in the dark
  return { fills, at: nextOf(fills) };
}
// At any moment: the one that's on, or the next, from `dawn` if it starts before that, and whether that's on the `next` day. If it's more than a day off there's none.
const nextOf = list => t => {
  const s = list.find(s => s.to >= t), on = t >= s?.from, from = on ? s.from : Math.max(s?.from, s?.dawn ?? 0);
  return from - t < DAY ? { ...s, on, from, next: midnight(from) > midnight(t) } : null;
};

// Low tide leaves wide, firm sand to walk the dog on. The open coast turns first: a year of official tables has its lows 45 to 100 minutes
// before Golden Beach's, 75 on average. This goes by the prediction, because the gauge has Golden Beach running late when the coast isn't:
// over seven lows from 25 to 28 December 2026 it was 15 minutes out on average. For two hours either side the tide stays in the bottom
// quarter of its range.
const EARLY = 1.25 * HOUR, STROLL = 2 * HOUR;
const walk = ends => byDay(ends.filter(e => !e.high).map(({ t }) => ({ low: t - EARLY, from: t - EARLY - STROLL, to: t - EARLY + STROLL })), 'first', 'last');

// The surf beaches are on the open coast too, so their tide is the same prediction, that much sooner. Heights are still Golden Beach's.
const ocean = (level, ends) => ({ at: t => level(t + EARLY), turns: ends.map(e => ({ ...e, t: e.t - EARLY })) });

// The sandbank in the Passage is part of the flats at low tide. From about .7 m the rest of them go under and leave it an island, 25 to 45 m wide by
// 1.2 to 1.4 m with clear water on both sides, and above about 1.5 m the waves wash over it. Worked out from 48 clear satellite passes in 2026. It has
// only been there since the sea broke through Bribie Island in January 2022, and the sand still moves.
const ISLAND = .7, STAY = 2.5 * HOUR;
const bank = (level, ends) => byDay(ends.filter(e => e.high && e.h > ISLAND).map(({ t, h }) => {
  const edge = way => { let s = t; while (Math.abs(s - t) < STAY && level(s + way) > ISLAND) s += way; return s; };
  return { high: h, from: edge(-STEP), to: edge(STEP) };
}), 'rise', 'set');

// Spells in daylight, to the half hour.
const light = (s, dawn, dusk) => { const day = sun(midnight((s.from + s.to) / 2)); return [Math.ceil(day[dawn] / HALF) * HALF, Math.floor(day[dusk] / HALF) * HALF]; };
function byDay(list, dawn, dusk) {
  const spells = list.map(s => { const [from, to] = light(s, dawn, dusk); return { ...s, from: Math.max(half(s.from), from), to: Math.min(half(s.to), to) }; }).filter(s => s.to - s.from >= HOUR);
  return { spells, at: nextOf(spells) };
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
