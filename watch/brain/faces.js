// The complications: one glance each. A solid ring or line has been measured in the last hour, and a dotted one is the forecast, so you always know
// which you're looking at. Each is drawn once, for the largest watch, and the app shrinks it to suit.
import { rank } from '../../wallyweather/rules.js';
import { ratedAt, finest, topPick, through, its, land, lost } from '../../wallyweather/ahead.js';
import { skies } from '../../wallyweather/skies.js';
import { HOUR, DAY, at12, num, speed, unit, units, span, shortDay, compass } from '../../wallyweather/format.js';
import { group, box, dot, line, wide, curve } from '../../apple-tv/brain/scene.js';
import { trace } from '../../apple-tv/brain/graph.js';
import { LASTS, ROLLS } from './then.js';
import { LOW, HIGH, WIDE, pen, sails, liked, zones, wayOf, count, nameOf, brief, bare, short, at, ring, soon, arrow, way, water, stars, disc, tideAt, skyOf } from './parts.js';

export const LATE = HOUR / 4; // a sunset is still the one to look at for this long after
const HALF = HOUR / 2, GAP = HOUR / 12, { max, min, ceil, floor } = Math;
export const SIZES = { circle: [50, 50], corner: [38, 38], wide: [193, 82] };
// Apple wants nothing under 11 points here. On a 40 mm watch a circle comes out 42 points across, and a wide one 152 in the pile of cards, so these are the smallest their words can be drawn.
const SMALL = { round: 13.2, wide: 14 }, [round, broad] = [pen(SMALL.round), pen(SMALL.wide)];
const none = ([w, h]) => ({ k: w > 2 * h ? [broad.say('none', w / 2, h / 2 - 1, 'No forecast', 17, 600, 'soft'), broad.say('press', w / 2, h / 2 + 17, 'Tap to refresh', 14, 500, 'soft')] : [round.say('none', w / 2, h / 2 + 7, '–', 22, 600, 'soft')], say: 'No forecast. Tap to refresh.' });
export const blank = shape => shape === 'inline' ? { say: 'Tap to refresh', k: [] } : { ...none(SIZES[shape]), ...(shape !== 'wide' && { label: 'Tap to refresh' }) }; // when there's nothing left to go by
export const spoken = (v, sure) => `Wind ${speed(v.speed)} ${units.knots ? 'knots' : 'kilometres an hour'}${wayOf(v) ? ` from the ${wayOf(v)}` : ''}, ${sure ? 'measured' : 'forecast'}`;
export const coming = m => m.change ? `. Southerly likely by ${at12(m.change.by)}` : '';
const calm = v => +speed(v.speed) ? '' : 'Calm', blowing = v => calm(v) || `${speed(v.speed)} ${unit()}${wayOf(v) ? ` ${wayOf(v)}` : ''}`;
const change = m => { const [t, brief] = [at12(m.change.by), bare(m.change.by)]; return [`Southerly by ${t}`, `Southerly ${t}`, `S by ${t}`, `S by ${brief}`, `S ${brief}`]; }; // the fullest that fits

