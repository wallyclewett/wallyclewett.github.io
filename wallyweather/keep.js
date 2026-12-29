// Keeps a copy of the page on the device, so it opens at the beach with no signal, on the last weather it saw.
// The network always comes first. The copy steps in only when there's no answer, and then it answers for every file of that load,
// so an old part never meets a new one. The weather itself is looked after in app.js.
const NAME = 'wally-weather-', PATIENCE = 4000, LOAD = 20000; // how long the network gets to answer, and how long one load can take
let until = 0; // the copy is answering until then

addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  const r = e.request;
  if (r.method === 'GET' && r.url.startsWith(registration.scope)) e.respondWith(r.mode === 'navigate' ? visit(r) : part(r));
});

async function visit(r) {
  const copy = await caches.match(registration.scope), answer = fetch(r); until = 0;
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
addEventListener('message', e => e.waitUntil(keep(e.data)));
async function keep(files) {
  const old = (await caches.keys()).filter(k => k.startsWith(NAME)), name = NAME + Date.now();
  try { await (await caches.open(name)).addAll(files); } catch { return caches.delete(name); }
  return Promise.all(old.map(k => caches.delete(k)));
}
