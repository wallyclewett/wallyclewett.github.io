// Keeps a copy of the page on the device, so it opens at the beach with no signal, on the last weather it saw.
// On the website the network always comes first. The copy steps in only when there's no answer, and then it answers for every file of that load,
// so an old part never meets a new one. The iPhone app asks for this as keep.js?app, and there the copy comes first, so the app opens at once.
// Each time the page opens it fetches a fresh copy behind it, ready for the next time. The weather itself is looked after in app.js.
const NAME = 'wally-weather-', PATIENCE = 4000, LOAD = 20000, APP = new URL(location).searchParams.has('app'), DAY = 864e5; // how long the network gets to answer, and how long one load can take
let until = 0; // the copy is answering until then

addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const r = e.request;
  if (r.method === 'GET' && r.url.startsWith(registration.scope)) e.respondWith(r.mode === 'navigate' ? visit(r) : part(r));
});

const copies = async () => (await caches.keys()).filter(k => k.startsWith(NAME));
async function visit(r) {
  const copy = await caches.match(registration.scope); until = 0;
  if (APP && copy && Date.now() - Math.max(...(await copies()).map(k => +k.slice(NAME.length))) < 7 * DAY) { until = Date.now() + LOAD; return copy; } // after a week away, look for a new one first
  const answer = fetch(r);
  if (!copy) return answer;
  const slow = new Promise((_, no) => setTimeout(no, PATIENCE));
  try { const page = await Promise.race([answer, slow]); if (page.ok || page.type === 'opaqueredirect') return page; } catch { /* no signal, or as good as none */ }
  answer.catch(() => {}); until = Date.now() + LOAD;
  return copy;
}
async function part(r) {
  const copy = () => caches.match(r, { ignoreSearch: true });
  if (Date.now() < until) return await copy() ?? fetch(r);
  try { return await fetch(r); } catch (e) { const c = await copy(); if (c) return c; throw e; }
}

// The page sends the list of its files once it's up and running. They swap in together, or not at all.
// The page may itself be a copy, so the newest page's own list counts too, and a file that's gone from the site can go from here.
addEventListener('message', e => e.waitUntil(keep(e.data)));
async function keep(files) {
  const old = await copies(), name = NAME + Date.now(), home = registration.scope;
  try {
    const cache = await caches.open(name), get = async (url, must) => { const r = await fetch(url, { cache: APP ? 'no-cache' : 'default' }); if (r.ok) await cache.put(url, r.clone()); else if (must || r.status !== 404) throw r.status; return r; };
    const named = [...(await (await get(home, true)).text()).matchAll(/ (?:href|src)="([^":#?]+)"/g)].map(m => new URL(m[1], home).href).filter(u => u.startsWith(home) && u !== home);
    await Promise.all([...new Set(named)].map(u => get(u, true)));
    await Promise.all(files.filter(u => u !== home && !named.includes(u)).map(u => get(u)));
  } catch { return caches.delete(name); }
  return Promise.all(old.map(k => caches.delete(k)));
}
