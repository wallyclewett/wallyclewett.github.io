// Makes what the watch app carries that comes from the page: its brain, its colours, a sample of each complication, the activities' pictures and the icon.
// From the repository's root: node watch/tools/assets.mjs [brain] [activities] [icon]     All but the brain need Playwright, with Chromium.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import vm from 'node:vm';

const ROOT = new URL('../../', import.meta.url).pathname, HOME = join(ROOT, 'watch'), only = process.argv.slice(2), want = what => !only.length || only.includes(what), info = { author: 'xcode', version: 1 };
const save = (path, data) => { mkdirSync(join(HOME, path, '..'), { recursive: true }); writeFileSync(join(HOME, path), data); console.log(path, `${Math.max(1, Math.round(data.length / 1024))} KB`); };
const list = (path, more) => save(`${path}/Contents.json`, `${JSON.stringify({ ...more, info }, null, 2)}\n`);

/* ---------- The brain ---------- */
// One file that needs nothing else. It ends in .txt so Xcode copies it as it is.
if (want('brain')) {
  mkdirSync(join(HOME, 'shared'), { recursive: true });
  execFileSync('npx', ['--yes', 'esbuild@0.28.2', join(HOME, 'brain/main.js'), '--bundle', '--format=iife', '--target=es2022', '--charset=utf8', '--legal-comments=none', `--outfile=${join(HOME, 'shared/brain.txt')}`], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const code = readFileSync(join(HOME, 'shared/brain.txt'), 'utf8'); console.log('shared/brain.txt', `${Math.round(code.length / 1024)} KB`);
  const { INKS } = await import('../brain/inks.js'), sizes = { circle: [50, 50], corner: [38, 38], wide: [193, 82] };
  save('shared/inks.json', JSON.stringify({ inks: INKS, sizes }));
  // What each complication looks like where you pick them, until the app has been opened: the same made-up day the tests use.
  let done; const ready = new Promise(ok => { done = ok; }), world = vm.createContext({ setImmediate, tv: {
    ask() {}, wait: id => setTimeout(() => world.wally.rang(id), 0), file: name => readFileSync(join(ROOT, 'wallyweather', name), 'utf8'), keep() {}, kept: () => null, save() {}, saved: () => null, log: text => console.log('  the brain says:', text), measure: (s, z) => s.length * z * .55, gathered: () => done(),
  } });
  vm.runInContext(readFileSync(join(ROOT, 'apple-tv/tests/day.txt'), 'utf8'), world); vm.runInContext(code, world); world.wally.gather(); await ready;
  save('shared/sample.json', JSON.stringify(Object.fromEntries(JSON.parse(await world.wally.glance()).list.map(name => [name, JSON.parse(world.wally.face(name)).list[0]]))));
}
/* ---------- The icon ---------- */
if (want('icon')) { mkdirSync(join(HOME, 'app/Assets.xcassets/AppIcon.appiconset'), { recursive: true }); copyFileSync(join(ROOT, 'iphone/app/Assets.xcassets/AppIcon.appiconset/icon.png'), join(HOME, 'app/Assets.xcassets/AppIcon.appiconset/icon.png')); list('app/Assets.xcassets/AppIcon.appiconset', { images: [{ filename: 'icon.png', idiom: 'universal', platform: 'watchos', size: '1024x1024' }] }); list('app/Assets.xcassets', {}); }
if (!want('activities')) process.exit();

/* ---------- The activities ---------- */
// The moment of each that says it best, white on nothing, so the watch can paint it any colour. 96 dots is two to a point for the largest.
const { chromium } = createRequire(import.meta.url)('playwright'), TYPES = { '.js': 'text/javascript' };
const server = createServer((ask, answer) => { try { const body = ask.url === '/' ? '<!doctype html>' : readFileSync(join(ROOT, decodeURIComponent(ask.url))); answer.writeHead(200, { 'content-type': TYPES[extname(ask.url)] ?? 'text/html' }).end(body); } catch { answer.writeHead(404).end(); } }).listen(0, '127.0.0.1');
await new Promise(ok => server.once('listening', ok));
const browser = await chromium.launch(), page = await browser.newPage(); page.on('pageerror', e => { throw e; });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
for (const name of ['surf', 'swim', 'paddle', 'sail', 'bank', 'boat', 'fish', 'run', 'bike', 'play', 'walk', 'pool']) {
  save(`shared/Activities.xcassets/${name}.imageset/${name}.png`, Buffer.from((await page.evaluate(async name => {
    const { draw, STILL } = await import('/wallyweather/action.js'); await import('/wallyweather/moves.js'); const c = Object.assign(document.createElement('canvas'), { width: 96, height: 96 }), g = c.getContext('2d'); g.scale(2, 2); draw(g, name, STILL[name], '#fff'); return c.toDataURL();
  }, name)).split(',')[1], 'base64'));
  list(`shared/Activities.xcassets/${name}.imageset`, { images: [{ filename: `${name}.png`, idiom: 'universal' }], properties: { 'template-rendering-intent': 'template' } });
}
list('shared/Activities.xcassets', {}); await browser.close(); server.close();
