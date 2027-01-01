// The rest of the things to do, drawn like those in action.js and with its tools: someone out for a walk, a runner, someone on a bike, a child on a swing, a small boat with
// its outboard going, and someone fishing off a jetty. Each is a function of time on a 48 by 48 grid.
import { DO, STILL, pose, ease, limb, ball, fill, erase, behind, bend, line, below, lump, chance, TAU, DEG } from './action.js';

const { sin, cos, max, min, floor, abs, hypot, atan2, PI } = Math;
const part = v => v - floor(v), flat = ([x, y]) => [x, y, 0], joint = (from, to, one, two, way) => bend(flat(from), flat(to), one, two, flat(way)).map(([x, y]) => [x, y]); // two bones, side on

/* ---------- Running ---------- */
// The legs go as they do in runners who were filmed and measured: a foot is down for a bit over a third of each stride, the knee is bent 20 to 25 degrees as it lands,
// 45 under the body and about 100 on its way through, and there's a moment between steps with both feet off the ground. So the body bounces twice a stride.
const STRIDE = .78, LANDED = .36, GROUND = 41.4, ALONG = 50; // seconds and units to a stride, and how much of it each foot is down
// Moment, how far ahead of the hip the ankle is, how high off the ground, and how far the toes point down.
const FOOT = [[0, 7, 1.7, -20], [.05, 4.5, 1.45, -3], [.1, 2, 1.45, 0], [.2, -3, 1.6, 2], [.27, -6.6, 2.6, 22], [.33, -9.8, 4.4, 48], [.36, -11.2, 5.6, 60], [.43, -13, 9.2, 86], [.52, -10.8, 11.6, 94], [.61, -5.6, 11.1, 80], [.7, .8, 8.9, 50], [.79, 7, 6.6, 16], [.87, 10.2, 4.7, -10], [.95, 9.6, 2.9, -24]];
function run(c, t) {
  const p = t / STRIDE, high = -.9 * cos(2 * TAU * (p - .18)), lean = (13 + 1.8 * sin(2 * TAU * (p - .05))) * DEG, hip = [21.4, GROUND - 19 - high];
  const chest = [hip[0] + 9.8 * sin(lean), hip[1] - 9.8 * cos(lean)], head = [chest[0] + 2.9, chest[1] - 6.1 - .15 * high], gone = ALONG * p;
  const leg = q => {
    const u = part(q), [x, y, point] = pose(FOOT, u, true), ankle = [hip[0] + (u < LANDED ? FOOT[0][1] - ALONG * u : x), GROUND - y], [knee, at] = joint(hip, ankle, 10, 10, [1, -.1]), a = point * DEG;
    const front = [at[0] + 2.9 * cos(a) - .5 * sin(a), at[1] + 2.9 * sin(a) + .5 * cos(a)];
    return [[...hip, 3], [...knee, 2.2], [...at, 1.5], [...front, 1.15], [front[0] + 1.3 * cos(a * .6), front[1] + 1.3 * sin(a * .6), .85]];
  };
  const arm = q => { // each swings with the leg on the other side, bent about square
    const swing = cos(TAU * (q - .86)), a = (-14 + 42 * swing) * DEG - lean * .4, bent = (94 + 16 * swing) * DEG, top = [chest[0] - .2, chest[1] + .8], elbow = [top[0] + 6 * sin(a), top[1] + 6 * cos(a)];
    return [[...top, 2], [...elbow, 1.6], [elbow[0] + 5.7 * sin(a + bent), elbow[1] + 5.7 * cos(a + bent), 1.4]];
  };
  const body = (c, g = 0) => { limb(c, [[...hip, 3], [...chest, 3.2]], g); limb(c, [[...chest, 1.9], [head[0] - .6, head[1] + 1, 1.7]], g); ball(c, head, 3.7 + g); };
  const near = leg(p), far = leg(p + .5), front = arm(p + .5), back = arm(p);
  fill(c, .6, c => { limb(c, far); limb(c, back); });
  erase(c, 1, c => { body(c, .8); limb(c, near, .8); });
  fill(c, 1, c => { body(c); limb(c, near); });
  erase(c, 1, c => limb(c, front, .8)); fill(c, 1, c => limb(c, front));
  path(c, GROUND, gone);
}
// The path going past underneath, with the sea beyond it.
function path(c, ground, gone) {
  behind(c, .16, c => { below(x => 29.5 + .5 * sin(TAU * (x + gone * .12) / 13) + .3 * sin(TAU * (x + gone * .2) / 5.7), ground + .3)(c); });
  behind(c, .34, c => { for (let i = 0; i < 4; i++) { const x = 58 - part((gone + i * 20) / 80) * 80; c.rect(x, ground + 2.7, 8, 1.1); } });
  behind(c, .26, c => c.rect(0, ground + .3, 48, 9));
}