/* ---------- What each one is about ---------- */
// The next sunrise or sunset, until a quarter of an hour after.
export const suns = m => [...[0, 1].flatMap(i => skies(m.kin, i)).filter(e => /^sun/.test(e.key)), { name: 'Sunrise', t: m.kin.days[1].rise + DAY }];
export const sunny = m => suns(m).find(e => e.t > m.now - LATE);
// The best thing to do: now if anything's good, or else what's next. `n` is its stars, and it runs `from` and `to`.
const picks = new WeakMap(); export const pick = m => { if (!picks.has(m)) picks.set(m, choose(m)); return picks.get(m); };
function choose(m) {
  if (m.last && m.now > m.days[0].set) return null;
  const { all, dark } = ratedAt(m), fine = dark ? [] : all.filter(p => count(p) > 1 && !land(p.activity) && p.activity !== 'walk'), now = fine.reduce((a, b) => !a || rank(b) > rank(a) ? b : a, null); // the plan's six, as on the page's small card
  if (now) { const s = finest(m, now.activity, 0), list = through(m, 0), i = list.findIndex(q => q.t > m.now), end = i < 0 ? null : list.slice(i).find(q => count(its(q.all, now.activity)) < 2)?.t; // its session's end, or as long as it stays good
    return { a: now.activity, n: count(now), from: m.now, to: s && !s.none && s.from <= m.now ? s.to : max(min(end ?? Infinity, floor(m.days[0].set / HALF) * HALF), m.now + HALF / 2), on: true }; }
  const today = topPick(m, 0), s = count(today) > 1 || m.last ? today : topPick(m, 1) ?? today; return s ? { a: s.activity, n: count(s), from: s.from, to: s.to, tomorrow: s.from >= m.days[1].start } : null;
}
// The waves are for a surf, or a swim if you've switched surfing off. This is how good it is now, or at dawn once it's dark.
export const ride = m => { const a = ['surf', 'swim'].find(k => m.acts.includes(k)), { all, dark } = ratedAt(m), p = a && its(all, a); return { a, dark, n: !p || lost(p) || m.last && m.now > m.days[0].set ? null : count(p) }; };
export const swell = (v, to = 22.5) => [v.period != null && `${num(v.period)} s`, v.dir != null && compass(Math.round(v.dir / to) * to)].filter(Boolean).join(' '); // to the nearest of 16 points, or of 8
export const rolling = (v, sure) => `Waves ${num(v.h, 1)} metres${v.period == null ? '' : `, ${num(v.period)} seconds apart`}${v.dir == null ? '' : `, from the ${compass(v.dir)}`}, ${sure ? 'measured' : 'forecast'}`;
export const surfing = m => { const { a, dark, n } = ride(m); return n == null ? '' : `. ${nameOf(a)}${dark ? ' at dawn' : ''}, ${n} out of 3 stars`; };
const bar = (x, foot, w, h) => { const r = min(1.4, w / 2, h); return `M${x} ${foot}V${foot - h + r}Q${x} ${foot - h} ${x + r} ${foot - h}H${x + w - r}Q${x + w} ${foot - h} ${x + w} ${foot - h + r}V${foot}Z`; };
const far = (m, p) => p.from - m.now >= DAY, starts = (m, p) => `${far(m, p) ? `${shortDay(p.from)} ` : ''}${at12(p.from)}`; // over a day away, a bare 5 pm would read as today's
const when = p => p.on ? `Now to ${at12(p.to)}` : p.tomorrow ? `Tomorrow from ${at12(p.from)}` : span(p.from, p.to);

/* ---------- Round ---------- */
// A ring with a number in it, broken where each arrow comes in. It's solid once it's been measured. The arrows' tails stay inside the circle, because the watch cuts off anything past it.
const rim = ([w, h], arrows, thick, sure, look) => { const k = .55 * w / 50, out = Math.sqrt((w / 2 - .4) ** 2 - (6.8 * k) ** 2) - 7.4 * k; return [
  ring(w / 2, h / 2, w / 2 - 2.6, arrows.map(q => [q.dir, q.gap ?? 27]), 27, { w: thick, ...(!sure && { dash: [.01, thick * 1.8] }), ...look }), arrows.map(q => arrow(q.id, ...at(w / 2, h / 2, out, q.dir), q.dir, q.f, k, { tint: 1 }))]; };
