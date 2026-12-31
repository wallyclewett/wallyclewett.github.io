// When the buildings shade the pool. Two long blocks stand on its inland side, so it's in the sun all morning and loses it in the early afternoon.
// Places are metres east and south of the middle of the pool. The blocks' size comes from the shadows they throw in 222 clear satellite passes from
// 2023 to 2026, so the times are only good to a quarter of an hour or so.
import { sunWay, sun } from './model.js';
import { HOUR, midnight } from './format.js';

const { max, min } = Math;
const BLOCKS = [[-26.2, -9.9, 20], [-5.6, 34.9, 18.5]], WIDE = 7, TALL = 36; // where the middle of each is, and half its length. Then half their width, and their height
const along = (e, s) => [.602 * e + .799 * s, .602 * s - .799 * e]; // the way they run, and across them
const POINTS = [];
for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { // spread over the pool, which is 17 m by 11
  const a = 8.5 * i / 3, b = 5.5 * j / 2;
  if ((i / 3) ** 2 + (j / 2) ** 2 < 1.05) POINTS.push(BLOCKS.map(([e, s, half]) => [...along(.342 * a - .94 * b - e, .94 * a + .342 * b - s), half]));
}
// How much of the pool is in shade, from 0 to 1. A spot is shaded if the way to the sun runs into a block before it clears the roof.
export function shaded(t) {
  const [e, s, up] = sunWay(t), [x, y] = along(e, s); let n = 0;
  if (up < .17) return +(e < 0); // the last of the sun, under 10 degrees, hardly counts
  for (const blocks of POINTS) for (const [a, b, half] of blocks) {
    const p = (-half - a) / x, q = (half - a) / x, u = (-WIDE - b) / y, v = (WIDE - b) / y;
    if (min(max(p, q), max(u, v), TALL / up) > max(min(p, q), min(u, v), 0)) { n++; break; }
  }
  return n / POINTS.length;
}
// The day's shade: from when three quarters of the pool has it, until sunset. A little sun gets between the blocks near the end.
const days = new Map();
export function pool(t) {
  const day = midnight(t);
  if (!days.has(day)) {
    const { set } = sun(day); let from = day + 12 * HOUR;
    while (from < set && shaded(from) < .75) from += 300;
    if (days.size > 9) days.clear();
    days.set(day, { from: Math.round(from / 900) * 900, to: set });
  }
  const d = days.get(day), on = t >= d.from;
  return { ...d, on, share: on ? 1 : shaded(t) };
}