/* ---------- Walking ---------- */
// This goes by measurements too. A foot is down for three fifths of each stride, so at every step there's a moment when both are. The knee's nearly straight as the heel lands, gives 20 degrees as it takes the weight, and bends
// a bit over 60 on its way through. The body's lowest as a foot lands and highest as the other one passes it. The back's upright, and the arms hang nearly straight and swing the opposite way to the legs.
const STEP = 1.08, PACE = 29.4; // seconds and units to a stride
const TREAD = [[0, 6.7, 1.75, -21], [.04, 5.52, 1.6, -9], [.08, 4.35, 1.52, 0], [.2, .82, 1.52, 0], [.33, -3, 1.52, 0], [.42, -5.55, 1.92, 8], [.5, -7.63, 2.53, 21], [.56, -8.6, 3.49, 44], [.6, -8.86, 4.25, 64], [.65, -8, 5.3, 63], [.7, -6, 5.1, 55], [.75, -3.2, 3.95, 38], [.8, .05, 2.75, 18], [.85, 3.05, 2.2, 2], [.9, 5.5, 2.2, -12], [.95, 6.75, 2.2, -20]]; // as for the runner's
function stroll(c, t) {
  const p = t / STEP, high = .4 * cos(2 * TAU * p), hip = [23.4, GROUND - 19.06 + high], chest = [hip[0] + .6, hip[1] - 9.7], head = [chest[0] + 1, chest[1] - 6 + .1 * high], gone = PACE * p;
  const leg = q => {
    const [x, y, point] = pose(TREAD, q, true), [knee, at] = joint(hip, [hip[0] + x, GROUND - y], 9.1, 9, [1, -.1]), a = point * DEG, front = [at[0] + 2.9 * cos(a) - .5 * sin(a), at[1] + 2.9 * sin(a) + .5 * cos(a)];
    return [[...hip, 2.9], [...knee, 2.1], [...at, 1.45], [...front, 1.15], [front[0] + 1.3 * cos(a * .5), front[1] + 1.3 * sin(a * .5), .85]];
  };
  const arm = q => {
    const swing = cos(TAU * q), a = (-4 + 21 * swing) * DEG, bent = (24 + 13 * swing) * DEG, top = [chest[0] - .2, chest[1] + .9], elbow = [top[0] + 6 * sin(a), top[1] + 6 * cos(a)];
    return [[...top, 1.9], [...elbow, 1.5], [elbow[0] + 5.6 * sin(a + bent), elbow[1] + 5.6 * cos(a + bent), 1.3]];
  };
  const hat = (c, g = 0) => { // a wide one, and its brim gives a little with each step
    const at = (x, y) => [head[0] + x, head[1] - 1.5 + y + (x / 6) ** 2 * (1.1 + .3 * cos(2 * TAU * (p - .12)))]; limb(c, [-6, -3, 0, 3, 6.2].map(x => [...at(x, 0), .8 - .035 * abs(x)]), g); limb(c, [[...at(-1.5, -1.2), 1.95], [...at(1.3, -1.2), 1.95]], g);
  };
  const body = (c, g = 0) => { limb(c, [[...hip, 3], [...chest, 3.1]], g); limb(c, [[...chest, 1.8], [head[0] - .2, head[1] + 1, 1.6]], g); ball(c, head, 3.5 + g); hat(c, g); };
  const near = leg(p), far = leg(p + .5), front = arm(p + .5), back = arm(p);
  fill(c, .6, c => { limb(c, far); limb(c, back); });
  erase(c, 1, c => { body(c, .8); limb(c, near, .8); });
  fill(c, 1, c => { body(c); limb(c, near); });
  erase(c, 1, c => limb(c, front, .8)); fill(c, 1, c => limb(c, front));
  // The boardwalk going past underneath, with its rail, and the sea beyond it.
  const along = (gap, x0 = 0) => Array.from({ length: Math.ceil(56 / gap) + 1 }, (_, i) => 52 - part((gone + x0) / gap) * gap - i * gap);
  behind(c, .5, c => c.rect(0, GROUND + .3, 48, 2.3)); erase(c, .8, c => { for (const x of along(5.2)) c.rect(x, GROUND + .3, .55, 2.3); });
  behind(c, .32, c => { c.rect(0, 20.8, 48, 1); c.rect(0, 30.6, 48, .7); for (const x of along(26, 16)) { c.rect(x, 20.8, 1.2, GROUND - 20.5); c.rect(x - .3, GROUND + 2.6, 1.8, 9); } });
  behind(c, .18, c => { below(x => 29.5 + .5 * sin(TAU * (x + gone * .12) / 13) + .3 * sin(TAU * (x + gone * .2) / 5.7))(c); });
}

