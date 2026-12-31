// The drawing instructions the app understands (see Node.swift), and a way to turn the page's stars and SVG icons into them.
import { MANY, STAR, WIDE } from '../../wallyweather/stars.js';

const tidy = v => Math.round(v * 100) / 100;
const node = (t, id, more) => ({ t, id, ...more });
/* Every node can also take: o (see-through, 0 to 1), on and lit (how it looks while the remote is on that part of the screen),
   move (see MOVES), and say (what VoiceOver says for it, in place of its words). Positions are in points, from the parent's corner. */
export const group = (id, x, y, k, more) => node('g', id, { x: tidy(x), y: tidy(y), k: k.flat(3).filter(Boolean), ...more });       // s: scale, r: turn, clip: [x, y, w, h, radius]
export const box = (id, x, y, w, h, r, f, more) => node('b', id, { x: tidy(x), y: tidy(y), w: tidy(w), h: tidy(h), r, f, ...more }); // edge: [colour, width], shade: [colour, down, blur], glow: colours from the middle out, [[at, colour], …]
export const dot = (id, x, y, r, f, more) => box(id, x - r, y - r, 2 * r, 2 * r, r, f, more);
export const line = (id, d, more) => node('p', id, { d: absolute(d), ...more });                                                      // f: fill, c: colour, w: width, dash, ramp: [from y, to y, [[at, colour], …]]
export const act = (id, name, x, y, w) => node('a', id, { n: name, x: tidy(x - w / 2), y: tidy(y - w / 2), w });                      // a moving activity, centred
export const picture = (id, name, x, y, w, h, more) => node('i', id, { n: name, x: tidy(x), y: tidy(y), w: tidy(w), h: tidy(h), ...more }); // one that comes with the app, such as 'Map/region.jpg', or one of the radar's that it has painted
// `z` is the size, `w` the weight and `a` where x falls: 0 at the start, .5 in the middle, 1 at the end. `y` is the foot of the letters.
export const words = (id, x, y, s, z, more) => node('w', id, { x: tidy(x), y: tidy(y), s, z, ...more });                              // f: colour, face: 'semi', a, halo: [colour, width], shade, track

const widths = new Map();
export function wide(s, z, w = 500, face = '') { // how wide words are, in points
  if (Array.isArray(s)) return s.reduce((sum, [text, weight]) => sum + wide(text, z, weight ?? w, face), 0);
  const key = `${w}${face}${s}`;
  if (!widths.has(key)) { if (widths.size > 4000) widths.clear(); widths.set(key, tv.measure(s, 100, w, face) / 100); }
  return widths.get(key) * z;
}
// Shrinks words a little, or sets them narrower, to fit. 23 points is the smallest that reads from the couch.
export const fit = (s, room, z, w = 500, least = 23) => { const now = wide(s, z, w); if (now <= room) return { z }; const small = Math.max(Math.min(least, z), z * room / now); return wide(s, small, w) <= room + .01 ? { z: small } : { z: small, face: 'semi', track: Math.min(0, (room - wide(s, small, w, 'semi')) / s.length / small) }; };
export const faint = (colour, o) => colour + Math.round(o * 255).toString(16).padStart(2, '0');

