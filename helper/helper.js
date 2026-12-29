// The cloud helper. It takes in feedback and files it in a private list. The host hands each request to door(): see cloudflare.js.
import { tidy, letter } from './feedback.js';

const DAY = 86400;

/* ---------- Feedback ---------- */
// The list itself says how many came in today, so there's nothing here to look after. If GitHub is down the sender keeps theirs and tries again later.
// Both limits are a little loose. Cloudflare can run several copies of this at once, and each counts its own minute. If a flood hits them all together, each can file up to 20 more before the day's count catches up.
const RUSH = 20, FULL = 100; // the most in a minute, and in a day: past that it isn't people
const list = (env, ask = '', body) => fetch(`https://api.github.com/repos/${env.inbox}/issues${ask}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${env.key}`, accept: 'application/vnd.github+json', 'user-agent': 'wally-feedback', ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) }).catch(() => ({ ok: false }));
let lately = [];
async function takeIn(env, text) {
  if (text.length > 4000) return [413, { error: 'too long' }];
  let f = null; try { f = tidy(JSON.parse(text)); } catch { /* not ours */ } if (!f) return [400, { error: 'not something we can use' }];
  const now = Date.now(); lately = lately.filter(t => now - t < 60e3); if (lately.length >= (env.rush ?? RUSH)) return [429, { error: 'too many at once' }]; lately.push(now);
  const since = `${new Date(now - DAY * 1000).toISOString().slice(0, 19)}Z`; // without this GitHub sends the last hundred every time, and they're slow to read
  const seen = await list(env, `?state=all&sort=created&direction=desc&per_page=${FULL}&since=${since}`); if (!seen.ok) return [503, { error: 'try again later' }];
  if ((await seen.json()).filter(i => now - Date.parse(i.created_at) < DAY * 1000).length >= (env.most ?? FULL)) return [429, { error: 'full for today' }];
  return (await list(env, '', letter(f))).ok ? [201, { ok: true }] : [503, { error: 'try again later' }];
}

/* ---------- The front door ---------- */
const say = (status, body, more) => new Response(body == null ? null : typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', ...more } });
export async function door(req, env) {
  const { pathname } = new URL(req.url), way = `${req.method} ${pathname}`;
  if (req.method === 'OPTIONS') return say(204, null, { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': String(DAY) });
  if (way === 'GET /now.json') { const a = await env.shelf?.get('now'); return a ? say(200, a, { 'cache-control': 'public, max-age=60' }) : say(503, { error: 'nothing worked out yet' }); }
  if (way === 'POST /feedback') return +(req.headers.get('content-length') ?? 0) > 4000 ? say(413, { error: 'too long' }) : say(...await takeIn(env, await req.text()).catch(() => [503, { error: 'try again later' }]));
  return say(404, { error: 'nothing here' });
}
