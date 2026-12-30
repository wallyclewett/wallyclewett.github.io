// The rain radar's card: the coast from above, with two hours of rain going over it.
// The newest few pictures say whether rain's on its way (see rain.js). The rest only load when you open the card, which plays them all.
import { calm } from './calm.js';
import { controlIcon } from './icons.js';
import { at12 } from './format.js';
import { read, WIDE, KM, STEP, HERE } from './rain.js';
import { pictures, paint, KEY, FINE, TOWNS, spotAt } from './shots.js';

// The part of them in region.webp, in dots. See tools/make_region.py.
const WEST = 24, NORTH = 265, W = 416, H = 400, OUT = 24, AREA = [WEST - OUT, NORTH - OUT, W + 2 * OUT, H + 2 * OUT]; // OUT: how far past it to paint, because each picture slides
const { min, max, floor, round } = Math, ease = v => v * v * (3 - 2 * v);

async function square(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const pic = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = c.height = WIDE;
  const pen = c.getContext('2d', { willReadFrequently: true }); pen.drawImage(pic, 0, 0, WIDE, WIDE); pic.close();
  return read(pen.getImageData(0, 0, WIDE, WIDE).data);
}
const shots = pictures(square);
export const loadRadar = shots.load;
function inked(s) {
  const px = paint(s.d, shots.before(s), AREA); if (!px) return null;
  const c = document.createElement('canvas'); c.width = AREA[2] * FINE; c.height = AREA[3] * FINE; c.getContext('2d').putImageData(new ImageData(px, c.width), 0, 0);
  return c;
}

const pc = v => `${v.toFixed(2)}%`, home = HERE.map((v, i) => v - [WEST, NORTH][i]), spot = (x, y) => `left: ${pc(x / W * 100)}; top: ${pc(y / H * 100)}`;
const PACE = 5000 / 12, REST = 2200, SWAP = 500; // milliseconds for each ten minutes, to rest on the newest, and to fade back to the start
export const view = () => `<div class="region"><div class="ground" style="--x: -${pc(home[0] / W * 100)}; --y: -${pc(home[1] / H * 100)}"><img src="region.webp" alt=""><canvas id="rain" width="${W * FINE}" height="${H * FINE}" role="img"></canvas>
    <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${[25, 50].map(km => `<circle cx="${home[0]}" cy="${home[1]}" r="${(km / KM).toFixed(1)}"/>`).join('')}</svg>
    ${[25, 50].map(km => `<span class="far" style="${spot(home[0] + km / KM * .94, home[1] - km / KM * .342)}">${km} km</span>`).join('')}${TOWNS.map(([name, lat, lon, side = '']) => { const [x, y] = spotAt(lat, lon); return `<span class="town ${side}" style="${spot(x - WEST, y - NORTH)}">${name}</span>`; }).join('')}<span class="town here" style="${spot(...home)}">Caloundra</span></div>
    <p class="taken"><b id="radar-at"></b><span id="radar-ago"></span></p></div>
  <div class="player"><button id="reel" type="button"></button><input id="wind-back" type="range" min="0" step="60" aria-label="Time of the picture"></div>
  <div class="radar-foot"><p class="key"><span>Light</span>${KEY.map(c => `<i style="background: ${c}"></i>`).join('')}<span>Heavy</span></p><p>Weather data by <a href="https://www.rainviewer.com/">RainViewer</a>. Map contains modified Copernicus Sentinel data 2026.</p></div>`;
export function radar(card) {
  let on = false, t = 0, rest = 0, playing = false, drawn = '', loop = [], busy = false;
  const $ = id => card.querySelector(`#${id}`);
  function face() { const b = $('reel'), name = playing ? 'Pause' : 'Play'; if (b.title !== name) { b.innerHTML = controlIcon(playing ? 'pause' : 'play'); b.title = name; b.setAttribute('aria-label', name); } }
  // The pictures join the loop from the newest back, so it always ends on the latest.
  function join() {
    const all = shots.ready(), last = loop.at(-1)?.t; loop = all.slice(max(all.findLastIndex((s, i) => i && s.t - all[i - 1].t > STEP * 2 && busy), 0));
    if (!on) return; const bar = $('wind-back'); bar.disabled = $('reel').disabled = loop.length < 2; if (!loop.length) return;
    if (!t || t === last || t < loop[0].t) t = loop.at(-1).t; // stay on the newest as it changes
    bar.max = loop.at(-1).t - loop[0].t; drawn = '';
  }
  async function fetchAll() {
    if (busy) return; busy = true;
    await shots.more(() => on, join);
    busy = false; if (on) { join(); draw(); }
  }
  function layer(c, s, dx, dy, much) { if (s?.ink === undefined && s) s.ink = inked(s); if (s?.ink && much > 0) { c.globalAlpha = much; c.drawImage(s.ink, (dx - OUT) * FINE, (dy - OUT) * FINE); } }
  function draw(melt = 0) {
    const c = $('rain').getContext('2d'), i = loop.findLastIndex(s => s.t <= t), a = loop[i], b = loop[i + 1], part = b ? (t - a.t) / (b.t - a.t) : 0, look = `${t}|${melt.toFixed(2)}|${!!b}`;
    if (look === drawn) return; drawn = look;
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W * FINE, H * FINE); c.globalCompositeOperation = 'lighter'; // each picture slid towards the next, one fading into the other
    if (a) { const { go } = shots, k = b ? (b.t - a.t) / STEP : 0; layer(c, a, go.x * part * k, go.y * part * k, (1 - part) * (1 - melt)); layer(c, b, go.x * (part - 1) * k, go.y * (part - 1) * k, part); layer(c, loop[0], 0, 0, melt); }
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
    open, close() { on = false; for (const s of shots.ready()) delete s.ink; }, // each is a few megabytes
    fresh() { if (on) { join(); draw(); fetchAll(); } },
    move(gone) {
      if (!on || !playing || loop.length < 2) return;
      const last = loop.at(-1).t; let melt = 0;
      if (t < last) { t = min(t + gone / PACE * STEP, last); rest = REST; } else if (!busy) { rest -= gone; melt = ease(min(max(1 - rest / SWAP, 0), 1)); if (rest <= 0) { t = loop[0].t; melt = 0; } }
      draw(melt);
    },
  };
}
