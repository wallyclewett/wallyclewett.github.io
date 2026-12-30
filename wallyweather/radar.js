// The rain radar: RainViewer's pictures of the coast, two hours of them, every ten minutes.
// The newest few say whether rain's on its way (see rain.js). The rest only load when you open the card, which plays them all.
import { getJSON } from './data.js';
import { calm } from './calm.js';
import { controlIcon } from './icons.js';
import { at12 } from './format.js';
import { read, tidy, track, WIDE, KM, STEP, HERE } from './rain.js';

const LIST = 'https://api.rainviewer.com/public/weather-maps.json', X = 118, Y = [73, 74], ZOOM = 7; // the two map squares that cover the coast, as close in as it goes
// The part of them in region.webp, in dots. See tools/make_region.py.
const WEST = 24, NORTH = 265, W = 416, H = 400, OUT = 24, FINE = 2; // OUT: how far past it to paint, because each picture slides. FINE: how many times finer than the pictures.
const { min, max, floor, round } = Math, ease = v => v * v * (3 - 2 * v);

/* ---------- Loading ---------- */
const shots = new Map(); let list = [], host = '', now = null; // `shots` by time: the picture as it came, and once it's needed, painted
async function square(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const pic = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = c.height = WIDE;
  const pen = c.getContext('2d', { willReadFrequently: true }); pen.drawImage(pic, 0, 0, WIDE, WIDE); pic.close();
  return read(pen.getImageData(0, 0, WIDE, WIDE).data);
}
async function shot({ time, path }) {
  if (shots.has(time)) return;
  const [top, foot] = await Promise.all(Y.map(y => square(`${host}${path}/${WIDE}/${ZOOM}/${X}/${y}/2/0_0.png`))), d = new Uint8Array(top.length * 2);
  d.set(top); d.set(foot, top.length); shots.set(time, { t: time, d });
}
// The newest picture tidied up, when it was taken, and which way the rain's going.
export async function loadRadar() {
  const feed = await getJSON(LIST), past = feed.radar?.past ?? []; if (!past.length) throw new Error('no radar pictures');
  let last = past.slice(-4); last = last.slice(max(last.findLastIndex((p, i) => i && p.time - last[i - 1].time !== STEP), 0)); // a gap would spoil the sums
  list = past; host = feed.host;
  for (const t of shots.keys()) if (!past.some(p => p.time === t)) shots.delete(t);
  await Promise.all(last.map(shot));
  const t = last.at(-1).time; if (now?.t !== t) now = { t, ...track(last.map(p => shots.get(p.time).d)) };
  return now;
}

/* ---------- Painting ---------- */
// Pale blue drizzle to blue rain, then yellow, orange and red for heavy: [dBZ, red, green, blue, how solid].
const INKS = [[15, 160, 220, 255, 0], [19, 150, 214, 255, .5], [26, 92, 178, 255, .82], [34, 40, 122, 240, .92], [37, 255, 220, 84, .95], [44, 255, 150, 46, .96], [50, 240, 62, 88, .97], [58, 206, 40, 170, 1], [71, 255, 220, 255, 1]];
const inks = new Uint8ClampedArray(72 * 4 * 4); // four shades to each dBZ
for (let i = 0; i < inks.length / 4; i++) { const v = i / 4, n = INKS.findLastIndex(k => k[0] <= v); if (n < 0 || n === INKS.length - 1) continue; const [a, b] = [INKS[n], INKS[n + 1]], f = (v - a[0]) / (b[0] - a[0]); for (let c = 1; c < 5; c++) inks[i * 4 + c - 1] = (a[c] + (b[c] - a[c]) * f) * (c === 4 ? 255 : 1); }
export const KEY = [22, 29, 39, 45, 52].map(v => `rgb(${inks.slice(v * 16, v * 16 + 3).join(' ')})`);
const DRY = 9; // what a dry dot counts as beside a wet one, so the edges come out soft
function paint(s) {
  const [w, h] = [W + 2 * OUT, H + 2 * OUT], d = tidy(s.d, shots.get(s.t - STEP)?.d), f = new Float32Array(w * h), g = new Float32Array(w * h); let wet = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = d[(y + NORTH - OUT) * WIDE + x + WEST - OUT]; if (v) wet = true; f[y * w + x] = v || DRY; }
  if (!wet) return null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; g[i] = (f[i - (x > 0)] + 2 * f[i] + f[i + (x < w - 1)]) / 4; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; f[i] = (g[y ? i - w : i] + 2 * g[i] + g[y < h - 1 ? i + w : i]) / 4; }
  const c = document.createElement('canvas'), pen = c.getContext('2d'); c.width = w * FINE; c.height = h * FINE; const out = pen.createImageData(c.width, c.height), px = new Uint32Array(out.data.buffer), ink = new Uint32Array(inks.buffer);
  for (let y = 0, o = 0; y < c.height; y++) {
    const v = min(max((y + .5) / FINE - .5, 0), h - 1), y0 = floor(v), fy = v - y0, a = y0 * w, b = min(y0 + 1, h - 1) * w;
    for (let x = 0; x < c.width; x++, o++) { const u = min(max((x + .5) / FINE - .5, 0), w - 1), x0 = floor(u), fx = u - x0, x1 = min(x0 + 1, w - 1); px[o] = ink[((f[a + x0] * (1 - fx) + f[a + x1] * fx) * (1 - fy) + (f[b + x0] * (1 - fx) + f[b + x1] * fx) * fy) * 4 | 0]; }
  }
  pen.putImageData(out, 0, 0); return c;
}

