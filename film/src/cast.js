// Made by cast.py from the app's own action.js: the same figures and movement, without their badges or their water.
// Every figure is drawn in units, 48 to its box. LINE is the height of the water (or sand) it's on, and surface(name, x, t) the shape of the water round it.
// The things to do, each drawn as it's done: a surfer on a wave, a swimmer doing freestyle, a paddler standing up to paddle, a boat with
// the wind in its sails, someone taking it easy on a sandbank, another in a pool, and a dog out for a walk. Each is a function of time on a 48 by 48 grid, in one ink at a few strengths, so it suits a disc of any colour.

const { sin, cos, acos, atan2, hypot, sqrt, exp, min, max, floor, abs, PI } = Math, TAU = 2 * PI, DEG = PI / 180;

/* ---------- Tools ---------- */
// A smooth path through a table of poses. Each row starts with its moment. With `loop` it runs on from 1 back to 0.
function pose(rows, p, loop) {
  if (loop) p -= floor(p);
  const n = rows.length, i = max(0, rows.findLastIndex(r => r[0] <= p));
  const at = k => { if (!loop) return rows[max(0, min(n - 1, k))]; const j = (k + n) % n; return [rows[j][0] + (k - j) / n, ...rows[j].slice(1)]; };
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(at), h = c[0] - b[0] || 1, u = min(1, (p - b[0]) / h), v = 1 - u;
  return b.slice(1).map((from, k) => {
    const to = c[k + 1], out = (to - a[k + 1]) / (c[0] - a[0]) * h, into = (d[k + 1] - from) / (d[0] - b[0]) * h;
    return v * v * (1 + 2 * u) * from + u * u * (3 - 2 * u) * to + u * v * v * out - u * u * v * into;
  });
}
const ease = (from, to, v) => { v = max(0, min(1, (v - from) / (to - from))); return v * v * (3 - 2 * v); };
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

/* ---------- In three dimensions ---------- */
// x is ahead, y up and z towards us. The water slides back past whoever is on it, at RUN a second, so they move to the right.
const RUN = 19, chop = x => 1.1 * sin(TAU * x / 40) + .3 * sin(TAU * x / 14.3 + 1), chance = i => abs(sin(i * 127.1) * 437.5) % 1;
// Turned so the front comes towards us, seen from a little above, and drawn `k` times the size. Gives a point on the page and its thickness.
function camera(turn, tip, cx, cy, k = 1) {
  const [cw, sw, cp, sp] = [turn, tip].flatMap(a => [k * cos(a * DEG), k * sin(a * DEG)]);
  return ([x, y, z], r) => [cx + x * cw - z * sw, cy - y * cp + (x * sw + z * cw) * sp / k, r * k];
}
// Two bones that have to reach from one point to another, bent towards `way`: the joint, and where they get to.
function bend(from, to, one, two, way) {
  const d = to.map((v, i) => v - from[i]), far = hypot(...d) || .001, u = d.map(v => v / far), reach = max(min(far, (one + two) * .998), abs(one - two) + .01), a = (one * one - two * two + reach * reach) / (2 * reach), h = sqrt(max(0, one * one - a * a));
  const lean = way.reduce((s, v, i) => s + v * u[i], 0), n = way.map((v, i) => v - lean * u[i]), l = hypot(...n) || .001;
  return [from.map((v, i) => v + a * u[i] + h / l * n[i]), from.map((v, i) => v + reach * u[i])];
}
const line = (c, f, n, first = 'moveTo') => { for (let i = 0; i <= n; i++) c[i ? 'lineTo' : first](...f(i / n)); };
const below = (top, edge = 60, a = -60, b = 110) => c => { c.moveTo(a, edge); for (let x = a; x <= b; x++) c.lineTo(x, top(x)); c.lineTo(b, edge); c.closePath(); }; // or above, with the edge at the top
// White water along the surface, from x0 back over `run`: `high` says how much at each place. It stays put on the water, so it slides back.
const lump = (w, long) => abs(sin(PI * w / long + .7 * sin(w / 9))) ** .6;
const froth = (top, gone, x0, run, high) => [
  u => { const x = x0 - run * u; return [x, top(x) + .3 - high(x) * (.3 + .7 * lump(x + gone, 5.4))]; },
  u => { const x = x0 - run * (1 - u); return [x, top(x) + .3 + .9 * high(x) ** .5 * (.35 + .65 * lump(x + gone + 2, 6.7))]; },
];
const foam = (c, ...where) => { const [over, under] = froth(...where); line(c, over, 60); line(c, under, 60, 'lineTo'); c.closePath(); };
// Drops thrown up where something hits the water, `age` from 0 to 1.
function splash(c, [x, y], age, size, lean = 0) {
  if (age <= 0 || age >= 1) return;
  for (const [dx, high, r] of [[-1.7, 5.2, .95], [.5, 7.4, 1.15], [2.3, 4.4, .8]]) ball(c, [x + (dx + lean) * size * (.3 + age), y - high * size * 4 * age * (1 - age) + 1.5 * age], r * size * (1 - age) ** .6);
}
// Glints on the water, nearer ones faster. Each row is its height, pace, length and a head start.
const glints = (c, gone, rows) => fill(c, .5, c => {
  for (const [y, quick, long, first] of rows) for (let i = 0; i < 3; i++) { const x = 58 - (gone * quick + i * 23 + first) % 69, Y = y - .5 * chop(x + gone); c.moveTo(x, Y); c.quadraticCurveTo(x + long / 2, Y - 1.5, x + long, Y); c.quadraticCurveTo(x + long / 2, Y - .3, x, Y); }
});

