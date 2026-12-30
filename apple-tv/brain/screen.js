// Lays out the whole screen, 1920 by 1080 points, as drawing instructions. Each part is worked out only when something in it changes.
import { reading, asHour, nearest, SOON } from '../../wallyweather/local.js';
import { sunHeight, moonAt } from '../../wallyweather/model.js';
import { rate, rank, lasting, SAIL_RANGE } from '../../wallyweather/rules.js';
import { atOnce, whyNot, uvBand, outing, trip } from '../../wallyweather/words.js';
import { timesOn } from '../../wallyweather/names.js';
import { weatherIcon, skyName, waveIcon, horizonIcon, moonFace } from '../../wallyweather/icons.js';
import { orbs } from '../../wallyweather/sky.js';
import { HOUR, DAY, at12, clock, fullDate, span, compass, num, speed, midnight, weekday } from '../../wallyweather/format.js';
import { group, box, dot, line, act, words, wide, fit, icon, curve, faint } from './scene.js';
import { sea, rose, beaches, pin, TONE } from './map.js';
import * as likes from './likes.js';
import * as radar from './radar.js';

const INK = '#ffffff', SOFT = '#a9c3d2', PALE = '#cfe4ef', GO = '#35d3a0', DARK = '#0a2233', WIND = '#ff8a4a', L_WIND = '#ff7f3c', L_GO = '#2fc796', LAKE = '#5fe9d6', GOLD = '#ffcf6b';
const LEFT = 736, WIDE = 1104, TALL = 1080, HALO = [faint('#041e34', .82), 7];
const ACTIVITIES = ['surf', 'swim', 'paddle', 'sail', 'bank', 'pool'], onNow = m => ACTIVITIES.filter(k => m.acts.includes(k)); // in the order they show, and the ones that are on
const [LOW, HIGH] = [SAIL_RANGE[0] - .5, SAIL_RANGE[1] + .5]; // the wind you like, as it rounds
export const UV = { low: ['#2e8534', '#ffffff'], mid: ['#f5c400', '#2f2500'], high: ['#f7821b', '#331700'], very: ['#dc2f38', '#ffffff'], extreme: ['#8f45c9', '#ffffff'] };

// Finds words the spot that hides the least. Boxes are [left, top, right, bottom].
const over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const least = (list, taken, room = [0, -Infinity, WIDE, Infinity], touch = 0) => list.map((c, i) => { const [l, t, r, b] = c.box; return { ...c, cost: (c.cost ?? 0) + i * .01 + taken.reduce((s, q) => { const o = over(c.box, q); return o ? s + touch + o / 30 : s; }, 0) + 50 * (Math.max(0, room[0] - l) + Math.max(0, r - room[2]) + Math.max(0, room[1] - t) + Math.max(0, b - room[3])) }; }).reduce((a, b) => b.cost < a.cost ? b : a);
const spot = (x, y, w, z, a, more) => ({ x, y, a, box: [x - w * a, y - .78 * z, x + w * (1 - a), y + .22 * z], ...more });
// Finds several their spots: each takes its best in turn, three times over, so the first can make room for the last.
const settle = (items, taken, room, touch) => { const at = []; for (let n = 0; n < 3; n++) items.forEach((spots, i) => { at[i] = least(spots, [...taken, ...at.filter((_, j) => j !== i).map(q => q.box)], room, touch); }); return at; };

/* ---------- What to show ---------- */
// What's best right now: the highest rating, then whatever comes less often. A great pool swim is there most afternoons, so it ranks as a good one.
const STARS = { Great: 3, Good: 2, Fair: 1 }, worth = p => 9 * Math.min(STARS[p?.rating] ?? 0, p?.activity === 'pool' ? 2 : 3) + rank(p);
// `s` is where the remote is: the day (0 or 1), the time picked on the graph (or null for now), the part of the screen it's on, and whether it has been left alone.
export function look(m, s) {
  const d = m.days[s.day], live = s.t == null, dark = m.now < m.days[0].first ? m.days[0].rise : m.now > m.days[0].set ? m.days[1].rise : null, best = s.day === 1 && live;
  const t = s.t ?? m.now, r = reading(m, s.t), when = s.t ?? dark ?? m.now, on = m.days.findLast(q => when >= q.start) ?? d;
  const acts = onNow(m), rates = best ? m.plans[1] : rate(asHour(reading(m, s.t ?? dark)), on, m.beaches, m.off), its = k => rates.find(p => p.activity === k), plan = m.plans[s.day].map(p => p.over ? p.later : p).filter(p => p && !p.none);
  const today = live && !dark && !s.day, run = k => today && lasting(its(k), m.now, d, m.f.at, m.plans[0]), gone = p => live && its(s.on)?.rating === 'Poor' && p.from <= m.now;
  // The remote rests on the best card. The graph marks the best thing still to come that day or, once that's begun, the best thing right now.
  const pick = plan.find(p => p.pick), begun = today && pick?.from <= m.now, first = acts.map(its).reduce((a, b) => a && worth(a) >= worth(b) ? a : b, null);
  const own = today && first && (!pick || begun && pick.activity !== first.activity) && run(first.activity), top = begun && !own ? its(pick.activity) : first;
  // For the activity the remote is on, it marks how long it stays good or, if it isn't, its next chance.
  const slot = s.rest || !acts.includes(s.on) ? own || pick : run(s.on) || plan.find(p => p.activity === s.on && !gone(p));
  return { d, live, dark, best, t, r, when, on, acts, rates, top, slot, x: q => (q - d.start) / DAY * WIDE };
}

/* ---------- Top left: the time ---------- */
const timePart = (m, v) => group('time', 80, 0, [
  words('clock', 0, 144.4, v.live ? clock(v.t) : at12(v.t), 104, { w: 600, face: 'semi', track: -.02 }),
  words('date', 0, 194.4, v.live ? fullDate(v.t) : `${midnight(v.t) === m.t0 ? 'Today' : 'Tomorrow'}, ${v.t < m.now ? 'earlier' : 'forecast'}`, 32),
]);

