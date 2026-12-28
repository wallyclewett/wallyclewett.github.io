// The four things to do, each drawn as it's done: a wave that rears up and breaks, a swimmer doing freestyle,
// a paddler paddling, and a boat with the wind in its sails. Each is a function of time on a 48 by 48 grid,
// in one ink at a few strengths, so it suits a disc of any colour.
import BREAKER from './breaker.js';
const { sin, cos, acos, atan2, hypot, min, max, floor, abs, PI } = Math, TAU = 2 * PI, DEG = PI / 180;

/* ---------- Tools ---------- */
// A smooth path through a table of poses. Each row starts with its moment. With `lap`, what a full turn adds to each number, it loops from 1 back to 0.
function pose(rows, p, lap) {
  if (lap) p -= floor(p);
  const n = rows.length, i = max(0, rows.findLastIndex(r => r[0] <= p));
  const at = k => { if (!lap) return rows[max(0, min(n - 1, k))]; const j = (k + n) % n, w = (k - j) / n; return rows[j].map((v, c) => v + w * (c ? lap[c - 1] ?? 0 : 1)); };
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(at), h = c[0] - b[0] || 1, u = min(1, (p - b[0]) / h), v = 1 - u;
  return b.slice(1).map((from, k) => {
    const to = c[k + 1], out = (to - a[k + 1]) / (c[0] - a[0]) * h, into = (d[k + 1] - from) / (d[0] - b[0]) * h;
    return v * v * (1 + 2 * u) * from + u * u * (3 - 2 * u) * to + u * v * v * out - u * u * v * into;
  });
}
const ease = (from, to, v) => { v = max(0, min(1, (v - from) / (to - from))); return v * v * (3 - 2 * v); };
const go = ([x, y], angle, far) => [x + far * cos(angle * DEG), y - far * sin(angle * DEG)]; // angles as on paper: 0 is ahead, 90 is up
// The joint between two bones that have to reach from one point to another. `side` picks which way it bends.
function joint([ax, ay], [bx, by], one, two, side) {
  const d = min(hypot(bx - ax, by - ay), (one + two) * .999), a = atan2(by - ay, bx - ax) + side * acos(max(-1, min(1, (one * one + d * d - two * two) / (2 * one * d))));
  return [ax + one * cos(a), ay + one * sin(a)];
}
// Adds a limb to the path: a string of points, each with its own thickness.
function limb(c, points, grow = 0) {
  for (let i = 1; i < points.length; i++) {
    const [ax, ay, ar] = points[i - 1], [bx, by, br] = points[i], d = hypot(bx - ax, by - ay) || .001, a = atan2(by - ay, bx - ax), o = acos(max(-1, min(1, (ar - br) / d)));
    c.moveTo(ax + (ar + grow) * cos(a + o), ay + (ar + grow) * sin(a + o)); c.arc(ax, ay, ar + grow, a + o, a - o); c.arc(bx, by, br + grow, a - o, a + o); c.closePath();
  }
}
const ball = (c, [x, y], r) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); };
const fill = (c, strength, draw) => { c.globalAlpha = strength; c.beginPath(); draw(c); c.fill(); };
const erase = (c, strength, draw) => { c.globalCompositeOperation = 'destination-out'; fill(c, strength, draw); c.globalCompositeOperation = 'source-over'; };
const behind = (c, strength, draw) => { c.globalCompositeOperation = 'destination-over'; fill(c, strength, draw); c.globalCompositeOperation = 'source-over'; };

/* ---------- Water ---------- */
// The surface runs to the left, so whatever floats on it moves to the right.
const sea = (x, t, y, high = 1) => y + high * (.85 * sin(TAU * (x / 16 + t * .55)) + .3 * sin(TAU * (x / 9 + t * .8)));
const water = (t, y, high) => c => { c.moveTo(-1, 49); for (let x = -1; x <= 49; x += 1.5) c.lineTo(x, sea(x, t, y, high)); c.lineTo(49, 49); c.closePath(); };

