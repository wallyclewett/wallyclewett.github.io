// The Wally Weather launch film. Everything is a function of time, so any frame can be drawn on its own.
// The day is real: the forecast the app had at 5 am on Tuesday 29 December 2026 (day.json), painted by the app's own sums (sky.js), with its own figures (cast.js).
import { figures, LINE, surface, back, C, chop, ease, chance, TAU } from './cast.js';
import { light, mix, css, hash } from '/wallyweather/sky.js';
import { STAR } from '/wallyweather/stars.js';

export const NAME = 'Wally Weather'; // the name on the last card. The screens inside the film show the app's own
export const W = 1920, H = 1080, FPS = 60, B = .75; // seconds to a beat: 80 a minute
const { sin, cos, min, max, floor, abs, PI, exp, hypot, atan2 } = Math, clamp = (v, a = 0, b = 1) => min(max(v, a), b), lerp = (a, b, u) => a + (b - a) * u;
const out3 = u => 1 - (1 - clamp(u)) ** 3, io3 = u => { u = clamp(u); return u < .5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2; };
const NAVY = '#0a2233', PPH = 560, CPH = 448, WORDS = 935, NOTE = 1010;

/* ---------- The day ---------- */
let day, sky, clear, cloud, page, mark, art = {};
const at = h => { const u = clamp((day.t0 + h * 3600 - day.from) / day.step, 0, day.rows.length - 1.001), i = floor(u), f = u - i, a = day.rows[i], b = day.rows[i + 1]; return k => { const n = day.keys.indexOf(k); return a[n] == null ? b[n] : b[n] == null ? a[n] : lerp(a[n], b[n], f); }; };
const level = h => H - (2.4 + (at(h)('tide') - day.low) / (day.high - day.low) * 2.6) * sky.R; // the height of the sea at an hour, exactly as the app's graph has it
const seaInk = h => { const c = light(at(h)('sun'))[5]; return mix(c, mix(c, [84, 112, 128], .5), clamp((at(h)('cloud') ?? 0) / 100) ** 2); };

/* ---------- Where the camera is ---------- */
// A smooth path through [time, value, speed] keys.
const path = keys => t => { if (t <= keys[0][0]) return keys[0][1]; const n = keys.length; if (t >= keys[n - 1][0]) return keys[n - 1][1]; let i = 1; while (t > keys[i][0]) i++; const [a, b] = [keys[i - 1], keys[i]], h = b[0] - a[0], u = (t - a[0]) / h, v = u * u, w = v * u; return (2 * w - 3 * v + 1) * a[1] + (w - 2 * v + u) * h * (a[2] ?? 0) + (3 * v - 2 * w) * b[1] + (w - v) * h * (b[2] ?? 0); };
export const cam = path([[0, 4.24, .62], [1.75, 5, .02], [2.75, 5.03, .04], [4.2, 5.62, .05], [5.8, 5.71, .06], [7.0, 7.46, .07], [8.1, 7.55, .07], [9.25, 9.2, .08], [10.35, 9.3, .08], [11.6, 11.73, .02], [12.95, 11.76, .01], [14.2, 13.95, .08], [15.7, 14.08, .1], [17.15, 18.5, .05], [18.2, 18.58, .06], [19.5, 20.44, .05], [21, 20.5, 0]]);
const clockAt = path([[0, 4.24, .62], [1.75, 5], [2.75, 5], [4.2, 5 + 40 / 60], [5.8, 5 + 40 / 60], [7.0, 7.5], [8.1, 7.5], [9.25, 9.25], [10.35, 9.25], [11.6, 11.75], [12.95, 11.75], [14.2, 14], [15.7, 14], [17.15, 18 + 35 / 60], [18.2, 18 + 35 / 60], [19.5, 20.5], [21, 20.5]]);
const zoom = path([[0, 1.06], [2.6, 1], [4.3, 1.12, .02], [5.8, 1.15, .02], [7.1, 1.24, .02], [8.1, 1.26, .01], [9.4, .9], [10.4, .91, .01], [11.7, 1.06], [12.9, 1.07], [14.2, 1.04, .02], [15.7, 1.07], [17.2, 1.02, .02], [18.2, 1.05], [19.6, 1], [21, 1]]);
const level0 = t => { const y = level(cam(t)); return lerp(y, 700, .55 * (1 - ease(19, 20.6, t))); }; // the camera rides part of the way up and down with the tide

/* ---------- Who's on the water, and when ---------- */
const X = (h, t) => 960 + (h - cam(t)) * PPH * zoom(t);
const pass = (h, t, come, go) => { const d = h - cam(t); return 960 + d * (d > 0 ? come : go) * PPH * zoom(t); }; // the figures are nearer to us than the sky is, so they come and go faster than it does

/* ---------- The second half: where the app's page is ---------- */
// The page is 1920 by 1080. Its graph of the day starts at L, T and is this wide an hour and this high.
const PAGE = { L: 546.83, T: 407.75, high: 170.31, hour: 2746 / 48 }, P0 = H / PAGE.high, OUT = 21, FULL = 23.3, BACK_OFF = 24, SET = 27, RUN_ON = 27.75, NIGHT = 31.5, CURL = 33, END = 36;
const SCREEN = { x: 461, y: 88, w: 998 }, DESK = { x: 62, y: 352, w: 560 }; // the monitor's screen on its own, then beside the others
const pageAt = t => { // the page's size on the film, and its corner
  if (t < BACK_OFF) { const u = io2((t - OUT) / (FULL - OUT)), k = Math.exp(lerp(Math.log(P0), Math.log(1.035), u)), slow = lerp(1.035, 1, ease(FULL - .3, BACK_OFF, t)) / 1.035, P = k * lerp(1, slow, ease(FULL - .3, FULL, t)), F = [(960 - P0 * (PAGE.L + 20.5 * PAGE.hour)) / (1 - P0), -P0 * PAGE.T / (1 - P0)]; return { P, x: F[0] * (1 - P), y: F[1] * (1 - P) }; }
  const to = (a, b, u) => ({ P: Math.exp(lerp(Math.log(a.P), Math.log(b.P), u)), x: 0, y: 0, u }), full = { P: 1, x: 0, y: 0 }, one = { P: SCREEN.w / W, x: SCREEN.x, y: SCREEN.y }, two = { P: DESK.w / W, x: DESK.x, y: DESK.y };
  const go = (a, b, u) => { const q = to(a, b, u), f = (a.P - q.P) / (a.P - b.P || 1); return { P: q.P, x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f) }; };
  return t < SET ? go(full, one, io2((t - BACK_OFF) / 1.3)) : go(one, two, io2((t - SET) / 1.05)); };
