// The widgets. Each is laid out once, in points, and then scaled a little to the room the phone gives it: 158 high for the small and wide
// ones, 338 wide for the large one and 72 high on the Lock Screen. Each answers with what goes at the `back`, which one-colour Home Screens
// take away, what goes in front of it (`k`), and what VoiceOver says (`say`).
import { sunHeight, moonAt } from '../../wallyweather/model.js';
import { SAIL_RANGE } from '../../wallyweather/rules.js';
import { BRIEFLY, atOnce, uvBand, sunNext, outing, trip } from '../../wallyweather/words.js';
import { weatherIcon, skyName, moonFace } from '../../wallyweather/icons.js';
import { light } from '../../wallyweather/sky.js';
import { HOUR, at12, compass, num, speed, unit, units, hourOf } from '../../wallyweather/format.js';
import { group, box, dot, line, act, picture, words, wide, fit, icon, curve, faint } from '../../apple-tv/brain/scene.js';
import { spot, settle, trace, across, walls } from '../../apple-tv/brain/graph.js';
import { look, timeOf, place, cap, saying } from '../../apple-tv/brain/look.js';
import { UV, glass, WHITE } from './looks.js';

const [LOW, HIGH] = [SAIL_RANGE[0] - .5, SAIL_RANGE[1] + .5], LEAST = 11.5, DAWN = 5 * HOUR, DUSK = 20 * HOUR; // the wind you like, as it rounds, the smallest words, and the light part of the day
const each = (a, b, step, f) => Array.from({ length: Math.floor((b - a) / step + 1e-6) + 1 }, (_, i) => f(a + i * step)), knots = () => units.knots ? 'knots' : 'km/h', wait = p => p.none && !p.steps?.length;
const say = (id, x, y, s, z, w, f, a = 0, more) => words(id, x, y, s, z, { w, f, a, ...more });
const into = (id, x, y, s, room, z, w, f, a) => { const q = fit(s, room, z, w, LEAST); return say(id, x, y, s, q.z, w, f, a, q); };
const arrow = (id, x, y, dir, f, s = .9) => group(id, x, y, [line('arrow', 'M0-9L6.5 7.5 0 4-6.5 7.5z', { f })], { s, r: (dir + 180) % 360 });
// An activity, with a white edge where it's a pin. In one colour the edge is only a line, or it would show through the disc.
const disc = (id, k, x, y, d, [back, figure], c, pin) => group(id, x, y, [
  pin && (c.one ? dot('ring', 0, 0, d / 2 + .6, '#ffffff00', { edge: [c.edge, 1.4] }) : dot('ring', 0, 0, d / 2 + 1.8, c.edge, { shade: [c.lift, 1.5, 5] })), dot('disc', 0, 0, d / 2, back), { ...act('act', k, 0, 0, d), f: figure },
]);
const only = (c, w, h, s) => [into('say', w / 2, h / 2 + 5, s, w - 28, 14.5, 500, c.soft, .5)]; // when there's nothing else to show
const paper = (c, w, h) => c.one ? [] : [box('paper', 0, 0, w, h, 0, c.paper)];
const heading = v => v.dark ? `At sunrise, ${at12(v.dark)}` : 'Right now';
const nameOf = p => outing(p)[0], tone = p => wait(p) ? 'none' : p.rating.toLowerCase(), its = (v, k) => v.rates.find(p => p.activity === k) ?? { activity: k, none: true };

