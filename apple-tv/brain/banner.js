// The pictures for the Apple TV's home screen, on show while Wally Weather is picked in the top row: right now, then today and tomorrow.
import { sunHeight, moonAt } from '../../wallyweather/model.js';
import { finest, topPick } from '../../wallyweather/ahead.js';
import { whyNot } from '../../wallyweather/words.js';
import { moonFace } from '../../wallyweather/icons.js';
import { HOUR, at12, clock, compass, num, speed, breeze } from '../../wallyweather/format.js';
import { group, box, dot, line, act, words, wide, curve, faint, stars, starry } from './scene.js';
import { look, onNow, nameOf, saying, place, timeOf } from './look.js';
import { TONE } from './map.js';

const W = 1740, H = 560;                            // what's laid out here. Some versions of tvOS ask for more round the edges, which gets only sky and sea
const LONG = 15 * HOUR, PER = W / LONG;             // how much time it covers, and points to a second
const HORIZON = 268, arcY = h => HORIZON - Math.sin(Math.max(h, -8) * Math.PI / 180) * 268 * .7;
const SOFT = '#d8e9f2', WIND = '#ff8a4a', LAKE = '#5fe9d6', FOOT = 516, STARS = { on: '#ffc247', off: '#d9c48f', edge: faint('#03182c', .5) };
const each = (a, b, step, f) => Array.from({ length: Math.floor((b - a) / step + 1e-6) + 1 }, (_, i) => f(a + i * step));

// The sky, with the tide as the sea, from `from` for fifteen hours. `more` is how far it goes on past the sides, and past the top and bottom.
function backdrop(m, from, [side, over]) {
  const x = t => (t - from) * PER, start = from - side / PER, end = from + LONG + side / PER, ends = m.tide?.turns.filter(e => e.t > start - 7 * HOUR && e.t < end + 7 * HOUR).map(e => e.h) ?? [];
  const [hi, lo] = [Math.max(...ends), Math.min(...ends)], y = t => m.tide ? 322 - (m.tide.level(t) - lo) / (hi - lo) * 92 : 290, hour = k => each(start, end, HOUR, t => m.f.at(t)[k] ?? null);
  const suns = m.days.map((d, i) => [i, Math.max(d.rise, start), Math.min(d.set, end)]).filter(([, a, b]) => b - a > HOUR);
  return { x, y, k: [
    { t: 's', id: 'air', x: -side, y: -over, w: W + 2 * side, h: H + 2 * over, r: 0, sky: { from: start, to: end, horizon: HORIZON + over, rem: 44, cloud: hour('cloud'), low: hour('low'), mid: hour('mid'), high: hour('high'), rain: hour('rain'), wave: hour('wave'), period: hour('period'), sun: each(start, end, 600, t => +sunHeight(t).toFixed(2)), sea: each(start, end, 600, t => +(y(t) + over).toFixed(2)) } },
    suns.map(([i, a, b]) => line(`path ${i}`, curve(each(a, b, 900, t => [x(t), arcY(sunHeight(t))])), { c: '#ffffff99', w: 3, dash: [.1, 14] })),
    line('foot', `M${-side} 290H${W + side}V${H + over}H${-side}Z`, { ramp: [290, 626, [[0, '#03182c00'], [.3, '#03182c9e'], [.67, '#03182cc7'], [1, '#03182cc7']]] }),
  ] };
}
// Along the foot: what to do, the wind, and the tide or the day's weather. Each is a big line over a small one.
const small = (id, x, y, s, room, z, w, f) => { const now = wide(s, z, w); return words(id, x, y, s, now > room ? z * room / now : z, { w, f }); };
// The same with stars after its first words: "Sail, three stars, from 2 pm".
const starred = (id, x, y, [s, rating, more = ''], room, z, w, f) => {
  const long = z => wide(s, z, w) + .32 * z + starry(.76 * z) + (more ? .3 * z + wide(more, z, w) : 0), k = Math.min(1, room / long(z)), size = z * k, first = wide(s, size, w) + .32 * size;
  return group(id, x, y, [words('say', 0, 0, s, size, { w, f }), stars('rate', first, -.745 * size, .76 * size, rating, STARS), more && words('more', first + starry(.76 * size) + .3 * size, 0, more, size, { w, f })]);
};
const put = (id, x, y, s, ...more) => (Array.isArray(s) ? starred : small)(id, x, y, s, ...more);
function foot([doing, [one, two]], { knots, dir, say }, [title, more]) {
  const [a, b, c] = [56, 706, 1268], number = knots == null ? '–' : speed(knots), n = wide(number, 132, 600, 'semi') + 22, way = dir == null ? '' : ` ${compass(dir)}`, blow = `knots${way}`;
  return [
    group('doing', a + 64, FOOT - 64, [dot('ring', 0, 0, 69, '#ffffff', { shade: ['#000a1666', 10, 30] }), dot('disc', 0, 0, 64, TONE[doing.tone]), act('act', doing.activity, 0, 0, 128)]),
    put('one', a + 154, FOOT - 64, one, 452, 50, 600, '#ffffff'), small('two', a + 154, FOOT - 19.8, two, 452, 33, 500, SOFT),
    words('knots', b, FOOT - 5.2, number, 132, { w: 600, face: 'semi', track: -.03 }), words('blow', b + n, FOOT - 64, blow, 50, { w: 600 }), put('say', b + n, FOOT - 19.8, say, c - b - n - 30, 33, 500, SOFT),
    dir != null && group('way', b + n + wide(blow, 50, 600) + 36, FOOT - 82, [line('arrow', 'M0-9L6.5 7.5 0 4-6.5 7.5z', { f: WIND })], { s: 2, r: (dir + 180) % 360 }),
    small('title', c, FOOT - 64, title, 416, 50, 600, '#ffffff'), small('more', c, FOOT - 19.8, more, 416, 33, 500, SOFT),
  ];
}

