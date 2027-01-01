// The app's four screens, for any moment up to the end of tomorrow: turning the crown moves through the day, and everything on them moves with it.
// They're drawn for a 45 mm watch, and the app shrinks them by `scale` for a smaller one. The watch keeps the top right corner for its own clock, and the strip along the bottom for the dots that say which screen you're on.
import { ratedAt, finest, its, through, lost } from '../../wallyweather/ahead.js';
import { atOnce, outing } from '../../wallyweather/words.js';
import { HOUR, DAY, at12, num, speed, unit, span, shortDay, midnight } from '../../wallyweather/format.js';
import { group, box, dot, line, wide, curve } from '../../apple-tv/brain/scene.js';
import { trace } from '../../apple-tv/brain/graph.js';
import { LOW, HIGH, WIDE, pen, lines, sails, liked, zones, wayOf, count, nameOf, bare, short, at, arc, ring, soon, arrow, way, stars, disc, tideAt, skyOf } from './parts.js';
import { pick, sunny, flow, heave, face, spoken as windy, coming, ride, swell, rolling, surfing } from './faces.js';

const HALF = HOUR / 2, [W, H] = [198, 242], { max, min, ceil } = Math;
export const SCREEN = [W, H];
// Apple wants nothing on a watch under 12 points, so on a small one the small words are drawn larger here, and come out the same size on your wrist. That's `least`. A graph's hours always sit
// the same distance above the dots, so its `foot` moves up to make room for them.
const hand = (scale = 1) => { const least = 12 / min(scale, 1); return { ...pen(least), least, foot: 226.8 - .9 * least }; };
const live = m => m.now - m.start < 60, title = m => live(m) ? 'Now' : `${midnight(m.now) > midnight(m.start) ? `${shortDay(m.now)} ` : ''}${at12(m.now)}`; // the moment you've turned to
// With your wrist down the watch leaves the app on show, but it stops running. So there's a second title, in an ink that only shows once this isn't now any more, to say when it's from.
const between = (from, to) => [span(from, to), span(from, to).replace(/\u00a0[ap]m/g, '')]; // in less room, it goes without am and pm. Only the ones with a 10, 11 or 12 in them are that long, and by day there's only one of each
const head = (m, { into }) => live(m) ? [into('title', 10, 27, 'Now', 118, 20, 600, 'lit', 0), into('title then', 10, 27, `At ${at12(m.now)}`, 118, 20, 600, 'low', 0)] : into('title', 10, 27, title(m), 118, 20, 600, 'wind', 0);

// A dial like a compass: a ring that's solid once it's been measured, broken where each arrow comes in.
const rose = ([x, y, r], arrows, sure, c, ticks = [0, 45, 90, 135, 180, 225, 270, 315]) => [
  ticks.map(d => { const [x1, y1] = at(x, y, r - 7, d), [x2, y2] = at(x, y, r - (d % 90 ? 9.5 : 11.5), d); return arrows.some(q => Math.abs((d - q.dir + 540) % 360 - 180) < 15) ? null : line(`tick ${d}`, `M${x1} ${y1}L${x2} ${y2}`, { c: d % 90 ? 'rule' : 'ring', w: 2 }); }),
  ring(x, y, r, arrows.map(q => q.dir), 13, { c, w: 5, ...(!sure && { dash: [.01, 9] }) }), arrows.map(q => arrow(q.id, ...at(x, y, r - 2, q.dir), q.dir, q.f, q.s))];