/* ---------- Paths, as straight lines and curves from fixed points ---------- */
const SIZE = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
const known = new Map(); let letters = 0; // the same shapes come round again and again, and a watch takes a while over each
export function absolute(d) {
  if (!known.has(d)) { if ((letters += d.length) > 1e5) { known.clear(); letters = d.length; } known.set(d, worked(d)); }
  return known.get(d);
}
function worked(d) {
  const list = d.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) ?? [], out = [];
  let i = 0, code = '', x = 0, y = 0, sx = 0, sy = 0, cx = null, cy = null, was = '';
  const put = (c, ...v) => out.push(c + v.map(tidy).join(' '));
  while (i < list.length) {
    if (/[a-z]/i.test(list[i])) code = list[i++];
    const low = code.toLowerCase(), v = [], step = code === low;
    if (low === 'a') { // its two flags may run into the next number
      for (let n = 0; n < 7; n++) { const s = list[i]; if ((n === 3 || n === 4) && s.length > 1) { v.push(+s[0]); list[i] = s.slice(1); } else { v.push(+s); i++; } }
    } else for (let n = 0; n < SIZE[low]; n++) v.push(+list[i++]);
    const X = k => v[k] + (step ? x : 0), Y = k => v[k] + (step ? y : 0);
    if (low === 'm') { [x, y] = [X(0), Y(1)]; [sx, sy] = [x, y]; put('M', x, y); code = step ? 'l' : 'L'; }
    else if (low === 'l') { [x, y] = [X(0), Y(1)]; put('L', x, y); }
    else if (low === 'h') { x = X(0); put('L', x, y); }
    else if (low === 'v') { y = Y(0); put('L', x, y); }
    else if (low === 'z') { [x, y] = [sx, sy]; out.push('Z'); }
    else if (low === 'c') { const p = [X(0), Y(1), X(2), Y(3), X(4), Y(5)]; put('C', ...p); [cx, cy, x, y] = p.slice(2); }
    else if (low === 's') { const p = [/[cs]/.test(was) ? 2 * x - cx : x, /[cs]/.test(was) ? 2 * y - cy : y, X(0), Y(1), X(2), Y(3)]; put('C', ...p); [cx, cy, x, y] = p.slice(2); }
    else if (low === 'q' || low === 't') {
      const [qx, qy] = low === 'q' ? [X(0), Y(1)] : /[qt]/.test(was) ? [2 * x - cx, 2 * y - cy] : [x, y], [ex, ey] = low === 'q' ? [X(2), Y(3)] : [X(0), Y(1)];
      put('C', x + (qx - x) * 2 / 3, y + (qy - y) * 2 / 3, ex + (qx - ex) * 2 / 3, ey + (qy - ey) * 2 / 3, ex, ey); [cx, cy, x, y] = [qx, qy, ex, ey];
    } else if (low === 'a') { const [ex, ey] = [X(5), Y(6)]; for (const p of arc(x, y, v[0], v[1], v[2], v[3], v[4], ex, ey)) put('C', ...p); [x, y] = [ex, ey]; }
    was = low;
  }
  return out.join('');
}
function arc(x1, y1, rx, ry, turn, large, sweep, x2, y2) { // as the SVG standard works it out
  if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]];
  const f = turn * Math.PI / 180, [s, c] = [Math.sin(f), Math.cos(f)], dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, px = c * dx + s * dy, py = c * dy - s * dx;
  const big = Math.max(1, Math.sqrt((px / rx) ** 2 + (py / ry) ** 2)); rx = Math.abs(rx) * big; ry = Math.abs(ry) * big;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * ry) ** 2 / ((rx * py) ** 2 + (ry * px) ** 2) - 1)), ux = k * rx * py / ry, uy = -k * ry * px / rx;
  const mx = c * ux - s * uy + (x1 + x2) / 2, my = s * ux + c * uy + (y1 + y2) / 2, from = Math.atan2((py - uy) / ry, (px - ux) / rx);
  let span = Math.atan2((-py - uy) / ry, (-px - ux) / rx) - from; if (sweep && span < 0) span += 2 * Math.PI; if (!sweep && span > 0) span -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(span) / (Math.PI / 2) - 1e-6)), step = span / n, h = 4 / 3 * Math.tan(step / 4), at = (u, v) => [c * rx * u - s * ry * v + mx, s * rx * u + c * ry * v + my];
  return Array.from({ length: n }, (_, i) => { const a = from + i * step, b = a + step, [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]; return [...at(ca - h * sa, sa + h * ca), ...at(cb + h * sb, sb - h * cb), ...at(cb, sb)]; });
}
// The page's own smooth line, which never overshoots its points.
export function curve(p) {
  if (p.length < 3) return p.map((q, i) => `${i ? 'L' : 'M'}${tidy(q[0])} ${tidy(q[1])}`).join('');
  const slope = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0] || 1));
  const m = p.map((_, i) => i === 0 ? slope[0] : i === p.length - 1 ? slope.at(-1) : slope[i - 1] * slope[i] <= 0 ? 0 : 2 * slope[i - 1] * slope[i] / (slope[i - 1] + slope[i]));
  return `M${tidy(p[0][0])} ${tidy(p[0][1])}` + p.slice(1).map((q, i) => { const d = (q[0] - p[i][0]) / 3; return `C${[p[i][0] + d, p[i][1] + m[i] * d, q[0] - d, q[1] - m[i + 1] * d, q[0], q[1]].map(tidy).join(' ')}`; }).join('');
}

