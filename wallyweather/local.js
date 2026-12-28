// Merges every feed into one local forecast: a record an hour, and any time between.
import { tuneWind, windAt, windCarry, windMargin, tuneWaves, waveCarry, BIGGEST, rainHour, skyCode } from './model.js';

const HOUR = 3600, rad = Math.PI / 180;
export const nearest = (list, t, within = HOUR) => {
  let best = null;
  for (const r of list ?? []) if (!best || Math.abs(r.t - t) < Math.abs(best.t - t)) best = r;
  return best && Math.abs(best.t - t) <= within ? best : null;
};
const mix = (a, b, u) => a == null || b == null ? (u < .5 ? a : b) ?? null : a + (b - a) * u;
function mixDir(a, b, u) {
  if (a == null || b == null) return (u < .5 ? a : b) ?? null;
  return (a + (((b - a + 540) % 360) - 180) * u + 360) % 360;
}

// Fitting takes a few milliseconds, so only redo it when its inputs change.
let last = {};
const once = (key, inputs, work) => {
  if (!last[key] || inputs.some((v, i) => v !== last[key].inputs[i])) last[key] = { inputs, value: work() };
  return last[key].value;
};

// `tide(t)` gives metres, or null. Returns hourly records from `t0` to `t1` and a lookup for any time.
export function build(data, tide, now, t0, t1) {
  const tune = data.wind && once('wind', [data.wind, data.month], () => tuneWind(data.wind, data.month, now));
  const scale = once('waves', [data.sea, data.buoy], () => tuneWaves(data.sea ?? [], data.buoy, now));
  const by = list => new Map((list ?? []).map(r => [r.t, r]));
  const wind = by(data.wind), sea = by(data.sea), wx = by(data.weather?.hourly), wet = by(data.rain);

  // How far out is each forecast right now?
  const between = (map, t, f) => { const h = Math.floor(t / HOUR) * HOUR, a = map.get(h), b = map.get(h + HOUR); return a && b ? mix(f(a), f(b), (t - h) / HOUR) : null; };
  const gap = (list, map, seen, said, stale) => {
    const r = list?.at(-1), guess = r && now - r.t < stale * HOUR ? between(map, r.t, said) : null;
    return guess == null ? null : { t: r.t, by: r[seen] - guess };
  };
  const windGap = tune && gap(data.airport, wind, 'speed', h => windAt(h, tune).speed, 3);
  const waveGap = gap(data.buoy, sea, 'h', h => h.h * scale, 6), periodGap = gap(data.buoy, sea, 'period', h => h.period, 6);
  const seen = data.buoy?.at(-1), turn = (a, b) => ((a - b + 540) % 360) - 180, dirGap = waveGap && seen.dir != null ? turn(seen.dir, between(sea, seen.t, h => h.dir)) : 0;

  const hours = [];
  for (let t = t0; t <= t1; t += HOUR) {
    const r = { t }, w = wind.get(t), s = sea.get(t), x = wx.get(t), p = wet.get(t);
    if (w) {
      const f = windAt(w, tune), on = windGap ? (t - windGap.t) / HOUR : (t - now) / HOUR + 24;
      const speed = Math.max(0, f.speed + (windGap && on > 0 ? windCarry(on) * windGap.by : 0));
      Object.assign(r, { speed, dir: f.dir, gust: f.gust == null ? null : f.gust + speed - f.speed, margin: windMargin(tune.sd, on) });
    }
    if (s) {
      const on = waveGap ? (t - waveGap.t) / HOUR : -1, carry = on > 0 ? waveCarry(on) : 0;
      const wave = Math.max(.1, s.h * scale + (carry && carry * waveGap.by));
      Object.assign(r, { wave, top: wave * BIGGEST, chop: s.chop == null ? null : wave * s.chop / s.h, waveDir: (s.dir + .9 * carry * dirGap + 360) % 360, period: s.period + (carry && .8 * carry * (periodGap?.by ?? 0)) });
    }
    if (x) Object.assign(r, { temp: x.temperature_2m, feels: x.apparent_temperature, humidity: x.relative_humidity_2m, code: x.weather_code,
      cloud: x.cloud_cover, low: x.cloud_cover_low, mid: x.cloud_cover_mid, high: x.cloud_cover_high, uvTop: x.uv_index });
    // Rain and UV arrive as totals for the hour before each stamp, so average the hours either side.
    const x2 = wx.get(t + HOUR), p2 = wet.get(t + HOUR), both = (a, b) => a == null ? b ?? null : b == null ? a : (a + b) / 2;
    const chance = (x, p) => x || p ? rainHour(x?.precipitation_probability, p?.share) : null, fell = (x, p) => p?.mm ?? x?.precipitation;
    Object.assign(r, { uv: both(x?.uv_index, x2?.uv_index), rain: both(chance(x, p), chance(x2, p2)), mm: both(fell(x, p), fell(x2, p2)) });
    r.code = skyCode(r.code, r.cloud, r.rain);
    hours.push(r);
  }
  for (const r of hours) r.storm = hours.some(h => h.code >= 95 && Math.abs(h.t - r.t) <= 2 * HOUR); // storms rarely keep to the hour

  const at = t => {
    const f = (t - t0) / HOUR, i = Math.min(Math.max(Math.floor(f), 0), hours.length - 2), u = Math.min(Math.max(f - i, 0), 1);
    const a = hours[i], b = hours[i + 1], r = { t };
    for (const k of ['speed', 'gust', 'margin', 'wave', 'top', 'chop', 'period', 'temp', 'feels', 'humidity', 'uv', 'cloud', 'low', 'mid', 'high', 'rain', 'mm']) r[k] = mix(a[k], b[k], u);
    r.dir = mixDir(a.dir, b.dir, u); r.waveDir = mixDir(a.waveDir, b.waveDir, u);
    r.code = (u < .5 ? a : b).code ?? null; r.storm = a.storm || b.storm;
    r.tide = tide(t);
    return r;
  };
  return { hours, at, tuned: !!tune?.tuned };
}
// A day's strongest wind between 5 am and 8 pm: measured so far, forecast from there.
export function peak(day, hours, seen) {
  const within = l => (l ?? []).filter(p => p.speed != null && p.t >= day.start + 5 * HOUR && p.t <= day.start + 20 * HOUR);
  const real = within(seen).map(r => ({ ...r, seen: true })), last = real.at(-1)?.t ?? 0;
  return [...real, ...within(hours).filter(h => h.t > last)].reduce((a, b) => !a || b.speed > a.speed ? b : a, null);
}
// The average direction over several records, weighted by speed.
export const meanDir = (list, key = 'dir') => {
  let u = 0, v = 0;
  for (const r of list) if (r[key] != null) { u += Math.sin(r[key] * rad); v += Math.cos(r[key] * rad); }
  return u || v ? (Math.atan2(u, v) / rad + 360) % 360 : null;
};