/* ---------- The card ---------- */
const across = lon => ((lon + 180) / 360 * 2 ** ZOOM - X) * WIDE - WEST, down = lat => { const r = lat * Math.PI / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** ZOOM - Y[0]) * WIDE - NORTH; };
const pc = v => `${v.toFixed(2)}%`, home = HERE.map((v, i) => v - [WEST, NORTH][i]);
const TOWNS = [['Noosa', -26.384, 153.09], ['Gympie', -26.19, 152.665, 'left off'], ['Maroochydore', -26.65, 153.1], ['Maleny', -26.76, 152.853, 'left'], ['Kilcoy', -26.94, 152.564, 'left off'], ['Caboolture', -27.085, 152.951, 'left'], ['Redcliffe', -27.23, 153.115, 'left'], ['Brisbane', -27.47, 153.025, 'left'], ['Cape Moreton', -27.03, 153.466, 'out'], ['Point Lookout', -27.427, 153.545, 'out']]; // `left` of its dot, on the left when the map's narrow (`out`), or not there then (`off`)
const PACE = 5000 / 12, REST = 2200, SWAP = 500; // milliseconds for each ten minutes, to rest on the newest, and to fade back to the start
export const view = () => `<div class="region"><div class="ground" style="--x: -${pc(home[0] / W * 100)}; --y: -${pc(home[1] / H * 100)}"><img src="region.webp" alt=""><canvas id="rain" width="${W * FINE}" height="${H * FINE}" role="img"></canvas>
    <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${[25, 50].map(km => `<circle cx="${home[0]}" cy="${home[1]}" r="${(km / KM).toFixed(1)}"/>`).join('')}</svg>
    ${[25, 50].map(km => `<span class="far" style="left: ${pc((home[0] + km / KM * .94) / W * 100)}; top: ${pc((home[1] - km / KM * .342) / H * 100)}">${km} km</span>`).join('')}${TOWNS.map(([name, lat, lon, side = '']) => `<span class="town ${side}" style="left: ${pc(across(lon) / W * 100)}; top: ${pc(down(lat) / H * 100)}">${name}</span>`).join('')}<span class="town here" style="left: ${pc(home[0] / W * 100)}; top: ${pc(home[1] / H * 100)}">Caloundra</span></div>
    <p class="taken"><b id="radar-at"></b><span id="radar-ago"></span></p></div>
  <div class="player"><button id="reel" type="button"></button><input id="wind-back" type="range" min="0" step="60" aria-label="Time of the picture"></div>
  <div class="radar-foot"><p class="key"><span>Light</span>${KEY.map(c => `<i style="background: ${c}"></i>`).join('')}<span>Heavy</span></p><p>Weather data by <a href="https://www.rainviewer.com/">RainViewer</a>. Map contains modified Copernicus Sentinel data 2026.</p></div>`;
