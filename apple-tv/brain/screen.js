// Lays out the whole screen, 1920 by 1080 points, as drawing instructions. Each part is worked out only when something in it changes.
import { reading, nearest } from '../../wallyweather/local.js';
import { sunHeight, moonAt } from '../../wallyweather/model.js';
import { SAIL_RANGE } from '../../wallyweather/rules.js';
import { uvBand, sunOf } from '../../wallyweather/words.js';
import { land, its, lost, through } from '../../wallyweather/ahead.js';
import { MANY } from '../../wallyweather/stars.js';
import { timesOn, bankOn } from '../../wallyweather/names.js';
import { weatherIcon, skyName, horizonIcon, moonFace } from '../../wallyweather/icons.js';
import { orbs } from '../../wallyweather/sky.js';
import { skies, pill } from '../../wallyweather/skies.js';
import { HOUR, DAY, at12, clock, fullDate, span, compass, num, speed, midnight, weekday } from '../../wallyweather/format.js';
import { group, box, dot, line, act, words, wide, fit, icon, curve, faint, star, stars, starry, outOf3, ON_LIGHT } from './scene.js';
import { over, least, spot, settle, trace, across, walls } from './graph.js';
import { choice, look, up, side, SIDES, beckons, nameOf, brief, timeOf, southerly, place, cap, because, saying } from './look.js';
import { sea, rose, beaches, at, TONE } from './map.js';
import * as likes from './likes.js';
import * as radar from './radar.js';
import * as horizon from './horizon.js';

const INK = '#ffffff', SOFT = '#a9c3d2', PALE = '#cfe4ef', GO = '#35d3a0', DARK = '#0a2233', WIND = '#ff8a4a', L_WIND = '#ff7f3c', L_GO = '#2fc796', L_STRONG = '#ea4c5c', WATER = '#4fb6f3', LAKE = '#5fe9d6', GOLD = '#ffcf6b';
const LEFT = 736, WIDE = 1104, TALL = 1080, HALO = [faint('#041e34', .82), 7];
const [LOW, HIGH] = [SAIL_RANGE[0] - .5, SAIL_RANGE[1] + .5]; // the wind you like, as it rounds
export const UV = { sweet: ['#2e8534', '#ffffff'], toasty: ['#f7981f', '#331700'], roasty: ['#dc2f38', '#ffffff'] };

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
export const tab = s => s.view && s.view !== 'sky' ? s.view : s.day ? 'tomorrow' : 'today'; // the one that's showing. The sky towards a sunset belongs to its day
export function tabs() { let x = 0; return TABS.map(([id, name]) => { const w = GLYPH[id] ? 66 : wide(name, 38, 600) + 54, at = x; x += w + (id === 'tomorrow' ? 14 : 4); return { id, name, x: at, w }; }); }
const glyph = (id, k, c, more) => group(k, 0, 0, GLYPH[id].map(([d, full], i) => line(`${i}`, d, full ? { f: c, c, w: 1 } : { c, w: 3.4 })), { s: .92, ...more });
// A button with round ends: glassy while it's the one that's showing, and white while the remote's on it. `face` draws what's on it, once in each of its two colours.
const button = (id, name, [x, y, w, h], chosen, face, more) => group(name, x + w / 2, y + h / 2, [
  box('plate', -w / 2, -h / 2, w, h, h / 2, '#ffffff26', { o: chosen ? 1 : 0 }), box('white', -w / 2, -h / 2, w, h, h / 2, '#f5f9fa', { o: 0, lit: { o: 1 }, on: id, shade: [faint('#000812', .45), 16, 34] }),
  face('dim', chosen ? INK : SOFT, { on: id, lit: { o: 0 } }), face('dark', DARK, { o: 0, on: id, lit: { o: 1 } }),
], { on: id, lit: { s: 1.08 }, ...more });
const lettering = (s, z) => (k, f, more) => words(k, 0, .4 * z, s, z, { w: 600, a: .5, f, ...more });
const headPart = (m, s, v) => {
  const w = v.d.words, wait = w.max == null, tomorrow = v.best, said = v.r.h.code, code = tomorrow ? w.code : v.live && m.wet.here && !(said >= 51) ? 61 : said, temp = tomorrow ? w.max : v.r.temp, rain = w.rain == null ? null : `${Math.round(w.rain * 20) * 5}%`; // rain on the radar comes before the forecast
  const one = code == null ? '' : skyName(code), two = wait ? '' : tomorrow ? `Low ${num(w.min)}°, rain ${rain}` : `Top ${num(w.max)}°, rain ${rain}`;
  const right = WIDE - Math.max(wide(one, 31), wide(two, 31)), deg = temp == null ? '' : `${num(temp)}°`, big = wide(deg, 88, 600, 'semi') - .02 * 88 * deg.length, x = right - 16 - big, chosen = tab(s);
  return group('head', LEFT, 0, [
    tabs().map(({ id, name, x, w }) => button(id, name, [x, 64, w, 66], chosen === id, GLYPH[id] ? (k, f, more) => glyph(id, k, f, more) : lettering(name, 38), { say: id === 'radar' && m.wet.short ? `${name}. ${m.wet.short}` : name })),
    code != null && icon(`sky ${code} ${sunHeight(v.t) > -1 || tomorrow}`, weatherIcon(code, tomorrow ? !w.night : sunHeight(v.t) > -1), x - 16 - 80, 57, 80),
    deg && words('temp', x, 132.2, deg, 88, { w: 600, face: 'semi', track: -.02 }),
    one && words('sky', right, 91.6, one, 31), two && words('range', right, 127.2, two, 31),
  ]);
};