/* ---------- Swimming ---------- */
// One arm through a freestyle stroke, half a stroke from the other: reach and glide, catch the water with the elbow high, pull under the body,
// push past the hip, then carry the hand forward, close to the water, under a high elbow. Moment, then where the hand is from the chest.
const STROKE = [
  [0, 15.8, .2, 5.5], [.045, 18, -1.4, 5.2], [.11, 19.6, -2.2, 5], [.2, 19.2, -3.4, 5], [.275, 16, -7.5, 5.6], [.345, 8.5, -12.6, 5.5], [.415, -1, -14, 4], [.48, -9.5, -11.6, 4.2],
  [.535, -15, -6, 5], [.58, -17.4, -.5, 6], [.635, -16.8, 3.2, 7.6], [.71, -13, 5, 9.8], [.785, -6.4, 5, 11], [.86, 2.6, 4.6, 10.4], [.935, 11.2, 3.2, 7.8],
];
function swim(c, t) { c.fillStyle = C.ink;
  const p = t / 2.4, gone = RUN * t, K = 1.18, X = 23.4 + .6 * sin(TAU * 2 * (p - .1)), Y = 28, at = camera(15, 8, X, Y, K);
  const roll = 40 * cos(TAU * (p - .79)) * DEG, side = (x, y, half, near, a = roll) => [x, y + near * half * sin(a), near * half * cos(a)]; // a point `half` out from the middle, as the body rolls
  const head = at([8.6, 0, 0])[0], bow = x => 1.7 * exp(-(((x - head - 7.4) / 2.8) ** 2)) - 1 * exp(-(((x - head + 1) / 4.4) ** 2)); // the head pushes up a wave, and leaves a dip beside it
  const top = x => Y - .8 * chop(x + gone) - bow(x), rise = .8 * chop(X + gone), see = ([x, y, z], r) => at([x, y + rise / K, z], r);
  const wet = (strength, near, draw, under = draw) => [[draw, -1, strength], [under, 60, .4 * strength]].forEach(([draw, edge, strength]) => { c.save(); c.beginPath(); below(x => top(x) + near * .16, edge)(c); c.clip(); c.fillStyle = strength === .62 ? C.shade : C.ink; fill(c, strength === .62 ? 1 : strength, draw); c.restore(); }); // whatever's under the water shows fainter
  const arm = (near, p) => {
    const [x, y, z] = pose(STROKE, p, true), shoulder = side(1.5 * cos(TAU * (p - .1)), -.2, 5, near), [elbow, hand] = bend(shoulder, [x, y, near * z], 8.6, 10.6, [0, 1, .5 * near]);
    return [see(shoulder, 2.7), see(elbow, 2.1), see(hand, 1.6)];
  };
  const far = arm(-1, p + .5), near = arm(1, p), kick = (s, d = 0) => sin(TAU * 3 * p + (s > 0 ? 0 : PI) + d);
  const [chest, hips] = [[.6, -.3, 2.6, 3.6, roll], [-12, -1.2, 2, 3, roll * .6]].map(([x, y, half, r, a]) => [1, -1].map(s => see(side(x, y, half, s, a), r)));
  const skull = see([9.2, 1, 0]), turned = 80 * ease(.5, .66, p - floor(p)) * (1 - ease(.76, .92, p - floor(p))) * DEG; // breathes on our side as this arm comes over
  const body = (c, grow = 0) => { limb(c, [chest[0], hips[0]], grow); limb(c, [chest[1], hips[1]], grow); limb(c, chest, grow); limb(c, [see([2, .2, 0], 2.7), see([7, .5, 0], 2.1)], grow); ball(c, skull, 4.4 * K + grow); };
  const legs = c => [1, -1].forEach((s, i) => limb(c, [hips[i], see([-22, -1.6 + 1.1 * kick(s, .9), s * 2], 2.1), see([-32, -1 + 2.4 * kick(s), s * 2], 1.3)]));
  wet(.62, -5, c => limb(c, far));
  erase(c, 1, c => body(c, 1));
  wet(1, 0, c => { body(c); legs(c); }, c => { body(c); legs(c); limb(c, near); });
  c.fillStyle = C.board; fill(c, 1, c => { // the strap of the goggles, and the eye when the face comes up
    for (const [d, r] of [[.55, 1], [-.55, -1]]) line(c, u => { const a = r * (u - .5) * PI; return at([9.2 - .4 + d + .6 * cos(a), 1 + rise / K + 4.6 * sin(a), 0], 1); }, 12, r > 0 ? 'moveTo' : 'lineTo'); c.closePath();
  });
  if (turned > .1) erase(c, .9, c => { const q = see([9.6, 1 - 3.4 * cos(turned), 3.4 * sin(turned)], 1); c.ellipse(q[0], q[1], 1.5, 1.2 * sin(turned), 0, 0, TAU); });
  c.fillStyle = C.ink; const past = near.map((q, i) => i ? q : near[0].map((v, k) => v + .45 * (near[1][k] - v))); // no gap at the shoulder itself
  c.save(); c.beginPath(); below(x => top(x) + .8, -1)(c); c.clip(); erase(c, 1, c => limb(c, past, 1)); fill(c, 1, c => limb(c, near)); c.restore();
  c.fillStyle = C.foam; fill(c, 1, c => foam(c, x => top(x) - .4, gone, head + 5, head + 26, x => { const far = head + 5 - x; return ease(0, 5, far) * (.6 + .9 * ease(20, 44, far)) * ease(58, 42, far); }));
  fill(c, 1, c => [.1, .24, .4, .55, .72].forEach((late, i) => { // drips off the forearm as it comes over
    const start = .6 + .36 * late, age = (p - floor(p) - start) / .13; if (age <= 0 || age >= 1) return;
    const [x, y, z] = pose(STROKE, start, true), [a, b] = [near[1], see([x, y, z], 1)], k = .35 + .65 * chance(i + 3); const X = a[0] + (b[0] - a[0]) * k - 1.5 * age, Y = b[1] - 1 + 7 * age * age; if (Y < top(X)) ball(c, [X, Y], .75 * (1 - .4 * age));
  }));
  const since = q => (q - floor(q)) / .2; // each hand goes in at the start of its stroke
  fill(c, 1, c => { splash(c, [see([16, 0, 5.5], 1)[0], top(44)], since(p), 1.1, .4); for (const [x, late, size] of [[-9.5, 0, 1.25], [-6, .5, .95], [-12.5, .28, .8]]) splash(c, [x, top(x)], (3 * p + late) % 1, size, -.3); });
  fill(c, .6, c => splash(c, [see([16, 0, -5.5], 1)[0], top(46) - .8], since(p + .5), .95, .4));
}

