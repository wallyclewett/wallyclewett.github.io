// The other ways to sail: a kite, a wing and a windsurfer, drawn like the boat in action.js and with its tools. Each is a function of time on a 48 by 48 grid.
import { DO, STILL, ease, limb, ball, fill, erase, behind, camera, bend, line, below, froth, splash, glints, chance, RUN, TAU, DEG } from './action.js';

const { sin, cos, max, min, floor, PI } = Math;
const chop = x => 1.1 * sin(TAU * x / 40) + .3 * sin(TAU * x / 14.3 + 1), mix = (a, b, u) => a.map((v, i) => v + u * (b[i] - v));
const arc = (a, k, b) => u => a.map((v, i) => (1 - u) ** 2 * v + 2 * u * (1 - u) * k[i] + u * u * b[i]); // a curve from one point to another, pulled towards a third
const white = (c, top, gone, x0, run, high) => { const [over, under] = froth(top, gone, x0, run, high); line(c, over, 60); line(c, under, 60, 'lineTo'); c.closePath(); };
const cut = (c, strength, width, draw) => { c.save(); c.globalCompositeOperation = 'destination-out'; c.globalAlpha = strength; c.lineWidth = width; c.lineCap = 'round'; c.beginPath(); draw(c); c.stroke(); c.restore(); };
const air = (c, t, rows) => fill(c, .4, c => { for (const [y, late, long] of rows) { // wind going by
  const p = t / 1.9 + late, x0 = 50 - 82 * (p - floor(p)), edge = side => u => { const x = x0 + long * u; return [x, y + 1.1 * sin(x / 6) + side * .5 * sin(PI * u ** .6)]; };
  line(c, edge(1), 10); line(c, u => edge(-1)(1 - u), 10, 'lineTo'); c.closePath();
} });
// A tube of air along the front with cloth behind it, which is what kites and wings both are. `front` and `back` are its two edges, and `ribs` how far along each strut is.
function cloth(c, front, back, ribs, tube, soft) {
  const whole = (c, g = 0) => { line(c, front, 24); line(c, u => back(1 - u), 24, 'lineTo'); c.closePath(); };
  erase(c, 1, whole); fill(c, soft, whole);
  const spar = (c, g = 0) => { for (let i = 0; i < 16; i++) { const a = front(i / 16), b = front((i + 1) / 16), r = u => tube * (.45 + .55 * sin(PI * u) ** .6) + g; limb(c, [[...a, r(i / 16)], [...b, r((i + 1) / 16)]]); } };
  cut(c, 1, .8, () => { for (const u of ribs) line(c, v => mix(front(u), back(u), .16 + .84 * v), 6); });
  erase(c, 1, c => spar(c, .35)); fill(c, 1, spar);
}

