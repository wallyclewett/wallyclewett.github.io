// The map panel, on the left of the screen: the compass, the beaches, and a pin wherever it's worth going.
// The app itself draws the photo, the swell and the wind under them, from what `sea` says (see Shader.swift).
import { BEACHES } from '../../wallyweather/beaches.js';
import { arrange, timed } from '../../wallyweather/names.js';
import { at12, compass, speed, breeze } from '../../wallyweather/format.js';
import { sunHeight } from '../../wallyweather/model.js';
import { group, dot, line, act, words, wide, faint } from './scene.js';

const PHOTO = [-3400, -8400, 4100, 2700], WATER = [-2700, -9000, 4500, 7400]; // west, north, east and south, in metres, of the app's own photo and of the page's water mask, which the swell follows
const WIDE = 726, TALL = 1080, REM = 25.5, EDGE = (WIDE - 16) / REM;    // the panel, and the size everything on it follows
const OVER = 8.3, LOW = TALL / REM - 1.4, R = 4.6, ROSE = [EDGE - R - 1.25, OVER + R + 1.2]; // where names can start and end, and the compass. In rem
const { sin, cos, abs, min, max, PI } = Math;

// Fits the beaches, Wurtulla to Bribie, between the date and the foot of the screen, with room for their names inside the edge.
const FIRST = -5750, LAST = 1780, K = REM * (LOW - OVER - 2.7) / (LAST - FIRST), AT = [-3300, (FIRST + LAST) / 2 - (OVER + LOW) / 2 * REM / K]; // points to a metre, and what's in the panel's top left corner
const X = x => (x - AT[0]) * K / REM, Y = y => (y - AT[1]) * K / REM; // in rem
const rect = ([west, north, east, south]) => [(west - AT[0]) * K, (north - AT[1]) * K, (east - west) * K, (south - north) * K].map(v => +v.toFixed(2));

// What the app needs to draw the photo, the water and the wind.
export const sea = (wind, wave, t) => ({ photo: rect(PHOTO), water: rect(WATER), rem: REM,
  dir: wave?.dir ?? null, period: wave?.period ?? null, high: wave?.h ?? null, wind: wind?.dir == null ? 0 : wind.speed, from: wind?.dir ?? 0, night: +min(max((-sunHeight(t) - 1) / 6, 0), 1).toFixed(3) });

// Where the names go. Televisions can trim the edges, so words keep well in.
const kept = new Map();
function place(list) {
  const key = list.flatMap(({ n, say }) => [n, say]).join('|'), [cx, cy] = ROSE;
  if (kept.has(key)) return kept.get(key);
  const taken = [[cx - R, cy - R - .7, cx + R + .9, cy + 3.4], [cx - 3.4, cy + 3.4, cx + 3.4, cy + R + 1], [cx - 4.3, cy + R + 1, cx + 4.3, cy + R + 3.6], [0, 0, WIDE / REM, OVER]];
  const spots = arrange(list.map(o => ({ ...o, x: X(o.b.x), y: Y(o.b.y), long: max(wide(o.b.name, 1.05, 600), wide(o.say, .95)) })), { taken, first: 80 / REM, last: EDGE - .3, low: 1020 / REM, disc: { reach: 1.56, step: 2.8, gap: 1.8 }, shifts: [0, -.4, .4, -.85, .85] });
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
export function rose(w, waiting) {
  const still = !w || w.speed < 1, dir = still ? null : w.dir, say = (id, y, s, z, more) => words(id, 0, y * REM, s, z * REM, { a: .5, ...more });
  if (dir != null) turn += ((dir - turn + 540) % 360 + 360) % 360 - 180; // the short way round
  return group('rose', ROSE[0] * REM, ROSE[1] * REM, [
    dot('dial', 0, 0, R * REM, faint('#042642', .42)), TICKS,
    ['N', 'E', 'S', 'W'].map((n, i) => words(n, sin(i * PI / 2) * (R - 1.2) * REM, (-cos(i * PI / 2) * (R - 1.2) + .33) * REM, n, .95 * REM, { w: 600, a: .5, f: '#ffffffd9', o: dir != null && abs((dir - i * 90 + 540) % 360 - 180) < 13 ? 0 : 1 })), // the arrow takes the letter's place
    group('needle', 0, 0, [line('head', NEEDLE, { f: '#ff6f2e', c: '#ffffff', w: .16 * REM })], { r: turn, o: dir == null ? 0 : 1, spring: 1 }),
    say('knots', 1.05, w ? speed(w.speed) : '–', 4.9, { w: 600, face: 'semi', track: -.02 }),
    say('from', 2.3, `knots${dir == null ? '' : ` ${compass(dir)}`}`, 1.1),
    say('breeze', R + 2, !w ? waiting ? 'Loading…' : 'No wind reading' : w.seen && w.gust ? `Gusts to ${speed(w.gust)}` : breeze(w.speed), 1.2, { w: 600, halo: EDGED2 }), // the airport only mentions gusts well above the wind
    w && say('source', R + 3.25, w.seen ? `Airport, ${at12(w.seen.t)}` : w.gust ? `Gusts to ${speed(w.gust)}` : 'Forecast', 1, { f: '#d5ecf7', halo: EDGED2 }),
  ]);
}

/* ---------- The beaches ---------- */
export const TONE = { great: '#0a9a72', good: '#0a9a72', fair: '#3d8c75', poor: '#50708a', none: '#50708a' };
export const pin = (id, name, x, y, r, tone, more) => group(id, x, y, [dot('ring', 0, 0, r + .15 * r, '#ffffff', { shade: [faint('#00142a', .5), 6, 20] }), dot('disc', 0, 0, r, TONE[tone]), act('act', name, 0, 0, 2 * r)], more);
// `pins` is what's worth doing at the moment in view, and `h` has when the lake fills, the sandbank's tide and the dog walk.
export function beaches(pins, h) {
  const busy = new Map(); for (const p of pins) if (p.beach.x != null) busy.set(p.beach.name, [...(busy.get(p.beach.name) ?? []), p]);
  return group('beaches', 0, 0, place(BEACHES.map(b => ({ b, n: busy.get(b.name)?.length ?? 0, say: timed(b, h) }))).sort((a, b) => a.y - b.y).map(({ b, n, say, x, y, tx, ty, a, side }) => [
    !n && dot(`${b.name} spot`, x * REM, y * REM, .4 * REM, '#ffffff', { edge: [faint('#021626', .55), .16 * REM] }),
    words(b.name, tx * REM, ty * REM, b.name, 1.05 * REM, { w: 600, a, halo: EDGED }),
    say && words(`${b.name} say`, tx * REM, (ty + 1.1) * REM, say, .95 * REM, { a, f: '#d5ecf7', halo: EDGED }),
    (busy.get(b.name) ?? []).map((p, i) => pin(`${b.name} ${p.activity}`, p.activity, (x + side * i * 2.8) * REM, y * REM, 1.2 * REM, p.rating.toLowerCase(), { on: p.activity, lit: { s: 1.13 } })),
  ]));
}
