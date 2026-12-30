// Fetches every feed and tidies it. All times are Unix seconds, speeds knots.
import { waveAt, BIGGEST, sun, sunWay, moon, moonLook } from './model.js';
import { midnight } from './format.js';

const PLACE = 'latitude=-26.83&longitude=153.12';                        // Golden Beach
const WATER = 'latitude=-26.83&longitude=153.13&cell_selection=sea';     // the water beside it
const BUOY = 'latitude=-26.8466&longitude=153.1544&cell_selection=sea';  // the Caloundra wave buoy
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const MARINE = 'https://marine-api.open-meteo.com/v1/marine';
const AIRPORT = 'https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?network=AU__ASOS&station=YBSU' +
  '&tz=Etc/UTC&format=onlycomma&missing=empty&latlon=no&report_type=3&report_type=4';
const QLD = 'https://www.data.qld.gov.au/api/3/action/datastore_search';
const WAVES = '2bbef99e-9974-49b9-a316-57402b00609c';
const STORM_TIDE = '7afe7233-fae0-4024-bc98-3a72f05675bd';

export async function get(url, read, tries = 3, more = {}) { // `more` goes to the browser's fetch
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000), cache: 'no-cache', ...more });
    if (res.status === 429) { // too many requests: asking again at once only makes it worse
      const daily = /daily/i.test(await res.text());
      throw Object.assign(new Error('HTTP 429'), { why: daily ? 'daily limit reached' : 'too many requests', wait: +res.headers.get('retry-after') || (url.startsWith(AIRPORT) ? 60 : 300) });
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await read(res);
  } catch (e) {
    if (tries <= 1 || e.wait || !navigator.onLine) throw e;
    await new Promise(done => setTimeout(done, 2000));
    return get(url, read, tries - 1, more);
  }
}
export const getJSON = url => get(url, res => res.json());
const getText = url => get(url, res => res.text());

const rows = block => block.time.map((t, i) =>
  Object.fromEntries(Object.keys(block).map(k => [k === 'time' ? 't' : k, k === 'time' ? t : block[k][i]])));
const round = (v, k = 100) => v == null ? null : Math.round(v * k) / k;
const mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
const meanDir = l => l.length ? (Math.atan2(...['sin', 'cos'].map(f => l.reduce((s, d) => s + Math[f](d * Math.PI / 180), 0))) * 180 / Math.PI + 360) % 360 : null;
const enough = (list, what) => { if (!list.length) throw new Error(`no ${what}`); return list; };

/* ---------- Forecasts, from Open-Meteo ---------- */
export async function loadWeather() {
  const j = await getJSON(`${FORECAST}?${PLACE}&timeformat=unixtime&timezone=Australia%2FBrisbane&past_days=1&forecast_days=3` +
    '&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,precipitation_probability,uv_index');
  return { hourly: enough(rows(j.hourly), 'weather') };
}

// Nine forecast models. Their average, tuned to the airport, beats any one of them.
const WIND_MODELS = ['ecmwf_ifs', 'ecmwf_ifs025', 'ecmwf_aifs025_single', 'gfs_global', 'icon_global', 'gem_global',
  'meteofrance_arpege_world', 'ukmo_global_deterministic_10km', 'cma_grapes_global'];
export async function loadWind() {
  const j = await getJSON(`${FORECAST}?${WATER}&timeformat=unixtime&wind_speed_unit=kn&past_days=31&forecast_days=3` +
    `&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&models=${WIND_MODELS}`);
  const h = j.hourly, rad = Math.PI / 180;
  const part = (m, i) => {
    const s = h[`wind_speed_10m_${m}`]?.[i], d = h[`wind_direction_10m_${m}`]?.[i];
    return s == null || d == null ? null : [s, s * Math.sin(d * rad), s * Math.cos(d * rad)];
  };
  return enough(h.time.map((t, i) => {
    const all = WIND_MODELS.map(m => part(m, i)).filter(Boolean), lead = part('ecmwf_ifs', i) ?? all[0];
    if (all.length < 4) return null;
    const [s, u, v] = [0, 1, 2].map(k => round(mean(all.map(a => a[k]))));
    const gusts = h.wind_gusts_10m_ecmwf_ifs?.[i];
    return { t, s, u, v, eu: round(lead[1]), ev: round(lead[2]), gust: gusts == null || lead[0] < 1 ? null : round(gusts / lead[0]) };
  }).filter(Boolean), 'wind forecast');
}

