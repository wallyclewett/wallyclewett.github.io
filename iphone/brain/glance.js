// What the Mac's menu bar and its panel say: the wind now, the sea, the UV, what's good right now, and the rest of the plan.
// It's all the page's own answers, put into words here, so the app only has to show them: see ../../mac/README.md.
import { finest, its, lost, ratedAt, tops } from '../../wallyweather/ahead.js';
import { DAY, HOUR, at12, compass, num, speed, units } from '../../wallyweather/format.js';
import { reading } from '../../wallyweather/local.js';
import { calmAir } from '../../wallyweather/rose.js';
import { MANY } from '../../wallyweather/stars.js';
import { PASSAGE, lines } from '../../wallyweather/thirds.js';
import { sunNext, uvBand } from '../../wallyweather/words.js';
import { SIDES, cap, nameOf, place, timeOf, up, worth } from '../../apple-tv/brain/look.js';

const LASTS = HOUR, FADES = 3 * HOUR; // how old a reading can be and still pass for the wind now (see ../../watch/brain/then.js), and how old before it's not worth a mention

// The menu bar, from now on: [{ until, text, to, say, old }, …]. Each is good until its time, so a number left up with no news never passes for a new one.
// `to` is the way the wind's blowing in degrees, or null when there's too little to have one.
function bar(m) {
  const t = m.here?.at(-1)?.t, w = t && reading(m, t < m.now ? t : null).wind; if (!w?.seen) return [];
  const n = speed(w.speed), at = at12(t), from = calmAir(w) ? null : w.dir, to = from == null ? null : (from + 180) % 360, knots = units.knots ? n === '1' ? 'knot' : 'knots' : 'km/h', blow = `${calmAir(w) ? 'Calm on the Passage' : `Wind on the Passage ${n} ${knots} ${compass(from)}`.trim()} at ${at}`;
  return [{ until: t + LASTS, text: n, to, say: blow }, { until: t + FADES, text: `${n} at ${at}`, to, say: `${blow}, and nothing since`, old: true }, { until: t + DAY, text: '', to: null, say: `No wind reading since ${at}`, old: true }];
}

// The wind, as the iPhone's first screen has it: see now() in ../../wallyweather/phone.js.
function air(m, { wind: w, gust }) {
  return { ...(w && { speed: w.speed, dir: w.dir }), head: m.change ? `Southerly by ${at12(m.change.by)}` : w ? PASSAGE : 'No wind reading', news: !!m.change, more: lines(w, gust, m.cape, m.now) };
}

// The waves, the tide and the UV, in the page's words.
function cells(m, { h, wave, tide }) {
  const turns = m.tide?.turns ?? [], next = turns.find(e => e.t > m.now), near = [...turns.filter(e => Math.abs(e.t - m.now) < 14 * HOUR).map(e => e.h), tide], [low, high] = [Math.min(...near), Math.max(...near)], uv = h.uv == null ? null : Math.max(0, Math.round(h.uv)), sun = sunNext(m.now, m.f.at), none = ['Not available'];
  return [
    { key: 'waves', name: 'Waves', ...(wave ? { value: num(wave.h, 1), unit: 'm', sea: { h: wave.h, period: wave.period }, more: [[wave.period != null && `${num(wave.period)} seconds`, compass(wave.dir)].filter(Boolean).join(', '), wave.top != null && `Biggest ${num(wave.top, 1)} m`].filter(Boolean) } : { more: none }) },
    { key: 'tide', name: 'Tide', ...(tide != null && next ? { value: num(tide, 1), unit: 'm', full: (tide - low) / (high - low || 1), rising: next.high, more: [`${next.high ? 'Rising' : 'Falling'} to ${num(next.h, 1)} m`, `${next.high ? 'High' : 'Low'} at ${at12(next.t)}`] } : { more: none }) },
    { key: 'uv', name: 'UV', ...(uv != null ? { value: uvBand(uv).name, band: uvBand(uv).key, n: uv, more: [sun && `${sun.name} from ${at12(sun.t)}`, sun?.tomorrow ? 'tomorrow' : `UV ${uv}`].filter(Boolean) } : { more: none }) },
  ];
}

// What's good right now, then what's still to come today. Once that's over it's tomorrow's, and after dark there's only the one list.
function lists(m) {
  const on = SIDES.flatMap(s => up(m, s)); if (!on.length) return [{ none: 'Every activity is off' }];
  const { dark, all } = ratedAt(m), many = p => MANY[p.rating], best = (list, n) => list.toSorted((a, b) => worth(b) - worth(a)).slice(0, n), row = (p, say) => ({ key: p.activity, name: nameOf(p.activity), rating: p.rating, say });
  const now = on.map(a => its(all, a)), some = now.filter(p => many(p) > 0 && !lost(p)), good = some.filter(p => many(p) > 1), top = dark ? [] : best(good.length ? good : some, 4).sort((a, b) => many(b) - many(a));
  // When each of those stops being as good as it is now.
  const until = new Map(top.map(p => { const s = finest(m, p.activity, 0); return [p.activity, s && !s.none && !s.now && s.from <= m.now && s.rating === p.rating && s.beach === p.beach ? s.to : 0]; })), till = p => until.get(p.activity) ? `, until ${at12(until.get(p.activity))}` : '';
  // A day's plan, as the graphs mark it, less whatever's good from now until then. With none of that left, it's the best of the shore's times.
  const ahead = (i, n) => { const coming = l => l.filter(p => !p.none && !p.over && !p.spare && p.from > m.now && !(until.get(p.activity) >= p.from)), plan = coming(m.plans[i]); return best(plan.length ? plan : coming(tops(m, i)), n).sort((a, b) => a.from - b.from).map(p => row(p, `${timeOf(p, m.now)}, ${place(p)}`)); };
  const day = (i, n) => ({ head: ['Later today', 'Tomorrow'][i], rows: ahead(i, n), none: `Nothing worth the trip ${i ? 'tomorrow' : 'today'}` });
  if (dark) return [dark > m.days[0].set ? day(1, 5) : { ...day(0, 5), head: 'Today' }];
  const later = day(0, 3); return [{ head: 'Right now', rows: top.map(p => row(p, cap(place(p)) + till(p))), none: 2 * now.filter(lost).length > now.length ? 'No forecast right now' : 'Nothing worth the trip right now' }, later.rows.length ? later : day(1, 3)];
}

// Everything, or nothing at all before the first feed is in.
export function glance(m, trouble) {
  const r = reading(m), some = r.wind || r.h.uv != null; if (!some && !trouble) return null;
  return { unit: units.knots ? 'kn' : 'kmh', wind: air(m, r), cells: cells(m, r), lists: some ? lists(m) : [{ none: 'No forecast right now' }], trouble, bar: bar(m) };
}