/* ---------- Riding ---------- */
// The feet go round with the pedals at 66 turns a minute, and the wheels turn just as far as the ground goes past. The knees are nearly straight at the bottom, as on a seat set to the right height.
const TURN = .91, WHEEL = 7.9, GEAR = 1.55;
function bike(c, t) {
  const p = t / TURN, road = 42, gone = GEAR * TAU * WHEEL * p, bob = .22 * sin(2 * TAU * p), Y = road - WHEEL;
  const rear = [11.4, Y], ahead = [36, Y], crank = [22.3, Y + .5], seat = [18.2, 20.6], stem = [32, 21.4], bar = [31.6, 17.9], hip = [18.4, 17.9 + bob * .5];
  const chest = [27.3 + .3 * bob, 10.6 + bob], head = [31.2 + .3 * bob, 5.8 + bob], grip = [33.7, 18.4];
  const pedal = q => [crank[0] + 3.5 * cos(TAU * q), crank[1] + 3.5 * sin(TAU * q)];
  const leg = q => {
    const [x, y] = pedal(q), a = (14 - 12 * sin(TAU * (q - .06))) * DEG, ankle = [x - 1.5 * cos(a) + 1.3 * sin(a), y - 1.5 * sin(a) - 2.3 * cos(a)], [knee, at] = joint(hip, ankle, 9.3, 9.2, [1, -.3]); // the toes drop as the foot comes round behind
    return [[...hip, 2.8], [...knee, 2.05], [...at, 1.35], [x + 1.1 * cos(a), y - .7 + 1.1 * sin(a), .95]];
  };
  const [elbow] = joint([chest[0] + .2, chest[1] + .9], grip, 5.6, 5.4, [-.5, 1]), arm = [[chest[0] + .2, chest[1] + .9, 1.95], [...elbow, 1.55], [...grip, 1.3]];
  const body = (c, g = 0) => { limb(c, [[...hip, 3], [(hip[0] + chest[0]) / 2 - .8, (hip[1] + chest[1]) / 2 - .8, 3.05], [...chest, 2.9]], g); limb(c, [[...chest, 1.7], [head[0] - .3, head[1] + .7, 1.6]], g); ball(c, head, 3.25 + g); };
  const helmet = (c, g = 0) => { const k = 3.9 + g, tip = -16 * DEG; c.moveTo(head[0] + k * cos(PI + tip), head[1] + k * sin(PI + tip)); c.arc(...head, k, PI + tip, TAU + tip + .22); c.lineTo(head[0] + 4.9 * cos(.12), head[1] - .5 + g); c.closePath(); };
  const wheel = ([x, y], from) => {
    fill(c, 1, c => { c.moveTo(x + WHEEL, y); c.arc(x, y, WHEEL, 0, TAU); c.moveTo(x + WHEEL - 1.25, y); c.arc(x, y, WHEEL - 1.25, 0, TAU, true); });
    fill(c, .5, c => { for (let i = 0; i < 9; i++) { const a = gone / WHEEL + from + i * TAU / 9; limb(c, [[x, y, .28], [x + (WHEEL - 1) * cos(a), y + (WHEEL - 1) * sin(a), .2]]); } });
    fill(c, 1, c => ball(c, [x, y], 1));
  };
  fill(c, .55, c => { limb(c, leg(p + .5)); limb(c, [[...crank, .6], [...pedal(p + .5), .6]]); });
  wheel(rear, 0); wheel(ahead, .4);
  const frame = (c, g = 0) => { for (const [a, b] of [[rear, crank], [rear, [18.8, 23.2]], [crank, [18, 20.6]], [[18.8, 23.4], stem], [crank, [32.4, 23.2]], [stem, ahead]]) limb(c, [[...a, .68], [...b, .68]], g); limb(c, [[...stem, .75], [...bar, .75], [...grip, .8]], g); limb(c, [[16, 20.2, 1], [20.6, 20.3, .7]], g); };
  erase(c, 1, c => frame(c, .5)); fill(c, 1, c => { frame(c); ball(c, crank, 1.9); });
  erase(c, 1, c => { body(c, .8); limb(c, leg(p), .8); });
  fill(c, 1, c => { body(c); limb(c, leg(p)); });
  erase(c, 1, c => helmet(c, .6)); fill(c, 1, c => helmet(c));
  erase(c, 1, c => limb(c, arm, .8)); fill(c, 1, c => limb(c, arm));
  path(c, road, gone * .7);
}