/* ---------- Paddling ---------- */
// Reach well ahead with the chest turned, bury the blade, then untwist and stand up to draw the board past it. At the feet the blade slices
// out sideways and swings forward again, low over the water. Moment, lean, twist, where the hips are, where the blade's tip is, and how far
// the shaft leans ahead and towards us on its way up.
const PADDLE = [
  [0, 36, 40, -4.6, 14.6, 21.5, -2, 8.6, -.29, -.17], [.08, 35, 35, -4.6, 14.2, 19.5, -7.6, 8.4, -.26, -.15], [.2, 26, 18, -3.6, 14.8, 12, -8.6, 8.4, -.06, -.12], [.32, 15, -4, -2.2, 15.6, 2.5, -7, 9, .2, -.14],
  [.4, 11, -13, -1.7, 15.9, -4, -3, 11, .34, -.24], [.47, 10, -14, -1.6, 16, -7, 1.6, 14, .43, -.46], [.6, 14, 0, -2.2, 15.7, 2, 2, 17, .2, -.52], [.74, 23, 20, -3.2, 15.2, 13, 1.8, 15.5, -.06, -.46], [.88, 32, 35, -4.2, 14.8, 20, 1.6, 11.5, -.25, -.3],
];
function paddle(c, t) { c.fillStyle = C.ink;
  const p = t / 2.5, [lean, twist, hx, hy, bx, by, bz, dx, dz] = pose(PADDLE, p, true), gone = RUN * t + 1.5 * sin(TAU * (p - .3)); // the board surges with each stroke, then glides
  const X = 20.6, Y = 38, K = .94, DECK = 2.2, LONG = 33, top = x => Y - .7 * chop(x + gone), at = camera(-11, 9, X, Y, K);
  const [bow, middle, stern] = [42, 23, 5].map(x => .7 * chop(x + gone)), rise = .5 * middle + .25 * (bow + stern), tip = .5 * atan2(bow - stern, 37) + (1.5 + 1.3 * sin(TAU * (p - .12))) * DEG;
  const see = ([x, y, z], r) => at([x * cos(tip) - y * sin(tip), y * cos(tip) + x * sin(tip) + rise / K, z], r);
  const [sl, cl, st, ct] = [lean, twist].flatMap(a => [sin(a * DEG), cos(a * DEG)]), hip = [hx, DECK + hy, 0], out = (from, half, s, a = 1) => [from[0] + s * half * st * a, from[1], from[2] + s * half * ct];
  const chest = [hip[0] + 9.4 * sl, hip[1] + 9.4 * cl, 0], shoulder = s => { const q = out(chest, 3.7, s, .8); q[0] += .6; q[1] += .8 - s * 1.2 * max(0, st); return q; };
  const grip = [bx + LONG * dx, by + LONG * sqrt(1 - dx * dx - dz * dz), bz + LONG * dz], tipAt = [bx, by, bz], shaft = u => grip.map((v, i) => v + u * (tipAt[i] - v));
  const leg = s => { const foot = [s * .6, DECK + .9, s * 3.8], [knee] = bend(out(hip, 2, s, .3), foot, 8.7, 8.6, [1, 0, .25 * s]); return [see(out(hip, 2, s, .3), 2.7), see(knee, 2.1), see(foot, 1.5)]; };
  const arm = (s, to) => { const [elbow, hand] = bend(shoulder(s), to, 7.4, 8.4, [-.2, -1, .8 * s]); return [see(shoulder(s), 2.1), see(elbow, 1.8), see(hand, 1.5)]; };
  const torso = (c, grow = 0) => { for (const s of [1, -1]) limb(c, [see(out(hip, 1.6, s, .3), 2.8), see(out(chest, 1.9, s), 3)], grow); limb(c, [1, -1].map(s => see(out(chest, 1.9, s), 3)), grow); limb(c, [see(chest, 2), see([chest[0] + 3.6 * sl * .8, chest[1] + 3.8, 0], 1.8)], grow); };
  const face = [chest[0] + 5.4 * sl * .75, chest[1] + 7.3, 0], head = see(face);
  const oar = (c, grow = 0) => { limb(c, [see(grip, 1), see(shaft(.72), 1)], grow); limb(c, [see(shaft(.72), 1), see(shaft(.8), 2.2), see(shaft(.97), 1.9)], grow); };
  const high = arm(-1, grip), low = arm(1, shaft(.42)), beyond = low.map((q, i) => i ? q : q.map((v, k) => v + .5 * (low[1][k] - v))); // past the shoulder, where the arm stands clear of the body
  const brim = (c, grow = 0) => limb(c, [see([face[0] + 1, face[1] + 1.5, 0], 1.2), see([face[0] + 5.6, face[1] + .9, 0], .6)], grow);
  c.fillStyle = C.shade; fill(c, 1, c => limb(c, leg(-1))); c.fillStyle = C.ink;
  erase(c, 1, c => { limb(c, leg(1), .8); torso(c, .8); });
  fill(c, 1, c => { torso(c); limb(c, leg(1)); limb(c, high); });
  erase(c, 1, c => ball(c, head, 4.3)); fill(c, 1, c => { ball(c, head, 3.7); brim(c); });
  const rail = (y, s) => u => { const e = abs(2 * u - 1), x = -18 + 40 * u, w = 5 * (1 - e ** 3.4) ** .6; return see([x, DECK + 2.4 * ease(.55, 1.05, u) ** 2 - y * (1 - e ** 7), s * w], 1); };
  fill(c, 1, c => { line(c, rail(0, -1), 24); line(c, u => rail(2, 1)(1 - u), 24, 'lineTo'); c.closePath(); });
  erase(c, 1, c => { oar(c, .85); limb(c, beyond, .85); });
  fill(c, 1, c => { oar(c); limb(c, low); ball(c, see(grip), 1.7); }); c.fillStyle = C.board; fill(c, 1, c => limb(c, [see(shaft(.72), .9), see(shaft(.8), 2.2), see(shaft(.97), 1.9)])); c.fillStyle = C.ink;
  erase(c, .55, below(x => top(x) + 1));
  const nose = see([21, 0, 0], 1)[0], blade = see(shaft(.86), 1), since = q => p - q - floor(p - q), dip = since(.02), left = since(.4); // since the blade went in, and since it came out
  c.fillStyle = C.foam; fill(c, 1, c => {
    foam(c, x => top(x) + .5, gone, nose - 5, 46, x => { const far = nose - 5 - x; return .75 * ease(0, 4, far) * (1 - .55 * ease(4, 18, far)) * ease(46, 34, far); });
    splash(c, [see([19.5, 0, 8.5], 1)[0], top(40)], dip / .16, .8, .3);
    for (const [late, k] of [[.06, .99], [.13, .9], [.2, 1], [.28, .93]]) { const u = (left - late) / .13, [x, y] = see(shaft(k), 1); if (u > 0 && u < 1 && y + 9 * u * u < top(x) + 1) ball(c, [x - 2 * u, y + 1.5 + 9 * u * u], .7); } // drips off the blade
  });
  const age = left / .5, x = see([-3, 0, 9.5], 1)[0] - RUN * 2.5 * left; // each stroke leaves a swirl, which the board leaves behind
  if (age < 1) fill(c, .75 * (1 - age), c => { for (const [r, h] of [[2.2 + 3 * age, .8], [1 + 1.6 * age, .5]]) { c.ellipse(x, top(x) + 3, r * 1.5, r * .5, 0, 0, TAU); c.ellipse(x, top(x) + 3, r * 1.5 - h, max(.05, r * .5 - h * .55), 0, 0, TAU, true); c.closePath(); } });
}

