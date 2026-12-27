// Turns raw forecasts into local ones by comparing them with local readings.
//
// How much it helps, scored only on days the tuning hadn't seen:
//   Wind   December 2025 to December 2026, 8,603 hours against Sunshine Coast Airport:
//          1.9 kn out on average, where the best single model was 2.6.
//          Made a day ahead (November and December only): 2.2, against 2.9.
//   Waves  April to June 2026 against the Caloundra buoy: 0.11 m out, where the raw model was 0.23.
//   Rain   September to December 2026, 2,171 hours: hours given a 50% chance had rain 51% of the time.
//          The feed's own hourly chances ran at two to three times what fell.

const HOUR = 3600, DAY = 86400;
const hourOf = t => ((t + 10 * HOUR) % DAY) / HOUR; // Queensland is UTC+10 all year
const cycle = t => { const a = hourOf(t) * Math.PI / 12; return [1, Math.cos(a), Math.sin(a), Math.cos(2 * a), Math.sin(2 * a)]; };
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

// Least squares, gently pulled towards zero so a quiet month can't mislead it.
function fit(X, y, pull = 3) {
  const n = X[0].length, A = [...Array(n)].map((_, i) => [...Array(n + 1)].map((_, j) => i === j && i ? pull : 0));
  X.forEach((row, r) => { for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += row[i] * row[j]; A[i][n] += row[i] * y[r]; } });
  for (let i = 0; i < n; i++) {
    const p = A.slice(i).reduce((b, row, k) => Math.abs(row[i]) > Math.abs(A[b][i]) ? i + k : b, i);
    [A[i], A[p]] = [A[p], A[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; }
  }
  return A.map((row, i) => row[n] / row[i]);
}

/* ---------- Wind ---------- */
// What the fit looked like for September to December 2026, for when there is no history to learn from.
const USUAL = {
  speed: [1.377, -2.117, -.336, .441, -.034, .73],
  u: [-.022, -1.357, -.65, .235, .179, .469, .086, .316, -.05],
  v: [-.637, -1.308, -.348, .164, .098, .017, .687, -.046, .094],
  sd: 2.6, tuned: false,
};
const forSpeed = h => [...cycle(h.t), h.s], forWay = h => [...cycle(h.t), h.u, h.v, h.eu, h.ev];

// `models` are hourly averages of nine forecasts; `month` is the airport's [time, knots, direction].
export function tuneWind(models, month, now = Infinity) {
  const seen = new Map();
  for (const r of month ?? []) { // the report closest to each hour, within 20 minutes
    const h = Math.round(r[0] / HOUR) * HOUR, gap = Math.abs(r[0] - h);
    if (gap <= 1200 && !(seen.get(h)?.gap <= gap)) seen.set(h, { gap, s: r[1], d: r[2] });
  }
  const both = models.filter(h => h.t <= now && seen.has(h.t));
  if (both.length < 240) return USUAL; // ten days
  const obs = both.map(h => seen.get(h.t).s), speed = fit(both.map(forSpeed), obs);
  const way = both.filter(h => seen.get(h.t).d != null), rad = Math.PI / 180;
  const X = way.map(forWay), part = f => way.map(h => { const o = seen.get(h.t); return o.s * f(o.d * rad); });
  const miss = both.map((h, i) => obs[i] - dot(forSpeed(h), speed)), avg = miss.reduce((a, b) => a + b, 0) / miss.length;
  return { speed, u: fit(X, part(Math.sin)), v: fit(X, part(Math.cos)), sd: Math.sqrt(miss.reduce((a, b) => a + (b - avg) ** 2, 0) / miss.length), tuned: true };
}
export function windAt(h, tune) {
  const speed = Math.max(0, dot(forSpeed(h), tune.speed));
  const u = dot(forWay(h), tune.u), v = dot(forWay(h), tune.v);
  return { speed, dir: (Math.atan2(u, v) * 180 / Math.PI + 360) % 360, gust: h.gust == null ? null : speed * Math.min(Math.max(h.gust, 1.15), 2) };
}
// The latest reading says how far out the forecast is right now. That fades over a few hours.
export const windCarry = hoursOn => hoursOn < 0 ? 0 : .8 * Math.exp(-hoursOn / 4.5);
// Eight times in ten, the wind falls within this much of the forecast.
export const windMargin = (sd, hoursOn) => 1.28 * sd * (hoursOn < 24 ? 1 - .3 * Math.exp(-Math.max(0, hoursOn - 1) / 1.5) : 1.1);