/* ---------- Playing ---------- */
// A child on a swing. It swings as a real one does, slow at the ends and quick through the bottom. On the way forward they lean back with their legs out
// straight, and on the way back they lean in and tuck them under.
function play(c, t) {
  const p = t / 2.6, a = 29 * DEG * sin(TAU * p), top = [22.6, 5.2], L = 26, quick = cos(TAU * p), out = ease(-.8, .6, cos(TAU * (p - .03))), earth = 41.6;
  const up = [-sin(a), -cos(a)], on = [cos(a), -sin(a)], at = (o, forward, high) => [o[0] + forward * on[0] + high * up[0], o[1] + forward * on[1] + high * up[1]], turn = (o, r, way) => at(o, r * cos(way), r * sin(way));
  const seat = at(top, 0, -L), hip = at(seat, -.7, 2.6), back = (-8 + 37 * out) * DEG, chest = turn(hip, 7.4, PI / 2 + back), head = turn(chest, 5.6, PI / 2 + back * .45 - .16), hand = at(seat, .5, 9.6);
  const leg = d => {
    const lift = (3 + 9 * out + d) * DEG, knee = turn(hip, 6.7, lift), foot = turn(knee, 6.5, lift - (112 - 106 * out - 4 * d * (1 - out)) * DEG), toe = turn(foot, 2, lift - (112 - 106 * out) * DEG + (70 - 14 * out) * DEG);
    return [[...hip, 2.6], [...knee, 1.95], [...foot, 1.35], [...toe, 1]];
  };
  const shoulder = turn(chest, 1, PI / 2 + back), [elbow] = joint(shoulder, hand, 3.7, 3.5, [-.25, 1]), arm = [[...shoulder, 1.75], [...elbow, 1.45], [...hand, 1.45]];
  const body = (c, g = 0) => { limb(c, [[...hip, 2.7], [...chest, 2.6]], g); limb(c, [[...chest, 1.6], [...head, 1.5]], g); ball(c, head, 3.7 + g); };
  const tail = (c, g = 0) => { // the ponytail trails behind, whichever way they're going
    let [x, y] = turn(head, 3.3, PI - .35), way = PI / 2 + (quick > 0 ? 1.05 : -.15) * abs(quick) ** .8; const l = [[x, y, 1.3]];
    for (let i = 1; i < 5; i++) { x += 1.5 * cos(way); y += 1.5 * sin(way); way += .16 * sin(TAU * (p * 2 - i * .12)) - .05; l.push([x, y, 1.65 - .3 * i]); }
    limb(c, l, g);
  };
  const rope = (c, g = 0) => limb(c, [[...top, .5], [...seat, .5]], g), board = (c, g = 0) => limb(c, [[...at(seat, -3.4, 0), .95], [...at(seat, 3.4, 0), .95]], g);
  fill(c, .45, c => { limb(c, [[24.4, 4.6, 1.05], [35.8, earth, 1.05]]); limb(c, [[20.8, 4.6, 1.05], [9.4, earth, 1.05]]); }); // the frame
  erase(c, 1, c => rope(c, .7)); fill(c, .85, rope);
  fill(c, .6, c => limb(c, leg(6)));
  erase(c, 1, c => { body(c, .8); limb(c, leg(0), .8); tail(c, .6); board(c, .6); });
  fill(c, 1, c => { tail(c); body(c); limb(c, leg(0)); board(c); });
  erase(c, 1, c => limb(c, arm, .75)); fill(c, 1, c => { limb(c, arm); limb(c, [[16.4, 4.6, 1.3], [28.8, 4.6, 1.3]]); });
  behind(c, .5, c => { const k = 1 - .3 * abs(sin(a)); c.ellipse(seat[0], earth + 2.6, 7.5 * k, 1.1 * k, 0, 0, TAU); }); behind(c, .3, c => c.rect(0, earth + .3, 48, 9)); // its shadow on the ground
}

