import { loadWeather, loadWind, loadAirport, loadSea, loadBuoy, loadGauge, getJSON } from './data.js';
import { loadTide, calibrate } from './tide.js';
import { plan, relation, SAIL_RANGE } from './rules.js';

const HOUR = 3600;
const view = () => innerWidth < 700 ? [12, 36] : [24, 48]; // hours of history and forecast
const REFRESH_MS = 10 * 60 * 1000;

const $ = id => document.getElementById(id);
const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const now = () => Date.now() / 1000;
const fmt = opts => { const f = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Brisbane', ...opts }); return t => f.format(t * 1000); };
const clock = fmt({ hour: 'numeric', minute: '2-digit' });
const hourOnly = fmt({ hour: 'numeric' });
const weekday = fmt({ weekday: 'short' });
const longDay = fmt({ weekday: 'long' });
const fullDate = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const dayKey = fmt({ year: 'numeric', month: '2-digit', day: '2-digit' });
const hourNum = t => Math.floor(((t + 10 * HOUR) % 86400) / HOUR); // Queensland is UTC+10 all year

const NAMES = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const compass = d => d == null ? '–' : NAMES[Math.round(d / 22.5) % 16];
const num = (v, dp = 0) => v == null ? '–' : v.toFixed(dp).replace(/^-(0(\.0+)?)$/, '$1');

let knots = store.get('unit', 'kn') === 'kn';
const speed = kn => kn == null ? '–' : Math.round(knots ? kn : kn * 1.852);
const unit = () => knots ? 'kn' : 'km/h';

const data = {};
const SOURCES = {
  tide: ['Tide predictions', loadTide],
  gauge: ['Golden Beach tide gauge', loadGauge],
  buoy: ['Caloundra wave buoy', loadBuoy],
  sea: ['Wave forecast', loadSea],
  airport: ['Airport wind', loadAirport],
  wind: ['Wind forecast', loadWind],
  weather: ['Weather forecast', loadWeather],
  coast: ['Map', async () => data.coast ?? getJSON('coast.json')],
};
const status = {};

/* ---------- Icons ---------- */
const CLOUD = '<path d="M13 35a8 8 0 0 1 .8-16A11 11 0 0 1 35 21.500a7 7 0 0 1-.5 13.500z" fill="var(--axis)"/>';
const SUN = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f2a600"/>` + [...Array(8)].map((_, i) => {
  const a = i * Math.PI / 4, p = k => `${(x + Math.cos(a) * r * k).toFixed(1)} ${(y + Math.sin(a) * r * k).toFixed(1)}`;
  return `<path d="M${p(1.4)}L${p(1.8)}" stroke="#f2a600" stroke-width="2.500" stroke-linecap="round"/>`;
}).join('');
const MOON = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M4-9A10 10 0 1 0 9 5 8 8 0 0 1 4-9z" fill="var(--ink-2)"/>`;
const drops = n => [16, 24, 32].slice(0, n).map(x => `<path d="M${x} 38l-2 6" stroke="var(--wave)" stroke-width="2.500" stroke-linecap="round"/>`).join('');
const WMO = [
  [0, 'Clear', 'clear'], [1, 'Mostly clear', 'clear'], [2, 'Partly cloudy', 'part'], [3, 'Overcast', 'cloud'],
  [48, 'Fog', 'fog'], [57, 'Drizzle', 'drizzle'], [67, 'Rain', 'rain'], [77, 'Snow', 'rain'],
  [82, 'Showers', 'shower'], [86, 'Snow showers', 'rain'], [99, 'Thunderstorms', 'storm'],
];
const sky = code => WMO.find(w => code <= w[0]) ?? WMO[3];
function icon(code, day = 1) {
  const [, label, kind] = sky(code);
  const orb = (x, y, r) => day ? SUN(x, y, r) : MOON(x, y, r / 9);
  const art = {
    clear: orb(24, 24, 10), part: orb(32, 15, 7) + CLOUD, cloud: CLOUD,
    fog: CLOUD + '<path d="M10 40h28M15 45h18" stroke="var(--axis)" stroke-width="2.500" stroke-linecap="round"/>',
    drizzle: CLOUD + drops(2), rain: CLOUD + drops(3), shower: orb(32, 15, 7) + CLOUD + drops(3),
    storm: CLOUD + '<path d="M25 31l-6 8h5l-3 7 9-10h-5l3-5z" fill="#f2a600"/>',
  }[kind];
  return `<svg class="icon" viewBox="0 0 48 48" role="img" aria-label="${label}">${art}</svg>`;
}
// Points the way the wind or swell travels; `d` is where it comes from.
const arrow = (d, size = '1em', colour = 'currentColor') => d == null ? '' :
  `<svg viewBox="-10 -10 20 20" style="width:${size};height:${size};display:inline-block;vertical-align:-.12em" aria-hidden="true"><path transform="rotate(${d + 180})" d="M0-9L6 7 0 3.500-6 7z" fill="${colour}"/></svg>`;

