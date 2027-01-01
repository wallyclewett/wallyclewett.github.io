// The living map: satellite photos of Caloundra with the wind blowing across and the swell rolling in, both in their real directions
// and in step with their real strength. It has four levels, from Golden Beach out to the whole Sunshine Coast: see levels.js.
import { BEACHES } from './beaches.js';
import { calm } from './calm.js';
import { relation, kindOf } from './rules.js';
import { activityIcon } from './action.js';
import { swell } from './swell.js';
import { clouds } from './clouds.js';
import { arrange, timed } from './names.js';
import { LEVELS, AWAY, placesOn, fit, between, pointAt } from './levels.js';
import { R, rose as dial, aim, calmAir } from './rose.js';
import { streaks } from './streaks.js';
import { borders } from './borders.js';
import { pinch } from './pinch.js';
import { at12, compass, speed, unit } from './format.js';
import { meanDir } from './local.js';
import { PASSAGE, stations } from './thirds.js';
import { doors } from './beachcard.js';
import { marker } from './here.js';

const BEST = ['Fair', 'Good', 'Great'], SHORE = { onshore: 'onshore', offshore: 'offshore', cross: 'cross-shore' };
const { abs, min, max, floor, round } = Math, pen = document.createElement('canvas').getContext('2d'), ease = (a, b, v) => { const u = min(max((v - a) / (b - a), 0), 1); return u * u * (3 - 2 * u); };
const long = (text, size, weight, face = 'Barlow') => { pen.font = `${weight} ${size * 10}px ${face}, sans-serif`; return pen.measureText(text).width / 10; }; // how wide words are, in rem