const RAIN_MODELS = ['ecmwf_ifs', 'gfs_global', 'icon_global', 'gem_global', 'meteofrance_arpege_world', 'ukmo_global_deterministic_10km', 'cma_grapes_global'];
export async function loadRain() {
  const j = await getJSON(`${FORECAST}?${PLACE}&timeformat=unixtime&past_days=1&forecast_days=3&hourly=precipitation&models=${RAIN_MODELS}`);
  return enough(j.hourly.time.map((t, i) => {
    const mm = RAIN_MODELS.map(m => j.hourly[`precipitation_${m}`]?.[i]).filter(v => v != null);
    return mm.length < 3 ? null : { t, share: round(mean(mm.map(v => +(v > .1)))), mm: round(mean(mm)) };
  }).filter(Boolean), 'rain forecast');
}

// The cloud that the light has to get past, for skies.js: low and middle, in percent, 200 and 300 km out towards where the sun comes `up` and goes `down`. When a moon near full
// comes up around sunset in the next three days, there's also the low cloud out to `sea`, 60 km towards it. The sun moves so little from day to day that today's places do for all three.
const EARTH = 6371, rad = Math.PI / 180;
function away(km, [east, south]) { // that far from here, along the ground
  const a = -26.83 * rad, x = km / EARTH, lat = Math.asin(Math.sin(a) * Math.cos(x) - Math.cos(a) * Math.sin(x) * south / Math.hypot(east, south));
  return [lat / rad, 153.12 + Math.atan2(east / Math.hypot(east, south) * Math.sin(x) * Math.cos(a), Math.cos(x) - Math.sin(a) * Math.sin(lat)) / rad].map(v => v.toFixed(2));
}
export async function loadFar() {
  const t0 = midnight(Date.now() / 1000), today = sun(t0), full = [0, 1, 2].map(i => t0 + i * 86400).find(d => { const { rise } = moon(d); return Math.abs(rise - sun(d).set) < 6000 && moonLook(rise).full > .95; });
  const places = [...[today.rise, today.set].flatMap(t => [200, 300].map(km => away(km, sunWay(t)))), ...full ? [away(60, moonLook(moon(full).rise).way)] : []];
  const j = await getJSON(`${FORECAST}?latitude=${places.map(p => p[0])}&longitude=${places.map(p => p[1])}&cell_selection=nearest&timeformat=unixtime&timezone=Australia%2FBrisbane&forecast_days=3&hourly=cloud_cover_low,cloud_cover_mid`);
  const at = (p, i) => [j[p].hourly.cloud_cover_low[i], j[p].hourly.cloud_cover_mid[i]];
  return enough(j[0].hourly.time.map((t, i) => ({ t, up: [at(0, i), at(1, i)], down: [at(2, i), at(3, i)], ...full && { sea: at(4, i)[0] } })).filter(r => ![...r.up, ...r.down].flat().includes(null)), 'cloud further out');
}

// Two wave models, turned into waves at the Caloundra buoy.
export async function loadSea() {
  const j = await getJSON(`${MARINE}?${BUOY}&timeformat=unixtime&past_days=8&forecast_days=3&models=ecmwf_wam,meteofrance_wave` +
    '&hourly=wave_height,wave_direction,wave_period,wave_peak_period,wind_wave_height,swell_wave_height,secondary_swell_wave_height');
  return enough(rows(j.hourly).map(r => {
    const one = (m, period) => { const v = { h: r[`wave_height_${m}`], dir: r[`wave_direction_${m}`], period: r[`${period}_${m}`] }; return v.h == null || v.dir == null || v.period == null ? null : v; };
    const e = one('ecmwf_wam', 'wave_peak_period'), m = one('meteofrance_wave', 'wave_period');
    const [wind, ...swell] = ['wind_wave', 'swell_wave', 'secondary_swell_wave'].map(k => r[`${k}_height_meteofrance_wave`] ?? 0), all = Math.hypot(wind, ...swell);
    return { t: r.t, ...waveAt(e, m && { ...m, chop: all ? wind / all : null }) };
  }).filter(r => r.h != null), 'wave forecast');
}

