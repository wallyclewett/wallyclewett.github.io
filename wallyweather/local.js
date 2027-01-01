// Merges every feed into one local forecast: a record an hour, and any time between.
import { pool } from './shade.js';
import { tuneWind, windAt, windCarry, windMargin, tuneWaves, waveCarry, BIGGEST, rainHour, skyCode } from './model.js';
import { winds, usualCape } from './thirds.js';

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

// `tide` comes from settle(), or is null. Returns hourly records from `t0` to `t1` and a lookup for any time.
// The wind in each is the Passage's, with the open beaches' and the airport's own beside it in `by`: see thirds.js. They're worked out from the airport's forecast and from what Cape Moreton should have with it.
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
  const air = t => { // the airport's wind, on the hour
    const f = windAt(wind.get(t), tune), on = windGap ? (t - windGap.t) / HOUR : -1, speed = Math.max(0, f.speed + (on > 0 ? windCarry(on) * windGap.by : 0));
    return { speed, dir: f.dir, gust: f.gust == null ? null : f.gust + speed - f.speed };
  };
  // And how far out is the usual guess at Cape Moreton's? That fades as quickly: over five years, half of it was left after two hours and a quarter after six.
  const cape = data.cape?.at(-1), then = tune && cape && now - cape.t < 3 * HOUR ? nearest(data.airport, cape.t, 1200) ?? (wind.has(cape.t) ? air(cape.t) : null) : null, capeBy = then && cape.speed - usualCape(cape.t, then).speed;
  const waveGap = gap(data.buoy, sea, 'h', h => h.h * scale, 6), periodGap = gap(data.buoy, sea, 'period', h => h.period, 6);
  const seen = data.buoy?.at(-1), turn = (a, b) => ((a - b + 540) % 360) - 180, dirGap = waveGap && seen.dir != null ? turn(seen.dir, between(sea, seen.t, h => h.dir)) : 0;

  const hours = [];
  for (let t = t0; t <= t1; t += HOUR) {
    const r = { t }, w = wind.get(t), s = sea.get(t), x = wx.get(t), p = wet.get(t);
    if (w) {
      const a = air(t), c = usualCape(t, a), all = winds(t, a, { ...c, speed: Math.max(0, c.speed + (then && t >= cape.t ? windCarry((t - cape.t) / HOUR) * capeBy : 0)) });
      // `tune.sd` is how far out it is at the airport. The step from there to the Passage adds a little more.
      Object.assign(r, all.passage, { by: all, margin: windMargin(Math.hypot(tune.sd, 1.5), windGap ? (t - windGap.t) / HOUR : (t - now) / HOUR + 24) });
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
    const near = (u < .5 ? a : b).by; r.by = a.by && b.by ? Object.fromEntries(Object.keys(a.by).map(k => [k, { speed: mix(a.by[k].speed, b.by[k].speed, u), dir: mixDir(a.by[k].dir, b.by[k].dir, u), gust: mix(a.by[k].gust, b.by[k].gust, u) }])) : near;
    r.code = (u < .5 ? a : b).code ?? null; r.storm = a.storm || b.storm;
    r.tide = tide?.level(t) ?? null; r.lake = tide?.lake.at(t) ?? null; r.walk = tide?.walk.at(t) ?? null; r.bank = tide?.bank.at(t) ?? null; r.ocean = tide?.ocean.at(t) ?? null; r.pool = pool(t);
    return r;
  };
  // The cloud further out at any time, from 0 to 1: how clear it is on the light's way here at sunrise, `up`, and at sunset, `down`, and the low cloud out to `sea` under a big moon.
  const out = by(data.far), far = t => {
    const h = Math.floor(t / HOUR) * HOUR, a = out.get(h), b = out.get(h + HOUR), at = (p, q) => p == null || q == null ? null : mix(p, q, (t - h) / HOUR) / 100;
    const clear = k => { const l = (a?.[k] ?? []).map(([low, mid], i) => (1 - at(low, b?.[k][i][0])) * (1 - at(mid, b?.[k][i][1]))); return l.length && b ? l.reduce((x, y) => x + y, 0) / l.length : null; };
    return { up: clear('up'), down: clear('down'), sea: at(a?.sea, b?.sea) };
  };
  return { hours, at, far, tuned: !!tune?.tuned };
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

// How warm air of this temperature and humidity feels in the shade, by the Bureau's sum.
const muggy = ({ temp, humidity }) => temp + .0201 * humidity * Math.exp(17.27 * temp / (237.7 + temp));
// What the forecast says it feels like has the sun in it, but a storm can leave it 7° out. So when the measured `air` is well off the forecast's, it moves by as
// much. The airport reports whole degrees, so a small difference means nothing.
const felt = (h, air) => { const off = muggy(air) - muggy(h); return h.feels == null ? null : h.feels + off * Math.min(Math.max((Math.abs(off) - 1.5) / 2.5, 0), 1); };

// Conditions at any moment: measured where there's a reading, forecast where there isn't. Leave out `t` for right now.
// `here` is what the stations measured, made into the Passage's wind by measured() in thirds.js. The airport gives no direction in light, shifting winds.
export function reading({ f, here, buoy, now }, t) {
  const live = t == null, h = f.at(t ?? now), last = (list, hours) => { const r = list?.at(-1); return r && now - r.t < hours * HOUR ? r : null; };
  const seen = (list, hours, near = 1200) => live ? last(list, hours) : t < now ? nearest(list, t, near) : null;
  const a = seen(here, 1.5), b = seen(buoy, 3, HOUR / 2); // the buoy skips a reading now and then
  const wind = a ? { speed: a.speed, dir: a.dir ?? h.dir, gust: a.gust, by: a.by, seen: a } : h.speed == null ? null : { speed: h.speed, dir: h.dir, gust: h.gust, by: h.by };
  const air = { temp: a?.temp ?? h.temp, humidity: a?.humidity ?? h.humidity };
  return {
    h, wind, tide: h.tide, ...air, feels: felt(h, air),
    wave: b ? { h: b.h, top: b.top ?? h.top, period: b.period ?? h.period, dir: b.dir ?? h.waveDir } : h.wave == null ? null : { h: h.wave, top: h.top, period: h.period, dir: h.waveDir },
    gust: wind?.gust ?? ((live || t >= now) && h.gust > wind?.speed + 1 ? h.gust : null), // the airport only mentions strong ones, so fall back on the forecast's
  };
}
// The same, laid out as the forecast's hours are, for rating.
export const asHour = ({ h, wind, wave, gust, temp, feels }) => ({ ...h, temp, feels, ...(wind && { speed: wind.speed, dir: wind.dir, gust: gust ?? h.gust, by: wind.by }), ...(wave && { wave: wave.h, period: wave.period, waveDir: wave.dir }) });

/* ---------- A southerly on its way ---------- */
const north = r => r?.dir != null && r.speed >= 3 && (r.dir >= 290 || r.dir <= 80);
export const southerly = (r, least, from = 110) => r?.dir != null && r.speed >= least && r.dir >= from && r.dir <= 230;
const FOUR = 4 * HOUR;
// Null, or { by, speed, cape }: when to expect it by, about how strong if the forecast has it, and Cape Moreton's reading from when it swung there, if it has.
export function change(cape, airport, now, hours = []) {
  const up = hours.map(h => ({ ...h, ...h.by?.airport, here: h.speed })), read = (airport ?? []).filter(r => r.t <= now && now - r.t < FOUR), fresh = now - read.at(-1)?.t <= 1.5 * HOUR, last = fresh ? read : up.filter(h => h.t <= now && now - h.t < FOUR); // it goes by the airport, where all of this was tried
  if (!last.some(north) || last.some(r => southerly(r, 6))) return null; // it's only on its way while the wind there is still northerly
  const told = forecast(up, now), seen = fresh ? moreton(cape, now) : null, by = Math.min(told?.by ?? Infinity, seen?.by ?? Infinity);
  return by > now && by < Infinity ? { by, speed: told?.speed ?? null, cape: seen && { t: seen.t, speed: seen.speed } } : null;
}
// Cape Moreton's readings that count for here: once it has swung to a southerly and the airport hasn't, its wind isn't ours yet, so they stop before that.
export function ours(cape, airport, now) { const swung = change(cape, airport, now)?.cape; return swung ? cape.filter(r => r.t < swung.t) : cape; }
// The forecast has one starting within eight hours, at 10 knots or more. That came up 48 times in a year at the airport. The southerly was here within
// an hour of when it said in nine out of ten, and within four in all but one. It gave eight in ten of those that reached 15 knots, about seven hours ahead.
function forecast(hours, now) {
  const i = hours.findIndex(h => h.t > now - HOUR && southerly(h, 9.5, 130)), h = hours[i];
  if (!h || h.t > now + 8 * HOUR || h.t <= now && southerly(hours[i - 1], 6.6, 130)) return null; // if it should have come by now, the forecast's wrong
  return { by: h.t + HOUR, speed: Math.max(...hours.slice(i, i + 3).map(q => q.here ?? q.speed ?? 0)) };
}
// A change comes up the coast, so Cape Moreton sometimes has it first. When the wind there has swung from a northerly to a southerly and hasn't yet
// at the airport, this is the reading when it did. From 2018 to 2024 that happened 104 times, and the airport had it within four hours in 80% of
// them, two hours in 71%. After any hour of northerly it's 7%.
function moreton(cape, now) {
  const there = (cape ?? []).filter(r => r.t <= now && now - r.t < 2 * FOUR), last = there.at(-1); if (!southerly(last, 8) || now - last.t > 2 * HOUR) return null;
  const near = (r, i, test) => there.slice(0, i).some(q => r.t - q.t <= FOUR && test(q)), r = there.find((r, i) => southerly(r, 12) && now - r.t <= FOUR && near(r, i, north) && !near(r, i, q => southerly(q, 12)));
  return r ? { ...r, by: Math.round((r.t + FOUR) / HOUR) * HOUR } : null;
}