/* ---------- The wind, across the light part of the day ---------- */
const ahead = m => m.now > m.days[0].set + HOUR / 2 ? 1 : 0; // after sunset it's all about tomorrow
function windShape(m, d, w, top, base) {
  const a = d.start + DAWN, b = d.start + DUSK, l = trace(m, [a, b], m.air, h => h.speed, m.live.wind?.speed, m.late), got = l.fresh ? [...l.seen, ...l.here] : l.seen, most = Math.max(0, ...[...got, ...l.next].map(q => q[1]));
  const roof = Math.max(20, 5 * Math.ceil((most + .6) / 5)), x = t => (t - a) / (b - a) * w, y = v => base - v / roof * (base - top), P = list => list.map(([t, v]) => [x(t), y(v)]), seen = P(got), next = P(l.next);
  return { a, b, x, y, roof, seen, next, all: seen.length ? [...seen, ...next.slice(1)] : next, here: m.now > a && m.now < b && m.live.wind ? [x(m.now), y(m.live.wind.speed)] : null };
}
const HOURS = [6, 9, 12, 15, 18], under = (p, base) => `${curve(p)}L${p.at(-1)[0]} ${base}L${p[0][0]} ${base}Z`;
function wind(m, { w, h, c }) {
  const i = ahead(m), d = m.days[i], base = h - 24, top = 50, g = windShape(m, d, w, top, base), { x, y, roof, seen, next, all, here } = g, stop = v => +(v / roof).toFixed(4), r = m.live, out = [];
  // Your sail, if there's one to come. Otherwise the best thing to do.
  const sail = m.acts.includes('sail') && look(m, { day: i, t: null, on: 'sail' }).slot, slot = sail || look(m, { day: i, t: null, rest: true }).slot, [from, to] = slot ? [Math.max(slot.from, g.a), Math.min(slot.to, g.b)].map(x) : [];
  out.push(box('band', 0, y(HIGH), w, y(LOW) - y(HIGH), 0, c.band), slot && box('slot', from, y(HIGH), to - from, base - y(HIGH), 0, c.slot), HOURS.map(q => line(`rule ${q}`, `M${x(d.start + q * HOUR)} ${y(HIGH)}V${base}`, { c: c.rule, w: 1 })));
  if (all.length) out.push(
    line('fill', under(all, base), { ramp: [base, top, [[0, c.under[0]], [stop(LOW), c.under[1]], [stop(LOW), c.under[2]], [1, c.under[2]]]] }),
    next.length > 1 && line('next', curve(next), { w: 3, ramp: [base, top, [[0, c.wind], [stop(LOW), c.wind], [stop(LOW), c.nice], [stop(HIGH), c.nice], [stop(HIGH), c.wind], [1, c.wind]]] }), seen.length > 1 && line('seen', curve(seen), { c: c.ink, w: 2.4 }));
  out.push(line('floor', `M0 ${base}H${w}`, { c: c.axis, w: 1.2 }), HOURS.map(q => say(`hour ${q}`, x(d.start + q * HOUR), h - 9, at12(d.start + q * HOUR), 12, 500, c.soft, .5)));
  if (here) out.push(line('now', `M${here[0]} 46V${base}`, { c: c.ink, w: 1.6 }), dot('dot', ...here, 4.6, c.one ? WHITE : c.ink, c.one ? {} : { edge: [c.paper, 2] }));
  // The plan's words go beside its hours, and the strongest wind by its spot on the line, wherever they hide the least.
  const mid = slot && Math.min(Math.max((from + to) / 2, 20), w - 20), high = y(HIGH) + 6, taken = [...(all.length ? walls(across(all, base), w, 3) : []), ...(slot ? Array(3).fill([mid - 18, high - 17, mid + 18, high + 17]) : []), ...(here ? [[here[0] - 5, 46, here[0] + 5, base], [here[0] - 9, here[1] - 8, here[0] + 9, here[1] + 8]] : [])], items = [];
  if (slot) {
    // Beside its hours if there's room, then under its pin, and the time only shows where it fits too.
    const one = trip(slot), two = timeOf(slot, m.now), brief = wide(one, 13, 600), long = Math.max(brief, wide(two, 12.5)), put = (px, a, down, cost, alone) => { const q = spot(px, y(HIGH) + down, alone ? brief : long, 13, a, { cost, alone }), [l, t, r, u] = q.box; return { ...q, box: [l - 3, t, r + 3, alone ? u : u + 14] }; };
    const sides = [[Math.max(to, mid + 15) + 7, 0, 0], [Math.min(from, mid - 15) - 7, 1, .8], [mid + 21, 0, 2], [mid - 21, 1, 2.4], ...(here && from - here[0] < 40 ? [[here[0] - 8, 1, 6], [here[0] + 8, 0, 6]] : [])], beside = [false, true].flatMap(alone => [11, 24, 38, 52, 66, -9].flatMap((down, n) => sides.map(([px, a, cost]) => put(px, a, down, cost + n * 1.2 + 4 * alone, alone))));
    const below = [false, true].flatMap(alone => [40, 46, 52, 58, 66].flatMap((down, n) => [0, -10, 10, -24, 24, -40, 40].map(shift => { const half = (alone ? brief : long) / 2; return put(Math.min(Math.max(mid + shift, 11 + half), w - 11 - half), .5, down, 3 + n * .3 + Math.abs(shift) / 16 + 4 * alone, alone); })));
    items.push({ spots: [...beside, ...below], k: q => [say('plan', q.x, q.y, one, 13, 600, c.go, q.a), !q.alone && say('when', q.x, q.y + 14.2, two, 12.5, 500, c.go, q.a)] });
  }
  const pk = d.peak, top1 = pk && !pk.seen && pk.t > m.now + HOUR / 2 && `${speed(pk.speed)} ${unit()}`;
  if (top1) items.push({ spots: [[17, 0], [-8, .6], [30, 2], [-20, 2.4]].flatMap(([down, cost]) => [0, -14, 14, -28, 28, -44, 44].map(over => { const long = wide(top1, 14, 600), px = Math.min(Math.max(x(pk.t) + over, 8 + long / 2), w - 8 - long / 2); return spot(px, y(pk.speed) + down, long, 14, .5, { cost: cost + Math.abs(over) / 14 }); })), k: q => [say('peak', q.x, q.y, top1, 14, 600, c.ink, .5)] });
  settle(items.map(q => q.spots), taken, [7, 46, w - 7, base - 2], 8).forEach((q, n) => out.push(items[n].k(q)));
  if (slot) out.push(disc('pin', slot.activity, mid, high, 27, c.tone[slot.rating.toLowerCase()], c, true));
  if (!all.length) out.push(say('none', w / 2, base - 34, 'No wind forecast right now', 14.5, 500, c.soft, .5));
  // Across the top: the wind now, then how gusty it is, or whatever matters more.
  const n = r.wind ? speed(r.wind.speed) : '–', big = wide(n, 34, 600, 'semi') - .68 * n.length, way = r.wind?.speed >= 1 && r.wind.dir != null, blow = `${knots()}${way ? ` ${compass(r.wind.dir)}` : ''}`, end = 16 + big + 6 + wide(blow, 16.5, 600);
  const [note, ink, bold] = m.change && !i ? [`Southerly by ${at12(m.change.by)}`, c.warn, 600] : i ? ['Tomorrow', c.soft, 600] : [r.gust == null ? '' : `Gusts ${speed(r.gust)}`, c.soft, 500];
  out.push(say('knots', 16, 40, n, 34, 600, c.ink, 0, { face: 'semi', track: -.02 }), say('blow', 16 + big + 6, 40, blow, 16.5, 600, c.ink), way && arrow('way', end + 15, 34.5, r.wind.dir, c.arrow, 1), note && into('note', w - 16, 40, note, w - 16 - end - 32, 14.5, bold, ink, 1));
  return { back: paper(c, w, h), k: out, say: `Wind. ${n} ${knots()}${way ? ` ${compass(r.wind.dir)}` : ''}${r.gust == null ? '' : `, gusts ${speed(r.gust)}`}. ${m.change ? `${note}. ` : ''}${slot ? `${trip(slot)}, ${i ? 'tomorrow, ' : ''}${timeOf(slot, m.now)}.` : ''}` };
}