/* ---------- Measurements ---------- */
// Sunshine Coast Airport's half-hourly reports, relayed by Iowa State University.
async function airport(fields, hours) {
  const text = await getText(`${AIRPORT}&data=${fields.join('&data=')}&hours=${hours}`);
  return text.trim().split('\n').slice(1).map(line => {
    const [, at, ...v] = line.split(',');
    return [Date.parse(`${at?.replace(' ', 'T')}Z`) / 1000, ...v.map(x => x?.trim() ?? '')];
  }).filter(r => r[0] && number(r[1]) != null).sort((a, b) => a[0] - b[0]);
}
const number = v => v === '' || v == null || !Number.isFinite(+v) ? null : +v; // anything else, such as M for missing, is no reading
export async function loadAirport() {
  return enough((await airport(['sknt', 'drct', 'gust', 'tmpf', 'relh'], 50)).map(([t, kn, dir, gust, f, rh]) => ({
    t, speed: +kn, dir: +kn ? number(dir) : null, gust: number(gust), // no direction when calm or shifting
    temp: number(f) == null ? null : round((f - 32) / 1.8, 10), humidity: number(rh),
  })), 'airport reading');
}
// A month of wind, [time, knots, direction], to tune the forecast with.
export async function loadMonth() {
  return enough((await airport(['sknt', 'drct'], 750)).map(([t, kn, dir]) => [t, +kn, +kn ? number(dir) : null]), 'airport history');
}

// Queensland Government feeds use -99 or -99.9 for a missing reading.
const reading = v => { const n = parseFloat(v); return Number.isFinite(n) && n > -90 ? n : null; };
async function qld(resource, site, fields, limit) {
  const filters = encodeURIComponent(JSON.stringify({ Site: site }));
  const j = await getJSON(`${QLD}?resource_id=${resource}&filters=${filters}&fields=${encodeURIComponent(fields)}&sort=Seconds%20desc&limit=${limit}`);
  return enough(j.result?.records ?? [], 'records').reverse();
}
// Single half hours jump about by chance, so each reading is averaged with its neighbours. `one` is that half hour's biggest wave.
export async function loadBuoy() {
  const all = enough((await qld(WAVES, 'Caloundra', 'Seconds,Hs,Hmax,Tp,Direction,SST', 400)).map(r => {
    const odd = r.Tp > 25; // now and then it loses the swell and reports one 40 seconds apart, from anywhere
    return { t: +r.Seconds, h: reading(r.Hs), one: reading(r.Hmax), period: odd ? null : reading(r.Tp), dir: odd ? null : reading(r.Direction), sst: reading(r.SST) };
  }).filter(r => r.h != null), 'buoy reading');
  return all.map((r, i) => {
    const near = (k, n) => all.slice(Math.max(0, i - n), i + n + 1).filter(q => q[k] != null && Math.abs(q.t - r.t) <= n * 1800).map(q => q[k]), usual = near('period', 2).sort((a, b) => a - b);
    const h = mean(near('h', 1)), ones = near('one', 2);
    return { t: r.t, h: round(h), top: round(ones.length ? mean(ones) : h * BIGGEST), one: r.one, period: usual[usual.length >> 1] ?? null, dir: round(meanDir(near('dir', 2)), 1), sst: r.sst };
  });
}
// Every row has the official prediction; the newest rows may lack a level.
export async function loadGauge() {
  return (await qld(STORM_TIDE, 'goldenbeach', 'Seconds,Water Level,Prediction', 1100)).map(r => ({
    t: +r.Seconds, level: reading(r['Water Level']), pred: reading(r.Prediction),
  }));
}