const aside = (w, dir, by = 2) => dir == null ? w / 2 : at(w / 2, 0, -by, dir)[0]; // the number steps back from its arrow, which comes in close
const under = (w, dir) => aside(w, dir, Math.abs(Math.abs(dir - 180) - 45) < 30 ? 4.5 : 2); // and so do the words below it, further if it comes in beside them
// The wind as on every other screen: the number, with an arrow coming in from where it blows. The ring goes green in the wind you like. With a southerly on its
// way, a second arrow waits at the bottom, where the ring opens up to say when to expect it by. If the wind's from down there already, that's the one arrow it has.
function dial(m, [w, h], { big = 19, thick = 3.2, from = true } = {}) {
  const v = m.live.wind; if (!v) return none([w, h]);
  const { say, into } = round, late = from && m.change?.by, blow = wayOf(v), off = Math.abs(v.dir - 180), dir = blow && !(late && off < 65) ? v.dir : null, x = aside(w, dir), good = liked(m, v.speed), next = late ? 180 : soon(m), still = from && !late && calm(v), z = late ? 18 : big, foot = h / 2 + (late ? .6 : from && blow ? 1.4 : .36 * z);
  return { k: [
    rim([w, h], [next && { id: 'soon', dir: next, f: 'warn', ...(late && { gap: 88 }) }, dir != null && { id: 'way', dir, f: 'wind' }].filter(Boolean), thick, m.sure, { c: good ? 'go' : 'ring', ...(good && { tint: 1 }) }),
    still ? say('knots', x, h / 2 + 5.3, still, 15, 600, 'ink') : into('knots', x, foot, speed(v.speed), .6 * w, z, 600, 'ink'),
    late ? into('from', off < 95 ? aside(w, dir, 5) : x, foot + 11.4, [at12(late), bare(late)], 35, 13.2, 600, 'warn') : from && blow && say('from', under(w, dir), foot + 11.4, compass(Math.round(v.dir / 45) * 45), 13.2, 600, 'soft'), // to the nearest of 8 points: the arrow shows the rest
  ], say: `${spoken(v, m.sure)}${coming(m)}` };
}
// The waves the same way, in the water's blue: how high in metres, how many seconds apart, and an arrow coming in from where they do.
function roll(m, [w, h], { big = 17.5, thick = 3.2, words = true } = {}) {
  const v = m.live.wave; if (!v) return none([w, h]); const { say, into } = round, every = words && v.period != null, foot = h / 2 + (every ? 1.2 : .36 * big);
  return { k: [
    rim([w, h], v.dir == null ? [] : [{ id: 'way', dir: v.dir, f: 'up' }], thick, m.wet, { c: 'swell', tint: 1 }), into('high', aside(w, v.dir), foot, num(v.h, 1), .6 * w, big, 600, 'ink'), every && say('apart', under(w, v.dir), foot + 11.4, `${num(v.period)} s`, 13.2, 600, 'soft'),
  ], say: `${rolling(v, m.wet)}${surfing(m)}` };
}
// The tide: water as high as the sea is, with how high that is and which way it's going, then when it turns.
function tide(m, [w, h]) {
  const s = tideAt(m); if (!s) return none([w, h]); const { say } = round, y = h * (.82 - .64 * s.full), level = num(s.v, 1), z = 20, long = wide(level, z, 600), x = w / 2;
  return { k: [
    group('sea', 0, 0, [box('air', 0, 0, w, h, 0, 'air'), line('water', water(w, y, 1.7, h), { f: 'sea' }), line('top', water(w, y, 1.7, h).replace(/V.*/, ''), { c: 'foam', w: 1.2 })], { clip: [0, 0, w, h, w / 2], tint: 1 }),
    way('turn', x - long / 2 - .8, h / 2 - 5, s.up, 'ink'), say('level', x + 4.7, h / 2 + 2, level, z, 600, 'ink'), say('time', x, h / 2 + 15.2, bare(s.next.t), 13.2, 600, 'ink'),
  ], say: `Tide ${level} metres and ${s.up ? 'rising' : 'falling'}. ${s.up ? 'High' : 'Low'} at ${at12(s.next.t)}` };
}
// The next sunrise or sunset, and how good the clouds should make it.
const sky = ([w, h], y, r, up) => { const c = up ? 'dawn' : 'dusk'; return group('sky', 0, 0, [box('air', 0, 0, w, h, 0, c), line('glow', `M0 0H${w}V${y}H0Z`, { ramp: [0, y, [[0, c], [.55, `${c}2`], [1, `${c}3`]]] }), group('sun', 0, 0, [dot('sun', w / 2, y, r, 'sun')], { clip: [0, 0, w, y, 0] }), box('sea', 0, y, w, h - y, 0, 'night')], { clip: [0, 0, w, h, w / 2], tint: 1 }); };
function sunset(m, [w, h]) {
  const e = sunny(m); if (!e) return none([w, h]); const { say } = round, high = 7.6, up = e.name === 'Sunrise', t = bare(e.t), z = 13.2, long = wide(t, z, 600);
  return { k: [sky([w, h], h * .58, w * .19, up), e.rating && stars('stars', (w - high * WIDE) / 2, 6.8, high, count(e), 'bright', 'bright'), way('way', w / 2 - long / 2 - 1.2, h - 13.6, up, 'ink', .95), say('time', w / 2 + 4.3, h - 9.4, t, z, 600, 'ink')],
    say: `${e.name} at ${at12(e.t)}${e.rating ? `, ${count(e)} out of 3 stars` : ''}` };
}
// The best thing to do, and until when, in green. Before it starts it's from when, in white. On a face of one colour, the green is yours.
function best(m, [w, h]) {
  const p = pick(m); if (!p) return none([w, h]); const d = 24, high = 7, t = p.on ? p.to : p.from;
  return { k: [disc('disc', p.a, w / 2, d / 2 + .5, d, p.n), stars('stars', (w - high * WIDE) / 2, d + 1.4, high, p.n), group('time', 0, 0, [round.into('when', w / 2, h - 7.2, far(m, p) ? shortDay(p.from) : [at12(t), bare(t)], 35, 13.2, 600, p.on ? 'go' : 'ink')], p.on && { tint: 1 })],
    say: `${nameOf(p.a)}, ${p.n} out of 3 stars. ${when(p)}` };
}

