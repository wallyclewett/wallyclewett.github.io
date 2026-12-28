// The living map: a satellite photo of Caloundra with the wind blowing across it and the swell
// rolling in, both in their real directions and in step with their real strength.
import { BEACHES } from './beaches.js';
import { relation } from './rules.js';
import { activityIcon } from './action.js';
import { swell } from './swell.js';
import { clouds } from './clouds.js';
import { COAST } from './coast.js';
import { at12, compass, speed, unit, breeze } from './format.js';

const PHOTO = { west: -2700, east: 4500, north: -9000, south: 7400 }; // what it covers, in metres, as in tools/make_photo.py
const R = 4.6;                         // the compass, in rem
const SHORE = { onshore: 'onshore', offshore: 'offshore', cross: 'cross-shore' };
const LEFT = ['Dicky Beach', 'Moffat Beach']; // names that would rather sit to the left of their beach
// Names on the wider map under the clouds, in metres from (-26.81, 153.13).
const TOWNS = [['Caloundra', 0, 0], ['Noosa', -3900, -45700], ['Moreton Island', 32500, 39900], ['Brisbane', -10400, 73100], ['Gympie', -46100, -68700]];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const { sin, cos, abs, min, max, PI } = Math, pen = document.createElement('canvas').getContext('2d');
const long = (text, size, weight) => { pen.font = `${weight} ${size * 10}px Barlow`; return pen.measureText(text).width / 10; }; // how wide words are, in rem

