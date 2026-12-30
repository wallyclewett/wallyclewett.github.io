// Stands in for the few browser features the page's code relies on. The app provides `tv`: see Brain.swift.
let last = 0;
const waiting = new Map();
const later = ask => new Promise((good, bad) => { waiting.set(++last, { good, bad }); ask(last); });
const answer = (status, body, wait = '') => ({ status, ok: status >= 200 && status < 300, headers: { get: k => k.toLowerCase() === 'retry-after' ? wait : null }, body, text: async () => body, json: async () => JSON.parse(body), arrayBuffer: async () => body }); // `body` is words, or bytes when it isn't words

export const net = { onLine: true };
Object.defineProperty(globalThis, 'navigator', { value: net, configurable: true });
globalThis.AbortSignal = { timeout: ms => ms }; // the app gives up after 20 seconds, as the page does
globalThis.setTimeout = (job, ms = 0) => { waiting.set(++last, { good: job }); tv.wait(last, ms); return last; };
globalThis.clearTimeout = id => { waiting.delete(id); };
globalThis.console = Object.fromEntries(['log', 'info', 'warn', 'error'].map(k => [k, (...list) => tv.log(list.map(v => v instanceof Error ? v.message : typeof v === 'string' ? v : JSON.stringify(v)).join(' '))]));
globalThis.fetch = async url => {
  if (/^https:/.test(url)) return later(id => tv.ask(id, url));
  const body = tv.file(url); // the tide tables come with the app
  return body == null ? answer(404, '') : answer(200, body);
};
// One of the radar's map squares, already read into dots, which is slow work in here.
export const square = async url => { const res = await later(id => tv.picture(id, url)); if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.body; };

// The app calls these when an answer arrives, a request fails or a wait is over.
const take = id => { const w = waiting.get(id); waiting.delete(id); return w; };
export const answered = (id, status, body, wait) => take(id)?.good(answer(status, body, wait));
export const failed = (id, why) => take(id)?.bad(new Error(why));
export const rang = id => take(id)?.good();
