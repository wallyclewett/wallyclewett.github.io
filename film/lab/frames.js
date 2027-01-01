// node frames.js <out.png> <columns> <width> <t> <t> …   draws the film at those seconds and lays them out on one sheet
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const [out, cols, wide, ...times] = process.argv.slice(2), SRC = path.join(__dirname, '../src'), TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(), bad = [];
  p.on('pageerror', e => bad.push(String(e.stack || e).slice(0, 600))); p.on('console', m => m.type() === 'error' && bad.push(m.text().slice(0, 300)));
  await p.route('**/film/**', r => { const f = path.join(SRC, decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/film\//, '') || 'index.html')); fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] ?? 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); });
  await p.goto(`http://127.0.0.1:${process.env.PORT}/film/index.html`); await p.waitForFunction('window.up', null, { timeout: 30000 }).catch(() => {});
  if (bad.length) { console.log(bad.join('\n')); }
  const t0 = Date.now();
  const url = await p.evaluate(async ({ times, cols, wide }) => { const high = Math.round(wide * 9 / 16), rows = Math.ceil(times.length / cols), s = Object.assign(document.createElement('canvas'), { width: cols * (wide + 6) - 6, height: rows * (high + 26) }), g = s.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, s.width, s.height); g.font = '15px Barlow'; g.imageSmoothingQuality = 'high';
    times.forEach((t, i) => { window.show(Math.round(t * 60)); const x = i % cols * (wide + 6), y = Math.floor(i / cols) * (high + 26); g.drawImage(document.getElementById('film'), x, y, wide, high); g.fillStyle = '#9fb3c3'; g.fillText(t.toFixed(2) + ' s', x + 4, y + high + 18); }); return s.toDataURL('image/png'); }, { times: times.map(Number), cols: +cols, wide: +wide });
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(path.basename(out), times.length, 'frames,', Math.round((Date.now() - t0) / times.length), 'ms each', bad.length ? 'FAULTS ' + bad.length : '');
  await b.close();
})();