/* ---------- Sailing ---------- */
// A dinghy on a reach, worked out in three dimensions: x ahead, y up, z towards us, with the wind on our side. Sails that are drawing
// well hold one full curve, so they keep still. The hull rides the waves, and the water and the air run past.
function sail(c, t) {
  const gust = .5 + .36 * sin(TAU * t / 7.6) + .14 * sin(TAU * t / 3.3 + 1), gone = RUN * t, top = x => 37 - chop(x + gone);
  const [bow, middle, stern] = [32, 21, 10].map(x => chop(x + gone)), rise = .5 * middle + .25 * (bow + stern);
  const [ch, sh, cp, sp, cw, sw] = [13 + 5 * gust, 2.5 + .55 * atan2(bow - stern, 22) / DEG, -26].flatMap(a => [cos(a * DEG), sin(a * DEG)]);
  const at = ([x, y, z]) => { // lean away from us, lift the bow, then turn a little away
    [y, z] = [y * ch + z * sh, z * ch - y * sh]; [x, y] = [x * cp - y * sp, x * sp + y * cp];
    return [22.8 + .8 * gust + x * cw - z * sw, 37 - rise - y];
  };
  const cut = (strength, width, draw) => { c.globalCompositeOperation = 'destination-out'; c.globalAlpha = strength; c.lineWidth = width; c.beginPath(); draw(c); c.stroke(); c.globalCompositeOperation = 'source-over'; };
  c.fillStyle = C.foam; if (C.badge) fill(c, .45, c => { // wind in the air, behind the sails
    for (const [y, late, long] of [[9, 0, 14], [16.5, .37, 17], [25, .7, 14]]) {
      const p = t / 2.1 + late, x0 = 50 - 82 * (p - floor(p)), edge = side => u => { const x = x0 + long * u; return [x, y + 1.1 * sin(x / 6) + side * .52 * sin(PI * u ** .6)]; };
      line(c, edge(1), 10); line(c, u => edge(-1)(1 - u), 10, 'lineTo'); c.closePath();
    }
  });
  // A sail: u runs from the edge on the mast or the stay to the free edge, v from the foot to the head.
  const sailcloth = (tack, head, foot, angle, round) => (u, v) => {
    const wide = foot * (.97 * (1 - v) ** round + .03), a = (angle + 12 * v) * DEG, belly = (1.1 + .23 * gust) * wide * u ** .8 * (1 - u) * (1 - .4 * u);
    return at([0, 1, 2].map(i => tack[i] + (head[i] - tack[i]) * v - [cos(a) * wide * u + sin(a) * belly, 0, sin(a) * wide * u + cos(a) * belly][i]));
  };
  for (const [f, strength] of [[sailcloth([15.6, 5.4, 0], [-.3, 28, 0], 13, 15, .94), .68], [sailcloth([1.4, 6.6, 0], [-1, 32.6, 0], 13.8, 12, .68), 1]]) {
    const whole = c => { line(c, v => f(0, v), 4); line(c, v => f(1, 1 - v), 16, 'lineTo'); line(c, u => f(1 - u, 0), 10, 'lineTo'); c.closePath(); };
    erase(c, 1, whole); c.fillStyle = strength < 1 ? C.jib : C.sail; fill(c, 1, whole); cut(C.seam, .8, () => { for (const v of [.24, .48, .72]) line(c, u => f(u, v), 12); });
  }
  const mast = [[1.4, 4, 0], [-1.1, 34, 0]].map(at);
  erase(c, 1, c => limb(c, mast.map(p => [...p, 1.1]))); c.fillStyle = C.ink;
  fill(c, 1, c => {
    limb(c, [[...mast[0], .7], [...mast[1], .5]]);
    line(c, s => at([-14.6 + 31.6 * s, 3.3 + 1.9 * s ** 2.4, 3.3 * (1 - s ** 3) ** .7]), 14); line(c, s => at([13.6 - 27.4 * s, -1.7 * sin(PI * (.95 - .85 * s)), 1.6 * s]), 12, 'lineTo'); c.closePath(); // the hull
  });
  c.fillStyle = C.flag; fill(c, 1, c => { const flag = side => u => at([-1.1 - 6.2 * u, 33.2 + side * (1 - u) + .5 * u * sin(TAU * (u - 1.4 * t)), -1.6 * u]); line(c, flag(-1), 8); line(c, u => flag(1)(1 - u), 8, 'lineTo'); c.closePath(); }); c.fillStyle = C.foam;
  erase(c, .6, below(top));
  // White water: thrown up at the bow, it stays put on the water, so it slides back along the hull and thins out behind.
  const stem = at([13.2, 0, 0])[0], met = (stem + gone) / 40 - .1, since = met - floor(met), big = .7 + .6 * chance(floor(met));
  const high = x => { const far = stem + 2.4 - x; return ease(0, 3.4, far) * (1 + 2.6 * (.5 + .5 * sin(TAU * ((x + gone) / 40 - .2))) * (1 - ease(2, 17, far)) + .5 * (1 - ease(3, 24, far))) * (1 - .8 * ease(24, 44, far)); };
  const [over, under] = froth(top, gone, stem + 2.4, stem + 4.4, high);
  cut(1, 1.5, () => line(c, over, 60));
  fill(c, 1, c => { line(c, over, 60); line(c, under, 60, 'lineTo'); c.closePath(); splash(c, [stem + 2.2, top(stem) - .6], since / .36, 1.05 * big, .5); splash(c, [stem + 3.4, top(stem) - .2], (since - .05) / .3, .8 * big, .9); });
}

