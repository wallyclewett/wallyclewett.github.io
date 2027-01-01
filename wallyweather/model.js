// Turns raw forecasts into local ones by comparing them with local readings.
//
// How much it helps, scored only on days the tuning hadn't seen:
//   Wind   December 2025 to December 2026, 8,603 hours against Sunshine Coast Airport:
//          1.9 kn out on average, where the best single model was 2.6.
//          Made a day ahead (November and December only): 2.2, against 2.9.
//   Waves  November 2025 to June 2026, 4,655 hours against the Caloundra buoy:
//          0.09 m out on average, where the two models were 0.21 and 0.26 on their own.
//          Direction was 7 degrees out, against 11 without the bend below. Scored on the models' freshest runs,
//          so a true day-ahead forecast will be a little worse. Above 2.2 m it runs about 0.2 m low.
//   Rain   September to December 2026, 2,171 hours: hours given a 50% chance had rain 51% of the time.
//          The feed's own hourly chances ran at two to three times what fell.
//   Icons  The same hours by day: those drawn with rain had some 62% of the time, where the feed's own had it 45%.

const HOUR = 3600, DAY = 86400;
const hourOf = t => ((t + 10 * HOUR) % DAY) / HOUR; // Queensland is UTC+10 all year
export const cycle = t => { const a = hourOf(t) * Math.PI / 12; return [1, Math.cos(a), Math.sin(a), Math.cos(2 * a), Math.sin(2 * a)]; };
export const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);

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
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi), RAD = Math.PI / 180;
// How much of each model's waves reach the Caloundra buoy. Easterlies arrive nearly whole, while Moreton Island
// shades swell from the south: [usual period, fixed part, share, more if southerly, if easterly, if square to both, if longer].
const REACH = {
  ecmwf: [8, .057, .534, -.144, .476, -.194, -.031],
  meteo: [7, -.028, .632, -.213, .315, -.036, -.059],
};
function reach([usual, fixed, share, south, east, square, long], { h, dir, period }) {
  const a = (clamp(dir > 270 ? 30 : dir, 30, 180) - 90) * RAD;
  return fixed + h * (share + south * Math.sin(a) + east * Math.cos(a) + square * Math.cos(2 * a) + long * (clamp(period, 4, 13) - usual) / 4);
}
// One hour's waves at the buoy, from whichever models have it: { h, dir, period } each, MeteoFrance's with its mean period
// and `chop`, the part of the height raised by local wind.
export function waveAt(ecmwf, meteo) {
  const all = [ecmwf && [REACH.ecmwf, ecmwf], meteo && [REACH.meteo, meteo]].filter(Boolean);
  if (!all.length) return null;
  const h = Math.max(.1, all.reduce((s, [r, m]) => s + reach(r, m), 0) / all.length);
  const period = ecmwf ? ecmwf.period + .3 : 1.15 * meteo.period + .46;
  // Waves swing round to face the shore as the water shoals, long swell most of all.
  const off = all.reduce((s, [, m]) => s + ((m.dir - 90 + 540) % 360) - 180, 0) / all.length;
  const dir = 90 + clamp(off, -60, 90) * clamp(1.2 - .1 * period, .2, .6) + clamp(1.75 * period - 10.5, 0, 9);
  return { h, dir, period, chop: meteo?.chop == null ? null : h * meteo.chop };
}
// The last week's readings catch a model that has started to run high or low.
export function tuneWaves(sea, buoy, now = Infinity) {
  const at = new Map((buoy ?? []).map(r => [r.t, r.h])), pull = 60;
  let xx = pull, xy = pull;
  for (const { t, h } of sea) if (t <= now && t > now - 8 * DAY && at.has(t)) { xx += h * h; xy += h * at.get(t); }
  return xy / xx;
}
export const BIGGEST = 1.65; // the biggest wave each half hour, against the usual ones
// How long the gap between the buoy and the forecast lasts.
export const waveCarry = hoursOn => hoursOn < 0 ? 0 : .9 * Math.exp(-hoursOn / 12);

/* ---------- Rain ---------- */
const chance = x => 1 / (1 + Math.exp(-x));
// The chance of rain in one hour, from the feed's own figure and the share of models with rain.
export const rainHour = (percent, share) => share == null ? chance(-3.36 + 3.58 * percent / 100) : chance(-3.3 + 1.81 * (percent ?? 0) / 100 + 3.08 * share);
// How the sky looks, as the feed's weather codes put it: 0 clear to 3 cloudy.
export const cloudCode = cover => cover < 20 ? 0 : cover < 45 ? 1 : cover < 78 ? 2 : 3;
// The feed's code comes from one model, so the chance of rain decides wet or dry: under 30% shows the cloud, 50% or more shows showers. Storms stay.
export function skyCode(code, cover, rain) {
  if (code == null || rain == null || code >= 95) return code;
  const wet = code >= 51;
  return wet && rain < .3 ? cloudCode(cover) : !wet && rain >= .5 ? 80 : code;
}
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
// Which way it is from here: how far east, south and up, along an arrow of length 1.
function arrow(dec, h) {
  const a = LAT * rad;
  return [-Math.cos(dec) * Math.sin(h), Math.sin(a) * Math.cos(dec) * Math.cos(h) - Math.cos(a) * Math.sin(dec), Math.sin(a) * Math.sin(dec) + Math.cos(a) * Math.cos(dec) * Math.cos(h)];
}
export function sunWay(t) { const d = days(t), [ra, dec] = place(sunLon(d)); return arrow(dec, turned(d, ra)); }
// The moon's main wobbles, from Meeus, "Astronomical Algorithms": degrees, then how much of each angle below goes in.
const MOON_LON = [[6.2888, 0, 0, 1, 0], [1.274, 2, 0, -1, 0], [.6583, 2, 0, 0, 0], [.2136, 0, 0, 2, 0], [-.1851, 0, 1, 0, 0], [-.1143, 0, 0, 0, 2], [.0588, 2, 0, -2, 0],
  [.0571, 2, -1, -1, 0], [.0533, 2, 0, 1, 0], [.0458, 2, -1, 0, 0], [-.0409, 0, 1, -1, 0], [-.0347, 1, 0, 0, 0], [-.0304, 0, 1, 1, 0], [.0153, 2, 0, 0, -2]];
