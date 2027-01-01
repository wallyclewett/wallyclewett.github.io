// Makes what the Mac app carries that comes from the page: the panel under the menu bar, and the icon. The panel's words come from the iPhone app's brain: node iphone/tools/assets.mjs brain
// From the repository's root: node mac/tools/assets.mjs [panel] [icon]     The icon needs Playwright, with Chromium.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname, HOME = join(ROOT, 'mac'), SITE = join(ROOT, 'wallyweather'), only = process.argv.slice(2), want = what => !only.length || only.includes(what), read = path => readFileSync(path, 'utf8');
const save = (path, data) => { mkdirSync(join(HOME, path, '..'), { recursive: true }); writeFileSync(join(HOME, path), data); console.log(path, `${Math.round(data.length / 1024)} KB`); };

/* ---------- The panel ---------- */
// One file that needs nothing else, because a page that comes with an app can't load others beside it. Its colours, icons, stars and compass are the page's own rules, so there's no second copy of them to keep up.
function rules(css) { // [selector, body] for each one, whatever's inside it
  const list = []; let from = 0, deep = 0, open = 0; css = css.replace(/\/\*[^]*?\*\//g, '');
  for (let i = 0; i < css.length; i++) if (css[i] === '{' && !deep++) open = i; else if (css[i] === '}' && !--deep) { list.push([css.slice(from, open).trim(), css.slice(open + 1, i).trim()]); from = i + 1; }
  return list;
}
if (want('panel')) {
  const all = rules(read(join(SITE, 'style.css'))), MINE = /^(:root(\[data-theme="dark"\])?$|\.(uv-|i-|icon\b|stars\b|disc\b|act$|unseen$)|\[hidden\]$|\[data-theme="dark"\] \.disc|(:is\(#map, )?\.big-rose\b)/, mine = list => list.filter(([s]) => MINE.test(s)).map(([s, body]) => `${s} { ${body} }`);
  const motion = all.find(([s]) => s === '@media (prefers-reduced-motion: no-preference)'), base = mine(all), moving = mine(rules(motion[1])), moves = new Set(moving.join().match(/(?<=animation: )[\w-]+/g));
  const fonts = all.filter(([s, body]) => s === '@font-face' && /Barlow; font-weight: [56]00|Semi"; font-weight: 600/.test(body)).map(([s, body]) => `${s} { ${body.replace(/url\((.+?)\)/, (_, file) => `url(data:font/woff2;base64,${readFileSync(join(SITE, file)).toString('base64')})`)} }`);
  const frames = all.filter(([s]) => moves.has(s.replace('@keyframes ', ''))).map(([s, body]) => `${s} { ${body} }`);
  for (const [what, n, least] of [['colours and icons', base.length, 30], ['moving icons', moving.length, 15], ['movements', frames.length, 12], ['fonts', fonts.length, 3]]) if (n < least) throw new Error(`Only ${n} of the page's rules for ${what}: has wallyweather/style.css changed?`);
  const script = execFileSync('npx', ['--yes', 'esbuild@0.28.2', join(HOME, 'panel/panel.js'), '--bundle', '--format=iife', '--target=safari17', '--charset=utf8', '--legal-comments=none'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1e8 }).toString();
  const style = [...fonts, ...base, `@media (prefers-reduced-motion: no-preference) {\n${moving.join('\n')}\n}`, ...frames, rules(read(join(HOME, 'panel/panel.css'))).map(([s, body]) => `${s} { ${body} }`).join('\n')].join('\n');
  save('shared/panel.html', read(join(HOME, 'panel/panel.html')).replace('/* styles */', () => `\n${style}\n`).replace('/* script */', () => `\n${script}`));
}

/* ---------- The icon ---------- */
// The page's own, on the Mac's shape: a rounded square with a little room round it and a soft shadow, at every size the Mac uses.
if (want('icon')) {
  const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), page = await browser.newPage(), images = [];
  const art = read(join(SITE, 'icon.svg')).replace(/^<svg[^>]*>|<\/svg>\s*$/g, '').replace(/<clipPath.*?<\/clipPath>/, '').replace(' clip-path="url(#r)"', '');
  for (const size of [16, 32, 128, 256, 512]) for (const scale of [1, 2]) {
    const name = `icon-${size}${scale > 1 ? '@2x' : ''}.png`, dots = size * scale;
    const text = await page.evaluate(async ([art, dots]) => {
      const img = new Image(); img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 64 64">${art}</svg>`)}`; await img.decode();
      const sheet = () => Object.assign(document.createElement('canvas'), { width: dots, height: dots }).getContext('2d'), cut = sheet(), g = sheet(), k = dots / 1024, shape = new Path2D(); shape.roundRect(100, 100, 824, 824, 185.4);
      cut.scale(k, k); cut.imageSmoothingQuality = 'high'; cut.clip(shape); cut.drawImage(img, 100, 100, 824, 824);
      g.shadowColor = 'rgba(0, 0, 0, .3)'; g.shadowBlur = 28 * k; g.shadowOffsetY = 12 * k; g.drawImage(cut.canvas, 0, 0); return g.canvas.toDataURL().split(',')[1];
    }, [art, dots]);
    save(`app/Assets.xcassets/AppIcon.appiconset/${name}`, Buffer.from(text, 'base64')); images.push({ filename: name, idiom: 'mac', scale: `${scale}x`, size: `${size}x${size}` });
  }
  const info = { author: 'xcode', version: 1 }, list = (path, more) => save(`${path}/Contents.json`, `${JSON.stringify({ ...more, info }, null, 2)}\n`);
  list('app/Assets.xcassets/AppIcon.appiconset', { images }); list('app/Assets.xcassets'); await browser.close();
}