const io2 = u => { u = clamp(u); return u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2; };
const dayRun = path([[RUN_ON - .2, 5], [RUN_ON + .5, 6.6, 4.4], [NIGHT - .75, 18.9, 3.4], [NIGHT + .3, 20.6, .5], [END, 21.6, .15]]);
const looks = { // what the camera sees: `now` is the hour at `cx`, `pph` the pixels to an hour, `v` the zoom up and down, and the line at that hour is at `y0`
  first: t => { const now = cam(t); return { now, pph: PPH * zoom(t), v: zoom(t), cx: 960, line: level(now), y0: level0(t), sun: null, cast: true }; },
  inside: t => { const { P, x, y } = pageAt(t), s = lerp(PPH / (P0 * PAGE.hour), 1, ease(OUT - .1, OUT + .75, t)), now = ((960 - x) / P - PAGE.L) / PAGE.hour, v = P / P0, line = level(now); return { now, pph: P * PAGE.hour * s, v, cx: 960, line, y0: y + P * PAGE.T + line * v, sun: 5, stand: true, far: ease(OUT - .1, OUT + .9, t), clip: [x + P * PAGE.L, y + P * PAGE.T, P * (W - PAGE.L) + 4, P * PAGE.high] }; },
  outside: t => { const now = dayRun(t), q = pageAt(t), far = lerp(1.55, 1, io2((t - BACK_OFF) / 1.3)), v = lerp(far, .95, io2((t - SET) / 1.05)), line = level(now), rest = t < SET ? q.y + (722 - SCREEN.y) / (SCREEN.w / W) * q.P : 722; return { now, pph: PPH * v, v, cx: 960, line, rest, y0: rest + .16 * (line - level(5)), sun: null, arc: lerp(.6, .9, ease(SET, RUN_ON + .5, t)), devices: true }; },
};
const cast = [
  { name: 'surf', on: [2.3, 7.8], size: 10.6, mid: 26, x: t => t < 5.8 ? lerp(-620, 985, out3((t - 2.45) / 1.75) * .97 + .03 * clamp((t - 2.45) / 3.35)) : 985 - (cam(t) - cam(5.8)) * PPH * zoom(t) * 1.4 },
  { name: 'swim', on: [5, 10], size: 10.4, mid: 15, x: t => pass(7.5, t, 1.36, 2) + (t - 7.5) * 26 },
  { name: 'paddle', on: [7.5, 12.2], size: 7.4, mid: 24, x: t => pass(9.25, t, 1.26, 1.1) + (t - 9.8) * 20 },
  { name: 'bank', on: [9.8, 14.8], size: 8.4, mid: 24, x: t => pass(11.75, t, 1.25, 1.25) },
  { name: 'sail', on: [12.2, 17.8], size: 11, mid: 23, x: t => pass(13.9, t, 1.4, 1) + (t - 14.4) * 74 }, // under way, so it gains on the camera
  { name: 'walk', on: [15.5, 20.9], size: 7.6, mid: 24, x: t => pass(18.58, t, 1, 1.5) + (t - 17.7) * 30 },
];
export const people = cast;
const beat0 = { surf: .2, swim: .55, paddle: .9, bank: 0, sail: .4, walk: 0 }; // where in its movement each one starts

const pads = {}; const pad = (k, w, h) => { const c = pads[k] ??= Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height); return [c, g]; };

/* ---------- One figure, on the line ---------- */
function put(g, a, tide, slope, now) { // on a layer of its own, since its parts cut into each other
  const long = a.name === 'surf', [c, q] = pad(a.name, long ? 2700 : 1100, 1000), ox = long ? 2000 : 550, oy = 620, k = a.k, tilt = slope(a.sx);
  q.setTransform(k, tilt * k, 0, k, ox - a.mid * k, oy - LINE[a.name] * k - tilt * a.mid * k);
  if (long) { const c0 = seaInk(now), face = mix(c0, [120, 196, 206], .34), deep = mix(c0, [20, 70, 100], .25), gr = q.createLinearGradient(0, 4, 0, 60); gr.addColorStop(0, css(mix(face, [190, 228, 226], .35))); gr.addColorStop(.3, css(face)); gr.addColorStop(.62, css(deep)); gr.addColorStop(.72, css(deep, .55)); gr.addColorStop(1, css(c0, 0)); C.wave = gr; C.far = css(mix(deep, [255, 214, 160], .12), .62); C.glow = css(mix(face, [255, 236, 200], .55), .8); }
  q.globalAlpha = 1; figures[a.name](q, a.tt); const sink = { surf: [41.5, 50], swim: [32, 46], paddle: [41, 47], bank: [41, 42] }[a.name];
  if (a.short) { const f = q.createLinearGradient(-58, 0, -14, 0); f.addColorStop(0, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); q.globalCompositeOperation = 'destination-out'; q.globalAlpha = 1; q.fillStyle = f; q.fillRect(-300, -20, 290, 120); q.globalCompositeOperation = 'source-over'; }
  if (sink) { const f = q.createLinearGradient(0, sink[0], 0, sink[1]); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, '#000'); q.globalCompositeOperation = 'destination-out'; q.globalAlpha = 1; q.fillStyle = f; q.fillRect(-200, sink[0], 400, 80); q.globalCompositeOperation = 'source-over'; }
  g.drawImage(c, a.sx - ox, tide(a.sx) - (a.up ?? 0) - oy);
}