/* ---------- Lookups ---------- */
function nearest(list, t, within = HOUR) {
  let best = null;
  for (const r of list ?? []) if (!best || Math.abs(r.t - t) < Math.abs(best.t - t)) best = r;
  return best && Math.abs(best.t - t) <= within ? best : null;
}
function tideAt(t) {
  const p = data.tide?.points;
  if (!p || t < p[0].t || t > p.at(-1).t) return null;
  const i = Math.min(p.length - 2, Math.floor((t - p[0].t) / (p[1].t - p[0].t)));
  return p[i].h + (p[i + 1].h - p[i].h) * (t - p[i].t) / (p[i + 1].t - p[i].t);
}
// A live reading, or null once it is too old to call "now".
const fresh = (list, key) => { const r = list?.findLast(v => v[key] != null); return r && now() - r.t < 3 * HOUR ? r : null; };
const facts = list => `<dl class="facts">${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const waiting = (title, key) => `<h2>${title}</h2><p class="say">${status[key] ? 'Not available right now' : 'Loading…'}</p>`;

/* ---------- Now panels ---------- */
function tideNow() {
  const t = now(), pred = tideAt(t);
  if (pred == null) return null;
  const g = fresh(data.gauge, 'level');
  const surge = g && g.pred != null ? g.level - g.pred : null;
  const next = data.tide.extremes.filter(e => e.t > t);
  return { height: g ? pred + (surge ?? 0) : pred, pred, g, surge, next, rising: next[0]?.high };
}
function drawTide() {
  const n = tideNow();
  if (!n) return $('tide').innerHTML = waiting('Tide at Golden Beach', 'tide');
  const day = data.tide.extremes.filter(e => Math.abs(e.t - now()) < 14 * HOUR).map(e => e.h).concat(n.height);
  const lo = Math.min(...day), hi = Math.max(...day);
  const y = h => 92 - (h - lo) / (hi - lo || 1) * 78;
  const lvl = y(n.height), wave = `M22 ${lvl}q9-5 18 0t18 0V100H22z`;
  const first = n.next[0];
  const cm = Math.round(Math.abs(n.surge ?? 0) * 100);
  const src = !n.g ? 'Predicted. Gauge reading not available.' : `Gauge ${num(n.g.level, 2)} m at ${clock(n.g.t)}, ${
    n.surge == null ? 'no prediction to compare' : cm < 3 ? 'as predicted' : `${cm} cm ${n.surge > 0 ? 'above' : 'below'} prediction`}.`;
  $('tide').innerHTML = `<h2>Tide at Golden Beach</h2>
    <div><p class="big">${num(n.height, 1)}<small>m</small></p>
      <p class="say">${n.rising ? 'Rising' : 'Falling'} to ${num(first?.h, 1)} m at ${first ? clock(first.t) : '–'}</p></div>
    <div class="pic staff"><svg viewBox="0 0 66 100" role="img" aria-label="Tide staff between today's low and high">
      <path d="${wave}" fill="var(--tide)"/>
      <path d="M22 4V100M22 14h12M22 92h12M22 53h8M22 33.500h5M22 72.500h5" stroke="var(--ink)" stroke-width="1.500" fill="none"/>
      <path d="M8 ${lvl + (n.rising ? 5 : -5)}l5-9 5 9z" transform="rotate(${n.rising ? 0 : 180} 13 ${lvl})" fill="var(--ink)"/></svg></div>
    ${facts(n.next.slice(1, 4).map(e => [`${e.high ? 'High' : 'Low'}, ${clock(e.t)}`, `${num(e.h, 1)} m`]))}
    <p class="src">${src}</p>`;
}
function surfNow() {
  const b = fresh(data.buoy?.rows, 'hsig'), m = data.sea && nearest(data.sea.hourly, now());
  if (!b && !m) return null;
  return { b, m, h: b?.hsig ?? m.wave_height, period: b?.tp ?? m?.wave_period, dir: b?.dir ?? m?.wave_direction,
    sst: b?.sst ?? data.sea?.cur.sea_surface_temperature };
}
function drawSurf() {
  const s = surfNow();
  if (!s) return $('surf').innerHTML = waiting('Waves off Caloundra', 'sea');
  const near = (data.buoy?.near ?? []).map(n => [n.name, fresh(n.rows, 'hsig')]).filter(n => n[1]);
  $('surf').innerHTML = `<h2>Waves</h2>
    <div><p class="big">${num(s.h, 1)}<small>m</small></p>
      <p class="say">${num(s.period)} s from the ${compass(s.dir)} ${arrow(s.dir, '1.1em', 'var(--wave)')}</p></div>
    ${facts([['Water', `${num(s.sst, 1)}°`], ...near.map(([n, r]) => [n.replace('North Moreton Bay', 'N Moreton'), `${num(r.hsig, 1)} m`])])}
    <p class="src">${s.b ? `Caloundra buoy, ${clock(s.b.t)}` : 'Forecast. Buoy reading not available.'}</p>`;
}
const BEAUFORT = [[1, 'Calm'], [4, 'Light air'], [7, 'Light breeze'], [11, 'Gentle breeze'], [17, 'Moderate breeze'], [22, 'Fresh breeze'], [28, 'Strong breeze'], [34, 'Near gale'], [Infinity, 'Gale or stronger']];
// The feed's own "now", or the matching forecast hour once that is stale.
const forecastWind = () => {
  const c = data.wind?.cur;
  return c && now() - c.time < HOUR ? c : nearest(data.wind?.hourly, now());
};
function windNow() {
  const c = forecastWind(), a = data.airport?.at(-1);
  // The airport is 25 km north. It reports no direction in light, shifting winds.
  if (a && now() - a.t < 1.5 * HOUR) return { speed: a.speed, dir: a.dir ?? c?.wind_direction_10m, gust: a.gust, measured: true, src: `Sunshine Coast Airport, ${clock(a.t)}` };
  return c ? { speed: c.wind_speed_10m, dir: c.wind_direction_10m, gust: c.wind_gusts_10m, src: `Forecast over the water, ${clock(c.time ?? c.t)}` } : null;
}
function drawWind() {
  const c = windNow();
  if (!c) return $('wind').innerHTML = waiting('Wind', 'wind');
  const here = forecastWind();
  const ahead = (data.wind?.hourly ?? []).filter(h => h.t > now() && h.t < now() + 12 * HOUR);
  const peak = ahead.reduce((a, b) => b.wind_speed_10m > a.wind_speed_10m ? b : a, ahead[0]);
  const high = (data.airport ?? []).filter(o => dayKey(o.t) === dayKey(now())).reduce((a, b) => !a || b.speed > a.speed ? b : a, null);
  $('wind').innerHTML = `<h2>Wind</h2>
    <div><p class="big">${speed(c.speed)}<small>${unit()}</small></p>
      <p class="say">${BEAUFORT.find(b => c.speed < b[0])[1]}, ${compass(c.dir)} ${arrow(c.dir, '1.1em', 'var(--wind)')}</p></div>
    ${facts([c.measured && here ? ['Forecast here', `${speed(here.wind_speed_10m)} ${unit()} ${compass(here.wind_direction_10m)}`] : ['Gusts', c.gust == null ? '–' : `${speed(c.gust)} ${unit()}`], ...(high ? [[`High, ${clock(high.t)}`, `${speed(high.speed)} ${unit()} ${compass(high.dir)}`]] : []), [peak ? `Next, ${hourOnly(peak.t)}` : 'Next', peak ? `${speed(peak.wind_speed_10m)} ${unit()} ${compass(peak.wind_direction_10m)}` : '–']])}
    <p class="src">${c.src}</p>`;
}
const today = () => data.weather?.daily.find(d => dayKey(d.t + HOUR) === dayKey(now()));
function drawWeather() {
  const c = data.weather?.cur, d = today();
  if (!c || now() - c.time > 2 * HOUR) return $('weather').innerHTML = waiting('Weather', 'weather');
  $('weather').innerHTML = `<h2>Weather</h2>
    <div><p class="big">${num(c.temperature_2m)}<small>°C</small></p>
      <p class="say">${sky(c.weather_code)[1]}</p></div>
    <div class="pic">${icon(c.weather_code, c.is_day)}</div>
    ${facts([['Feels like', `${num(c.apparent_temperature)}°`], ['Humidity', `${num(c.relative_humidity_2m)}%`], ['UV / peak', `${num(c.uv_index)} / ${num(d?.uv_index_max)}`]])}
    <p class="src">${d ? `Sunrise ${clock(d.sunrise)}, sunset ${clock(d.sunset)}` : ''}</p>`;
}

/* ---------- Timeline: four plots on one time axis ---------- */
let scale = null;
function drawChart() {
  const box = $('chart'), W = box.clientWidth, H = box.clientHeight;
  if (!W || !H || box.hidden) return;
  const r = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const left = W < 700 ? 3.25 * r : 8.5 * r, right = r, top = 4.3 * r, bottom = .5 * r;
  const [past, ahead] = view();
  $('tl-h').textContent = past === 24 ? 'Past day and next two days' : `Past ${past} hours and next ${ahead}`;
  const t0 = Math.floor(now() / HOUR) * HOUR - past * HOUR, t1 = t0 + (past + ahead) * HOUR;
  const x = t => left + (t - t0) / (t1 - t0) * (W - left - right);
  const inView = l => (l ?? []).filter(p => p.t >= t0 && p.t <= t1);
  const out = [];
  const txt = (tx, ty, s, cls = '', anchor = 'start') => out.push(`<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" class="${cls}" text-anchor="${anchor}">${s}</text>`);

  // Night shading
  const days = data.weather?.daily ?? [];
  days.forEach((d, i) => {
    const a = Math.max(t0, i ? days[i - 1].sunset : d.t), b = Math.min(t1, d.sunrise);
    if (b > a) out.push(`<rect x="${x(a)}" y="${top}" width="${x(b) - x(a)}" height="${H - top - bottom}" fill="var(--night)"/>`);
  });

  // Time axis, with sky, temperature and chance of rain above it
  const perHour = (W - left - right) / (t1 - t0) * HOUR;
  const step = [3, 6, 12].find(n => n * perHour > 4.5 * r) ?? 12, ticks = Math.min(step, 3 * perHour > 1.8 * r ? 3 : 6);
  if (W >= 700) txt(0, 3.7 * r, 'Chance of rain');
  for (let t = t0; t <= t1; t += HOUR) {
    const h = hourNum(t);
    if (h % step) continue;
    out.push(`<path d="M${x(t)} ${top}V${H - bottom}" stroke="var(${h ? '--grid' : '--axis'})"/>`);
    if (x(t) > left + r && x(t) < W - 2 * r) {
      txt(x(t), 2.6 * r, h ? hourOnly(t) : weekday(t), h ? '' : 'val', 'middle');
      const w = nearest(data.weather?.hourly, t, 0);
      if (w) {
        out.push(`<g transform="translate(${x(t) - 2 * r} ${.1 * r})">${icon(w.weather_code, w.is_day).replace('class="icon"', `width="${1.75 * r}" height="${1.75 * r}"`)}</g>`);
        txt(x(t), 1.4 * r, `${num(w.temperature_2m)}°`, 'val');
        const wet = data.weather.hourly.filter(p => Math.abs(p.t - t) <= step * HOUR / 2).map(p => p.precipitation_probability ?? 0);
        txt(x(t), 3.7 * r, `${Math.max(...wet)}%`, '', 'middle');
      }
    }
  }

  const wind = inView(data.wind?.hourly), sea = inView(data.sea?.hourly), airport = inView(data.airport);
  // Past arrows show the measured direction, future ones the forecast.
  const windDirs = wind.map(p => [p.t, (p.t < now() ? nearest(airport, p.t, 1800)?.dir : null) ?? p.wind_direction_10m]);
  const plots = [
    { name: 'Wind', sub: ['Measured at airport', `Forecast here, ${unit()}`], weight: 3.7, colour: '--wind', line: wind.map(p => [p.t, +speed(p.wind_speed_10m)]), gust: wind.map(p => [p.t, +speed(p.wind_gusts_10m)]), over: airport.map(p => [p.t, +speed(p.speed)]), dirs: windDirs, area: true, floor: knots ? 20 : 40, every: knots ? 10 : 20, dp: 0 },
    { name: 'Tide', sub: ['Golden Beach, m'], weight: 1.1, colour: '--tide', line: inView(data.tide?.points).map(p => [p.t, p.h]), over: inView(data.gauge).filter(p => p.level != null).map(p => [p.t, p.level]), area: true, floor: null, dp: 1 },
    { name: 'Waves', sub: ['Offshore, m'], weight: .9, colour: '--wave', line: sea.map(p => [p.t, p.wave_height]), over: inView(data.buoy?.rows).map(p => [p.t, p.hsig]), dirs: sea.map(p => [p.t, p.wave_direction]), area: true, floor: 1, dp: 1 },
  ];
  const gap = (W < 700 ? 2 : .9) * r, total = plots.reduce((s, p) => s + p.weight, 0);
  const room = H - top - bottom - gap * (plots.length - (W < 700 ? .1 : .25));
  let y0 = top + gap * (W < 700 ? .9 : .75);
  for (const p of plots) {
    const h = room * p.weight / total, y1 = y0 + h;
    const strip = p.dirs ? .95 * r : 0; // arrows sit in their own band above the plot
    const vals = [p.line, p.over, p.gust].flatMap(s => (s ?? []).map(v => v[1])).filter(v => v != null);
    const wide = W >= 700;
    if (wide) { txt(0, y0 + r, p.name, 'name'); p.sub.forEach((s, i) => txt(0, y0 + (2.2 + 1.15 * i) * r, s)); } else txt(left, y0 - .4 * r, p.name, 'name');
    if (!vals.length) { txt(left + r, y0 + h / 2, 'Not available right now'); y0 = y1 + gap; continue; }
    const top1 = Math.max(...vals, p.floor ?? 0), max = p.every ? Math.ceil(top1 / p.every) * p.every : niceMax(top1), min = Math.min(0, ...vals);
    const y = v => y1 - (v - min) / (max - min) * (h - strip);
    if (p.name === 'Wind') { // the band to look for when choosing a sail
      const [lo, hi] = SAIL_RANGE.map(v => +speed(v));
      out.push(`<rect x="${left}" y="${y(hi)}" width="${W - left - right}" height="${y(lo) - y(hi)}" fill="var(--good)" opacity=".16"/>`);
      txt(left + .5 * r, y(hi) + 1.05 * r, wide ? `Sailing range, ${lo} to ${hi} ${unit()}` : 'Sailing');
    }
    const marks = p.every ? [...Array(max / p.every + 1)].map((_, i) => i * p.every) : h - strip < 2.4 * r ? [0, max] : [0, max / 2, max];
    for (const v of marks) {
      out.push(`<path d="M${left} ${y(v)}H${W - right}" stroke="var(${v === 0 ? '--axis' : '--grid'})"/>`);
      txt(left - .5 * r, y(v) + .3 * r, num(v, p.dp === 0 && v % 1 ? 1 : p.dp), 'num', 'end');
    }
    const path = s => s.filter(v => v[1] != null).map((v, i) => `${i ? 'L' : 'M'}${x(v[0]).toFixed(1)} ${y(v[1]).toFixed(1)}`).join('');
    const stroke = (s, c, w, o = 1) => out.push(`<path d="${path(s)}" fill="none" stroke="var(${c})" stroke-width="${w}" opacity="${o}" stroke-linejoin="round" stroke-linecap="round"/>`);
    if (p.area && p.line.length) out.push(`<path d="${path(p.line)}L${x(p.line.at(-1)[0])} ${y1}L${x(p.line[0][0])} ${y1}z" fill="var(${p.colour})" opacity=".12"/>`);
    if (p.gust) stroke(p.gust, p.colour, 1.5, .5);
    if (p.line) stroke(p.line, p.colour, 2.5);
    if (p.over?.length) stroke(p.over, '--ink', 2);
    p.dirs?.forEach(([t, d]) => {
      if (d == null || hourNum(t) % ticks || x(t) < left + r || x(t) > W - r) return;
      const s = (p.name === 'Wind' ? .06 : .042) * r;
      out.push(`<path transform="translate(${x(t)} ${y0 + .35 * r}) rotate(${d + 180}) scale(${s})" d="M0-9L6 7 0 3.500-6 7z" fill="var(--ink-2)"/>`);
    });
    if (p.name === 'Wind' && wide) { // name the strongest hour of each day, measured then forecast
      const done = [];
      const mark = (list, colour) => {
        const byDay = new Map();
        for (const v of list) byDay.set(dayKey(v[0]), [...(byDay.get(dayKey(v[0])) ?? []), v]);
        for (const l of byDay.values()) {
          const top = l.reduce((a, b) => b[1] > a[1] ? b : a), px = x(top[0]);
          if (l.length < 4 || top[1] < +speed(6) || px < left + r || done.some(d => Math.abs(d - px) < 7 * r)) continue;
          done.push(px);
          out.push(`<circle cx="${px}" cy="${y(top[1])}" r="${.28 * r}" fill="var(${colour})" stroke="var(--surface)" stroke-width="2"/>`);
          txt(Math.max(left + 4 * r, Math.min(px, W - 4 * r)), y(top[1]) - .6 * r, `${top[1]} ${unit()}, ${clock(top[0])}`, 'val halo', 'middle');
        }
      };
      mark(p.over, '--ink');
      mark(p.line.filter(v => v[0] > now()), p.colour);
    }
    if (p.name === 'Tide') for (const e of data.tide?.extremes ?? []) {
      if (e.t < t0 + HOUR || e.t > t1 - HOUR) continue;
      const cy = y(e.h);
      out.push(`<circle cx="${x(e.t)}" cy="${cy}" r="${.28 * r}" fill="var(--tide)" stroke="var(--surface)" stroke-width="2"/>`);
      if (wide) txt(x(e.t), e.high ? cy - .55 * r : cy - .6 * r, `${num(e.h, 1)} m, ${clock(e.t)}`, 'val', 'middle');
    }
    y0 = y1 + gap;
  }
  const nx = x(now());
  out.push(`<path d="M${nx} ${top - .2 * r}V${H - bottom}" stroke="var(--ink)" stroke-width="2"/>`);
  out.push(`<path id="cross" d="M0 ${top}V${H - bottom}" stroke="var(--ink-2)" visibility="hidden"/>`);
  box.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true">${out.join('')}</svg>`;
  scale = { x, t0, t1, left, right, W };
}
function niceMax(v) {
  const s = [1, 2, 3, 4, 5, 6, 8, 10];
  const m = 10 ** Math.floor(Math.log10(v || 1));
  return s.find(k => k * m >= v * 1.02) * m;
}