export function seaside(box, say, level = 0, moved = () => {}) { // `say` gets the time of the clouds on show, `level` is where it starts, and `moved` hears each level it goes to, and whether someone chose it
  box.innerHTML = '<div class="photos"></div><canvas class="swell"></canvas><svg class="ways" aria-hidden="true"></svg><canvas class="air"></canvas><canvas class="veil"></canvas><svg class="marks" role="img"></svg><div class="pins"></div>';
  const [photos, sea, ways, air, veil, marks, pins] = box.children, buttons = box.parentElement.querySelector('.layers'), water = swell(sea, () => { water.frame(calm.matches ? 0 : performance.now() / 1000); sea.classList.remove('dry'); }, LEVELS[level]); // the waves show as soon as they're worked out, even behind a card
  const press = doors(box); // each beach opens its card
  const me = marker(box, { fit: () => resize(), zoom: to => go(to), level: () => goal }); // where you are
  let s = { beaches: BEACHES }, W = 0, H = 0, rem = 16, over = 0, low = 0, edge = 0, room = 0, settled = false, later;
  let cloudy = false, sky = null, view = null, facts = {};
  let views = [], framed = 0, at = level, goal = level, trip = 0, still = true; // each level's fit, the point it's at, the level it's going to, and whether it's there
  const tall = () => { const zoom = buttons.firstElementChild; return zoom.offsetHeight > zoom.offsetWidth; }; // whether + is over −, as on a phone
  const X = x => views[at].x + x * views[at].k, Y = y => views[at].y + y * views[at].k;

  function skeleton() {
    marks.innerHTML = `<g class="rose">${dial(rem)}
      <text class="breeze" y="${(R + 2) * rem}"></text><text class="source" y="${(R + 3.25) * rem}"></text></g><g class="thirds">${thirds.html}</g><g class="names"></g>`;
  }

  /* ---------- Its photos ---------- */
  const imgs = [];
  function photo(i) { // each loads the first time it's wanted
    if (imgs[i] || !LEVELS[i]) return;
    const img = imgs[i] = Object.assign(new Image(), { alt: '', decoding: 'async' }); if (i !== level) img.fetchPriority = 'low';
    img.onload = () => { if (W) stand(at); setTimeout(() => { img.decoding = 'sync'; }, 500); }; // it needn't hold the page up as it opens, but from then on it comes with everything else, so the app's map never shows its names first
    img.onerror = () => { img.onerror = null; img.src = `${LEVELS[i].photo}.webp`; }; // bigger, for browsers too old for the first
    img.style.zIndex = -i; img.src = `${LEVELS[i].photo}.avif`; photos.append(img); lay(i);
  }
  function lay(i) {
    const l = LEVELS[i], v = views[i]; if (!v) return;
    Object.assign(imgs[i].style, Object.fromEntries(Object.entries({ left: v.x + l.west * v.k, top: v.y + l.north * v.k, width: (l.east - l.west) * v.k, height: (l.south - l.north) * v.k }).map(([k, n]) => [k, `${n.toFixed(1)}px`])));
  }
  const here = i => imgs[i]?.naturalWidth > 0;
  // Puts the photos and the compass where they belong, at a level or anywhere between two: the closer photo melts into the wider one under it. The wider one also fills in while the closer is on its way.
  function stand(u) {
    at = u; const v = between(views, u), i = floor(u), f = u - i;
    imgs.forEach((img, j) => {
      const on = j === i || j === i + 1 && (f > 0 || !here(i)), l = LEVELS[j], r = views[j];
      img.style.visibility = on ? '' : 'hidden'; if (!on) return;
      img.style.transform = j === u ? '' : `translate(${(v.x - r.x + l.west * (v.k - r.k)).toFixed(2)}px, ${(v.y - r.y + l.north * (v.k - r.k)).toFixed(2)}px) scale(${(v.k / r.k).toFixed(5)})`;
      img.style.opacity = j === i && f && here(i + 1) ? 1 - ease(.12, .8, f) : 1;
    });
    const compass = marks.querySelector('.rose'), there = 1 - ease(.1, .7, u - (LEVELS.length - 2)); // the furthest level has each third's own wind and no compass, so it fades on the way out there
    compass.setAttribute('transform', `translate(${v.rose.map(n => n.toFixed(1)).join(' ')})`); compass.style.opacity = there; compass.style.visibility = there ? '' : 'hidden';
    me.stand(v, views, { W, H, rem, over, low });
  }

  /* ---------- Zooming ---------- */
  function lift() { // the names, the pins and the waves clear off while it moves
    if (!still) return; still = false; box.classList.add('zooming'); sea.classList.add('dry'); clearTimeout(later);
  }
  function go(to, chosen) {
    goal = min(max(round(to), 0), LEVELS.length - 1); for (let i = min(floor(at), goal); i <= max(at, goal); i++) photo(i);
    if (!W) { at = goal; return moved(goal, chosen); }
    if (at === goal && still) return;
    moved(goal, chosen); lift(); cancelAnimationFrame(trip);
    const from = at, last = calm.matches ? 0 : 380 + 280 * abs(goal - from); let start = 0;
    const step = now => {
      start ||= now; const p = last ? min((now - start) / last, 1) : 1, e = p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
      if (p < 1) { stand(from + (goal - from) * e); trip = requestAnimationFrame(step); } else settle();
    };
    trip = requestAnimationFrame(step);
  }
  function settle() {
    still = true; stand(goal); const { k, x, y } = views[at], l = LEVELS[at], dpr = min(devicePixelRatio || 1, 2);
    water.fit({ W, H, left: x + l.west * k, top: y + l.north * k, width: (l.east - l.west) * k, height: (l.south - l.north) * k, rem, dpr });
    view = { W, H, x, y, k, dpr }; sky?.fit(view); kept = {}; draw({}); box.classList.remove('zooming');
    clearTimeout(later); later = setTimeout(() => water.use(l), sea.classList.contains('dry') ? 260 : 0); // working out its waves takes a moment, so the names come first
  }
  let held = null;
  pinch(box, {
    start() { if (!W) return; cancelAnimationFrame(trip); held = { k: between(views, at).k, from: at }; [-1, 1].forEach(n => photo(round(at) + n)); lift(); },
    by(size) { if (held) { stand(pointAt(views, min(max(held.k * size, views.at(-1).k), views[0].k))); photo(floor(at) + 1); photo(floor(at) - 1); } },
    end() { if (!held) return; const by = at - held.from; held = null; go(abs(by) < .15 ? round(at) : by > 0 ? Math.ceil(at - .15) : floor(at + .15), true); }, // it carries on the way it was going
    step(n) { const to = goal - (n || (goal ? 1 : -1)); if (LEVELS[to]) go(to, true); },
  });

  // Where the names go: off the compass, the radar and cloud buttons, and the words above and below the map.
  const thirds = borders(long); let kept = {};
  function place(list) {
    const key = [buttons.offsetWidth, unit(), ...list.flatMap(({ n, say }) => [n, say])].join('|'), [cx, cy] = views[at].rose.map(v => v / rem);
    if (kept.key === key) return kept.spots; // nothing has changed
    room = buttons.offsetWidth; // they grow once the clouds are on
    const corner = [edge - room / rem - 1.8, low - buttons.offsetHeight / rem - .4, W / rem, low], taken = [...at < LEVELS.length - 1 ? [[cx - R - (at > 1 ? .9 : 0), cy - R - .7, cx + R + .9, cy + 3.4], [cx - 3.4, cy + 3.4, cx + 3.4, cy + R + 1], [cx - 4.75, cy + R + 1, cx + 4.75, cy + R + 3.6]] : [], corner, [0, 0, W / rem, over]]; // the compass, while there is one (at the third level names sit to its west, so its arrow keeps its room on that side too), the buttons and the words above
    kept = { key, spots: arrange(list.map(o => ({ ...o, x: X(o.b.x) / rem, y: Y(o.b.y) / rem, long: max(long(o.b.name, 1.05, 600), long(o.say, .95, 500)), slim: o.b.brief && max(long(o.b.brief, 1.05, 600), long(o.say, .95, 500)) })), { taken, sea: thirds.fit(at, { X: x => X(x) / rem, Y: y => Y(y) / rem, over, low, edge, corner }), first: .6, last: edge - .6, low, disc: { reach: 1.36, step: 2.3, gap: 1.6 }, shifts: [0, -.45, .45, -.85, .85, -1.3, 1.3] }) };
    return kept.spots;
  }

  function draw(next) {
    const was = s.beaches; s = { ...s, ...next };
    if (s.beaches.length !== was.length || s.beaches.some((b, i) => b !== was[i]) || abs(buttons.offsetWidth - framed) > 1.5 * rem) return resize(); // one's been switched on or off, or the buttons have turned up, so fit them again
    if (!W) return;
    const w = s.wind, none = calmAir(w), put = (c, text) => { marks.querySelector(c).textContent = text; };
    aim(marks, w);
    marks.querySelector('.breeze').classList.toggle('news', !!s.change);
    put('.breeze', s.change ? `Southerly by ${at12(s.change.by)}` : w ? PASSAGE : s.waiting ? '' : 'No wind reading');
    put('.source', !w ? '' : w.seen ? stations(w.seen, s.now) : w.gust ? `Gusts to ${speed(w.gust)}` : 'Forecast');
    if (!still) return; // the rest waits until it's there

    const way = s.path && at < 2 ? `M${s.path.map(([x, y]) => `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('L')}` : ''; // the path for running and riding
    if (ways.was !== way) ways.innerHTML = (ways.was = way) && `<path class="bed" d="${way}"/><path d="${way}"/>`;
    const busy = new Map(), list = placesOn(at, s.beaches);
    for (const p of s.pins ?? []) { // at its beach, or for something that isn't at one, the first place it's near that's on the map
      const name = p.near ? p.near.find(n => list.some(b => b.name === n)) : p.beach?.x != null && p.beach.name; if (name) busy.set(name, [...(busy.get(name) ?? []), p]);
    }
    if (at > 1) for (const [name, l] of busy) busy.set(name, [l.reduce((a, b) => BEST.indexOf(b.rating) > BEST.indexOf(a.rating) ? b : a)]); // from further out there's only room for one
    // What the wind does at each. Further out, each place has its own. When the icons are for another time, sunrise or tomorrow, so are the words beside them, and a place without one is just its name.
    const then = b => { const all = new Set((busy.get(b.name) ?? []).map(({ steps }) => steps.every(calmAir) ? '' : SHORE[relation(meanDir(steps), b.faces)])); return all.size === 1 ? [...all][0] : ''; };
    const shore = b => {
      const own = AWAY.includes(b) ? s.coast?.(b.name) : b.open && w?.by?.open || w; if (at > 1) return !own || own.dir == null && !calmAir(own) ? '' : calmAir(own) ? 'calm' : `${speed(own.speed)} ${unit()} ${SHORE[relation(own.dir, b.faces)]}`;
      return timed(b, s, s.beaches) || (b.lake || b.bank ? '' : s.later ? then(b) : none || (own.dir ?? w.dir) == null ? '' : SHORE[relation(own.dir ?? w.dir, b.faces)]);
    };
    const spots = place(list.map(b => ({ b, n: busy.get(b.name)?.length ?? 0, say: shore(b) }))); press(spots, rem);
    marks.querySelector('.names').innerHTML = spots.map(({ words, n, say, x, y, tx, ty, a }) => [words, n, say, x, y, tx, say || a !== .5 || ty > y ? ty : ty + .55, a]).map(([words, n, say, x, y, tx, ty, a]) => `${n ? '' : `<circle class="spot" cx="${x * rem}" cy="${y * rem}" r="${.4 * rem}"/>`}<text x="${tx * rem}" y="${ty * rem}" text-anchor="${['start', 'middle', 'end'][2 * a]}">${words}<tspan class="say" x="${tx * rem}" dy="1.1em">${say}</tspan></text>`).join('');
    thirds.draw(marks.querySelector('.thirds'), rem, w, s.north, spots.flatMap(o => o.boxes));
    marks.setAttribute('aria-label', `Satellite photo, ${LEVELS[at].name}${cloudy ? ', with the last 40 minutes of cloud moving over it' : ''}.${w ? ` Wind on the Passage ${`${speed(w.speed)} ${unit()} ${none ? '' : compass(w.dir)}`.trim()}.${w.seen ? ` Sunshine Coast Airport has ${speed(w.seen.air.speed)}${w.seen.sea ? `, and Cape Moreton ${speed(w.seen.sea.speed)}` : ''}.` : ''}${thirds.say(w, s.north)}` : ''}${s.change ? ` A southerly is likely by ${at12(s.change.by)}.` : ''} ${list.map(b => `${b.name} ${shore(b)}`.trim()).join(', ')}.`);
    const html = spots.flatMap(({ b, x, y, side }) => (busy.get(b.name) ?? []).map((p, i) => `<span class="disc ${p.rating.toLowerCase()}" style="left:${(x + side * i * 2.3) * rem}px;top:${y * rem}px">${activityIcon(kindOf(p))}</span>`)).join('');
    if (pins.dataset.now !== html) { pins.innerHTML = html; pins.dataset.now = html; }
    clearTimeout(slow); slow = setTimeout(() => { water.set({ ...s.waves, wind: s.wind }); pose(); }, settled ? 180 : 0); // wait for the pointer to settle
    settled = true;
  }
  let slow;

  /* ---------- Movement ---------- */
  const wind = streaks(air, 190), breath = (dt, now) => { const v = between(views, at); wind.blow(dt, now, thirds.winds(s.wind, s.north, at, y => v.y + y * v.k), gust); };
  const pose = () => { if (calm.matches) { breath(0, 0); water.frame(0); } }; // one frame, for people who prefer no movement
  let gust = '#fff', seen = true;
  new IntersectionObserver(l => { seen = l.at(-1).isIntersecting; }).observe(box);
  function move(now, gone, full) { // milliseconds; the swell creeps, so it only needs the full beats
    if (!seen) return; // scrolled away on a phone, so give the battery a rest
    if (cloudy) sky.move(gone);
    if (!W || calm.matches) return;
    breath(gone / 1000, now);
    if (full && still) water.frame(now / 1000);
  }

  function resize() {
    W = box.clientWidth; H = box.clientHeight; rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!W || !H) return;
    // What the style sheet leaves for the map, in rem: between the words above and below, and beside what the hardware covers.
    const css = getComputedStyle(box), own = k => parseFloat(css.getPropertyValue(k)), pad = side => parseFloat(css[`padding${side}`]) / rem, brow = pad('Top');
    over = own('--over') + brow; low = H / rem - (own('--under') + .3 + pad('Bottom')); edge = W / rem - pad('Right');
    framed = buttons.offsetWidth;
    const frame = { W, H, rem, over, low, edge, sky: brow + own('--solid') + 1.2, notch: pad('Left'), reach: R, aside: framed / rem, foot: buttons.offsetHeight / rem, shy: (tall() ? framed - buttons.lastElementChild.offsetLeft : framed) / rem }; // on a phone + and − stand beside the others, and names further out can come down as far as them
    views = LEVELS.map((_, i) => fit(i, s.beaches, frame));
    cancelAnimationFrame(trip); photo(goal); imgs.forEach((_, i) => lay(i));
    wind.fit(W, H, rem, min(devicePixelRatio || 1, 2)); skeleton(); settle();
  }

  /* ---------- Clouds ---------- */
  function cloud(yes) {
    cloudy = yes; box.classList.toggle('cloudy', yes);
    if (yes && !sky) { sky = clouds(veil, when => { say(when); if (abs(buttons.offsetWidth - room) > 3) draw({}); }); sky.know(facts); if (view) sky.fit(view); }
    sky?.turn(yes); draw({});
  }
  new ResizeObserver(resize).observe(box);
  resize(); Promise.all([500, 600].map(w => document.fonts.load(`${w} 16px Barlow`))).then(resize, () => {}); // names are measured, so do it again once their font arrives
  return { draw, move, cloud, refresh: soon => sky?.refresh(soon), know: f => { facts = f; sky?.know(f); }, tint: () => { gust = getComputedStyle(box).getPropertyValue('--gust') || '#fff'; },
    zoom: go, level: () => goal, see: names => { const sees = i => placesOn(i, s.beaches).some(b => names.includes(b.name)), to = LEVELS.findIndex((_, i) => sees(i)); if (to >= 0 && !sees(goal)) go(to); }, // moves out only as far as it takes to show one of these beaches
    warm: () => LEVELS.forEach((_, i) => photo(i)), // `warm` has every level's photo ready
    files: () => LEVELS.flatMap((l, i) => [imgs[i]?.src || `${l.photo}.avif`, `${l.photo}-water.webp`]) };
}
