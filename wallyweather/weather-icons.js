// The website's weather and reading icons. Each one moves by its own real number: the windsock lifts with the wind, the raindrop fills to the chance of rain, the waves roll at the swell's pace.
// They take what icons.js takes and, last, a few more true things when those are known. icons.js still draws the TV's, the widgets' and the watch's.
// All are on a 48 by 48 grid, lit from the upper right, and drawn by the page's one slow drum along with the activities in action.js.
import { play as activities } from './action.js';
import { calm } from './calm.js';
import { HOUR } from './format.js';
import { skyName } from './icons.js';
import { sunHeight, moonLook } from './model.js';
export { skyName, controlIcon, moonFace } from './icons.js';

const { sin, cos, min, max, abs, floor, round, hypot, sqrt, exp, PI } = Math, TAU = 2 * PI, rad = PI / 180;
const tidy = (v, n = 2) => +(+v).toFixed(n), clamp = (v, a = 0, b = 1) => min(max(v, a), b), lerp = (a, b, k) => a + (b - a) * k, ease = (v, a, b) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const swing = (t, every, late = 0) => sin(TAU * (t / every + late)), chance = n => { const v = sin(n * 127.1 + 311.7) * 43758.5453; return v - floor(v); };

/* ---------- Colours: on the page by day, on it by night, and over the photo ---------- */
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), ink = (a, k = 1) => `rgba(${a.map(round)},${tidy(k, 3)})`, WHITE = [255, 255, 255];
const hexes = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.map(hex) : v[0] === '#' ? hex(v) : v]));
const SUN = { sun: ['#ffd75e', '#ffa91c'], low: ['#ffb04d', '#f4662b'] };
const GROUNDS = {
  paper: hexes({ ...SUN, cloud: ['#d5e1e9', '#9db4c3'], far: ['#e2eaf0', '#bfcfda'], wet: ['#b7c7d2', '#7f97a8'], storm: ['#98a9b8', '#62778a'], moon: ['#fffdf4', '#e9e6dc'], ash: '#7085b0', dim: 1, rim: 1, halo: '#8b9ec6', star: '#8b9ec6', rain: '#2b8fd8', bolt: ['#ffd04a', '#ff9f0a'], sock: ['#f2662a', '#c94514'], band: ['#e4ecf0', '#a5bac6'], water: ['#3a9edb', '#1269a6'], well: '#d6e3ea', gleam: 1 }),
  night: hexes({ ...SUN, cloud: ['#bccad5', '#7c94a5'], far: ['#8598a7', '#50677a'], wet: ['#94a7b6', '#5d7689'], storm: ['#7b8d9d', '#46596b'], moon: ['#fff6dd', '#f0dcae'], ash: '#43597a', dim: .8, halo: '#f3ead0', star: '#dfe6f5', rain: '#55b0ea', bolt: ['#ffdc6b', '#ffb01f'], sock: ['#ff9a5c', '#ee6c2c'], band: ['#ffffff', '#d3dde3'], water: ['#7cc8f5', '#3a96d2'], well: '#213b4d', gleam: .5 }),
  photo: hexes({ ...SUN, cloud: ['#ffffff', '#c6dbe8'], far: ['#d3e6f1', '#93b5c8'], wet: ['#e3edf4', '#a3bccb'], storm: ['#c9d7e1', '#8299ab'], moon: ['#fffbf0', '#f4e6c0'], ash: '#5f83a3', dim: .75, halo: '#ffffff', star: '#ffffff', rain: '#8fd3ff', bolt: ['#ffdf70', '#ffb722'], sock: ['#ff8a4a', '#ec5a20'], band: ['#ffffff', '#cfdde6'], water: ['#a5e0ff', '#4fb0e8'], well: '#4a6b82', gleam: 1 }),
};
const down = (c, y0, y1, colours, k = 1) => { const g = c.createLinearGradient(0, y0, 0, y1); colours.forEach((a, i) => g.addColorStop(i / (colours.length - 1), ink(a, k))); return g; };
const disc = (c, x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const glow = (c, x, y, from, to, colour, k) => { const g = c.createRadialGradient(x, y, from, x, y, to); g.addColorStop(0, ink(colour, k)); g.addColorStop(.5, ink(colour, k * .32)); g.addColorStop(1, ink(colour, 0)); disc(c, x, y, to, g); };
const line = (c, pts, w, stroke) => { c.strokeStyle = stroke; c.lineWidth = w; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
const gap = (c, path, w) => { c.save(); c.globalCompositeOperation = 'destination-out'; c.lineWidth = 2 * w; c.stroke(path); c.restore(); }; // a clear edge round what's in front, whatever the page behind

/* ---------- Sun, moon and stars ---------- */
// The sun glows and breathes. Its rays reach further the higher it is, and it reddens near the sea.
function sun(c, x, y, r, t, g, { high = 60, rays } = {}) {
  const strong = ease(high, -2, 38), warm = 1 - ease(high, 3, 16), breath = swing(t, 7.3), [a, b] = [0, 1].map(i => mix(g.p.sun[i], g.p.low[i], warm)), wide = max(1.6 * r, min(2.3 * r, x, 48 - x, y)), from = 1.38 * r;
  glow(c, x, y, .8 * r, wide, b, .3 + .07 * breath);
  for (let i = 0; i < 8; i++) { const k = rays?.[i] ?? 1, d = i * PI / 4, to = r * (lerp(1.52, 1.84, strong) + .1 * (i % 2 ? breath : -breath)); if (k) line(c, [[x + sin(d) * from, y - cos(d) * from], [x + sin(d) * to, y - cos(d) * to]], lerp(.27, .22, g.fine) * r, ink(b, k)); }
  const q = c.createRadialGradient(x + .3 * r, y - .35 * r, .1 * r, x, y, 1.05 * r); q.addColorStop(0, ink(mix(a, [255, 246, 214], .5))); q.addColorStop(.55, ink(a)); q.addColorStop(1, ink(b)); disc(c, x, y, r, q);
}
// The moon's lit part, as it looks from here: `full` is how much is lit, and `tilt` which way the lit side leans, in degrees clockwise from the top. Its seas sit as they do from the south, mostly low.
const SEAS = [[.24, .5, .34], [.66, .2, .26], [-.27, .44, .22], [-.52, .1, .25], [.22, -.36, .2], [-.78, .3, .11]];
function moon(c, x, y, r, full, tilt, { moon: [a, b], ash, dim, rim }, fine) {
  if (rim) disc(c, x, y, r + rim, ink(ash));
  disc(c, x, y, r, ink(ash, dim)); c.save(); c.translate(x, y); c.rotate((tilt - 90) * rad); // now the lit side is to the right
  const k = 1 - 2 * clamp(full, .07, 1), q = c.createLinearGradient(-.3 * r, 0, r, 0), lit = new Path2D(); q.addColorStop(0, ink(b)); q.addColorStop(1, ink(a));
  lit.arc(0, 0, r, -PI / 2, PI / 2); lit.ellipse(0, 0, abs(k) * r, r, 0, PI / 2, -PI / 2, k > 0); c.fillStyle = q; c.fill(lit);
  if (fine > .15) { c.clip(lit); c.rotate((90 - tilt) * rad); for (const [u, v, w] of SEAS) disc(c, u * r, v * r, w * r, ink(mix(b, ash, .5), .34 * fine)); }
  c.restore();
}
const star = (c, x, y, r, k, colour) => { c.fillStyle = ink(colour, k); c.beginPath(); for (let i = 0; i < 8; i++) { const d = i * PI / 4, q = i % 2 ? .3 * r : r; c[i ? 'lineTo' : 'moveTo'](x + sin(d) * q, y - cos(d) * q); } c.fill(); };

/* ---------- Cloud and rain ---------- */
// A cloud is three puffs on a flat base, each swelling a little in its own time.
const PUFFS = [[-11.2, 6.8, 9.7], [-2.4, 10.4, 13.1, -3], [9.6, 8.4, 11.3]], FLOOR = 9.8, TOP = 13.4;
const puffs = (x, y, k, t, flip = 1) => PUFFS.map(([px, r, every, py], i) => { const s = r + .3 * swing(t, every, i * .37); return [x + flip * px * k, y + (py ?? FLOOR - s) * k, s * k]; });
function cloud(c, x, y, k, t, pair, g, { flip, edge, lit } = {}) {
  const list = puffs(x, y, k, t, flip), path = new Path2D(), foot = y + FLOOR * k, [a, [hx, hy, hs], b] = list; for (const [px, py, s] of list) { path.moveTo(px + s, py); path.arc(px, py, s, 0, TAU); } path.rect(min(a[0], b[0]), y - 2 * k, abs(a[0] - b[0]), foot - y + 2 * k);
  if (edge) gap(c, path, edge);
  c.fillStyle = down(c, y - TOP * k, foot, pair); c.fill(path);
  if (g.fine > .2) { c.save(); c.clip(path); glow(c, hx + .5 * hs, hy - .6 * hs, 0, 1.3 * hs, WHITE, .5 * g.fine * g.p.gleam); if (lit) glow(c, lit.x, lit.y, .2 * lit.r, 2 * lit.r, lit.colour, .5 * g.fine * lit.k); c.restore(); }
}
// Where the sun and the clouds go so that `cover` of its face is hidden: it sits just that far behind the near cloud. Or it's shut out, and a second cloud comes from behind. Then it's all centred, and kept above any rain.
const under = (x, y, k) => puffs(0, 0, k, 0).some(([px, py, s]) => hypot(x - px, y - py) < s) || abs(x) < 10.4 * k && y > -2 * k && y < FLOOR * k;
const hidden = (sx, sy, r, k) => { let n = 0, lost = 0; for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) if (hypot(i, j) < 7.5) { n++; lost += under(sx + i / 7.5 * r, sy + j / 7.5 * r, k); } return lost / n; };
const known = {}, scene = (cover, shut, wet) => known[[cover, shut, wet]] ??= (() => {
  const k = shut ? 1.02 : lerp(.6, 1.02, ease(cover, .18, .62)), r = lerp(9.8, 8.7, ease(cover, .2, .6)), far = shut ? [12.4, -11.4, .74] : [3, -3, .5];
  let a = 0, b = 40; for (let i = 0; i < 14; i++) { const d = (a + b) / 2; if (hidden(.68 * d, -.733 * d, r, k) > cover) a = d; else b = d; }
  const sx = .68 * a, sy = -.733 * a, [fx, fy, fr] = shut ? [far[0], far[1] + (18 - TOP) * far[2], 18 * far[2]] : [sx, sy, 2.04 * r], left = min(-18 * k, fx - fr), right = max(18 * k, fx + fr), top = min(-TOP * k, fy - fr), foot = FLOOR * k; // the frame round whichever shows
  const z = min(1, 46.4 / (right - left), (wet ? 30.4 : 46) / (foot - top)), y = wet ? .8 - top * z : 24 - (top + foot) / 2 * z, move = (px, py, s) => [24 + (px - (left + right) / 2) * z, y + py * z, s * z];
  const rays = [...Array(8)].map((_, i) => { let n = 0; for (let q = 1.36; q < 1.85; q += .08) n += !under(sx + sin(i * PI / 4) * q * r, sy - cos(i * PI / 4) * q * r, k * 1.05); return tidy(ease(n / 7, .3, .9)); }); // none left as a stub
  return [...move(sx, sy, r), ...move(0, 0, k), ...move(...far), ...rays];
})();
// From one sky to the next everything slides and fades: up to make room as rain comes, and the sun or moon back to the middle as the last cloud goes.
function place({ cover, shut, wet }) {
  const damp = ease(wet, .08, .92), gone = ease(shut, .08, .92), thin = ease(cover, 0, .2), c = tidy(max(cover, .2)); let all;
  for (const [a, b, k] of [[0, 0, (1 - gone) * (1 - damp)], [0, 1, (1 - gone) * damp], [1, 0, gone * (1 - damp)], [1, 1, gone * damp]]) if (k) { const s = scene(c, a, b); all = k === 1 ? s : s.map((v, i) => k * v + (all?.[i] ?? 0)); }
  const [x, y, r] = all; return { damp, gone, thin, orb: mix([24, 24, 10.8], [x, y, r], thin), moon: mix([22.5, 25.5, 13.2], [x, y, 1.14 * r], thin), near: all.slice(3, 6), far: all.slice(6, 9), rays: all.slice(9).map(k => lerp(1, k, thin)) };
}
// Rain falls as hard as it does outside: more of it, longer and faster, leaning with the wind. Each column has its own drop, out of step with the next, so there's never a clump or a hole.
const fall = mm => { const hard = clamp(Math.log2(1 + 4 * mm) / 6.3), long = lerp(2.2, 6.6, hard), rest = lerp(.3, .02, hard); return { hard, long, rest, pace: lerp(9, 27, hard) / (12.6 + long) / (1 + rest) }; };
function rain(c, { mm, lean }, damp, top, foot, g, from = 9.5, to = 35.5) {
  const { hard, long, rest, pace } = fall(mm), n = max(2, round(lerp(4.4, 9, hard) * lerp(.66, 1, g.fine) * (to - from) / 26)), w = lerp(2.8, lerp(1.75, 2.1, hard), g.fine), drop = foot - top;
  for (let i = 0; i < n; i++) {
    const back = i % 2 && hard > .2, turn = g.turn + from + (i * .618 + .13) % 1, u = turn % 1 * (1 + rest), x = lerp(from, to, (i + .5 + .5 * (chance(i + 31 * floor(turn)) - .5)) / n) + lean * drop * .5, y = top + u * (drop + long), a = max(top, y - long), b = min(foot, y), k = (back ? .66 : 1) * damp * ease(u, .02, .2);
    if (u < 1 && b - a > .3) line(c, [[x - lean * (a - top), a], [x - lean * (b - top), b]], w * (back ? .88 : 1), ink(g.p.rain, k * ease(b - a, .2, 1.4)));
    const s = (u - drop / (drop + long)) / pace / .3; if (g.fine > .5 && !back && s > 0 && s < 1) for (const d of [-1, 1]) disc(c, x - lean * drop + d * (.9 + 2.3 * s), foot - 2.6 * sin(PI * (.15 + .85 * s)), .68 * (1 - .6 * s), ink(g.p.rain, .85 * damp * (1 - s))); // a splash
  }
}
// Lightning is rare and soft: a double glow every eleven seconds or so.
const strike = t => { const n = floor(t / 11.3), s = t - n * 11.3 - 3 * chance(n), one = (from, long) => ease(s, from, from + .1) * (1 - ease(s, from + .1, from + long)); return max(one(1, .5), .7 * one(1.42, .9)); };
const BOLT = 'M26.6 25.5 18.2 37h5.1l-2.6 8.6L31.4 33h-5.6l3.3-7.5z', BANDS = [[13.5, 0, .95], [10.5, .4, .8], [12.5, .75, .6]];
function sky(c, t, o, g) {
  const { kind, day, high, full, tilt, mm } = o, { p } = g, fog = kind === 'fog', storm = kind === 'storm', { orb: [x, y, r], moon: [a, b, R], near, far, rays, damp, gone, thin } = place(o), edge = lerp(1.5, 1.1, g.fine), flash = storm && !g.still ? strike(t) : 0;
  c.globalAlpha = 1 - gone;
  if (gone < 1 && day) sun(c, x, y, r, t, g, { high, rays });
  else if (gone < 1) {
    glow(c, a, b, .8 * R, min(1.9 * R, a, 48 - a, b), p.halo, .18 * full * (1 + .25 * swing(t, 8.9))); moon(c, a, b, R, full, tilt, p, g.fine);
    for (const [u, v, s, late, k] of [[44, 5, 2.6, .2, thin], [38.5, 10, 4, 0, 1 - thin], [43, 22.5, 2.5, .37, 1 - thin], [29, 5, 2, .7, 1 - thin]]) if (k && (g.fine > .3 || s > 2.5)) star(c, u, v, s * lerp(1.25, 1, g.fine) * (.86 + .14 * swing(t, 5.7, late)), k * (.72 + .28 * swing(t, 5.7, late)), p.star);
  }
  if (!thin) return;
  const pair = (storm ? p.storm : damp ? p.cloud.map((q, i) => mix(q, p.wet[i], damp * ease(mm, .1, 4))) : p.cloud).map(q => mix(q, [255, 244, 214], .5 * flash)), [nx, ny, k] = fog ? [24, 15.4, 1.05] : near, foot = ny + FLOOR * k;
  c.globalAlpha = gone; if (gone && !fog) cloud(c, far[0] - .9 * swing(t, 31), far[1], far[2], t + 40, storm ? p.wet : p.far, g, { flip: -1, edge: gone < 1 && edge });
  c.globalAlpha = thin; cloud(c, nx + .8 * swing(t, 23), ny, k, t, pair, g, { edge, lit: gone < 1 && { x, y, r: 1.25 * r, k: 1 - gone, colour: day ? [255, 205, 96] : p.halo } });
  if (fog) BANDS.slice(g.fine > .3 ? 0 : 1).forEach(([half, late, a], i) => { // it melts into slow bands
    const q = 24 + 2.4 * swing(t, 17 + 5 * i, late), at = foot + 4.4 + i * 4.6, h = c.createLinearGradient(q - half, 0, q + half, 0), shade = mix(p.cloud[0], p.cloud[1], .8); for (const [u, v] of [[0, 0], [.22, a], [.78, a], [1, 0]]) h.addColorStop(u, ink(shade, v)); line(c, [[q - half, at], [q + half, at]], lerp(3.2, 2.7, g.fine), h);
  });
  else if (storm) {
    const q = new Path2D(BOLT); rain(c, o, damp, foot + 1.8, 45.4, g, 7, 18); rain(c, o, damp, foot + 1.8, 45.4, g, 29.5, 38);
    if (flash) glow(c, 25, 34, 1, 15, p.bolt[0], .5 * flash); gap(c, q, edge); c.fillStyle = down(c, 26, 45, p.bolt.map(v => mix(v, [255, 255, 240], .6 * flash))); c.fill(q);
  } else if (damp) rain(c, o, damp, foot + 1.8, 45.4, g);
}

/* ---------- Instruments ---------- */
// A windsock has five bands, three knots each. Its ring holds the first open, the rest fill from there, and it's straight out at 15. It ripples faster in more wind, and lifts and sags between the usual wind and the gusts.
const N = 20, LONG = 33.5;
function sock(c, t, { knots, gust, flip }, g) {
  const puff = g.still ? 0 : (.5 + .5 * sin(t * .62 + 1.7 * sin(t * .23))) * (.6 + .4 * sin(t * .41 + 2)), k = lerp(knots, max(knots, gust), .75 * puff), flap = lerp(1.6, 7.5, ease(k, 1, 6)) * lerp(1, .5, ease(k, 7, 20)), start = max(k / 15 - .1, .15), bend = lerp(.3, .56, ease(k, 2, 8)), hang = 86 * (1 - ease(k, 3, 17)), fat = lerp(1.14, 1, g.fine), pts = [[11.5, 12.5]], ways = [], wide = [];
  if (flip) { c.translate(48, 0); c.scale(-1, 1); }
  line(c, [[8, 4.5], [8, 45]], lerp(3, 2.5, g.fine), g.ink);
  for (let i = 0; i <= N; i++) {
    const s = i / N, limp = ease(s, start, start + bend), d = (hang * limp + 2.5 * (1 - ease(k, 0, 15)) + flap * ease(s, .16, .7) * (sin(TAU * (g.turn - 1.1 * s)) + .4 * sin(TAU * (1.62 * g.turn + .3 - 1.8 * s)))) * rad, [x, y] = pts[i];
    ways.push(d); wide.push(fat * lerp(6.9, 3.7, s) * lerp(1, .74, limp * ease(hang, 10, 60))); pts.push([x + cos(d) * LONG / N, y + sin(d) * LONG / N]);
  }
  const side = (i, q) => { const d = (ways[i] + ways[max(i - 1, 0)]) / 2, [a, b] = pts[i]; return [a + sin(d) * wide[i] * q, b - cos(d) * wide[i] * q]; }, bow = i => [pts[i][0] + cos(ways[i]) * .5 * wide[i], pts[i][1] + sin(ways[i]) * .5 * wide[i]];
  for (let b = 4; b >= 0; b--) { // from the tail up, each tucked under the next, so no seam shows
    const from = b * N / 5 - (b ? 1 : 0), to = (b + 1) * N / 5, [hi, lo] = b % 2 ? g.p.band : g.p.sock, tube = c.createLinearGradient(...side(from + 2, 1), ...side(from + 2, -1)); tube.addColorStop(.3, ink(hi)); tube.addColorStop(1, ink(lo));
    c.fillStyle = tube; c.beginPath(); for (let i = from; i <= to; i++) c[i > from ? 'lineTo' : 'moveTo'](...side(i, 1)); c.quadraticCurveTo(...bow(to), ...side(to, -1)); for (let i = to - 1; i >= from; i--) c.lineTo(...side(i, -1)); c.quadraticCurveTo(...bow(from), ...side(from, 1)); c.fill();
  }
  c.fillStyle = ink(mix(g.p.sock[1], [60, 16, 0], .35)); c.beginPath(); c.ellipse(11.5, 12.5, 1.9, 6.9 * fat, 0, 0, TAU); c.fill(); if (g.fine > .3) for (const d of [-1, 1]) line(c, [[8, 12.5 + 4 * d], [11.5, 12.5 + 6.3 * d]], 1.3, g.ink); // its ring
}
// The tide, as a round window on the sea. The water sits where it is between low and high, and the arrow points the way it's running, longest when it runs hardest. Its head keeps clear of the waterline.
function tide(c, t, { full, rising }, g) {
  const y = lerp(40.5, 8.5, full), run = sqrt(max(0, 4 * full * (1 - full))), lap = lerp(1.1, .9, g.fine), sea = (y, late) => { c.beginPath(); c.moveTo(2, 48); for (let x = 2; x <= 46; x += 2) c.lineTo(x, y + lap * (swing(t, 5.3, x / 21 + late) + .5 * swing(t, 3.7, -x / 13))); c.lineTo(46, 48); c.closePath(); };
  c.save(); c.beginPath(); c.arc(24, 24, 21, 0, TAU); c.clip(); c.fillStyle = ink(g.p.well); c.fillRect(0, 0, 48, 48); sea(y - 1.3, .4); c.fillStyle = ink(g.p.water[0], .45); c.fill(); sea(y, 0); c.fillStyle = down(c, y, max(y + 16, 45), g.p.water); c.fill();
  const q = rising ? -1 : 1, long = lerp(5.5, 11, run), head = lerp(5.4, 7, run), w = lerp(4.6, 3.8, g.fine), off = 24 + q * (long - .5 * head) - y, clear = .5 * (head + w) + 2.2, mid = 24 + 1.1 * swing(t, 3.9) + (abs(off) < clear ? Math.tanh(off / .6) * clear - off : 0);
  const arrow = colour => { line(c, [[24, mid - q * long], [24, mid + q * long]], w, colour); line(c, [[24 - head, mid + q * (long - head)], [24, mid + q * long], [24 + head, mid + q * (long - head)]], w, colour); };
  arrow(ink(g.p.water[1])); sea(y, 0); c.clip(); arrow('#fff'); c.restore();
}
// Three swells rolling in. They stand as high as the real ones, as far apart as their period puts them, and one passes each time a real one would.
const ROWS = [[13.5, .55, 2.4, .31, .74], [25.3, .78, 2.8, .67, .87], [38, 1, 3.2, 0, 1]];
function waves(c, t, { h, period }, g) {
  const a = clamp(1.5 + 2.6 * h, 1.8, 7.6), L = clamp(2.3 * period, 10, 36), colours = [mix(g.p.water[0], WHITE, .12), mix(g.p.water[1], g.p.water[0], .25)];
  for (const [y, k, w, late, size] of ROWS) {
    const top = [], foot = []; for (let x = 2.5; x <= 45.5; x += 1) { const d = TAU * (x / L + g.turn * (.8 + .2 * size) + late), v = (cos(d) + .2 * cos(2 * d) + .8) / 2, end = ease(min(x - 2.5, 45.5 - x), 0, 9), thick = w * lerp(1.12, 1, g.fine) * sqrt(end); top.push([x, y - a * size * v * end - thick]); foot.push([x, y - a * size * v * end * .5 + thick * .6]); }
    c.beginPath(); [...top, ...foot.reverse()].forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); c.closePath(); c.fillStyle = down(c, y - a * size - w, y + w, colours, k); c.fill();
  }
}
// The thermometer stands at the temperature, and takes its colour.
const HEAT = [[5, '#3c8fe6'], [14, '#2fb0c0'], [18, '#7fc46a'], [22, '#f2b632'], [27, '#f58428'], [33, '#e5484d'], [41, '#b0203c']].map(([at, v]) => [at, hex(v)]), heat = v => { const i = HEAT.findIndex(([at]) => v <= at), a = HEAT[i - 1], b = HEAT[i]; return i < 0 ? HEAT.at(-1)[1] : a ? mix(a[1], b[1], (v - a[0]) / (b[0] - a[0])) : b[1]; };
const GLASS = 'M16.9 11.2a7.1 7.1 0 0 1 14.2 0v15.6a10.9 10.9 0 1 1-14.2 0z', DROP = 'M24 4.5c6.2 8 13 16 13 24.3a13 13 0 0 1-26 0c0-8.3 6.8-16.3 13-24.3z';
function thermo(c, t, { temp }, g) {
  const colour = ink(heat(temp)), y = lerp(31, 9, clamp((temp - 5) / 35)) + .25 * swing(t, 9);
  c.fillStyle = ink(g.p.well); c.fill(new Path2D(GLASS)); line(c, [[24, y], [24, 34]], 6, colour); disc(c, 24, 35.2, 7, colour); glow(c, 26.4, 32.6, .6, 4, WHITE, .5);
  if (g.fine > .3) for (const v of [13, 18.5, 24]) line(c, [[35.5, v], [38.5, v]], 1.7, ink(g.p.cloud[1], g.fine));
}
// The raindrop fills to the chance of rain.
function drop(c, t, { full }, g) {
  const q = new Path2D(DROP), y = lerp(42, 5, full), lap = full > .97 ? 0 : .8;
  c.save(); c.clip(q); c.fillStyle = ink(g.p.rain, g.p.gleam < 1 ? .4 : .27); c.fillRect(0, 0, 48, 48); c.beginPath(); c.moveTo(8, 48); if (full > .01) for (let x = 8; x <= 40; x += 2) c.lineTo(x, y + lap * (swing(t, 4.3, x / 25) + .4 * swing(t, 2.9, -x / 15))); c.lineTo(40, 48); c.fillStyle = down(c, 4, 42, [mix(g.p.rain, WHITE, .22), g.p.rain]); c.fill();
  if (g.fine > .3) { c.strokeStyle = ink(WHITE, .5 * g.fine * g.p.gleam); c.lineWidth = 1.7; c.beginPath(); c.arc(24, 29, 8.9, -.9, .25); c.stroke(); } c.restore();
}
// The UV's rays grow with its number, from buds when it's sweet to licks of flame when it's roasty.
function uv(c, t, { n, colour, on }, g) {
  const heat = clamp(n / 11), breath = swing(t, lerp(6.7, 3.1, heat)), R = lerp(13.9, 12.6, heat); glow(c, 24, 24, 12, 24, colour, lerp(.1, .34, heat) + .05 * breath);
  for (let i = 0; i < 12; i++) { const d = i * PI / 6, from = R + 3.6, to = from + lerp(.2, i % 2 ? 4.4 : 7, heat) + lerp(.2, .7, heat) * (i % 2 ? breath : -breath); line(c, [[24 + sin(d) * from, 24 - cos(d) * from], [24 + sin(d) * to, 24 - cos(d) * to]], 2.9, ink(colour)); }
  disc(c, 24, 24, R, ink(colour)); c.fillStyle = on; c.font = '600 13px Barlow, sans-serif'; c.textAlign = 'center'; c.fillText('UV', 24, 28.6);
}