export function radar(card) {
  let on = false, t = 0, rest = 0, playing = false, drawn = '', loop = [], busy = false;
  const $ = id => card.querySelector(`#${id}`), ready = () => list.map(p => shots.get(p.time)).filter(Boolean);
  function face() { const b = $('reel'), name = playing ? 'Pause' : 'Play'; if (b.title !== name) { b.innerHTML = controlIcon(playing ? 'pause' : 'play'); b.title = name; b.setAttribute('aria-label', name); } }
  // The pictures join the loop from the newest back, so it always ends on the latest.
  function join() {
    const all = ready(), last = loop.at(-1)?.t; loop = all.slice(max(all.findLastIndex((s, i) => i && s.t - all[i - 1].t > STEP * 2 && busy), 0));
    if (!on) return; const bar = $('wind-back'); bar.disabled = $('reel').disabled = loop.length < 2; if (!loop.length) return;
    if (!t || t === last || t < loop[0].t) t = loop.at(-1).t; // stay on the newest as it changes
    bar.max = loop.at(-1).t - loop[0].t; drawn = '';
  }
  async function fetchAll() {
    if (busy) return; busy = true; const want = [...list].reverse().filter(p => !shots.has(p.time));
    await Promise.all([1, 2, 3].map(async () => { while (on && want.length) { try { await shot(want.shift()); join(); } catch (e) { console.warn('radar', e); } } }));
    busy = false; if (on) { join(); draw(); }
  }
  function layer(c, s, dx, dy, much) { if (s?.ink === undefined && s) s.ink = paint(s); if (s?.ink && much > 0) { c.globalAlpha = much; c.drawImage(s.ink, (dx - OUT) * FINE, (dy - OUT) * FINE); } }
  function draw(melt = 0) {
    const c = $('rain').getContext('2d'), i = loop.findLastIndex(s => s.t <= t), a = loop[i], b = loop[i + 1], part = b ? (t - a.t) / (b.t - a.t) : 0, look = `${t}|${melt.toFixed(2)}|${!!b}`;
    if (look === drawn) return; drawn = look;
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W * FINE, H * FINE); c.globalCompositeOperation = 'lighter'; // each picture slid towards the next, one fading into the other
    if (a) { const go = now?.go ?? { x: 0, y: 0 }, k = b ? (b.t - a.t) / STEP : 0; layer(c, a, go.x * part * k, go.y * part * k, (1 - part) * (1 - melt)); layer(c, b, go.x * (part - 1) * k, go.y * (part - 1) * k, part); layer(c, loop[0], 0, 0, melt); }
    c.globalAlpha = 1;
    const at = a && (part > .5 ? b : a).t, ago = a && round((Date.now() / 1000 - at) / 60), text = at ? at12(at) : '', put = (id, words) => { if ($(id).textContent !== words) $(id).textContent = words; };
    card.querySelector('.taken').hidden = !at; put('radar-at', text); put('radar-ago', !at ? '' : at === loop.at(-1).t ? 'Latest picture' : ago < 60 ? `${ago} minutes ago` : `${floor(ago / 60)} h ${ago % 60 ? `${ago % 60} min ` : ''}ago`);
    const bar = $('wind-back'); if (a) { bar.value = t - loop[0].t; bar.setAttribute('aria-valuetext', text); bar.style.setProperty('--done', pc(100 * (t - loop[0].t) / max(loop.at(-1).t - loop[0].t, 1))); }
    $('rain').setAttribute('aria-label', at ? `Rain on the radar, ${text}` : 'No radar picture yet');
  }
  function open() {
    on = true; t = 0; drawn = ''; loop = []; playing = !calm.matches; rest = REST;
    $('reel').onclick = () => { playing = !playing; if (playing && t >= loop.at(-1)?.t) t = loop[0].t; rest = REST; face(); };
    $('wind-back').oninput = e => { playing = false; t = loop[0].t + +e.target.value; face(); draw(); };
    face(); join(); draw(); fetchAll();
  }
  return {
    open, close() { on = false; for (const s of shots.values()) delete s.ink; }, // each is a few megabytes
    fresh() { if (on) { join(); draw(); fetchAll(); } },
    move(gone) {
      if (!on || !playing || loop.length < 2) return;
      const last = loop.at(-1).t; let melt = 0;
      if (t < last) { t = min(t + gone / PACE * STEP, last); rest = REST; } else if (!busy) { rest -= gone; melt = ease(min(max(1 - rest / SWAP, 0), 1)); if (rest <= 0) { t = loop[0].t; melt = 0; } }
      draw(melt);
    },
  };
}
