// Makes everything the app carries that comes from the page: the brain, the moving activities, the water, the icon and the home screen's pictures.
// From the repository's root: node apple-tv/tools/assets.mjs [brain] [activities] [water] [icon]     It needs Playwright, with Chromium.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { extname, join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname, TV = join(ROOT, 'apple-tv'), only = process.argv.slice(2), want = what => !only.length || only.includes(what);
const save = (path, data) => { mkdirSync(join(TV, path, '..'), { recursive: true }); writeFileSync(join(TV, path), data); console.log(path, `${Math.round(data.length / 1024)} KB`); };

/* ---------- The brain ---------- */
// One file that needs nothing else. It ends in .txt so Xcode copies it as it is.
if (want('brain')) {
  execFileSync('npx', ['--yes', 'esbuild@0.28.2', join(TV, 'brain/main.js'), '--bundle', '--format=iife', '--target=safari17', '--charset=utf8', '--legal-comments=none', `--outfile=${join(TV, 'shared/brain.txt')}`], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  console.log('shared/brain.txt', `${Math.round(readFileSync(join(TV, 'shared/brain.txt')).length / 1024)} KB`);
}
if (!['activities', 'water', 'icon'].some(want)) process.exit();

const { chromium } = createRequire(import.meta.url)('playwright');
const TYPES = { '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.html': 'text/html' };
const server = createServer((ask, answer) => { try { const body = ask.url === '/' ? '<!doctype html>' : readFileSync(join(ROOT, decodeURIComponent(ask.url))); answer.writeHead(200, { 'content-type': TYPES[extname(ask.url)] ?? 'text/html' }).end(body); } catch { answer.writeHead(404).end(); } }).listen(0, '127.0.0.1');
await new Promise(done => server.once('listening', done));
const browser = await chromium.launch(), page = await browser.newPage(); page.on('pageerror', e => { throw e; });
await page.goto(`http://127.0.0.1:${server.address().port}/`);

// A PNG with nothing see-through in it. Each dot is one number, for how solid something else is there, or three for its colour.
function png(bytes, w, h, each = 1) {
  const row = w * each, rows = Buffer.alloc((row + 1) * h), part = (name, body) => { const b = Buffer.concat([Buffer.from(name), body]), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(body.length); sum.writeUInt32BE(crc32(b)); return Buffer.concat([size, b, sum]); };
  for (let y = 0; y < h; y++) { rows[y * (row + 1)] = y ? 2 : 0; for (let x = 0; x < row; x++) rows[y * (row + 1) + 1 + x] = bytes[y * row + x] - (y ? bytes[(y - 1) * row + x] : 0); }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = each - 1;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0))]);
}
const bytes = text => Buffer.from(text, 'base64');

