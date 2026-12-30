// A day's sunrise, sunset, moonrise and moonset, on the right of the screen in place of the rest of it. The sky that way goes across the top, painted from the forecast, with the bearings along its foot.
// Under it go the clouds, where to look and when, beside the day's four to choose from. The sums and the words are the page's own: see skies.js and skyline.js.
// The app paints the sky itself (see Skyline.swift), because sums that big are slow in here.
import { moonAt } from '../../wallyweather/model.js';
import { horizonIcon } from '../../wallyweather/icons.js';
import { skies } from '../../wallyweather/skies.js';
import { at12 } from '../../wallyweather/format.js';
import { group, box, line, words, wide, fit, icon, faint } from './scene.js';

const LEFT = 736, WIDE = 1104, TOP = 205, TALL = 440, REM = WIDE / 30, FLOOR = Math.round(TALL * .66), BASE = TALL - 1.85 * REM, ACROSS = 59; // the picture, where its horizon and its bearings go, and how many degrees across it is
const LIST = { x: 752, y: 667, w: 352, h: 80, down: 91 }, ROOM = 728; // the four, and the width of the words beside them
const INK = '#ffffff', SOFT = '#a9c3d2', DARK = '#0a2233', GO = '#35d3a0', NAMES = { 0: 'North', 45: 'North-east', 90: 'East', 135: 'South-east', 180: 'South', 225: 'South-west', 270: 'West', 315: 'North-west' };
const { min, max } = Math, good = r => /Good|Great/.test(r ?? '');

export const spots = (m, s) => Object.fromEntries(skies(m, s.day).map((e, i) => [`sky ${e.key}`, [LEFT + LIST.x, LIST.y + i * LIST.down, LIST.w, LIST.h]]));

/* ---------- The sky ---------- */
const start = e => 45 * Math.floor(e.to / 45) - 7; // the bearing at the left edge
const scene = e => { const { low, mid, high, gap, wet, sun, full, tilt, turn, wide } = e.sky; return { moon: e.key.startsWith('moon'), to: e.to, first: start(e), over: e.over, rating: e.rating, t: e.t, low, mid, high, gap, wet: !!wet, sun, full, tilt, turn, wide, floor: FLOOR, rem: REM }; };
function view(e, next) { // `next` is whichever may be wanted next, for the app to have ready
  const first = start(e), x = b => (b - first) / ACROSS * WIDE, half = 1.5 * REM, at = min(max(x(e.to), half + .3 * REM), WIDE - half - .3 * REM);
  const marks = Array.from({ length: ACROSS }, (_, i) => first + i + 1).filter(b => b % 5 === 0), d = marks.map(b => `M${x(b)} ${BASE}v${(b % 45 ? .32 : .58) * REM}`).join('');
  return group('view', 0, TOP, [
    box('bed', 0, 0, WIDE, TALL, 22, '#16324a'),
    { t: 's', id: 'sky', x: 0, y: 0, w: WIDE, h: TALL, r: 22, view: scene(e), soon: next.map(scene) },
    group('ways', 0, 0, [
      box('band', 0, BASE, WIDE, TALL - BASE, 0, faint('#04182b', .36)), line('marks', d, { c: '#ffffff9e', w: 2.6 }),
      marks.filter(b => b % 45 === 0).map(b => { const name = NAMES[b % 360], w = wide(name, 32, 600) / 2, to = min(max(x(b), w + 18), WIDE - w - 18); return Math.abs(to - at) > half + w + 8 && words(name, to, BASE + 1.42 * REM, name, 32, { w: 600, a: .5 }); }),
      line('needle', `M${x(e.to)} ${FLOOR + .2 * REM}V${BASE + .3 * REM}`, { c: INK, w: 4.2 }), box('plate', at - half, BASE + .2 * REM, 2 * half, 1.4 * REM, .7 * REM, INK), words('to', at, BASE + 1.25 * REM, `${e.to}°`, 37, { w: 600, a: .5, f: DARK }),
    ], { clip: [0, 0, WIDE, TALL, 22] }),
  ]);
}