/* ---------- How each activity rates right now ---------- */
function rates(m, { w, h, c, v }) {
  const n = v.acts.length, out = [say('title', w / 2, 25, heading(v), 13.5, 600, c.soft, .5)]; if (!n) return { back: paper(c, w, h), k: only(c, w, h, 'Every activity is off'), say: 'Every activity is off' };
  const rows = n > 3 ? [v.acts.slice(0, Math.ceil(n / 2)), v.acts.slice(Math.ceil(n / 2))] : [v.acts], d = { 1: 62, 2: 52, 3: 42, 4: 40 }[n] ?? 37, named = rows.length < 2, tall = d + (named ? 34 : 17.4), gap = (h - 33 - 7 - rows.length * tall) / rows.length;
  rows.forEach((row, j) => row.forEach((k, i) => {
    const p = its(v, k), t = tone(p), good = /great|good/.test(t), x = w / 2 + (i - (row.length - 1) / 2) * (n === 4 ? 60 : n === 2 ? 68 : 47.3), top = 33 + gap / 2 + j * (tall + gap), foot = top + d + (named ? 16 : 14.4);
    out.push(disc(k, k, x, top + d / 2, d, c.tone[t], c), named && into('name ' + k, x, foot, BRIEFLY[k] ?? nameOf(p), n > 2 ? 46 : 74, 14.5, 600, c.ink, .5), say(`rate ${k}`, x, foot + (named ? 16.5 : 0), wait(p) ? '–' : p.rating, 14, good ? 600 : 500, good ? c.go : c.soft, .5));
  }));
  return { back: paper(c, w, h), k: out, say: `${heading(v)}. ${v.acts.map(k => { const p = its(v, k); return `${nameOf(p)} ${wait(p) ? 'not available' : p.rating.toLowerCase()}`; }).join(', ')}.` };
}