/* ---------- Wide ---------- */
// The line for right now, and its dot. It keeps clear of the ends, where the watch would cut half of it off.
const within = (x, L, R) => min(max(x, L + 4.4), R - 4.4), here = (x, y, top, foot, r = 3.6) => [line('line', `M${x} ${top}V${foot}`, { c: 'ink', w: 1.2, o: .7 }), dot('dot', x, min(y, foot - r + .8), r, 'ink', { edge: ['back', 1.6] })]; // on nothing at all it would sit on the hours
// The best thing to do, with its place in the day: how many stars it earns each half hour.
function now(m, [w, h]) {
  const p = pick(m); if (!p) return none([w, h]); const { say, into } = broad, i = p.tomorrow ? 1 : 0, list = through(m, i).map(s => ({ t: s.t, n: count(its(s.all, p.a)) })), d = 38, x = d + 8, foot = h - 13.8, tall = 17, step = w / list.length, high = 12.6, long = high * WIDE;
  const px = t => (t - list[0].t) / HALF * step, start = m.days[i].start;
  return { k: [
    disc('disc', p.a, d / 2, d / 2, d, p.n), into('name', x, 16.4, brief(p.a), w - x - long - 6, 18, 600, 'ink', 0), stars('stars', w - long, 3.6, high, p.n), into('when', x, 34, [when(p), when(p).replace('Tomorrow from', 'Tomorrow,')], w - x, 15, 600, p.on ? 'go' : 'soft', 0),
    [0, 1, 2, 3].flatMap(n => [true, false].map(gone => { const some = list.map((q, j) => ({ ...q, x: j * step + .5 })).filter(q => q.n === n && gone === (!i && q.t + HALF <= m.now)); // all the bars of a height are one shape
      return some.length > 0 && line(`bars ${n}${gone}`, some.map(q => bar(q.x, foot, step - 1, n ? tall * n / 3 : 1.6)).join(''), { f: n ? `bar${min(n, 2)}` : 'rule', ...(gone && { o: .35 }), ...(n && { tint: 1 }) }); })),
    !i && m.now > list[0].t && m.now < list.at(-1).t + HALF && box('now', px(m.now) - .9, foot - tall - 2.5, 1.8, tall + 2.5, .9, 'ink'), [6, 9, 12, 15, 18].map(q => say(`hour ${q}`, px(start + q * HOUR), h - 1.2, short(start + q * HOUR), 14, 500, 'soft')),
  ], say: `${nameOf(p.a)}, ${p.n} out of 3 stars. ${when(p)}` };
}
// The day's wind: solid as far as it's been measured, dotted from here, over the band you like.
function graph(m, [w, h]) {
  const late = !m.last && m.now > m.days[0].set + HOUR, d = m.days[late ? 1 : 0], [a, b] = [d.start + 5 * HOUR, d.start + 20 * HOUR], v = m.live.wind, top = 24, foot = h - 13.8, { say, into } = broad; if (!v) return none([w, h]);
  const l = trace(m, [a, b], m.measured, q => q.speed, v.speed, HOUR), got = l.fresh ? [...l.seen, ...l.here] : l.seen, most = max(0, ...[...got, ...l.next].map(q => q[1])), roof = max(20, 5 * ceil((most + .6) / 5)), x = t => (t - a) / (b - a) * w, y = q => foot - q / roof * (foot - top), P = list => list.map(([t, q]) => [x(t), y(q)]), seen = P(got), next = P(l.next), all = [...seen, ...next.slice(seen.length ? 1 : 0)];
  const n = speed(v.speed), big = wide(n, 22, 600), blow = `${unit()}${wayOf(v) ? ` ${wayOf(v)}` : ''}`, on = m.now > a && m.now < b, stop = q => +(q / roof).toFixed(4), gust = m.live.gust, from = big + 3.5 + wide(blow, 14, 600), note = m.change && !late ? change(m) : late ? 'Tomorrow' : gust == null ? '' : `Gusts ${speed(gust)}`;
  return { k: [
    say('knots', 0, 17, n, 22, 600, liked(m, v.speed) ? 'go' : 'ink', 0), say('blow', big + 3.5, 17, blow, 14, 600, 'ink', 0), note && into('note', w, 17, note, w - from - 8, 14, 600, m.change && !late ? 'warn' : 'soft', 1),
    sails(m) && box('band', 0, y(HIGH), w, y(LOW) - y(HIGH), 0, 'band', { tint: 1 }), group('lines', 0, 0, [all.length > 1 && line('under', `${curve(all)}L${all.at(-1)[0]} ${foot}L${all[0][0]} ${foot}Z`, { f: 'under' }),
    next.length > 1 && line('next', curve(next), { w: 2.6, dash: [.01, 4.6], ramp: zones(m, foot, top, stop), tint: 1 }), seen.length > 1 && line('seen', curve(seen), { c: 'ink', w: 2.2 })], { clip: [0, top - 4, w, foot - top + 5, 0] }),
    line('floor', `M0 ${foot}H${w}`, { c: 'rule', w: 1 }), [6, 9, 12, 15, 18].map(q => say(`hour ${q}`, x(d.start + q * HOUR), h - 1.2, short(d.start + q * HOUR), 14, 500, 'soft')),
    on && here(within(x(m.now), 0, w), y(v.speed), top, foot),
  ], say: `${spoken(v, m.sure)}${gust == null ? '' : `, gusts ${speed(gust)}`}${coming(m)}` };
}
// The waves today and tomorrow, because they change slowly and tomorrow may be better: solid as far as the buoy has measured them, dotted from here, with a
// green patch while they're good for a surf.
function rolls(m, [w, h]) {
  const v = m.live.wave; if (!v) return none([w, h]); const { say } = broad, { a: does, dark, n } = ride(m), start = m.kin.days[0].start, high = 11.4, long = high * WIDE, q = heave(m, [start + 3 * HOUR, start + 45 * HOUR], [0, w, 24, h - 13.8]);
  const big = wide(num(v.h, 1), 22, 600), note = n == null ? '' : dark ? 'Dawn' : nameOf(does), room = w - big - 3.5 - (note && wide(note, 14, 600) + long + 12.5), ways = [swell(v), swell(v, 45), swell({ period: v.period })].map(s => `m ${s}`.trim()), more = ways.find(s => wide(s, 14, 600) <= room) ?? 'm'; // E for ESE, if that makes room
  return { k: [
    say('high', 0, 17, num(v.h, 1), 22, 600, 'ink', 0), say('more', big + 3.5, 17, more, 14, 600, 'ink', 0), n != null && [say('note', w - long - 4.5, 17, note, 14, 600, 'soft', 1), stars('stars', w - long, 17 - high + 1, high, n)], q.k,
  ], say: `${rolling(v, m.wet)}${surfing(m)}` };
}
// The graph itself, of any size, from `a` to `b` in the two days there's a forecast for, with its hours in words `z` tall. The green patches start from now: there's no use knowing when it was good.
export function heave(m, [a, b], [L, R, top, foot], { dash = 4.6, w = [2.6, 2.2], r = 3.6, z = SMALL.wide, say = broad.say } = {}) {
  const v = m.live.wave, { a: does, dark, n } = ride(m), l = trace(m, [a, b], m.felt, h => h.wave ?? h.h, v.h, ROLLS), got = l.fresh ? [...l.seen, ...l.here] : l.seen, roof = max(1.2, ...[...got, ...l.next].map(q => q[1] * 1.12)), x = t => L + (t - a) / (b - a) * (R - L), y = q => foot - q / roof * (foot - top), P = list => list.map(([t, q]) => [x(t), y(q)]);
  const past = P(got), seen = past.length > 1 && past.at(-1)[0] - past[0][0] > 3 ? past : [], next = P(l.next), all = [...seen, ...next.slice(seen.length ? 1 : 0)], [one, two] = m.kin.days.map(d => d.start), fine = []; // a speck of measured line at the edge says nothing
  const day = shortDay(two), hours = [6, 12, 18, 30, 36, 42].map(t => [t, x(one + t * HOUR), short(one + t * HOUR)]).filter(([, at, s]) => Math.abs(at - x(two)) > (wide(day, z, 600) + wide(s, z, 500)) / 2 + 3.4); // one that would run into the day's name makes way for it
  for (const s of does && next.length > 1 ? [0, 1].flatMap(i => through(m.kin, i)) : []) if (s.t + HALF > m.now && (s.t <= m.now && !dark ? n : count(its(s.all, does))) > 1) { const from = max(s.t, m.now), to = s.t + HALF; if (fine.at(-1)?.[1] === from) fine.at(-1)[1] = to; else fine.push([from, to]); } // both days are only rated once, for all the moments. Right now goes by its stars
  return { k: [group('lines', 0, 0, [
    all.length > 1 && line('under', `${curve(all)}L${all.at(-1)[0]} ${foot}L${all[0][0]} ${foot}Z`, { f: 'under2', tint: 1 }), fine.map(([from, to], i) => box(`fine${i ? ` ${i}` : ''}`, x(from), top, x(to) - x(from), foot - top, 0, 'band', { tint: 1 })),
    next.length > 1 && line('next', curve(next), { c: 'foam', w: w[0], dash: [.01, dash], tint: 1 }), seen.length > 1 && line('seen', curve(seen), { c: 'ink', w: w[1] })], { clip: [L, top - 4, R - L, foot - top + 5, 0] }),
    line('floor', `M${L} ${foot}H${R}M${x(two)} ${foot}V${top}`, { c: 'rule', w: 1 }), hours.map(([t, at, s]) => say(`hour ${t}`, at, foot + .9 * z, s, z, 500, 'soft')), say('day', x(two), foot + .9 * z, day, z, 600, 'ink'),
    m.now > a && m.now < b && here(within(x(m.now), L, R), y(v.h), top, foot, r)] };
}
// The tide through the day, with where it is now.
const drawn = new WeakMap(); // each day's, which is the same all day
export function flow(m, [L, top, R, foot], { from = 0, to = 24, floor: low = foot, least = .15 } = {}) {
  const day = m.days[0], key = [day.start, L, top, R, foot].join(' '); if (!drawn.has(m.kin)) drawn.set(m.kin, new Map()); const had = drawn.get(m.kin); if (had.has(key)) return had.get(key);
  const [a, b] = [day.start + from * HOUR, day.start + to * HOUR], list = []; for (let t = a; t <= b; t += HALF) { const v = m.f.at(t).tide; if (v != null) list.push([t, v]); }
  if (list.length < 2) return null; const high = max(...list.map(q => q[1])), base = min(0, ...list.map(q => q[1])) - least, x = t => L + (t - a) / (b - a) * (R - L), y = v => foot - (v - base) / (high - base) * (foot - top), path = curve(list.map(([t, v]) => [x(t), y(v)]));
  const it = { x, y, a, b, k: [line('fill', `${path}L${x(list.at(-1)[0])} ${low}L${x(list[0][0])} ${low}Z`, { f: 'sea', tint: 1 }), line('top', path, { c: 'foam', w: 1.6, tint: 1 })] }; had.set(key, it); return it;
}
function tides(m, [w, h]) {
  const s = tideAt(m), q = s && flow(m, [0, 27, w, h - 13.8]); if (!q) return none([w, h]); const { say } = broad, level = num(s.v, 1), big = wide(level, 22, 600), at = `${s.up ? 'High' : 'Low'} ${at12(s.next.t)}`, on = x => x >= 0 && x <= w;
  return { k: [
    say('level', 0, 17, level, 22, 600, 'ink', 0), say('unit', big + 3.5, 17, 'm', 14, 600, 'ink', 0), say('at', w, 17, at, 14, 600, 'soft', 1), way('way', w - wide(at, 14, 600) - 10, 12.4, s.up, 'up', 1.25), q.k,
    here(within(q.x(m.now), 0, w), q.y(s.v), 24, h - 13.8), [3, 6, 9, 12, 15, 18, 21].filter(n => on(q.x(m.days[0].start + n * HOUR))).map(n => say(`hour ${n}`, q.x(m.days[0].start + n * HOUR), h - 1.2, short(m.days[0].start + n * HOUR), 14, 500, 'soft')),
  ], say: `Tide ${level} metres and ${s.up ? 'rising' : 'falling'}. ${s.up ? 'High' : 'Low'} at ${at12(s.next.t)}` };
}
// The next sunrise or sunset: when, how good, why, and when the light turns gold.
function golden(m, [w, h]) {
  const e = sunny(m); if (!e) return none([w, h]); const { say, into } = broad, d = 54, x = d + 9, high = 12.6, gold = e.third?.label === 'Golden hour' ? e.third.head : '', y = gold ? [17, 36, 60, 77] : [27, 47];
  return { k: [group('pic', 0, e.rating ? 1 : (h - d) / 2, [sky([d, d], d * .6, d * .2, e.name === 'Sunrise')]), e.rating && stars('stars', (d - high * WIDE) / 2, d + 8, high, count(e)), into('name', x, y[0], `${e.name} ${at12(e.t)}`, w - x, 17, 600, 'ink', 0), into('why', x, y[1], e.rating ? skyOf(e) : 'No cloud forecast', w - x, 14, 500, 'soft', 0),
    gold && [say('gold', x, y[2], 'Golden hour', 14, 600, 'sun', 0), into('when', x, y[3], gold, w - x, 15, 600, 'ink', 0)]].flat(), say: `${sunset(m, SIZES.circle).say}${gold ? `. Golden hour ${gold}` : ''}` };
}
// The lot, in three lines: the wind, the tide, and the best thing to do.
function all(m, [w, h]) {
  const { say, into } = broad, v = m.live.wind, s = tideAt(m), p = pick(m); if (!v && !s && !p) return none([w, h]); const x = 27, z = 17, line1 = v && blowing(v), gust = m.live.gust, high = 11.5, long = high * WIDE, rows = [17.5, 45.5, 73.5];
  const right = (id, y, text, from, f = 'soft') => { const it = [text].flat().find(t => t && w - x - from > wide(t, 14, 600) + 6); return it && say(id, w, y, it, 14, 600, f, 1); }, low = s && `${s.up ? 'High' : 'Low'} ${at12(s.next.t)}`, does = p && brief(p.a);
  return { k: [
    !v ? [dot('still', 10, rows[0] - 6, 3, 'soft'), say('wind', x, rows[0], 'No wind forecast', z, 600, 'soft', 0)] : [wayOf(v) ? arrow('way', 10, rows[0] - 6, v.dir, 'wind', 1, { tint: 1 }) : dot('still', 10, rows[0] - 6, 3, 'wind'), say('wind', x, rows[0], line1, z, 600, liked(m, v.speed) ? 'go' : 'ink', 0), m.change ? right('gust', rows[0], change(m), wide(line1, z, 600), 'warn') : right('gust', rows[0], gust == null ? '' : `Gusts ${speed(gust)}`, wide(line1, z, 600))],
    s && [way('turn', 10, rows[1] - 5.4, s.up, 'up', 2), say('tide', x, rows[1], low, z, 600, 'ink', 0), right('level', rows[1], `${num(s.v, 1)} m`, wide(low, z, 600))],
    p && [disc('disc', p.a, 10, rows[2] - 5.8, 21, p.n), stars('stars', w - long, rows[2] - 11, high, p.n), into('best', x, rows[2], p.on ? `${does} to ${short(p.to)}` : [`${does} ${starts(m, p)}`, `${does} ${far(m, p) ? shortDay(p.from) : bare(p.from)}`], w - x - long - 6, z, 600, p.on ? 'go' : 'ink', 0)],
  ], say: [v ? `${spoken(v, m.sure)}${coming(m)}` : 'No wind forecast', s && `Tide ${num(s.v, 1)} metres, ${low}`, p && `${does}, ${p.n} out of 3 stars. ${when(p)}`].filter(Boolean).join('. ') };
}