/* ---------- Tooltip and table ---------- */
function readout(t) {
  const m = t <= now() ? nearest(data.airport, t, 1200) : null;
  const r = nearest(data.weather?.hourly, t, 1800), w = nearest(data.wind?.hourly, t, 1800), s = nearest(data.sea?.hourly, t, 1800), h = tideAt(t);
  return [
    ['--tide', h == null ? '–' : `${num(h, 1)} m`, 'tide'],
    ['--wave', s ? `${num(s.wave_height, 1)} m ${compass(s.wave_direction)}` : '–', s ? `waves, ${num(s.wave_period)} s` : 'waves'],
    ...(m ? [['--ink', m.speed ? `${speed(m.speed)} ${unit()} ${m.dir == null ? 'variable' : compass(m.dir)}` : 'Calm', 'wind, measured']] : []),
    ['--wind', w ? `${speed(w.wind_speed_10m)} ${unit()} ${compass(w.wind_direction_10m)}` : '–', w ? `forecast, gusts ${speed(w.wind_gusts_10m)}` : 'wind forecast'],
    ['--rain', r ? `${num(r.precipitation_probability)}%` : '–', 'chance of rain'],
  ];
}
let cursor = null;
function point(t) {
  if (!scale) return;
  cursor = Math.max(scale.t0, Math.min(scale.t1, Math.round(t / HOUR) * HOUR));
  const px = scale.x(cursor), line = $('cross'), tip = $('tip');
  line.setAttribute('transform', `translate(${px} 0)`);
  line.setAttribute('visibility', 'visible');
  tip.innerHTML = `<b>${weekday(cursor)} ${hourOnly(cursor)}</b>` + readout(cursor).map(([c, v, l]) => `<div><i style="background:var(${c})"></i><strong>${v}</strong><span>${l}</span></div>`).join('');
  tip.hidden = false;
  const at = px + $('chart').offsetLeft, w = tip.offsetWidth;
  tip.style.left = `${at + w + 24 > scale.W ? at - w - 12 : at + 12}px`;
  tip.style.top = `${$('chart').offsetTop + 60}px`;
}
function unpoint() { cursor = null; $('tip').hidden = true; $('cross')?.setAttribute('visibility', 'hidden'); }
$('chart').addEventListener('pointermove', e => {
  if (!scale) return;
  const px = e.clientX - $('chart').getBoundingClientRect().left;
  if (px < scale.left) return unpoint();
  point(scale.t0 + (px - scale.left) / (scale.W - scale.left - scale.right) * (scale.t1 - scale.t0));
});
$('chart').addEventListener('pointerleave', unpoint);
$('chart').addEventListener('blur', unpoint);
$('chart').addEventListener('keydown', e => {
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (d) { e.preventDefault(); point((cursor ?? now()) + d * HOUR); }
});
function drawTable() {
  const [past, ahead] = view(), start = Math.floor(now() / HOUR) * HOUR - past * HOUR;
  $('hours').innerHTML = `<table><thead><tr><th>Time</th><th>Tide</th><th>Waves</th><th>Wind measured</th><th>Wind forecast</th><th>Rain chance</th><th>Temp</th></tr></thead><tbody>${
    [...Array(past + ahead + 1)].map((_, i) => {
      const t = start + i * HOUR, w = nearest(data.weather?.hourly, t, 0);
      const all = readout(t), m = all.length > 4 ? all.splice(2, 1)[0][1] : '–', [a, b, c, d] = all;
      return `<tr${i === past ? ' class="at-now"' : ''}><th>${weekday(t)} ${hourOnly(t)}</th><td>${a[1]}</td><td>${b[1]}${b[1] === '–' ? '' : b[2].slice(5)}</td><td>${m}</td><td>${c[1]}${c[1] === '–' ? '' : c[2].replace('forecast', '')}</td><td>${d[1]}</td><td>${w ? num(w.temperature_2m) + '°' : '–'}</td></tr>`;
    }).join('')}</tbody></table>`;
}