/* ---------- The page's stars ---------- */
// A rating as three stars, `high` points tall, with their top left corner at `x`, `y`. The ones it hasn't earned are outlines, and VoiceOver hears how many it has.
// Their colours are `on`, its `rim`, `off`, and an `edge` that lifts them off a picture.
export const ON_DARK = { on: '#ffbd3e', off: '#a08a55' }, ON_LIGHT = { on: '#f0a21c', rim: '#d98a08', off: '#b98a2c' };
export const starry = high => WIDE * high, outOf3 = rating => `${MANY[rating] ?? 0} out of 3 stars`; // how wide three are, and how to say them
const TIPS = [...absolute(STAR).matchAll(/([\d.]+) ([\d.]+)/g)].map(q => [q[1] - 1.4, q[2] - 1.4]), HIGH = 20.2; // a star's corners, on the page's own grid
const row = (from, to, s) => Array.from({ length: to - from }, (_, i) => `M${TIPS.map(([x, y]) => `${tidy((x + 25 * (from + i)) * s)} ${tidy(y * s)}`).join('L')}Z`).join('');
export const star = (id, x, y, high, on, edge, more) => { const s = high / HIGH; return group(id, x, y, [line('edge', row(0, 1, s), { f: edge, c: edge, w: tidy(7 * s) }), line('on', row(0, 1, s), { f: on, c: on, w: tidy(1.9 * s) })], more); }; // one by itself
export const stars = (id, x, y, high, rating, { on, rim = on, off, edge } = ON_DARK, more) => {
  const n = MANY[rating] ?? 0, s = high / HIGH, w = tidy(1.9 * s);
  return group(id, x, y, [edge && line('edge', row(0, 3, s), { f: edge, c: edge, w: tidy(6 * s) }), n > 0 && line('on', row(0, n, s), { f: on, c: rim, w }), n < 3 && line('off', row(n, 3, s), { c: off, w })], { say: outOf3(rating), ...more });
};