/* ---------- The activities ---------- */
// How strong the sun is by day, or the moon by night, and then when it's up or down.
function factsOf(m, v) {
  const { h } = v.r, d = v.d, list = [], sun = v.best ? sunOf(d, m.f.at) : h.uv == null ? null : uvBand(h.uv), up = sunHeight(v.t) > -4, add = (say, draw) => list.push({ w: 48 + wide(say, 28), k: x => [draw(x), words(`${list.length} ${say}`, x + 48, 178.2, say, 28)] });
  const rise = v.best || v.t < d.rise ? ['sunrise', 'Sunrise', d.rise] : v.t < d.set ? ['sunset', 'Sunset', d.set] : ['sunrise', 'Sunrise', m.days[1].start > v.t ? m.days[1].rise : m.next.rise];
  if (sun && (up || v.best)) { const { key, name } = sun, [back, ink] = UV[key], mark = wide('UV', 23, 600), w = 16 + mark + 8 + wide(name, 27, 600) + 18; list.push({ w, k: x => [box('uv', x, 149, w, 38, 19, back), words('uv mark', x + 16, 177.4, 'UV', 23, { w: 600, f: ink, o: .85 }), words('uv word', x + 24 + mark, 177.4, name, 27, { w: 600, f: ink })] }); }
  else if (!up) { const [name, at] = [['Moonrise', d.moon.rise], ['Moonset', d.moon.set], ['Moonrise', m.days[1].moon.rise], ['Moonset', m.days[1].moon.set]].filter(q => q[1] > v.t).sort((a, b) => a[1] - b[1])[0] ?? ['Moonrise', d.moon.rise]; add(`${name} ${at12(at)}`, x => icon(`moon ${name}`, horizonIcon(name.toLowerCase(), moonAt(at).age), x, 149, 38)); }
  add(`${rise[1]} ${at12(rise[2])}`, x => icon(`sun ${rise[0]}`, horizonIcon(rise[0]), x, 149, 38));
  return list;
}
// The switch between the two sets, on the left of the title. With one of them wholly off there's nothing to switch.
const halves = m => { const on = SIDES.filter(k => up(m, k).length); let x = 0; return on.length < 2 ? [] : on.map(id => { const name = cap(id), w = wide(name, 29, 600) + 46, at = x; x += w; return { id, name, x: at, w }; }); };
// Beside the title goes whatever is worth knowing: for right now, the rain and any southerly on its way, then trouble with the feeds. As much as there's room for.
const titlePart = (m, v, set, trouble) => {
  const two = halves(m), x0 = two.length ? two.at(-1).x + two.at(-1).w + 24 : 4, gold = two.length && beckons(m, v.rates, set);
  const title = !v.acts.length ? 'Every activity is off' : v.best ? 'Best times' : !v.live ? `At ${at12(v.t)}` : v.dark ? `At sunrise, ${at12(v.dark)}` : 'Right now', now = v.live && v.d.start === m.t0, start = x0 + wide(title, 29, 600) + 26;
  const notes = few => [now && m.wet.short, now && southerly(m, few), trouble].filter(Boolean), room = facts => WIDE - 8 - start - facts.reduce((s, q) => s + q.w + 34, 0), full = factsOf(m, v).slice(0, v.dark ? 1 : 2);
  const facts = wide(notes().join('. '), 26) > room(full) || room(full) < 0 ? full.slice(0, 1) : full, all = notes(wide(notes().join('. '), 26) > room(facts)); // the sun gives way, because the sky over the tide shows it too
  const note = all.reduce((s, next) => { const both = s ? `${s}. ${next}` : next; return s && wide(both, 26) > room(facts) ? s : both; }, ''); let x = WIDE - 8 - facts.reduce((s, q) => s + q.w, 0) - 34 * (facts.length - 1);
  return group('title', LEFT, 0, [
    two.length > 0 && box('track', 0, 146, two.at(-1).x + two.at(-1).w, 44, 22, '#ffffff12'), two.map(({ id, name, x, w }) => button(id, name, [x, 146, w, 44], id === set, lettering(name, 29), { say: `${name}${gold && id !== set ? ', something there has 3 stars' : ''}` })),
    gold && two.filter(q => q.id !== set).map(({ x, w }) => star('gold', x + w - 26, 138, 24, '#ffbd3e', '#0a2f49')),
    words('when', x0, 178.6, title, 29, { w: 600, f: SOFT }), note && words('note', start, 178.6, note, 26, { f: '#ffd27d', ...fit(note, room(facts), 26) }), facts.map(q => { const at = x; x += q.w + 34; return q.k(at); }),
  ]);
};
// Rows of up to three share the width, and fewer rows leave more of it for the wind.
const TOP = 198, HIGH_CARD = 86, DOWN = 96; // where they start, how tall they are, and from one row to the next
const cardAt = (n, i) => { const top = n > 3 ? Math.ceil(n / 2) : n, row = +(i >= top), across = row ? n - top : top, w = (WIDE - 24 * (Math.max(across, 2) - 1)) / Math.max(across, 2); return { x: LEFT + (i - row * top) * (w + 24), y: TOP + row * DOWN, w, h: HIGH_CARD }; };
const loading = (m, a) => m.waiting || (land(a) || a === 'pool') && m.airing || /surf|swim/.test(a) && m.surging; // whether what it goes by is still on its way
const cardsPart = (m, v) => group('cards', 0, 0, v.acts.map((k, i) => {
  const c = cardAt(v.acts.length, i), p = its(v.rates, k) ?? { activity: k, none: true }, gone = lost(p), tone = gone ? 'none' : p.rating.toLowerCase(), good = tone === 'great' || tone === 'good', x = -c.w / 2, y = -c.h / 2;
  const name = nameOf(k), text = x + 100, end = -x - 20, rated = gone ? 0 : starry(22) + 12, few = gone ? loading(m, k) ? 'Loading…' : 'Not available' : saying(m, v, p);
  const more = gone || c.w < 400 ? few : v.best && !p.none ? `${few}, ${place(p)}` : p.none ? few : `${cap(place(p))}: ${because(m, v, p).replace(/^[A-Z](?=[a-z])/, l => l.toLowerCase())}`, why = wide(more, 26) > end - text ? few : more; // a wide card has room for the place and the reason
  const face = (id, ink, colours, soft, more) => group(id, 0, 0, [
    words('name', text, y + 38, brief(k), 34, { w: 600, f: ink, say: name, ...fit(brief(k), end - text - rated, 34, 600) }), !gone && stars('rate', end - starry(22), y + 15, 22, p.rating, colours), words('why', text, y + 69, why, 26, { f: soft, ...fit(why, end - text, 26) }),
  ], more);
  return group(k, c.x + c.w / 2, c.y + c.h / 2, [
    box('plate', x, y, c.w, c.h, 24, '#ffffff13'), box('white', x, y, c.w, c.h, 24, '#f5f9fa', { o: 0, on: k, lit: { o: 1 }, shade: [faint('#000812', .6), 22, 44] }),
    dot('disc', x + 51, 0, 33, TONE[tone]), good && dot('deep', x + 51, 0, 33, '#08775b', { o: 0, on: k, lit: { o: 1 } }), act('act', k, x + 51, 0, 66),
    face('dim', INK, undefined, SOFT, { on: k, lit: { o: 0 } }), face('lit', DARK, ON_LIGHT, '#3f5a69', { o: 0, on: k, lit: { o: 1 } }),
  ], { on: k, lit: { s: c.w > 400 ? 1.04 : 1.07 } });
}));