/* ---------- Map ---------- */
const SAY = { onshore: 'onshore', offshore: 'offshore', cross: 'cross-shore' };
const TWO_LINES = ['Golden Beach', 'Wave buoy'];
function drawMap() {
  const box = $('map'), W = box.clientWidth, H = box.clientHeight, c = data.coast;
  if (!W || !H) return;
  if (!c) return box.innerHTML = `<p class="say">${status.coast?.error ? 'Map not available right now' : 'Loading…'}</p>`;
  const r = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const k = Math.min(W / 5500, H / 9600), ox = W / 2 - 150 * k, oy = H / 2 - 0 * k; // metres to pixels
  const X = x => ox + x * k, Y = y => oy + y * k, out = [];
  const w = windNow(), s = surfNow(), t = tideNow();

  if (s?.dir != null) { // swell crests lie across the direction of travel
    const gap = 2.4 * r, reach = Math.hypot(W, H), lines = [];
    for (let y = -reach; y < reach; y += gap) {
      let d = `M${-reach} ${y}`;
      for (let x = -reach; x < reach; x += 5 * r) d += `q${1.25 * r} ${-.4 * r} ${2.5 * r} 0t${2.5 * r} 0`;
      lines.push(d);
    }
    out.push(`<path transform="translate(${W / 2} ${H / 2}) rotate(${s.dir})" d="${lines.join('')}" fill="none" stroke="var(--wave)" stroke-opacity=".32" stroke-width="1.5"/>`);
  }
  const shape = `transform="translate(${ox} ${oy}) scale(${k})"`;
  out.push(`<path ${shape} d="${c.land}" fill="var(--land)" stroke="var(--shore)" stroke-width="${1.25 / k}"/><path ${shape} d="${c.inland}" fill="var(--sea)"/>`);
  if (w?.dir != null) for (const [x, y] of [[2150, -3700], [2300, 250], [1300, 1500], [2300, 2650], [1000, 4000]]) {
    const len = (1.1 + Math.min(w.speed, 25) * .09) * r; // longer when stronger
    out.push(`<g transform="translate(${X(x)} ${Y(y)}) rotate(${w.dir + 180})"><path d="M0 ${len}V${-len + .5 * r}" stroke="var(--wind)" stroke-width="${.17 * r}" stroke-linecap="round"/><path d="M0 ${-len - .3 * r}l${.45 * r} ${r}h${-.9 * r}z" fill="var(--wind)"/></g>`);
  }
  const label = (x, y, a, b, end) => out.push(`<text x="${x}" y="${y}" text-anchor="${end ? 'end' : 'start'}"><tspan class="b">${a}</tspan>${TWO_LINES.includes(a) || !end ? `<tspan x="${x}" dy="1.25em">${b}</tspan>` : `<tspan dx=".4em">${b}</tspan>`}</text>`);
  for (const b of c.beaches) {
    const rel = w?.dir != null && relation(w.dir, b.faces);
    out.push(`<path ${shape} d="${b.d}" fill="none" stroke="var(--${rel || 'axis'})" stroke-width="${.45 * r / k}" stroke-linejoin="round"/>`);
    out.push(`<circle cx="${X(b.x)}" cy="${Y(b.y)}" r="${.4 * r}" fill="var(--${rel || 'axis'})" stroke="var(--ink)" stroke-width="1.5"/>`);
    label(X(b.x) - .9 * r, Y(b.y) + (TWO_LINES.includes(b.name) ? -.1 : .35) * r, b.name, rel ? SAY[rel] : '', true);
  }
  const post = (x, y, a, b, left) => { out.push(`<path d="M${X(x)} ${Y(y) - .45 * r}l${.45 * r} ${.45 * r}-${.45 * r} ${.45 * r}-${.45 * r}-${.45 * r}z" fill="var(--ink)"/>`); label(X(x) + (left ? -.8 : .8) * r, Y(y) - .1 * r, a, b, left); };
  if (s?.b) post(2470, 4044, 'Wave buoy', `${num(s.h, 1)} m, ${num(s.period)} s`, true);
  if (t) post(-1033, 2615, 'Tide gauge', `${num(t.height, 1)} m, ${t.rising ? 'rising' : 'falling'}`);
  box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Map of Caloundra. ${c.beaches.map(b => `${b.name}: ${w?.dir != null ? SAY[relation(w.dir, b.faces)] : 'no wind reading'}`).join('. ')}">${out.join('')}</svg>`;
}

