// The real page at 5:00 am with everything on it moving: waves, wind and icons, 30 pictures a second of its own time. node live.js <how many>
const { chromium } = require('playwright'), { open, hush } = require('./web.js'), OUT = require('path').join(__dirname, '../src/shots/');
(async () => { const n = +process.argv[2], b = await chromium.launch(), { p } = await open(b, 'monitor', Date.parse('2026-12-29T05:00:00+10:00'), { still: false }), t0 = Date.now(); await hush(p);
  for (let i = 0; i < n; i++) { await p.clock.runFor(i % 3 ? 33 : 34); await p.screenshot({ path: `${OUT}live-${String(i).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 93 }); }
  console.log(n, 'pictures,', Math.round((Date.now() - t0) / n), 'ms each'); await b.close(); })();