/* ---------- The wind ---------- */
function wind(m, scale) {
  const it = hand(scale), { say, into, big, least, foot } = it, v = m.live.wind, [x, y, r] = [W / 2, 95, 54], day = m.days[0], [a, b] = [day.start, day.start + DAY], top = 178, L = 8, R = W - 8;
  if (!v) return [head(m, it), say('none', x, y + 6, 'No forecast yet', 17, 600, 'soft')];
  const blow = wayOf(v), good = liked(m, v.speed), next = soon(m), c = m.change, gust = m.live.gust, l = trace(m, [a, b], m.measured, q => q.speed, v.speed, HOUR), got = l.fresh ? [...l.seen, ...l.here] : l.seen;
  const roof = max(20, 5 * ceil((max(0, ...[...got, ...l.next].map(q => q[1])) + .6) / 5)), px = t => L + (t - a) / (b - a) * (R - L), py = q => foot - q / roof * (foot - top), P = list => list.map(([t, q]) => [px(t), py(q)]), seen = P(got), ahead = P(l.next), stop = q => +(q / roof).toFixed(4);
  const gusts = gust == null ? '' : `Gusts ${speed(gust)}`, by = c && at12(c.by), due = c?.speed != null && `${speed(c.speed)} ${unit()}`;
  return [
    head(m, it), rose([x, y, r], [next && { id: 'soon', dir: next, f: 'warn', s: 1.1 }, blow && { id: 'way', dir: v.dir, f: 'wind', s: 1.35 }].filter(Boolean), m.sure, good ? 'go' : 'ring'),
    into('knots', x, y + 11, speed(v.speed), 1.55 * r, 51, 600, good ? 'go' : 'ink'), into('unit', x, y + 29.5, [blow && `${unit()} ${blow}`, unit()].filter(Boolean), Math.abs(Math.abs(v.dir - 180) - 47) < 12 ? 48 : 80, 15, 600, 'ink'), // an arrow coming in beside it says where the wind's from by itself, if there isn't room for both
    c ? into('soon words', x, 170, [...due ? [`Southerly by ${by}, about ${due}`, `Southerly by ${by}, ${due}`, `Southerly ${by}, ${due}`] : [], `Southerly by ${by}`], R - L, 13, 600, 'warn')
      : [say('gust', L, 170, gusts, 12.5, 600, 'soft', 0), into('sure', R, 170, m.sure ? [`Measured ${at12(v.seen.t)}`, `Measured ${bare(v.seen.t)}`] : 'Forecast', R - L - (gusts && wide(gusts, big(12.5), 600) + 9), 12.5, 600, 'soft', 1)],
    sails(m) && box('band', L, py(HIGH), R - L, py(LOW) - py(HIGH), 0, 'band'), group('lines', 0, 0, [seen.length + ahead.length > 1 && (all => line('under', `${curve(all)}L${all.at(-1)[0]} ${foot}L${all[0][0]} ${foot}Z`, { f: 'under' }))([...seen, ...ahead.slice(seen.length ? 1 : 0)]),
      ahead.length > 1 && line('next', curve(ahead), { w: 2.4, dash: [.01, 4.4], ramp: zones(m, foot, top, stop) }), seen.length > 1 && line('seen', curve(seen), { c: 'ink', w: 2.2 })], { clip: [L, top - 6, R - L, foot - top + 7, 0] }),
    line('floor', `M${L} ${foot}H${R}`, { c: 'rule', w: 1 }), [3, 6, 9, 12, 15, 18, 21].map(q => say(`hour ${q}`, px(day.start + q * HOUR), foot + .9 * least, short(day.start + q * HOUR), 12, 500, 'soft')),
    m.now >= a && m.now < b && [line('line', `M${px(m.now)} ${top - 2}V${foot}`, { c: 'ink', w: 1.4, o: .7 }), dot('dot', px(m.now), min(py(v.speed), foot - 3.4), 4, 'ink', { edge: ['back', 1.6] })],
  ];
}