/* ---------- Sun and moon at the sea ---------- */
// Sunrise is a pale morning and sunset a red dusk, as bright or as dull as that day's should be. The moon does the same by night, in its own phase. Golden hour is a pale low sun, and blue hour the glow it leaves.
const SHORE = Object.fromEntries(Object.entries({
  sunrise: { air: ['#86c3ec', '#cbe6f6', '#ffe4ae'], dull: ['#a9bbc8', '#c7d2d9', '#dcdfdc'], sea: ['#3a9fd6', '#1470ad'], path: '#fff0c2', orb: ['#ffd257', '#ffa51c'] }, sunset: { air: ['#3a2a66', '#a5427a', '#ff9a4a'], dull: ['#4b4e69', '#7c7189', '#bd9a8c'], sea: ['#7a3a70', '#2c1f4d'], path: '#ffb46a', orb: ['#ff9340', '#f6472f'] },
  moonrise: { air: ['#1b2c68', '#3454a2', '#7e9bd8'], sea: ['#27509a', '#142c60'], path: '#dfe8ff', moon: ['#fff8e2', '#efe0b4'] }, moonset: { air: ['#060b20', '#131b44', '#2c3470'], sea: ['#1b2354', '#090f2a'], path: '#f0dcae', moon: ['#fff8e2', '#eccb8a'] },
  Golden: { air: ['#ffc66a', '#ffad4d', '#ffdf9a'], dull: ['#cdb89a', '#d3b993', '#e2d2b2'], sea: ['#e08a3c', '#8a4a3c'], path: '#fff0c6', orb: ['#fffbe8', '#ffe9ae'] }, Blue: { air: ['#12245c', '#2f59b4', '#f0a58e'], dull: ['#24304f', '#4a5f8c', '#a99fa6'], sea: ['#2b4c9a', '#0e1f4e'], path: '#9fbcf5' },
}).map(([k, v]) => [k, hexes(v)])), BRIGHT = { Poor: .1, Fair: .55, Good: .85, Great: 1 }, STARS = [[11.5, 16, 1.2, 0], [36.5, 12.5, 1.4, .4], [18, 8.5, .9, .7], [39, 22, .9, .2]], HIGH = [[15, 12.5, 8, 0], [33, 9, 6.5, .4], [35, 17, 5, .7]];
function horizon(c, t, { name, full, tilt, good }, g) {
  const q = SHORE[name], S = 33, up = name.endsWith('rise'), r = q.moon ? 8.2 : 8.8, s = t % 30, hold = g.still || name === 'Golden', go = hold ? 1 : ease(s, .4, 11), k = hold ? 1 : ease(s, 0, 1.2) * (1 - ease(s, 28.8, 30)); // ten seconds to rise or set, then it stays a while
  const y = name === 'Golden' ? 25 + .6 * swing(t, 12) : up ? lerp(S + .35 * r, q.moon ? 20 : 22, go) : lerp(q.moon ? 18 : 20, S - 1.5, go), air = q.dull ? q.air.map((v, i) => mix(q.dull[i], v, good)) : q.air;
  c.save(); c.beginPath(); c.arc(24, 24, 21, 0, TAU); c.clip(); c.fillStyle = down(c, 3, S, air); c.fillRect(0, 0, 48, 48);
  if (!q.orb) for (const [a, b, z, late] of STARS) disc(c, a, b, z, ink(WHITE, .7 + .3 * swing(t, 5.1, late)));
  if (good > .8 && q.orb) for (const [a, b, w, late] of HIGH) { const x = a + swing(t, 29, late); line(c, [[x - w, b], [x + w, b]], 1.9, ink(mix(q.air[2], name === 'sunrise' ? [255, 150, 130] : [255, 120, 110], .55), .6 * ease(good, .7, 1))); } // high cloud, lit from below
  if (q.orb || q.moon) { glow(c, 24, y, .7 * r, 2.4 * r, q.moon?.[0] ?? q.orb[0], (q.moon ? .3 * full : lerp(.25, .6, good)) * k); c.globalAlpha = k; if (q.moon) moon(c, 24, y, r, full, tilt, { moon: q.moon, ash: mix(q.air[1], WHITE, .12), dim: 1 }, g.fine); else disc(c, 24, y, r, down(c, y - r, y + r, q.orb)); c.globalAlpha = 1; }
  c.fillStyle = down(c, S, 46, q.sea); c.fillRect(0, S, 48, 15);
  const shine = q.orb || q.moon ? k * ease(S + r - y, 0, r) : .5; [7.4, 5.2, 6, 3.6].forEach((w, i) => { const half = w * (1 + .14 * swing(t, 3.1, i * .31)) / 2 + 1.4, x = 24 + .7 * swing(t, 4.1, i * .4) + [0, 1.2, -1, .4][i], at = S + 2.2 + i * 2.9; line(c, [[x - half, at], [x + half, at]], 1.25, ink(q.path, shine * (.85 - .14 * i))); }); // its light on the water
  c.restore();
}