/* ---------- Kitesurfing ---------- */
// Leaning right back against the kite, with the board on its edge and throwing spray.
export function kite(c, t) {
  const gone = 1.15 * RUN * t, top = x => 38.6 - .8 * chop(x + gone), pull = .5 + .5 * sin(TAU * t / 4.6), sway = sin(TAU * t / 6.1), bob = -.5 * chop(26 + gone);
  const lift = ([x, y]) => [x, y + bob], K = ([x, y]) => [x + .9 * sway, y - .9 * sway - .3 * pull];
  air(c, t, [[16, .1, 13], [29, .55, 14]]);
  const a = K([22.4, 7.4]), b = K([43.2, 24.6]), front = arc(a, K([43.4, 1.8]), b), back = arc(a, K([33.6, 12.2]), b);
  const foot = [[21.8, 36.6], [29, 34.8]].map(lift), hip = lift([16.4 - .9 * pull, 30.2 + .5 * pull]), chest = lift([11.5 - 1.5 * pull, 24.2 + 1 * pull]), head = lift([9.7 - 1.7 * pull, 18.6 + 1.3 * pull]), bar = lift([20.6 - .7 * pull, 23.5 + .3 * pull]);
  fill(c, .8, c => { for (const [p, r] of [[a, .32], [b, .32], [front(.5), .22]]) limb(c, [[...bar, .42], [...p, r]]); });
  cloth(c, front, back, [.25, .5, .75], 1.15, .7);
  const joint = (from, to, one, two, way, r) => { const [m, e] = bend([...from, 0], [...to, 0], one, two, [...way, 0]); return [[...from, r[0]], [m[0], m[1], r[1]], [e[0], e[1], r[2]]]; };
  const near = joint(hip, foot[0], 5.4, 5.2, [.2, 1], [2.7, 2.1, 1.5]), far = joint(hip, foot[1], 7.4, 7.2, [.4, -1], [2.7, 2.1, 1.5]);
  const arms = [[0, -.5], [.8, 1]].map(([dx, dy]) => joint([chest[0] + .6, chest[1] + dy], [bar[0] + dx, bar[1] + dy * .9], 5.6, 5.4, [.2, 1], [1.8, 1.5, 1.25]));
  const body = (c, g = 0) => { limb(c, [[...hip, 2.9], [...chest, 3.1]], g); limb(c, [[...chest, 2], [head[0] + .2, head[1] + .8, 1.8]], g); ball(c, head, 3.4 + g); };
  fill(c, .65, c => limb(c, arms[0]));
  erase(c, 1, c => { body(c, .8); limb(c, near, .8); limb(c, far, .8); limb(c, arms[1], .8); });
  fill(c, 1, c => { body(c); limb(c, near); limb(c, far); limb(c, arms[1]); limb(c, [[bar[0] - 1, bar[1] - 2.7, .75], [bar[0] + 1.2, bar[1] + 2.7, .75]]); });
  const tail = lift([17.2, 39]), nose = lift([36.4, 33.5]), deck = s => u => { const [x, y] = mix(tail, nose, u), w = s > 0 ? .5 : -1.35; return [x - .25 * w, y - w * sin(PI * u) ** .35 - 1.1 * max(0, u - .7) / .3 * max(0, u - .7)]; };
  const plank = c => { line(c, deck(1), 16); line(c, u => deck(-1)(1 - u), 16, 'lineTo'); c.closePath(); };
  erase(c, 1, c => limb(c, [[...tail, 1.9], [...nose, 1.7]])); fill(c, 1, plank);
  erase(c, .6, below(x => top(x) + .6));
  fill(c, 1, c => {
    white(c, x => top(x) + .5, gone, 30, 42, x => { const far = 30 - x; return 3.4 * ease(0, 4, far) * (1 - .55 * ease(6, 24, far)); });
    for (let i = 0; i < 10; i++) { const w = t / .8 + i / 10, age = w % 1, k = chance(floor(w) * 5 + i), q = chance(floor(w) * 7 + i * 3), T = .8 * age; ball(c, [22 - 3 * k - (11 + 9 * k) * T, 37.2 + bob - (11 + 9 * q) * T + 15 * T * T], (.7 + .8 * k) * (1 - age) ** .7); } // spray off the edge
  });
  glints(c, gone, [[43.4, 1.15, 6, 0], [46, 1.4, 6, 12]]);
  behind(c, .28, below(x => top(x) - .3)); behind(c, .2, below(x => 43.6 - .7 * chop(.8 * (x + gone) + 2)));
}