/* ---------- Through the day ---------- */
// How it rates each half hour from first light to last, over the same hours as the graphs below. It's for the card the remote's on or came from, or else for the day's best.
// Its name goes in the dark of the morning, and its good time in the dark of the evening.
const TALL_BAR = [0, 10, 18, 27], HALF = HOUR / 2;
const lane = (m, v, set) => {
  const { d, next } = v, i = m.days.indexOf(d), a = v.focus ?? next?.activity; if (!v.acts.length) return null;
  if (!a) return { say: m.plans[i].some(p => p.over) ? 'All done for today' : m.plans[i].some(p => p.steps.length) ? `Nothing worth the trip ${i ? 'tomorrow' : 'today'}` : m.waiting ? 'Loading…' : 'No forecast yet', then: i ? null : choice(m, set, 1) };
  const list = through(m, i).map(({ t, all }) => ({ t, p: its(all, a) })).filter(q => q.p && !lost(q.p)).map(({ t, p }) => ({ t, n: MANY[p.rating], gone: t + HALF <= m.now }));
  return { a, list, rating: next && !next.none ? next.rating : null, when: !list.length ? loading(m, a) ? 'Loading…' : 'No forecast' : !next ? 'No more today' : next.none ? i ? 'Not tomorrow' : 'Not today' : timeOf(next, m.now) };
};
const barsOf = (list, x, h) => list.map(q => { const l = x(q.t) + 1.5, r = l + WIDE / 48 - 3; return `M${l} ${FOOT}V${FOOT - h + 3}Q${l} ${FOOT - h} ${l + 3} ${FOOT - h}H${r - 3}Q${r} ${FOOT - h} ${r} ${FOOT - h + 3}V${FOOT}Z`; }).join('');
const lanePart = (m, v, l) => {
  if (!l) return group('lane', LEFT, 0, []);
  if (l.say) { // with tomorrow's best beside it
    const p = l.then, say = p ? `${l.say}. Tomorrow:` : l.say, name = p && brief(p.activity), at = 4 + wide(say, 27, 600) + 12, star = p && at + wide(name, 27, 600) + 12;
    return group('lane', LEFT, 0, [words('say', 4, FOOT - 3, say, 27, { w: 600, f: SOFT }), p && [words('name', at, FOOT - 3, name, 27, { w: 600, f: PALE }), stars('rate', star, FOOT - 23, 20, p.rating), words('when', star + starry(20) + 14, FOOT - 3, timeOf(p, m.now), 27, { w: 600, f: GO })]]);
  }
  const { list } = l, x = v.x, from = list.length ? x(list[0].t) : x(v.d.first), to = list.length ? x(list.at(-1).t) + WIDE / 48 : x(v.d.last), name = brief(l.a), stared = l.rating ? starry(20) + 12 : 0, size = fit(name, from - 16 - stared, 27, 600), after = to + 14;
  return group('lane', LEFT, 0, [
    words('name', 4, FOOT - 3, name, 27, { w: 600, f: PALE, ...size }), l.rating && stars('rate', 4 + wide(name, size.z, 600) + 12, FOOT - 23, 20, l.rating),
    list.length > 0 && [
      MARKS.map(h => v.d.start + h * HOUR).filter(t => x(t) > from && x(t) < to).map(t => line(`rule ${t}`, `M${x(t)} ${FOOT - 29}V${FOOT}`, { c: '#ffffff2b', w: 1.6 })),
      line('floor', `M${from} ${FOOT}H${to}`, { c: '#ffffff4d', w: 2 }),
      [true, false].flatMap(gone => [[1, '#4f9c88'], [2, L_GO], [3, L_GO]].map(([n, f]) => { const some = list.filter(q => q.gone === gone && q.n === n); return some.length > 0 && line(`${gone ? 'past' : 'ahead'} ${n}`, barsOf(some, x, TALL_BAR[n]), { f, o: gone ? .4 : 1 }); })),
    ],
    words('when', after, FOOT - 3, l.when, 27, { w: 600, f: l.rating ? GO : SOFT, ...fit(l.when, WIDE - 4 - after, 27, 600) }),
  ]);
};