/* ---------- Swimming ---------- */
// One arm through a freestyle stroke: reach, pull under the body, trail up out of the water, then over the top with a bent elbow.
// The arms are half a stroke apart, so one is always in the air. Moment, upper arm's angle, its length as seen from the side, forearm's angle, its length.
const STROKE = [
  [0, 4, .97, -20, .98], [.07, -8, 1, -14, 1], [.15, -16, 1, -42, .97], [.24, -34, .97, -84, .93], [.33, -74, .93, -108, .93], [.42, -126, .95, -142, .97],
  [.5, -166, 1, -174, 1], [.57, -197, .97, -186, .98], [.64, -229, .92, -207, .93], [.705, -257, .88, -246, .86], [.765, -279, .9, -298, .84], [.825, -299, .94, -345, .9], [.89, -320, .97, -371, .96], [.95, -341, .97, -378, .98],
];
function arm(shoulder, p) {
  const [a, la, b, lb] = pose(STROKE, p, [-360, 0, -360]), elbow = go(shoulder, a, 9.8 * la), hand = go(elbow, b, 11.2 * lb);
  return [[...shoulder, 3], [...elbow, 2.5], [...hand, 1.7]];
}
// Drops thrown up where a hand goes in or feet kick, `age` from 0 to 1.
function splash(c, [x, y], age, size, lean = 0) {
  if (age <= 0 || age >= 1) return;
  for (const [dx, high, r] of [[-1.7, 5.2, .95], [.5, 7.4, 1.15], [2.3, 4.4, .8]]) ball(c, [x + (dx + lean) * size * (.3 + age), y - high * size * 4 * age * (1 - age) + 1.5 * age], r * size * (1 - age) ** .6);
}
function swim(c, t) {
  const p = t / 2.4, y = 27.6, roll = sin(TAU * p), bob = .45 * sin(TAU * 2 * p + 1), S = [19.6, y - 2.6 + bob], near = [S[0], S[1] - .5 * roll], far = [S[0] + 2.4, S[1] - 1 + .5 * roll];
  const over = arm(near, p), other = arm(far, p + .5), head = [S[0] + 10, S[1] - 2.2], hip = [S[0] - 13, S[1] + 2.6], kick = 1.8 * sin(TAU * 3 * p), foot = k => [S[0] - 28, S[1] + 5.4 + k, 1.2];
  const top = water(t, y), body = c => limb(c, [[...S, 4.6], [...hip, 3.7]]);
  fill(c, .55, c => limb(c, other));
  const tuck = ease(head[0] - 6, head[0] - 1, other[1][0]); // the far arm hides behind the neck once it reaches forward
  erase(c, 1, c => { limb(c, [[...S, 4.6], [...hip, 3.7]], 1); ball(c, head, 6.2); limb(c, [[...S, 4.6 * tuck], [...head, 5 * tuck]]); });
  fill(c, 1, c => { body(c); limb(c, [[...hip, 3.7], foot(kick)]); limb(c, [[...hip, 3.7], foot(-kick)]); ball(c, head, 5.1); });
  erase(c, 1, c => limb(c, over, 1.15)); fill(c, 1, c => { ball(c, S, 4.6); limb(c, over); });
  erase(c, .58, top); behind(c, .26, top); behind(c, .2, water(t * .8 + 3, y + 9, 1.2));
  const since = q => (q - floor(q)) / .2; // each hand goes in at the start of its stroke
  fill(c, 1, c => { splash(c, [41, y], since(p), 1, .4); splash(c, [3.4, y - .5], (3 * p) % 1, .72, -.3); }); fill(c, .55, c => splash(c, [42, y - 1], since(p + .5), .9, .4));
}