/* ---------- Boating ---------- */
// A tinnie up on the plane, someone at the tiller. The bow rides high and the hull slaps from wave to wave, throwing water out from where it lands, about half way along.
const QUICK = 34, SLAP = 27 / QUICK; // it meets one wave after another
function boat(c, t) {
  const gone = QUICK * t, beat = t / SLAP, sea = x => 35.4 - .7 * sin(TAU * (x + gone) / 27) - .28 * sin(TAU * (x + gone) / 11.3 + 1), lift = .6 * sin(TAU * (beat - .1)) + .3 * sin(TAU * t / 2.1);
  const tilt = (5.6 + 1.5 * sin(TAU * (beat + .12)) + .6 * sin(TAU * t / 2.1 + 1)) * DEG, at = (x, y) => [13.4 + x * cos(tilt) - y * sin(tilt), 35.6 - lift - y * cos(tilt) - x * sin(tilt)];
  const sheer = u => at(29.4 * u, 6 + 2.5 * u ** 2), keel = u => at(.5 + 27.6 * u, -1.7 + (u > .5 ? 8.1 * ((u - .5) / .5) ** 2.3 : 0)), side = (u, k) => { const [a, b] = [sheer(u), keel(u)]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  const hull = (c, g = 0) => { line(c, u => { const [x, y] = sheer(u); return [x, y - g]; }, 16); const [x, y] = at(30, 8.1); c.quadraticCurveTo(x + .3 + g, y, ...keel(1)); line(c, u => keel(1 - u), 24, 'lineTo'); c.closePath(); };
  const up = .35 * lift, hip = at(5.6, 7.4), chest = at(5.5 + up, 15.3 - up), head = at(7.3 + up, 21.6 - 1.3 * up), tiller = at(1.6, 10.3), shoulder = at(5.4 + up, 16.1 - up), knee = at(12, 10.4), rail = at(12.8, 9.6);
  const [elbow] = joint(shoulder, tiller, 5, 4.6, [-1, -.4]), arm = [[...shoulder, 2], [...elbow, 1.6], [...tiller, 1.4]], [bent] = joint(at(6.4 + up, 15.8), rail, 5, 5, [-.3, 1]);
  const person = (c, g = 0) => { limb(c, [[...hip, 3], [...knee, 2.1], [...at(12.6, 4), 1.6]], g); limb(c, [[...hip, 3.1], [...chest, 3.3]], g); limb(c, [[...chest, 1.9], [...head, 1.7]], g); ball(c, head, 3.6 + g); limb(c, [[...at(7.8 + up, 22.9 - 1.3 * up), 1.4], [...at(12.6 + up, 22.2 - 1.3 * up), .6]], g); }; // in a cap
  const motor = (c, g = 0) => { limb(c, [[...at(-3.2, 11.4), 2.3], [...at(-2.4, 7.8), 1.9]], g); limb(c, [[...at(-2, 10.6), .8], [...at(1.6, 10.3), .8]], g); limb(c, [[...at(-2, 6), 1.2], [...at(-1.6, -4), 1]], g); };
  fill(c, .6, c => limb(c, [[...at(6.4 + up, 15.8), 1.8], [...bent, 1.45], [...rail, 1.3]]));
  fill(c, 1, c => person(c)); erase(c, 1, c => motor(c, .8)); fill(c, 1, motor); erase(c, 1, c => limb(c, arm, .8)); fill(c, 1, c => limb(c, arm));
  erase(c, 1, c => hull(c, .9)); fill(c, 1, hull);
  erase(c, .45, c => { line(c, u => side(.03 + .88 * u, .34), 16); line(c, u => side(.91 - .88 * u, .34 + .09), 16, 'lineTo'); c.closePath(); }); // a pressed line along the side
  erase(c, .7, below(x => sea(x) + .4));
  // White water: thrown out where the hull lands and swept back along it, then heaped up behind the motor and running away.
  const land = part(beat + .12), big = .72 + .28 * cos(TAU * land), hit = at(19.5, 0)[0] + 1.2 * sin(TAU * beat);
  const sheet = u => { const x = hit + 2.4 - 24 * u; return [x, sea(x) + .5 - 5 * big * sin(PI * min(1, .04 + u * .98)) ** .75 * (1 - .42 * u) * (.62 + .38 * lump(x + gone * .55, 4.6))]; };
  const wake = u => { const x = 11.4 - 13 * u; return [x, sea(x) + .5 - (.4 + 4.4 * sin(PI * min(1, .1 + .72 * u)) ** 1.2 * (.66 + .34 * lump(x + gone * .8, 4.1)))]; }, under = (from, to) => u => { const x = from + (to - from) * u; return [x, sea(x) + .5 + 1.3 * ease(0, 3.5, hit + 2.4 - x)]; };
  const white = c => { line(c, sheet, 48); line(c, under(hit - 21.6, hit + 2.4), 8, 'lineTo'); c.closePath(); line(c, wake, 26); line(c, under(-1.6, 11.4), 6, 'lineTo'); c.closePath(); };
  c.save(); c.globalCompositeOperation = 'destination-out'; c.lineWidth = 1.7; c.lineJoin = 'round'; c.beginPath(); line(c, sheet, 48); line(c, wake, 26); c.stroke(); c.restore();
  fill(c, 1, c => {
    white(c);
    for (let i = 0; i < 8; i++) { const w = beat + i / 8, age = part(w), k = chance(floor(w) * 5 + i), q = chance(floor(w) * 3 + i * 2), x = hit + 2 + (4.5 - 9 * k) * age, y = sea(hit) - .8 - (4 + 9 * q) * age + 11 * age * age; if (y < sea(x)) ball(c, [x, y], (.6 + .6 * k) * (1 - age) ** .6); }
    for (let i = 0; i < 4; i++) { const w = t / .5 + i / 4, age = part(w), k = chance(floor(w) * 7 + i); ball(c, [8 - (4 + 5 * k) * age, sea(8) - 3.6 - 7 * age * (.5 + k) + 11 * age * age], (.5 + .5 * k) * (1 - age) ** .6); }
  });
  fill(c, .5, c => { for (const [y, quick, long, first] of [[41, 1, 6, 0], [44.8, 1.35, 8, 13]]) for (let i = 0; i < 3; i++) { const x = 58 - (gone * quick + i * 23 + first) % 69; c.moveTo(x, y); c.quadraticCurveTo(x + long / 2, y - 1.3, x + long, y); c.quadraticCurveTo(x + long / 2, y - .2, x, y); } });
  behind(c, .28, below(sea)); behind(c, .2, below(x => 42.2 - .6 * sin(TAU * (x + gone * .8) / 23)));
}

/* ---------- Fishing ---------- */
// Off the end of a jetty, rod out over the water. The float rides the ripples, gets a nibble or two, then goes under. Up comes the rod, bent hard, a fish jumps clear, and it's away again. It repeats every 8 seconds.
function fish(c, t) {
  const s = part(t / 8) * 8, sea = x => 37 - .5 * sin(TAU * (x / 17 + t / 2)) - .25 * sin(TAU * (x / 7.3 - t / 1.6)), DECK = 31.4;
  const nibble = (ease(3.1, 3.2, s) - ease(3.2, 3.42, s)) + .8 * (ease(3.7, 3.8, s) - ease(3.8, 4, s)), under = ease(4.3, 4.45, s) - ease(6.5, 6.9, s), fight = ease(4.5, 4.75, s) * (1 - ease(6.35, 6.6, s)), tug = fight * (.7 * sin(TAU * s * 1.9) + .3 * sin(TAU * s * 3.3));
  const lift = 1.02 * ease(4.45, 4.75, s) * (1 - ease(6.4, 7.3, s)), breath = .12 * sin(TAU * t / 4);
  const hip = [13 - 1.3 * lift, 19.7 + .7 * lift], chest = [13.3 - 3 * lift, 12.4 - breath + .8 * lift], head = [14.8 - 3.3 * lift, 6.9 - breath + .9 * lift];
  const grip = [20.2 - 2.6 * lift, 16.6 - 1.8 * lift + .2 * tug], aim = (-26 - 27 * lift - 2 * tug) * DEG, bow = 7.5 * fight + 1.6 * tug + 1.2 * nibble, LONG = 21.5;
  const rod = u => { const x = LONG * u, drop = bow * u ** 2.4; return [grip[0] + x * cos(aim) + drop * .12, grip[1] + x * sin(aim) + drop]; }, tip = rod(1), handle = [grip[0] - 4.6 * cos(aim), grip[1] - 4.6 * sin(aim)];
  const FX = 39.6 - 1.8 * fight + 1.6 * fight * sin(TAU * s * .8), float = [FX, sea(FX) - 1.2 + 2.2 * nibble + 4.6 * under];
  const leg = (foot, way) => { const [knee, at] = joint(hip, [foot, DECK - 1.4], 5.3, 5.2, [way, 0]); return [[...hip, 2.6], [...knee, 2.05], [...at, 1.45], [at[0] + 2, at[1] + .4, 1]]; };
  const arm = (to, r) => { const from = [chest[0] + .3, chest[1] + 1], [elbow] = joint(from, to, 5.2, 5, [-.5, 1]); return [[...from, 1.9 * r], [...elbow, 1.55 * r], [...to, 1.4 * r]]; };
  const body = (c, g = 0) => { limb(c, [[...hip, 2.8], [...chest, 3.1]], g); limb(c, [[...chest, 1.8], [...head, 1.6]], g); ball(c, head, 3.4 + g); limb(c, [[head[0] - 5.4, head[1] - 1, .6], [head[0] + 5.6, head[1] - 1, .6]], g); limb(c, [[head[0] - 1.7, head[1] - 2.8, 1.5], [head[0] + 1.7, head[1] - 2.8, 1.5]], g); }; // in a wide hat
  const near = leg(11.2, 1), far = leg(15.6, 1), hold = arm([grip[0] - 2.4 * cos(aim), grip[1] - 2.4 * sin(aim)], 1), reach = arm([grip[0] + 1.6 * cos(aim), grip[1] + 1.6 * sin(aim)], .92);
  fill(c, .6, c => { limb(c, far); limb(c, reach); });
  erase(c, 1, c => { body(c, .75); limb(c, near, .75); }); fill(c, 1, c => { body(c); limb(c, near); });
  const pole = (c, g = 0) => limb(c, [[...handle, .95], [...grip, .85], ...[.2, .4, .55, .7, .85, 1].map(u => [...rod(u), .75 - .4 * u])], g);
  erase(c, 1, c => { pole(c, .55); limb(c, hold, .75); }); fill(c, 1, c => { pole(c); ball(c, [grip[0] + 1.8 * cos(aim) + 1.3 * sin(-aim), grip[1] + 1.8 * sin(aim) + 1.5], 1.35); limb(c, hold); });
  // The line, slack at first and tight once there's a fish on it.
  const end = [float[0], min(float[1] - 1.4, sea(FX) + 1)], slack = 3.4 * (1 - ease(4.35, 4.6, s) + ease(6.5, 7.2, s)), mid = [(tip[0] + end[0]) / 2 - slack * .55, (tip[1] + end[1]) / 2 + slack];
  c.save(); c.globalAlpha = .85; c.strokeStyle = c.fillStyle; c.lineWidth = .5; c.beginPath(); c.moveTo(...tip); c.quadraticCurveTo(...mid, ...end); c.stroke(); c.restore();
  if (float[1] < sea(FX) + 1.6) { fill(c, 1, c => ball(c, float, 1.65)); erase(c, .75, c => { c.moveTo(float[0] + 1.65, float[1]); c.arc(...float, 1.65, 0, PI); c.closePath(); }); fill(c, 1, c => limb(c, [[float[0], float[1] - 1.6, .4], [float[0], float[1] - 3, .3]])); }
  const j = (s - 5.35) / .85; // the fish jumps
  if (j > 0 && j < 1) { const x = 33.6 + 11 * j, y = 37.4 - 38 * j * (1 - j), a = atan2(-38 * (1 - 2 * j), 11), q = (u, v) => [x + u * cos(a) - v * sin(a), y + u * sin(a) + v * cos(a)], w = .9 * sin(TAU * j * 2.5);
    const shape = c => { c.moveTo(...q(3.9, 0)); c.bezierCurveTo(...q(2, -2.7), ...q(-1.4, -2), ...q(-3.3, w * .5 - .3)); c.lineTo(...q(-5.6, w - 2)); c.lineTo(...q(-4.7, w)); c.lineTo(...q(-5.6, w + 2)); c.lineTo(...q(-3.3, w * .5 + .3)); c.bezierCurveTo(...q(-1.4, 2), ...q(2, 2.7), ...q(3.9, 0)); c.closePath(); };
    fill(c, 1, shape); erase(c, 1, c => ball(c, q(2.3, -.5), .45)); }
  erase(c, 1, below(x => sea(x) + 1.4));
  fill(c, 1, c => { for (const [x, from, size] of [[34, 5.35, 1.1], [44, 6.15, 1.2], [FX, 4.36, .7]]) { const age = (s - from) / .55; if (age > 0 && age < 1) for (const [dx, high, r] of [[-2, 5, .8], [-.4, 7.6, 1], [1.5, 5.6, .85], [2.8, 3.4, .65]]) ball(c, [x + dx * size * (.4 + age), sea(x) - high * size * 4 * age * (1 - age)], r * size * (1 - age) ** .6); } });
  fill(c, .8, c => { for (const [x, from] of [[FX, 3.1], [FX, 3.7], [FX, 4.35], [34, 5.4], [44, 6.2]]) { const age = (s - from) / 1.3; if (age > 0 && age < 1) { const r = 1.5 + 6.5 * age, w = .75 * (1 - age); c.moveTo(x + r, sea(x) + 1.3); c.ellipse(x, sea(x) + 1.3, r, r * .24, 0, 0, TAU); c.ellipse(x, sea(x) + 1.3, max(.1, r - w), max(.05, r * .24 - w * .6), 0, TAU, 0, true); c.closePath(); } } });
  erase(c, 1, c => c.rect(-1, DECK - .5, 26.4, 3.4)); fill(c, 1, c => { c.rect(-1, DECK, 25.6, 2.3); for (const x of [7.2, 20.6]) c.rect(x, DECK + 2.3, 2.1, 20); });
  erase(c, .5, c => { for (const x of [3.4, 9, 14.6, 20.2]) c.rect(x, DECK, .5, 2.3); }); erase(c, .45, c => { for (const x of [7.2, 20.6]) c.rect(x, sea(x) + 1, 2.1, 20); });
  behind(c, .3, below(sea)); behind(c, .2, below(x => 42 - .5 * sin(TAU * (x / 21 - t / 2.6))));
}

Object.assign(DO, { stroll, run, bike, play, boat, fish });
Object.assign(STILL, { stroll: .04, run: .3, bike: .12, play: .42, boat: .3, fish: 1 });
