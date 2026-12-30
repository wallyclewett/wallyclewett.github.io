// The rain radar, on the right of the screen in place of the day: the coast from above, with two hours of rain going over it.
// The app reads the pictures, works out which way the rain is going and paints it (see Rain.swift), because sums that big are slow in here.
// Everything else is the page's own: see shots.js and rain.js.
import { HERE, KM, STEP } from '../../wallyweather/rain.js';
import { pictures, KEY, TOWNS, spotAt } from '../../wallyweather/shots.js';
import { at12 } from '../../wallyweather/format.js';
import { square } from './host.js';
import { group, box, dot, line, words, wide, picture, faint } from './scene.js';

const LEFT = 736, WIDE = 1104, TOP = 205, WEST = 24, NORTH = 305, W = 464, H = 320, OUT = 24, Z = WIDE / W, TALL = Math.round(H * Z); // the part of the radar in Map/region.jpg, in its dots (see make_region.py in the page's tools), how far past it to paint because each picture slides, and points to a dot
const PACE = 5 / 12, REST = 2.2, SWAP = .5, LAST = 12 * STEP; // seconds for each ten minutes, to rest on the newest and to fade back to the start, and how much time there is
const { min, max } = Math, INK = '#ffffff', SOFT = '#a9c3d2', DARK = '#0a2233', HALO = [faint('#04182b', .8), 6];

const shots = pictures(square, list => tv.track(list));
export const loadRadar = shots.load;

/* ---------- Playing them ---------- */
let on = false, busy = false, playing = false, t = 0, since = 0, loop = []; // `t` is when the picture on show was taken, and `since` the beat the loop last began on (see tv.beat)
const times = () => loop.map(s => (s.t - loop[0].t) / STEP * PACE); // when each picture shows, in seconds from the start of the loop
const inked = s => s.wet ??= tv.paint(`rain ${s.t}`, s.d, shots.before(s) ?? null, WEST - OUT, NORTH - OUT, W + 2 * OUT, H + 2 * OUT); // whether there's anything in it
// They join from the newest back, so it always ends on the latest.
function join() {
  const all = shots.ready(), last = loop.at(-1)?.t; loop = all.slice(max(all.findLastIndex((s, i) => i && s.t - all[i - 1].t > STEP * 2 && busy), 0));
  if (loop.length && (!t || t === last || t < loop[0].t)) t = loop.at(-1).t; // stay on the newest as it changes
}
// It plays from the picture on show or, from the newest, rests there a while first.
function play() { playing = true; const at = times(); since = tv.beat() - (at[loop.findIndex(s => s.t === t)] ?? 0); }
function pause() {
  if (!playing) return; playing = false; if (loop.length < 2 || busy) return;
  const at = times(), end = at.at(-1), now = min((tv.beat() - since) % (end + REST), end); t = loop[at.reduce((best, v, i) => Math.abs(v - now) < Math.abs(at[best] - now) ? i : best, 0)].t;
}
async function fetchAll(changed) {
  if (busy) return; busy = true;
  await shots.more(() => on, () => { join(); if (on) changed(); });
  busy = false; if (on) { join(); if (playing) play(); changed(); }
}
export function open(still, changed) { on = true; playing = !still; t = 0; loop = []; join(); setTimeout(() => { if (on) fetchAll(changed); }, 400); } // the remote may only be passing over
export function close() { on = false; for (const s of shots.ready()) delete s.wet; tv.wipe(); } // each is a few megabytes
export function fresh(changed) { if (on) { const was = playing; pause(); join(); if (was) play(); fetchAll(changed); } }
export function press() { if (loop.length < 2) return; if (playing) return pause(); if (t === loop.at(-1).t) t = loop[0].t; play(); }
export function step(n) { pause(); const i = loop.findIndex(s => s.t === t); if (i >= 0) t = loop[min(max(i + n, 0), loop.length - 1)].t; }