/* ---------- Paddling ---------- */
// Reach, bury the blade, draw it back to the feet, lift and swing it forward again.
// Moment, lean, hip's sway and dip, top hand's place, the shaft's angle and its length as seen from the side.
const PADDLE = [
  [0, 34, -1.8, -.6, 12.2, 27, 14, 1], [.1, 32, -1.8, -1, 12, 25, 10, 1], [.2, 25, -1.3, -.7, 11.6, 23.8, 1, 1], [.3, 15, -.5, -.2, 10.6, 23.4, -11, 1], [.4, 8, .1, 0, 9.4, 23.8, -23, 1],
  [.5, 8, .3, .1, 8.6, 25.6, -26, .92], [.62, 13, .1, .1, 8.6, 27.4, -14, .85], [.76, 22, -.6, 0, 9.8, 28.4, 1, .85], [.89, 31, -1.4, -.3, 11.6, 28.4, 12, .93],
];
function paddle(c, t) {
  const p = t / 2.5, [lean, sway, dip, hx, hy, tilt, seen] = pose(PADDLE, p, []), deck = 36.6 + .35 * sin(TAU * t / 3.1), x0 = 19.4 + .8 * sin(TAU * (p - .3));
  const at = (x, y) => [x0 + x, deck - y], hip = at(-1.4 + sway, 14 + dip), chest = go(hip, 90 - lean, 10.4), neck = go(chest, 90 - lean * .75, 6.4), top = at(hx, hy);
  const down = far => [top[0] + far * seen * sin(tilt * DEG), top[1] + far * seen * cos(tilt * DEG)], low = down(12.5), throat = down(22.5), tip = down(30.5);
  const leg = x => { const foot = at(x, .9); return [[...hip, 2.8], [...joint(hip, foot, 7.6, 7.3, -1), 2.3], [...foot, 1.7]]; };
  const reach = (to, bone) => [[...chest, 2.2], [...joint(chest, to, bone, bone, 1), 1.9], [...to, 1.6]], straight = .515 * hypot(top[0] - chest[0], top[1] - chest[1]); // the top arm barely bends
  const oar = (c, grow = 0) => { ball(c, top, 1.7 + grow); limb(c, [[...top, 1.1], [...throat, 1.1]], grow); limb(c, [[...throat, 1.1], [...down(25.6), 2.6], [...tip, 2.1]], grow); };
  fill(c, .6, c => { limb(c, leg(3.4)); limb(c, reach(top, straight)); });
  erase(c, 1, c => { limb(c, leg(-2.6), .8); limb(c, [[...hip, 2.8], [...chest, 3.2]], .8); ball(c, neck, 4.9); });
  fill(c, 1, c => {
    limb(c, leg(-2.6)); limb(c, [[...hip, 2.9], [...chest, 3.2]]); ball(c, neck, 4);
    c.moveTo(...at(-16.4, .5)); c.quadraticCurveTo(...at(4, -1), ...at(25, 2.6)); c.quadraticCurveTo(...at(21.5, -2.7), ...at(12, -2.7)); c.lineTo(...at(-11.6, -2.7)); c.quadraticCurveTo(...at(-16, -2.5), ...at(-16.4, .5));
  });
  erase(c, 1, c => { oar(c, .85); limb(c, reach(low, 7.2), .85); });
  fill(c, 1, c => { oar(c); limb(c, reach(low, 7.2)); });
  erase(c, .55, water(t, 39.8)); behind(c, .28, water(t, 39.8)); behind(c, .2, water(t * .8 + 3, 44));
}

