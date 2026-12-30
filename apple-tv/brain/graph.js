// For graphs of any size: the line to draw, and where the words on it can go.
import { HOUR } from '../../wallyweather/format.js';

/* ---------- Room for words ---------- */
// Boxes are [left, top, right, bottom]. A spot is where words can go, and what it costs to put them there.
export const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
export const spot = (x, y, w, z, a, more) => ({ x, y, a, box: [x - w * a, y - .78 * z, x + w * (1 - a), y + .22 * z], ...more });
// The spot that hides the least of what's `taken`. `touch` is the cost of touching anything at all, and `room` is as far as they can go.
export const least = (list, taken, room, touch = 0) => list.map((c, i) => { const [l, t, r, b] = c.box; return { ...c, cost: (c.cost ?? 0) + i * .01 + taken.reduce((s, q) => { const o = over(c.box, q); return o ? s + touch + o / 30 : s; }, 0) + 50 * (Math.max(0, room[0] - l) + Math.max(0, r - room[2]) + Math.max(0, room[1] - t) + Math.max(0, b - room[3])) }; }).reduce((a, b) => b.cost < a.cost ? b : a);
// Finds several their spots: each takes its best in turn, three times over, so the first can make room for the last.
export const settle = (items, taken, room, touch) => { const at = []; for (let n = 0; n < 3; n++) items.forEach((spots, i) => { at[i] = least(spots, [...taken, ...at.filter((_, j) => j !== i).map(q => q.box)], room, touch); }); return at; };

/* ---------- The line ---------- */
// From `a` to `b`: measured by `list` up to now, then the forecast. `value` finds either, and `live` is right now's. If the last reading is older than `late` seconds, the forecast fills in.
export function trace(m, [a, b], list, value, live, late) {
  const said = m.f.hours.filter(h => h.t >= a - HOUR && h.t <= b + HOUR).map(h => [h.t, value(h)]).filter(q => q[1] != null); if (m.now < a) return { seen: [], next: said };
  const seen = (list ?? []).filter(o => o.t >= a - 1800 && o.t <= m.now).map(o => [o.t, value(o)]), here = live == null ? [] : [[m.now, live]], last = seen.at(-1)?.[0] ?? -Infinity, fresh = m.now - last < late;
  return { seen, here, fresh, next: [...(fresh ? [] : [...seen.slice(-1), ...said.filter(h => h[0] > last + 600 && h[0] < m.now - 600)]), ...here, ...said.filter(h => h[0] > m.now + 600)] };
}
export const across = (p, foot) => px => { const i = p.findIndex(q => q[0] >= px), [a, b] = [p[i - 1], p[i]]; return !b ? p.at(-1)?.[1] ?? foot : !a ? b[1] : a[1] + (b[1] - a[1]) * (px - a[0]) / (b[0] - a[0] || 1); }; // how high a line is at `px`
export const walls = (at, wide, near = 6) => Array.from({ length: wide / 8 }, (_, i) => { const [p, q] = [at(i * 8), at(i * 8 + 8)]; return [i * 8, Math.min(p, q) - near, i * 8 + 8, Math.max(p, q) + near]; }); // where a line runs, for words to keep off