/* ---------- The wind ---------- */
const FLOOR = 804, MARKS = [3, 6, 9, 12, 15, 18, 21];
let FOOT, NUMBERS, ROOF, BASE, CREST; // the foot of the bars through the day, the wind's numbers, the top and foot of its graph, and the top of the waves'. With fewer cards there's more room, and most of it goes to the wind
const settleIn = cards => { const rows = Math.min(Math.ceil(cards / 3), 2); FOOT = TOP + rows * DOWN + 28; NUMBERS = rows ? FOOT + 43 : 250; ROOF = NUMBERS + 21; BASE = [624, 650, 678][rows]; CREST = BASE + 52; };
function windLine(m, d) { const l = trace(m, [d.start, d.start + DAY], m.here, h => h.speed, m.live.wind?.speed, 1.6 * HOUR); return { ...l, seen: l.fresh ? [...l.seen, ...l.here] : l.seen }; }
export function windShape(m, d) {
  const l = windLine(m, d), out = d.start === m.t0 ? (m.cape ?? []).filter(o => o.t >= d.start - HOUR && o.t <= m.now) : [], most = Math.max(0, ...[...l.seen, ...l.next].map(q => q[1]), ...out.map(o => o.speed)), roof = Math.max(20, 5 * Math.ceil((most + .8) / 5));
  const x = t => (t - d.start) / DAY * WIDE, y = v => BASE - v / roof * (BASE - ROOF), P = list => list.filter(q => q[0] <= d.start + DAY + HOUR).map(([t, v]) => [x(t), y(v)]), seen = P(l.seen), next = P(l.next), all = !seen.length ? next : next.length ? [...seen, ...next.slice(1)] : seen;
  const cape = out.map((o, i) => ({ ...o, x: x(o.t), y: y(o.speed), arrow: o.dir != null && (out.length - 1 - i) % 2 === 0 })), last = cape.at(-1)?.x; return { x, y, roof, seen, next, all, walls: walls(across(all, BASE), WIDE), cape, veil: cape.length > 1 ? [...walls(across(cape.map(o => [o.x, o.y]), BASE), WIDE, 2).filter(q => q[0] < last), ...cape.filter(o => o.arrow).map(o => [o.x - 11, o.y - 11, o.x + 11, o.y + 11])] : [] };
}
const windPart = (m, v, c) => {
  const { d, slot } = v, { x, y, roof, seen, next, all, cape } = c, stop = q => +(q / roof).toFixed(4), today = d.start === m.t0, out = [], sails = m.acts.includes('sail'), inside = q => sails && q >= LOW && q <= HIGH;
  const zones = (low, mid, high) => [BASE, ROOF, sails ? [[0, faint(L_WIND, low)], [stop(LOW), faint(L_WIND, mid)], [stop(LOW), faint(L_GO, high)], [stop(HIGH), faint(L_GO, high)], [stop(HIGH), faint(L_STRONG, high)], [1, faint(L_STRONG, high)]] : [[0, faint(L_WIND, low)], [1, faint(L_WIND, high)]]]; // as on the page: too light, the wind you like, too strong. With sailing off, it's just wind
  if (sails) out.push(box('band', 0, y(HIGH), WIDE, y(LOW) - y(HIGH), 8, faint(L_GO, .15)));
  MARKS.forEach(h => out.push(line(`rule ${h}`, `M${x(d.start + h * HOUR)} ${ROOF - 6}V${BASE}`, { c: '#ffffff2b', w: 1.6 })));
  if (slot) out.push(group('slot', 0, 0, [box('span', x(Math.max(slot.from, d.start)), y(HIGH), x(slot.to) - x(slot.from), BASE - y(HIGH), 0, faint(L_GO, .2))]));
  if (all.length) out.push(group('lines', 0, 0, [
    line('fill', `${curve(all)}L${all.at(-1)[0]} ${BASE}L${all[0][0]} ${BASE}Z`, { ramp: zones(.03, .34, .6) }),
    next.length > 1 && line('next', curve(next), { w: 7, ramp: zones(1, 1, 1) }),
    cape.length > 1 && line('cape', curve(cape.map(o => [o.x, o.y])), { c: '#ffffff80', w: 2.6 }), // Cape Moreton, out to sea, with an arrow every second hour
    cape.filter(o => o.arrow).map(o => group(`cape ${Math.round((o.t - d.start) / HOUR)}`, o.x, o.y, [line('arrow', 'M0-9L6.5 7.5 0 4-6.5 7.5z', { f: '#dcebf3', c: '#04263f', w: 1.6 })], { s: 1.25, r: (o.dir + 180) % 360 })),
    seen.length > 1 && line('seen', curve(seen), { c: INK, w: 5 }),
  ], { clip: [0, ROOF - 20, WIDE, BASE - ROOF + 20, 4] }));
  out.push(line('floor', `M0 ${BASE}H${WIDE}`, { c: '#ffffff66', w: 2 }));
  for (const h of MARKS) {
    const t = d.start + h * HOUR, o = today && t <= m.now && nearest(m.here, t, 1200), q = o || m.f.hours.find(p => p.t === t), gone = t < m.now; if (q?.speed == null) continue;
    out.push(words(`n ${h}`, x(t) - 3, NUMBERS, speed(q.speed), 46, { w: 600, face: 'semi', a: 1, f: inside(q.speed) ? GO : gone ? SOFT : INK }));
    if (q.speed >= 1) out.push(group(`way ${h}`, x(t) + 22, NUMBERS - 15, [line('arrow', 'M0-9L6.5 7.5 0 4-6.5 7.5z', { f: WIND })], { s: 1.62, r: ((q.dir ?? m.f.at(t).dir ?? 0) + 180) % 360, o: gone ? .55 : 1 }));
  }
  return group('wind', LEFT, 0, out);
};
const windSay = (v, c) => { // the wind at that moment, in words beside its dot, and the places they could go
  const w = v.r.wind; if (!w || v.best) return null;
  const px = v.x(v.t), py = c.y(w.speed), g = v.r.gust, one = `${speed(w.speed)} knots`, two = g == null ? '' : `Gusts ${speed(g)}`, wd = Math.max(wide(one, 36, 600), wide(two, 28));
  const beside = (up, cost) => [spot(px - 20, py - up, wd, 36, 1, { cost }), spot(px + 20, py - up, wd, 36, 0, { cost: cost + 1.2 })];
  return { py, one, two, spots: [...[54, 74, 100, 130, 160, 200, 45].flatMap((up, i) => beside(up, i * 1.5)), ...[-48, -70, -100, -125].flatMap((up, i) => beside(up, 9 + i))].map(q => ({ ...q, box: [q.box[0], q.y - 30, q.box[2], q.y + (two ? 42 : 8)] })) };
};
const graph = () => [4, ROOF - 14, WIDE - 4, BASE - 6], TOUCH = 2.5; // what it costs to touch a line at all
// The words on the graph: what it shows, and at `now` where the reading goes.
const windWords = (m, v, c) => {
  const { d } = v, { x, y } = c, today = d.start === m.t0, now = today && windSay({ ...v, t: m.now, r: m.live, best: false }, c), taken = [...c.walls, ...c.veil, ...(today ? [[x(m.now) - 14, ROOF - 13, x(m.now) + 14, BASE]] : [])];
  const name = 'Wind', long = wide(name, 29, 600), top = y(HIGH), items = [[spot(22, top + 40, long, 29, 0), spot(WIDE - 22, top + 40, long, 29, 1, { cost: 2 }), spot(22, BASE - 18, long, 29, 0, { cost: 4 }), spot(WIDE - 22, BASE - 18, long, 29, 1, { cost: 5 })]];
  // Cape Moreton's name goes by the end of its line. If there's no room, as before dawn, the line goes too.
  const far = c.cape.at(-1), cape = far && [['Cape Moreton ', 500], [`${speed(far.speed)} kn ${compass(far.dir)}`.trim(), 600], ...(m.now - far.t > 1.5 * HOUR ? [[` at ${at12(far.t)}`, 500]] : [])], reach = far && wide(cape, 26), nx = x(m.now);
  const none = c.all.length ? '' : m.waiting ? 'Loading the wind…' : 'Wind forecast not available right now', broad = wide(none, 31);
  if (none) items.splice(1, 0, [spot(WIDE / 2, BASE - 80, broad, 31, .5), ...(today ? [spot(x(m.now) + 28, BASE - 80, broad, 31, 0, { cost: 1 }), spot(x(m.now) - 28, BASE - 80, broad, 31, 1, { cost: 1 })] : [])]);
  if (now) items.unshift(now.spots);
  const at = settle(items, taken, graph(), TOUCH);
  if (now) c.now = at.shift();
  const own = far && c.cape.map(o => [o.x - 14, o.y - 12, o.x + 14, o.y + 12]), room = far && least([-22, 38, -48, 64, 8, -80, 96, -110, 126].flatMap((down, i) => [[-20, 1], [-70, 1], [-110, 1], [-150, 1], [-200, 1], [-270, 1], [20, 0], [70, 0]].map(([along, a], j) => spot(nx + along, far.y + down, reach, 26, a, { cost: i * .6 + j * .5 }))), [...taken, ...own, ...[...at, ...(now ? [c.now, { box: [nx - 40, now.py - 14, nx + 40, now.py + 14] }] : [])].map(({ box: [l, t, r, b] }) => [l - 10, t - 9, r + 10, b + 9])], graph(), 20);
  if (far && !(room.cost < 12)) c.cape = c.veil = [];
  if (none) return [{ id: 'none', box: at[1].box, k: [words('say', at[1].x, at[1].y, none, 31, { a: at[1].a, f: SOFT })] }, { id: 'name', box: at[0].box, k: [words('name', at[0].x, at[0].y, name, 29, { w: 600, a: at[0].a, f: PALE })] }];
  return [{ id: 'name', box: at[0].box, k: [words('name', at[0].x, at[0].y, name, 29, { w: 600, a: at[0].a, f: PALE })] },
    far && c.cape.length > 0 && { id: 'cape', box: room.box, k: [words('say', room.x, room.y, cape, 26, { a: room.a, f: PALE, halo: HALO })] }].filter(Boolean);
};
// Words step aside for the time line and what it says.
const labels = (id, y, list, boxes) => group(id, LEFT, y, list.map(l => group(l.id, 0, 0, l.k, { o: boxes.some(b => over(l.box, b) > 2) ? 0 : 1 })));

