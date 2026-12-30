// Makes everything the iPhone app carries that comes from the page: the widgets' brain, the activities, the strip of coast and the icon.
// From the repository's root: node iphone/tools/assets.mjs [brain] [activities] [strip] [icon]     All but the brain need Playwright, with Chromium.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { extname, join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname, HOME = join(ROOT, 'iphone'), only = process.argv.slice(2), want = what => !only.length || only.includes(what), info = { author: 'xcode', version: 1 };
const save = (path, data) => { mkdirSync(join(HOME, path, '..'), { recursive: true }); writeFileSync(join(HOME, path), data); console.log(path, `${Math.round(data.length / 1024)} KB`); };
const list = (path, more) => save(`${path}/Contents.json`, `${JSON.stringify({ ...more, info }, null, 2)}\n`);

/* ---------- The brain ---------- */
// One file that needs nothing else. It ends in .txt so Xcode copies it as it is.
if (want('brain')) {
  mkdirSync(join(HOME, 'shared'), { recursive: true });
  execFileSync('npx', ['--yes', 'esbuild@0.28.2', join(HOME, 'brain/main.js'), '--bundle', '--format=iife', '--target=safari17', '--charset=utf8', '--legal-comments=none', `--outfile=${join(HOME, 'shared/brain.txt')}`], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  console.log('shared/brain.txt', `${Math.round(readFileSync(join(HOME, 'shared/brain.txt')).length / 1024)} KB`);
}
if (!['activities', 'strip', 'icon'].some(want)) process.exit();

const { chromium } = createRequire(import.meta.url)('playwright');
const TYPES = { '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.html': 'text/html' };
const server = createServer((ask, answer) => { try { const body = ask.url === '/' ? '<!doctype html>' : readFileSync(join(ROOT, decodeURIComponent(ask.url))); answer.writeHead(200, { 'content-type': TYPES[extname(ask.url)] ?? 'text/html' }).end(body); } catch { answer.writeHead(404).end(); } }).listen(0, '127.0.0.1');
await new Promise(done => server.once('listening', done));
const browser = await chromium.launch(), page = await browser.newPage(); page.on('pageerror', e => { throw e; });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
const picture = async (what, make) => Buffer.from((await page.evaluate(make, what)).split(',')[1], 'base64');

/* ---------- The activities ---------- */
// The moment of each that says it best, white on nothing, so a widget can paint it any colour. 192 dots is three to a point for the largest one.
if (want('activities')) for (const name of ['surf', 'swim', 'paddle', 'sail', 'bank', 'pool', 'walk']) {
  save(`widgets/Assets.xcassets/${name}.imageset/${name}.png`, await picture(name, async name => {
    const { draw, STILL } = await import('/wallyweather/action.js'), c = Object.assign(document.createElement('canvas'), { width: 192, height: 192 }), g = c.getContext('2d'); g.scale(4, 4); draw(g, name, STILL[name], '#fff'); return c.toDataURL();
  }));
  list(`widgets/Assets.xcassets/${name}.imageset`, { images: [{ filename: `${name}.png`, idiom: 'universal' }], properties: { 'template-rendering-intent': 'template' } });
}

/* ---------- The coast ---------- */
// The part of the page's photo that the "Where to go" widget can show, at 10 metres a dot. A widget has little memory, so it's no larger than it needs.
// Its edges are PHOTO in brain/widgets.js: west, north, east and south, in metres.
if (want('strip')) {
  const [west, north, east, south] = [-2700, -7000, 3140, 4600], FROM = [-2700, -9000, 5]; // where the page's photo starts, and its metres to a dot
  save('widgets/Assets.xcassets/strip.imageset/strip.jpg', await picture({ west, north, east, south, FROM }, async ({ west, north, east, south, FROM: [x, y, m] }) => {
    const img = await createImageBitmap(await (await fetch('/wallyweather/photo.webp')).blob()), w = (east - west) / 10, h = (south - north) / 10, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.filter = 'brightness(.94) saturate(1.06)'; g.drawImage(img, (west - x) / m, (north - y) / m, (east - west) / m, (south - north) / m, 0, 0, w, h); return c.toDataURL('image/jpeg', .86);
  }));
  list('widgets/Assets.xcassets/strip.imageset', { images: [{ filename: 'strip.jpg', idiom: 'universal' }] });
}

/* ---------- The icon ---------- */
// The page's own, square, because the phone rounds the corners itself. Then a darker one for dark Home Screens, and a grey one the phone can tint.
// Apple won't have a see-through channel in an icon, even an unused one, so these are only colours.
function png(bytes, w, h) {
  const row = w * 3, rows = Buffer.alloc((row + 1) * h), part = (name, body) => { const b = Buffer.concat([Buffer.from(name), body]), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(body.length); sum.writeUInt32BE(crc32(b)); return Buffer.concat([size, b, sum]); };
  for (let y = 0; y < h; y++) { rows[y * (row + 1)] = y ? 2 : 0; for (let x = 0; x < row; x++) rows[y * (row + 1) + 1 + x] = bytes[y * row + x] - (y ? bytes[(y - 1) * row + x] : 0); }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows, { level: 9 })), part('IEND', Buffer.alloc(0))]);
}
if (want('icon')) {
  const inside = readFileSync(join(ROOT, 'wallyweather/icon.svg'), 'utf8').replace(/^<svg[^>]*>|<\/svg>\s*$/g, '').replace(/<clipPath.*?<\/clipPath>/, '').replace(' clip-path="url(#r)"', '');
  const dark = inside.replace('#25aee6', '#134a72').replace('#0f74b6', '#0a2c4a').replace('#0b4478', '#072a4b').replace('#062a4a', '#03182c'), grey = inside.replace('#25aee6', '#4a4a4a').replace('#0f74b6', '#2f2f2f').replace('#0b4478', '#1f1f1f').replace('#062a4a', '#111111').replace('#ffc72e', '#d8d8d8');
  const images = []; for (const [name, art] of [['icon', inside], ['dark', dark], ['grey', grey]]) {
    save(`app/Assets.xcassets/AppIcon.appiconset/${name}.png`, png(await picture(art, async art => {
      const img = new Image(); img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 64 64">${art}</svg>`)}`; await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, 1024, 1024).data; let text = ''; for (let i = 0; i < d.length; i += 4) text += String.fromCharCode(d[i], d[i + 1], d[i + 2]); return `,${btoa(text)}`;
    }), 1024, 1024));
    images.push({ filename: `${name}.png`, idiom: 'universal', platform: 'ios', size: '1024x1024', ...(name !== 'icon' && { appearances: [{ appearance: 'luminosity', value: name === 'dark' ? 'dark' : 'tinted' }] }) });
  }
  list('app/Assets.xcassets/AppIcon.appiconset', { images }); list('app/Assets.xcassets'); list('widgets/Assets.xcassets');
  list('app/Assets.xcassets/Deep.colorset', { colors: [{ color: { 'color-space': 'srgb', components: { alpha: '1.000', blue: '0x42', green: '0x26', red: '0x04' } }, idiom: 'universal' }] }); // what shows while the app opens: the page's own first colour
}
await browser.close(); server.close();