/* ---------- The tide as a sea, under the day's sky ---------- */
const LAKE = '#5fe9d6', PALE = '#8ff3e4', SHOW = 15 * HOUR, hex = v => `#${v.map(q => Math.round(q).toString(16).padStart(2, '0')).join('')}`, blend = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
// What the tide is good for next, by day: the lake filling, then the sandbank, then a walk with the dog.
function tidal(m) {
  const h = m.f.at(m.now), { rise, set } = m.now > m.days[0].set ? m.days[1] : m.days[0], on = n => m.beaches.some(n), soon = q => q && q.from < set && q.to > rise ? q : null;
  const lake = m.acts.includes('swim') && on(b => b.lake) && soon(h.lake), bank = on(b => b.bank) && soon(h.bank), walk = m.acts.includes('walk') && soon(h.walk);
  return lake ? `Lake fills ${lake.on ? 'until' : 'from'} ${at12(lake.on ? lake.to : lake.from)}` : bank ? `Sandbank ${bank.on ? 'until' : 'from'} ${at12(bank.on ? bank.to : bank.from)}` : walk ? `Dog walk ${walk.on ? 'until' : 'from'} ${at12(walk.on ? walk.to : walk.from)}` : '';
}
function tide(m, { w, h, c }) {
  if (!m.tide) return { back: paper(c, w, h), k: only(c, w, h, 'No tide right now'), say: 'No tide right now' };
  const { now } = m, [today] = m.days, up = sunHeight(now) > -1, from = !up && now > today.set ? now - 3 * HOUR : Math.min(Math.max(today.start + DAWN, now - 13.5 * HOUR), now - 1.5 * HOUR), to = from + SHOW, x = t => (t - from) / SHOW * w;
  const ends = m.tide.turns.filter(e => e.t > from - 7 * HOUR && e.t < to + 7 * HOUR).map(e => e.h), hi = Math.max(...ends), lo = Math.min(...ends), y = t => 80 - (m.tide.level(t) - lo) / (hi - lo) * 34, nx = x(now), ny = y(now), HORIZON = 56, arc = q => HORIZON - Math.sin(Math.max(q, -8) * Math.PI / 180) * 38;
  const top = each(0, w, w / 40, px => [px, y(from + px / w * SHOW)]), sea = `${curve(top)}L${w} ${h}L0 ${h}Z`, surface = curve(top), hour = k => each(from, to, HOUR, t => m.f.at(t)[k] ?? null), back = [], out = [];
  if (!c.one) {
    const moon = !up && moonAt(now); let ways = 0;
    back.push({ t: 's', id: 'air', x: 0, y: 0, w, h: 96, r: 0, sky: { from, to, horizon: HORIZON, rem: 10, cloud: hour('cloud'), low: hour('low'), mid: hour('mid'), high: hour('high'), rain: hour('rain'), wave: [null], period: [null], sun: each(from, to, 600, t => +sunHeight(t).toFixed(2)), sea: [999, 999] } },
      up ? group('sun', nx, arc(sunHeight(now)), [dot('glow', 0, 0, 27, '#ffffff00', { glow: [[0, '#fff3c4f2'], [.35, '#ffe9a866'], [1, '#ffe9a800']] }), dot('disc', 0, 0, 7, '#fff6d6')]) : moon.height > 0 && group('moon', nx, arc(moon.height), [dot('dark', 0, 0, 7, '#25395a'), line('face', moonFace(7, moon.age).match(/ d="([^"]+)"/)[1], { f: '#f4ecd2' })], { r: -18 }),
      line('sea', sea, { ramp: [0, w, each(0, 1, .125, u => { const t = from + u * SHOW, blue = light(sunHeight(t))[5]; return [u, hex(blend(blue, [84, 112, 128], .5 * ((m.f.at(t).cloud ?? 0) / 100) ** 2))]; }), 1] }), line('deep', sea, { ramp: [46, h, [[0, '#02142800'], [1, '#021428a8']]] }),
      [1, 2, 3, 4, 5, 6].map(n => { ways = 0; return line(`swell ${n}`, curve(each(0, w, w / 26, px => { const q = m.f.at(from + px / w * SHOW); ways += w / 26 / (11 + 13 * Math.min(Math.max(((q.period ?? 8) - 4) / 10, 0), 1)); return [px, y(q.t) + n * 6.2 + Math.sin(ways * 2 * Math.PI / 1.6 + n * 1.9) * 1.3 * Math.min(Math.max(q.wave ?? 1, .3), 2.5)]; })), { c: faint('#bee8f8', .2 - n * .024), w: .7 }); }), line('surface', surface, { c: '#ffffffd9', w: 1.1 }));
  } else out.push(line('sea', sea, { f: glass(.17) }), line('surface', surface, { c: glass(.8), w: 1.4 }));
  const lake = m.beaches.some(b => b.lake) && m.tide.lake.fills.find(e => e.to > from && e.from < to && e.to > now); // the next time it fills
  if (lake) out.push(line('lake', curve(each(Math.max(lake.from, from), Math.min(lake.to, to), 600, t => [x(t), y(t)])), { c: c.one ? WHITE : LAKE, w: 3 }));
  out.push(dot('level', nx, ny, 4.6, c.one ? WHITE : '#0a2233', c.one ? {} : { edge: [WHITE, 2] }));
  const next = m.tide.turns.find(e => e.t > now), good = tidal(m), foot = h - (good ? 15 : 14), lines = [good && [good, c.one ? WHITE : PALE, 600], next && [`${next.high ? 'High' : 'Low'} ${num(next.h, 1)} m, ${at12(next.t)}`, WHITE, 500]].filter(Boolean), n = num(m.live.tide, 1), big = wide(n, 33, 600, 'semi') - .66 * n.length, at = foot - lines.length * 15.4 - 2;
  lines.forEach(([s, f, weight], j) => out.push(into(`line ${j}`, 14, foot - j * 15.4, s, w - 22, 13, weight, f)));
  out.push(say('level m', 14, at, n, 33, 600, WHITE, 0, { face: 'semi', track: -.02 }), say('m', 14 + big + 3, at, 'm', 17, 500, WHITE), next && group('way', 14 + big + 32, at - 11, [line('arrow', next.high ? 'M0 8V-7M-5.5-2L0-7.6 5.500-2' : 'M0-8V7M-5.500 2L0 7.600 5.500 2', { c: WHITE, w: 2.6 })]));
  return { back, k: out, say: `Tide. ${n} metres${next ? ` and ${next.high ? 'rising' : 'falling'}. ${next.high ? 'High' : 'Low'} tide ${num(next.h, 1)} metres at ${at12(next.t)}` : ''}. ${good ? `${good}.` : ''}` };
}

/* ---------- Where to go ---------- */
const PHOTO = [-2700, -7000, 3140, 4600]; // west, north, east and south of the strip picture, in metres, as in tools/assets.mjs
function where(m, { w, h, c, v }) {
  const side = 141, n = v.acts.length, out = [], list = m.beaches, ys = list.map(b => b.y), [first, last] = ys.length ? [Math.min(...ys), Math.max(...ys)] : [-5750, 1780], k = Math.min((h - 50) / Math.max(last - first, 1), .062), west = Math.min(-787, ...list.map(b => b.x)) - 21 / k;
  const left = Math.max(Math.min(west, PHOTO[2] - side / k), PHOTO[0]), top = Math.max(Math.min((first + last) / 2 - h / 2 / k, PHOTO[3] - h / k), PHOTO[1]), X = q => (q - left) * k, Y = q => (q - top) * k;
  // A pin wherever it's worth going, side by side where there are two, and nudged along the coast so none covers its neighbour.
  const walk = its(v, 'walk'), good = [...v.acts, ...(m.acts.includes('walk') && !v.dark ? ['walk'] : [])].map(a => its(v, a)).filter(p => !wait(p) && p.rating !== 'Poor' && p.beach && p.beach.x != null), pins = list.map(b => ({ b, x: X(b.x), y: Y(b.y), on: good.filter(p => p.beach === b) })).filter(q => q.on.length).sort((a, b) => a.y - b.y);
  for (let j = 0; j < 40; j++) pins.forEach((q, i) => { const p = pins[i - 1]; if (p) { const near = Math.abs(p.x - q.x) < 33 + 27 * (Math.max(p.on.length, q.on.length) - 1) ? 36 - (q.y - p.y) : 0; if (near > 0) { p.y -= near / 2; q.y += near / 2; } } q.y = Math.min(Math.max(q.y, 20), h - 20); });
  out.push(group('strip', 0, 0, [
    picture('photo', 'strip', (PHOTO[0] - left) * k, (PHOTO[1] - top) * k, (PHOTO[2] - PHOTO[0]) * k, (PHOTO[3] - PHOTO[1]) * k), list.filter(b => !pins.some(q => q.b === b)).map(b => group(b.name, X(b.x), Y(b.y), [dot('edge', 0, 0, 4.6, faint('#021626', .5)), dot('spot', 0, 0, 3.2, WHITE)])),
    pins.map(q => q.on.map((p, i) => disc(`${q.b.name} ${p.activity}`, p.activity, Math.min(Math.max(q.x, 19), side - 19 - 27 * (q.on.length - 1)) + i * 27, q.y, 31, (c.one ? { ...c.tone, great: [glass(.5), WHITE], good: [glass(.5), WHITE], fair: [glass(.4), WHITE] } : c.tone)[tone(p)], c, true))),
  ], { clip: [0, 0, side, h, 0] }));
  const l = side + 12, right = w - 13, start = 34, row = Math.min((h - start - 8) / Math.max(n, 1), 78), gap = (h - start - 8 - row * n) / 2, more = row > 61;
  out.push(say('title', l, 25, heading(v), 14.5, 600, c.soft));
  if (!n) out.push(into('none', l, h / 2, 'Every activity is off', right - l, 14.5, 500, c.soft));
  v.acts.forEach((key, i) => {
    const p = its(v, key), t = tone(p), y = start + gap + (i + .5) * row, pill = c.pill[t], rated = wait(p) ? '' : p.rating, long = wide(rated, 13.5, 600), text = l + 44, mid = more ? y - 12 : y - 2.5, room = right - text - (rated ? long + (pill ? 14 : 4) + 6 : 0), name = wide(nameOf(p), 16.5, 600) > room ? BRIEFLY[key] ?? nameOf(p) : nameOf(p);
    const few = wait(p) ? 'Not available' : saying(m, v, p), why = more && !wait(p) && p.rating !== 'Poor' ? atOnce(p, v.on, m.tide?.turns, true) : '';
    out.push(disc(key, key, l + 18.5, y, 37, c.tone[t], c), into(`name ${key}`, text, mid, name, room, 16.5, t === 'poor' || t === 'none' ? 500 : 600, t === 'poor' || t === 'none' ? c.soft : c.ink), rated && pill && box(`pill ${key}`, right - long - 14, mid - 14, long + 14, 18.5, 9.25, pill.f ?? '#ffffff00', pill.edge ? { edge: [pill.edge, 1.2] } : {}),
      rated && say(`rate ${key}`, right - (pill ? 7 : 2), mid - .4, rated, 13.5, 600, pill?.ink ?? c.soft, 1), into(`few ${key}`, text, mid + 16.5, few, right - text, 13.5, 500, more ? c.ink : c.soft), why && why !== few && into(`why ${key}`, text, mid + 32.5, why, right - text, 13.5, 500, c.soft));
  });
  return { back: paper(c, w, h), k: out, say: `${heading(v)}. ${v.acts.map(q => { const p = its(v, q); return wait(p) ? `${nameOf(p)} not available` : `${nameOf(p)} ${p.rating.toLowerCase()}, ${p.rating === 'Poor' ? saying(m, v, p) : place(p)}`; }).join('. ')}.` };
}

/* ---------- Golden hour ---------- */
const GLOW = { dusk: [[0, '#24528f'], [.4, '#6d7cab'], [.68, '#dc9a78'], [.86, '#f9b769'], [1, '#ffd083']], dawn: [[0, '#3f7ab8'], [.42, '#8fa9cf'], [.7, '#e6b3a6'], [.87, '#fbcb95'], [1, '#ffe0a8']] };
function golden(m, { w, h, c }) {
  const [a, b] = m.days.flatMap(d => d.golden).find(q => q[1] > m.now), on = a <= m.now, dawn = hourOf(a) < 12, sea = h - 37, sx = w - 42, back = [], out = [], f = c.one ? WHITE : '#ffffff', time = at12(a), [clock, half] = [time.slice(0, -3), time.slice(-2)], long = wide(clock, 32, 600, 'semi') - .64 * clock.length, shade = c.one ? {} : { shade: ['#2a1f3d80', 0, 6] };
  const glints = [[4, 26, .9], [10, 18, .75], [16, 23, .6], [22, 13, .5], [28, 17, .35]].map(([down, long, o], i) => line(`glint ${i}`, `M${sx - long / 2} ${sea + down}H${sx + long / 2}`, { c: faint('#ffe6b0', o), w: 2.2 }));
  if (!c.one) back.push(line('air', `M0 0H${w}V${sea}H0Z`, { ramp: [0, sea, GLOW[dawn ? 'dawn' : 'dusk']] }), dot('glow', sx, sea - 13, 46, '#ffffff00', { glow: [[0, '#fff2c9'], [.3, '#ffdf96a6'], [1, '#ffcf7d00']] }), dot('sun', sx, sea - 13, 11.5, '#fff8e2'), line('sea', `M0 ${sea}H${w}V${h}H0Z`, { ramp: [sea, h, [[0, '#c98a55'], [.25, '#4d6f8a'], [1, '#143e5c']]] }), glints);
  else out.push(dot('sun', sx, sea - 13, 11.5, glass(.9)), line('sea', `M0 ${sea}H${w}V${h}H0Z`, { f: glass(.15) }), line('edge', `M0 ${sea}H${w}`, { c: glass(.5), w: 1.2 }), glints.map(q => ({ ...q, c: glass(.6) })));
  out.push(say('title', 15, 26, 'Golden hour', 14.5, 600, f, 0, shade), ...(on ? [say('now', 15, 57, 'Now', 32, 600, f, 0, { face: 'semi', track: -.02, ...shade })] : [say('time', 15, 57, clock, 32, 600, f, 0, { face: 'semi', track: -.02, ...shade }), say('half', 15 + long + 5, 57, half, 18, 500, f, 0, shade)]), say('until', 15, 75, `Until ${at12(b)}`, 14.5, 500, f, 0, shade));
  return { back, k: out, say: `Golden hour ${on ? `now, until ${at12(b)}` : `from ${time} until ${at12(b)}`}.` };
}

/* ---------- The weather and the UV ---------- */
function sky(m, { w, h, c }) {
  const { h: q, temp } = m.live, up = sunHeight(m.now) > -1, code = q.code, late = m.now > m.days[0].set, d = m.days[+late], n = d.words, uv = q.uv == null ? null : Math.max(0, Math.round(q.uv)), out = [], sunny = up && uv != null, deg = temp == null ? '–' : `${num(temp)}°`;
  if (temp == null && code == null) return { back: paper(c, w, h), k: only(c, w, h, 'No weather right now'), say: 'No weather right now' };
  out.push(code != null && icon('sky', weatherIcon(code, up), 8, 8, 54, c.dyes), say('temp', w - 14, 47, deg, 40, 600, c.ink, 1, { face: 'semi', track: -.02 }), code != null && into('name', 14, 78, skyName(code), w - 28, 15.5, 500, c.ink));
  let more = '';
  if (sunny) {
    const band = uvBand(uv), [back, ink] = UV[band.key], next = sunNext(m.now, m.f.at), advice = next ? `${next.name} from ${at12(next.t)}` : '', [one, two] = wide(advice, 13.5) <= w - 62 ? [advice, ''] : [advice.replace(/ [^ ]+$/, ''), advice.split(' ').at(-1)], y = two ? 98 : 106; more = `UV ${uv}, ${band.name.toLowerCase()}.${advice && ` ${advice}.`}`;
    out.push(dot('uv', 14 + 14, y + (two ? 12 : 4), 14, c.one ? glass(.34) : back), say('uv n', 28, y + (two ? 17.4 : 9.4), String(uv), 15.5, 600, c.one ? WHITE : ink, .5), into('band', 50, y, `${band.name} UV`, w - 60, 14, 600, c.ink), one && say('cover', 50, y + 16, one, 13.5, 500, c.soft), two && say('cover 2', 50, y + 32, two, 13.5, 500, c.soft));
  } else if (n.max != null) {
    const rain = `${Math.round(n.rain * 20) * 5}% chance of rain`; more = `${late ? 'Tomorrow' : 'Today'}, top ${num(n.max)} degrees, ${rain}.`;
    out.push(say('day', 14, 102, late ? 'Tomorrow' : 'Today', 14, 600, c.ink), say('top', 14, 119, `Top ${num(n.max)}°, low ${num(n.min)}°`, 13.5, 500, c.soft), into('rain', 14, 135, rain, w - 26, 13.5, 500, c.soft));
  }
  return { back: paper(c, w, h), k: out, say: `${code == null ? '' : `${skyName(code)}, `}${num(temp)} degrees. ${more}` };
}

/* ---------- The Lock Screen: white on the picture behind it ---------- */
const ARC = (a, b, r) => { const P = q => `${36 + r * Math.sin(q)} ${36 - r * Math.cos(q)}`; return `M${P(a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${P(b)}`; };
function dial(m, { c }) { // the wind on a dial, from nothing to 30 knots, with the wind you like marked
  const r = m.live.wind, v = r?.speed ?? 0, turn = q => (-135 + 270 * Math.min(q / 30, 1)) * Math.PI / 180, a = turn(v), n = r ? speed(v) : '–', way = v >= 1 && r.dir != null ? compass(r.dir) : unit();
  return { back: [dot('back', 36, 36, 36, glass(.13))], k: [line('track', ARC(turn(0), turn(30), 31), { c: glass(.32), w: 5.5 }), line('nice', ARC(turn(LOW), turn(HIGH), 31), { c: glass(.6), w: 5.5 }), r && dot('dot', 36 + 31 * Math.sin(a), 36 - 31 * Math.cos(a), 5.2, WHITE), into('knots', 36, 45.5, n, 44, 30, 600, WHITE, .5), say('way', 36, 62, way, 12.5, 600, WHITE, .5)].map(q => q && (q.id === 'knots' ? { ...q, face: 'semi', track: -.02 } : q)), say: `Wind ${n} ${knots()} ${v >= 1 ? compass(r?.dir) : ''}` };
}
function level(m) { // the tide, filling and emptying
  if (!m.tide) return { back: [dot('back', 36, 36, 36, glass(.13))], k: [say('none', 36, 44, '–', 27, 600, WHITE, .5)], say: 'No tide right now' };
  const ends = m.tide.turns.filter(e => Math.abs(e.t - m.now) < 14 * HOUR).map(e => e.h), lo = Math.min(...ends), hi = Math.max(...ends), y = 62 - 46 * (m.live.tide - lo) / (hi - lo), next = m.tide.turns.find(e => e.t > m.now), n = num(m.live.tide, 1);
  return { back: [dot('back', 36, 36, 36, glass(.13))], k: [group('water', 0, 0, [line('sea', `M-2 ${y}q6.5-4.5 13 0t13 0 13 0 13 0 13 0 13 0V74H-2z`, { f: glass(.3) })], { clip: [0, 0, 72, 72, 36] }), say('level', 36, 43, n, 28, 600, WHITE, .5, { face: 'semi', track: -.02 }), next && line('way', next.high ? 'M36 61V51.500M31.500 55.500L36 51l4.500 4.500' : 'M36 51V60.500M31.500 56.500L36 61l4.500-4.500', { c: WHITE, w: 2.5 })], say: `Tide ${n} metres${next ? `, ${next.high ? 'high' : 'low'} at ${at12(next.t)}` : ''}` };
}
function strip(m, { w, h, c }) { // the wind's graph, at its smallest: measured is a solid line, and the forecast is dots
  const d = m.days[ahead(m)], base = 55, g = windShape(m, d, w, 5, base), { x, y, seen, next, all, here } = g;
  if (!all.length) return { back: [], k: only(c, w, h, 'No wind forecast'), say: 'No wind forecast right now' };
  return { back: [], k: [group('graph', 0, 0, [box('band', 0, y(HIGH), w, y(LOW) - y(HIGH), 3, c.band), line('fill', under(all, base), { f: glass(.16) }), line('floor', `M0 ${base}H${w}`, { c: c.axis, w: 1 }), next.length > 1 && line('next', curve(next), { c: WHITE, w: 2.6, dash: [.1, 4.6] }), seen.length > 1 && line('seen', curve(seen), { c: WHITE, w: 2.6 })], { clip: [0, 0, w, 58, 0] }),
    here && line('now', `M${here[0]} 3V${base}`, { c: WHITE, w: 1.5 }), here && dot('dot', ...here, 4.2, WHITE), HOURS.map(q => say(`hour ${q}`, x(d.start + q * HOUR), 69, at12(d.start + q * HOUR).slice(0, -3), 12.5, 500, WHITE, .5))], say: wind(m, { w: 338, h: 158, c }).say };
}
// The line above the clock is only words, which the phone sets itself.
function best(m, { v }) {
  const p = v.top, r = m.live.wind, blow = r ? `${speed(r.speed)} ${unit()}${r.dir != null && r.speed >= 1 ? ` ${compass(r.dir)}` : ''}` : '';
  const text = m.change ? `Southerly by ${at12(m.change.by)}` : p && !wait(p) && !p.none && p.rating !== 'Poor' && !v.dark ? p.activity === 'pool' ? trip(p) : `${trip(p)}, ${place(p)}` : blow ? `Wind ${blow}` : 'Wally Weather';
  return { back: [], k: [], say: cap(text) };
}

/* ---------- Drawing one ---------- */
const TALL = 158, KINDS = { // how each is laid out: its height or its width, then how to draw it, and the part of the page it opens
  wind: { h: TALL, draw: wind, go: 'board' }, now: { h: TALL, draw: rates, go: 'day' }, tide: { h: TALL, draw: tide, go: 'board' }, where: { w: 338, draw: where, go: 'map' }, golden: { h: TALL, draw: golden, go: 'day' }, sky: { h: TALL, draw: sky, go: 'stats' },
  dial: { h: 72, draw: dial, go: 'board' }, level: { h: 72, draw: level, go: 'board' }, strip: { h: 72, draw: strip, go: 'board' }, best: { h: 26, draw: best, go: 'day' },
};
export const draw = (kind, m, w, h, c) => {
  const k = KINDS[kind], s = k.h ? h / k.h : w / k.w, v = look(m, { day: 0, t: null, rest: true }), made = k.draw(m, { w: w / s, h: h / s, c, v }), all = (id, list) => { const q = list.flat(3).filter(Boolean); return q.length ? [group(id, 0, 0, q, { s: +s.toFixed(4) })] : []; };
  return { back: all('back', made.back), k: all('front', made.k), say: made.say.replace(/\u00a0/g, ' ').trim(), go: k.go };
};
