// Keeps every feed fresh, on the page's timetable, and holds on to the last good copy of each.
import { loadWeather, loadWind, loadRain, loadFar, loadAirport, loadMonth, loadSea, loadBuoy, loadGauge } from '../../wallyweather/data.js';
import { loadCape } from '../../wallyweather/cape.js';
import { loadTide } from '../../wallyweather/tide.js';
import { DAY, clock } from '../../wallyweather/format.js';
import { net } from './host.js';
import { loadRadar } from './radar.js';

export const data = {}, status = {};
const now = () => Date.now() / 1000, pause = ms => new Promise(done => setTimeout(done, ms));
const SOURCES = { // name, how to load it, and minutes between checks
  airport: ['Airport weather', loadAirport, 10],
  cape: ['Cape Moreton wind', loadCape, 4], // hourly, a few minutes past
  buoy: ['Wave buoy', loadBuoy, 10],
  gauge: ['Tide gauge', loadGauge, 10],
  wind: ['Wind forecast', loadWind, 30],
  weather: ['Weather forecast', loadWeather, 30],
  rain: ['Rain forecast', loadRain, 30],
  far: ['Cloud further out', loadFar, 60], // for sunrises, sunsets and big moonrises
  sea: ['Wave forecast', loadSea, 60],
  month: ['Airport history', loadMonth, 24 * 60],
  tide: ['Tide tables', loadTide, 12 * 60],
  radar: ['Rain radar', loadRadar, 5],
};
const COPY = 1, FRESH = /tide|radar/; // `COPY` goes up when a feed is kept differently. The tide tables come with the app, and an old radar picture is no use
const EXTRA = /month|cape|far|radar/; // the screen is whole without these
const LASTS = { month: 7 * DAY }; // how long a copy is worth showing: a day, though the airport's month hardly ages

// The Apple TV may clear these copies when it's short of space, so nothing depends on them.
export function recall() {
  for (const k of Object.keys(SOURCES)) if (!FRESH.test(k)) try {
    const { v, at, value } = JSON.parse(tv.kept(k) ?? 'null') ?? {};
    if (v === COPY && now() - at < (LASTS[k] ?? DAY) && at <= now()) { data[k] = value; status[k] = { at }; }
  } catch { /* unreadable copy */ }
}
const busy = new Map(), isDue = (s, k) => s.error ? now() >= s.next : now() - (s.at ?? 0) >= SOURCES[k][2] * 60 - 5;
let airport = Promise.resolve(); // its service refuses a second request within two seconds, so its two feeds take turns
const inTurn = job => { if (!net.onLine) return job(); const go = airport.then(job, job), rest = () => pause(2500); airport = go.then(rest, rest); return go; };

export async function refresh(changed, which = isDue) {
  await Promise.all(Object.entries(SOURCES).filter(([k]) => !busy.has(k) && which(status[k] ?? {}, k)).map(async ([k, [, load]]) => {
    const ask = {}, mine = () => busy.get(k) === ask; busy.set(k, ask);
    try {
      const value = await (k === 'airport' || k === 'month' ? inTurn(() => load()) : load(data[k])); // some only fetch what they haven't got
      if (!mine()) return;
      data[k] = value; status[k] = { at: now() };
      if (!FRESH.test(k)) tv.keep(k, JSON.stringify({ v: COPY, at: now(), value: data[k] }));
    } catch (e) {
      if (!mine()) return;
      console.warn(k, e);
      // Wait 1, 2, 4, then 8 minutes between tries, or as long as the feed asks, up to half an hour.
      const fails = (status[k]?.fails ?? 0) + 1, wait = Math.min(e.wait ?? 60 * 2 ** Math.min(fails - 1, 3), 1800);
      status[k] = { error: true, at: status[k]?.at, fails, next: now() + wait, why: net.onLine ? e.why ?? 'not available' : 'no internet' };
    } finally { if (mine()) busy.delete(k); }
    changed(k);
  }));
}
export const free = k => busy.delete(k); // stop waiting for one, because the app was put to sleep before it answered. If it ever does, it's too old to use
export const retry = changed => refresh(changed, (s, k) => s.error || isDue(s, k)); // as soon as the internet is back
export const again = changed => refresh(changed, s => s.error && !/limit|many/.test(s.why)); // because someone has asked, unless the feed itself said to wait
export const essentials = () => refresh(() => {}, (s, k) => !/cape|far|radar/.test(k) && isDue(s, k)); // for the home screen, where there's little memory
export const lookout = which => refresh(() => {}, (s, k) => k === which && isDue(s, k)); // one of the others on its own

// One short line when something is wrong, and nothing when all is well. A single failed try isn't news while there's still something to show.
// The airport's month can go without for days, nobody misses Cape Moreton or the radar until they look, and a sunset's own words say when the cloud further out is missing.
export function trouble() {
  const quiet = s => /cape|far|radar/.test(s.k) || (s.k === 'month' ? s.at || s.fails === 1 : s.at && s.fails === 1);
  const bad = Object.entries(SOURCES).map(([k, [name]]) => ({ k, name, ...status[k] })).filter(s => s.error && (s.why === 'no internet' || !quiet(s)));
  if (!bad.length) return '';
  const old = bad.filter(s => !EXTRA.test(s.k)).map(s => s.at).filter(Boolean), since = old.length ? `, showing ${clock(Math.min(...old))}` : '';
  if (bad.some(s => s.why === 'no internet')) return `No internet${since}`;
  return bad.length > 2 ? `${bad.length} feeds not available${since}` : `${bad.map(s => s.name).join(' and ').replace(/ and (.)/, (_, c) => ` and ${c.toLowerCase()}`)}: ${bad[0].why}${since}`;
}