/* ---------- Winging ---------- */
// A wing in both hands, on a board that flies over the water on a foil.
export function wing(c, t) {
  const gone = 1.1 * RUN * t, top = x => 40.2 - .7 * chop(x + gone), fly = .9 * sin(TAU * t / 3.7), tip = (2.5 + 2 * cos(TAU * t / 3.7)) * DEG, pump = sin(TAU * t / 3.7 + 1.2);
  const Y = 34.6 - fly, see = ([x, y]) => [23 + x * cos(tip) - y * sin(tip), Y - y * cos(tip) - x * sin(tip)], W = ([x, y]) => [x + .5 * pump, y - .6 * fly - .5 * pump];
  air(c, t, [[22, 0, 12], [30.5, .45, 13]]);
  const a = W([10.6, 10.8]), b = W([44.3, 23.6]), front = arc(a, W([37.5, -4.6]), b), back = u => { const [x, y] = arc(a, W([25.2, 20.4]), b)(u); return [x, y + .9 * sin(3 * PI * u) * sin(PI * u)]; };
  cloth(c, front, back, [.27, .73], 1.75, .66);
  const strut = [mix(front(.5), back(.5), .05), mix(front(.5), back(.5), 1.05)]; erase(c, 1, c => limb(c, strut.map(p => [...p, 1.25]))); fill(c, 1, c => limb(c, strut.map((p, i) => [...p, i ? .55 : .8])));
  const hip = see([-2.2, 9.4 + .3 * pump]), chest = see([-4.2 - .4 * pump, 16.6 + .3 * pump]), head = [chest[0] - .2, chest[1] - 6], feet = [[-6.2, 1.5], [4.4, 1.5]].map(see), hands = [.3, .84].map(u => { const [x, y] = mix(...strut, u); return [x - .2, y + .6]; });
  const joint = (from, to, one, two, way, r) => { const [m, e] = bend([...from, 0], [...to, 0], one, two, [...way, 0]); return [[...from, r[0]], [m[0], m[1], r[1]], [e[0], e[1], r[2]]]; };
  const legs = feet.map((f, i) => joint([hip[0] + (i ? .6 : -.6), hip[1]], f, 5.4, 5.2, i ? [1, -.3] : [.9, -.2], [2.6, 2, 1.45])), arms = [hands[0], hands[1]].map((h, i) => joint([chest[0] + (i ? -.2 : 1), chest[1] - .6], h, 7, 7, i ? [.1, 1] : [.3, -1], [1.9, 1.55, 1.25]));
  const body = (c, g = 0) => { limb(c, [[...hip, 2.8], [...chest, 3.1]], g); limb(c, [[...chest, 2], [...head, 1.8]], g); ball(c, head, 3.45 + g); };
  fill(c, .65, c => { limb(c, legs[1]); });
  erase(c, 1, c => { limb(c, arms[0], .7); limb(c, arms[1], .8); body(c, .8); limb(c, legs[0], .8); });
  fill(c, 1, c => { limb(c, arms[0]); limb(c, arms[1]); body(c); limb(c, legs[0]); });
  const deck = s => u => { const x = -10.6 + 22.4 * u; return see([x, s > 0 ? 1.5 + .9 * ease(.6, 1, u) : -1.4 * sin(PI * (.12 + .8 * u)) + .9 * ease(.6, 1, u)]); };
  const hull = c => { line(c, deck(1), 16); line(c, u => deck(-1)(1 - u), 16, 'lineTo'); c.closePath(); };
  erase(c, 1, c => limb(c, [[...see([-9.8, .4]), 2], [...see([11, .9]), 2]])); fill(c, 1, hull);
  const foil = c => { limb(c, [[...see([-.6, -.8]), .95], [...see([-1.4, -11.2]), .7]]); limb(c, [[...see([-6.8, -11]), .55], [...see([3.4, -11.3]), .8]]); limb(c, [[...see([.4, -11.3]), .8], [...see([4.8, -11.4]), 1.15]]); limb(c, [[...see([-8.4, -10.9]), .7], [...see([-5.6, -11]), .55]]); };
  fill(c, 1, foil); erase(c, .45, below(x => top(x) + .4));
  const stem = see([-1, -6])[0];
  fill(c, 1, c => { white(c, x => top(x) + .3, gone, stem + 2.2, 26, x => { const far = stem + 2.2 - x; return 1.5 * ease(0, 2.4, far) * (1 - .75 * ease(3, 22, far)); }); splash(c, [stem - .4, top(stem)], (t / .9) % 1 / .6, .62, -.8); splash(c, [stem - 1.6, top(stem)], (t / .9 + .5) % 1 / .6, .5, -1); });
  glints(c, gone, [[45.2, 1.3, 6, 0]]);
  behind(c, .28, below(x => top(x) - .2)); behind(c, .2, below(x => 44.4 - .7 * chop(.8 * (x + gone) + 2)));
}