/* ---------- The waves ---------- */
export function waveShape(m, d) { // the usual height, measured by the buoy until its last reading
  const l = trace(m, [d.start, d.start + DAY], m.buoy, h => h.wave ?? h.h, m.live.wave?.h, 3 * HOUR), most = Math.max(0, ...[...l.seen, ...l.next].map(q => q[1])), tall = Math.max(1.1, most * 1.14);
  const x = t => (t - d.start) / DAY * WIDE, y = v => FLOOR - v / tall * (FLOOR - CREST), P = list => list.filter(q => q[0] <= d.start + DAY + HOUR).map(([t, v]) => [x(t), y(v)]), seen = P(l.seen), next = P(l.fresh ? [l.seen.at(-1), ...l.next] : l.next);
  const all = seen.length ? [...seen, ...next.slice(1)] : next; return { x, y, seen, next, all, walls: all.length ? walls(across(all, BASE), WIDE) : [] };
}
const wavePart = (m, v, c) => {
  const { d, slot } = v, { x, seen, next, all } = c, out = [];
  MARKS.forEach(h => out.push(line(`rule ${h}`, `M${x(d.start + h * HOUR)} ${CREST}V${FLOOR}`, { c: '#ffffff2b', w: 1.6 })));
  if (slot && /surf|swim/.test(slot.activity) && !slot.beach.lake) out.push(group('slot', 0, 0, [box('span', x(Math.max(slot.from, d.start)), CREST, x(slot.to) - x(slot.from), FLOOR - CREST, 0, faint(L_GO, .2))]));
  if (all.length) out.push(group('lines', 0, 0, [
    line('fill', `${curve(all)}L${all.at(-1)[0]} ${FLOOR}L${all[0][0]} ${FLOOR}Z`, { ramp: [FLOOR, CREST, [[0, faint(WATER, .14)], [1, faint(WATER, .62)]]] }),
    next.length > 1 && line('next', curve(next), { c: WATER, w: 6 }), seen.length > 1 && line('seen', curve(seen), { c: INK, w: 5 }),
  ], { clip: [0, CREST - 8, WIDE, FLOOR - CREST + 8, 4] }));
  out.push(line('floor', `M0 ${FLOOR}H${WIDE}`, { c: '#ffffff66', w: 2 }));
  return group('waves', LEFT, 0, out);
};
// Over it goes a row with the height and the way they're heading, every three hours. `within` finds words of size `z` their place in the graph itself: under the line, or over it on a flat day.
const ROW = () => BASE + 38, rowBox = (l, r) => [l, ROW() - 28, r, ROW() + 8];
const within = (c, l, r, z) => { const near = c.walls.filter(q => q[2] > l && q[0] < r), up = Math.min(...near.map(q => q[1])), y = Math.max(...near.map(q => q[3])) < FLOOR - 16 - .74 * z ? FLOOR - 16 : up - 6; return y - .74 * z < CREST - 4 ? null : { y, box: [l - 6, y - .8 * z, r + 6, y + 6] }; };
const waveWords = (m, v, c) => {
  const { d } = v, today = d.start === m.t0, name = 'Waves', out = [], none = c.all.length ? '' : m.surging ? 'Loading the waves…' : 'No wave forecast right now', at = none ? { y: FLOOR - 16, box: [16, FLOOR - 40, 110, FLOOR - 8] } : within(c, 22, 22 + wide(name, 29, 600), 29);
  if (at) out.push({ id: 'name', box: at.box, k: [words('name', 22, at.y, name, 29, { w: 600, f: PALE })] });
  if (none) { // clear of the time line
    const nx = today ? c.x(m.now) : -99, q = least([[WIDE / 2, .5], [nx + 28, 0], [nx - 28, 1]].map(([px, a], i) => spot(px, FLOOR - 30, wide(none, 31), 31, a, { cost: i })), [at.box, [nx - 14, CREST, nx + 14, FLOOR]], [0, CREST, WIDE, FLOOR], 40);
    out.push({ id: 'none', box: q.box, k: [words('say', q.x, q.y, none, 31, { a: q.a, f: SOFT })] });
  }
  for (const h of MARKS) {
    const t = d.start + h * HOUR, o = today && t <= m.now && nearest(m.buoy, t, HOUR / 2), q = m.f.hours.find(p => p.t === t), high = o ? o.h : q?.wave, dir = o?.dir ?? q?.waveDir, gone = t < m.now; if (high == null) continue;
    const say = [[num(high, 1), 600], [' m', 500]], px = c.x(t);
    out.push({ id: `n ${h}`, box: rowBox(px - 6 - wide(say, 31), px + 34), k: [words('high', px - 6, ROW(), say, 31, { a: 1, f: gone ? SOFT : INK }), dir != null && group('way', px + 21, ROW() - 10.5, [line('arrow', 'M0-9L6.5 7.5 0 4-6.5 7.5z', { f: WATER })], { s: 1.3, r: (dir + 180) % 360, o: gone ? .55 : 1 })] });
  }
  return out;
};
const waveSay = (v, c) => { // the waves at that moment: how high and how far apart in the row, and the biggest beside the dot
  const w = v.r.wave; if (!w || v.best) return null;
  const px = v.x(v.t), one = `${num(w.h, 1)} m`, two = [w.period != null && `${num(w.period)} s`, compass(w.dir)].filter(Boolean).join(' '), top = w.top == null ? '' : `Biggest ${num(w.top, 1)} m`, first = wide(one, 36, 600), all = first + (two ? 12 + wide(two, 29) : 0), tall = wide(top, 28);
  const left = px - 20 - Math.max(all, tall) > 6, x = left ? px - 20 - all : px + 20, far = left ? px - 20 - tall : px + 20, most = top && within(c, far, far + tall, 28);
  return { py: c.y(w.h), one, two, top, x, more: x + first + 12, most: most && { ...most, x: far }, boxes: [rowBox(x - 6, x + all + 6), ...(most ? [most.box] : [])] };
};