function rightNow(m, more) {
  const v = look(m, { day: 0, t: null, rest: true }), { now } = m, r = v.r, [today] = m.days, up = sunHeight(now) > -1, sail = m.acts.includes('sail') && finest(m, 'sail', 0);
  const from = !up && now > today.set ? now - 3 * HOUR : Math.min(Math.max(today.start + 5 * HOUR, now - 13.5 * HOUR), now - 1.5 * HOUR), { x, y, k } = backdrop(m, from, more), nx = x(now), ny = y(now);
  const soon = topPick(m, +(now > today.set)), top = v.top, poor = !top || top.none || top.rating === 'Poor', lake = !v.dark && top?.beach.lake && m.f.at(now).lake; // after dark it looks ahead to the morning
  const doing = v.dark || poor ? soon && [soon, [[nameOf(soon.activity), soon.rating], `${now > today.set ? 'Tomorrow' : 'Today'}, ${timeOf(soon, now)}`]]
    : [top, [[nameOf(top.activity), top.rating], lake?.on ? `${place(top)} until ${at12(lake.to)}` : soon?.activity === top.activity && soon.from <= now ? `${timeOf(soon, now)}, ${place(top)}` : saying(m, v, top)]];
  const { activity, rating } = doing?.[0] ?? top ?? { activity: 'swim' }, tide = m.tide?.turns.find(e => e.t > now), moon = !up && moonAt(now), left = nx > 1540;
  return { id: 'now', k: [group('now', ...more, [
    k, lake?.on && line('lake', curve(each(lake.from, lake.to, 600, t => [x(t), y(t)]).filter(q => q[0] >= -more[0] && q[0] <= W + more[0])), { c: LAKE, w: 8 }),
    up ? group('sun', nx, arcY(sunHeight(now)), [dot('glow', 0, 0, 130, '#ffffff00', { glow: [[0, '#fff3c4f2'], [.35, '#ffe9a866'], [1, '#ffe9a800']] }), dot('disc', 0, 0, 32, '#fff6d6')])
      : moon.height > 0 && group('moon', nx, arcY(moon.height), [dot('dark', 0, 0, 30, '#25395a'), line('face', moonFace(30, moon.age).match(/ d="([^"]+)"/)[1], { f: '#f4ecd2' })], { r: -18 }),
    dot('level', nx, ny, 13, '#0a2233', { edge: ['#ffffff', 5] }), words('time', nx + (left ? -24 : 24), ny + 42, clock(now), 33, { w: 600, a: +left }),
    foot([{ activity, tone: (rating ?? 'none').toLowerCase() }, doing?.[1] ?? ['Nothing good today', top && !top.none ? whyNot(top, null, true) : '']],
      { knots: r.wind?.speed, dir: r.wind && r.wind.speed >= 1 ? r.wind.dir : null, say: !r.wind ? 'Not available' : sail && !sail.none && sail.from > now ? ['Sail', sail.rating, `from ${at12(sail.from)}`] : r.gust != null ? `Gusts ${speed(r.gust)}` : breeze(r.wind.speed) },
      tide ? [`${num(r.tide, 1)} m and ${tide.high ? 'rising' : 'falling'}`, `${tide.high ? 'High' : 'Low'} tide ${at12(tide.t)}`] : [r.temp == null ? '' : `${num(r.temp)}°`, '']),
  ])] };
}

// A whole day, with everything worth doing at its best time.
function wholeDay(m, i, more) {
  const d = m.days[i], plan = onNow(m).map(a => finest(m, a, i)).filter(p => p && !p.none).sort((a, b) => a.from - b.from), best = topPick(m, i), w = d.words, name = ['Today', 'Tomorrow'][i]; if (!best || w.max == null || d.peak?.speed == null) return null;
  const { x, k } = backdrop(m, d.start + 5 * HOUR, more), at = plan.map(p => x((p.from + p.to) / 2)), when = plan.map(p => timeOf(p, m.now)), long = when.map(s => wide(s, 27, 600) + 28);
  for (let n = 0; n < 60; n++) for (let j = 0; j < at.length; j++) { // eases them apart
    if (j) { const push = (Math.max(164, (long[j] + long[j - 1]) / 2 + 12) - at[j] + at[j - 1]) / 2; if (push > 0) { at[j - 1] -= push; at[j] += push; } }
    const edge = Math.max(100, long[j] / 2 + 24); at[j] = Math.min(Math.max(at[j], edge), W - edge);
  }
  return { id: name.toLowerCase(), k: [group(name, ...more, [
    k, words('name', 56, 90, name, 60, { w: 600, shade: ['#021a2ecc', 2, 22] }),
    plan.map((p, j) => group(p.activity, at[j], 166, [box('plate', -long[j] / 2, 53, long[j], 40, 20, '#03182c99'), words('when', 0, 82.5, when[j], 27, { w: 600, a: .5 }), dot('ring', 0, 0, 45, '#ffffff', { shade: ['#000a1666', 8, 22] }), dot('disc', 0, 0, 41, TONE[p.rating.toLowerCase()]), act('act', p.activity, 0, 0, 82)])),
    foot([{ activity: best.activity, tone: best.rating.toLowerCase() }, [[nameOf(best.activity), best.rating], `${timeOf(best, m.now)}, ${place(best)}`]], { knots: d.peak.speed, dir: d.peak.dir, say: `Strongest around ${at12(d.peak.t)}` }, [`Top of ${num(w.max)}°`, `${w.sky.split('. ')[1].replace(/\.$/, '')}`]),
  ])] };
}
// The pictures, `w` by `h` points.
export function banner(m, w = W, h = H) {
  if (!m.f.hours.some(q => q.speed != null)) return [];
  const more = [(w - W) / 2, (h - H) / 2];
  return [rightNow(m, more), m.now < m.days[0].set - 1.5 * HOUR && wholeDay(m, 0, more), wholeDay(m, 1, more)].filter(Boolean).map(b => ({ ...b, w, h }));
}