export function seaside(box, say) { // `say` gets the time of the clouds on show
  box.innerHTML = '<img class="near" src="photo.webp" alt="" decoding="async"><canvas class="near swell"></canvas><canvas class="near air"></canvas><div class="far"><img alt="" decoding="async"><canvas></canvas></div><svg class="marks" role="img"></svg><div class="near pins"></div>';
  const [photo, sea, air, far, marks, pins] = box.children, [coast, veil] = far.children, water = swell(sea, () => pose());
  let s = {}, W = 0, H = 0, rem = 16, k = 1, left = 0, top = 0, rose = [0, 0], low = 0, nook = [0, 0, 0, 0], turn = 0, moved = false, later;
  let out = false, sky = null, view = null, away = 0, wider = null, facts = {};
  const X = x => left + (x - PHOTO.west) * k, Y = y => top + (y - PHOTO.north) * k;

  function skeleton() {
    let ring = '', towns = '';
    for (const [i, [name, east, south]] of TOWNS.entries()) {
      const x = wider.x + east / wider.scale, y = wider.y + south / wider.scale, words = long(name, i ? .95 : 1.05, i ? 500 : 600), right = x > wider.x - 4 || x < words + 1.2; // names go to the right, or to the left for inland towns with the room
      if (y < wider.over || y > wider.under) continue;
      if (!name.includes('Island')) towns += `<circle class="spot" cx="${x * rem}" cy="${y * rem}" r="${(i ? .26 : .4) * rem}"/>`;
      towns += `<text class="${i ? 'say' : ''}" x="${(right ? min(x + (i ? .65 : .8), W / rem - .8 - words) : x - .65) * rem}" y="${(y + .33) * rem}" text-anchor="${right ? 'start' : 'end'}">${name}</text>`;
    }
    for (let a = 0; a < 360; a += 10) ring += `<path d="M0 ${-R * rem}V${(-R + (a % 90 ? a % 30 ? .28 : .45 : .7)) * rem}" transform="rotate(${a})" stroke-width="${(a % 30 ? .07 : .13) * rem}"/>`;
    marks.innerHTML = `<g class="rose" transform="translate(${rose[0]} ${rose[1]})"><circle r="${R * rem}" class="dial"/><g class="ticks">${ring}</g>
      ${['N', 'E', 'S', 'W'].map((n, i) => { const a = i * PI / 2, d = (R - 1.2) * rem; return `<text class="point" x="${sin(a) * d}" y="${-cos(a) * d + .33 * rem}">${n}</text>`; }).join('')}
      <g class="needle"><path d="M0 ${(-R + 1.15) * rem}L${1.05 * rem} ${(-R - .7) * rem}q${-1.05 * rem} ${.55 * rem} ${-2.1 * rem} 0z"/></g>
      <text class="knots" y="${1.05 * rem}"></text><text class="from" y="${2.3 * rem}"></text>
      <text class="breeze" y="${(R + 2) * rem}"></text><text class="source" y="${(R + 3.25) * rem}"></text></g><g class="near names"></g><g class="towns">${towns}</g>`;
  }

  // Finds each name a clear spot: beside its beach, a little higher or lower, or right above or below. Off the pins, the compass, the other
  // names and the words around the map. In rem.
  function arrange(list) {
    const sum = (l, f) => l.reduce((s, v) => s + f(v), 0);
    const hit = (a, b) => max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1])), [cx, cy] = rose.map(v => v / rem);
    const taken = [[cx - R, cy - R - .7, cx + R + .9, cy + 3.4], [cx - 3.4, cy + 3.4, cx + 3.4, cy + R + 1], [cx - 4.3, cy + R + 1, cx + 4.3, cy + R + 3.6], nook];
    const options = list.map(({ b, n, say }) => {
      const x = X(b.x) / rem, y = Y(b.y) / rem, words = max(long(b.name, 1.05, 600), long(say, .95, 500)), more = 2.3 * max(0, n - 1), near = (n ? 1.6 : .8) + more, r = n ? 1.36 : .45, deep = say ? .2 : .75;
      const choice = (side, tx, ty, anchor, cost) => { // `ty` is the first line's foot
        const from = tx - words * { start: 0, middle: .5, end: 1 }[anchor], name = [from, ty - .85, from + words, ty + (say ? 1.3 : .25)], pin = [min(x, x + side * more) - r, y - r, max(x, x + side * more) + r, y + r];
        const off = max(0, .6 - from) + max(0, from + words + .6 - W / rem) + max(0, name[3] - low);
        return { b, n, say, x, y, tx, ty, anchor, side, boxes: [name, pin], cost: cost + (side < 0 === LEFT.includes(b.name) ? 0 : .8) + 20 * off + 9 * sum(taken, t => hit(name, t)) };
      };
      return [1, -1].flatMap(side => [
        ...[0, -.85, .85].map(shift => choice(side, x + side * near, y + shift + (say ? -.12 : .32), side > 0 ? 'start' : 'end', abs(shift) / 2)),
        choice(side, x + side * more / 2, y - r - 1.35 + deep * .5, 'middle', .7), choice(side, x + side * more / 2, y + r + .95, 'middle', .75),
      ]).sort((a, b) => a.cost - b.cost);
    });
    let best = { cost: Infinity };
    const least = options.map((_, i) => sum(options.slice(i), o => o[0].cost));
    (function seek(i, chosen, cost) { // tries the likely ones first, and gives up on any mix that can't win
      if (i === options.length) { best = { chosen, cost }; return; }
      for (const o of options[i]) { const now = cost + o.cost + 9 * sum(chosen, c => sum(o.boxes, a => sum(c.boxes, b => hit(a, b)))); if (now + (least[i + 1] ?? 0) < best.cost - 1e-6) seek(i + 1, [...chosen, o], now); }
    })(0, [], 0);
    return best.chosen;
  }

  function draw(next) {
    s = { ...s, ...next };
    if (!W) return;
    const w = s.wind, still = !w || w.speed < 1, put = (c, text) => { marks.querySelector(c).textContent = text; };
    put('.knots', w ? speed(w.speed) : '–');
    put('.from', `${unit() === 'kn' ? 'knots' : 'km/h'}${still ? '' : ` ${compass(w.dir)}`}`);
    put('.breeze', !w ? 'No wind reading' : w.seen && w.gust ? `Gusts to ${speed(w.gust)}` : breeze(w.speed)); // the airport only mentions gusts well above the wind
    put('.source', !w ? '' : w.seen ? `Airport, ${at12(w.seen.t)}` : w.gust ? `Gusts to ${speed(w.gust)}` : 'Forecast');
    const needle = marks.querySelector('.needle');
    needle.style.opacity = still || w.dir == null ? 0 : 1;
    marks.querySelectorAll('.point').forEach((n, i) => { n.style.opacity = !still && w.dir != null && Math.abs((w.dir - i * 90 + 540) % 360 - 180) < 13 ? 0 : 1; }); // the arrow takes the letter's place
    if (w?.dir != null) { turn += ((w.dir - turn + 540) % 360 + 360) % 360 - 180; needle.style.transform = `rotate(${turn}deg)`; } // the short way round

    const busy = new Map();
    for (const p of s.pins ?? []) busy.set(p.beach.name, [...(busy.get(p.beach.name) ?? []), p]);
    const shore = b => still || w.dir == null ? '' : SHORE[relation(w.dir, b.faces)], spots = arrange(BEACHES.map(b => ({ b, n: busy.get(b.name)?.length ?? 0, say: shore(b) })));
    marks.querySelector('.names').innerHTML = spots.map(({ b, n, say, x, y, tx, ty, anchor }) => `${n ? '' : `<circle class="spot" cx="${x * rem}" cy="${y * rem}" r="${.4 * rem}"/>`}<text x="${tx * rem}" y="${ty * rem}" text-anchor="${anchor}">${b.name}<tspan class="say" x="${tx * rem}" dy="1.1em">${say}</tspan></text>`).join('');
    marks.setAttribute('aria-label', `${out ? 'Satellite photo of the coast from K\'gari to Stradbroke Island, with the latest clouds moving over it.' : 'Satellite photo of Caloundra.'}${w ? ` Wind ${speed(w.speed)} ${unit()} ${compass(w.dir)}, ${breeze(w.speed).toLowerCase()}.` : ''}${out ? '' : ` ${BEACHES.map(b => `${b.name} ${shore(b)}`.trim()).join(', ')}.`}`);
    const html = spots.flatMap(({ b, x, y, side }) => (busy.get(b.name) ?? []).map((p, i) => `<span class="disc ${p.rating.toLowerCase()}" style="left:${(x + side * i * 2.3) * rem}px;top:${y * rem}px">${activityIcon(p.activity)}</span>`)).join('');
    if (pins.dataset.now !== html) { pins.innerHTML = html; pins.dataset.now = html; }
    clearTimeout(later); later = setTimeout(() => { water.set({ ...s.waves, wind: s.wind }); pose(); }, moved ? 180 : 0); // wait for the pointer to settle
    moved = true;
  }

  /* ---------- Wind: streaks that barely drift in light air, stride through a sailing breeze and race in a blow ---------- */
  const dust = Array.from({ length: 190 }, () => ({ x: Math.random(), y: Math.random(), age: Math.random(), pace: .75 + Math.random() * .6 }));
  function breath(dt, at) {
    const c = air.getContext('2d'), wind = s.wind;
    c.clearRect(0, 0, W, H);
    if (wind?.dir == null || wind.speed < .5) return;
    const a = (wind.dir + 180) * PI / 180, v = 7.5 * rem * (Math.min(wind.speed, 40) / 15) ** 1.5, tail = rem * (.4 + wind.speed * .15), paths = [new Path2D(), new Path2D(), new Path2D()];
    for (const p of dust) {
      p.age += dt * (.16 + wind.speed * .012) * p.pace;
      if (p.age > 1) { p.age = 0; p.x = Math.random(); p.y = Math.random(); }
      const b = a + .17 * sin(p.y * 7 + p.x * 4 + at / 4200), dx = sin(b), dy = -cos(b);
      p.x = (p.x + dx * v * p.pace * dt / W + 1) % 1; p.y = (p.y + dy * v * p.pace * dt / H + 1) % 1;
      const x = p.x * W, y = p.y * H, fade = sin(p.age * PI), len = tail * p.pace * fade;
      if (fade < .1) continue;
      paths.forEach((path, i) => { path.moveTo(x, y); path.lineTo(x - dx * len * (1 - i * .33), y - dy * len * (1 - i * .33)); });
    }
    c.strokeStyle = gust; c.lineCap = 'round';
    paths.forEach((path, i) => { c.globalAlpha = [.25, .4, .7][i]; c.lineWidth = rem * [.07, .1, .13][i]; c.stroke(path); });
  }
  const pose = () => { if (calm.matches) { breath(0, 0); water.frame(0); } }; // one frame, for people who prefer no movement
  let gust = '#fff';
  function move(at, gone, full) { // milliseconds; the swell creeps, so it only needs the full beats
    if (out) sky?.move(gone);
    if (!W || calm.matches || out && at > away) return;
    breath(gone / 1000, at);
    if (full) water.frame(at / 1000);
  }

  function resize() {
    W = box.clientWidth; H = box.clientHeight; rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!W || !H) return;
    // Fit the beaches, Dicky to Golden, between the words above and below. On a wide, short panel the words sit to the left instead.
    const wide = W / rem, tall = H / rem, beside = wide > 34.9, [over, under] = beside ? [3, 3] : [20.5, 15.2];
    const metres = min(max(4700 / max(tall - over - under - 3, 8), 210), 7150 / (beside ? 28 : wide), 16300 / tall); // to one rem
    k = rem / metres; low = tall - under - .3;
    left = min((beside ? wide - 28 : 0) * rem + 12.4 * rem - (714 - PHOTO.west) * k, beside ? Infinity : 0);
    left = max(left, W - (PHOTO.east - PHOTO.west) * k);
    top = max(min((over + tall - under) / 2 * rem - (-1807 - PHOTO.north) * k, 0), H - (PHOTO.south - PHOTO.north) * k);
    rose = [W - (R + 1.25) * rem, (over + R + (beside ? 1.2 : 1.1)) * rem];
    nook = [wide - 4.3, (beside ? tall - 1.3 : low) - 3, wide, beside ? tall : low]; // the cloud button's corner
    box.classList.toggle('beside', beside);
    const [x, y, w, h] = [left, top, (PHOTO.east - PHOTO.west) * k, (PHOTO.south - PHOTO.north) * k].map(v => `${v.toFixed(1)}px`);
    Object.assign(photo.style, { left: x, top: y, width: w, height: h });
    const dpr = Math.min(devicePixelRatio || 1, 2);
    water.fit({ W, H, left, top, width: (PHOTO.east - PHOTO.west) * k, height: (PHOTO.south - PHOTO.north) * k, rem, dpr });
    air.width = W * dpr; air.height = H * dpr; air.getContext('2d').scale(dpr, dpr);
    // The wider map under the clouds: Caloundra in the middle, and as much coast as the picture covers.
    const fx = beside ? (28 + wide) / 2 : wide * .48, fy = (over + tall - under) / 2 + (beside ? 3 : 2.2), scale = min(5500, -COAST.west / (fx - (beside ? 12.8 : 0)), COAST.east / (wide - fx), -COAST.north / fy, COAST.south / (tall - fy));
    wider = { x: fx, y: fy, scale, over: over + 1, under: low - 3.4 };
    const spot = { W, H, left: (fx + COAST.west / scale) * rem, top: (fy + COAST.north / scale) * rem, width: (COAST.east - COAST.west) / scale * rem, height: (COAST.south - COAST.north) / scale * rem, dpr };
    for (const k of ['left', 'top', 'width', 'height']) coast.style[k] = `${spot[k].toFixed(1)}px`;
    sky?.fit(spot); view = spot;
    for (const [k, v] of Object.entries({ nx: X(0), ny: Y(0), fx: fx * rem, fy: fy * rem, rx: rose[0], ry: rose[1] })) box.style.setProperty(`--${k}`, `${v.toFixed(1)}px`);
    skeleton(); draw({});
  }

  /* ---------- Clouds: the map zooms out to the coast, because a cloud is bigger than all the beaches together ---------- */
  async function zoom(yes) {
    out = yes; away = Infinity;
    if (yes) {
      sky ??= clouds(veil, innerWidth < 560 ? 7 : 13, say); sky.know(facts); if (view) sky.fit(view); sky.turn(true);
      if (!coast.naturalWidth) coast.src = 'coast.webp';
      try { await coast.decode(); } catch { if (out) say(navigator.onLine ? 'Not available' : 'No internet'); return; } // the next refresh tries again
      if (!out) return;
    } else sky?.turn(false);
    box.classList.toggle('out', out); away = performance.now() + 1500; draw({}); // once the beaches are out of sight they can rest
  }
  const refresh = soon => { if (out && !box.classList.contains('out')) zoom(true); else sky?.refresh(soon); };
  new ResizeObserver(resize).observe(box);
  resize(); Promise.all([500, 600].map(w => document.fonts.load(`${w} 16px Barlow`))).then(resize, () => {}); // names are measured, so do it again once their font arrives
  return { draw, move, zoom, refresh, know: f => { facts = f; sky?.know(f); }, tint: () => { gust = getComputedStyle(box).getPropertyValue('--gust') || '#fff'; } };
}