/* ---------- The sky and the tide ---------- */
const SKY = 848, DEEP = 172, HORIZON = 84, arcY = h => HORIZON - Math.sin(Math.max(h, -8) * Math.PI / 180) * HORIZON * .72;
export function tideShape(m, d) {
  const x = t => (t - d.start) / DAY * WIDE; if (!m.tide) return { x, y: () => 100, shown: [], walls: [] };
  const turns = m.tide.turns.filter(e => e.t > d.start - 7 * HOUR && e.t < d.start + DAY + 7 * HOUR), hi = Math.max(1.5, ...turns.map(e => e.h)), lo = Math.min(0, ...turns.map(e => e.h)), y = t => 122 - (m.tide.level(t) - lo) / (hi - lo) * 62;
  return { x, y, shown: turns.filter(e => e.t > d.start + HOUR && e.t < d.start + DAY - HOUR), walls: walls(px => y(d.start + px / WIDE * DAY), WIDE) };
}
const moons = (m, d) => orbs(d.start, d.start + DAY).filter(o => o.kind === 'moon').map(o => ({ ...o, x: Math.min(Math.max((o.t - d.start) / DAY * WIDE, 30), WIDE - 30) })).filter(o => d.start !== m.t0 || Math.abs(o.x - (m.now - d.start) / DAY * WIDE) > 30).map(o => ({ ...o, box: [o.x - 22, 12, o.x + 22, 56] })); // none where the sun is now
const skyPart = (m, v, c) => {
  const { d } = v, { x, y } = c, out = [], each = (a, b, step, f) => { const l = []; for (let t = a; t <= b; t += step) l.push(f(t)); return l; };
  const hours = m.f.hours.filter(h => h.t >= d.start && h.t <= d.start + DAY), take = k => hours.map(h => h[k] ?? null);
  out.push({ t: 's', id: 'air', x: 0, y: 0, w: WIDE, h: DEEP, r: 22, sky: { from: d.start, to: d.start + DAY, horizon: HORIZON, rem: 25.5, cloud: take('cloud'), low: take('low'), mid: take('mid'), high: take('high'), rain: take('rain'), wave: take('wave'), period: take('period'), sun: each(d.start, d.start + DAY, 600, t => +sunHeight(t).toFixed(2)), sea: each(d.start, d.start + DAY, 600, t => +y(t).toFixed(2)) } });
  const arc = (a, b, n) => curve(Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [x(t), arcY(sunHeight(t))]; }));
  out.push(line('path', arc(d.rise, d.set, 56), { c: '#ffffff99', w: 2.6, dash: [.1, 12] }));
  d.golden.forEach(([a, b], i) => out.push(line(`gold ${i}`, arc(a, b, 8), { c: GOLD, w: 6 })));
  for (const o of moons(m, d)) out.push(group(`moon ${o.t < d.start + DAY / 2 ? 'am' : 'pm'}`, o.x, 34, [dot('dark', 0, 0, 17, '#25395a'), line('face', moonFace(17, o.age).match(/ d="([^"]+)"/)[1], { f: '#f4ecd2' })], { r: -18, o: .85 }));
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
const STRIP = [8, 0, WIDE - 8, DEEP - 2], WORTH = { lake: 16, gold: 12, dawn: 12, name: 16 };
// What to call that day's golden hours while they're still to come: the evening's by its sunset or its big moonrise when that'll be a good one, and the morning's only when the sunrise will be.
const glows = (m, d) => {
  const i = m.days.indexOf(d), all = skies(m, i), fine = e => /Good|Great/.test(e?.rating), [[a, b], [c, z]] = d.golden, dawn = all.find(e => e.key === 'sunrise'), dusk = all.find(e => e.key === 'sunset'), g = pill(m, Math.max(m.now, c - 1)), moon = g.day === i && g.key === 'moonrise' ? g : null;
  return [fine(dawn) && { id: 'dawn', at: [a, b], one: 'Sunrise', rating: dawn.rating, two: span(a, b) }, moon ? { id: 'gold', at: [c, z], one: moon.name, rating: fine(moon) && moon.rating, two: moon.when } : { id: 'gold', at: [c, z], one: fine(dusk) ? 'Sunset' : 'Golden hour', rating: fine(dusk) && dusk.rating, two: span(c, z) }].filter(g => g && (i || m.now < g.at[1]));
};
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
  for (const { id, at: [a, b], one, two, rating } of glows(m, d)) {
    const long = wide(one, 27, 600), first = long + (rating ? 12 + starry(21) : 0), w = Math.max(first, wide(two, 26));
    add(id, [0, 1, -1, 1.6, -1.6].map((q, i) => { const px = edge(x((a + b) / 2) + q * (w / 2 + 20), w); return { x: px, box: [px - w / 2, 12, px + w / 2, 72], cost: i }; }), at => [
      words('one', at.x - first / 2, 34, one, 27, { w: 600, f: '#ffe3a3', halo: HALO }), rating && stars('rate', at.x - first / 2 + long + 12, 13, 21, rating, { on: '#ffd777', off: '#ffe3a3', edge: faint('#041e34', .55) }), words('two', at.x, 66, two, 26, { a: .5, halo: HALO }),
    ]);
  }
  if (m.tide) add('name', [[22, 146, 0], [WIDE - 22, 146, 1], [22, 38, 0], [330, 146, 0], [WIDE - 330, 146, 1]].map(([px, py, a], i) => spot(px, py, wide('Tide', 29, 600), 29, a, { cost: 2 * i })), at => [words('say', at.x, at.y, 'Tide', 29, { w: 600, a: at.a, f: PALE, halo: HALO })]);
  const taken = [...moons(m, d).map(o => o.box), ...(today ? [[nx - 14, 0, nx + 14, DEEP], [nx - 24, arcY(sunHeight(m.now)) - 22, nx + 24, arcY(sunHeight(m.now)) + 22]] : [])];
  // `now` tries each of its spots, and the rest keep clear of it. Words with no room stay away and, if they were the next turn's, `now` says when it comes.
  const next = m.tide?.turns.find(e => e.t > m.now), tries = [false, true].flatMap(until => { const q = say(until); return q ? q.spots.map(at => ({ ...least([at], taken, STRIP, 2), s: q.s, until })).map(at => ({ ...at, cost: at.cost + c.walls.reduce((s, b) => s + over(at.box, b), 0) / 30 })).filter(at => at.cost < 40) : []; });
  const best = (tries.length ? tries : [null]).map(n => {
    const all = lay(items.map(q => { const own = q.turn && q.turn === next; return { ...q, spots: own && n?.until ? [] : n ? q.spots.filter(p => over(p.box, n.box) < 3) : q.spots, worth: own ? n?.until ? 8 : 24 : WORTH[q.id] ?? 14 }; }), n ? [...taken, n.box] : taken);
    return { ...all, n, cost: all.cost + (n?.cost ?? 0) };
  }).reduce((a, b) => b.cost < a.cost ? b : a);
  if (best.n) c.now = best.n;
  return best.on.map(({ id, k }, i) => ({ id, box: best.at[i].box, k: k(best.at[i]) }));
};

/* ---------- The time line, down all three graphs ---------- */
// What VoiceOver says there. Cape Moreton's reading and a southerly on its way go last, because they aren't about the wind here.
const aloud = (m, v, say, swell, tide) => {
  const now = v.live && v.d.start === m.t0, far = now && m.cape?.findLast(o => o.t <= m.now && m.now - o.t < 1.5 * HOUR);
  return [say?.one, say?.two, swell && `Waves ${swell.one}`, swell?.two, swell?.top, tide?.s.map(([text]) => text).join(''), v.live ? clock(v.t) : at12(v.t), far && `Cape Moreton ${speed(far.speed)} kn ${compass(far.dir)}`.trim(), now && southerly(m)].filter(Boolean).join(', ');
};
const cursorPart = (m, v, say, swell, tide, barred) => {
  const frame = box('frame', 0, NUMBERS - 36.4, WIDE, FLOOR + 77.8 - NUMBERS, 22, '#ffffff00', { edge: [INK, 4], o: 0, on: 'wind', lit: { o: 1 } }); // round the graphs while the remote's on them, as round the sky. There's just room for it between the words above and below
  if (v.best) return group('cursor', LEFT, 0, [frame]);
  const px = v.x(v.t), hold = Math.min(Math.max(px, 76), WIDE - 76), ring = ['#04263f', 4];
  const up = sunHeight(v.t);
  return group('cursor', LEFT, 0, [
    frame, up > -1 && group('day', 0, SKY, [group('sun', px, arcY(up), [dot('glow', 0, 0, 74, '#ffffff00', { glow: [[0, '#fff3c4d9'], [.35, '#ffe9a85c'], [1, '#ffe9a800']] }), dot('disc', 0, 0, 18, '#fff6d6')])], { clip: [0, 0, WIDE, DEEP, 22] }),
    !v.live && midnight(v.t) === m.t0 && line('was', `M${v.x(m.now)} ${ROOF - 13}V${FLOOR}M${v.x(m.now)} ${SKY}V${SKY + DEEP}`, { c: '#ffffff73', w: 2.4 }),
    group('line', px, 0, [barred && box('over', -1.5, FOOT - 31, 3, 33, 1.5, INK), box('up', -1.5, ROOF - 13, 3, FLOOR - ROOF + 13, 0, INK), box('down', -1.5, SKY, 3, DEEP, 0, INK)]),
    say && group('blow', px, say.py, [dot('dot', 0, 0, 11, INK, { edge: ring })]), swell && group('swell', px, swell.py, [dot('dot', 0, 0, 11, INK, { edge: ring })]), tide && group('level', px, SKY + tide.py, [dot('dot', 0, 0, 11, INK, { edge: ring })]),
    say && words('knots', say.x, say.y, say.one, 36, { w: 600, a: say.a, halo: HALO }), say?.two && words('gusts', say.x, say.y + 34, say.two, 28, { a: say.a, halo: HALO }),
    swell && words('high', swell.x, ROW(), swell.one, 36, { w: 600, halo: HALO }), swell?.two && words('beat', swell.more, ROW(), swell.two, 29, { f: PALE, halo: HALO }), swell?.most && words('most', swell.most.x, swell.most.y, swell.top, 28, { halo: HALO }),
    tide && words('tide', tide.x, SKY + tide.y, tide.s, 27, { a: tide.a, halo: HALO }),
    group('pill', hold, SKY - 24, [
      group('grown', 0, 0, [ // it grows while the remote's on either of the two places that move the time
        ['wind', 'sky'].map(on => group(`ways ${on}`, 0, 0, [line('back', 'M-90-9L-99 0L-90 9', { c: INK, w: 5 }), line('on', 'M90-9L99 0L90 9', { c: INK, w: 5 })], { o: 0, on, lit: { o: 1 } })),
        box('plate', -76, -21, 152, 42, 21, INK), words('say', 0, 10, v.live ? clock(v.t) : at12(v.t), 28, { w: 600, a: .5, f: DARK }),
      ], { on: 'sky', lit: { s: 1.18 } }),
    ], { on: 'wind', lit: { s: 1.18 } }),
  ], { say: aloud(m, v, say, swell, tide) });
};
const hoursPart = (s, v) => { const px = v.best ? null : Math.min(Math.max(v.x(v.t), 76), WIDE - 76); return group('hours', LEFT, 0, MARKS.map(h => { const x = v.x(v.d.start + h * HOUR); return words(`h ${h}`, x, FLOOR + 33, at12(v.d.start + h * HOUR), 26, { a: .5, f: SOFT, o: px != null && Math.abs(x - px) < (/^(wind|sky)$/.test(s.on) ? 162 : 128) ? 0 : 1 }); })); };

/* ---------- The sky, while the remote's on it ---------- */
// A press opens the next golden hour from the time that's showing, or a big moonrise if that's the better of the two. From tomorrow's best times it's that evening's.
export const aim = (m, s) => { const { key, day } = pill(m, s.t ?? (s.day ? m.days[1].start + 12 * HOUR : m.now)); return skies(m, day).map(e => ({ ...e, day })).find(e => e.key === key); };
const aimAt = (m, s, v, c, list, level, moon) => { // what it'll open, and where that goes: in place of its own words, over its own time if those had no room, or at the end of today if it's tomorrow
  const e = aim(m, s), here = e.day === s.day, say = `${e.name}${here ? '' : ' tomorrow'}`, w = wide(say, 28, 600) + (e.rating ? 12 + starry(21) : 0) + 74, own = here ? list.find(l => l.id === (e.key === 'sunrise' ? 'dawn' : 'gold')) : null;
  const edge = x => Math.min(Math.max(x, 14 + w / 2), WIDE - 14 - w / 2), to = edge(own ? (own.box[0] + own.box[2]) / 2 : here ? c.x(e.t) : WIDE), px = v.best ? null : v.x(v.t), line = px == null ? [] : [[px - 12, 0, px + 12, DEEP]];
  const at = x => ({ x, box: [x - w / 2, 12, x + w / 2, 60], cost: Math.abs(x - to) / 40 }), taken = [...line, ...(level ? [level.box] : []), ...moon], first = least([at(to)], taken, STRIP, 6);
  const best = first.cost ? least([to, ...Array.from({ length: WIDE / 16 }, (_, i) => i * 16), ...line.flatMap(([l, , r]) => [r + 12 + w / 2, l - 12 - w / 2])].map(x => at(edge(x))), taken, STRIP, 6) : first; return { e, say, w, x: best.x, hides: [best.box, ...(own ? [own.box] : [])] };
};
const aimPart = (v, { e, say, w, x }, tide) => group('aim', LEFT, SKY, [
  box('frame', 0, 0, WIDE, DEEP, 22, '#ffffff00', { edge: [INK, 5], o: 0, on: 'sky', lit: { o: 1 } }),
  group('goal', x, 36, [box('plate', -w / 2, -24, w, 48, 24, '#f5f9fa', { shade: [faint('#000812', .5), 8, 22] }), words('say', -w / 2 + 24, 10, say, 28, { w: 600, f: DARK }), e.rating && stars('rate', -w / 2 + 36 + wide(say, 28, 600), -11, 21, e.rating, ON_LIGHT), line('on', `M${w / 2 - 30}-8L${w / 2 - 22} 0L${w / 2 - 30} 8`, { c: DARK, w: 4.4 })], { o: 0, on: 'sky', lit: { o: 1 } }),
], { on: 'sky', say: [`${say} at ${at12(e.t)}`, e.rating && outOf3(e.rating), tide && `Tide ${tide.s.map(([text]) => text.trim()).join(' ')}`].filter(Boolean).join(', ') });

/* ---------- Where the remote can go ---------- */
const VIEWS = { likes, radar, sky: horizon }; // what can take the day's place on the right
export const half = (m, s) => !s.view && halves(m).length ? side(m, s.set) : ''; // the half of the switch that's showing, if there is one
export const spots = (m, s) => {
  const acts = up(m, side(m, s.set)); settleIn(acts.length);
  return {
    ...Object.fromEntries(tabs().map(({ id, x, w }) => [id, [LEFT + x, 64, w, 66]])),
    ...(VIEWS[s.view]?.spots(m, s) ?? { ...Object.fromEntries([...halves(m).map(({ id, x, w }) => [id, [LEFT + x, 146, w, 44]]), ...acts.map((k, i) => { const { x, y, w, h } = cardAt(acts.length, i); return [k, [x, y, w, h]]; })]), wind: [LEFT, NUMBERS - 38, WIDE, FLOOR + 40 - NUMBERS + 38], sky: [LEFT, SKY, WIDE, DEEP] }),
  };
};

/* ---------- The whole screen ---------- */
// Each part remembers what it was made from, so a swipe along the graph only redraws what moves.
let was = {}, board = []; // and the day's own parts as they last were
const part = (name, key, make) => { if (was[name]?.key !== key) was[name] = { key, value: make() }; return was[name].value; };
// `s` also has the `view` in the day's place, if there is one: the radar, the switches, or the sky towards a sunset. The map stays, and shows right now, or tomorrow for tomorrow's sky.
export function screen(m, s, trouble) {
  m.live ??= reading(m); const set = side(m, s.set); s = { ...s, set }; settleIn(up(m, set).length);
  if (s.view) s = { ...s, day: s.view === 'sky' ? s.day : 0, t: null, rest: true };
  const v = { ...look(m, s), x: q => (q - v.d.start) / DAY * WIDE }, d = v.d, times = v.best ? timesOn(d, m.f.at) : v.r.h, { lake } = times, bank = v.best ? bankOn(m, times.bank, undefined, 1) : bankOn(m, times.bank, s.t ?? null), walk = m.acts.includes('walk') ? times.walk : null, change = v.live && v.d.start === m.t0 && m.change;
  // It's worth a pin wherever something in this set has a star, and for today's dog walk with either set. The path shows with the shore's, and its own five have their spots besides, while the remote's on them.
  const pins = [...v.acts, ...(v.best || v.acts.includes('walk') ? [] : ['walk'])].map(k => its(v.rates, k)).filter(p => p && !p.none && p.rating !== 'Poor'), path = set === 'shore' && v.acts.some(k => /run|bike/.test(k)), only = v.focus && land(v.focus) ? its(v.rates, v.focus) : null;
  const left = [
    group('map', 0, 0, [rose(v.r.wind, m.now, m.waiting, change), part('beaches', `${m.beaches.map(b => b.name)} ${pins.map(p => p.activity + at(m.beaches, p) + p.rating)} ${JSON.stringify([lake, bank, walk, path, only && [only.activity, only.where, only.rating]])}`, () => beaches(m.beaches, pins, { lake, bank, walk }, path, only))]),
    timePart(m, v), headPart(m, s, v),
  ], all = { sea: sea(m.beaches, v.r.wind, v.r.wave, v.t), on: v.top?.activity ?? 'wind' };
  if (s.view) { // the day waits, unseen, for its turn
    const hidden = part('hidden', `${m.t0} ${s.view}`, () => board.map(p => ({ ...p, o: 0 })));
    return { ...all, parts: [...left, ...hidden, group('panel', LEFT, 0, s.view === 'radar' ? radar.panel(m.wet.long) : s.view === 'sky' ? horizon.panel(m, s) : likes.panel(m.acts))] };
  }
  const now = `${m.id} ${s.day}`, w = part('shape', now, () => windShape(m, d)), u = part('wave shape', now, () => waveShape(m, d)), q = part('tide shape', now, () => tideShape(m, d));
  const slot = `${now} ${v.slot && [v.slot.activity, v.slot.from, v.slot.to]}`, onWind = part('wind words', now, () => windWords(m, v, w)), onWaves = part('wave words', now, () => waveWords(m, v, u)), onSky = part('sky words', now, () => skyWords(m, v, q));
  // What the time line says. For right now, the words on the graphs already keep clear of it.
  const px = v.x(v.t), find = (say, c, taken, room, touch) => say && { ...say, ...(v.live ? c.now : least(say.spots, taken, room, touch)) }, blow = find(windSay(v, w), w, [...w.walls, ...w.veil], graph(), TOUCH), swell = waveSay(v, u), level = find(tideSay(m, v, q), q, q.walls, STRIP);
  const line = v.best ? [] : [[px - 8, 0, px + 8, TALL]], off = (id, y, list, boxes) => { const hit = [...line, ...boxes], key = list.map(l => +hit.some(b => over(l.box, b) > 2)).join(''); return part(`${id} seen`, `${slot} ${key}`, () => labels(id, y, list, hit)); };
  const l = part('through', `${slot} ${v.focus} ${set}`, () => lane(m, v, set)), goal = aimAt(m, s, v, q, onSky, level, part('moons', now, () => moons(m, d).map(o => o.box)));
  board = [
    titlePart(m, v, set, trouble), cardsPart(m, v), part('lane', `${slot} ${v.focus} ${set}`, () => lanePart(m, v, l)),
    part('wind', slot, () => windPart(m, v, w)), part('waves', slot, () => wavePart(m, v, u)), part('sky', now, () => skyPart(m, v, q)), hoursPart(s, v), off('wind words', 0, onWind, blow ? [blow.box] : []), off('wave words', 0, onWaves, swell?.boxes ?? []), off('sky words', SKY, onSky, [...(level ? [level.box] : []), ...(s.on === 'sky' ? goal.hides : [])]), cursorPart(m, v, blow, swell, level, l?.list?.length > 0), aimPart(v, goal, level),
  ];
  return { ...all, parts: [...left, ...board, group('panel', LEFT, 0, [])] };
}
