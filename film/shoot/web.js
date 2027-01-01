// The real page, run through the real day. node web.js <kind> <from HH:MM> <to HH:MM> <step minutes> <first number>
//   kind: monitor (1920×1080) or phone (the iPhone app's own look, 402×874 at 2×). Writes src/shots/<kind>-NNN.jpg
// Each picture has the forecast and measurements that were out by that minute: nothing later. The pool is switched off, and the line about Cape Moreton's feed, which these saved days lack, is hidden.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), S = path.join(process.env.SAVED ?? '', '/'), OUT = path.join(__dirname, '../src/shots/');
const urls = Object.fromEntries(fs.readFileSync(S + 'urls.txt', 'utf8').trim().split('\n').map(l => l.split('\t').reverse())), DAY = Date.parse('2026-12-29T00:00:00+10:00'), HM = s => { const [h, m] = s.split(':'); return (+h * 60 + +m) * 60000; };
const SETS = ['0500', '0830', '1230', '1405', '1745', '2015', '2230'].map(t => [DAY + HM(t.slice(0, 2) + ':' + t.slice(2)), `feeds-ny-1229${t}-0/`]), LAST = S + 'feeds-ny-12292230-0/';
const cut = (f, now) => { // what had been measured by then
  const s = fs.readFileSync(LAST + f, 'utf8'), T = now - 4 * 60000;
  if (/airport|month/.test(f)) { const [head, ...rows] = s.trim().split('\n'); return [head, ...rows.filter(r => Date.parse(r.split(',')[1].replace(' ', 'T') + ':00Z') <= T)].join('\n') + '\n'; }
  const j = JSON.parse(s); j.result.records = j.result.records.filter(r => +r.Seconds * 1000 <= T); j.result.total = j.result.records.length; return JSON.stringify(j); };
exports.feed = (url, now) => { const f = urls[url]; if (!f) return null; const set = SETS.findLast(([t]) => t <= now)[1]; return /airport|month|buoy|gauge/.test(f) ? cut(f, now) : fs.readFileSync(S + set + f, 'utf8'); };
exports.open = async (b, kind, at, { d, still = true } = {}) => {
  const phone = kind === 'phone', c = await b.newContext({ viewport: phone ? { width: 402, height: 874 } : { width: 1920, height: 1080 }, deviceScaleFactor: d ?? (phone ? 2 : 1), hasTouch: phone, isMobile: phone, serviceWorkers: 'block', locale: 'en-AU', timezoneId: 'Australia/Brisbane', reducedMotion: still ? 'reduce' : 'no-preference' });
  const state = { now: at }, missed = new Set();
  await c.route(/open-meteo|qld\.gov|mesonet|rainviewer|amazonaws|noaa/, r => { const f = urls[r.request().url()]; if (!f) { missed.add(r.request().url().slice(0, 90)); return r.abort(); } const set = SETS.findLast(([t]) => t <= state.now)[1];
    r.fulfill({ body: /airport|month|buoy|gauge/.test(f) ? cut(f, state.now) : fs.readFileSync(S + set + f, 'utf8'), headers: { 'access-control-allow-origin': '*' } }); });
  await c.addInitScript(p => { if (p) window.webkit = { messageHandlers: { wally: { postMessage() {} } } }; localStorage.setItem('off', '["pool"]'); }, phone);
  const p = await c.newPage(); p.on('pageerror', e => console.log('PAGE', e.message)); await p.clock.install({ time: new Date(at) });
  if (phone) { const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 62, topMax: 62, bottom: 83, bottomMax: 83, left: 0, leftMax: 0, right: 0, rightMax: 0 } }); }
  await p.goto(`http://127.0.0.1:${process.env.PORT}/wallyweather/`); await p.clock.runFor(7000); await p.waitForTimeout(900);
  return { c, p, state, missed };
};
exports.hush = p => p.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), hit = []; while (w.nextNode()) if (/not available|Next try|up to date/.test(w.currentNode.data)) hit.push(w.currentNode); return hit.map(n => { const e = n.parentElement; e.style.visibility = 'hidden'; return `${e.tagName}#${e.id}.${e.className}: ${n.data.trim().slice(0, 80)}`; }); });
if (require.main === module) (async () => { const [kind, from, to, step, first] = process.argv.slice(2), b = await chromium.launch(), at = DAY + HM(from), { c, p, state, missed } = await exports.open(b, kind, at); let n = +first; const t0 = Date.now(), notes = new Set();
  for (let t = at; t <= DAY + HM(to); t += step * 60000) { if (t > at) { state.now = t; await p.clock.fastForward(step * 60000 - 2500); await p.clock.runFor(2500); await p.waitForTimeout(260); }
    (await exports.hush(p)).forEach(s => notes.add(s.replace(/\d+:\d+ [ap]m/, '…'))); await p.screenshot({ path: `${OUT}${kind}-${String(n++).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 93 }); }
  console.log(kind, from, to, n - first, 'pictures,', Math.round((Date.now() - t0) / (n - first)), 'ms each'); console.log([...notes].join('\n')); if (missed.size) console.log('not served:', [...missed].join('\n  ')); await b.close(); })();
