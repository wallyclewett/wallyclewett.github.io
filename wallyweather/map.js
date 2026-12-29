// The living map: a satellite photo of Caloundra with the wind blowing across it and the swell
// rolling in, both in their real directions and in step with their real strength.
import { BEACHES } from './beaches.js';
import { relation } from './rules.js';
import { activityIcon } from './action.js';
import { swell } from './swell.js';
import { clouds } from './clouds.js';
import { at12, compass, speed, unit, breeze } from './format.js';

const PHOTO = { west: -2700, east: 4500, north: -9000, south: 7400 }; // what it covers, in metres, as in tools/make_photo.py
const R = 4.6;                         // the compass, in rem
const SHORE = { onshore: 'onshore', offshore: 'offshore', cross: 'cross-shore' };
const LEFT = ['Wurtulla Beach', 'Currimundi Lake', 'Currimundi Beach', 'Dicky Beach', 'Moffat Beach']; // names that would rather sit to the left of their beach
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const { sin, cos, abs, min, max, PI } = Math, pen = document.createElement('canvas').getContext('2d');
const long = (text, size, weight) => { pen.font = `${weight} ${size * 10}px Barlow`; return pen.measureText(text).width / 10; }; // how wide words are, in rem

export function seaside(box, say) { // `say` gets the time of the clouds on show
  box.innerHTML = '<img src="photo.webp" alt="" decoding="async"><canvas class="swell"></canvas><canvas class="air"></canvas><canvas class="veil"></canvas><svg class="marks" role="img"></svg><div class="pins"></div>';
  const [photo, sea, air, veil, marks, pins] = box.children, button = box.parentElement.querySelector('.clouds'), water = swell(sea, () => pose());
  let s = {}, W = 0, H = 0, rem = 16, k = 1, left = 0, top = 0, rose = [0, 0], over = 0, low = 0, edge = 0, room = 0, turn = 0, moved = false, later;
  let cloudy = false, sky = null, view = null, facts = {};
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

  // Finds each name a clear spot: beside its beach, a little higher or lower, or right above or below. Off the pins, the compass, the other
  // names and the words around the map. In rem.
  let kept = {};
  function arrange(list) {
    const key = [button.offsetWidth, ...list.flatMap(({ n, say }) => [n, say])].join('|');
    if (kept.key === key) return kept.spots; // nothing has changed
    const sum = (l, f) => l.reduce((s, v) => s + f(v), 0);
    const hit = (a, b) => max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1])), [cx, cy] = rose.map(v => v / rem);
    room = button.offsetWidth; // for the cloud button, which grows once it's on
    const taken = [[cx - R, cy - R - .7, cx + R + .9, cy + 3.4], [cx - 3.4, cy + 3.4, cx + 3.4, cy + R + 1], [cx - 4.3, cy + R + 1, cx + 4.3, cy + R + 3.6], [(edge - room) / rem - 1.8, low - button.offsetHeight / rem - .4, W / rem, low], [0, 0, W / rem, over]];
    const options = list.map(({ b, n, say }) => {
      const x = X(b.x) / rem, y = Y(b.y) / rem, words = max(long(b.name, 1.05, 600), long(say, .95, 500)), more = 2.3 * max(0, n - 1), near = (n ? 1.6 : .8) + more, r = n ? 1.36 : .45, deep = say ? .2 : .75;
      const choice = (side, tx, ty, anchor, cost, named = side) => { // `side` is where the pins go, `named` the name, and `ty` its first line's foot
        const from = tx - words * { start: 0, middle: .5, end: 1 }[anchor], name = [from, ty - .85, from + words, ty + (say ? 1.3 : .25)], pin = [min(x, x + side * more) - r, y - r, max(x, x + side * more) + r, y + r];
        const off = max(0, .6 - from) + max(0, from + words + .6 - edge / rem) + max(0, name[3] - low);
        return { b, n, say, x, y, tx, ty, anchor, side, boxes: [name, pin], cost: cost + (named < 0 === LEFT.includes(b.name) ? 0 : .8) + 20 * off + 9 * sum(taken, t => hit(name, t)) };
      };
      return [1, -1].flatMap(side => [
        ...[0, -.85, .85].map(shift => choice(side, x + side * near, y + shift + (say ? -.12 : .32), side > 0 ? 'start' : 'end', abs(shift) / 2)),
        choice(side, x + side * more / 2, y - r - 1.35 + deep * .5, 'middle', .7), choice(side, x + side * more / 2, y + r + .95, 'middle', .75),
        ...n > 1 ? [0, -.85, .85].map(shift => choice(side, x - side * 1.6, y + shift + (say ? -.12 : .32), side < 0 ? 'start' : 'end', .4 + abs(shift) / 2, -side)) : [], // the name one way and the pins the other
      ]).sort((a, b) => a.cost - b.cost);
    }).sort((a, b) => b[0].cost - a[0].cost); // the hardest to place goes first
    const touch = (o, p) => 9 * sum(o.boxes, a => sum(p.boxes, b => hit(a, b))), clash = options.map((l, i) => options.map((m, j) => j <= i ? null : l.map(o => m.map(p => touch(o, p)))));
    const cost = (i, a, j, b) => i < j ? clash[i][j][a][b] : clash[j][i][b][a], meet = (i, j) => clash[min(i, j)][max(i, j)].some(l => l.some(v => v));
    // Only neighbours get in each other's way, so it finds the best mix for each cluster of names on its own.
    const clusters = options.reduce((all, _, i) => { const by = all.filter(g => g.some(j => meet(i, j))); return [...all.filter(g => !by.includes(g)), [...by.flat(), i]]; }, []), mix = [];
    for (const g of clusters) {
      let best = { cost: Infinity }, tries = 4000; // the first few hundred nearly always have it
      (function seek(n, chosen, sofar, left) { // `left` is what each choice would cost the names still to place, clashes and all
        if (!left.length) { best = { chosen, cost: sofar }; return; }
        const [here, ...later] = left;
        for (const k of here.map((_, k) => k).sort((a, b) => here[a] - here[b])) { // tries the likely ones first, and gives up on any mix that can't win
          if (tries-- < 0 && best.chosen) return;
          const now = sofar + here[k], next = later.map((l, j) => l.map((v, m) => v + cost(g[n], k, g[n + 1 + j], m)));
          if (now + sum(next, l => min(...l)) < best.cost - 1e-6) seek(n + 1, [...chosen, k], now, next);
        }
      })(0, [], 0, g.map(i => options[i].map(o => o.cost)));
      best.chosen.forEach((k, n) => { mix[g[n]] = options[g[n]][k]; });
    }
    // Then it eases them apart: any name with a roomier spot takes it.
    const close = (o, p) => { const [a, b, c, d] = o.boxes[0]; return .4 * hit([a, b - .5, c, d + .5], p.boxes[0]); };
    for (let n = 0; n < 4; n++) options.forEach((l, i) => {
      const price = o => o.cost + mix.reduce((s, p, j) => j === i ? s : s + touch(o, p) + close(o, p), 0);
      mix[i] = l.map(o => [price(o), o]).reduce((a, b) => b[0] < a[0] - 1e-6 ? b : a, [price(mix[i]), mix[i]])[1];
    });
    kept = { key, spots: mix };
    return mix;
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
    for (const p of s.pins ?? []) if (p.beach.x != null) busy.set(p.beach.name, [...(busy.get(p.beach.name) ?? []), p]);
    const fill = s.lake && (s.lake.on ? `filling until ${at12(s.lake.to)}` : `fills from ${at12(s.lake.from)}`), isle = s.bank && (s.bank.on ? `until ${at12(s.bank.to)}` : `from ${at12(s.bank.from)}`), dogs = s.walk && `dog walk ${s.walk.on ? `until ${at12(s.walk.to)}` : `from ${at12(s.walk.from)}`}`;
    const shore = b => b.lake ? fill ?? '' : b.bank ? isle ?? '' : b.dogs && dogs ? dogs : still || w.dir == null ? '' : SHORE[relation(w.dir, b.faces)], spots = arrange(BEACHES.map(b => ({ b, n: busy.get(b.name)?.length ?? 0, say: shore(b) })));
    marks.querySelector('.names').innerHTML = spots.map(({ b, n, say, x, y, tx, ty, anchor }) => `${n ? '' : `<circle class="spot" cx="${x * rem}" cy="${y * rem}" r="${.4 * rem}"/>`}<text x="${tx * rem}" y="${ty * rem}" text-anchor="${anchor}">${b.name}<tspan class="say" x="${tx * rem}" dy="1.1em">${say}</tspan></text>`).join('');
    marks.setAttribute('aria-label', `Satellite photo of Caloundra${cloudy ? ', with the last 40 minutes of cloud moving over it' : ''}.${w ? ` Wind ${speed(w.speed)} ${unit()} ${compass(w.dir)}, ${breeze(w.speed).toLowerCase()}.` : ''} ${BEACHES.map(b => `${b.name} ${shore(b)}`.trim()).join(', ')}.`);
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
    if (cloudy) sky.move(gone);
    if (!W || calm.matches) return;
    breath(gone / 1000, at);
    if (full) water.frame(at / 1000);
  }

  function resize() {
    W = box.clientWidth; H = box.clientHeight; rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!W || !H) return;
    // Fit the beaches, Wurtulla to Bribie, between the words the style sheet puts above and below them.
    const css = getComputedStyle(box), own = k => parseFloat(css.getPropertyValue(k)), notch = parseFloat(css.paddingLeft), brow = parseFloat(css.paddingTop) / rem, tall = H / rem, [first, last] = [-5750, 1780];
    over = own('--over') + brow; low = tall - own('--under') - .3; edge = W - parseFloat(css.paddingRight);
    k = rem / min(max((last - first) / max(low - over - 2.7, 8), 180), 7150 / (W / rem), 16300 / tall); // metres to one rem
    left = max(min(notch + 14.4 * rem - (714 - PHOTO.west) * k, 0), W - (PHOTO.east - PHOTO.west) * k);
    top = max(min((over + low) / 2 * rem - ((first + last) / 2 - PHOTO.north) * k, (brow + .36 * own('--over') + 1.2) * rem), H - (PHOTO.south - PHOTO.north) * k); // it can start a little way down, behind the words
    rose = [edge - (R + 1.25) * rem, (over + R + 1.2) * rem];
    const [x, y, w, h] = [left, top, (PHOTO.east - PHOTO.west) * k, (PHOTO.south - PHOTO.north) * k].map(v => `${v.toFixed(1)}px`);
    Object.assign(photo.style, { left: x, top: y, width: w, height: h });
    const dpr = Math.min(devicePixelRatio || 1, 2);
    water.fit({ W, H, left, top, width: (PHOTO.east - PHOTO.west) * k, height: (PHOTO.south - PHOTO.north) * k, rem, dpr });
    air.width = W * dpr; air.height = H * dpr; air.getContext('2d').scale(dpr, dpr);
    view = { W, H, x: X(0), y: Y(0), k, dpr }; sky?.fit(view);
    kept = {}; skeleton(); draw({});
  }

  /* ---------- Clouds ---------- */
  function cloud(yes) {
    cloudy = yes; box.classList.toggle('cloudy', yes);
    if (yes && !sky) { sky = clouds(veil, when => { say(when); if (abs(button.offsetWidth - room) > 3) draw({}); }); sky.know(facts); if (view) sky.fit(view); }
    sky?.turn(yes); draw({});
  }
  new ResizeObserver(resize).observe(box);
  resize(); Promise.all([500, 600].map(w => document.fonts.load(`${w} 16px Barlow`))).then(resize, () => {}); // names are measured, so do it again once their font arrives
  return { draw, move, cloud, refresh: soon => sky?.refresh(soon), know: f => { facts = f; sky?.know(f); }, tint: () => { gust = getComputedStyle(box).getPropertyValue('--gust') || '#fff'; } };
}