/* ---------- The waves ---------- */
function waves(m, scale) {
  const it = hand(scale), { say, into, big, least, foot } = it, v = m.live.wave, z = big(12.5), r = 47 - .9 * (z - 12.5), [x, y] = [W / 2, 41 + r], row = 170 - 1.28 * z, start = m.kin.days[0].start, L = 8, R = W - 8; // larger words take a little off the dial
  if (!v) return [head(m, it), say('none', x, y + 6, 'No forecast yet', 17, 600, 'soft')];
  const q = heave(m, [start, start + 2 * DAY], [L, R, 178, foot], { say, z: least, dash: 4.4, w: [2.4, 2.2], r: 4 }), warm = m.felt.findLast(o => o.sst != null && m.now - o.t < DAY)?.sst, { a: does, dark, n } = ride(m), high = num(v.h, 1), long = wide(high, 37, 600), mid = x - 8.5, name = n == null ? '' : dark ? 'Dawn' : nameOf(does), after = name && wide(name, z, 600) + 5, seen = m.felt.at(-1)?.t; // the number moves left to fit its unit: there's room, because the swell comes from the east here (of 8,603 readings at the buoy, none were from the west)
  return [
    head(m, it), rose([x, y, r], v.dir == null ? [] : [{ id: 'way', dir: v.dir, f: 'up', s: 1.2 }], m.wet, 'swell', [0, 45, 180, 315, ...(z > 12.5 ? [] : [135, 225])]), // no mark either side of the number: on its left it would read as a minus. Nor beside the words below it, once they're larger
     say('high', mid, y + 8, high, 37, 600, 'ink'), say('unit', mid + long / 2 + 2, y + 8, 'm', 13.5, 600, 'soft', 0), say('swell', x, y + 25.5, swell(v), 14, 600, 'ink'),
    v.top != null && say('most', L, row, `Biggest ${num(v.top, 1)} m`, 12.5, 600, 'soft', 0), warm != null && say('warm', R, row, `Water ${num(warm)}°`, 12.5, 600, 'soft', 1),
    n != null && [say('does', L, 170, name, 12.5, 600, 'ink', 0), stars('stars', L + after, 160.4, 11, n)], into('sure', R, 170, m.wet ? [`Measured ${at12(seen)}`, `Buoy ${at12(seen)}`, `Buoy ${bare(seen)}`] : 'Forecast', R - L - (name && after + 11 * WIDE + 5), 12.5, 600, 'soft', 1),
    q.k,
  ];
}