/* ---------- On the page ---------- */
const DRAW = { sky, sock, tide, waves, thermo, drop, uv, horizon };
const PACE = { sky: o => o.wet ? fall(o.mm).pace : 0, sock: o => lerp(.2, 2.6, clamp(o.knots / 30)), waves: o => 1 / o.period }; // turns a second, for what speeds up and slows down
// Draws one at `t` seconds, `size` across on the page, onto a context that's already on the 48 grid. `ground` is paper, night or photo.
export function draw(c, name, o, t, { size = 48, ground, colour = '#46606f', still = false, turn = t * (PACE[name]?.(o) ?? 0) } = {}) {
  c.save(); c.lineCap = c.lineJoin = 'round'; DRAW[name](c, t, o, { p: GROUNDS[ground] ?? GROUNDS.paper, ink: colour, fine: ease(size, 22, 50), still, turn }); c.restore();
}
const icon = (name, o, cls = '', label) => `<canvas class="icon${cls && ` ${cls}`}" data-icon="${name}" data-as='${JSON.stringify(o)}' ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}></canvas>`;
// Each kind of sky: the least and most of the sun it can hide, so the picture never argues with the word beside it, then the usual cover and rain.
const KINDS = [[0, 'dry', 0, 0, 0], [1, 'dry', .2, .45, .3], [2, 'dry', .45, .78, .6], [3, 'dry', .78, 1, 1], [48, 'fog', 1, 1, 1], [57, 'rain', 1, 1, 1, .3], [67, 'rain', 1, 1, 1, 3], [77, 'rain', 1, 1, 1, 2], [82, 'shower', .45, .85, .65, 2], [86, 'rain', 1, 1, 1, 2], [99, 'storm', 1, 1, 1, 6]];
// What it's like outside at `t`, for weatherIcon: the sun's height, the moon, and an hour of the forecast or a few of them together.
export function outside(t, ...hours) {
  const l = hours.filter(h => h?.cloud != null), wet = l.filter(h => h.mm >= .1), mean = (l, k) => l.length ? l.reduce((sum, h) => sum + (h[k] ?? 0), 0) / l.length : undefined;
  return { cloud: mean(l, 'cloud'), mm: mean(wet, 'mm'), speed: mean(l, 'speed'), dir: l[0]?.dir, high: sunHeight(t), moon: moonLook(t) };
}
export function weatherIcon(code, day = true, cls = '', { cloud, mm, speed = 0, dir = 90, high = 60, moon: m } = {}) {
  const [, kind, lo, hi, cover, usual] = KINDS.find(k => code <= k[0]) ?? KINDS[3], lean = .62 * (1 - exp(-speed / 14)) * (dir % 360 > 180 ? -1 : 1);
  const over = cloud == null ? cover : clamp(cloud / 100, lo, hi);
  return icon('sky', { kind, day, cover: tidy(min(over, .86)), shut: over > .88 ? 1 : 0, wet: usual ? 1 : 0, ...usual && { mm: tidy(max(mm ?? usual, .2), 1) }, lean: tidy(lean), ...day ? { high: round(high) } : { full: tidy(m?.full ?? .3), tilt: round(m?.tilt ?? -108) } }, cls, skyName(code));
}
// A whole day's icon goes by the same hours as its words: 6 am to 6 pm or what's left of it, then the evening. Rain on a day that isn't cloudy lets the sun through.
export function dayIcon({ start, words: { code, late, night } }, hours, now) {
  const from = start + (late ? 17 : 6) * HOUR, all = hours.filter(h => h.t >= from && h.t < start + (late ? 24 : 18) * HOUR), left = all.filter(h => h.t > now - HOUR / 2), sky = outside(night ? now : start + 12 * HOUR, ...left.length > 1 ? left : all);
  return weatherIcon(code === 63 && sky.cloud < 78 ? 80 : code, !night, '', sky);
}
export const sockIcon = (knots, { gust, dir } = {}) => icon('sock', { knots: tidy(knots ?? 0, 1), gust: tidy(gust ?? 1.25 * (knots ?? 0), 1), flip: dir % 360 > 0 && dir % 360 < 180 });
export const tideIcon = (full, rising) => icon('tide', { full: tidy(clamp(full)), rising: !!rising });
export const waveIcon = sea => icon('waves', { h: tidy(sea?.h ?? .8, 1), period: max(round(sea?.period ?? 8), 3) });
export const thermoIcon = temp => icon('thermo', { temp: tidy(temp ?? 20, 1) });
export const dropIcon = (full = 1) => icon('drop', { full: tidy(clamp(full)) });
const UV = { none: ['#6d8796', '#fff', 0], sweet: ['#2e8534', '#fff', 1], toasty: ['#f7981f', '#331700', 5], roasty: ['#dc2f38', '#fff', 11] };
export const uvIcon = (band, n) => icon('uv', { n: tidy(n ?? UV[band][2], 1), colour: hex(UV[band][0]), on: UV[band][1] });
// `at` is when it is, for the moon as it will look then, and `rating` how good it should be.
export const horizonIcon = (name, age = .5, own, { at, rating } = {}) => {
  const { full, tilt } = at == null ? { full: (1 - cos(age * TAU)) / 2, tilt: age < .5 ? -108 : 72 } : moonLook(at);
  return icon('horizon', { name, good: BRIGHT[rating] ?? .8, ...name.startsWith('moon') && { full: tidy(full), tilt: round(tilt) } });
};
export const glowIcon = (name, rating) => icon('horizon', { name, good: BRIGHT[rating] ?? .8 });