/* ---------- The moving activities ---------- */
// Each is a film strip, folded into rows, that plays round and round. `loop` is where the movement meets itself best, in frames, and the join is blended.
const LOOPS = { surf: 156, swim: 72, paddle: 75, sail: 251, bank: 180, pool: 180, walk: 189, boat: 190, fish: 240, run: 117, bike: 82, play: 78 }, FPS = 30, GAP = 4, BLEND = 12;
const NEAR = /surf|swim|paddle|sail|bank|pool|walk/; // the ones the day is planned from, which are all the home screen shows
if (want('activities')) {
  await page.evaluate(() => import('/wallyweather/moves.js')); // it adds the shore's own to the rest
  const about = { fps: FPS, gap: GAP, stills: Object.keys(LOOPS), loops: {} }, rows = {}; // the stills go in one small row, for the app to show while it unpacks the strips
  for (const [name, frames] of Object.entries(LOOPS)) {
    const { still, shot } = await page.evaluate(async name => { // the moment that says it best, for the home screen and for people who prefer no movement
      const { draw, STILL } = await import('/wallyweather/action.js'), S = 256, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d'); g.scale(S / 48, S / 48); draw(g, name, STILL[name], '#fff');
      const d = g.getImageData(0, 0, S, S).data; let text = ''; for (let i = 3; i < d.length; i += 4) text += String.fromCharCode(d[i]); return { still: STILL[name], shot: btoa(text) };
    }, name);
    if (NEAR.test(name)) save(`shelf/Stills/${name}.png`, png(bytes(shot), 256, 256));
    const across = Math.ceil(Math.sqrt(frames)), down = Math.ceil(frames / across), best = ((Math.round((still - 12) * FPS) % frames) + frames) % frames; about.loops[name] = { frames, across, still: best };
    for (const size of [144, 72]) {
      const strip = await page.evaluate(async ({ name, frames, size, across, down, FPS, GAP, BLEND }) => {
        const { draw } = await import('/wallyweather/action.js'), step = size + GAP, sheet = new Uint8Array(across * step * down * step), c = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = c.getContext('2d', { willReadFrequently: true });
        const shot = i => { g.setTransform(size / 48, 0, 0, size / 48, 0, 0); g.clearRect(0, 0, 48, 48); draw(g, name, 12 + i / FPS, '#fff'); return g.getImageData(0, 0, size, size).data; };
        for (let i = 0; i < frames; i++) {
          const now = shot(i).slice(), late = i - (frames - BLEND), before = late > 0 ? shot(i - frames) : null, u = Math.max(late, 0) / BLEND, left = (i % across) * step + GAP / 2, top = Math.floor(i / across) * step + GAP / 2;
          for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const k = (y * size + x) * 4 + 3; sheet[(top + y) * across * step + left + x] = before ? now[k] * (1 - u) + before[k] * u : now[k]; }
        }
        let text = ''; for (let i = 0; i < sheet.length; i += 32768) text += String.fromCharCode(...sheet.subarray(i, i + 32768)); return btoa(text);
      }, { name, frames, size, across, down, FPS, GAP, BLEND });
      const all = bytes(strip), step = size + GAP, wide = about.stills.length * step, row = rows[size] ??= Buffer.alloc(wide * step), top = Math.floor(best / across) * step, left = (best % across) * step;
      for (let y = 0; y < step; y++) all.copy(row, y * wide + about.stills.indexOf(name) * step, (top + y) * across * step + left, (top + y) * across * step + left + step);
      save(`app/Activities/${name}-${size}.png`, png(all, across * step, down * step));
    }
  }
  for (const [size, row] of Object.entries(rows)) save(`app/Activities/stills-${size}.png`, png(row, about.stills.length * (+size + GAP), +size + GAP));
  save('app/Activities/activities.json', JSON.stringify(about));
}

/* ---------- The water ---------- */
if (want('water')) {
  const { w, h, text } = await page.evaluate(async () => {
    const img = new Image(); img.src = '/wallyweather/photo-water.webp'; await img.decode(); const [w, h] = [img.width, img.height], c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, w, h).data; let text = ''; for (let i = 3; i < d.length; i += 4) text += String.fromCharCode(d[i]); return { w, h, text: btoa(text) };
  });
  save('app/Map/water.png', png(bytes(text), w, h));
}