/* ---------- What's good ---------- */
export const FULL = ['surf', 'swim', 'paddle', 'sail', 'bank', 'boat', 'fish', 'run', 'bike', 'play', 'walk', 'pool']; // as on the page: Water, then Shore. The page's walk (`stroll`) isn't here yet
const starry = p => lost(p ?? {}) ? 'no forecast' : `${count(p)} out of 3 stars`;
export const SPOTS = m => { const { all } = ratedAt(m), list = FULL.filter(a => its(all, a)), across = list.length > 9 ? 4 : 3, step = [W / across, list.length > 9 ? 51.5 : 53], d = list.length > 9 ? 36 : 37; return list.map((a, i) => ({ a, d, say: `${nameOf(a)}, ${starry(its(all, a))}`, x: step[0] * (i % across + .5), y: 38 + d / 2 + Math.floor(i / across) * step[1] })); };
function good(m, scale) {
  const it = hand(scale), { say, into } = it, { all, dark } = ratedAt(m), p = !dark && pick(m), high = 7.4;
  return [
    head(m, it), SPOTS(m).map(({ a, x, y, d }) => { const q = its(all, a), n = count(q); return [disc(`disc ${a}`, a, x, y, d, n), lost(q ?? {}) ? say(`none ${a}`, x, y + d / 2 + 10, '–', 11, 600, 'soft') : stars(`stars ${a}`, x - high * WIDE / 2, y + d / 2 + 3, high, n), p?.a === a && line('pick', arc(x, y, d / 2 + 1, 0, 360), { c: 'ink', w: 1.8 })]; }), // a ring round the one that the words are about
    dark ? [into('best', W / 2, H - 36, `At sunrise, ${at12(dark)}`, W - 24, 15, 600, 'ink'), say('when', W / 2, H - 19, 'It’s dark until then', 13.5, 600, 'soft')]
      : p && [into('best', W / 2, H - 36, nameOf(p.a), W - 24, 15, 600, 'ink'), into('when', W / 2, H - 19, p.on ? `Until ${at12(p.to)}` : p.tomorrow ? [`Tomorrow from ${at12(p.from)}`, `Tomorrow, ${at12(p.from)}`] : between(p.from, p.to), W - 24, 13.5, 600, p.on ? 'go' : 'soft')] || into('best', W / 2, H - 27, all.every(lost) || !m.live.wind ? 'No forecast right now' : 'Nothing good until later', W - 24, 15, 600, 'soft'),
  ];
}
// One of them, after you press it: how it is now, when it's best, and its stars all day. On a small watch there's always room left for the reason to take a second line, so nothing moves up and down as you turn the crown.
export function about(m, a, scale) {
  const { all, dark } = ratedAt(m), p = its(all, a); if (!p) return null; const rows = [[0, m.last ? 'Tomorrow' : 'Today'], [1, m.last ? null : 'Tomorrow']].filter(q => q[1]).map(([i, name]) => ({ i, name, s: finest(m, a, i), list: through(m, i).map(q => ({ t: q.t, n: count(its(q.all, a)), lost: lost(its(q.all, a) ?? {}) })) }));
  const { say, into, big, least } = hand(scale), z = big(12.5), two = least > 12, [foot, tall] = m.last ? [[212], 66] : two ? [[162.5, 218.5], 17] : [[151, 219], 24], L = two ? 7 : 10, R = W - L, on = m.days[0], turns = m.tide?.turns ?? [], place = p.brief ?? p.where ?? outing(p)[2] ?? '';
  const full = lost(p) ? 'No forecast right now' : p.say ?? atOnce(p, on, turns), few = lost(p) ? full : p.few ?? p.say ?? atOnce(p, on, turns, true), over = i => !i && dark > on.last;
  const why = dark ? [`At sunrise, ${at12(dark)}`] : [full, full.replace(/ (?:at \d+ s|waves)\. (.)/, (_, c) => `, ${c.toLowerCase()}`), full.split('. ')[0], few]; // the full reason if there's room, else how big the waves are with what the wind does to them, or the first half
  return { say: `${nameOf(a)}, ${starry(p)}. ${dark ? `At sunrise, ${at12(dark)}. ` : ''}${full}`, k: [disc('disc', a, L + 22, 62, 44, count(p)), into('name', L + 53, 54, nameOf(a), W - 73, 19.5, 600, 'ink', 0), into('place', L + 53, 59.7 + .7 * z, place, W - 71, 12.5, 500, 'soft', 0), !lost(p) && stars('stars', L + 53, place ? 63.3 + .9 * z : 64, 11, count(p)),
    two ? (why.map(s => lines(s, R - L, big(13), 500)).find(Boolean) ?? why.slice(-1)).map((s, i) => say(`why${i ? ` ${i}` : ''}`, L, 102 + 1.06 * big(13) * i, s, 13, 500, 'soft', 0)) : into('why', L, 103, why, R - L, 13, 500, 'soft', 0),
    rows.map(({ i, name, s, list }, k) => { const step = (R - L) / list.length, y = foot[k], px = t => L + (t - list[0].t) / HALF * step, half = wide(at12(m.now), least, 600) / 2, mark = min(max(px(m.now), L + half), R - half); // the time you've turned to goes under its line, and so does the time it's from once it isn't now
      const best = (key, words, f) => into(`${key} ${i}`, R, y - tall - 5.2, words, R - L - wide(name, z, 600) - 6, 12.5, 600, f, 1), none = list.every(q => q.lost) ? 'No forecast' : !s || over(i) ? m.last ? ['No more tomorrow', 'No more'] : 'No more today' : s.none ? 'Give it a miss' : '', then = `At ${at12(m.now)}`;
      return [say(`day ${i}`, L, y - tall - 5.2, name, 12.5, 600, 'ink', 0), none ? best('best', none, 'soft') : s.now ? live(m) ? [best('best', 'Now', 'litgo'), best('best then', then, 'low')] : best('best', then, 'go') : best('best', !i && s.from <= m.now ? `Until ${at12(s.to)}` : between(s.from, s.to), 'go'),
        list.map(({ t, n }, j) => box(`bar ${i} ${j}`, L + j * step + .5, y - (n ? tall * n / 3 : 1.6), step - 1, n ? tall * n / 3 : 1.6, n ? 1.4 : .8, n ? `bar${min(n, 2)}` : 'rule', { ...(!i && t + HALF <= m.now && { o: .35 }) })),
        !i && m.now > list[0].t && m.now < list.at(-1).t + HALF && box('now', px(m.now) - .9, y - tall - 1.2, 1.8, tall + 1.2, .9, 'ink'), !i && say('at', mark, y + .95 * least, at12(m.now), 12, 600, live(m) ? 'low' : 'wind'),
        [6, 9, 12, 15, 18].map(q => { const at = px(m.days[i].start + q * HOUR), near = !i && Math.abs(at - mark) < half + 15; return (!near || live(m)) && say(`hour ${i} ${q}`, at, y + .92 * least, short(m.days[i].start + q * HOUR), 12, 500, near ? 'litsoft' : 'soft'); })]; })] };
}