/* ---------- Sailing ---------- */
// A dinghy on a reach, worked out in three dimensions: x ahead, y up, z towards us, with the wind on our side. Sails that are drawing
// well hold one full curve, so they keep still. The hull rides the waves, and the water and the air run past.
const RUN = 19; // how far the water slides by in a second
const chop = x => 1.1 * sin(TAU * x / 40) + .3 * sin(TAU * x / 14.3 + 1), chance = i => abs(sin(i * 127.1) * 437.5) % 1;
function sail(c, t) {
  const gust = .5 + .36 * sin(TAU * t / 7.6) + .14 * sin(TAU * t / 3.3 + 1), gone = RUN * t, top = x => 37 - chop(x + gone);
  const [bow, middle, stern] = [32, 21, 10].map(x => chop(x + gone)), rise = .5 * middle + .25 * (bow + stern);
  const [ch, sh, cp, sp, cw, sw] = [13 + 5 * gust, 2.5 + .55 * atan2(bow - stern, 22) / DEG, -26].flatMap(a => [cos(a * DEG), sin(a * DEG)]);
  const at = ([x, y, z]) => { // lean away from us, lift the bow, then turn a little away
    [y, z] = [y * ch + z * sh, z * ch - y * sh]; [x, y] = [x * cp - y * sp, x * sp + y * cp];
    return [22.8 + .8 * gust + x * cw - z * sw, 37 - rise - y];
  };
  const line = (f, n, first = 'moveTo') => { for (let i = 0; i <= n; i++) c[i ? 'lineTo' : first](...f(i / n)); };
  const cut = (strength, width, draw) => { c.globalCompositeOperation = 'destination-out'; c.globalAlpha = strength; c.lineWidth = width; c.beginPath(); draw(c); c.stroke(); c.globalCompositeOperation = 'source-over'; };
  fill(c, .45, c => { // wind in the air, behind the sails
    for (const [y, late, long] of [[9, 0, 14], [16.5, .37, 17], [25, .7, 14]]) {
      const p = t / 2.1 + late, x0 = 50 - 82 * (p - floor(p)), edge = side => u => { const x = x0 + long * u; return [x, y + 1.1 * sin(x / 6) + side * .52 * sin(PI * u ** .6)]; };
      line(edge(1), 10); line(u => edge(-1)(1 - u), 10, 'lineTo'); c.closePath();
    }
  });
  // A sail: u runs from the edge on the mast or the stay to the free edge, v from the foot to the head.
  const sailcloth = (tack, head, foot, angle, round) => (u, v) => {
    const wide = foot * (.97 * (1 - v) ** round + .03), a = (angle + 12 * v) * DEG, belly = (1.1 + .23 * gust) * wide * u ** .8 * (1 - u) * (1 - .4 * u);
    return at([0, 1, 2].map(i => tack[i] + (head[i] - tack[i]) * v - [cos(a) * wide * u + sin(a) * belly, 0, sin(a) * wide * u + cos(a) * belly][i]));
  };
  for (const [f, strength] of [[sailcloth([15.6, 5.4, 0], [-.3, 28, 0], 13, 15, .94), .68], [sailcloth([1.4, 6.6, 0], [-1, 32.6, 0], 13.8, 12, .68), 1]]) {
    const whole = c => { line(v => f(0, v), 4); line(v => f(1, 1 - v), 16, 'lineTo'); line(u => f(1 - u, 0), 10, 'lineTo'); c.closePath(); };
    erase(c, 1, whole); fill(c, strength, whole); cut(.45, .8, () => { for (const v of [.24, .48, .72]) line(u => f(u, v), 12); });
  }
  const mast = [[1.4, 4, 0], [-1.1, 34, 0]].map(at);
  erase(c, 1, c => limb(c, mast.map(p => [...p, 1.1])));
  fill(c, 1, c => {
    limb(c, [[...mast[0], .7], [...mast[1], .5]]);
    const flag = side => u => at([-1.1 - 6.2 * u, 33.2 + side * (1 - u) + .5 * u * sin(TAU * (u - 1.4 * t)), -1.6 * u]); line(flag(-1), 8); line(u => flag(1)(1 - u), 8, 'lineTo'); c.closePath();
    line(s => at([-14.6 + 31.6 * s, 3.3 + 1.9 * s ** 2.4, 3.3 * (1 - s ** 3) ** .7]), 14); line(s => at([13.6 - 27.4 * s, -1.7 * sin(PI * (.95 - .85 * s)), 1.6 * s]), 12, 'lineTo'); c.closePath(); // the hull
  });
  const sea = (y, k) => c => { c.moveTo(-1, 49); for (let x = -1; x <= 49; x += 1.5) c.lineTo(x, y - chop(k * (x + gone) + 9 * (1 - k))); c.lineTo(49, 49); c.closePath(); };
  erase(c, .6, sea(37, 1));
  // White water: thrown up at the bow, it stays put on the water, so it slides back along the hull and thins out behind.
  const stem = at([13.2, 0, 0])[0], met = (stem + gone) / 40 - .1, since = met - floor(met), big = .7 + .6 * chance(floor(met)), lump = (w, long) => abs(sin(PI * w / long + .7 * sin(w / 9))) ** .6;
  const foam = x => { const far = stem + 2.4 - x; return ease(0, 3.4, far) * (1 + 2.6 * (.5 + .5 * sin(TAU * ((x + gone) / 40 - .2))) * (1 - ease(2, 17, far)) + .5 * (1 - ease(3, 24, far))) * (1 - .8 * ease(24, 44, far)); };
  const run = stem + 4.4, crest = u => { const x = stem + 2.4 - run * u; return [x, top(x) + .3 - foam(x) * (.3 + .7 * lump(x + gone, 5.4))]; }, under = u => { const x = run * u - 2; return [x, top(x) + .3 + .9 * foam(x) ** .5 * (.35 + .65 * lump(x + gone + 2, 6.7))]; };
  cut(1, 1.5, () => line(crest, 70));
  fill(c, 1, c => { line(crest, 70); line(under, 70, 'lineTo'); c.closePath(); splash(c, [stem + 2.2, top(stem) - .6], since / .36, 1.05 * big, .5); splash(c, [stem + 3.4, top(stem) - .2], (since - .05) / .3, .8 * big, .9); });
  fill(c, .5, c => { // glints on the water, nearer ones faster
    for (const [y, quick, long, first] of [[42, 1.12, 5, 0], [45.6, 1.4, 7, 11]]) for (let i = 0; i < 3; i++) { const x = 58 - (gone * quick + i * 23 + first) % 69, Y = y - .5 * chop(x + gone); c.moveTo(x, Y); c.quadraticCurveTo(x + long / 2, Y - 1.5, x + long, Y); c.quadraticCurveTo(x + long / 2, Y - .3, x, Y); }
  });
  behind(c, .28, sea(37, 1)); behind(c, .2, sea(43.4, .8));
}