/* ---------- Top right: what the rest of the screen shows, and the weather ---------- */
const GLYPH = { // for the last two: a radar's sweep, and a pair of switches
  radar: [['M-18 0a18 18 0 1 1 36 0a18 18 0 1 1-36 0M0 0L12.7-12.7M7.4 3a8 8 0 1 1-4.2-10.3']],
  likes: [['M-11-16.5H11a7 7 0 0 1 0 14H-11a7 7 0 0 1 0-14ZM-11 2.5H11a7 7 0 0 1 0 14H-11a7 7 0 0 1 0-14Z'], ['M8-9.5a3 3 0 1 1 6 0a3 3 0 1 1-6 0M-14 9.5a3 3 0 1 1 6 0a3 3 0 1 1-6 0', 1]],
};
const TABS = [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['radar', 'Rain radar'], ['likes', 'Activities and beaches']];
export function tabs() { let x = 0; return TABS.map(([id, name]) => { const w = GLYPH[id] ? 66 : wide(name, 38, 600) + 54, at = x; x += w + (id === 'tomorrow' ? 14 : 4); return { id, name, x: at, w }; }); }
const glyph = (id, k, c, more) => group(k, 0, 0, GLYPH[id].map(([d, full], i) => line(`${i}`, d, full ? { f: c, c, w: 1 } : { c, w: 3.4 })), { s: .92, ...more });
const headPart = (m, s, v) => {
  const w = v.d.words, wait = w.max == null, tomorrow = v.best, said = v.r.h.code, code = tomorrow ? w.code : v.live && m.wet.here && !(said >= 51) ? 61 : said, temp = tomorrow ? w.max : v.r.temp, rain = w.rain == null ? null : `${Math.round(w.rain * 20) * 5}%`; // rain on the radar comes before the forecast
  const one = code == null ? '' : skyName(code), two = wait ? '' : tomorrow ? `Low ${num(w.min)}°, rain ${rain}` : `Top ${num(w.max)}°, rain ${rain}`;
  const right = WIDE - Math.max(wide(one, 31), wide(two, 31)), deg = temp == null ? '' : `${num(temp)}°`, big = wide(deg, 88, 600, 'semi') - .02 * 88 * deg.length, x = right - 16 - big, chosen = s.view ?? (s.day ? 'tomorrow' : 'today');
  return group('head', LEFT, 0, [
    tabs().map(({ id, name, x, w }) => { const dim = chosen === id ? INK : SOFT; return group(name, x + w / 2, 97, [
      box('plate', -w / 2, -33, w, 66, 33, '#ffffff26', { o: chosen === id ? 1 : 0 }), box('white', -w / 2, -33, w, 66, 33, '#f5f9fa', { o: 0, lit: { o: 1 }, on: id, shade: [faint('#000812', .45), 16, 34] }),
      ...(GLYPH[id] ? [glyph(id, 'dim', dim, { on: id, lit: { o: 0 } }), glyph(id, 'dark', DARK, { o: 0, on: id, lit: { o: 1 } })]
        : [words('dim', 0, 15.2, name, 38, { w: 600, a: .5, f: dim, lit: { o: 0 }, on: id }), words('dark', 0, 15.2, name, 38, { w: 600, a: .5, f: DARK, o: 0, lit: { o: 1 }, on: id })]),
    ], { on: id, lit: { s: 1.08 }, say: id === 'radar' && m.wet.short ? `${name}. ${m.wet.short}` : name }); }),
    code != null && icon(`sky ${code} ${sunHeight(v.t) > -1 || tomorrow}`, weatherIcon(code, tomorrow ? !w.night : sunHeight(v.t) > -1), x - 16 - 80, 57, 80),
    deg && words('temp', x, 132.2, deg, 88, { w: 600, face: 'semi', track: -.02 }),
    one && words('sky', right, 91.6, one, 31), two && words('range', right, 127.2, two, 31),
  ]);
};

/* ---------- The activities ---------- */
export const timeOf = (p, now) => p.from <= now ? `Now to ${at12(p.to)}` : span(p.from, p.to);
const southerly = m => m.change && `Southerly coming, usually here by ${at12(m.change.t + SOON)}`;
// Across from the title goes whatever is worth knowing: for right now, the rain and any southerly on its way, then trouble with the feeds. As much as there's room for.
const titlePart = (m, v, trouble) => {
  const title = !v.acts.length ? 'Every activity is off' : v.best ? 'Best times tomorrow' : !v.live ? `At ${at12(v.t)}${v.t >= m.t0 + DAY ? ' tomorrow' : ''}` : v.dark ? `At sunrise, ${at12(v.dark)}` : 'Right now', now = v.live && v.d.start === m.t0, room = WIDE - 44 - wide(title, 29, 600);
  const note = [now && m.wet.short, now && southerly(m), trouble].filter(Boolean).reduce((all, next) => { const both = all ? `${all}. ${next}` : next; return all && wide(both, 26) > room ? all : both; }, '');
  return group('title', LEFT + 4, 0, [words('when', 0, 181.6, title, 29, { w: 600, f: SOFT }), note && words('note', WIDE - 4, 181.6, note, 26, { a: 1, f: '#ffd27d', ...fit(note, room, 26) })]);
};
export const place = p => { const [, , where] = outing(p); return p.activity === 'paddle' ? `to ${where}` : where; };
const cap = s => s[0].toUpperCase() + s.slice(1);
// The place, or the reason, in a few words.
export const saying = (m, v, p) => p.none ? whyNot(p, null, true) : v.best ? timeOf(p, m.now) : p.rating === 'Poor' || /bank|pool/.test(p.activity) ? atOnce(p, v.on, m.tide?.turns, true) : cap(place(p));
// Rows of up to three share the width, and fewer rows leave more of it for the wind.
const cardAt = (n, i) => { const top = n > 3 ? Math.ceil(n / 2) : n, row = +(i >= top), across = row ? n - top : top, w = (WIDE - 24 * (Math.max(across, 2) - 1)) / Math.max(across, 2); return { x: LEFT + (i - row * top) * (w + 24), y: 196 + row * 112, w, h: 98 }; };
const cardsPart = (m, v) => group('cards', 0, 0, v.acts.map((k, i) => {
  const c = cardAt(v.acts.length, i), p = v.rates.find(q => q.activity === k) ?? { activity: k, none: true }, lost = p.none && !p.steps?.length, tone = lost ? 'none' : p.rating.toLowerCase(), good = tone === 'great' || tone === 'good', x = -c.w / 2, y = -c.h / 2;
  const [name] = outing(p), text = x + 110, end = -x - 24, rated = lost ? 0 : wide(p.rating, 28, 600) + 14, few = lost ? m.waiting ? 'Loading…' : 'Not available' : saying(m, v, p);
  const more = lost || c.w < 400 ? few : v.best && !p.none ? `${few}, ${place(p)}` : p.none ? few : `${cap(place(p))}: ${atOnce(p, v.on, m.tide?.turns).replace(/^[A-Z](?=[a-z])/, l => l.toLowerCase())}`, why = wide(more, 26) > end - text ? few : more; // a wide card has room for the place and the reason
  const face = (id, ink, rate, soft, more) => group(id, 0, 0, [
    words('name', text, y + 43, name, 34, { w: 600, f: ink, ...fit(name, end - text - rated, 34, 600) }), !lost && words('rate', end, y + 43, p.rating, 28, { w: 600, a: 1, f: rate }), words('why', text, y + 77, why, 26, { f: soft, ...fit(why, end - text, 26) }),
  ], more);
  return group(k, c.x + c.w / 2, c.y + c.h / 2, [
    box('plate', x, y, c.w, c.h, 26, '#ffffff13'), box('white', x, y, c.w, c.h, 26, '#f5f9fa', { o: 0, on: k, lit: { o: 1 }, shade: [faint('#000812', .6), 22, 44] }),
    dot('disc', x + 56, 0, 36, TONE[tone]), good && dot('deep', x + 56, 0, 36, '#08775b', { o: 0, on: k, lit: { o: 1 } }), act('act', k, x + 56, 0, 72),
    face('dim', INK, good ? GO : SOFT, SOFT, { on: k, lit: { o: 0 } }), face('lit', DARK, good ? '#08775b' : '#3f5a69', '#3f5a69', { o: 0, on: k, lit: { o: 1 } }),
  ], { on: k, lit: { s: c.w > 400 ? 1.04 : 1.07 } });
}));