/* ---------- Surfing ---------- */
// A wave from the side as it throws its lip, with the surfer keeping pace. Water runs in from the right, slows as it climbs the face, then goes over
// with the lip. Each row is a moment, in seconds after a drop of water comes in, then where it is if it runs along the face, and along the back.
const END = 5.3, FINE = 20, FLOW = [
  [0, 56, 39.6, 56, 60], [.5, 44, 39.5, 40, 62], [.9, 34.6, 38.8, 22, 60], [1.3, 26, 36.4, 6, 54], [1.7, 19, 32, -6, 44], [2.1, 14.2, 26.4, -10, 33], [2.55, 11.8, 20.4, -8, 22.5], [3.05, 12.4, 14.9, -2, 14],
  [3.6, 15.8, 11, 6, 8.2], [4.2, 20.8, 10, 15.6, 5.2], [4.75, 25.2, 11.8, 23.8, 6.8], [5.1, 27.6, 15, 28, 13.2], [END, 28.3, 17.8, 28.4, 17.5],
], STREAM = Array.from({ length: END * FINE + 2 }, (_, i) => pose(FLOW, min(END, i / FINE)));
function surf(c, t) {
  const gone = 1.25 * RUN * t, heave = sin(TAU * t / 5.2);
  // A place in the water: `s` from the face, 0, through to the back, 1, then the moment, and how far to the left of the flow, which is out into the hollow.
  const at = (s, u, far = 0) => {
    const w = max(0, min(END, u)) * FINE, i = floor(w), f = w - i, [p, q] = [STREAM[i], STREAM[i + 1]], mix = (r, k) => r[k] + s * (r[k + 2] - r[k]), [ax, ay, bx, by] = [mix(p, 0), mix(p, 1), mix(q, 0), mix(q, 1)], d = hypot(bx - ax, by - ay) || 1, up = heave * ease(1.6, 4, u), x = ax + f * (bx - ax);
    return [x + far * (by - ay) / d + .6 * up, ay + f * (by - ay) - far * (bx - ax) / d - .5 * up - .55 * chop(x + gone) * ease(1.7, .8, u)];
  };
  const bulge = v => sin(PI * v) ** .7;
  const ribbon = (c, from, to, n, s, one, two) => { const f = g => v => { const u = from + (to - from) * v; return at(typeof s === 'number' ? s : s(v), u, g(v, u)); }; line(c, f(one), n); line(c, v => f(two)(1 - v), n, 'lineTo'); c.closePath(); };
  const slab = (c, from, to, s) => { line(c, v => at(s, from + (to - from) * v), 40); line(c, v => at(1, to + (from - to) * v), 24, 'lineTo'); c.closePath(); };
  const p = t / 2.6, mid = 1.02 + .1 * sin(TAU * p), [X, Y] = at(0, mid), [tail, nose] = [.42, -.38].map(d => at(0, mid + d)), none = () => 0;
  const hump = x => BACK.at(x), crest = []; for (let u = 3.35; u <= END - .16; u += .03) crest.push(at(1, u));
  c.fillStyle = C.far; fill(c, 1, c => ribbon(c, 1.1, 5, 30, 0, none, v => -5.5 * sin(PI * v) ** .8)); // the far side of the barrel
  c.fillStyle = C.wave; fill(c, 1, c => { c.moveTo(-130, 62); for (let x = -130; x < crest[0][0]; x += 2) c.lineTo(x, hump(x) - .4 * chop(.7 * x + gone) * ease(-130, -60, x)); for (const [x, y] of crest) c.lineTo(x, y); for (let u = END - .16; u >= 0; u -= .03) c.lineTo(...at(0, u)); c.lineTo(56, 62); c.closePath(); });
  c.fillStyle = C.glow; fill(c, .5, c => { line(c, v => at(0, 1.5 + (END - 1.5) * v), 40); line(c, v => at(.34 * sin(PI * v) ** .6, END + (1.5 - END) * v), 40, 'lineTo'); c.closePath(); }); // light through the thin part
  c.fillStyle = C.foam;
  // Streaks in the water, which stretch where it's quick.
  fill(c, .3, c => {
    for (const [s, late, long] of [[-.2, .3, .4], [.07, 0, .5], [.2, .9, .62], [.33, .35, .5], [.48, 1.2, .6], [.64, .6, .5], [.8, .1, .55]]) for (let n = 0; n < 4; n++) {
      const u = (t + late + n * 1.5) % 6 - .6, [x, y] = at(s, u + long / 2); if (hypot(x - 24, y - 24) < 32 && (s > 0 || u > 1.7 && u < 3.9)) ribbon(c, u, u + long, 7, s, v => .55 * bulge(v), v => -.55 * bulge(v));
    }
  });
  // The lip breaks up into white water, which it carries over: lumps along its back, fingers reaching down in front, and drops thrown off the end.
  const high = u => ease(2.6, 4.5, u) * (1 - .6 * ease(4.6, END, u)), tip = v => 1 - v ** 7, deep = u => { const [ax, ay] = at(0, u), [bx, by] = at(1, u); return hypot(bx - ax, by - ay); }; // white right through at the end
  fill(c, 1, c => {
    ribbon(c, 2.4, END, 46, 1, (v, u) => tip(v) * (.25 + high(u) * (.2 + .9 * lump((u - t) * 9, 3.4))), (v, u) => -max(tip(v) * (.2 + high(u) * (1 + 3.2 * (1 - lump((u - t) * 9 + 2, 4.4)) ** 1.2)), u > 4.6 ? 1.1 * ease(4.6, 5.05, u) * deep(u) : 0));
    ball(c, at(.5, 5.16), .8);
    for (let i = 0; i < 12; i++) { const w = t / 1.1 + i / 12, age = w % 1, k = chance(floor(w) + i * 7), q = chance(floor(w) * 3 + i), T = 1.1 * age, [x, y] = at(.7, 4.7 + .6 * q); ball(c, [x + (5 * k - .5) * T, y + (1 + 3.5 * q) * T + 6 * T * T], (.75 + .75 * k) * min(1, .5 + 4 * age) * (1 - age) ** .7); }
  });
  // The surfer. The board sits along the face and works up and down it.
  const pitch = atan2(nose[1] - tail[1], nose[0] - tail[0]), K = .94, see = camera(-8, 10, X + .2, Y - .2, K);
  const deck = ([x, y, z], a = pitch) => [x * cos(a) + y * sin(a), y * cos(a) - x * sin(a), z], add = (a, b, k = 1) => a.map((v, i) => v + k * b[i]);
  const low = .5 + .5 * sin(TAU * (p + .2)), face = 70 * DEG, ahead = [sin(face), 0, cos(face)], across = [cos(face), 0, -sin(face)], lean = (25 + 12 * low) * DEG;
  const hip = add(deck([-.4, 0, 0]), [0, 11 - 1.6 * low, 0]).map((v, i) => v - (1.4 + .8 * low) * ahead[i]), up = add([0, cos(lean), 0], ahead, sin(lean)), chest = add(hip, up, 6.6), skull = add(add(chest, up, 4.8), [1.1, .7, 0]);
  const reach = (from, to, one, two, way, r) => { const [mid, end] = bend(from, to, one, two, way); return [see(from, r[0]), see(mid, r[1]), see(end, r[2])]; };
  const leg = s => reach(add(hip, across, 1.7 * s), deck([s > 0 ? 4.8 : -6, 1.7, s > 0 ? -.4 : .6]), 6, 6, s > 0 ? [1, .3, .3] : [.8, .3, .6], [2.25, 1.8, 1.25]);
  const arm = (s, to) => reach(add(chest, across, 2.7 * s), add(chest, to), 5.2, 5.8, [.1, -1, .3], [1.6, 1.35, 1.1]);
  const front = arm(1, [12, .1 + 1.5 * low, -.6]), rear = arm(-1, [-10.8, 2.6 - 1.4 * low + .7 * sin(TAU * (2 * p + .3)), 3]);
  const rider = (c, g = 0) => { for (const l of [leg(1), leg(-1), front, rear]) limb(c, l, g); for (const s of [1, -1]) limb(c, [see(add(hip, across, 1.1 * s), 2.1), see(add(chest, across, 1.4 * s), 2.3)], g); limb(c, [1, -1].map(s => see(add(chest, across, 1.4 * s), 2.3)), g); limb(c, [see(chest, 1.7), see(skull, 1.5)], g); ball(c, see(skull, 2.9), 2.9 * K + g); };
  const board = (c, g = 0) => { const e = (u, s) => { const w = abs(2 * u - 1), x = -10 + 21.5 * u; return see(deck([x * (1 + g * .1), 1 + 1.7 * ease(.5, 1.05, u) ** 2 - (s > 0 ? 1.2 * (1 - w ** 5) : 0) + (s < 0 ? g : 0), s * 2.6 * (1 - w ** 3) ** .6]), 1); }; line(c, u => e(u, -1), 20); line(c, u => e(1 - u, 1), 20, 'lineTo'); c.closePath(); };
  c.fillStyle = C.foam; fill(c, 1, c => {
    // White water peels off the board and runs up the face behind it, breaking up as it goes.
    const wide = side => (v, u) => { const old = max(0, u - mid - .3), much = ease(-.25, .2, u - mid) * (.9 + 1.3 * min(1, old) ** .7); return side * max(side > 0 ? .5 * ease(-.3, -.1, u - mid) * ease(.6, .3, u - mid) : 0, much * (.7 + .3 * lump((u - t) * 14 + side * 3, side > 0 ? 6.7 : 4.7) - (old / 1.75) ** 1.6)); };
    ribbon(c, mid - .3, mid + 2.1, 46, v => .1 * ease(.3, 1, v), wide(1), wide(-1));
    for (let i = 0; i < 9; i++) { const w = t / .75 + i / 9, age = w % 1, k = chance(floor(w) * 5 + i), q = chance(floor(w) * 7 + i * 3), T = .75 * age; ball(c, [tail[0] + 1 - (5 + 9 * k) * T, tail[1] + .3 - (7 + 8 * q) * T + 11 * T * T], (.6 + .7 * k) * (1 - age) ** .7); } // spray off the tail
  });
  c.fillStyle = C.board; fill(c, 1, c => board(c)); erase(c, 1, c => rider(c, .5)); c.fillStyle = C.ink; fill(c, 1, c => rider(c));
}