/* ---------- Waves ---------- */
const WAVE_LINE = [.116, .761]; // January to June 2026: the model runs high near the buoy
export function tuneWaves(sea, buoy, now = Infinity) {
  const at = new Map((buoy ?? []).map(r => [r.t, r.h]));
  const both = sea.filter(h => h.t <= now && h.t > now - 8 * DAY && at.has(h.t)).map(h => [h.h, at.get(h.t)]);
  if (both.length < 48) return WAVE_LINE;
  const p = 5, n = both.length + p; // the week's readings, pulled towards the usual line
  let sx = 0, sy = 0, xx = p, xy = 0;
  for (const [x, y] of both) { sx += x; sy += y; xx += x * x; xy += x * y; }
  sy += p * WAVE_LINE[0]; xy += p * WAVE_LINE[1];
  const det = n * xx - sx * sx;
  return [(sy * xx - sx * xy) / det, (n * xy - sx * sy) / det];
}
export const waveAt = (h, line) => Math.max(.1, line[0] + line[1] * h.h);
export const waveCarry = hoursOn => hoursOn < 0 ? 0 : .9 * Math.exp(-hoursOn / 12);

/* ---------- Rain ---------- */
const chance = x => 1 / (1 + Math.exp(-x));
// The chance of rain in one hour, from the feed's own figure and the share of models with rain.
export const rainHour = (percent, share) => share == null ? chance(-3.36 + 3.58 * percent / 100) : chance(-3.3 + 1.81 * (percent ?? 0) / 100 + 3.08 * share);
// The chance of any rain between 6 am and 6 pm, from those hours.
export const rainDay = hours => chance(-2.15 + 1.16 * hours.reduce((a, b) => a + b, 0));

/* ---------- Sun and moon ---------- */
const LAT = -26.8, LON = 153.13, rad = Math.PI / 180;
const sinH = (dec, hour) => Math.asin(Math.sin(LAT * rad) * Math.sin(dec) + Math.cos(LAT * rad) * Math.cos(dec) * Math.cos(hour)) / rad;
const days = t => t / DAY - 10957.5; // since noon on 1 January 2000
const TILT = 23.439 * rad;
function place(lon, lat = 0) { // on the ecliptic, to right ascension and declination
  return [Math.atan2(Math.sin(lon) * Math.cos(TILT) - Math.tan(lat) * Math.sin(TILT), Math.cos(lon)),
    Math.asin(Math.sin(lat) * Math.cos(TILT) + Math.cos(lat) * Math.sin(TILT) * Math.sin(lon))];
}
const sunLon = d => { const g = (357.529 + .98560028 * d) * rad; return (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad; };
const turned = (d, ra) => (280.46 + 360.9856474 * d + LON) * rad - ra; // how far past overhead
// Degrees above the horizon.
export const sunHeight = t => { const d = days(t), [ra, dec] = place(sunLon(d)); return sinH(dec, turned(d, ra)); };
export function moonAt(t) {
  const d = days(t), m = (134.963 + 13.064993 * d) * rad, f = (93.272 + 13.22935 * d) * rad;
  const lon = (218.316 + 13.176396 * d) * rad + 6.289 * rad * Math.sin(m), [ra, dec] = place(lon, 5.128 * rad * Math.sin(f));
  const age = (((lon - sunLon(d)) / (2 * Math.PI)) % 1 + 1) % 1; // 0 new, .5 full
  return { height: sinH(dec, turned(d, ra)), age, lit: (1 - Math.cos(age * 2 * Math.PI)) / 2 };
}
// Sunrise, sunset, and first and last light (sun 6° down) for the Queensland day starting at `start`.
export function sun(start) {
  const noon0 = start + DAY / 2, [ra, dec] = place(sunLon(days(noon0)));
  const off = ((turned(days(noon0), ra) + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, noon = noon0 - off / rad * 240;
  const half = down => Math.acos((Math.sin(-down * rad) - Math.sin(LAT * rad) * Math.sin(dec)) / (Math.cos(LAT * rad) * Math.cos(dec))) / rad * 240;
  return { first: noon - half(6), rise: noon - half(.833), noon, set: noon + half(.833), last: noon + half(6) };
}