/* ---------- UV, waves and the sun ---------- */
const factsPart = (m, v) => {
  const { h, wave } = v.r, d = v.d, y = NUMBERS - 90, foot = y + 12.4, list = [], uv = v.best ? d.words.uv : h.uv, up = sunHeight(v.t) > -4;
  const rise = v.best || v.t < d.rise ? ['sunrise', 'Sunrise', d.rise] : v.t < d.set ? ['sunset', 'Sunset', d.set] : ['sunrise', 'Sunrise', m.days[1].start > v.t ? m.days[1].rise : m.next.rise];
  if (uv != null && (up || v.best)) { const n = Math.max(0, Math.round(uv)), band = uvBand(n), [back, ink] = UV[band.key]; list.push({ w: 60 + wide(`${band.name} UV`, 31), draw: x => [dot('uv', x + 23, y, 23, back), words('uv n', x + 23, foot, String(n), n > 9 ? 28 : 31, { w: 600, a: .5, f: ink }), words('uv name', x + 60, foot, `${band.name} UV`, 31)] }); }
  else if (!up) { const [name, at] = [['Moonrise', d.moon.rise], ['Moonset', d.moon.set], ['Moonrise', m.days[1].moon.rise], ['Moonset', m.days[1].moon.set]].filter(q => q[1] > v.t).sort((a, b) => a[1] - b[1])[0] ?? ['Moonrise', d.moon.rise], say = `${name} ${at12(at)}`; list.push({ w: 60 + wide(say, 31), draw: x => [icon(`moon ${name}`, horizonIcon(name.toLowerCase(), moonAt(at).age), x, y - 23, 46), words('moon', x + 60, foot, say, 31)] }); }
  const high = v.best ? d.wave : wave?.h, tail = v.best ? '' : [wave?.period != null && `${num(wave.period)} s`, compass(wave?.dir)].filter(Boolean).join(' ');
  if (high != null) { const say = `${num(high, 1)} m waves`, w = wide(say, 31); list.push({ w: 60 + w + (tail ? 14 + wide(tail, 31) : 0), draw: x => [icon('waves', waveIcon(), x, y - 23, 46), words('high', x + 60, foot, say, 31), tail && words('tail', x + 74 + w, foot, tail, 31, { f: SOFT })] }); }
  const say = `${rise[1]} ${at12(rise[2])}`; list.push({ w: 60 + wide(say, 31), draw: x => [icon(`sun ${rise[0]}`, horizonIcon(rise[0]), x, y - 23, 46), words('sun', x + 60, foot, say, 31)] });
  const gap = list.length > 1 ? (WIDE - 4 - list.reduce((s, q) => s + q.w, 0)) / (list.length - 1) : 0; let x = 0;
  return group('facts', LEFT + 4, 0, list.map(q => { const at = x; x += q.w + gap; return q.draw(at); }));
};