const rated = n => '★'.repeat(n) + '☆'.repeat(3 - n); // where there's only room for letters
/* ---------- Corners ---------- */
// The watch bends a corner's label round the edge of its face, in its own type.
const corner = {
  wind: (m, size) => { const v = m.live.wind, g = m.live.gust; return { ...dial(m, size, { big: 18, thick: 2.8, from: false }), label: !v ? 'No forecast' : m.change ? `Southerly ${at12(m.change.by)}` : calm(v) || `${wayOf(v) || 'Light'}${g == null ? '' : ` gusts ${speed(g)}`}` }; },
  waves: (m, size) => { const v = m.live.wave; return { ...roll(m, size, { big: 15, thick: 2.8, words: false }), label: v ? swell(v).replace(' s ', ' s from the ') || 'Waves' : 'No forecast' }; },
  tide: (m, size) => { const [w, h] = size, s = tideAt(m), d = tide(m, size); return s ? { ...d, k: [d.k[0], round.say('level', w / 2, h / 2 + 6, num(s.v, 1), 17, 600, 'ink')], label: `${s.up ? 'High' : 'Low'} ${at12(s.next.t)}` } : { ...d, label: 'No tide' }; },
  sun: (m, size) => { const [w, h] = size, e = sunny(m); return e ? { k: [sky(size, h * .6, w * .2, e.name === 'Sunrise'), e.rating && stars('stars', (w - 6.4 * WIDE) / 2, h * .68, 6.4, count(e), 'bright', 'bright')], say: sunset(m, SIZES.circle).say, label: `${e.name} ${bare(e.t)}` } : { ...none(size), label: 'No forecast' }; },
  best: (m, size) => { const p = pick(m); return p ? { k: [disc('disc', p.a, size[0] / 2, size[1] / 2, size[0], p.n)], say: best(m, SIZES.circle).say, label: `${rated(p.n)} ${p.on ? `to ${at12(p.to)}` : starts(m, p)}` } : { ...none(size), label: 'No forecast' }; },
};
/* ---------- One line of words ---------- */
const inline = {
  wind: m => { const v = m.live.wind, s = tideAt(m); return [v && blowing(v), v && m.change ? `Southerly ${at12(m.change.by)}` : s && `${s.up ? 'High' : 'Low'} ${at12(s.next.t)}`].filter(Boolean).join(' · '); },
  waves: m => { const v = m.live.wave, { a, dark, n } = v ? ride(m) : {}; return v ? [`${num(v.h, 1)} m ${swell(v)}`, n != null && `${dark ? 'Dawn' : nameOf(a)} ${rated(n)}`].filter(Boolean).join(' · ') : ''; },
  tide: m => { const s = tideAt(m); return s ? `${s.up ? 'High' : 'Low'} ${at12(s.next.t)} · ${num(s.v, 1)} m` : ''; },
  sun: m => { const e = sunny(m); return e ? `${e.name} ${at12(e.t)}${e.rating ? ` ${rated(count(e))}` : ''}` : ''; },
  best: m => { const p = pick(m); return p ? `${brief(p.a)} ${rated(p.n)} ${p.on ? `to ${at12(p.to)}` : starts(m, p)}` : ''; },
};

