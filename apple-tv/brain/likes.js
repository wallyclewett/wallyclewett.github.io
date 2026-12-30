// The switches, on the right of the screen in place of the day: what you do in the first column, then where, north to south.
// Whatever is switched off isn't rated, planned for or marked on the map.
import { BEACHES } from '../../wallyweather/beaches.js';
import { outing } from '../../wallyweather/words.js';
import { group, box, dot, act, words, fit, faint } from './scene.js';

const LEFT = 736, WIDE = 1104, TOP = 205, W = 352, H = 92, ACROSS = 376, DOWN = 104, ROWS = 7, ALL = { x: 0, y: TOP + ROWS * DOWN, w: WIDE, h: 66 };
const INK = '#ffffff', SOFT = '#a9c3d2', DARK = '#0a2233', GO = '#2fc796';
const DOES = ['surf', 'swim', 'paddle', 'sail', 'bank', 'pool', 'walk'], PLACES = BEACHES.filter(b => !b.bank); // the sandbank goes with its activity
const CELLS = [...DOES.map((k, i) => ({ k, act: k, name: k === 'walk' ? 'Dog walk' : outing({ activity: k })[0], x: 0, y: TOP + i * DOWN })), ...PLACES.map((b, i) => ({ k: b.name, name: b.name, x: ACROSS * (1 + Math.floor(i / ROWS)), y: TOP + i % ROWS * DOWN }))];

/* ---------- What's off ---------- */
export const off = new Set(); // activities by their key, and beaches by name
export const beaches = () => BEACHES.filter(b => !off.has(b.bank ? 'bank' : b.name));
export function recall() { off.clear(); try { for (const k of JSON.parse(tv.saved('off') || '[]')) off.add(k); } catch { /* unreadable */ } }
export function flip(k) { // 'all' switches everything on
  if (k === 'all') off.clear(); else if (!off.delete(k)) off.add(k);
  tv.save('off', JSON.stringify([...off]));
}

/* ---------- What it looks like ---------- */
export const spots = () => ({ ...Object.fromEntries(CELLS.map(c => [`like ${c.k}`, [LEFT + c.x, c.y, W, H]])), ...(off.size && { 'like all': [LEFT, ALL.y, ALL.w, ALL.h] }) });
const HEAD = [['Activities', 4, 0], ['Beaches', ACROSS + 4, 0]];
// `acts` is the activities that have somewhere to go.
export const panel = acts => [
  HEAD.map(([s, x]) => words(s, x, 181.6, s, 29, { w: 600, f: SOFT })), words('hint', WIDE - 4, 181.6, 'Switch off what you don’t want to see', 26, { a: 1, f: SOFT }),
  CELLS.map(({ k, act: a, name, x, y }) => {
    const id = `like ${k}`, on = !off.has(k), lost = a && on && !acts.includes(a), l = -W / 2, text = l + (a ? 96 : 22), room = W / 2 - 94 - text, foot = lost ? -3 : 10.2;
    const face = (key, ink, soft, more) => group(key, 0, 0, [words('name', text, foot, name, 29, { w: 600, f: on ? ink : soft, ...fit(name, room, 29, 600) }), lost && words('why', text, 29, 'Beaches off', 25, { f: soft })], more);
    return group(id, x + W / 2, y + H / 2, [
      box('plate', l, -H / 2, W, H, 26, '#ffffff13'), box('white', l, -H / 2, W, H, 26, '#f5f9fa', { o: 0, on: id, lit: { o: 1 }, shade: [faint('#000812', .6), 22, 44] }),
      a && group('icon', l + 52, 0, [dot('disc', 0, 0, 32, on && !lost ? '#0a9a72' : '#50708a'), act('act', a, 0, 0, 64)]),
      face('dim', INK, SOFT, { on: id, lit: { o: 0 } }), face('lit', DARK, '#5a7280', { o: 0, on: id, lit: { o: 1 } }),
      group('switch', W / 2 - 46, 0, [box('track', -32, -19, 64, 38, 19, on ? GO : '#7b93a3'), dot('knob', on ? 13 : -13, 0, 15.5, INK, { shade: [faint('#00142a', .4), 3, 8] })]),
    ], { on: id, lit: { s: 1.05 }, say: `${name}, ${on ? lost ? 'on, but its beaches are off' : 'on' : 'off'}` });
  }),
  off.size && group('like all', ALL.w / 2, ALL.y + ALL.h / 2, [
    box('plate', -ALL.w / 2, -ALL.h / 2, ALL.w, ALL.h, 33, '#ffffff13'), box('white', -ALL.w / 2, -ALL.h / 2, ALL.w, ALL.h, 33, '#f5f9fa', { o: 0, on: 'like all', lit: { o: 1 }, shade: [faint('#000812', .6), 22, 44] }),
    words('dim', 0, 11, 'Switch everything on', 32, { w: 600, a: .5, on: 'like all', lit: { o: 0 } }), words('dark', 0, 11, 'Switch everything on', 32, { w: 600, a: .5, f: DARK, o: 0, on: 'like all', lit: { o: 1 } }),
  ], { on: 'like all', lit: { s: 1.02 } }),
];