/* ---------- The wind ---------- */
const BASE = 804, MARKS = [3, 6, 9, 12, 15, 18, 21];
let NUMBERS = 544, ROOF = 570; // they rise when there are fewer cards
const settleIn = cards => { NUMBERS = cards > 3 ? 544 : cards ? 432 : 334; ROOF = NUMBERS + 26; };
function windLine(m, d) { // measured up to now, then the forecast
  const v = m.live.wind?.speed, today = d.start === m.t0, a = d.start, b = a + DAY, said = m.f.hours.filter(h => h.speed != null && h.t >= a - HOUR && h.t <= b + HOUR);
  if (!today) return { seen: [], next: said.map(h => [h.t, h.speed]) };
  const seen = (m.airport ?? []).filter(o => o.t >= a - 1800 && o.t <= m.now).map(o => [o.t, o.speed]), here = v == null ? [] : [[m.now, v]], last = seen.at(-1)?.[0] ?? -Infinity, fresh = m.now - last < 1.6 * HOUR; // if the airport goes quiet, the forecast fills in
  return { seen: seen.length ? [...seen, ...(fresh ? here : [])] : [], next: [...(fresh ? [] : [...seen.slice(-1), ...said.filter(h => h.t > last + 600 && h.t < m.now - 600).map(h => [h.t, h.speed])]), ...here, ...said.filter(h => h.t > m.now + 600).map(h => [h.t, h.speed])] };
}
const walls = at => Array.from({ length: WIDE / 8 }, (_, i) => { const [p, q] = [at(i * 8), at(i * 8 + 8)]; return [i * 8, Math.min(p, q) - 6, i * 8 + 8, Math.max(p, q) + 6]; }); // where a line runs, for words to keep off
export function windShape(m, d) {
  const l = windLine(m, d), out = d.start === m.t0 ? (m.cape ?? []).filter(o => o.t >= d.start - HOUR && o.t <= m.now) : [], most = Math.max(0, ...[...l.seen, ...l.next].map(q => q[1]), ...out.map(o => o.speed)), roof = Math.max(20, 5 * Math.ceil((most + .8) / 5));
  const x = t => (t - d.start) / DAY * WIDE, y = v => BASE - v / roof * (BASE - ROOF), P = list => list.filter(q => q[0] <= d.start + DAY + HOUR).map(([t, v]) => [x(t), y(v)]), seen = P(l.seen), next = P(l.next), all = !seen.length ? next : next.length ? [...seen, ...next.slice(1)] : seen;
  const at = px => { for (let i = 1; i < all.length; i++) if (px <= all[i][0]) { const [a, b] = [all[i - 1], all[i]]; return a[1] + (b[1] - a[1]) * (px - a[0]) / (b[0] - a[0] || 1); } return all.at(-1)?.[1] ?? BASE; };
  return { x, y, roof, seen, next, all, at, walls: walls(at), cape: out.map(o => ({ ...o, x: x(o.t), y: y(o.speed) })) };
}
const windPart = (m, v, c) => {
  const { d, slot } = v, { x, y, roof, seen, next, all, cape } = c, stop = q => +(q / roof).toFixed(4), today = d.start === m.t0, out = [], inside = q => q >= LOW && q <= HIGH;
  out.push(box('band', 0, y(HIGH), WIDE, y(LOW) - y(HIGH), 8, faint(L_GO, .15)));
  MARKS.forEach(h => out.push(line(`rule ${h}`, `M${x(d.start + h * HOUR)} ${ROOF - 6}V${BASE}`, { c: '#ffffff2b', w: 1.6 })));
  if (slot) out.push(group('slot', 0, 0, [box('span', x(Math.max(slot.from, d.start)), y(HIGH), x(slot.to) - x(slot.from), BASE - y(HIGH), 0, faint(L_GO, .2))]));
  if (all.length) out.push(group('lines', 0, 0, [
    line('fill', `${curve(all)}L${all.at(-1)[0]} ${BASE}L${all[0][0]} ${BASE}Z`, { ramp: [BASE, ROOF, [[0, faint(L_WIND, .03)], [stop(LOW), faint(L_WIND, .34)], [stop(LOW), faint(L_GO, .6)], [1, faint(L_GO, .6)]]] }),
    next.length > 1 && line('next', curve(next), { w: 7, ramp: [BASE, ROOF, [[0, L_WIND], [stop(LOW), L_WIND], [stop(LOW), L_GO], [stop(HIGH), L_GO], [stop(HIGH), L_WIND], [1, L_WIND]]] }),
    cape.length > 1 && line('cape', curve(cape.map(o => [o.x, o.y])), { c: '#ffffff80', w: 2.6 }), // Cape Moreton, out to sea, with an arrow every second hour
    cape.filter((o, i) => o.dir != null && (cape.length - 1 - i) % 2 === 0).map(o => group(`cape ${Math.round((o.t - d.start) / HOUR)}`, o.x, o.y, [line('arrow', 'M0-9L6.5 7.5 0 4-6.5 7.5z', { f: '#dcebf3', c: '#04263f', w: 1.6 })], { s: 1.25, r: (o.dir + 180) % 360 })),
    seen.length > 1 && line('seen', curve(seen), { c: INK, w: 5 }),
  ], { clip: [0, ROOF - 20, WIDE, BASE - ROOF + 20, 4] }));
  out.push(line('floor', `M0 ${BASE}H${WIDE}`, { c: '#ffffff66', w: 2 }));
  for (const h of MARKS) {
    const t = d.start + h * HOUR, o = today && t <= m.now && nearest(m.airport, t, 1200), q = o || m.f.hours.find(p => p.t === t), gone = t < m.now; if (q?.speed == null) continue;
    out.push(words(`n ${h}`, x(t) - 3, NUMBERS, speed(q.speed), 46, { w: 600, face: 'semi', a: 1, f: inside(q.speed) ? GO : gone ? SOFT : INK }));
    if (q.speed >= 1) out.push(group(`way ${h}`, x(t) + 22, NUMBERS - 15, [line('arrow', 'M0-9L6.5 7.5 0 4-6.5 7.5z', { f: WIND })], { s: 1.62, r: ((q.dir ?? m.f.at(t).dir ?? 0) + 180) % 360, o: gone ? .55 : 1 }));
  }
  if (slot) out.push(pin('slot pin', slot.activity, pinAt(v, c), y(HIGH) + 38, 31, slot.rating.toLowerCase()));
  return group('wind', LEFT, 0, out);
};
const pinAt = ({ d, slot }, { x }) => Math.min(Math.max((x(Math.max(slot.from, d.start)) + x(slot.to)) / 2, 40), WIDE - 40);
const pinBox = (v, c) => { if (!v.slot) return []; const at = pinAt(v, c), y = c.y(HIGH) + 38, box = [at - 41, y - 41, at + 41, y + 41]; return [box, box, box]; }; // counted three times over: words may cross the line, but not a pin
const windSay = (v, c) => { // the wind at that moment, in words beside its dot, and the places they could go
  const w = v.r.wind; if (!w || v.best) return null;
  const px = v.x(v.t), py = c.y(w.speed), g = v.r.gust, one = `${speed(w.speed)} knots`, two = g == null ? '' : `Gusts ${speed(g)}`, wd = Math.max(wide(one, 36, 600), wide(two, 28));
  const [disc] = pinBox(v, c), near = disc && disc[0] < px + 20 && disc[2] > px - 20 ? [disc[0] - 6, disc[2] + 6] : null; // the plan's pin is in the way
  const beside = (up, cost) => [spot(px - 20, py - up, wd, 36, 1, { cost }), spot(px + 20, py - up, wd, 36, 0, { cost: cost + 1.2 }), ...(near ? [spot(near[0], py - up, wd, 36, 1, { cost: cost + .6 }), spot(near[1], py - up, wd, 36, 0, { cost: cost + 1.8 })] : [])];
  return { py, one, two, spots: [...[54, 74, 100, 130, 160, 200, 45].flatMap((up, i) => beside(up, i * 1.5)), ...[-48, -70, -100, -125].flatMap((up, i) => beside(up, 9 + i))].map(q => ({ ...q, box: [q.box[0], q.y - 30, q.box[2], q.y + (two ? 42 : 8)] })) };
};
const graph = () => [4, ROOF - 14, WIDE - 4, BASE - 6];
// The words on the graph: what it shows, the plan, and at `now` where the reading goes.
const windWords = (m, v, c) => {
  const { d, slot } = v, { x, y } = c, today = d.start === m.t0, now = today && windSay({ ...v, t: m.now, r: m.live, best: false }, c), disc = pinBox(v, c), taken = [...c.walls, ...disc, ...(today ? [[x(m.now) - 14, ROOF - 26, x(m.now) + 14, BASE]] : [])];
  const name = 'Wind', long = wide(name, 29, 600), top = y(HIGH), items = [[spot(22, top + 40, long, 29, 0), spot(WIDE - 22, top + 40, long, 29, 1, { cost: 2 }), spot(22, BASE - 18, long, 29, 0, { cost: 4 }), spot(WIDE - 22, BASE - 18, long, 29, 1, { cost: 5 })]], plan = {};
  if (slot) {
    const gust = Math.max(slot.from > m.now ? 0 : m.live.gust ?? 0, ...slot.steps.filter(q => q.t > m.now).map(q => q.gust ?? 0)), one = trip(slot), two = `${timeOf(slot, m.now)}${slot.activity === 'sail' ? gust ? `, gusts ${speed(gust)}` : '' : /surf|swim/.test(slot.activity) ? `, ${slot.beach.name}` : ''}`, w = Math.max(wide(one, 33, 600), wide(two, 28));
    const mid = pinAt(v, c), l = Math.min(x(slot.from), mid - 40) - 18, r = Math.max(x(slot.to), mid + 40) + 18, nx = today ? x(m.now) : -99, heights = [top + 38, top + 60, 640, 680, 720, 740, 600, top - 56].filter(q => q <= BASE - 50 && q >= ROOF + 20);
    const sides = [ // beside its hours, its pin, the edges or the time line
      [r, 0, 0], [l, 1, 1], [mid + 58, 0, 2.5], [mid - 58, 1, 3.5], [WIDE - 12, 1, 1.5], [12, 0, 1.5], ...(nx > l - w - 20 && nx < r + w + 20 ? [[nx + 20, 0, 4], [nx - 20, 1, 4.5]] : [])];
    Object.assign(plan, { one, two }); items.push(heights.flatMap((q, i) => sides.map(([px, a, cost]) => { const at = spot(px, q, w, 33, a), away = Math.max(0, at.box[0] - r, l - at.box[2]); return { ...at, cost: cost + i * 1.5 + away / 160, box: [at.box[0] - 6, q - 28, at.box[2] + 6, q + 44] }; })));
  }
  // Cape Moreton's name goes by the end of its line. If there's no room, as before dawn, the line goes too.
  const far = c.cape.at(-1), cape = far && [['Cape Moreton ', 500], [`${speed(far.speed)} kn ${compass(far.dir)}`.trim(), 600], ...(m.now - far.t > 1.5 * HOUR ? [[` at ${at12(far.t)}`, 500]] : [])], reach = far && wide(cape, 26), nx = x(m.now);
  const none = c.all.length ? '' : m.waiting ? 'Loading the wind…' : 'Wind forecast not available right now', broad = wide(none, 31);
  if (none) items.splice(1, 0, [spot(WIDE / 2, 700, broad, 31, .5), ...(today ? [spot(x(m.now) + 28, 700, broad, 31, 0, { cost: 1 }), spot(x(m.now) - 28, 700, broad, 31, 1, { cost: 1 })] : [])]);
  if (now) items.unshift(now.spots);
  const at = settle(items, taken, graph()); if (now) c.now = at.shift();
  const own = far && c.cape.map(o => [o.x - 14, o.y - 12, o.x + 14, o.y + 12]), room = far && least([far.y - 22, far.y + 38, far.y - 48, far.y + 64, far.y + 8, far.y - 80, far.y + 96].flatMap((py, i) => [20, 70, 130, 200].map((back, j) => spot(nx - back, py, reach, 26, 1, { cost: i * 1.2 + j }))), [...taken, ...own, ...at.map(q => q.box), ...(now ? [c.now.box] : [])], graph(), 3);
  if (far && !(room.cost < 12)) c.cape = [];
  if (none) return [{ id: 'none', box: at[1].box, k: [words('say', at[1].x, at[1].y, none, 31, { a: at[1].a, f: SOFT })] }, { id: 'name', box: at[0].box, k: [words('name', at[0].x, at[0].y, name, 29, { w: 600, a: at[0].a, f: PALE })] }];
  return [{ id: 'name', box: at[0].box, k: [words('name', at[0].x, at[0].y, name, 29, { w: 600, a: at[0].a, f: PALE })] },
    far && c.cape.length > 0 && { id: 'cape', box: room.box, k: [words('say', room.x, room.y, cape, 26, { a: 1, f: PALE, halo: HALO })] },
    slot && { id: 'plan', box: at[1].box, k: [words('one', at[1].x, at[1].y, plan.one, 33, { w: 600, a: at[1].a, halo: HALO }), words('two', at[1].x, at[1].y + 36, plan.two, 28, { a: at[1].a, f: '#cfe6e2', halo: HALO })] }].filter(Boolean);
};
// Words step aside for the time line and what it says.
const labels = (id, y, list, boxes) => group(id, LEFT, y, list.map(l => group(l.id, 0, 0, l.k, { o: boxes.some(b => over(l.box, b) > 2) ? 0 : 1 })));

