// The news that comes while the app is shut. A shut app can't use the internet: it books what it wants ahead of time, the watch fetches it when it suits,
// and wakes the app once it's there. Apple calls four things an hour safe. So each look asks for the airport's reading, which goes off quickest, and
// whatever else has waited longest for its turn. The page's own code then reads what lands, as if it had only just asked.
// https://developer.apple.com/documentation/clockkit/keeping-your-complications-up-to-date
import { net } from '../../apple-tv/brain/host.js';
import { status, refresh, free } from '../../apple-tv/brain/feeds.js';
import { loadAirport, loadMonth, loadWind, loadWeather, loadRain, loadGauge, loadBuoy, loadSea, loadFar } from '../../wallyweather/data.js';
import { HOUR, hourOf } from '../../wallyweather/format.js';

const MINUTE = 60, asleep = t => hourOf(t) >= 21 || hourOf(t) < 4;
// The airport reports every half hour, and it turns up about 13 minutes later. So look at a quarter past and a quarter to, and once an hour overnight.
export function next(t) { const hour = Math.floor(t / HOUR) * HOUR, at = q => hour + q * MINUTE; return [at(15), ...(asleep(at(45)) ? [] : [at(45)]), at(75)].find(q => q - t > 4 * MINUTE); }

// How many minutes until each is worth asking for again. The ones that matter most come first, for when it has nothing yet.
// Cape Moreton isn't here, because it takes two goes: a list, then the file it names. It's looked at whenever the app is open.
const EVERY = { wind: 240, weather: 240, rain: 180, gauge: 180, buoy: 60, sea: 360, far: 480, month: 24 * 60 }, NAMES = Object.keys(EVERY);
const told = (k, t) => status[k]?.error && t < status[k].next, late = (k, t) => status[k]?.at ? (t - status[k].at) / ((EVERY[k] - 5) * MINUTE) : 1e6 - NAMES.indexOf(k); // told to wait, and 1 or more is due

const open = globalThis.fetch, wait = globalThis.setTimeout, landed = new Map();
let shut = '', asked, got; // `shut` is the feed being read, while nothing may go out, and `got` is what came for it
globalThis.fetch = async url => { if (!shut) return open(url); asked ??= url; if (!got) throw new Error('not here'); return got; };
globalThis.setTimeout = (job, ms) => shut ? void Promise.resolve().then(job) : wait(job, ms); // there's nothing to wait for either

// A feed's address, found by letting it ask and not answering.
const LOAD = { airport: loadAirport, month: loadMonth, wind: loadWind, weather: loadWeather, rain: loadRain, gauge: loadGauge, buoy: loadBuoy, sea: loadSea, far: loadFar };
async function address(k) { shut = k; asked = got = null; try { await LOAD[k](); } catch { /* as it would */ } finally { shut = ''; } return asked; }
// What to book for a look at `t`: [[name, address], …]. The airport's month of readings has the last few hours in it too, and its service won't take two requests at once, so once a night that goes in its place.
// One that was booked and didn't come waits behind the others for three hours, or a service that's down would hold them all up. `tried` is when each was last booked for. It's kept on the shelf, because the watch often starts the app afresh.
let tried;
export async function wanted(t) {
  const now = Date.now() / 1000; try { tried ??= JSON.parse(tv.kept('tried')); } catch { /* unreadable */ }
  tried = Object.fromEntries(Object.entries(tried ?? {}).filter(([, at]) => at <= now)); // a booking that hadn't come up yet makes way for this one
  const missed = k => tried[k] > Math.max(status[k]?.at ?? 0, now - 3 * HOUR), due = NAMES.filter(k => late(k, t) >= 1).sort((a, b) => missed(a) - missed(b) || late(b, t) - late(a, t));
  const first = asleep(t) && due.includes('month') && !missed('month') ? 'month' : 'airport', list = [];
  for (const k of [first, ...due.filter(k => k !== 'month')].filter(k => !told(k, t)).slice(0, asleep(t) ? 4 : 2)) { const url = await address(k); if (url) { list.push([k, url]); tried[k] = t; } }
  tv.keep('tried', JSON.stringify(tried)); return list;
}
// What has landed: `land` each of them, then `read` the lot. A `state` of 0 is one that never made it. A slow one can come with the next, so the newest goes first, and an older one only counts if that's no good.
export function land(k, state, body, retry) { if (LOAD[k]) landed.set(k, [{ status: state, ok: state >= 200 && state < 300, headers: { get: h => h.toLowerCase() === 'retry-after' ? retry : null }, text: async () => body, json: async () => JSON.parse(body), arrayBuffer: async () => body }, ...landed.get(k) ?? []]); }
export async function read() {
  net.onLine = false; // so the feeds don't wait their turn
  try { for (const [k, all] of landed) for (got of all) { shut = k; free(k); await refresh(() => {}, (s, name) => name === k); if (!status[k].error) break; } } finally { shut = ''; net.onLine = true; landed.clear(); }
}
// The tide tables come with the app, so they only need reading. The watch can start the app afresh at any time, so every look makes sure they're there.
export async function tables(due) { net.onLine = false; try { await refresh(() => {}, (s, k) => k === 'tide' && due(s, k)); } finally { net.onLine = true; } }