/* ---------- The icon, and what the home screen shows before the app has anything to say ---------- */
if (want('icon')) {
  const svg = readFileSync(join(ROOT, 'wallyweather/icon.svg'), 'utf8'), shapes = [...svg.matchAll(/<path fill="([^"]+)" d="([^"]+)"/g)], sun = /<circle[^>]*>/.exec(svg)[0], inks = [...svg.matchAll(/<linearGradient.*?<\/linearGradient>/g)].join('');
  const sea = shapes[1][2], wave = shapes[2][2], info = { author: 'xcode', version: 1 }, KIT = 'app/Assets.xcassets/App Icon & Top Shelf Image.brandassets';
  // The icon is square on the page. Here the swell rolls on past both sides.
  const LEFT = 'M-.9 38.15C-7 42.4-14 46.5-22 46.5C-36 46.5-46 35-60 35C-76 35-86 45-104 45V65H-.9z', RIGHT = 'M64.9 21.7C71 25 78 29.5 86 29.5C98 29.5 104 22 114 22C128 22 138 34 170 36V65H64.9z';
  const parts = { Wave: `<path fill="#fff" d="${wave}"/>`, Sea: `<path fill="url(#d)" d="${LEFT}"/><path fill="url(#d)" d="${RIGHT}"/><path fill="url(#d)" d="${sea}"/>`, Sun: sun, Sky: '<path fill="url(#s)" d="M-200 0h464v64h-464z"/>' };
  const paint = async (w, h, inside, type) => bytes(await page.evaluate(async ({ w, h, inside, inks, type }) => {
    const wide = 64 * w / h, img = new Image(); img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${32 - wide / 2} 0 ${wide} 64">${inks}${inside}</svg>`)}`; await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.drawImage(img, 0, 0); if (type) return c.toDataURL(type, .92).split(',')[1];
    const d = g.getImageData(0, 0, w, h).data; let text = ''; for (let i = 0; i < d.length; i += 4) text += String.fromCharCode(d[i], d[i + 1], d[i + 2]); return btoa(text); // only the colours
  }, { w, h, inside, inks, type }));
  const set = async (path, sizes, inside, type = 'image/png') => { const images = []; for (const [scale, w, h] of sizes) { const filename = `${scale}.${type === 'image/jpeg' ? 'jpg' : 'png'}`, dots = await paint(w, h, inside, type); save(`${path}/${filename}`, type ? dots : png(dots, w, h, 3)); images.push({ filename, idiom: 'tv', scale }); } save(`${path}/Contents.json`, JSON.stringify({ images, info }, null, 2)); };
  for (const [name, sizes] of [['App Icon', [['1x', 400, 240], ['2x', 800, 480]]], ['App Icon - App Store', [['1x', 1280, 768]]]]) {
    for (const [layer, inside] of Object.entries(parts)) { // Apple won't have a see-through channel in the one at the back, even an unused one
      await set(`${KIT}/${name}.imagestack/${layer}.imagestacklayer/Content.imageset`, sizes, inside, layer === 'Sky' ? null : 'image/png'); save(`${KIT}/${name}.imagestack/${layer}.imagestacklayer/Contents.json`, JSON.stringify({ info }, null, 2)); }
    save(`${KIT}/${name}.imagestack/Contents.json`, JSON.stringify({ info, layers: Object.keys(parts).map(layer => ({ filename: `${layer}.imagestacklayer` })) }, null, 2)); // from the front to the back
  }
  const whole = Object.values(parts).reverse().join('');
  await set(`${KIT}/Top Shelf Image.imageset`, [['1x', 1920, 720], ['2x', 3840, 1440]], whole, 'image/jpeg');
  await set(`${KIT}/Top Shelf Image Wide.imageset`, [['1x', 2320, 720], ['2x', 4640, 1440]], whole, 'image/jpeg');
  const assets = [['App Icon - App Store.imagestack', 'primary-app-icon', '1280x768'], ['App Icon.imagestack', 'primary-app-icon', '400x240'], ['Top Shelf Image Wide.imageset', 'top-shelf-image-wide', '2320x720'], ['Top Shelf Image.imageset', 'top-shelf-image', '1920x720']].map(([filename, role, size]) => ({ filename, idiom: 'tv', role, size }));
  save(`${KIT}/Contents.json`, JSON.stringify({ assets, info }, null, 2)); save('app/Assets.xcassets/Contents.json', JSON.stringify({ info }, null, 2));
  save('app/Assets.xcassets/Night.colorset/Contents.json', JSON.stringify({ colors: [{ color: { 'color-space': 'srgb', components: { alpha: '1.000', blue: '0x4F', green: '0x30', red: '0x04' } }, idiom: 'universal' }], info }, null, 2)); // what shows while the app opens
}
await browser.close(); server.close();