/* ---------- Windsurfing ---------- */
// Hanging off the boom with the sail full and the board skipping along.
export function windsurf(c, t) {
  const gone = 1.1 * RUN * t, top = x => 38.4 - .8 * chop(x + gone), gust = .5 + .36 * sin(TAU * t / 5.3) + .14 * sin(TAU * t / 2.4 + 1), tip = (3.4 + 1.1 * sin(TAU * t / 2.1)) * DEG, bob = -.45 * chop(22 + gone);
  const see3 = camera(24, 7, 25.4, 37.6 + bob, .93), see = ([x, y, z], r = 1) => see3([x * cos(tip) - y * sin(tip), y * cos(tip) + x * sin(tip), z], r), p2 = p => see(p).slice(0, 2);
  air(c, t, [[10, .2, 12], [27, .7, 13]]);
  const foot = [3.4, 2, 0], peak = [-3.4, 37, 3 + 1.2 * gust], clew = [-19.6, 14.4, -3.4 - 2 * gust], luff = v => { const p = mix(foot, peak, v); p[0] += 1.7 * sin(PI * v); return p; };
  const edge = v => { const u = v < .36 ? 1 - .2 * sin(PI * v / .72) ** 2 * 0 : 1; const low = mix([-3.6, 3.4, .3], clew, ease(0, .36, v) ** .8), high = mix(clew, [-4.6, 36.4, 2.8 + 1.2 * gust], max(0, (v - .36) / .64)); if (v > .36) { const w = (v - .36) / .64; high[0] -= 3.9 * sin(PI * w) ** .9; high[2] -= 1.4 * gust * sin(PI * w); } return (v < .36 ? low : high).map(q => q * u); };
  const sheet = (u, v) => { const p = mix(luff(v), edge(v), u), belly = (2.6 + 1.6 * gust) * 4 * u * (1 - u) * sin(PI * min(1, .12 + .88 * v)) ** .7; return p2([p[0], p[1], p[2] - belly]); };
  const whole = c => { line(c, v => sheet(0, v), 14); line(c, v => sheet(1, 1 - v), 36, 'lineTo'); line(c, u => sheet(1 - u, 0), 8, 'lineTo'); c.closePath(); };
  fill(c, .68, whole); cut(c, .5, .8, () => { for (const v of [.3, .48, .66, .83]) line(c, u => sheet(u, v), 12); });
  erase(c, .55, c => { const q = (u, v) => sheet(.18 + .58 * u, .16 + .25 * v); line(c, u => q(u, 0), 6); line(c, u => q(1 - u, 1), 6, 'lineTo'); c.closePath(); }); // its window
  const mast = [0, .25, .5, .75, 1].map(v => [...p2(luff(v)), .95 - .4 * v]); erase(c, 1, c => limb(c, mast, .4)); fill(c, 1, c => limb(c, mast));
  const boom = u => { const p = mix(luff(.38), clew, u); p[2] += 2.6 * sin(PI * u) ** .7; p[1] += .7 * (1 - u); return p; };
  const pole = Array.from({ length: 9 }, (_, i) => see(boom(i / 8), .72)); erase(c, 1, c => limb(c, pole, .5)); fill(c, 1, c => limb(c, pole));
  // The rider, out to windward and a little behind.
  const out = .5 + .5 * gust, hip = [-12.6 - .6 * out, 9.4 - .9 * out, 5.4 + 1.6 * out], chest = [-15.4 - 1 * out, 15.6 - 1.7 * out, 8 + 2.3 * out], head = [-16.2 - 1.3 * out, 21.3 - 2.1 * out, 8.8 + 2.5 * out];
  const joint = (from, to, one, two, way, r) => { const [m, e] = bend(from, to, one, two, way); return [see(from, r[0]), see(m, r[1]), see(e, r[2])]; };
  const legs = [[-4.6, 1.7, .8], [-13.4, 1.7, .6]].map((f, i) => joint([hip[0] + (i ? -.9 : 1.1), hip[1], hip[2]], f, i ? 5 : 6.1, i ? 4.9 : 6, [i ? -.2 : .5, 1, .5], [2.6, 2, 1.45]));
  const arms = [.34, .66].map((u, i) => joint([chest[0] + (i ? -.6 : 1.4), chest[1] + .9, chest[2] - .4], boom(u), i ? 5.6 : 7.4, i ? 5.6 : 7.4, [0, -1, .2], [1.85, 1.5, 1.25]));
  const body = (c, g = 0) => { limb(c, [see(hip, 2.9), see(chest, 3.2)], g); limb(c, [see(chest, 2), see(head, 1.8)], g); ball(c, see(head), 3.4 + g); };
  erase(c, 1, c => { for (const a of arms) limb(c, a, .75); body(c, .8); for (const l of legs) limb(c, l, .8); });
  fill(c, 1, c => { for (const a of arms) limb(c, a); body(c); for (const l of legs) limb(c, l); });
  const rail = (y, s) => u => { const e = Math.abs(2 * u - 1), x = -17.6 + 35 * u, w = 3.2 * (1 - e ** 3.2) ** .6; return p2([x, 1 - y * (1 - e ** 7) + 2 * ease(.6, 1.05, u) ** 2, s * w]); };
  const hull = c => { line(c, rail(0, -1), 24); line(c, u => rail(2, 1)(1 - u), 24, 'lineTo'); c.closePath(); };
  erase(c, 1, c => { c.save(); hull(c); c.restore(); }); fill(c, 1, hull);
  erase(c, .55, below(x => top(x) + .8));
  const stem = p2([2, 0, 0])[0];
  fill(c, 1, c => {
    white(c, x => top(x) + .5, gone, stem + 2, 44, x => { const far = stem + 2 - x; return 2.3 * ease(0, 3, far) * (1 - .6 * ease(5, 26, far)); });
    for (let i = 0; i < 8; i++) { const w = t / .8 + i / 8, age = w % 1, k = chance(floor(w) * 5 + i), q = chance(floor(w) * 7 + i * 3), T = .8 * age; ball(c, [9.5 - 2 * k - (9 + 8 * k) * T, 37.4 + bob - (9 + 8 * q) * T + 14 * T * T], (.6 + .7 * k) * (1 - age) ** .7); } // spray off the tail
  });
  glints(c, gone, [[43.2, 1.15, 6, 0], [46, 1.4, 6, 12]]);
  behind(c, .28, below(x => top(x) - .3)); behind(c, .2, below(x => 43.6 - .7 * chop(.8 * (x + gone) + 2)));
}

Object.assign(DO, { kite, wing, windsurf }); Object.assign(STILL, { kite: .9, wing: .6, windsurf: 1.1 });
