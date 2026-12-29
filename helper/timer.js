// For later: gathers the weather on a timer and works out the answers for every small screen. The live helper leaves this out, because it's more computing than Cloudflare's free plan allows. See README.md.
// It needs a shelf to keep them on ({ get, put }), which the host provides.
import * as D from '../wallyweather/data.js';
import { loadTide } from '../wallyweather/tide.js';
import { answers } from './answers.js';

const SITE = 'https://wallyclewett.github.io/wallyweather/', out = globalThis.fetch.bind(globalThis);
globalThis.fetch = (u, o) => out(String(u).startsWith('tides/') ? SITE + u : u, o && { ...o, cache: undefined }); // the page's own loaders ask for the tide tables beside them
const pause = ms => new Promise(done => setTimeout(done, ms));

async function gather({ shelf, gap = 2500 }) {
  const data = {}, late = [], get = async (k, load) => {
    try { data[k] = await load(); if (k !== 'tide') await shelf.put(k, JSON.stringify(data[k])); }
    catch { late.push(k); data[k] = k === 'tide' ? null : JSON.parse(await shelf.get(k) ?? 'null'); } // the last good copy stands in
  };
  const airport = async () => { await get('airport', D.loadAirport); await pause(gap); await get('month', D.loadMonth); }; // Iowa State turns away a second request within two seconds
  await Promise.all([get('buoy', D.loadBuoy), get('gauge', D.loadGauge), get('wind', D.loadWind), get('weather', D.loadWeather), get('rain', D.loadRain), get('sea', D.loadSea), get('tide', loadTide), airport()]);
  return { data, late };
}
export async function timer(env) {
  const { data, late } = await gather(env), a = answers(data, Date.now() / 1000); if (late.length) a.late = late;
  await env.shelf.put('now', JSON.stringify(a));
}
