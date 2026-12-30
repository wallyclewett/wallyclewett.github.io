// The living map: a satellite photo of Caloundra with the wind blowing across it and the swell
// rolling in, both in their real directions and in step with their real strength.
import { BEACHES } from './beaches.js';
import { calm } from './calm.js';
import { relation } from './rules.js';
import { activityIcon } from './action.js';
import { swell } from './swell.js';
import { clouds } from './clouds.js';
import { arrange, timed } from './names.js';
import { R, rose as dial, aim, calmAir } from './rose.js';
import { streaks } from './streaks.js';
import { at12, compass, speed, unit, breeze } from './format.js';

const PHOTO = { west: -2700, east: 4500, north: -9000, south: 7400 }; // what it covers, in metres, as in tools/make_photo.py
const SHORE = { onshore: 'onshore', offshore: 'offshore', cross: 'cross-shore' };
const { abs, min, max } = Math, pen = document.createElement('canvas').getContext('2d');
const long = (text, size, weight) => { pen.font = `${weight} ${size * 10}px Barlow`; return pen.measureText(text).width / 10; }; // how wide words are, in rem

export function seaside(box, say) { // `say` gets the time of the clouds on show
  box.innerHTML = '<img src="photo.avif" alt="" decoding="async"><canvas class="swell"></canvas><canvas class="air"></canvas><canvas class="veil"></canvas><svg class="marks" role="img"></svg><div class="pins"></div>';
  const [photo, sea, air, veil, marks, pins] = box.children, buttons = box.parentElement.querySelector('.layers'), water = swell(sea, () => pose());
  photo.onload = () => setTimeout(() => { photo.decoding = 'sync'; }, 500); // it needn't hold the page up as it opens, but from then on it comes with everything else, so the app's map never shows its names first
  photo.onerror = () => { photo.onerror = null; photo.src = 'photo.webp'; }; // twice the size, for browsers too old for the first
  let s = { beaches: BEACHES }, W = 0, H = 0, rem = 16, k = 1, left = 0, top = 0, rose = [0, 0], over = 0, low = 0, edge = 0, room = 0, moved = false, later;
  let cloudy = false, sky = null, view = null, facts = {};
  const X = x => left + (x - PHOTO.west) * k, Y = y => top + (y - PHOTO.north) * k;

  function skeleton() {
    marks.innerHTML = `<g class="rose" transform="translate(${rose[0]} ${rose[1]})">${dial(rem)}
      <text class="breeze" y="${(R + 2) * rem}"></text><text class="source" y="${(R + 3.25) * rem}"></text></g><g class="names"></g>`;
  }

  // Where the names go: off the compass, the radar and cloud buttons, and the words above and below the map.
  let kept = {};
  function place(list) {
    const key = [buttons.offsetWidth, ...list.flatMap(({ n, say }) => [n, say])].join('|'), [cx, cy] = rose.map(v => v / rem);
    if (kept.key === key) return kept.spots; // nothing has changed
    room = buttons.offsetWidth; // they grow once the clouds are on
    const taken = [[cx - R, cy - R - .7, cx + R + .9, cy + 3.4], [cx - 3.4, cy + 3.4, cx + 3.4, cy + R + 1], [cx - 4.75, cy + R + 1, cx + 4.75, cy + R + 3.6], [(edge - room) / rem - 1.8, low - buttons.offsetHeight / rem - .4, W / rem, low], [0, 0, W / rem, over]];
    kept = { key, spots: arrange(list.map(o => ({ ...o, x: X(o.b.x) / rem, y: Y(o.b.y) / rem, long: max(long(o.b.name, 1.05, 600), long(o.say, .95, 500)), slim: o.b.brief && max(long(o.b.brief, 1.05, 600), long(o.say, .95, 500)) })), { taken, first: .6, last: edge / rem - .6, low, disc: { reach: 1.36, step: 2.3, gap: 1.6 } }) };
    return kept.spots;
  }

  function draw(next) {
    const was = s.beaches; s = { ...s, ...next };
    if (s.beaches.length !== was.length || s.beaches.some((b, i) => b !== was[i])) return resize(); // one's been switched on or off, so fit them again
    if (!W) return;
    const w = s.wind, still = calmAir(w), put = (c, text) => { marks.querySelector(c).textContent = text; };
    aim(marks, w);
    marks.querySelector('.breeze').classList.toggle('news', !!s.change);
    put('.breeze', s.change ? 'Southerly coming' : !w ? s.waiting ? '' : 'No wind reading' : w.seen && w.gust ? `Gusts to ${speed(w.gust)}` : breeze(w.speed)); // the airport only mentions gusts well above the wind
    put('.source', !w ? '' : w.seen ? `Airport, ${at12(w.seen.t)}` : w.gust ? `Gusts to ${speed(w.gust)}` : 'Forecast');

    const busy = new Map();
    for (const p of s.pins ?? []) if (p.beach.x != null) busy.set(p.beach.name, [...(busy.get(p.beach.name) ?? []), p]);
    const shore = b => timed(b, s, s.beaches) || (b.lake || b.bank || still || w.dir == null ? '' : SHORE[relation(w.dir, b.faces)]), spots = place(s.beaches.map(b => ({ b, n: busy.get(b.name)?.length ?? 0, say: shore(b) })));
    marks.querySelector('.names').innerHTML = spots.map(({ words, n, say, x, y, tx, ty, a }) => `${n ? '' : `<circle class="spot" cx="${x * rem}" cy="${y * rem}" r="${.4 * rem}"/>`}<text x="${tx * rem}" y="${ty * rem}" text-anchor="${['start', 'middle', 'end'][2 * a]}">${words}<tspan class="say" x="${tx * rem}" dy="1.1em">${say}</tspan></text>`).join('');
    marks.setAttribute('aria-label', `Satellite photo of Caloundra${cloudy ? ', with the last 40 minutes of cloud moving over it' : ''}.${w ? ` Wind ${speed(w.speed)} ${unit()} ${compass(w.dir)}, ${breeze(w.speed).toLowerCase()}.` : ''}${s.change ? ' A southerly is coming.' : ''} ${s.beaches.map(b => `${b.name} ${shore(b)}`.trim()).join(', ')}.`);
    const html = spots.flatMap(({ b, x, y, side }) => (busy.get(b.name) ?? []).map((p, i) => `<span class="disc ${p.rating.toLowerCase()}" style="left:${(x + side * i * 2.3) * rem}px;top:${y * rem}px">${activityIcon(p.activity)}</span>`)).join('');
    if (pins.dataset.now !== html) { pins.innerHTML = html; pins.dataset.now = html; }
    clearTimeout(later); later = setTimeout(() => { water.set({ ...s.waves, wind: s.wind }); pose(); }, moved ? 180 : 0); // wait for the pointer to settle
    moved = true;
  }

  /* ---------- Movement ---------- */
  const wind = streaks(air, 190), breath = (dt, at) => wind.blow(dt, at, s.wind, gust);
  const pose = () => { if (calm.matches) { breath(0, 0); water.frame(0); } }; // one frame, for people who prefer no movement
  let gust = '#fff', seen = true;
  new IntersectionObserver(l => { seen = l.at(-1).isIntersecting; }).observe(box);
  function move(at, gone, full) { // milliseconds; the swell creeps, so it only needs the full beats
    if (!seen) return; // scrolled away on a phone, so give the battery a rest
    if (cloudy) sky.move(gone);
    if (!W || calm.matches) return;
    breath(gone / 1000, at);
    if (full) water.frame(at / 1000);
  }

  function resize() {
    W = box.clientWidth; H = box.clientHeight; rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!W || !H) return;
    // Fit the beaches between the words the style sheet puts above and below them, with any as far east as the compass clear of it.
    const css = getComputedStyle(box), own = k => parseFloat(css.getPropertyValue(k)), notch = parseFloat(css.paddingLeft), brow = parseFloat(css.paddingTop) / rem, tall = H / rem, ys = s.beaches.map(b => b.y), [first, last] = ys.length ? [min(...ys), max(...ys)] : [-5750, 1780];
    over = own('--over') + brow; low = tall - (own('--under') + .3 + parseFloat(css.paddingBottom) / rem); edge = W - parseFloat(css.paddingRight); rose = [edge - (R + 1.25) * rem, (over + R + 1.2) * rem];
    const start = m => max(min(notch + 14.4 * rem - (714 - PHOTO.west) * rem / m, 0), W - (PHOTO.east - PHOTO.west) * rem / m), clear = 2 * R + 6; // `m` is metres to one rem, `start` the photo's left side, and `clear` how far down the compass and its words reach
    const need = m => max((last - first) / m + 2.7, ...s.beaches.filter(b => start(m) + (b.x - PHOTO.west) * rem / m > rose[0] - (R + 1.6) * rem).map(b => clear + (last - b.y) / m + 1.6)); // how tall that makes it
    box.closest('.now').style.setProperty('--span', max(need(230) - 2.7, 24).toFixed(1)); // a phone's map grows to suit. Anywhere else it zooms out a little
    const most = min(7150 / (W / rem), 16300 / (tall - own('--solid') - 1.2 - brow)); let m = max((last - first) / max(low - over - 2.7, 8), 180);
    while (m < most && need(m) > low - over + .05) m *= 1.01;
    k = rem / min(m, most); left = start(rem / k); top = (over + low) / 2 * rem - ((first + last) / 2 - PHOTO.north) * k;
    const hid = max(0, ...s.beaches.filter(b => X(b.x) > rose[0] - (R + 1.6) * rem).map(b => (over + clear) * rem - Y(b.y)));
    top = max(min(top + min(hid, max(0, (low - 1.6) * rem - Y(last))), (brow + own('--solid') + 1.2) * rem), H - (PHOTO.south - PHOTO.north) * k); // the photo can start a little way down, behind the words
    const [x, y, w, h] = [left, top, (PHOTO.east - PHOTO.west) * k, (PHOTO.south - PHOTO.north) * k].map(v => `${v.toFixed(1)}px`);
    Object.assign(photo.style, { left: x, top: y, width: w, height: h });
    const dpr = Math.min(devicePixelRatio || 1, 2);
    water.fit({ W, H, left, top, width: (PHOTO.east - PHOTO.west) * k, height: (PHOTO.south - PHOTO.north) * k, rem, dpr });
    wind.fit(W, H, rem, dpr);
    view = { W, H, x: X(0), y: Y(0), k, dpr }; sky?.fit(view);
    kept = {}; skeleton(); draw({});
  }

  /* ---------- Clouds ---------- */
  function cloud(yes) {
    cloudy = yes; box.classList.toggle('cloudy', yes);
    if (yes && !sky) { sky = clouds(veil, when => { say(when); if (abs(buttons.offsetWidth - room) > 3) draw({}); }); sky.know(facts); if (view) sky.fit(view); }
    sky?.turn(yes); draw({});
  }
  new ResizeObserver(resize).observe(box);
  resize(); Promise.all([500, 600].map(w => document.fonts.load(`${w} 16px Barlow`))).then(resize, () => {}); // names are measured, so do it again once their font arrives
  return { draw, move, cloud, refresh: soon => sky?.refresh(soon), know: f => { facts = f; sky?.know(f); }, tint: () => { gust = getComputedStyle(box).getPropertyValue('--gust') || '#fff'; } };
}