/* ---------- The world ---------- */
function world(g, t, see = looks.first(t)) {
  const { now, pph, v: z, cx, line, y0 } = see, Y = y => (y - line) * z + y0, hourAt = x => now + (x - cx) / pph, xAt = h => cx + (h - now) * pph, tall = see.clip ? z : 1; if (see.clip) { g.save(); g.beginPath(); g.rect(...see.clip); g.clip(); }
  // clear sky
  const s = sky.clear.w / (sky.TO - sky.FROM), left = hourAt(0), wide = W / pph; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(clear, (left - sky.FROM) * s, 0, wide * s, sky.clear.h, 0, Y(sky.TOP), W, (sky.DEEP - sky.TOP) * z);
  // stars, where it's dark and clear
  for (let i = 0; i < 1500; i++) { const h = i % 5 ? 18.4 + 6.4 * hash(i, 3) : -1 + 6 * hash(i, 3), x = cx + (h - now) * pph * lerp(.96, 1, see.far ?? 0); if (x < -4 || x > W + 4) continue; const q = at(h), dark = ease(7, 14, -q('sun')), open = 1 - clamp((q('cloud') ?? 0) / 100) * .92, y = Y(-240 + hash(i, 8) ** 1.25 * 860); if (dark * open < .05) continue;
    const big = hash(i, 13) ** 7, a = dark * open * (.28 + .62 * hash(i, 21) ** 2 + .3 * big) * (1 - .3 * (.5 + .5 * sin(t * (1.2 + 2.6 * hash(i, 5)) + i))) * ease(0, 130, Y(level(h)) - y); g.fillStyle = `rgba(236,243,255,${a.toFixed(3)})`; g.beginPath(); g.arc(x, y, (.9 + .7 * hash(i, 31) + 2.1 * big) * lerp(.45, 1, min(1, tall)), 0, 7); g.fill(); }
  // the sun, where it is at this hour
  const hour = see.sun ?? now, up = at(hour)('sun'), low = 1 - ease(4, 26, up), sy = Y(sky.HORIZON - sin(max(up, -16) * PI / 180) * sky.HORIZON * (see.arc ?? .6)) + (hour % 24 > 12 ? ease(1.5, -6, up) * 210 * z : 0), sx = xAt(hour), R = lerp(62, 92, low) * z;
  if (up > -15) { const risen = ease(-15, -5, up), warm = [[255, 246, 214], [255, 206, 128]], c = mix(warm[0], warm[1], low), glow = g.createRadialGradient(sx, sy, R * .7, sx, sy, R * 6.5); [[0, .62], [.12, .4], [.35, .15], [.7, .04], [1, 0]].forEach(([u, a]) => glow.addColorStop(u, css(c, a * risen))); g.fillStyle = glow; g.fillRect(0, 0, W, H); g.fillStyle = css(mix([255, 250, 232], [255, 232, 178], low)); g.beginPath(); g.arc(sx, sy, R, 0, 7); g.fill(); }
  // cloud, drifting a touch slower than the line, so it sits further away
  const ck = sky.cloud.w / (sky.TO - sky.FROM), slow = lerp(CPH / PPH, 1, see.far ?? 0), cw = W / pph / slow, cl = now - cx / pph / slow - min(t, OUT) * .006; g.drawImage(cloud, (cl - sky.FROM) * ck, 0, cw * ck, sky.cloud.h, 0, Y(sky.TOP), W, (sky.DEEP - sky.TOP) * z);

  // who's here, and how each shapes the water round it
  if (see.devices) devices(g, t, see); // they stand in the water, so they're drawn before it
  const here = (see.cast ? cast.filter(a => t > a.on[0] && t < a.on[1]).map(a => ({ ...a, sx: a.x(t), k: a.size * z })) : []).map(a => ({ ...a, tt: t + beat0[a.name] * 3 + 4 })).filter(a => a.sx > -900 && a.sx < W + 1500);
  const wind = clamp((at(now)('speed') - 2) / 11), tide = x => Y(level(hourAt(x))), spot = x => (now + (x - cx) / pph) * PPH; // `spot` is a place on the water, which goes by with the hours
  const ripple = x => { const q = spot(x); return z * ((1.2 + 2.3 * wind) * sin(q / 61 + t * 1.5) + (.8 + 2 * wind) * sin(q / 27 - t * 2.1 + 1) + .9 * wind * sin(q / 12.5 + t * 3.3)); };
  const top = x => { let y = tide(x) + ripple(x); for (const a of here) { const u = (x - a.sx) / a.k + a.mid, near = ease(70, 26, abs(u - a.mid)); if (near > 0) { const own = surface[a.name](u, a.tt) * a.k; y = lerp(y, tide(x) + own, near); } } return y; };
  const slope = x => (tide(x + 40) - tide(x - 40)) / 80;

  // the sea, under the tide line
  const pts = []; for (let x = -6; x <= W + 6; x += 6) pts.push([x, top(x)]);
  const sea = new Path2D(); pts.forEach(([x, y], i) => i ? sea.lineTo(x, y) : sea.moveTo(x, y)); sea.lineTo(W + 6, H + 6); sea.lineTo(-6, H + 6); sea.closePath();
  const along = g.createLinearGradient(0, 0, W, 0); for (let i = 0; i <= 12; i++) along.addColorStop(i / 12, css(seaInk(hourAt(i / 12 * W)))); g.fillStyle = along; g.fill(sea);
  g.save(); g.clip(sea); const down = g.createLinearGradient(0, y0 - 60, 0, H); down.addColorStop(0, 'rgba(2,20,40,0)'); down.addColorStop(1, 'rgba(2,20,40,.66)'); g.fillStyle = down; g.fillRect(0, 0, W, H);
  // light on the water under a low sun
  if (up > -7 && low > 0 && !see.clip) for (let n = 0; n < 26; n++) { const v = (n + hash(n, 4)) / 26, y = y0 + 12 + v ** 1.35 * (H - y0), w = (30 + 150 * v) * (.45 + .55 * hash(n, 9)) * (.75 + .25 * sin(t * (1.1 + hash(n, 2)) + n)), x = sx + (hash(n, 6) - .5) * (60 + 150 * v) + 14 * sin(t * .9 + n * 2); g.fillStyle = `rgba(255,214,150,${(.34 * low * (1 - v) ** 1.5 * ease(-7, 2, up)).toFixed(3)})`; g.beginPath(); g.ellipse(x, y, w, 2.2 + 2.2 * v, 0, 0, 7); g.fill(); }
  for (let n = 1; n <= 8; n++) { // swell under the surface, as high and as long as the forecast's waves, the nearer lines quicker
    g.beginPath(); for (let x = -8; x <= W + 8; x += 8) { const q = (x - cx) / pph * PPH + now * PPH * (1 + n * .05), y = top(x) * .25 + tide(x) * .75 + n * 67 * z + sin(TAU * q / 275 + n * 1.9 + t * (.9 + .06 * n)) * 13 * z; x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.strokeStyle = `rgba(190,232,248,${max(0, .2 - n * .02)})`; g.lineWidth = 4.2 * z; g.stroke(); }
  g.restore();

  // the line itself. It climbs the back of the surfer's wave
  const wave = here.find(a => a.name === 'surf'), lift = x => { if (!wave) return 0; const u = (x - wave.sx) / wave.k + wave.mid; return u < 7 ? (back(u) - 39.5) * wave.k : null; };
  const stroke = () => { g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 7 * z; g.lineJoin = g.lineCap = 'round'; g.stroke(); };
  const figure = a => put(g, a, tide, slope, now);
  if (wave) { const unit = x => (x - wave.sx) / wave.k + wave.mid, run = keep => { g.beginPath(); let on = false; for (let x = -6; x <= W + 6; x += 6) { if (!keep(unit(x))) { on = false; continue; } const y = top(x) + (lift(x) ?? 0); on ? g.lineTo(x, y) : g.moveTo(x, y); on = true; } stroke(); }; if (wave.short) { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); stroke(); figure(wave); } else { run(u => u > 33); figure(wave); run(u => u < 7); } }
  else { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); stroke(); }
  for (const a of here) if (a !== wave) figure(a);
  // wind you can see, once there's a sailing breeze
  const blow = see.cast ? ease(13.0, 13.9, t) * (1 - ease(15.9, 16.7, t)) : 0; if (blow > 0) for (let n = 0; n < 11; n++) { const p = (t * (.42 + .2 * hash(n, 2)) + hash(n, 7)) % 1, x = lerp(-500, W + 300, p), y = 70 + hash(n, 11) * (y0 - 210), long = 190 + 240 * hash(n, 5), a = blow * sin(PI * p) * (.2 + .32 * hash(n, 9)); g.beginPath(); for (let i = 0; i <= 12; i++) { const v = i / 12; g.lineTo(x + long * v, y + 9 * sin((x + long * v) / 130 + n)); } g.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`; g.lineWidth = 3.4; g.lineCap = 'round'; g.stroke(); }
  if (see.clip) g.restore();
  return { y0, z, now, wave: see.cast ? wave : null, top };
}

/* ---------- The words ---------- */
// "Good" floats from five in the morning to half past eight at night. The rest comes and goes round it.
const G = ['G', 'G'], ood = ['ood ', 'ood'], FOR = ['for ', 'for'], A = ['a ', 'a'];
const phrases = [
  { t: .3, say: [['Any ', 'any'], ['g', 'g'], ood, ['out there?', 'out']] },
  { t: 3.0, say: [G, ood, FOR, A, ['surf.', 'surf']], note: ['Dicky Beach', 2], swept: true },
  { t: 6.62, say: [G, ood, FOR, A, ['swim.', 'swim']], note: ['Kings Beach', 3] },
  { t: 8.87, say: [G, ood, FOR, A, ['paddle.', 'paddle']], note: ['Bribie Island', 3] },
  { t: 11.2, say: [G, ood, FOR, ['nothing.', 'nothing']], note: ['Sandbank', 2] },
  { t: 13.62, say: [G, ood, FOR, ['a ', 'a2'], ['sail.', 'sail']], note: ['Golden Beach', 3] },
  { t: 16.72, say: [G, ood, FOR, ['a ', 'a2'], ['walk.', 'walk']], note: ['Wurtulla Beach', 3] },
  { t: 19.05, say: [G, ood, ['night.', 'night']] },
  { t: 21.1, say: [] },
  { t: 24.75, say: [['It’s only 5 am.', 'five']] },
  { t: SET + .1, say: [['Your day’s already planned.', 'plan']] },
  { t: NIGHT + .1, say: [['Any good tomorrow?', 'next']] },
  { t: 33.35, say: [[NAME, 'name']] },
  { t: 99, say: [] },
];
const SIZE = 112, TYPE = `500 ${SIZE}px Barlow`, SMALL = 46;
let letters = null;
function layOut(g) { // where every letter sits in each phrase it's in
  g.font = TYPE; const all = new Map();
  phrases.forEach((p, n) => { const text = p.say.map(s => s[0]).join(''), w = g.measureText(text.trimEnd()).width; let i = 0; for (const [s, id] of p.say) [...s].forEach((ch, k) => { const key = `${id}${k}`, x = 960 - w / 2 + g.measureText(text.slice(0, i + 1)).width - g.measureText(ch).width; i++; if (ch === ' ') return; if (!all.has(key)) all.set(key, { ch, at: [], w: g.measureText(ch).width }); all.get(key).at.push([n, x]); }); });
  letters = [...all.values()]; for (const l of letters) { const mates = letters.filter(o => o.at[0][0] === l.at[0][0]); l.among = mates.length; l.turn = mates.filter(o => o.at[0][1] < l.at[0][1]).length; }
}
const sweep = x => lerp(2.94, 3.86, (x - 560) / 800); // when the wave gets to a place across the screen
function words(g, t, w) {
  if (!letters) layOut(g); g.font = TYPE; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  for (const l of letters) {
    const first = l.at[0], last = l.at.at(-1), p = phrases[first[0]], end = phrases[last[0] + 1], i = l.at.length > 1 ? l.at.findLastIndex(([n]) => t >= phrases[n].t - .1) : 0, j = max(i, 0);
    let x = l.at[j][1]; if (j > 0) { const from = l.at[j - 1][1], t0 = phrases[l.at[j][0]].t + (phrases[l.at[j][0]].swept ? .25 : 0); x = lerp(from, x, io3((t - t0 + .16) / .44)); }
    const t1 = p.swept ? sweep(first[1] + l.w / 2) + .12 : p.t + (first[1] - l.at[0][1]) + .032 * l.turn * min(1, 12 / l.among), t2 = end.swept ? sweep(last[1] + l.w / 2) - .1 : end.t - .2 + .012 * letters.filter(o => o.at.at(-1)[0] === last[0] && o.at.at(-1)[1] < last[1]).length;
    const a = t - t1, b = t - t2; if (a <= 0 || b >= .34) continue;
    const rise = a < 1.4 ? exp(-5.6 * a) * cos(8.2 * a) : 0, sink = b > 0 ? (b / .34) ** 2 : 0, mid = x + l.w / 2; // up like a cork, down like a stone
    let bob = 5.2 * sin(TAU * (mid / 620) + t * 1.7) + 1.8 * sin(mid / 83 + t * 2.3), turn = .011 * cos(TAU * (mid / 620) + t * 1.7); // it rides the swell
    if (w?.wave) { const u = (mid - w.wave.sx) / w.wave.k + w.wave.mid, h = u < 20 ? 39.5 - back(min(u, 7)) : 34 * ease(50, 20, u); bob -= h * 1.6; turn += u > 20 && u < 50 ? .06 * sin(PI * (u - 20) / 30) : 0; }
    if (t > 33.9) { const still = 1 - ease(33.9, 34.7, t); bob *= still; turn *= still; }
    g.save(); g.translate(mid, WORDS + 74 * rise + 90 * sink + bob); g.rotate(turn + .1 * rise * (chance(mid) - .5)); g.globalAlpha = ease(0, .16, a) * (1 - ease(.02, .3, b)); g.fillStyle = '#fff'; g.fillText(l.ch, -l.w / 2, 0); g.restore();
  }
}
const starShape = new Path2D(STAR);
function stars(g, x, y, size, n, a) { for (let i = 0; i < 3; i++) { g.save(); g.globalAlpha = a; g.translate(x + i * size * 1.06, y - size * .8); g.scale(size / 24, size / 24); g.lineJoin = 'round'; if (i < n) { g.fillStyle = g.strokeStyle = '#ffbd3e'; g.lineWidth = 1.4; g.fill(starShape); g.stroke(starShape); } else { g.strokeStyle = 'rgba(255,214,140,.75)'; g.lineWidth = 1.8; g.stroke(starShape); } g.restore(); } }
const timeOf = h => { const m = Math.round(h * 60), H12 = floor(m / 60) % 12 || 12; return [`${H12}:${String(m % 60).padStart(2, '0')}`, floor(m / 60) % 24 < 12 ? 'am' : 'pm']; };
function note(g, t) { // the time, always, and the place with its stars while there's one
  const show = ease(.75, 1.15, t); if (!show) return; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const live = phrases.findLastIndex(p => t >= p.t - .3), p = phrases[live], next = phrases[live + 1], on = p?.note ? ease(p.swept ? .8 : .3, p.swept ? 1.2 : .68, t - p.t) * (1 - ease(-.34, -.12, t - next.t)) : 0;
  const [num, half] = timeOf(clockAt(t)), bold = `600 ${SMALL}px Barlow`, plain = `500 ${SMALL}px Barlow`; g.font = bold; const d = g.measureText('0').width, wide = num.length > 4 ? 4 * d + g.measureText(':').width : 3 * d + g.measureText(':').width, hw = g.measureText(half).width, clock = wide + 11 + hw;
  g.font = plain; const pw = p?.note ? g.measureText(p.note[0]).width : 0, full = clock + 36 + pw + 24 + SMALL * 3.05, slide = io3(on), x0 = 960 - lerp(clock, full, slide) / 2; let x = x0; g.fillStyle = '#fff'; g.font = bold; g.globalAlpha = show;
  for (const ch of num) { const w = ch === ':' ? g.measureText(':').width : d; g.fillText(ch, x + (w - g.measureText(ch).width) / 2, NOTE); x += w; } g.fillText(half, x + 11, NOTE);
  if (on > .01) { g.globalAlpha = on * .96; g.font = plain; const px = x0 + clock + 36 + 14 * (1 - slide); g.fillText(p.note[0], px, NOTE); stars(g, px + pw + 24, NOTE, SMALL * .93, p.note[1], on); } g.globalAlpha = 1;
}

export async function ready() {
  const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => src.startsWith('shots/') ? ok(null) : no(); i.src = src; }); // without the app's photographed screens, the parts that don't show them still draw
  const json = f => fetch(f).then(r => r.json()); [day, sky, clear, cloud, mark] = await Promise.all([json('day.json'), json('sky.json'), img('clear.png'), img('cloud.png'), json('mark.json')]);
  const many = (kind, n) => Promise.all(Array.from({ length: n }, (_, i) => img(`shots/${kind}-${String(i).padStart(3, '0')}.jpg`))), sizes = async f => Object.fromEntries(await Promise.all([1, 2, 4].map(async n => [n, await img(`shots/${f}-${n}.webp`)])));
  const [whole, bare, monitor, phone, tv, glass, moving] = await Promise.all([sizes('page'), sizes('page-bare'), many('monitor', 187), many('phone', 187), many('tv', 94), img('shots/bar.png'), many('live', 142)]), night = await img('shots/bar-night.png'); page = { whole, bare, monitor, phone, tv, live: moving }; art.bar = { img: glass, night, box: [21, 777, 360, 64] };
  { const { mid, top, foot } = mark, n = mid.length; mark.ang = []; mark.len = []; let last = 0; for (let i = 0; i < n - 1; i++) { let a = atan2(mid[i + 1][1] - mid[i][1], mid[i + 1][0] - mid[i][0]); while (a - last > PI) a -= TAU; while (a - last < -PI) a += TAU; last = a; mark.ang.push(a); mark.len.push(hypot(mid[i + 1][0] - mid[i][0], mid[i + 1][1] - mid[i][1])); }
    mark.off = mid.map((m, i) => { const a = mark.ang[min(i, n - 2)], v = [top[i][0] - m[0], top[i][1] - m[1]]; let q = atan2(v[1], v[0]) - (a - PI / 2); while (q > PI) q -= TAU; while (q < -PI) q += TAU; return [q, hypot(...v)]; }); const xs = mid.map(p => p[0]), ys = mid.map(p => p[1]); mark.mean = [(min(...xs) + max(...xs)) / 2, (min(...ys) + max(...ys)) / 2]; }
  await Promise.all(['400', '500', '600'].map(w => document.fonts.load(`${w} 40px Barlow`, 'Aa0')));
}
// How far the picture moves in a frame, for the blur a real camera would give it.
export const pace = t => { const a = t - 1 / 120, b = t + 1 / 120; if (t < OUT - .1) return abs(cam(b) - cam(a)) * PPH * zoom(t) * 1.5; if (t < BACK_OFF + 1.4) { const p = pageAt(a), q = pageAt(b); return max(...[[0, 0], [W, H], [W, 0], [0, H]].map(([x, y]) => hypot((x - p.x) / p.P * q.P + q.x - x, (y - p.y) / p.P * q.P + q.y - y))) * .8; } const bob = s => max(...[SET, SET + .375].map(r => s > r - .02 && s < r + .8 ? abs(cork(s + 1 / 120 - r) - cork(s - 1 / 120 - r)) * 620 : 0), ...[0, 1, 2].map(k => { const f = x => ease(0, 1, (x - NIGHT - .05 - k * .14) / .75) ** 1.4; return abs(f(s + 1 / 120) - f(s - 1 / 120)) * 620; })); return max(abs(dayRun(b) - dayRun(a)) * PPH, t > SET ? bob(t) : 0); };

/* ---------- The day's plan, standing on the line in the app's own graph, then hopping up into its round icons ---------- */
const PLAN = [['sail', 13.95, 1376.33, 22.125], ['bank', 11.75, 1219.01, 22.5], ['paddle', 9.25, 1076.01, 22.875], ['swim', 7.5, 975.92, 23.25], ['surf', 5.667, 875.72, 23.625]]; // who, at what hour, the middle of their icon on the page, and the moment they land in it
const ICON = 430.94, DISC = 24;
function standing(t, see, xAt, tide, q) {
  const grow = lerp(1, 1.16, ease(.9, .35, see.v)), all = PLAN.map(([name, h, at_, when]) => { const c = cast.find(a => a.name === name), gone = ease(when - .26, when + .02, t), x = xAt(h), to = q.x + at_ * q.P; return { name, mid: c.mid, sx: lerp(x, to, gone), up: gone * (tide(lerp(x, to, gone)) - (q.y + ICON * q.P)) - gone * 8 * c.size * see.v, k: c.size * see.v * grow * (1 - .86 * gone), short: name === 'surf', hop: gone }; }).filter(a => a.hop < 1);
  const dog = cast.find(a => a.name === 'walk'), off = ease(22.4, 22.75, t); return off < 1 ? [...all, { name: 'walk', mid: dog.mid, sx: see.cx + (18.58 - see.now) * see.pph * lerp(1.5, 1, ease(OUT - .1, 22, t)) + (t - 17.7) * 30 * see.v + off * 60, k: dog.size * see.v * (1 - off) }] : all;
}

/* ---------- The app's own page ---------- */
function paper(g, t) { // the real page, from the nearest size above
  const { P, x, y } = pageAt(t), n = P > 2 ? 4 : P > 1 ? 2 : 1, full = t > PLAN.at(-1)[3] + .5, img = (full ? page.whole : page.bare)[n]; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  return { P, x, y, draw(box) { const [a, b, c, d] = box ?? [0, 0, W, H]; g.drawImage(img, a * n, b * n, c * n, d * n, x + a * P, y + b * P, c * P, d * P); } };
}
function pullBack(g, t) { // out of the graph we've been sailing along, and into the page it's part of
  const q = paper(g, t), see = looks.inside(t), show = ease(2.9, 1.5, q.P), L = PAGE.L, T = PAGE.T, B = T + PAGE.high;
  g.fillStyle = '#f5f9fa'; g.fillRect(0, 0, W, H); q.draw([0, 0, W, T]); q.draw([0, B, W, H - B]); q.draw([0, T - 1, L, PAGE.high + 2]);
  if (show < 1) world(g, t, see); if (show > 0) { g.globalAlpha = show; q.draw([L, T, W - L, PAGE.high]); g.globalAlpha = 1; }
  { const xAt = h => see.cx + (h - see.now) * see.pph, tide = x => (level(see.now + (x - see.cx) / see.pph) - see.line) * see.v + see.y0, slope = x => (tide(x + 20) - tide(x - 20)) / 40; g.save(); g.beginPath(); g.rect(q.x + L * q.P, 0, 2 * W * q.P, H); g.clip(); for (const a of standing(t, see, xAt, tide, q)) if (a.sx > -400 && a.sx < W + 400) put(g, { ...a, tt: t + beat0[a.name] * 3 + 4 }, tide, slope, 5.3); g.restore(); }
  icons(g, t, q);
  { const on = ease(LIVE, LIVE + .3, t); if (on > 0) { g.save(); g.globalAlpha = on; for (const [a, b, c, d] of [[0, 0, W, T - 4], [0, T - 4, L, H]]) g.drawImage(live(t), a, b, c, d, q.x + a * q.P, q.y + b * q.P, c * q.P, d * q.P); g.restore(); } }
}
function icons(g, t, { P, x, y }) { // each one pops into its place, on its own note
  const n = P > 2 ? 4 : P > 1 ? 2 : 1, img = page.whole[n]; if (t > PLAN.at(-1)[3] + .5) return;
  for (const [, , cx, when] of PLAN) { const a = t - when + .04; if (a <= 0) continue; const k = 1 - exp(-7 * a) * cos(13 * a), r = DISC * P * max(0, k); g.save(); g.translate(x + cx * P, y + ICON * P); g.beginPath(); g.arc(0, 0, r * .86, 0, 7); g.clip(); g.drawImage(img, (cx - DISC) * n, (ICON - DISC) * n, 2 * DISC * n, 2 * DISC * n, -r, -r, 2 * r, 2 * r); g.restore();
    const ring = a / .5; if (ring < 1) { g.beginPath(); g.arc(x + cx * P, y + ICON * P, DISC * P * (.8 + 1.1 * out3(ring)), 0, 7); g.strokeStyle = `rgba(255,255,255,${.7 * (1 - ring)})`; g.lineWidth = 2.2 * P * (1 - ring); g.stroke(); } }
}

/* ---------- The screens ---------- */
const LIVE = 23.2, live = t => page.live[clamp(Math.round((t - LIVE) * 30), 0, page.live.length - 1)]; // the page's own waves, wind and icons moving, 30 pictures a second
const DARK = 83, flip = (() => { let a = RUN_ON, b = NIGHT + .5; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; (dayRun(m) - 5) * 6 < DARK - .5 ? a = m : b = m; } return a; })(); // when the pages turn dark
const turn = h => clamp(Math.round((h - 5) * 6), 0, 93), shot = (kind, h) => page[kind][turn(h) * (kind === 'tv' ? 1 : 2)]; // all three turn over together, every ten minutes of the day
const cork = a => a <= 0 ? 1 : a > 2.4 ? 0 : exp(-5.2 * a) * cos(7 * a); // how far under it still is
function devices(g, t, see) {
  const h = see.now, sink = k => ease(0, 1, (t - NIGHT - .05 - k * .14) / .75) ** 1.4, tide = h_ => see.y0 + (level(h_) - see.line) * see.v;
  const dusk = (kind, x, y, w, hi) => { const left = 1 - ease(0, .3, t - flip); if (t > flip && left > 0) { g.globalAlpha = left; g.drawImage(page[kind][2 * DARK - 2], x, y, w, hi); g.globalAlpha = 1; } };
  const box = (x, y, w, h_, r) => { g.beginPath(); g.roundRect(x, y, w, h_, r); };
  const glow = a => { g.shadowColor = `rgba(4,18,34,${a})`; g.shadowBlur = 46; g.shadowOffsetY = 18; }, flat = () => { g.shadowColor = 'transparent'; g.shadowBlur = g.shadowOffsetY = 0; };
  const metal = (x0, x1) => { const m = g.createLinearGradient(x0, 0, x1, 0); [[0, '#8d99a5'], [.12, '#dfe5ea'], [.5, '#c3ccd4'], [.88, '#dfe5ea'], [1, '#8d99a5']].forEach(([u, c]) => m.addColorStop(u, c)); return m; };
  const floats = (cx, k, draw, rise) => { const down = (rise == null ? 0 : cork(t - rise)) + sink(k); if (down >= .999 && (rise == null || t < rise || t > NIGHT)) return; const dy = down * 620 + (see.y0 - see.rest) + 3.4 * sin(t * 1.6 + k * 2.1) * ease(BACK_OFF + .8, BACK_OFF + 1.6, t), tilt = .0035 * sin(t * 1.25 + k * 1.7) * ease(BACK_OFF + .8, BACK_OFF + 1.6, t) + .05 * (rise == null ? 0 : t < rise ? 0 : cork(t - rise)) * (k % 2 ? 1 : -1); g.save(); g.translate(cx, see.rest + dy); g.rotate(tilt); g.translate(-cx, -see.rest); draw(); g.restore(); };
  // the television, with the Apple TV app
  if (t > SET) floats(1068, 1, () => { const w = 838, x = 1068 - w / 2, hi = w * 9 / 16, y = 700 - hi; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(1068 + s * 250, y + hi); g.lineTo(1068 + s * 290, 742); g.lineTo(1068 + s * 276, 742); g.lineTo(1068 + s * 228, y + hi); g.closePath(); g.fillStyle = '#2a333b'; g.fill(); } glow(.5); box(x - 7, y - 7, w + 14, hi + 17, 9); g.fillStyle = '#10161b'; g.fill(); flat(); g.drawImage(shot('tv', h), x, y, w, hi); }, SET);
  // the phone, with the iPhone app
  if (t > SET) floats(1672, 2, () => { const w = 196, hi = w * 874 / 402, x = 1672 - w / 2, y = 730 - hi, r = 31; glow(.45); box(x - 9, y - 9, w + 18, hi + 18, r + 8); g.fillStyle = metal(x - 9, x + w + 9); g.fill(); flat(); box(x - 6.4, y - 6.4, w + 12.8, hi + 12.8, r + 6); g.fillStyle = '#05080b'; g.fill(); g.save(); box(x, y, w, hi, r); g.clip(); g.drawImage(shot('phone', h), x, y, w, hi); dusk('phone', x, y, w, hi); bar(g, x, y, w / 402, h); g.restore(); }, SET + .375);
  // the monitor, with the page itself
  if (t >= BACK_OFF) { const { P, x, y } = pageAt(t), w = W * P, hi = H * P, edge = 11 * P / (SCREEN.w / W), cx = x + w / 2; floats(cx, 0, () => { const foot = w * .105, base = 744; g.beginPath(); g.moveTo(cx - foot * .82, y + hi); g.lineTo(cx - foot, base); g.lineTo(cx + foot, base); g.lineTo(cx + foot * .82, y + hi); g.closePath(); g.fillStyle = metal(cx - foot, cx + foot); g.fill(); const dim = g.createLinearGradient(0, y + hi, 0, y + hi + 60); dim.addColorStop(0, 'rgba(10,24,38,.55)'); dim.addColorStop(1, 'rgba(10,24,38,0)'); g.fillStyle = dim; g.fill();
      glow(.5); box(x - edge - 1.6, y - edge - 1.6, w + 2 * edge + 3.2, hi + 2 * edge + 3.2, edge * 1.5); g.fillStyle = '#c9d1d8'; g.fill(); flat(); box(x - edge, y - edge, w + 2 * edge, hi + 2 * edge, edge * 1.4); g.fillStyle = '#0b1116'; g.fill();
      g.imageSmoothingQuality = 'high'; const on = ease(RUN_ON - .1, RUN_ON + .12, t); if (on < 1) g.drawImage(live(t), x, y, w, hi); if (on > 0) { g.globalAlpha = on; g.drawImage(shot('monitor', h), x, y, w, hi); g.globalAlpha = 1; dusk('monitor', x, y, w, hi); } }); }
}
function bar(g, x, y, k, h) { // what the phone itself adds: the clock, the battery, the island, and the app's own bar at the bottom
  h = 5 + turn(h) / 6; const [num] = timeOf(h); g.fillStyle = '#fff'; g.font = `600 ${17 * k}px Barlow`; g.textAlign = 'center'; g.fillText(num, x + 67 * k, y + 39 * k); g.textAlign = 'left'; g.beginPath(); g.roundRect(x + 325 * k, y + 27 * k, 26 * k, 12.5 * k, 4 * k); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.roundRect(x + 138 * k, y + 14 * k, 126 * k, 37 * k, 19 * k); g.fill();
  const [bx, by, bw, bh] = art.bar.box; g.save(); g.beginPath(); g.roundRect(x + bx * k, y + by * k, bw * k, bh * k, bh * k / 2); g.clip(); g.drawImage(h < 18.83 ? art.bar.img : art.bar.night, x + bx * k, y + by * k, bw * k, bh * k); if (h >= 18.83) { g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1.6 * k; g.beginPath(); g.roundRect(x + (bx + .5) * k, y + (by + .5) * k, (bw - 1) * k, (bh - 1) * k, bh * k / 2); g.stroke(); } g.restore();
}

/* ---------- The line becomes the W ---------- */
const MARK = 384;
function curl(g, t, w) {
  const u = clamp((t - CURL) / 1.15); if (u <= 0) return; const { mid, top, foot, sun } = mark, n = mid.length, K = 6.2, bend = i => { const q = clamp(u * 1.55 - .55 * (i / (n - 1))); return q * q * (3 - 2 * q); };
  // bend the line like wire: keep its length, and turn each little piece of it towards its angle in the W
  const ang = mark.ang, len = mark.len, pts = [[0, 0]]; for (let i = 0; i < n - 1; i++) { const b = bend(i) * (1 + .1 * sin(PI * bend(i)) * (i > 70 ? 1 : 0)), a = ang[i] * b, l = len[i] * K; pts.push([pts[i][0] + l * cos(a), pts[i][1] + l * sin(a)]); }
  const thick = ease(0, .75, u), lift = io3(u / .95), all = ease(.0, .9, u); let box = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of pts) box = [min(box[0], x), min(box[1], y), max(box[2], x), max(box[3], y)];
  const mx = lerp(960, 954.5, lift), cx = mx - (box[0] + box[2]) / 2, aim = lerp(w.y0, MARK, lift), cy = aim - (box[1] + box[3]) / 2, side = (list, s) => pts.map(([x, y], i) => { const b = bend(i), a = (ang[min(i, n - 2)]) * b, v = mark.off[i], r = lerp(3.3, v[1] * K, thick * b), q = -PI / 2 + lerp(0, v[0], b); return [cx + x + s * r * cos(a + q), cy + y + s * r * sin(a + q)]; });
  // the sun comes up from behind the line and into its crook
  const S = [cx + (sun[0] - mark.mean[0]) * K, aim + (sun[1] - mark.mean[1]) * K], rise = io3((t - CURL - .2) / 1.15), sy = lerp(w.y0 + 70, MARK + (sun[1] - mark.mean[1]) * K, rise), sx = mx + (sun[0] - mark.mean[0]) * K, r = sun[2] * K; if (rise > 0) { const f = g.createRadialGradient(sx, sy, r * .8, sx, sy, r * 7); f.addColorStop(0, `rgba(255,199,90,${.34 * ease(0, .3, rise)})`); f.addColorStop(.4, `rgba(255,170,80,${.1 * ease(0, .3, rise)})`); f.addColorStop(1, 'rgba(255,160,80,0)'); g.fillStyle = f; g.save(); g.beginPath(); g.rect(0, 0, W, w.y0 - 2); g.clip(); g.fillRect(0, 0, W, H); g.fillStyle = '#ffc72e'; g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill(); g.restore(); }
  const wet = ([x, y], i) => [x, lerp(y, w.top(x), (1 - ease(0, .12, bend(i))) * (1 - ease(.25, .6, u)))], a = side(top, 1).map(wet), b = side(foot, -1).map(wet); g.beginPath(); a.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); for (let i = n - 1; i >= 0; i--) g.lineTo(...b[i]); g.closePath(); g.fillStyle = '#fff'; g.fill(); if (thick < 1) { g.beginPath(); g.arc(...a[0].map((v, k) => (v + b[0][k]) / 2), 3.3, 0, 7); g.fill(); }
}
const PLACE = 'Caloundra and Golden Beach', SMALLPRINT = ['The app’s own forecast for Tuesday 29 December 2026, as it stood at 5 am. The website and iPhone screens are real. The Apple TV screen is a preview.', 'Data: Open-Meteo, Queensland Government (CC BY 4.0, tides adapted), Iowa State University, Himawari-9 (JMA via NOAA), Terrain Tiles, © OpenStreetMap contributors.', 'Contains modified Copernicus Sentinel data 2026. Aerial photo © State of Queensland 2022, CC BY-NC 4.0, adapted. Piano: Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0.'];
function credits(g, t) { g.fillStyle = '#fff'; g.textAlign = 'center'; g.globalAlpha = ease(34, 34.5, t); g.font = `500 ${SMALL}px Barlow`; g.fillText(PLACE, 960, 996); g.globalAlpha = .62 * ease(34.1, 34.6, t); g.font = '400 15.5px Barlow'; SMALLPRINT.forEach((s, i) => g.fillText(s, 960, 1032 + i * 19)); g.textAlign = 'left'; g.globalAlpha = 1; }

/* ---------- The film ---------- */
export const length = END;
export function draw(g, t) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; let w;
  if (t < OUT - .1) w = world(g, t); else if (t < BACK_OFF) { pullBack(g, t); w = { y0: 700 }; } else { w = world(g, t, looks.outside(t)); if (t > CURL) curl(g, t, w); }
  words(g, t, w); if (t < 21.3) note(g, t); if (t > 34) credits(g, t);
}