const MOON_LAT = [[5.1281, 0, 0, 0, 1], [.2806, 0, 0, 1, 1], [.2777, 0, 0, 1, -1], [.1732, 2, 0, 0, -1], [.0554, 2, 0, -1, 1], [.0463, 2, 0, -1, -1], [.0326, 2, 0, 0, 1], [.0172, 0, 0, 2, 1]];
const MOON_NEAR = [[.0518, 0, 0, 1, 0], [.0095, 2, 0, -1, 0], [.0078, 2, 0, 0, 0], [.0028, 0, 0, 2, 0]];
function moonPlace(d) { // `near` is how wide the Earth looks from there, edge to middle: the closer, the wider
  const angles = [297.8502 + 12.19074912 * d, 357.5291 + .98560028 * d, 134.9634 + 13.06499295 * d, 93.2721 + 13.22935024 * d];
  const add = (list, f) => list.reduce((sum, [k, ...n]) => sum + k * f(n.reduce((a, c, i) => a + c * angles[i], 0) * rad), 0);
  const lon = (218.3164 + 13.17639648 * d + add(MOON_LON, Math.sin)) * rad, [ra, dec] = place(lon, add(MOON_LAT, Math.sin) * rad);
  return { lon, ra, dec, near: .9508 + add(MOON_NEAR, Math.cos) };
}
export function moonAt(t) {
  const d = days(t), { lon, ra, dec, near } = moonPlace(d);
  const age = (((lon - sunLon(d)) / (2 * Math.PI)) % 1 + 1) % 1; // 0 new, .5 full
  // `clear` is the top edge's height above the sea, allowing for how close the moon is and how air bends its light.
  const height = sinH(dec, turned(d, ra)), clear = height - .7275 * near + .567;
  return { height, clear, age };
}
// How the moon looks: `way`, the arrow to it, as for the sun, `far`, how far off it is in km, `wide`, how wide it looks in degrees, and `full`, how much of it is lit, from 0 to 1.
// Then, in degrees clockwise from the top as you face it, `tilt`, the way its lit edge leans, and `turn`, the way its own north points.
export function moonLook(t) {
  const d = days(t), { ra, dec, near } = moonPlace(d), way = arrow(dec, turned(d, ra)), [e, s, up] = way, sun = sunWay(t), far = 6378.14 / Math.sin(near * rad), dot3 = a => dot(a, way);
  const lean = a => Math.atan2(e * a[1] - s * a[0], a[2] - up * dot3(a)) / rad;
  return { way, far, wide: 2 * Math.asin(1737.4 / far) / rad, full: (1 - dot3(sun)) / 2, tilt: lean(sun), turn: lean(arrow(Math.PI / 2 - TILT, turned(d, -Math.PI / 2))) }; // its north stays within two degrees of the north of the Earth's path round the sun
}
// The full moon nearest to a time, to within a few minutes.
export function fullMoon(t) { for (let i = 0; i < 9; i++) t += (.5 - moonAt(t).age) * 29.53 * DAY; return t; }
// The first moonrise and moonset from `start` on. About once a month there's no rise, or no set, until the next day.
export function moon(start) {
  const out = {};
  for (let t = start, a = moonAt(t).clear; t < start + 2 * DAY && !(out.rise && out.set); t += 600) {
    const b = moonAt(t + 600).clear, k = a <= 0 && b > 0 ? 'rise' : a > 0 && b <= 0 ? 'set' : null;
    if (k) out[k] ??= t + 600 * a / (a - b);
    a = b;
  }
  return out;
}
// Sunrise, sunset, and first and last light (sun 6° down) for the Queensland day starting at `start`.
// `golden` is each golden hour as photographers reckon it, the sun between 4° down and 6° up. Blue hour is the rest of the twilight either side.
export function sun(start) {
  const noon0 = start + DAY / 2, [ra, dec] = place(sunLon(days(noon0)));
  const off = ((turned(days(noon0), ra) + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, noon = noon0 - off / rad * 240;
  // From the day's average, then once more with the sun where it is at that moment.
  const at = (down, side) => {
    const t = noon + side * Math.acos((Math.sin(-down * rad) - Math.sin(LAT * rad) * Math.sin(dec)) / (Math.cos(LAT * rad) * Math.cos(dec))) / rad * 240, h = sunHeight(t);
    return t - (h + down) * 60 / (sunHeight(t + 60) - h);
  };
  return { first: at(6, -1), rise: at(.833, -1), set: at(.833, 1), last: at(6, 1), golden: [[at(4, -1), at(-6, -1)], [at(-6, 1), at(4, 1)]] };
}
