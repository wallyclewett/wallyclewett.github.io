// The map panel, on the left of the screen: the compass, the beaches, and a pin wherever it's worth going.
// The app itself draws the photo, the swell and the wind under them, from what `sea` says (see Shader.swift).
import { arrange, timed } from '../../wallyweather/names.js';
import { at12, compass, speed, breeze } from '../../wallyweather/format.js';
import { sunHeight } from '../../wallyweather/model.js';
import { PATH, STRETCHES, STOPS, SPOTS } from '../../wallyweather/places.js';
import { group, dot, line, act, words, wide, faint } from './scene.js';

const PHOTO = [-3600, -8700, 5000, 5300], WATER = [-2700, -9000, 4500, 7400]; // west, north, east and south, in metres, of the app's own photo and of the page's water mask, which the swell follows
const WIDE = 726, TALL = 1080, REM = 25.5, EDGE = (WIDE - 16) / REM;    // the panel, and the size everything on it follows
const OVER = 8.3, LOW = TALL / REM - 1.4, R = 4.6, ROSE = [EDGE - R - 1.25, OVER + R + 1.2]; // where names can start and end, and the compass. In rem
const { sin, cos, abs, min, max, PI } = Math;

// Fits the beaches that are on between the date and the foot of the screen, with room for their names inside the edge and any as far east
// as the compass clear of it. The page's map does the same.
let K = 1, AT = [0, 0], fitted = null; // metres to points, and what's in the panel's top left corner
function fit(list) {
  const who = list.map(b => b.name).join(); if (who === fitted) return;
  fitted = who;
  const ys = list.map(b => b.y), [first, last] = ys.length ? [min(...ys), max(...ys)] : [-5750, 1780], [west, north, east, south] = PHOTO, clear = OVER + 2 * R + 6; // `clear` is as far down as the compass and its words reach
  const left = m => max(min(714 - 14.4 * m, east - WIDE / REM * m), west), under = m => list.filter(b => (b.x - left(m)) / m > ROSE[0] - R - 1.6); // `m` is metres to a rem
  const foot = m => max(OVER + (last - first) / m + 2.7, ...under(m).map(b => clear + (last - b.y) / m + 1.6)); // where the last name ends
  let m = 180; while (m < 300 && foot(m) > LOW) m++;
  const top = (first + last) / 2 - (OVER + LOW) / 2 * m, Y = y => (y - top) / m, hid = max(0, ...under(m).map(b => clear - Y(b.y))), down = min(hid, max(0, LOW - 1.6 - Y(last)));
  K = REM / m; AT = [left(m), max(min(top - down * m, south - TALL / REM * m), north)];
}
const X = x => (x - AT[0]) * K / REM, Y = y => (y - AT[1]) * K / REM; // in rem
const rect = ([west, north, east, south]) => [(west - AT[0]) * K, (north - AT[1]) * K, (east - west) * K, (south - north) * K].map(v => +v.toFixed(2));

// What the app needs to draw the photo, the water and the wind, with `list` the beaches that are on.
export const sea = (list, wind, wave, t) => (fit(list), { photo: rect(PHOTO), water: rect(WATER), rem: REM,
  dir: wave?.dir ?? null, period: wave?.period ?? null, high: wave?.h ?? null, wind: wind?.dir == null ? 0 : wind.speed, from: wind?.dir ?? 0, night: +min(max((-sunHeight(t) - 1) / 6, 0), 1).toFixed(3) });

// Where the names go. Televisions can trim the edges, so words keep well in.
const kept = new Map();
function place(list, more = [], [low, apart, far] = [1020 / REM, 0, []]) { // `more` is anything else to keep off, `low` is how far down words can go, `apart` is some air at the end of each name, and `far` is how much further up or down one can go
  const key = [...list.flatMap(({ b, n, say }) => [b.key ?? b.name, n, say]), more.length].join('|'), [cx, cy] = ROSE;
  if (kept.has(key)) return kept.get(key);
  const taken = [[cx - R, cy - R - .7, cx + R + .9, cy + 3.4], [cx - 3.4, cy + 3.4, cx + 3.4, cy + R + 1], [cx - 4.75, cy + R + 1, cx + 4.75, cy + R + 3.6], [0, 0, WIDE / REM, OVER], ...more], long = (name, say) => max(wide(name, 1.05, 600), wide(say, .95)) + apart;
  const spots = arrange(list.map(o => ({ ...o, x: X(o.b.x), y: Y(o.b.y), long: long(o.b.name, o.say), slim: o.b.brief && long(o.b.brief, o.say) })), { taken, first: 72 / REM, last: EDGE - .3, low, disc: { reach: 1.56, step: 2.8, gap: 1.8 }, shifts: [0, -.4, .4, -.85, .85, ...far] });
  if (kept.size > 99) kept.clear();
  kept.set(key, spots);
  return spots;
}