/* ---------- Walking the dog ---------- */
// Drawn from real dogs. The legs swing as they do in dogs that were filmed and measured (Catavitello, Ivanenko and Lacquaniti, PLoS One, 2015), the knee and
// hock bend as they do in Beagles (J Vet Med Sci 83:116, 2021), and the outline comes from photos of dogs mid-walk. A back paw lands, then the front one on
// that side a sixth of a step later, then the other two. Each stays put for three fifths of a step. Then the front paw folds right back and skims through,
// low over the sand, while the back foot only hangs and swings.
const PACE = 1.05, DOWN = .61, SPEED = 25;
// Moment, how far the pastern slopes ahead in degrees, where the paw is from its shoulder or hip, how high, how far the toes hang, and then the shoulder blade.
const FORE = [[0, 30, 7.6, 0, 0, 32], [.1, 32, 5.1, 0, 0, 26], [.25, 25, 1.35, 0, 0, 18], [.4, 13, -2.4, 0, 0, 11], [.5, 0, -4.9, 0, 0, 9], [.56, -20, -6.4, 0, 4, 7], [.61, -52, -7.65, 0, 22, 5], [.66, -82, -7.3, 1.05, 60, 7], [.71, -88, -4.2, 1.8, 85, 11], [.77, -65, -.2, 2, 80, 16], [.83, -22, 3.6, 1.8, 55, 22], [.89, 18, 6.9, 1.45, 24, 28], [.95, 30, 8.2, .7, 6, 33]];
const HIND = [[0, 33, 7.2, 0, 0], [.1, 30, 4.7, 0, 0], [.2, 18, 2.2, 0, 0], [.3, 5, -.3, 0, 0], [.4, -7, -2.8, 0, 0], [.5, -22, -5.3, 0, 2], [.56, -32, -6.8, 0, 8], [.61, -33, -8.05, 0, 26], [.66, -25, -7.4, .8, 52], [.72, -5, -4.3, 1.25, 55], [.79, 17, 0, 1.3, 38], [.86, 32, 4.1, 1.1, 18], [.93, 36, 7.1, .6, 6]];
// A smooth outline through a ring of points.
function outline(c, p) {
  const n = p.length, at = i => p[(i + n) % n];
  c.moveTo(...p[0]);
  for (let i = 0; i < n; i++) { const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; c.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, ...d); }
  c.closePath();
}
// The skin over a leg, from its bones. It starts from two points on the body, then each row is how far down the bones, and how far out the front and back are.
function skin(c, bones, [front, back], rows, grow = 0) {
  const way = i => { const [a, b] = [bones[max(0, i)], bones[min(bones.length - 1, i + 1)]], d = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  const side = rows.map(([u, ahead, behind]) => {
    const i = min(bones.length - 2, floor(u)), v = u - i, [a, b] = [bones[i], bones[i + 1]], w = way(i), k = v < .3 && i ? .5 - v / .6 : v > .7 && i < bones.length - 2 ? (v - .7) / .6 : 0, o = v < .5 ? way(i - 1) : way(i + 1);
    const x = w[0] + k * (o[0] - w[0]), y = w[1] + k * (o[1] - w[1]), l = hypot(x, y) || 1, at = d => [a[0] + v * (b[0] - a[0]) + d * y / l, a[1] + v * (b[1] - a[1]) - d * x / l];
    return [at(ahead + grow), behind && at(-behind - grow)];
  });
  outline(c, [front, ...side.map(s => s[0]), ...side.map(s => s[1]).filter(Boolean).reverse(), back]);
}
const ARM = [[2.15, 2.1, 1.9], [2.5, 1.5, 1.5], [2.86, 1.2, 1.15], [3.04, 1.2, 1.25], [3.5, 1.05, 1.05], [3.95, 1.2, 1.15], [4.5, 1.05, 1.05], [5, .55, .85]];
const THIGH = [[.55, 3.4, 0], [.95, 2.2, 3.4], [1.25, 1.75, 2.5], [1.6, 1.4, 1.5], [1.88, 1.2, 1.15], [2.02, 1.15, 1.45], [2.45, 1, 1], [2.92, 1.15, 1.1], [3.5, 1.05, 1.05], [4, .55, .85]];
function walk(c, t) { c.fillStyle = C.ink;
  const p = t / PACE, G = 38.3, X = 22.9, K = .94, LAG = .16, sway = (at, much) => -much * cos(TAU * 2 * (p - at)), at = (o, x, y) => [o[0] + x, o[1] + y];
  c.save(); c.translate(X, G); c.scale(K, K); // the sand is at 0 from here on, and the middle of the dog too
  const W = [6.4, -19.9 + sway(LAG + .3, .34)], H = [-9.7, -17.3 + sway(.3, .36)], nod = sway(LAG + .36, .5);
  const leg = (rows, top, q, long) => {
    const when = q - floor(q), down = when < DOWN, [lean, x, up, hang, blade] = pose(rows, when, true), a = lean * DEG, h = hang * DEG, pad = [top[0] + (down ? rows[0][2] - SPEED * when : x), -1.05 - (down ? 0 : max(0, up))];
    return { blade: blade * DEG, joint: [pad[0] - long * sin(a), pad[1] - long * cos(a)], pad, toe: [pad[0] + 1.8 * cos(h), pad[1] + 1.8 * sin(h) + .12] };
  };
  const fore = near => { const f = leg(FORE, W, p - LAG - (near ? 0 : .5), 3.1), shoulder = [W[0] + 6.5 * sin(f.blade), W[1] + 6.5 * cos(f.blade)]; return [W, shoulder, bend(shoulder, f.joint, 4.9, 8.5, [-1, .1])[0], f.joint, f.pad, f.toe]; };
  const hind = near => { const f = leg(HIND, H, p - (near ? 0 : .5), 4.7); return [H, bend(H, f.joint, 7.15, 7.3, [1, 0])[0], f.joint, f.pad, f.toe]; };
  const arm = (bones, g) => c => skin(c, bones, [at(W, 5.2, 6), at(W, -1.6, 6.4)], ARM, g), thigh = (bones, g) => c => skin(c, bones, [at(H, 4.4, -.4), at(H, -4.3, .4)], THIGH, g);
  const head = at(W, 9.7, -3.3 + nod), tilt = (8 + 3 * nod) * DEG, face = (x, y) => [head[0] + 1.1 * (x * cos(tilt) - y * sin(tilt)), head[1] + 1.1 * (x * sin(tilt) + y * cos(tilt))];
  // From the root of the tail along the back and up the neck, then down the throat and chest and back under the belly.
  const body = c => outline(c, [at(H, -3.9, -2.4), at(H, -1.4, -4.1), at(H, 3, -4.6), at(H, 8, -4.2), at(W, -3, -1.7), at(W, 1, -2.2), at(W, 3.4, -3.3 + .3 * nod), at(W, 5.4, -4.7 + .7 * nod), face(-2.6, -1.9), face(1.6, 0), face(.5, 3.2), at(W, 8.4, 2 + .4 * nod), at(W, 6.9, 5), at(W, 5.6, 7.8), at(W, 2, 9.9), at(W, -2.4, 9.4), at(W, -7, 7.8), at(H, 5, 3.4), at(H, 0, 4), at(H, -3.6, 2.6), at(H, -4.7, 0)]);
  const pant = .5 + .5 * sin(TAU * t * 2.4);
  const skull = c => {
    outline(c, [face(-3.1, -.4), face(-2.4, -2.8), face(-.2, -3.5), face(1.9, -2.8), face(3, -1.4), face(5.4, -.9), face(6.9, -.5), face(7.3, .5), face(6.6, 1.5), face(3.4, 2.1), face(.8, 3.1), face(-2, 2.6)]);
    outline(c, [face(0, 1), face(3, 1.6), face(5.4, 2.2 + .5 * pant), face(5.5, 3 + .6 * pant), face(3.4, 3.2 + .4 * pant), face(.4, 3.4)]);
  };
  const flap = .45 * sin(TAU * 2 * (p - .42)), ear = g => c => outline(c, [face(-1.6 - .8 * g, -1.7 - g), face(-.3 + .5 * g, -1.9 - g), face(.6 + g, -.7 - .3 * g), face(.5 + g + .2 * flap, .9), face(-.3 + .7 * g + .6 * flap, 2.4 + .7 * g), face(-1.3 + flap, 3.1 + g), face(-2.2 - .9 * g + .7 * flap, 2 + .4 * g), face(-2.3 - g + .2 * flap, .1)]);
  const tail = c => {
    let a = (-160 + 5 * sin(TAU * p)) * DEG, [x, y] = at(H, -1.2, -1.3); const l = [], r = [];
    for (let i = 0; i < 10; i++) { const w = 2.1 - .16 * i; l.push([x + w * sin(a), y - w * cos(a)]); r.unshift([x - w * sin(a), y + w * cos(a)]); a += ((i ? 11 : 0) + 5 * sin(TAU * (p - .08 * i))) * DEG; x += 1.5 * cos(a); y += 1.5 * sin(a); }
    outline(c, [...l, [x - .7 * cos(a), y - .7 * sin(a)], ...r]);
  };
  const [a, b, d, e] = [fore(1), hind(1), fore(0), hind(0)];
  c.fillStyle = C.shade; fill(c, 1, c => { arm(d)(c); thigh(e)(c); }); c.fillStyle = C.ink;
  erase(c, 1, body); erase(c, 1, arm(a, .7)); erase(c, 1, thigh(b, .7));
  for (const part of [tail, body, skull, arm(a), thigh(b)]) fill(c, 1, part);
  c.save(); c.beginPath(); body(c); c.clip(); c.fillStyle = C.board; fill(c, 1, c => limb(c, [[...at(W, 4.1, -4.9 + .6 * nod), .72], [...at(W, 7.4, 4.4 + .3 * nod), .72]])); c.restore();
  c.fillStyle = C.shade; fill(c, 1, ear(.34)); c.fillStyle = C.ink; fill(c, 1, ear(0)); c.fillStyle = C.eye; fill(c, 1, c => ball(c, face(2.3, -1), .5)); c.fillStyle = C.ink;
  c.restore();
}

/* ---------- The pool ---------- */
// Lying back in a rubber ring with a hand behind the head and the feet in the water. The ring rocks and drifts, and each kick sends out a ripple.
// It repeats every 6 seconds.
function pool(c, t) {
  const p = t / 6, rock = sin(TAU * 2 * p), drift = sin(TAU * p), X = 21.6 + drift, Y = 32.6 + .4 * sin(TAU * 2 * (p - .1)), tilt = (1.8 * rock + 1) * DEG, EDGE = 25;
  const see = ([x, y], r = 1) => [X + x * cos(tilt) - y * sin(tilt), Y - y * cos(tilt) - x * sin(tilt), r]; // x to the feet, y up
  const hip = [-1.4, 1.6], chest = [-8.4, 8.6 + .2 * rock], head = [-12.2 + .3 * drift, 15 + .3 * rock], knob = ([x, y]) => [x, y, 0], joint = (from, to, one, two, way) => bend(knob(from), knob(to), one, two, knob(way))[0];
  const leg = s => { const up = max(0, sin(TAU * (3 * p + (s > 0 ? 0 : .5)))), foot = [18.2 - .8 * up + (s > 0 ? 0 : 1.7), -.4 + 3.6 * up], knee = joint(hip, foot, 12.2, 11.6, [-.1, 1]); return [see(hip, 3), see([knee[0], knee[1] + (s > 0 ? 0 : 1.3)], 2.3), see(foot, 1.5), see([foot[0] + 1.9, foot[1] + 1.5], 1.1)]; };
  const arm = (() => { const from = [chest[0] - .6, chest[1] + 1.6], hand = [head[0] - 2, head[1] + .4]; return [see(from, 2), see(joint(from, hand, 7.4, 7.2, [-1, .15]), 1.7), see(hand, 1.4)]; })();
  const torso = (c, g = 0) => { limb(c, [see(hip, 3.6), see(chest, 3.4)], g); limb(c, [see(chest, 2.1), see(head, 1.9)], g); ball(c, see(head), 3.9 + g); };
  const ring = (c, from, to, g = 0) => { const at = (k, a) => see([.4 + (13.2 * k + (k > 1 ? g : -g)) * cos(a), -.4 - (5 * k + (k > 1 ? 1 + g : -g)) * sin(a)]); line(c, u => at(1.22, from + (to - from) * u), 30); line(c, u => at(.68, to + (from - to) * u), 30, 'lineTo'); c.closePath(); }; // seen from a little above: the near side runs from 0 to half way round
  const stripes = half => erase(c, .5, c => { for (let i = 0; i < 5; i++) ring(c, half + PI * (i + .1) / 5, half + PI * (i + .58) / 5, .1); });
  fill(c, .75, c => { for (const x of [33.4, 39.8]) limb(c, [[x, 31, .75], ...Array.from({ length: 13 }, (_, i) => [x + 1.7 - 1.7 * cos(i * PI / 12), 15.4 - 1.8 * sin(i * PI / 12), .75]), [x + 3.4, 17, .75]]); for (const y of [20.6, 28.4]) limb(c, [[33.4, y, .7], [39.8, y, .7]]); }); // the ladder
  erase(c, .55, c => c.rect(0, EDGE, 48, 9)); erase(c, 1, c => c.rect(0, EDGE - 1.9, 48, 1.9)); fill(c, .62, c => c.rect(0, EDGE - 1.6, 48, 1.6)); // and the edge of the pool
  erase(c, 1, c => ring(c, PI, TAU, .8)); fill(c, .7, c => ring(c, PI, TAU)); stripes(PI);
  erase(c, 1, c => limb(c, arm, .8)); fill(c, 1, c => limb(c, arm));
  erase(c, 1, c => torso(c, .8)); fill(c, 1, c => torso(c));
  erase(c, 1, c => { const [x, y] = see([head[0] + 1.7, head[1] + 1.8]); c.ellipse(x, y, 1.75, 1.15, .75, 0, TAU); limb(c, [see([head[0] + 1, head[1] + 1.5], .35), see([head[0] - 1.9, head[1] + .3], .3)]); }); // sunglasses
  erase(c, 1, c => ring(c, 0, PI, .8)); fill(c, 1, c => ring(c, 0, PI)); stripes(0);
  erase(c, 1, c => limb(c, leg(-1), .8)); fill(c, .7, c => limb(c, leg(-1)));
  erase(c, 1, c => limb(c, leg(1), .8)); fill(c, 1, c => { limb(c, leg(1)); limb(c, [see(hip, 3.6), see(chest, 3.4)]); });
  const wave = x => .45 * sin(TAU * (x / 21 - 3 * p)) + .25 * sin(TAU * (x / 9 + 4 * p));
  behind(c, .5, c => { for (let i = 0; i < 3; i++) { const u = (3 * p + i / 3) % 1, a = 17 + 15 * u, w = .8 * (1 - u); c.moveTo(X + a, Y + .8); c.ellipse(X, Y + .8, a, .4 * a, 0, 0, PI); c.ellipse(X, Y + .8, a - w * 1.5, .4 * a - w, 0, PI, 0, true); c.closePath(); } }); // ripples run out from the ring
  fill(c, 1, c => [0, .5].forEach((late, i) => { const since = 3 * p + late - .5; splash(c, [see([19.6 + 1.6 * i, 0])[0], Y + 1.4], (since - floor(since)) / .42, .8, .3); })); // each foot lands with a splash
  behind(c, .28, c => c.rect(0, EDGE, 48, 40)); behind(c, .16, below(x => 40.6 + wave(x)));
}

/* ---------- The sandbank ---------- */
// Sitting back on a hump of sand with the sea all round it, a board stood up beside, watching baby waves run in. It repeats every 6 seconds.
function bank(c, t) { c.fillStyle = C.ink;
  const p = t / 6, breath = sin(TAU * 2 * p), look = sin(TAU * p), hip = [17.8, 27.6], chest = [14.1, 20.5 - .15 * breath], head = [14.3 + .3 * look, 13.3 - .2 * breath];
  const sand = x => 38.6 - 8.8 * max(0, 1 - ((x - 23) / 23) ** 2) ** .7 - 1.7 * exp(-(((x - 37.8) / 3.4) ** 2)); // heaped up round the foot of the board
  const reach = (from, to, one, two, way, r) => { const [mid, end] = bend([...from, 0], [...to, 0], one, two, [...way, 0]); return [[...from, r[0]], [mid[0], mid[1], r[1]], [end[0], end[1], r[2]]]; };
  const leg = (dx, sway) => [...reach(hip, [27.8 + dx, 28.7], 8.8, 8.3, [.2 + sway, -1], [2.9, 2.2, 1.5]), [30.2 + dx, 29.1, 1.1]], arm = reach([chest[0] - .3, chest[1] - 1.2], [8.2, sand(8.2) - 1.1], 6.8, 6.8, [-1, .1], [2, 1.7, 1.35]);
  const torso = (c, g = 0) => { limb(c, [[...hip, 3.3], [...chest, 3.3]], g); limb(c, [[...chest, 2], [...head, 1.9]], g); ball(c, head, 3.7 + g); limb(c, [[head[0] + .8, head[1] - 1.5, 1.2], [head[0] + 5.4, head[1] - .9, .6]], g); };
  const board = v => { const u = sin(abs(v - .5) * PI), w = 3.7 * sin(PI * (.2 + .8 * u)) ** .7, y = 34 - 27.6 * u; return [38 + (y - 34) * .1 + (v < .5 ? -w : w), y]; }; // down one side from the nose, and back up the other
  c.fillStyle = C.board; fill(c, 1, c => { line(c, u => board(.5 * u), 24); line(c, u => board(.5 + .5 * u), 24, 'lineTo'); c.closePath(); }); erase(c, .5, c => limb(c, [[35.6, 9.4, .3], [37.7, 31, .45]]));
  c.fillStyle = C.sand; for (const pen of [erase, fill]) pen(c, 1, below(sand, 60, -1, 49)); c.fillStyle = C.ink;
  erase(c, 1, c => limb(c, leg(2.6, .12), .8)); c.fillStyle = C.shade; fill(c, 1, c => limb(c, leg(2.6, .12 + .05 * look))); c.fillStyle = C.ink;
  erase(c, 1, c => { torso(c, .8); limb(c, leg(0, .05 * look), .8); limb(c, arm, .8); }); fill(c, 1, c => { torso(c); limb(c, leg(0, .05 * look)); limb(c, arm); });
  // Each baby wave comes in from the right, stands up, topples and runs up the sand, then slides back as the next one comes.
  const u = 2 * p - floor(2 * p), W = 53 - 20 * ease(0, .86, u), high = 5 * ease(50, 41, W) * ease(.05, .45, u) * (1 - ease(.56, .88, u)), run = u < .6 ? 1 - ease(0, .5, u) : ease(.62, 1, u);
  const shore = x => 39.6 - 2.3 * run * (.45 + .55 * ease(8, 40, x)) + .5 * sin(TAU * (x / 23 + p)) + .3 * sin(TAU * (x / 9.7 - 2 * p)), crest = x => shore(x) - high * exp(-(((x - W) / (x < W ? 2.6 : 7)) ** 2));
  erase(c, 1, below(crest, 90, -6, 54)); c.fillStyle = C.foam;
  fill(c, 1, c => { line(c, u => [50 * u - 1, crest(50 * u - 1) - (.5 + .9 * lump(50 * u + 12 * p, 6) * (.35 + .65 * run)) * ease(-1, 5, 50 * u - 1) * ease(49, 42, 50 * u - 1)], 60); line(c, u => { const x = 49 - 50 * u; return [x, crest(x) + .35 * ease(-1, 5, x) * ease(49, 42, x) + .3 * high * exp(-(((x - W) / 3) ** 2))]; }, 60, 'lineTo'); c.closePath(); splash(c, [W - 1.5, crest(W)], (u - .56) / .22, .6, -.5); });
}


// The back of the surfer's wave: from flat water, a long way behind, up to where the crest takes over.
const BACK = (() => { const p = [[-130, 39.5], [-95, 38.6], [-62, 34.6], [-34, 25.6], [-14, 15.2], [1.5, 9.9], [7, 8.0]], n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => !i ? 0 : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return { at(x) { if (x <= p[0][0]) return p[0][1]; let i = 1; while (i < n - 1 && x > p[i][0]) i++; const [a, b] = [p[i - 1], p[i]], h = b[0] - a[0], u = (x - a[0]) / h, v = u * u, w = v * u; return (2 * w - 3 * v + 1) * a[1] + (w - 2 * v + u) * h * m[i - 1] + (3 * v - 2 * w) * b[1] + (w - v) * h * m[i]; } }; })();
export const C = { ink: '#0a2233', shade: '#456171', eye: '#dfeaf0', foam: '#ffffff', sail: '#ffffff', jib: '#dbe9f2', seam: .3, flag: '#ff7a3d', sand: '#ecd7ab', board: '#ff7a3d', wave: '#2b7c9c', far: '#1d5f7d', glow: '#8fd0d6', badge: false };
export const LINE = { surf: 39.5, swim: 28, paddle: 38, sail: 37, walk: 37.6, bank: 39.6 };
export const surface = { swim: (x, t) => -.8 * chop(x + RUN * t), paddle: (x, t) => -.7 * chop(x + RUN * t + 1.5 * sin(TAU * (t / 2.5 - .3))), sail: (x, t) => -chop(x + RUN * t), surf: (x, t) => -.55 * chop(x + 1.25 * RUN * t), bank: () => 0, walk: () => 0 };
export const back = x => BACK.at(x);
export const figures = { surf, swim, paddle, sail, bank, walk };
export { chop, ease, chance, lump, TAU, DEG };
