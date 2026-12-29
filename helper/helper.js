// The cloud helper. On a timer it gathers the weather once and works out the answers for every small screen. It also takes in feedback and files it in a private place.
// It needs a shelf to keep things on ({ get, put, names, drop }), which the host provides: see deno.js.
import * as D from '../wallyweather/data.js';
import { loadTide } from '../wallyweather/tide.js';
import { answers } from './answers.js';
import { tidy, letter } from './feedback.js';

const SITE = 'https://wallyclewett.github.io/wallyweather/', out = globalThis.fetch.bind(globalThis), DAY = 86400;
globalThis.fetch = (u, o) => out(String(u).startsWith('tides/') ? SITE + u : u, o && { ...o, cache: undefined }); // the page's own loaders ask for the tide tables beside them
const pause = ms => new Promise(done => setTimeout(done, ms));

/* ---------- The answers ---------- */
async function gather({ shelf, gap = 2500 }) {
  const data = {}, late = [], get = async (k, load) => {
    try { data[k] = await load(); if (k !== 'tide') await shelf.put(k, JSON.stringify(data[k])); }
    catch { late.push(k); data[k] = k === 'tide' ? null : JSON.parse(await shelf.get(k) ?? 'null'); } // the last good copy stands in
  };
  const airport = async () => { await get('airport', D.loadAirport); await pause(gap); await get('month', D.loadMonth); }; // Iowa State turns away a second request within two seconds
  await Promise.all([get('buoy', D.loadBuoy), get('gauge', D.loadGauge), get('wind', D.loadWind), get('weather', D.loadWeather), get('rain', D.loadRain), get('sea', D.loadSea), get('tide', loadTide), airport()]);
  return { data, late };
}
async function cook(env) {
  const { data, late } = await gather(env), a = answers(data, Date.now() / 1000); if (late.length) a.late = late;
  await env.shelf.put('now', JSON.stringify(a));
}

/* ---------- Feedback ---------- */
const file = async (env, f) => (await out(`https://api.github.com/repos/${env.inbox}/issues`, { method: 'POST', headers: { authorization: `Bearer ${env.key}`, accept: 'application/vnd.github+json', 'user-agent': 'wally-feedback', 'content-type': 'application/json' }, body: JSON.stringify(letter(f)) }).catch(() => ({ ok: false }))).ok;
async function takeIn(env, text) {
  if (text.length > 4000) return [413, { error: 'too long' }];
  let f = null; try { f = tidy(JSON.parse(text)); } catch { /* not ours */ } if (!f) return [400, { error: 'not something we can use' }];
  const today = `count ${new Date(Date.now()).toISOString().slice(0, 10)}`, count = +(await env.shelf.get(today) ?? 0); if (count >= (env.most ?? 200)) return [429, { error: 'full for today' }]; // a flood stops here
  await env.shelf.put(today, String(count + 1), 2 * DAY);
  if (await file(env, f)) return [201, { ok: true }];
  await env.shelf.put(`later ${crypto.randomUUID()}`, JSON.stringify(f)); return [202, { ok: true }]; // GitHub's having a moment: the timer sends it on
}
async function sendOn(env) { for (const k of await env.shelf.names('later ')) { if (!await file(env, JSON.parse(await env.shelf.get(k)))) return; await env.shelf.drop(k); } }

/* ---------- The timer and the front door ---------- */
export async function timer(env) { await sendOn(env); await cook(env); }
const say = (status, body, more) => new Response(body == null ? null : typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', ...more } });
export async function door(req, env) {
  const { pathname } = new URL(req.url), way = `${req.method} ${pathname}`;
  if (req.method === 'OPTIONS') return say(204, null, { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': String(DAY) });
  if (way === 'GET /now.json') { const a = await env.shelf.get('now'); return a ? say(200, a, { 'cache-control': 'public, max-age=60' }) : say(503, { error: 'nothing worked out yet' }); }
  if (way === 'POST /feedback') return +(req.headers.get('content-length') ?? 0) > 4000 ? say(413, { error: 'too long' }) : say(...await takeIn(env, await req.text()));
  return say(404, { error: 'nothing here' });
}