/* ---------- The compass ---------- */
let turn = 0;
const ring = big => { let d = ''; for (let a = 0; a < 360; a += 10) if (big === !(a % 30)) { const s = sin(a * PI / 180), c = -cos(a * PI / 180), from = R - (a % 90 ? a % 30 ? .28 : .45 : .7); d += `M${s * R * REM} ${c * R * REM}L${s * from * REM} ${c * from * REM}`; } return d; };
const TICKS = [line('fine', ring(false), { c: '#ffffffcc', w: .07 * REM }), line('bold', ring(true), { c: '#ffffffcc', w: .13 * REM })];
const NEEDLE = `M0 ${(-R + 1.15) * REM}L${1.05 * REM} ${(-R - .7) * REM}q${-1.05 * REM} ${.55 * REM} ${-2.1 * REM} 0z`;
const EDGED = [faint('#021626', .62), .24 * REM], EDGED2 = [faint('#021626', .6), .24 * REM];
export function rose(w, waiting, change) { // `change` is a southerly on its way
  const still = !w || w.speed < 1, dir = still ? null : w.dir, say = (id, y, s, z, more) => words(id, 0, y * REM, s, z * REM, { a: .5, ...more });
  if (dir != null) turn += ((dir - turn + 540) % 360 + 360) % 360 - 180; // the short way round
  return group('rose', ROSE[0] * REM, ROSE[1] * REM, [
    dot('dial', 0, 0, R * REM, faint('#042642', .42)), TICKS,
    ['N', 'E', 'S', 'W'].map((n, i) => words(n, sin(i * PI / 2) * (R - 1.2) * REM, (-cos(i * PI / 2) * (R - 1.2) + .33) * REM, n, .95 * REM, { w: 600, a: .5, f: '#ffffffd9', o: dir != null && abs((dir - i * 90 + 540) % 360 - 180) < 13 ? 0 : 1 })), // the arrow takes the letter's place
    group('needle', 0, 0, [line('head', NEEDLE, { f: '#ff6f2e', c: '#ffffff', w: .16 * REM })], { r: turn, o: dir == null ? 0 : 1, spring: 1 }),
    say('knots', 1.05, w ? speed(w.speed) : '–', 4.9, { w: 600, face: 'semi', track: -.02 }),
    say('from', 2.3, `knots${dir == null ? '' : ` ${compass(dir)}`}`, 1.1),
    say('breeze', R + 2, change ? `Southerly by ${at12(change.by)}` : !w ? waiting ? 'Loading…' : 'No wind reading' : w.seen && w.gust ? `Gusts to ${speed(w.gust)}` : breeze(w.speed), 1.2, { w: 600, halo: EDGED2, ...(change && { f: '#ffd98a' }) }), // the airport only mentions gusts well above the wind
    w && say('source', R + 3.25, w.seen ? `Airport, ${at12(w.seen.t)}` : w.gust ? `Gusts to ${speed(w.gust)}` : 'Forecast', 1, { f: '#d5ecf7', halo: EDGED2 }),
  ]);
}

