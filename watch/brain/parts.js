// The small pieces that the complications and the app's screens are drawn with. Colours go by name: see inks.js.
import { SAIL_RANGE } from '../../wallyweather/rules.js';
import { BRIEFLY, outing } from '../../wallyweather/words.js';
import { NAMES } from '../../wallyweather/shore.js';
import { MANY, STAR } from '../../wallyweather/stars.js';
import { HOUR, at12, clock, compass } from '../../wallyweather/format.js';
import { group, dot, line, act, words, fit } from '../../apple-tv/brain/scene.js';

const { sin, cos, PI, max, min, ceil } = Math;
export const [LOW, HIGH] = [SAIL_RANGE[0] - .5, SAIL_RANGE[1] + .5]; // the wind you like, as it rounds
export const sails = m => m.acts.includes('sail'), liked = (m, kn) => sails(m) && kn != null && kn >= LOW && kn < HIGH, wayOf = v => v?.speed >= 1 && v.dir != null ? compass(v.dir) : ''; // light air has no direction to speak of
export const zones = (m, foot, top, stop) => [foot, top, sails(m) ? [[0, 'wind'], [stop(LOW), 'wind'], [stop(LOW), 'go'], [stop(HIGH), 'go'], [stop(HIGH), 'wind'], [1, 'wind']] : [[0, 'wind'], [1, 'wind']]]; // the wind's line: green in the wind you like, unless sailing's off
const BRIEF = { 'Cloudy here and further out': 'Cloudy all round', 'High cloud to catch the light': 'High cloud to colour', 'Cloud to catch the light': 'Cloud to colour' };
export const skyOf = e => BRIEF[e.head] ?? e.head; // what the clouds do for a sunrise or sunset, in fewer words where the page's would come out too small
export const count = p => MANY[p?.rating] ?? 0, nameOf = a => NAMES[a] ?? { walk: 'Dog walk' }[a] ?? outing({ activity: a })[0], brief = a => BRIEFLY[a] ?? nameOf(a); // `brief` is for where there's only room for a word
export const bare = t => clock(Math.round(t / 60) * 60).replace(/\s?[ap]m$/, ''), short = t => at12(t).replace(/\u00a0[ap]m$/, ''); // 6:44, and 6 or 6:30

// Words at `x`, `y`: size, weight, colour, and where x falls (0 at the start, .5 in the middle, 1 at the end).
export const say = (id, x, y, s, z, w, f, a = .5) => s !== '' && words(id, x, y, s, z, { w, f, a });
export const into = (id, x, y, s, room, z, w, f, a = .5, least = 9) => say(id, x, y, s, fit(s, room, z, w, least).z, w, f, a); // smaller if there isn't room

export const at = (cx, cy, r, deg) => [cx + r * sin(deg * PI / 180), cy - r * cos(deg * PI / 180)]; // clockwise from the top, like a compass
export const arc = (cx, cy, r, from, to) => { const n = max(1, ceil((to - from) / 170)), step = (to - from) / n, p = i => at(cx, cy, r, from + i * step).join(' '); return `M${p(0)}${Array.from({ length: n }, (_, i) => `A${r} ${r} 0 0 1 ${p(i + 1)}`).join('')}`; };
export const arrow = (id, x, y, dir, f, s, more) => group(id, x, y, [line('arrow', 'M0-9L6.8 7.4 0 3.6-6.8 7.4z', { f })], { s, r: (dir + 180) % 360, ...more }); // it flies the way the wind blows
// A ring round `x`, `y`, broken by a gap at each of `dirs` for an arrow. With no arrows it's whole.
export const ring = (x, y, r, dirs, gap, look) => { const list = [...dirs].sort((a, b) => a - b); return list.length ? list.map((d, i) => [d + gap, (list[i + 1] ?? list[0] + 360) - gap]).map(([a, b], i) => b > a && line(`ring${i ? ` ${i}` : ''}`, arc(x, y, r, a, b), look)) : line('ring', arc(x, y, r, 0, 360), look); };
// Where a southerly on its way comes from, unless the wind's arrow is there already.
export const soon = m => m.change && !(wayOf(m.live.wind) && Math.abs(m.live.wind.dir - 180) < 30) ? 180 : null;
export const way = (id, x, y, up, f, s = 1) => group(id, x, y, [line('arrow', 'M0-4.6L4.3 2.8H-4.3Z', { f })], { s, r: up ? 0 : 180 }); // rising or falling
export const water = (w, y, high, foot, waves = 1) => { const n = 2 * waves, step = w / n; return `M0 ${y}${Array.from({ length: n }, (_, i) => `Q${(i + .5) * step} ${y + (i % 2 ? high : -high)} ${(i + 1) * step} ${y}`).join('')}V${foot}H0Z`; };

// Three stars, `high` tall, with their left edge at `x` and their top at `y`. The ones it hasn't earned are outlines.
export const WIDE = 71.2 / 20.2;
export const stars = (id, x, y, high, n, on = 'star', off = 'unlit') => { const s = high / 20.2; return group(id, x - 1.4 * s, y - 1.4 * s, [0, 1, 2].map(i => group(`star ${i}`, 25 * i * s, 0, [line('star', STAR, i < n ? { f: on } : { c: off, w: 2.2 })], { s })), { tint: 1 }); };
// An activity's own picture on its disc, `d` across, with its middle at `x`, `y`. The disc is greener the better it is.
export const disc = (id, a, x, y, d, n) => group(id, x, y, [dot('disc', 0, 0, d / 2, `disc${min(n, 2)}`), { ...act('act', a, 0, 0, d), f: n ? 'figure' : 'idle' }]);

// The tide around a moment: how high, how full between the lows and highs near it, and what's next. Null without the tables.
export function tideAt(m) {
  const turns = m.tide?.turns ?? [], v = m.live.tide, next = turns.find(e => e.t > m.now); if (v == null || !next) return null;
  const near = turns.filter(e => Math.abs(e.t - m.now) < 14 * HOUR).map(e => e.h), [lo, hi] = [min(...near), max(...near)];
  return { v, next, up: next.high, full: min(1, max(0, (v - lo) / (hi - lo || 1))) };
}