/* ---------- The words, and the four ---------- */
const told = e => [[e.label, e.head, e.more, e.rating], ['Where to look', `${e.to}°, ${e.way}`, e.spot], [e.third.label, e.third.head, e.third.more]];
const tag = rating => { const w = wide(rating, 32, 600) + 44, fine = good(rating); return { w, k: group('tag', ROOM - w, 34, [box('plate', 0, 0, w, 54, 27, rating === 'Great' ? '#0a9a72' : '#ffffff00', rating === 'Great' ? {} : { edge: [fine ? GO : '#7f9bab', 2.6] }), words('say', w / 2, 38.2, rating, 32, { w: 600, a: .5, f: rating === 'Great' ? INK : fine ? GO : '#d5e2ea' })]) }; };
const rows = e => told(e).map(([label, head, more, rating], i) => { const t = rating && tag(rating), room = ROOM - 4 - (t ? t.w + 24 : 0); return group(`row ${i}`, 0, LIST.y + i * 118, [
  i > 0 && box('rule', 4, -7, ROOM - 4, 1.6, 0, '#ffffff24'), words('label', 4, 25, label, 26, { f: SOFT }), words('head', 4, 63, head, 34, { w: 600, ...fit(head, room, 34, 600) }), more && words('more', 4, 97, more, 27, { f: '#d5e2ea', ...fit(more, room, 27) }), t && t.k,
]); });
const list = all => all.map((e, i) => {
  const id = `sky ${e.key}`, l = -LIST.w / 2, text = l + 84, end = -l - 20, when = `${at12(e.t)}, ${e.to}°`;
  const face = (key, ink, rate, soft, more) => group(key, 0, 0, [words('name', text, -5, e.name, 30, { w: 600, f: ink }), e.rating && words('rate', end, -5, e.rating, 27, { w: 600, a: 1, f: rate }), words('when', text, 26, when, 26, { f: soft })], more);
  return group(id, LIST.x + LIST.w / 2, LIST.y + i * LIST.down + LIST.h / 2, [
    box('plate', l, -LIST.h / 2, LIST.w, LIST.h, 24, '#ffffff13'), box('white', l, -LIST.h / 2, LIST.w, LIST.h, 24, '#f5f9fa', { o: 0, on: id, lit: { o: 1 }, shade: [faint('#000812', .6), 22, 44] }),
    icon('icon', horizonIcon(e.key, moonAt(e.t).age), l + 16, -28, 56),
    face('dim', INK, good(e.rating) ? GO : SOFT, SOFT, { on: id, lit: { o: 0 } }), face('lit', DARK, good(e.rating) ? '#08775b' : '#3f5a69', '#3f5a69', { o: 0, on: id, lit: { o: 1 } }),
  ], { on: id, lit: { s: 1.04 }, say: [`${e.name}, ${e.when}`, e.rating, ...told(e).flatMap(([, head, more]) => [head, more])].filter(Boolean).join('. ') });
});
// `s.on` is the one the remote's on, and left and right go between today and tomorrow.
export function panel(m, s) {
  const all = skies(m, s.day), e = all.find(e => s.on === `sky ${e.key}`) ?? all.find(e => e.key === 'sunset'), other = s.day ? 'Today' : 'Tomorrow', w = wide(other, 27);
  return [
    words('name', 4, 181.6, e.name, 29, { w: 600, f: SOFT }), words('when', 4 + wide(e.name, 29, 600) + 22, 181.6, e.when, 29, { w: 600 }),
    s.day ? [line('back', `M${WIDE - 14 - w - 9} 163L${WIDE - 14 - w - 18} 172L${WIDE - 14 - w - 9} 181`, { c: SOFT, w: 4 }), words('other', WIDE - 8, 181.6, other, 27, { a: 1, f: SOFT })] : [words('other', WIDE - 30, 181.6, other, 27, { a: 1, f: SOFT }), line('on', `M${WIDE - 17} 163L${WIDE - 8} 172L${WIDE - 17} 181`, { c: SOFT, w: 4 })],
    view(e, [...all.filter(q => q !== e), ...skies(m, 1 - s.day).filter(q => q.key === e.key)]), rows(e), list(all),
  ];
}
