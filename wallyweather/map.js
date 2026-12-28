// The living map: a satellite photo of Caloundra with the wind blowing across it and the swell
// rolling in, both in their real directions and in step with their real strength.
import { BEACHES } from './beaches.js';
import { relation } from './rules.js';
import { activityIcon } from './action.js';
import { swell } from './swell.js';
import { at12, compass, speed, unit, breeze } from './format.js';

const PHOTO = { west: -2700, east: 4500, north: -9000, south: 7400 }; // what it covers, in metres, as in tools/make_photo.py
const R = 4.6;                         // the compass, in rem
const SHORE = { onshore: 'onshore', offshore: 'offshore', cross: 'cross-shore' };
const OVER_WATER = ['Shelly Beach', 'Kings Beach', 'Golden Beach']; // names that sit to the right of their beach
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const { sin, cos, PI } = Math;

export function seaside(box) {
  box.innerHTML = '<img src="photo.webp" alt="" decoding="async"><canvas class="swell"></canvas><canvas class="air"></canvas><svg class="marks" role="img"></svg><div class="pins"></div>';
  const [photo, sea, air, marks, pins] = box.children, water = swell(sea, () => pose());
  let s = {}, W = 0, H = 0, rem = 16, k = 1, left = 0, top = 0, rose = [0, 0], snug = false, turn = 0, moved = false, later;
  const X = x => left + (x - PHOTO.west) * k, Y = y => top + (y - PHOTO.north) * k;

  function skeleton() {
    let ring = '';
    for (let a = 0; a < 360; a += 10) ring += `<path d="M0 ${-R * rem}V${(-R + (a % 90 ? a % 30 ? .28 : .45 : .7)) * rem}" transform="rotate(${a})" stroke-width="${(a % 30 ? .07 : .13) * rem}"/>`;
    marks.innerHTML = `<g class="rose" transform="translate(${rose[0]} ${rose[1]})"><circle r="${R * rem}" class="dial"/><g class="ticks">${ring}</g>
      ${['N', 'E', 'S', 'W'].map((n, i) => { const a = i * PI / 2, d = (R - 1.2) * rem; return `<text class="point" x="${sin(a) * d}" y="${-cos(a) * d + .33 * rem}">${n}</text>`; }).join('')}
      <g class="needle"><path d="M0 ${(-R + 1.15) * rem}L${1.05 * rem} ${(-R - .7) * rem}q${-1.05 * rem} ${.55 * rem} ${-2.1 * rem} 0z"/></g>
      <text class="knots" y="${1.05 * rem}"></text><text class="from" y="${2.3 * rem}"></text>
      <text class="breeze" y="${(R + 2) * rem}"></text><text class="source" y="${(R + 3.25) * rem}"></text></g><g class="names"></g>`;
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
    const right = name => OVER_WATER.includes(name) && !(snug && name === 'Shelly Beach'); // on a phone the compass needs that space
    const shore = b => still || w.dir == null ? '' : SHORE[relation(w.dir, b.faces)];
    marks.querySelector('.names').innerHTML = BEACHES.map(b => {
      const n = busy.get(b.name)?.length ?? 0, side = right(b.name) ? 1 : -1, x = X(b.x), y = Y(b.y), say = shore(b);
      const tx = x + side * ((n ? 1.6 : .8) + Math.max(0, n - 1) * 2.3) * rem;
      return `${n ? '' : `<circle class="spot" cx="${x}" cy="${y}" r="${.4 * rem}"/>`}<text x="${tx}" y="${y + (say ? -.12 : .32) * rem}" text-anchor="${side > 0 ? 'start' : 'end'}">${b.name}<tspan class="say" x="${tx}" dy="1.1em">${say}</tspan></text>`;
    }).join('');
    marks.setAttribute('aria-label', `Satellite photo of Caloundra.${w ? ` Wind ${speed(w.speed)} ${unit()} ${compass(w.dir)}, ${breeze(w.speed).toLowerCase()}.` : ''} ${BEACHES.map(b => `${b.name} ${shore(b)}`.trim()).join(', ')}.`);
    const html = [...busy.values()].flatMap(list => list.map((p, i) => `<span class="disc ${p.rating.toLowerCase()}" style="left:${X(p.beach.x) + (right(p.beach.name) ? 1 : -1) * i * 2.3 * rem}px;top:${Y(p.beach.y)}px">${activityIcon(p.activity)}</span>`)).join('');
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
    if (!W || calm.matches) return;
    breath(gone / 1000, at);
    if (full) water.frame(at / 1000);
  }

  function resize() {
    W = box.clientWidth; H = box.clientHeight; rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!W || !H) return;
    // Fit the beaches, Dicky to Golden, between the words above and below. On a wide, short panel the words sit to the left instead.
    const wide = W / rem, tall = H / rem, beside = wide > 34.9, [over, under] = beside ? [3, 3] : [20.5, 15.2], { max, min } = Math;
    const metres = min(max(4700 / max(tall - over - under - 3, 8), 210), 7150 / (beside ? 28 : wide), 16300 / tall); // to one rem
    k = rem / metres;
    left = min((beside ? wide - 28 : 0) * rem + 12.4 * rem - (714 - PHOTO.west) * k, beside ? Infinity : 0);
    left = max(left, W - (PHOTO.east - PHOTO.west) * k);
    top = max(min((over + tall - under) / 2 * rem - (-1807 - PHOTO.north) * k, 0), H - (PHOTO.south - PHOTO.north) * k);
    rose = [W - (R + 1.25) * rem, (over + R + (beside ? 1.2 : 1.1)) * rem];
    box.classList.toggle('beside', beside); snug = metres > 212;
    const [x, y, w, h] = [left, top, (PHOTO.east - PHOTO.west) * k, (PHOTO.south - PHOTO.north) * k].map(v => `${v.toFixed(1)}px`);
    Object.assign(photo.style, { left: x, top: y, width: w, height: h });
    const dpr = Math.min(devicePixelRatio || 1, 2);
    water.fit({ W, H, left, top, width: (PHOTO.east - PHOTO.west) * k, height: (PHOTO.south - PHOTO.north) * k, rem, dpr });
    air.width = W * dpr; air.height = H * dpr; air.getContext('2d').scale(dpr, dpr);
    skeleton(); draw({});
  }
  new ResizeObserver(resize).observe(box);
  resize();
  return { draw, move, tint: () => { gust = getComputedStyle(box).getPropertyValue('--gust') || '#fff'; } };
}