/* ---------- The tide and the sun ---------- */
function tide(m, scale) {
  const it = hand(scale), { say, into, big } = it, z = big(12), top = 100, foot = 180.4 - .78 * z, s = tideAt(m), q = s && flow(m, [0, top, W, foot], { floor: 180 }); if (!q) return [head(m, it), say('none', W / 2, 110, 'No tide yet', 17, 600, 'soft')];
  const x = q.x(m.now), turns = (m.tide?.turns ?? []).filter(e => e.t > q.a + HOUR && e.t < q.b - HOUR), e = sunny(m);
  const clear = (at, half) => Math.abs(at - x) >= half + 4 ? at : (at > x || x < 2 * half + 6) && x < W - 2 * half - 6 ? x + half + 4 : x - half - 4; // beside the line for now, never across it
  return [
    head(m, it), say('level', 10, 66, num(s.v, 1), 40, 600, 'ink', 0), say('unit', 14 + wide(num(s.v, 1), 40, 600), 66, 'm', 17, 600, 'soft', 0), way('way', W - 17, 48, s.up, 'up', 1.9), say('turn', W - 30, 54, s.up ? 'High' : 'Low', 14, 600, 'ink', 1), say('at', W - 10, 71, at12(s.next.t), 14, 600, 'soft', 1),
    q.k, turns.map((n, i) => { const half = wide(short(n.t), z, 600) / 2; return say(`turn ${i}`, clear(min(max(q.x(n.t), half + 2), W - half - 2), half), n.high ? q.y(n.h) - 6 : min(q.y(n.h) + 7 + .72 * z, 177), short(n.t), 12, 600, n.high ? 'soft' : 'ink'); }),
    line('line', `M${x} ${top - 6}V180`, { c: 'ink', w: 1.4, o: .7 }), dot('dot', x, q.y(s.v), 4.2, 'ink', { edge: ['back', 1.6] }),
    e && [dot('sun', 21, 206, 9, 'sun'), box('low', 8, 206, 26, 12, 0, 'back'), box('sea', 10, 208, 22, 1.8, .9, 'soft'), way('rise', 21, 217, e.name === 'Sunrise', 'soft', .95), into('event', 41, 205, [`${e.name} ${at12(e.t)}`, `${e.name} ${bare(e.t)}`], W - 51 - (e.rating ? 42 : 0), 15, 600, 'ink', 0), e.rating && [stars('sunstars', W - 10 - 10.5 * WIDE, 195.2, 10.5, count(e), 'star', 'unlit'), into('sunwhy', 41, 221.5, skyOf(e), W - 51, 12.5, 500, 'soft', 0)]],
  ];
}

export const SCREENS = { wind, waves, good, tide };
// What each says out loud, for people who have the watch read to them.
const moment = m => live(m) ? '' : `${title(m)}. `;
export const spoken = {
  wind: m => `${moment(m)}${m.live.wind ? `${windy(m.live.wind, m.sure)}${m.live.gust == null ? '' : `, gusts ${speed(m.live.gust)}`}${coming(m)}` : 'No forecast yet'}`,
  waves: m => `${moment(m)}${m.live.wave ? `${rolling(m.live.wave, m.wet)}${surfing(m)}` : 'No forecast yet'}`,
  good: m => `${moment(m)}${pick(m) ? face('best', 'circle', m).say : 'No forecast yet'}`,
  tide: m => `${moment(m)}${tideAt(m) ? face('tide', 'circle', m).say : 'No tide yet'}. ${face('sun', 'circle', m).say}`,
};