/* ---------- What it looks like ---------- */
export const spots = () => ({ reel: [LEFT, TOP, WIDE, TALL] });
const put = ([x, y]) => [(x - WEST) * Z, (y - NORTH) * Z], home = put(HERE), FOOT = TALL - 36, FROM = 200, TO = WIDE - 118; // where the times run, along the foot
const PLAIN = [ // what never changes
  ...[25, 50].map(km => dot(`${km} km`, ...home, km / KM * Z, '#ffffff00', { edge: ['#ffffff59', 2.4] })), ...[25, 50].map(km => words(`${km}`, home[0] + km / KM * Z * .94 + 8, home[1] - km / KM * Z * .342, `${km} km`, 24, { f: '#ffffffcc', halo: HALO })),
  ...TOWNS.map(([name, lat, lon, side = '']) => { const [x, y] = put(spotAt(lat, lon)), left = /left/.test(side); return [dot(`${name} spot`, x, y, 4.5, '#ffffffd9'), words(name, x + (left ? -13 : 13), min(y + 8.5, FOOT - 33), name, 25, { a: +left, f: '#ffffffd9', halo: HALO })]; }),
  dot('here', ...home, 9, INK, { edge: [faint('#04182b', .7), 5] }), words('Caloundra', home[0] + 19, home[1] + 10, 'Caloundra', 30, { w: 600, halo: HALO }),
  line('shade', `M0 ${TALL - 150}H${WIDE}V${TALL}H0Z`, { ramp: [TALL - 150, TALL, [[0, '#04182b00'], [1, '#04182bd9']]] }),
];
const rain = (s, more) => inked(s) && picture(`rain ${s.t}`, `rain ${s.t}`, -OUT * Z, -OUT * Z, (W + 2 * OUT) * Z, (H + 2 * OUT) * Z, more);
const tidy = l => l.filter((q, i) => !i || q[0] > l[i - 1][0] || i === l.length - 1);
// Every picture slides towards the next while one fades into the other. The app plays that by itself, so nothing here can hold it up.
function reel() {
  const at = times(), end = at.at(-1), all = end + REST, { x: gx, y: gy } = shots.go, n = loop.length - 1, move = ways => ({ d: +all.toFixed(4), late: +since.toFixed(3), play: 1, ...Object.fromEntries(Object.entries(ways).map(([k, l]) => [k, tidy(l.map(([s, v]) => [+(s / all).toFixed(5), +v.toFixed(3)]))])) });
  const where = s => TO - (loop[n].t - s.t) / LAST * (TO - FROM), layers = loop.map((s, i) => {
    const a = at[i - 1] ?? 0, b = at[i], c = at[i + 1] ?? end, before = (b - a) / PACE * Z, after = (c - b) / PACE * Z;
    const slide = g => i === 0 ? [[0, 0], [c, g * after], [all - SWAP, 0], [all, 0]] : i === n ? [[0, -g * before], [a, -g * before], [b, 0], [all, 0]] : [[0, -g * before], [a, -g * before], [b, 0], [c, g * after], [all, g * after]];
    const show = i === 0 ? [[0, 1], [c / 2, .67], [c, 0], [all - SWAP, 0], [all, 1]] : i === n ? [[0, 0], [a, 0], [(a + b) / 2, .67], [b, 1], [all - SWAP, 1], [all, 0]] : [[0, 0], [a, 0], [(a + b) / 2, .67], [b, 1], [(b + c) / 2, .67], [c, 0], [all, 0]];
    return rain(s, { move: move({ x: slide(gx), y: slide(gy), o: show }) });
  });
  const clock = loop.map((s, i) => { const from = i ? (at[i - 1] + at[i]) / 2 : 0, to = i < n ? (at[i] + at[i + 1]) / 2 : all, e = .004; return words(`${s.t}`, 0, 10, at12(s.t), 28, { w: 600, a: .5, f: DARK, move: move({ o: [...(i ? [[0, 0], [from, 0], [from + e, 1]] : [[0, 1]]), ...(i < n ? [[to, 1], [to + e, 0], [all, 0]] : [[all, 1]])] }) }); });
  return { layers, x: where(loop[0]), clock, move: move({ x: [[0, 0], [end, where(loop[n]) - where(loop[0])], [all, where(loop[n]) - where(loop[0])]] }) };
}
// `say` is what the radar says is coming (see rainWords).
export function panel(say) {
  const going = playing && !busy && loop.length > 1, now = loop.find(s => s.t === t), last = loop.at(-1)?.t, r = going ? reel() : null, where = s => TO - (last - s) / LAST * (TO - FROM), head = 'Rain radar', gap = 4 + wide(head, 29, 600) + 22;
  return [
    words('head', 4, 181.6, head, 29, { w: 600, f: SOFT }), words('say', gap, 181.6, say, 29, { w: 600 }), words('source', WIDE - 4, 181.6, 'Weather data by RainViewer', 25, { a: 1, f: SOFT }),
    group('reel', 0, TOP, [
      group('view', 0, 0, [
        picture('ground', 'Map/region.jpg', 0, 0, WIDE, TALL), group('rain', 0, 0, r ? r.layers : now ? [rain(now)] : []), PLAIN,
        last && group('times', 0, FOOT, [
          group('button', 56, 0, [dot('disc', 0, 0, 25, '#ffffff26'), playing ? group('pause', 0, 0, [box('one', -9.5, -11, 6.5, 22, 2.5, INK), box('two', 3, -11, 6.5, 22, 2.5, INK)]) : group('play', 0, 0, [line('go', 'M-6-10.5L11.5 0L-6 10.5Z', { f: INK, c: INK, w: 3 })])]),
          box('bar', FROM, -2.5, TO - FROM, 5, 2.5, '#ffffff4d'), Array.from({ length: 13 }, (_, i) => dot(`dot ${i}`, where(last - i * STEP), 0, 5, loop.some(s => s.t === last - i * STEP) ? INK : '#5f7a8b')),
          group('pill', r ? r.x : where(t), 0, [group('ways', 0, 0, [line('back', 'M-90-9L-99 0L-90 9', { c: INK, w: 5 }), line('on', 'M90-9L99 0L90 9', { c: INK, w: 5 })], { o: 0, on: 'reel', lit: { o: 1 } }), box('plate', -76, -21, 152, 42, 21, INK), r ? r.clock : words('time', 0, 10, at12(t), 28, { w: 600, a: .5, f: DARK })], r && { move: r.move }),
        ]),
      ], { clip: [0, 0, WIDE, TALL, 22] }),
      box('frame', 0, 0, WIDE, TALL, 22, '#ffffff00', { edge: [INK, 5], o: 0, on: 'reel', lit: { o: 1 } }),
    ], { on: 'reel', say: `${going ? 'Playing two hours of rain' : last ? at12(t) : 'No pictures yet'}. ${say}` }),
    group('foot', 0, TOP + TALL + 38, [
      words('light', 4, 0, 'Light', 24, { f: SOFT }), KEY.map((c, i) => box(`ink ${i}`, 14 + wide('Light', 24) + i * 44, -15, 40, 15, 4, c)), words('heavy', 24 + wide('Light', 24) + 5 * 44, 0, 'Heavy', 24, { f: SOFT }),
      words('credit', WIDE - 4, 0, 'Map contains modified Copernicus Sentinel data 2026', 24, { a: 1, f: SOFT }),
    ]),
  ];
}