/* ---------- The page's icons ---------- */
// Their colours on the TV's dark blue, and how each part moves: seconds for one round, how it eases (1 in and out, 2 out only), then what changes
// along the way: x and y shift it, s and r scale and turn it about `at`, and o fades it.
const INK = { 'i-sun': '#ffb01f', 'i-sun-2': '#ffc857', 'i-moon': '#d9dfee', 'i-cloud': '#9db4c3', 'i-cloud-2': '#5f7a8b', 'i-rain': '#55b0ea', water: '#63bdf3' };
const MOVES = {
  'i-rays': { d: 40, r: [[0, 0], [1, 360]] },
  'i-glow': { d: 4, ease: 1, s: [[0, 1], [.5, 1.07], [1, 1]], o: [[0, 1], [.5, .5], [1, 1]] },
  'i-moon': { d: 9, ease: 1, r: [[0, 0], [.5, -8], [1, 0]] },
  'i-star': { d: 3.6, ease: 1, s: [[0, 1], [.5, .55], [1, 1]], o: [[0, 1], [.5, .35], [1, 1]] },
  'i-drift': { d: 9, ease: 1, x: [[0, 0], [.5, 2.2], [1, 0]] },
  'i-drift-2': { d: 12, ease: 1, x: [[0, 0], [.5, 2.2], [1, 0]] },
  'i-slide': { d: 6, ease: 1, x: [[0, 0], [.5, 2.2], [1, 0]] },
  'i-slide i-back': { d: 6, late: -3, ease: 1, x: [[0, 0], [.5, 2.2], [1, 0]] },
  'i-drop': { d: 1.15, x: [[0, 1.5], [1, -1.8]], y: [[0, -5], [1, 6]], o: [[0, 0], [.25, 1], [.65, 1], [1, 0]] },
  'i-bolt': { d: 5, o: [[0, 1], [.88, 1], [.91, .15], [.94, 1], [.97, .15], [1, 1]] },
  'i-ripple': { d: 2.6, x: [[0, 0], [1, 8]] },
  'i-ripple i-back': { d: 3.6, x: [[0, 8], [1, 0]] },
  'i-sunup': { d: 10, ease: 2, y: [[0, 21], [.32, 0], [1, 0]], o: [[0, 1], [.97, 1], [1, 0]] },
  'i-sundown': { d: 10, late: -5, ease: 1, y: [[0, -14], [.04, -14], [.45, 0], [.9, 0], [1, 11]], o: [[0, 0], [.04, 1], [1, 1]] },
};
const paint = (v, dyes) => !v || v === 'none' ? undefined : v.replace(/var\(--([\w-]+)\)/, (_, k) => dyes[k] ?? '#ffffff');
const middle = d => { const v = d.match(/-?[\d.]+/g).map(Number), [x, y] = [0, 1].map(k => v.filter((_, i) => i % 2 === k)); return [x, y].map(l => tidy((Math.min(...l) + Math.max(...l)) / 2)); };
const long = c => /^#...$/.test(c ?? '') ? `#${[...c.slice(1)].map(v => v + v).join('')}` : c;
// `size` is how big its 48 by 48 square should be, with the corner at x, y. `dyes` has other colours for it.
export function icon(id, svg, x, y, size, dyes = INK) {
  const top = { k: [], ink: {} }, stack = [top], clips = {}; let n = 0, clip = null;
  for (const [, end, tag, rest] of svg.matchAll(/<(\/?)(\w+)([^>]*?)\/?>/g)) {
    const self = /\/>$/.test(`<${tag}${rest}/>`) && svg.includes(`<${tag}${rest}/>`), a = Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
    if (tag === 'svg' || tag === 'defs') continue;
    if (tag === 'clipPath') { clip = end ? null : a.id; continue; }
    if (clip) { clips[clip] = tag === 'circle' ? [a.cx - a.r, a.cy - a.r, 2 * a.r, 2 * a.r, +a.r] : [+a.x, +a.y, +a.width, +a.height, +a.rx]; continue; }
    if (end) { if (tag === 'g') stack.pop(); continue; }
    const here = stack.at(-1), ink = { ...here.ink, ...a }, move = a.class && MOVES[a.class] && { ...MOVES[a.class], ...(/animation-delay:(-?[\d.]+)/.test(a.style ?? '') && { late: +RegExp.$1 }) };
    const turn = /rotate\((-?[\d.]+)/.exec(a.transform ?? '')?.[1], grow = /scale\((-?[\d.]+)/.exec(a.transform ?? '')?.[1], [, dx = 0, dy = 0] = /translate\((-?[\d.]+)[ ,]+(-?[\d.]+)/.exec(a.transform ?? '') ?? [], more = { ...(turn && { r: +turn }), ...(grow && { s: +grow }) }, name = `${id}.${n++}`;
    if (tag === 'g') {
      const it = group(name, +dx, +dy, [], { ...more, ...(move && { move }), ...(a['clip-path'] && { clip: clips[/#([\w-]+)/.exec(a['clip-path'])[1]] }) });
      here.k.push(it); if (!self) stack.push({ k: it.k, ink: Object.fromEntries(['fill', 'stroke', 'stroke-width', 'stroke-linecap'].filter(k => ink[k]).map(k => [k, ink[k]])) });
      continue;
    }
    const d = tag === 'path' ? a.d : tag === 'circle' ? (([cx, cy, r]) => `M${cx - r} ${cy}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0z`)([+(a.cx ?? 0), +(a.cy ?? 0), +a.r]) : null; if (!d) continue;
    const [f, c] = [ink.fill ?? (ink.stroke ? 'none' : '#000000'), ink.stroke].map(v => long(paint(v, dyes))), shape = line(name, d, { ...(f && { f }), ...(c && { c, w: +(ink['stroke-width'] ?? 1) }), ...(a.opacity && { o: +a.opacity }) });
    here.k.push(turn || grow || +dx || +dy || move ? group(`${name}g`, +dx, +dy, [shape], { ...more, ...(move && { move: { ...move, at: middle(shape.d) } }) }) : shape);
  }
  return group(id, x, y, top.k, { s: tidy(size / 48), clip: [0, 0, 48, 48, 0] });
}