// Every complication there is: what it's about, then its shape.
export const FACES = { wind: { circle: dial, corner: corner.wind, wide: graph, inline: inline.wind }, waves: { circle: roll, corner: corner.waves, wide: rolls, inline: inline.waves }, tide: { circle: tide, corner: corner.tide, wide: tides, inline: inline.tide }, best: { circle: best, corner: corner.best, wide: now, inline: inline.best }, sun: { circle: sunset, corner: corner.sun, wide: golden, inline: inline.sun }, all: { wide: all } };
// When each is drawn for. The next few hours matter most, so they have a picture every quarter hour. If the next update's late, or never comes, the watch still shows what's most likely, never an old number.
const STEPS = { wind: [[3, 15], [12, 30], [48, 60]], waves: [[12, 30], [48, 60]], tide: [[18, 15], [48, 30]], best: [[48, 30]], all: [[3, 15], [48, 30]] }; // how many hours from now, and the minutes between them
// And there's one for each minute that something stops being true: the last reading gets too old, so the ring can't be solid any more, the tide turns, or the light goes.
export function times(kind, start, m) {
  const end = m.kin.t0 + 2 * DAY; if (kind === 'sun') return apart(start, end, suns(m).map(e => e.t + LATE));
  const over = (list, lasts) => list?.length ? [list.at(-1).t + lasts] : [], turns = m.tide?.turns.map(e => e.t) ?? [], light = m.kin.days.flatMap(d => [ceil(d.first), ceil(d.set) + 1]), rest = []; let t = start;
  for (const [hours, minutes] of STEPS[kind] ?? STEPS.wind) for (const step = 60 * minutes, stop = start + hours * HOUR; ;) { const n = (floor(t / step) + 1) * step; if (n > stop) break; rest.push(t = n); }
  return apart(start, end, ...{ tide: [[], turns], best: [[], light], waves: [over(m.felt, ROLLS), light] }[kind] ?? [over(m.measured, LASTS), [...turns, ...light]], rest);
}
// The watch wants five minutes between pictures. These come with the ones that matter most first. Those are on time, and any others that are too close give way or wait.
function apart(start, end, ...lists) {
  const all = [{ t: start, n: -1 }];
  for (const e of lists.flatMap((list, n) => list.map(t => ({ t, n }))).filter(e => e.t > start && e.t < end - GAP).sort((a, b) => a.t - b.t || b.n - a.n)) { while (all.at(-1).n > e.n && e.t - all.at(-1).t < GAP) all.pop(); all.push({ ...e, t: max(e.t, all.at(-1).t + GAP) }); }
  return all.map(e => e.t);
}
// The colour behind a wide one, where it's a card in the watch's own pile of them: `good` while it's good right now, two stars or more, and `swing` with a southerly on
// its way. Otherwise it's plain, or the colour of water, or of the sky.
export const mood = {
  wind: m => { if (m.change) return 'swing'; const { all, dark } = ratedAt(m); return sails(m) && !dark && count(its(all, 'sail')) > 1 ? 'good' : ''; },
  waves: m => { const { dark, n } = ride(m); return !dark && n > 1 ? 'good' : ''; },
  best: m => pick(m)?.on ? 'good' : '',
  all: m => m.change ? 'swing' : mood.best(m),
};
const PLAIN = { waves: 'deep', tide: 'deep', sun: 'evening' }, card = (kind, m) => mood[kind]?.(m) || (kind === 'sun' && sunny(m)?.name === 'Sunrise' ? 'morning' : PLAIN[kind] ?? 'slate');
// A circle has its corner's label too, for the one face that bends words round it.
export function face(kind, shape, m) {
  if (shape === 'inline') { const say = FACES[kind].inline(m); return say ? { say, k: [] } : blank(shape); }
  return { ...FACES[kind][shape](m, SIZES[shape]), ...(shape === 'circle' && { label: corner[kind](m, SIZES.corner).label }), ...(shape === 'wide' && { behind: card(kind, m) }) };
}