/* ---------- Surfing ---------- */
const LANDS = .655, CREST = 9, LIP = 17, TROUGH = 34; // when the lip lands, and where things are along the outline
// Drops flung up where the lip lands: how far they go, how high, how big, how late.
const FLUNG = [[-3, 13, 1.5, .01], [1, 19, 2, 0], [4, 23, 1.3, .012], [6.5, 17, 2.3, .004], [9, 21, 1.1, .02], [12, 14, 1.7, .01], [15, 17, .9, .026], [17, 9, 1.2, .02]];
// Whitewater boils up from there and rides on the outline: which point of it, how big, how late.
const FOAM = [[19, 4.2, 0], [22, 4.4, .008], [16, 4.2, .014], [25, 4, .02], [13, 3.8, .03], [28, 3.6, .03], [31, 3.1, .04], [10, 3.1, .05]];
function surf(c, t) {
  const y = 36.5, beat = t / 4.6, now = .84 * (beat - floor(beat)), waves = [now + .84, now].filter(p => p < 1.22).map(p => { // the last one is still washing out as the next one rises
    const flat = pose(BREAKER, p), at = []; for (let i = 0; i < flat.length; i += 2) at.push([flat[i], y - flat[i + 1] + .45 * sin(TAU * (flat[i] / 13 + t * .5)) * (1 - ease(0, 6, flat[i + 1]))]); return { p, at };
  });
  const curve = (c, l, first = 'moveTo') => { c[first](...l[0]); for (let i = 1; i < l.length - 1; i++) c.quadraticCurveTo(...l[i], (l[i][0] + l[i + 1][0]) / 2, (l[i][1] + l[i + 1][1]) / 2); c.lineTo(...l.at(-1)); };
  // The outline from one point to another, moved into the water by so much at each.
  const inside = (at, from, to, deep) => at.slice(from, to + 1).map(([x, y], i) => { const [a, b] = [at[from + i - 1], at[from + i + 1]], d = hypot(b[0] - a[0], b[1] - a[1]) || 1, w = deep(i / (to - from)); return [x - (b[1] - a[1]) / d * w, y + (b[0] - a[0]) / d * w]; });
  const swell = at => { c.moveTo(-60, 60); c.lineTo(-60, y); curve(c, at, 'lineTo'); c.lineTo(120, y); c.lineTo(120, 60); c.closePath(); };
  fill(c, .5, () => waves.forEach(w => swell(w.at)));
  for (const { p, at } of waves) {
    const rears = ease(.36, .52, p) * (1 - ease(LANDS, LANDS + .05, p)), white = ease(.36, .58, p) * (1 - ease(LANDS + .03, LANDS + .1, p));
    c.save(); c.beginPath(); swell(at); c.clip(); // paint on the water only
    if (rears) fill(c, .55 * rears, c => { // streaks of foam, drawn up the face and over into the lip
      for (const [deep, end] of [[3.4, 5], [7, 3], [10.8, 1]]) { const at0 = u => deep * (.45 + .55 * ease(0, .45, u)); curve(c, inside(at, LIP + 3, TROUGH + end, at0)); curve(c, inside(at, LIP + 3, TROUGH + end, u => at0(u) + 1.5 * sin(PI * u) ** .6).reverse(), 'lineTo'); c.closePath(); }
    });
    if (white) fill(c, 1, c => { curve(c, inside(at, CREST - 3, LIP, () => -1.5)); curve(c, inside(at, CREST - 3, LIP, u => 3.4 * white * sin(PI * min(1, u * .93 + .03)) ** .8).reverse(), 'lineTo'); c.closePath(); }); // the lip turns white
    c.restore();
    fill(c, 1, c => {
      FOAM.forEach(([i, r, late], k) => {
        const age = (p - LANDS - late) / .5, size = ease(0, .13, age) * (1 - ease(.4, 1.1, age)), a = k * 2.4 + 9 * p, flat = 1 - .55 * ease(.3, .9, age), x = at[i][0] - 1.6 + .7 * cos(a);
        if (size > .03) { c.moveTo(x + r * size * (2 - flat), 0); c.ellipse(x, min(y + .8, at[i][1] + 1.7 + .6 * sin(a)), r * size * (2 - flat), r * size * flat, 0, 0, TAU); }
      });
      for (const [far, high, r, late] of FLUNG) { const u = (p - LANDS - late) / (.075 + .0062 * high); if (u > 0 && u < 1) ball(c, [33.5 + far * u, y - 1 - high * 4 * u * (1 - u)], r * (1 - u * u * .7)); }
    });
  }
  behind(c, .2, water(t * .8 + 3, y + 7, 1.1));
}

