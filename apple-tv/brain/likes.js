// The switches, on the right of the screen in place of the day: what you do on the water and on the shore, in the same places as their cards, then where, north to south.
// Whatever is switched off isn't rated, planned for or marked on the map.
import { BEACHES, BANK } from '../../wallyweather/beaches.js';
import { SHORE } from '../../wallyweather/shore.js';
import { SETS, nameOf } from './look.js';
import { group, box, dot, act, words, fit, faint } from './scene.js';

const LEFT = 736, WIDE = 1104, TOP = 199, W = 352, H = 64, ACROSS = 376, DOWN = 73, HEAD = 43, FEW = 3; // `HEAD` is the room for a heading, and `FEW` how many go in a row
const INK = '#ffffff', SOFT = '#a9c3d2', DARK = '#0a2233', GO = '#2fc796';
const PLACES = BEACHES.map(b => b.name);
const HEADS = [], CELLS = []; let foot = TOP;
for (const [head, list, does] of [['Water', SETS.water, true], ['Shore', SETS.shore, true], ['Beaches', PLACES, false]]) {
  HEADS.push([head, foot - 17.4]);
  list.forEach((k, i) => CELLS.push({ k, act: does ? k : null, name: does ? nameOf(k) : k, x: ACROSS * (i % FEW), y: foot + DOWN * Math.floor(i / FEW) }));
  foot += DOWN * Math.ceil(list.length / FEW) + HEAD;
}
const ALL = { x: 0, y: foot - HEAD + 9, w: WIDE, h: 62 };
export const last = `like ${CELLS.findLast(c => !c.x).k}`; // where the remote goes from the button at the foot, once it has gone

/* ---------- What's off ---------- */
export const off = new Set(); // activities by their key, and beaches by name
export const beaches = () => BEACHES.filter(b => !off.has(b.name));
export function recall() { off.clear(); try { for (const k of JSON.parse(tv.saved('off') || '[]')) off.add(k === 'bank' ? BANK : k); } catch { /* unreadable */ } } // the sandbank was an activity once: if it was off then, the beach is off now
export function flip(k) { // 'all' switches everything on
  if (k === 'all') off.clear(); else if (!off.delete(k)) off.add(k);
  tv.save('off', JSON.stringify([...off]));
}

/* ---------- What it looks like ---------- */
export const spots = () => ({ ...Object.fromEntries(CELLS.map(c => [`like ${c.k}`, [LEFT + c.x, c.y, W, H]])), ...(off.size && { 'like all': [LEFT, ALL.y, ALL.w, ALL.h] }) });
// `acts` is the activities that have somewhere to go. Most of the shore's go by a path or a ramp, so they always do.
export const panel = acts => [
  HEADS.map(([s, y]) => words(s, 4, y, s, 29, { w: 600, f: SOFT })), words('hint', WIDE - 4, HEADS[0][1], 'Switch off what you don’t want to see', 26, { a: 1, f: SOFT }),
  CELLS.map(({ k, act: a, name, x, y }) => {
    const id = `like ${k}`, on = !off.has(k), lost = a && on && !SHORE.includes(a) && !acts.includes(a), l = -W / 2, text = l + (a ? 78 : 22), room = W / 2 - 92 - text, foot = lost ? -3 : 10.2;
    const face = (key, ink, soft, more) => group(key, 0, 0, [words('name', text, foot, name, 29, { w: 600, f: on ? ink : soft, ...fit(name, room, 29, 600) }), lost && words('why', text, 23, 'Beaches off', 24, { f: soft })], more);
    return group(id, x + W / 2, y + H / 2, [
      box('plate', l, -H / 2, W, H, 22, '#ffffff13'), box('white', l, -H / 2, W, H, 22, '#f5f9fa', { o: 0, on: id, lit: { o: 1 }, shade: [faint('#000812', .6), 22, 44] }),
      a && group('icon', l + 40, 0, [dot('disc', 0, 0, 26, on && !lost ? '#0a9a72' : '#50708a'), act('act', a, 0, 0, 52)]),
      face('dim', INK, SOFT, { on: id, lit: { o: 0 } }), face('lit', DARK, '#5a7280', { o: 0, on: id, lit: { o: 1 } }),
      group('switch', W / 2 - 46, 0, [box('track', -32, -19, 64, 38, 19, on ? GO : '#7b93a3'), dot('knob', on ? 13 : -13, 0, 15.5, INK, { shade: [faint('#00142a', .4), 3, 8] })]),
    ], { on: id, lit: { s: 1.05 }, say: `${name}, ${on ? lost ? 'on, but its beaches are off' : 'on' : 'off'}` });
  }),
  off.size && group('like all', ALL.w / 2, ALL.y + ALL.h / 2, [
    box('plate', -ALL.w / 2, -ALL.h / 2, ALL.w, ALL.h, 31, '#ffffff13'), box('white', -ALL.w / 2, -ALL.h / 2, ALL.w, ALL.h, 31, '#f5f9fa', { o: 0, on: 'like all', lit: { o: 1 }, shade: [faint('#000812', .6), 22, 44] }),
    words('dim', 0, 11, 'Switch everything on', 32, { w: 600, a: .5, on: 'like all', lit: { o: 0 } }), words('dark', 0, 11, 'Switch everything on', 32, { w: 600, a: .5, f: DARK, o: 0, on: 'like all', lit: { o: 1 } }),
  ], { on: 'like all', lit: { s: 1.02 } }),
];