// An icon drawn again carries on from what it last showed there, and glides to its new number. The first time, it rises to it.
const boxes = document.getElementsByClassName('icon'), kept = new Map(), FIRST = { full: 0, knots: 0, gust: 0, h: .2, n: 0 }, RISES = ['tide', 'drop', 'sock', 'waves', 'uv'];
function state(box, name) {
  const home = box.closest('[id]'), key = `${home?.id} ${name} ${[...(home ?? document).querySelectorAll(`[data-icon="${name}"]`)].indexOf(box)}`, late = [...key].reduce((n, v) => (n * 31 + v.charCodeAt()) % 9973, 7) % 600 / 10;
  if (!kept.has(key)) kept.set(key, { late, turn: late, o: { ...box.as, ...RISES.includes(name) && Object.fromEntries(Object.entries(FIRST).filter(([k]) => k in box.as)) } });
  return kept.get(key);
}
export function play(now, fresh, front) { // as in action.js, which draws the activities
  activities(now, fresh, front);
  const dpr = min(devicePixelRatio || 1, 3), off = calm.matches, { theme } = document.documentElement.dataset;
  for (const box of boxes) {
    const name = box.dataset.icon; if (!name || box.look && (fresh || front && !front.contains(box) || box.due > now && box.due < now + 400)) continue;
    let a = box.at; if (!box.look && !box.clientWidth) continue; if (!a || !box.look || a.theme !== theme || abs(now - a.read) > 300) { // where it is and how it should look, three times a second
      const { left, right, top, bottom, width } = box.getBoundingClientRect(), css = getComputedStyle(box), ground = css.getPropertyValue('--ground').trim(), still = off || box.classList.contains('still') || name === 'drop' && width < 24, size = round(width * dpr);
      a = box.at = { theme, read: now, width, size, ground, colour: css.color, still, far: right < 0 || left > innerWidth || bottom < 0 || top > innerHeight, look: `${size} ${ground} ${css.color} ${still} ${name === 'uv' && document.fonts?.check('600 13px Barlow')}` };
    }
    const { size, still } = a; if (!size || box.look === a.look && (a.far || still)) { box.due = now + 300; continue; }
    box.look = a.look; box.as ??= JSON.parse(box.dataset.as); const s = box.state ??= state(box, name), gone = clamp(now - (s.then ?? now), 0, 200) / 1000; let busy = false; s.then = now;
    for (const [k, v] of Object.entries(box.as)) { const d = v - s.o[k]; if (still || typeof v !== 'number' || !(abs(d) > .004 * (1 + abs(v)))) s.o[k] = v; else { s.o[k] += d * (1 - exp(-gone / .45)); busy = true; } }
    s.turn += gone * (PACE[name]?.(s.o) ?? 0); box.due = now + (busy || s.o.wet || name === 'sock' ? 0 : name === 'waves' || name === 'horizon' ? 55 : 90);
    if (box.width !== size) box.width = box.height = size;
    const c = box.getContext('2d'); c.setTransform(size / 48, 0, 0, size / 48, 0, 0); c.clearRect(0, 0, 48, 48);
    draw(c, name, s.o, still ? 3.3 : now / 1000 + s.late, { size: a.width, ground: a.ground, colour: a.colour, still, turn: still ? name !== 'sky' && .2 : s.turn }); // the moments that make the best stills
  }
}