/* ---------- On the page ---------- */
const DO = { surf, swim, paddle, sail }, STILL = { surf: 3.35, swim: 2.02, paddle: .35, sail: .95 }; // the moment to show people who prefer no movement
export const activityIcon = name => `<canvas class="act" data-do="${name}" aria-hidden="true"></canvas>`;
export function draw(c, name, t, ink) {
  c.save(); c.fillStyle = ink;
  DO[name](c, t); c.globalCompositeOperation = 'destination-in'; fill(c, 1, c => ball(c, [24, 24], 24)); c.restore();
}
const calm = matchMedia('(prefers-reduced-motion: reduce)'), all = document.getElementsByClassName('act');
export function play(at, fresh) { // in milliseconds; `fresh` draws only icons that have just arrived, so none is ever seen blank
  const dpr = min(devicePixelRatio || 1, 3);
  for (const box of all) {
    if (fresh && box.look) continue;
    const { left, right, top, bottom, width } = box.getBoundingClientRect(), size = Math.round(width * dpr), name = box.dataset.do;
    if (!size) continue;
    const ink = getComputedStyle(box).color, look = size + ink, far = right < 0 || left > innerWidth || bottom < -innerHeight || top > 2 * innerHeight;
    if (box.look === look && (far || calm.matches)) continue; // one picture is enough
    box.look = look;
    if (box.width !== size) box.width = box.height = size;
    const c = box.getContext('2d'); c.setTransform(size / 48, 0, 0, size / 48, 0, 0); c.clearRect(0, 0, 48, 48);
    draw(c, name, calm.matches ? STILL[name] : at / 1000, ink);
  }
}