/* ---------- The sky and the tide ---------- */
const SKY = 848, DEEP = 172, HORIZON = 84, arcY = h => HORIZON - Math.sin(Math.max(h, -8) * Math.PI / 180) * HORIZON * .72;
export function tideShape(m, d) {
  const x = t => (t - d.start) / DAY * WIDE; if (!m.tide) return { x, y: () => 100, shown: [], walls: [] };
  const turns = m.tide.turns.filter(e => e.t > d.start - 7 * HOUR && e.t < d.start + DAY + 7 * HOUR), hi = Math.max(1.5, ...turns.map(e => e.h)), lo = Math.min(0, ...turns.map(e => e.h)), y = t => 122 - (m.tide.level(t) - lo) / (hi - lo) * 62;
  return { x, y, shown: turns.filter(e => e.t > d.start + HOUR && e.t < d.start + DAY - HOUR), walls: walls(px => y(d.start + px / WIDE * DAY)) };
}
const moons = d => orbs(d.start, d.start + DAY).filter(o => o.kind === 'moon').map(o => ({ ...o, x: Math.min(Math.max((o.t - d.start) / DAY * WIDE, 30), WIDE - 30) }));
const skyPart = (m, v, c) => {
  const { d } = v, { x, y } = c, today = d.start === m.t0, out = [], nx = x(m.now), each = (a, b, step, f) => { const l = []; for (let t = a; t <= b; t += step) l.push(f(t)); return l; };
  const hours = m.f.hours.filter(h => h.t >= d.start && h.t <= d.start + DAY), take = k => hours.map(h => h[k] ?? null);
  out.push({ t: 's', id: 'air', x: 0, y: 0, w: WIDE, h: DEEP, r: 22, sky: { from: d.start, to: d.start + DAY, horizon: HORIZON, rem: 25.5, cloud: take('cloud'), low: take('low'), mid: take('mid'), high: take('high'), rain: take('rain'), wave: take('wave'), period: take('period'), sun: each(d.start, d.start + DAY, 600, t => +sunHeight(t).toFixed(2)), sea: each(d.start, d.start + DAY, 600, t => +y(t).toFixed(2)) } });
  const arc = (a, b, n) => curve(Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [x(t), arcY(sunHeight(t))]; }));
  out.push(line('path', arc(d.rise, d.set, 56), { c: '#ffffff99', w: 2.6, dash: [.1, 12] }));
  d.golden.forEach(([a, b], i) => out.push(line(`gold ${i}`, arc(a, b, 8), { c: GOLD, w: 6 })));
  for (const o of moons(d)) if (!today || Math.abs(o.x - nx) > 30) out.push(group(`moon ${o.t < d.start + DAY / 2 ? 'am' : 'pm'}`, o.x, 34, [dot('dark', 0, 0, 17, '#25395a'), line('face', moonFace(17, o.age).match(/ d="([^"]+)"/)[1], { f: '#f4ecd2' })], { r: -18, o: .85 }));
  for (const e of c.shown) out.push(dot(`turn ${e.high ? 'high' : 'low'} ${e.t < d.start + DAY / 2 ? 'am' : 'pm'}`, x(e.t), y(e.t), 6.5, INK));
  const fill = fills(m, d); if (fill) out.push(line('lake', curve(each(Math.max(fill.from, d.start), Math.min(fill.to, d.start + DAY), 600, t => [x(t), y(t)])), { c: LAKE, w: 7 }));
  return group('sky', LEFT, SKY, out);
};
const fills = (m, d) => m.tide?.lake.fills.find(e => e.to > Math.max(d.start === m.t0 ? m.now : 0, d.rise + HOUR) && e.from < d.set - HOUR); // the next one by day
const roomy = q => ({ ...q, box: [q.box[0] - 6, q.box[1] - 4, q.box[2] + 6, q.box[3] + 4] }); // a little air around words
const tideSay = (m, v, c, until) => { // the tide at that moment, and `until` when, if the next turn has no room for its own words
  const h = v.r.tide; if (h == null || v.best) return null;
  const px = v.x(v.t), next = m.tide.turns.find(e => e.t > v.t), s = [[`${num(h, 1)} m`, 600], [next ? `  ${next.high ? 'rising' : 'falling'}${until ? ` until ${at12(next.t)}` : ''}` : '', 500]], w = wide(s, 27), py = c.y(v.t), after = c.shown.some(e => px - c.x(e.t) > 0 && px - c.x(e.t) < 180) ? 4 : 0; // just past a turn, whose own words want that side
  return { py, s, spots: [[36, 0], [-16, 1.5], [46, 1.2], [64, 2]].flatMap(([down, cost]) => [spot(px - 22, py + down, w, 27, 1, { cost: cost + after }), spot(px + 22, py + down, w, 27, 0, { cost: cost + .5 })]).map(roomy) };
};
const STRIP = [8, 0, WIDE - 8, DEEP - 2], WORTH = { lake: 16, gold: 12, name: 16 };
const lay = (list, taken) => { // finds every item its spot, then leaves out whatever costs more than it's worth, the worst first
  let on = list.filter(q => q.spots.length), cost = list.reduce((s, q) => s + (q.spots.length ? 0 : q.worth), 0);
  for (;;) {
    const at = settle(on.map(q => q.spots), taken, STRIP, 2), extra = at.map((a, i) => a.cost - on[i].worth), most = Math.max(...extra), out = extra.indexOf(most);
    if (!(most > 0)) return { on, at, cost: at.reduce((s, a) => s + a.cost, cost) };
    cost += on[out].worth; on = on.filter((_, i) => i !== out);
  }
};
const skyWords = (m, v, c) => {
  const { d } = v, { x, y } = c, today = d.start === m.t0, nx = x(m.now), say = until => today && tideSay(m, { ...v, t: m.now, r: m.live, best: false }, c, until), items = [], edge = (at, w) => Math.min(Math.max(at, 14 + w / 2), WIDE - 14 - w / 2);
  const add = (id, spots, k, turn) => { items.push({ id, k, turn, spots: spots.map(roomy).filter(q => !turn || !today || (x(turn.t) > nx ? q.box[0] >= nx + 8 && q.box[2] < WIDE - 7 : q.box[2] <= nx - 8 && q.box[0] > 7)) }); }; // a turn's words stay on its own side of the time line
  for (const e of c.shown) {
    const s = [[`${num(e.h, 1)} m`, 600], [`  ${at12(e.t)}`, 500]], w = wide(s, 27), foot = Math.min(y(e.t) + 34, DEEP - 12), shift = [0, .25, -.25, .5, -.5].map(q => edge(x(e.t) + q * w, w));
    add(`${e.high ? 'high' : 'low'} ${e.t < d.start + DAY / 2 ? 'am' : 'pm'}`, [...shift.map((q, i) => spot(q, foot, w, 27, .5, { cost: i })), ...(today && Math.abs(x(e.t) - nx) < w ? [spot(nx + 22, foot, w, 27, 0, { cost: 5 }), spot(nx - 22, foot, w, 27, 1, { cost: 5 })] : []), ...shift.map((q, i) => spot(q, y(e.t) - 16, w, 27, .5, { cost: 6 + i }))], at => [words('say', at.x, at.y, s, 27, { a: at.a, halo: HALO })], e);
  }
  const fill = fills(m, d);
  if (fill) {
    const on = today && fill.from <= m.now, s = on ? `Lake fills until ${at12(fill.to)}` : `Lake fills ${span(fill.from, fill.to)}`, w = wide(s, 28, 600), mid = edge((x(fill.from) + x(fill.to)) / 2, w);
    add('lake', [156, 130].flatMap((foot, n) => [...(on ? [spot(nx + 22, foot, w, 28, 0, { cost: n }), spot(nx - 22, foot, w, 28, 1, { cost: 1 + n })] : []), ...[0, 40, -40, 90, -90, 150, -150, 210, -210].map((q, i) => spot(edge(mid + q, w), foot, w, 28, .5, { cost: 1 + i + n }))]), at => [words('say', at.x, at.y, s, 28, { w: 600, a: at.a, f: '#a8f8ec', halo: HALO })]);
  }
  const [a, b] = d.golden[1], one = 'Golden hour', two = span(a, b), gw = Math.max(wide(one, 27, 600), wide(two, 26));
  if (!today || m.now < b) add('gold', [0, 1, -1, 1.6, -1.6].map((q, i) => { const px = edge(x((a + b) / 2) + q * (gw / 2 + 20), gw); return { x: px, box: [px - gw / 2, 12, px + gw / 2, 72], cost: i }; }), at => [words('one', at.x, 34, one, 27, { w: 600, a: .5, f: '#ffe3a3', halo: HALO }), words('two', at.x, 66, two, 26, { a: .5, halo: HALO })]);
  if (m.tide) add('name', [[22, 146, 0], [WIDE - 22, 146, 1], [22, 38, 0], [330, 146, 0], [WIDE - 330, 146, 1]].map(([px, py, a], i) => spot(px, py, wide('Tide', 29, 600), 29, a, { cost: 2 * i })), at => [words('say', at.x, at.y, 'Tide', 29, { w: 600, a: at.a, f: PALE, halo: HALO })]);
  const taken = [...moons(d).filter(o => !today || Math.abs(o.x - nx) > 30).map(o => [o.x - 22, 12, o.x + 22, 56]), ...(today ? [[nx - 14, 0, nx + 14, DEEP], [nx - 24, arcY(sunHeight(m.now)) - 22, nx + 24, arcY(sunHeight(m.now)) + 22]] : [])];
  // `now` tries each of its spots, and the rest keep clear of it. Words with no room stay away and, if they were the next turn's, `now` says when it comes.
  const next = m.tide?.turns.find(e => e.t > m.now), tries = [false, true].flatMap(until => { const q = say(until); return q ? q.spots.map(at => ({ ...least([at], taken, STRIP, 2), s: q.s, until })).map(at => ({ ...at, cost: at.cost + c.walls.reduce((s, b) => s + over(at.box, b), 0) / 30 })).filter(at => at.cost < 40) : []; });
  const best = (tries.length ? tries : [null]).map(n => {
    const all = lay(items.map(q => { const own = q.turn && q.turn === next; return { ...q, spots: own && n?.until ? [] : n ? q.spots.filter(p => over(p.box, n.box) < 3) : q.spots, worth: own ? n?.until ? 8 : 24 : WORTH[q.id] ?? 14 }; }), n ? [...taken, n.box] : taken);
    return { ...all, n, cost: all.cost + (n?.cost ?? 0) };
  }).reduce((a, b) => b.cost < a.cost ? b : a);
  if (best.n) c.now = best.n;
  return best.on.map(({ id, k }, i) => ({ id, box: best.at[i].box, k: k(best.at[i]) }));
};

/* ---------- The time line, down both graphs ---------- */
// What VoiceOver says there. Cape Moreton's reading and a southerly on its way go last, because they aren't about the wind here.
const aloud = (m, v, say, tide) => {
  const now = v.live && v.d.start === m.t0, far = now && m.cape?.findLast(o => o.t <= m.now && m.now - o.t < 1.5 * HOUR);
  return [say?.one, say?.two, tide?.s.map(([text]) => text).join(''), v.live ? clock(v.t) : at12(v.t), far && `Cape Moreton ${speed(far.speed)} kn ${compass(far.dir)}`.trim(), now && southerly(m)].filter(Boolean).join(', ');
};
const cursorPart = (m, v, say, tide) => {
  if (v.best) return group('cursor', LEFT, 0, []);
  const px = v.x(v.t), hold = Math.min(Math.max(px, 76), WIDE - 76), ring = ['#04263f', 4];
  const up = sunHeight(v.t);
  return group('cursor', LEFT, 0, [
    up > -1 && group('day', 0, SKY, [group('sun', px, arcY(up), [dot('glow', 0, 0, 74, '#ffffff00', { glow: [[0, '#fff3c4d9'], [.35, '#ffe9a85c'], [1, '#ffe9a800']] }), dot('disc', 0, 0, 18, '#fff6d6')])], { clip: [0, 0, WIDE, DEEP, 22] }),
    !v.live && midnight(v.t) === m.t0 && line('was', `M${v.x(m.now)} ${ROOF - 26}V${BASE}M${v.x(m.now)} ${SKY}V${SKY + DEEP}`, { c: '#ffffff73', w: 2.4 }),
    group('line', px, 0, [box('up', -1.5, ROOF - 26, 3, BASE - ROOF + 26, 0, INK), box('down', -1.5, SKY, 3, DEEP, 0, INK)]),
    say && group('blow', px, say.py, [dot('dot', 0, 0, 11, INK, { edge: ring })]), tide && group('level', px, SKY + tide.py, [dot('dot', 0, 0, 11, INK, { edge: ring })]),
    say && words('knots', say.x, say.y, say.one, 36, { w: 600, a: say.a, halo: HALO }), say?.two && words('gusts', say.x, say.y + 34, say.two, 28, { a: say.a, halo: HALO }),
    tide && words('tide', tide.x, SKY + tide.y, tide.s, 27, { a: tide.a, halo: HALO }),
    group('pill', hold, SKY - 24, [
      group('ways', 0, 0, [line('back', 'M-90-9L-99 0L-90 9', { c: INK, w: 5 }), line('on', 'M90-9L99 0L90 9', { c: INK, w: 5 })], { o: 0, on: 'wind', lit: { o: 1 } }),
      box('plate', -76, -21, 152, 42, 21, INK), words('say', 0, 10, v.live ? clock(v.t) : at12(v.t), 28, { w: 600, a: .5, f: DARK }),
    ], { on: 'wind', lit: { s: 1.18 } }),
  ], { say: aloud(m, v, say, tide) });
};
const hoursPart = (s, v) => { const px = v.best ? null : Math.min(Math.max(v.x(v.t), 76), WIDE - 76); return group('hours', LEFT, 0, MARKS.map(h => { const x = v.x(v.d.start + h * HOUR); return words(`h ${h}`, x, BASE + 33, at12(v.d.start + h * HOUR), 26, { a: .5, f: SOFT, o: px != null && Math.abs(x - px) < (s.on === 'wind' ? 162 : 128) ? 0 : 1 }); })); };

/* ---------- Where the remote can go ---------- */
const VIEWS = { likes, radar }; // what can take the day's place on the right
export const spots = (m, s) => ({
  ...Object.fromEntries(tabs().map(({ id, x, w }) => [id, [LEFT + x, 64, w, 66]])),
  ...(VIEWS[s.view]?.spots() ?? { ...Object.fromEntries(onNow(m).map((k, i, all) => { const { x, y, w, h } = cardAt(all.length, i); return [k, [x, y, w, h]]; })), wind: [LEFT, NUMBERS - 40, WIDE, SKY + DEEP - NUMBERS + 40] }),
});

/* ---------- The whole screen ---------- */
// Each part remembers what it was made from, so a swipe along the graph only redraws what moves.
let was = {}, board = []; // and the day's own parts as they last were
const part = (name, key, make) => { if (was[name]?.key !== key) was[name] = { key, value: make() }; return was[name].value; };
// `s` also has the `view` in the day's place, if there is one: the radar or the switches. The map stays, and shows right now.
export function screen(m, s, trouble) {
  m.live ??= reading(m); settleIn(onNow(m).length);
  if (s.view) s = { ...s, day: 0, t: null, rest: true };
  const v = look(m, s), d = v.d, pins = v.rates.filter(p => !p.none && p.rating !== 'Poor'), times = v.best ? timesOn(d, m.f.at) : v.r.h, { lake, bank } = times, walk = m.acts.includes('walk') ? times.walk : null, change = v.live && v.d.start === m.t0 && m.change;
  const left = [
    group('map', 0, 0, [rose(v.r.wind, m.waiting, change), part('beaches', `${m.beaches.map(b => b.name)} ${pins.map(p => p.activity + p.beach.name + p.rating)} ${JSON.stringify([lake, bank, walk])}`, () => beaches(m.beaches, pins, { lake, bank, walk }))]),
    timePart(m, v), headPart(m, s, v),
  ], all = { sea: sea(m.beaches, v.r.wind, v.r.wave, v.t), on: v.top?.activity ?? 'wind' };
  if (s.view) { // the day waits, unseen, for its turn
    const hidden = part('hidden', `${m.t0} ${s.view}`, () => board.map(p => ({ ...p, o: 0 })));
    return { ...all, parts: [...left, ...hidden, group('panel', LEFT, 0, s.view === 'radar' ? radar.panel(m.wet.long) : likes.panel(m.acts))] };
  }
  const now = `${m.id} ${s.day}`, w = part('shape', now, () => windShape(m, d)), q = part('tide shape', now, () => tideShape(m, d));
  const slot = `${now} ${v.slot && [v.slot.activity, v.slot.from, v.slot.to]}`, onWind = part('wind words', slot, () => windWords(m, v, w)), onSky = part('sky words', now, () => skyWords(m, v, q));
  // What the time line says. For right now, the words on the graphs already keep clear of it.
  const px = v.x(v.t), find = (say, c, taken, room) => say && { ...say, ...(v.live ? c.now : least(say.spots, taken, room)) }, blow = find(windSay(v, w), w, [...w.walls, ...pinBox(v, w)], graph()), level = find(tideSay(m, v, q), q, q.walls, STRIP);
  const line = v.best ? [] : [[px - 8, 0, px + 8, TALL]], off = (id, y, list, say) => { const hit = [...line, ...(say ? [say.box] : [])], key = list.map(l => +hit.some(b => over(l.box, b) > 2)).join(''); return part(`${id} seen`, `${slot} ${key}`, () => labels(id, y, list, hit)); };
  board = [
    titlePart(m, v, trouble), cardsPart(m, v), factsPart(m, v),
    part('wind', slot, () => windPart(m, v, w)), part('sky', now, () => skyPart(m, v, q)), hoursPart(s, v), off('wind words', 0, onWind, blow), off('sky words', SKY, onSky, level), cursorPart(m, v, blow, level),
  ];
  return { ...all, parts: [...left, ...board, group('panel', LEFT, 0, [])] };
}