/* ---------- Best times and week ---------- */
function plans() {
  if (!data.weather || !data.wind || !data.sea || !data.coast) return null;
  const at = l => new Map(l.map(h => [h.t, h])), wind = at(data.wind.hourly), sea = at(data.sea.hourly);
  const hours = data.weather.hourly.map(h => ({ ...h, ...wind.get(h.t), ...sea.get(h.t), tide: tideAt(h.t) })).filter(h => h.wind_speed_10m != null);
  return data.weather.daily.filter(d => d.t + 86400 > now()).slice(0, 7).map(d => ({
    d, ...plan(d, hours.filter(h => h.t >= d.t && h.t < d.t + 86400), data.coast.beaches, now(), hourNum),
  }));
}
const dayName = d => dayKey(d.t + HOUR) === dayKey(now()) ? 'Today' : dayKey(d.t + HOUR) === dayKey(now() + 86400) ? 'Tomorrow' : longDay(d.t + HOUR);
const span = (p, join = ' to ') => {
  const [a, b] = [hourOnly(p.from), hourOnly(p.to)];
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}${join}${b}` : `${a}${join}${b}`;
};
const windText = h => `${speed(h.wind_speed_10m)} ${unit()} ${compass(h.wind_direction_10m)}`;
const WHY = {
  surf: p => `${num(p.hour.wave_height, 1)} m at ${num(p.hour.wave_period)} s, wind ${windText(p.hour)}, ${SAY[relation(p.hour.wind_direction_10m, p.beach.faces)]}`,
  swim: p => `${p.hour.tide == null ? '' : `Tide ${num(p.hour.tide, 1)} m, `}waves ${num(p.hour.wave_height, 1)} m, wind ${windText(p.hour)}`,
  sail: p => `Wind ${windText(p.hour)}, gusts ${speed(p.hour.wind_gusts_10m)}${p.hour.tide == null ? '' : `, tide ${num(p.hour.tide, 1)} m`}`,
};
const TITLE = { surf: 'Surf', swim: 'Swim', sail: 'Sail' };
function drawBest() {
  const days = plans();
  $('best').innerHTML = Object.keys(TITLE).map(k => {
    if (!days) return `<article>${waiting(TITLE[k], Object.keys(status).find(s => status[s].error) ?? 'sea')}</article>`;
    // The next good window, unless a fair one comes at least two days sooner.
    const good = days.findIndex(x => x[k]?.good), any = days.findIndex(x => x[k]);
    const i = good >= 0 && good - any < 2 ? good : any, p = days[i]?.[k];
    if (!p) return `<article><h2>${TITLE[k]}</h2><p class="when">Nothing in the next week</p></article>`;
    return `<article><h2>${TITLE[k]} <span class="chip ${p.good ? 'good' : 'fair'}">${p.good ? 'Good' : 'Fair'}</span></h2>
      <p class="when">${dayName(days[i].d)}, ${span(p)}</p><p class="src"><b>${p.beach.name}.</b> ${WHY[k](p)}</p></article>`;
  }).join('');
}
function drawWeek() {
  if (!data.weather) return $('week').innerHTML = waiting('', 'weather');
  const days = plans() ?? data.weather.daily.filter(d => d.t + 86400 > now()).slice(0, 7).map(d => ({ d }));
  $('week').innerHTML = `<div class="days">${days.map(({ d, ...p }) => {
    // The daily code is the worst hour, day or night; show the worst hour from 9 am to 5 pm instead.
    // Wind runs to 6 pm, when the sailing window closes.
    const mid = (l, end = 17) => (l ?? []).filter(h => h.t >= d.t + 9 * HOUR && h.t <= d.t + end * HOUR);
    const light = mid(data.weather.hourly).map(h => h.weather_code);
    const w = mid(data.wind?.hourly, 18).reduce((a, b) => !a || b.wind_speed_10m > a.wind_speed_10m ? b : a, null);
    return `<div class="day"><h3>${dayName(d) === 'Today' ? 'Today' : weekday(d.t + HOUR)}</h3>
      <p class="temps">${icon(light.length ? Math.max(...light) : d.weather_code)}${num(d.temperature_2m_max)}° <span>${num(d.temperature_2m_min)}°</span></p>
      <p>${w ? `<span>to</span> ${speed(w.wind_speed_10m)} ${unit()} ${compass(w.wind_direction_10m)}` : '–'}, <span>rain</span> ${num(d.precipitation_probability_max)}%</p>
      ${Object.keys(TITLE).map(k => `<p class="go"><span>${TITLE[k]}</span> ${p[k] ? `<b class="chip ${p[k].good ? 'good' : 'fair'}" title="${p[k].beach.name}. ${WHY[k](p[k])}">${span(p[k], '–').replace(/ /g, '')}</b>` : '–'}</p>`).join('')}</div>`;
  }).join('')}</div>`;
}

/* ---------- Header, footer, controls ---------- */
function drawSources() {
  const all = Object.entries(SOURCES).map(([k, [name]]) => ({ name, ...status[k] }));
  const failed = all.filter(s => s.error), oldest = Math.min(...all.filter(s => !s.error).map(s => s.at ?? 0));
  const ago = l => { const at = l.map(s => s.at).filter(Boolean); return at.length ? `, showing data from ${clock(Math.min(...at))}` : ''; };
  $('sources').innerHTML = [...new Set(failed.map(s => s.why))].map(why => {
    const l = failed.filter(s => s.why === why), names = l.map((s, i) => i ? s.name.replace(/^[A-Z](?=[a-z]+ )(?!olden|aloundra)/, c => c.toLowerCase()) : s.name);
    return `<span class="fail">${why === 'no internet' ? 'No internet' : `${names.join(', ')}: ${why}`}${ago(l)}. Next try ${clock(Math.min(...l.map(s => s.next)))}.</span>`;
  }).join('') + (oldest > 0 && oldest < Infinity ? `<span>${failed.length ? 'Other feeds' : 'All feeds'} checked at ${clock(oldest)}</span>` : failed.length === all.length ? '' : '<span>Some feeds are loading</span>');
}
function drawTheme() {
  const pick = store.get('theme', 'auto'), d = today(), t = now();
  const night = d ? t < d.sunrise || t > d.sunset : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = pick === 'auto' ? (night ? 'dark' : 'light') : pick;
  $('theme').textContent = `Theme: ${pick}`;
}
function draw() {
  drawTheme(); drawTide(); drawSurf(); drawWind(); drawWeather();
  drawMap(); drawBest(); drawWeek(); drawSources();
  if (!$('hours').hidden) drawTable();
  unpoint(); drawChart();
}
$('unit').onclick = () => { knots = !knots; store.set('unit', knots ? 'kn' : 'kmh'); $('unit').textContent = knots ? 'Knots' : 'km/h'; draw(); };
$('unit').textContent = knots ? 'Knots' : 'km/h';
$('theme').onclick = () => { store.set('theme', { auto: 'light', light: 'dark', dark: 'auto' }[store.get('theme', 'auto')]); draw(); };
$('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
$('full').hidden = !document.fullscreenEnabled;
$('table').onclick = () => {
  const on = $('hours').hidden;
  $('hours').hidden = !on; $('chart').hidden = on;
  $('table').setAttribute('aria-pressed', on);
  $('table').textContent = on ? 'Show as chart' : 'Show as table';
  draw();
  if (on) $('hours').scrollTop = $('hours').querySelector('.at-now').offsetTop - 3 * $('hours').querySelector('tr').offsetHeight;
};

// The last good copy of each feed is kept in the browser, so a reload during
// an outage still has something to show. Copies over a day old are ignored.
const KEEP = ['gauge', 'buoy', 'sea', 'airport', 'wind', 'weather'];
for (const k of KEEP) {
  try {
    const { at, value } = JSON.parse(store.get(`feed-${k}`, 'null')) ?? {};
    if (now() - at < 86400) { data[k] = value; status[k] = { at }; }
  } catch { /* unreadable copy */ }
}
const busy = new Set();
async function refresh(which = () => true) {
  const due = Object.entries(SOURCES).filter(([k]) => !busy.has(k) && which(status[k] ?? {}));
  await Promise.all(due.map(async ([k, [, load]]) => {
    busy.add(k);
    try {
      data[k] = await load();
      if (data.tide) data.tide = calibrate(data.tide, data.gauge);
      status[k] = { at: now() };
      if (KEEP.includes(k)) store.set(`feed-${k}`, JSON.stringify({ at: now(), value: data[k] }));
    } catch (e) {
      console.warn(k, e);
      // Wait 1, 2, 4, then 8 minutes between tries, or as long as the feed asks, up to half an hour.
      const fails = (status[k]?.fails ?? 0) + 1, wait = Math.min(e.wait ?? 60 * 2 ** Math.min(fails - 1, 3), 1800);
      status[k] = { error: true, at: status[k]?.at, fails, next: now() + wait, why: navigator.onLine ? e.why ?? 'not available' : 'no internet' };
    } finally { busy.delete(k); }
    draw();
  }));
}
const isDue = s => s.error ? now() >= s.next : now() - (s.at ?? 0) >= REFRESH_MS / 1000 - 5;
let lock;
async function stayAwake() { // stops a wall display from sleeping, where supported
  try { lock ??= await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } catch { /* not allowed */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { stayAwake(); refresh(isDue); } });
// After sleep or a dropout, try again as soon as the connection returns.
addEventListener('online', () => refresh(s => s.error || isDue(s)));
const resized = new ResizeObserver(() => { unpoint(); drawChart(); drawMap(); });
resized.observe($('chart')); resized.observe($('map'));

let minute;
function tick() {
  const t = now();
  $('time').textContent = clock(t);
  $('date').textContent = fullDate(t);
  if (minute !== undefined && minute !== clock(t) && cursor == null) draw();
  minute = clock(t);
}
const opened = Date.now();
tick(); setInterval(tick, 1000);
draw(); refresh();
setInterval(() => refresh(isDue), 60 * 1000);
stayAwake();
// Reload once a day so a wall display picks up new versions of this page.
setInterval(() => { if (Date.now() - opened > 20 * HOUR * 1000 && hourNum(now()) === 3 && navigator.onLine) location.reload(); }, 60 * 1000);