/* ---------- The beaches ---------- */
export const TONE = { great: '#0a9a72', good: '#0a9a72', fair: '#3d8c75', poor: '#50708a', none: '#50708a' };
export const pin = (id, name, x, y, r, tone, more) => group(id, x, y, [dot('ring', 0, 0, r + .15 * r, '#ffffff', { shade: [faint('#00142a', .5), 6, 20] }), dot('disc', 0, 0, r, TONE[tone]), act('act', name, 0, 0, 2 * r)], more);
// Where a pin goes: at its beach or, for something that isn't at one, the first place it's near that's on the map. A boat's goes to its ramp, unless that's right beside a beach. Nowhere for the pool.
const inside = ({ x, y }) => X(x) * REM > 40 && X(x) * REM < WIDE - 30 && Y(y) > OVER + 1 && Y(y) * REM < TALL - 36;
const near = (list, p) => p.near.find(n => list.some(b => b.name === n)), ramp = (list, p) => { const q = p.activity === 'boat' && SPOTS.boat.find(q => q.pick === p.where && inside(q)), b = q && list.find(b => b.name === near(list, p)); return q && !(b && Math.hypot(X(q.x) - X(b.x), Y(q.y) - Y(b.y)) < 2.2) ? q : null; };
export const at = (list, p) => (fit(list), p.near ? ramp(list, p)?.pick ?? near(list, p) : p.beach?.x == null ? undefined : p.beach.name);
const name = (id, tx, ty, a, one, two) => [words(id, tx * REM, ty * REM, one, 1.05 * REM, { w: 600, a, halo: EDGED }), two && words(`${id} say`, tx * REM, (ty + 1.1) * REM, two, .95 * REM, { a, f: '#d5ecf7', halo: EDGED })];
const small = (id, x, y) => dot(`${id} spot`, x * REM, y * REM, .4 * REM, '#ffffff', { edge: [faint('#021626', .55), .16 * REM] });
const route = (id, points, w, c) => { const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x) * REM} ${Y(y) * REM}`).join(''); return [line(`${id} bed`, d, { c: faint('#021626', .5), w: w + 5 }), line(id, d, { c, w })]; }; // along the water

// A thin box every so often along the path, for names to keep off.
const along = () => PATH.slice(1).flatMap(([x, y], i) => { const [a, b, c, d] = [X(PATH[i][0]), Y(PATH[i][1]), X(x), Y(y)], n = Math.ceil(Math.hypot(c - a, d - b) / .5); return Array.from({ length: n }, (_, k) => { const u = (k + .5) / n, h = Math.hypot(c - a, d - b) / n / 2, [e, f] = [a + (c - a) * u, b + (d - b) * u]; return [e - h, f - .1, e + h, f + .1]; }); });

// While the remote's on one of the shore's own five, its spots take the beaches' place: its ramps, jetties, playgrounds or gyms and, for running and riding, how far along the path you'd be.
function guide(p, off) {
  const stops = /run|bike/.test(p.activity) ? STOPS.map(([x, y, name, say]) => ({ x, y, name, say })) : [], own = SPOTS[p.activity].map(({ x, y, pick, label: [name = '', say] = [] }) => ({ x, y, pick, name, say: p.activity !== 'boat' && typeof say === 'string' ? say : '', own: true }));
  const best = p.rating !== 'Poor' && own.find(q => q.pick && q.pick === p.where), here = best && { ...best, name: best.name || p.where }; // the one it's rated for has its pin
  const all = [...(here ? [here] : []), ...[...stops, ...own.filter(q => q !== best)].map(q => here && q.name === here.name ? { ...q, name: '' } : q)].filter(inside), bare = all.filter(q => !q.name);
  const mark = (id, q, x, y) => q === here ? pin(id, p.activity, x * REM, y * REM, 1.3 * REM, p.rating.toLowerCase()) : q.own ? dot(id, x * REM, y * REM, 10, '#ffcf6b', { edge: ['#0a2f49', 4] }) : small(id, x, y);
  return group(`${p.activity} guide`, 0, 0, [
    p.activity === 'run' && STRETCHES[p.where] && route('best', STRETCHES[p.where], 8, '#ffe2a0'), bare.map((q, i) => mark(`bare ${i}`, q, X(q.x), Y(q.y))),
    place(all.filter(q => q.name).map(b => ({ b, n: +(b === here), say: b.say ?? '' })), [...off, ...bare.map(q => [X(q.x) - .6, Y(q.y) - .6, X(q.x) + .6, Y(q.y) + .6])], [1030 / REM, .3, [-1.3, 1.3, -1.7, 1.7]]).map(({ b, words: one, say, x, y, tx, ty, a }, i) => [mark(`mark ${i}`, b, x, y), name(`name ${i}`, tx, ty, a, one, say)]),
  ]);
}
// `list` is the beaches that are on, `pins` what's worth doing at the moment in view, and `h` has when the lake fills, the sandbank's tide and the dog walk. `path` is whether to show it, and `only` is the shore's own that the remote's on.
export function beaches(list, pins, h, path = false, only = null) {
  fit(list);
  const busy = new Map(), off = path ? along() : []; for (const p of pins) { const name = at(list, p); if (name) busy.set(name, [...(busy.get(name) ?? []), p]); }
  const ramps = pins.map(p => ramp(list, p)).filter(Boolean).map(({ x, y, pick }) => ({ x, y, key: pick, name: '' })), count = b => busy.get(b.key ?? b.name)?.length ?? 0; // a ramp has a pin and no name
  return group('beaches', 0, 0, [path && route('path', PATH, 4.4, '#ffcf6b'), group('shown', 0, 0, place([...list, ...ramps].map(b => ({ b, n: count(b), say: b.key ? '' : timed(b, h, list) })), off).sort((a, b) => a.y - b.y).map(({ b, n, words: one, say, x, y, tx, ty, a, side }) => [
    !n && small(b.name, x, y), one && name(b.name, tx, ty, a, one, say),
    (busy.get(b.key ?? b.name) ?? []).map((p, i) => pin(`${b.key ?? b.name} ${p.activity}`, p.activity, (x + side * i * 2.8) * REM, y * REM, 1.2 * REM, p.rating.toLowerCase(), { on: p.activity, lit: { s: 1.13 } })),
  ]), { o: only ? 0 : 1 }), only && guide(only, off)]);
}
