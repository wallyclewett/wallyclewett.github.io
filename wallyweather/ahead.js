// How each activity rates at any moment, its best time from here on, and its stars through the day. Every screen asks here, so they can't disagree.
import { SHORE, moment, shoreNow, shoreBest, best } from './shore.js';
import { rate, rank, lasting, plan, restar, shortest } from './rules.js';
import { there } from './thirds.js';
import { reading, asHour } from './local.js';
import { HOUR } from './format.js';

const HALF = HOUR / 2, ORDER = ['Poor', 'Fair', 'Good', 'Great'], good = p => /Good|Great/.test(p?.rating), above = (a, b) => ORDER.indexOf(a.rating) > ORDER.indexOf(b.rating);
const NOT_WALK = new Set(['surf', 'swim', 'paddle', 'sail', 'pool']);
export const land = a => SHORE.includes(a), goes = (m, a) => land(a) ? !m.off.has(a) : m.acts.includes(a); // is it one of the shore's own six, and is it switched on?
export const its = (list, a) => list.find(p => p.activity === a), lost = p => p.none && !p.steps?.length; // `lost` is having no forecast to go by
// Worked out when something asks, then kept for as long as the outlook it came from.
const kept = new WeakMap(), once = (m, key, work) => { const have = kept.get(m) ?? kept.set(m, new Map()).get(m); if (!have.has(key)) have.set(key, work()); return have.get(key); };
// The watch draws dozens of moments from one outlook, its `kin`, so they share the forecast's ratings.
const rated = (m, t, day) => once(m.kin ?? m, `rated ${t}`, () => rate(m.f.at(t), day, m.beaches, m.off, m.crafts));

// Everything that's on, at `t` or right now. After dark, right now is the next sunrise. Each is only worked out once. An outlook with `only` a beach's name keeps the shore's to what's there: see beachcard.js.
export function ratedAt(m, t = null) {
  const [a, b] = m.days, dark = t != null ? null : m.now < a.first ? a.rise : m.now > a.set ? b.rise : null, when = t ?? dark, at = when ?? m.now;
  return { dark, ...once(when == null ? m : m.kin ?? m, `at ${when}`, () => {
    const day = m.days.findLast(d => at >= d.start) ?? a, h = asHour(reading(m, when)), own = SHORE.filter(k => goes(m, k)), full = own.length && moment(h, m.f.at);
    return { at, day, all: [...rate(h, day, m.beaches, m.off, m.crafts), ...own.map(k => shoreNow(k, full, day, m.only))] };
  }) };
}
// The day's best time for each of the shore's, and for a dog walk. The plan covers the rest. `i` is 0 for what's left of today, and 1 for tomorrow.
export const tops = (m, i) => once(m, `tops ${i}`, () => {
  const day = m.days[i], at = m.f.at, from = i ? 0 : m.now, live = i ? null : asHour(reading(m, null)); // the half hour we're in goes by what's been measured
  const dog = t => { const h = live && t <= from ? live : at(t), p = its(rate(h, day, m.beaches, NOT_WALK), 'walk'); return p && !p.none && { h, score: p.score, part: p.part, beach: p.beach }; };
  return [...SHORE.filter(a => goes(m, a)).map(a => shoreBest(a, day, at, from, live, m.only)), ...m.acts.includes('walk') ? [best('walk', day, from, dog, .35) ?? { activity: 'walk', none: true, rating: 'Poor', steps: [] }] : []];
});

// The best of one activity's times: from now until dark, or tomorrow. `now` marks one that's as good as it gets this minute, and `none` a day to skip. Null when today has no more.
export const finest = (m, a, i) => once(m, `${a} ${i}`, () => {
  const { all, dark, day } = ratedAt(m), p = its(all, a);
  if (land(a) || a === 'walk') { const s = its(tops(m, i), a); return !i && !dark && above(p, s) ? { ...p, now: true } : s; }
  const q = its(m.plans[i], a); let s = q.over ? q.later : q; if (i || dark) return s ?? null;
  const at = t => its(rated(m, t, day), a), run = good(p) && (lasting(p, m.now, day, m.f.at, m.plans[0]) ?? { ...p, from: m.now, to: day.set }); // good now, and until when
  // The best stretch to come before dark, with stars for the whole of it: one that's long enough first, then the most stars, then the soonest.
  const least = shortest(a), size = s => Math.min(s.to - s.from, least), beats = (n, s) => size(n) >= least !== size(s) >= least ? size(n) >= least : above(n, s) || !above(s, n) && size(n) > size(s);
  const soon = () => {
    let top = null; for (let t = Math.ceil(m.now / HALF) * HALF; t < day.set; t += HALF) {
      const r = at(t), n = good(r) && lasting(r, t, day, m.f.at, []); if (!n || !good(restar(r, n.steps.slice(0, 1)))) continue; // good at both ends of its first half hour, as the bars are
      const all = restar(n, [...r.steps, ...n.steps]); if (!top || beats(all, top)) top = all;
    }
    return top;
  };
  const poor = p.rating === 'Poor'; if (s?.from <= m.now && (poor || !good(p) && above(s, p))) { // it's begun, but it isn't worth it yet, or only just: so when does it come good?
    const left = s.steps.filter(h => h.t > m.now), from = left.find(h => restar(s, [h]).rating !== 'Poor')?.t;
    s = soon() ?? (poor ? from < s.to ? { ...restar(s, left.filter(h => h.t >= from)), from } : null : { ...s, beach: p.beach, rating: p.rating, score: p.score, part: p.part, steps: left.length ? left.map(h => there(h, p.beach)) : p.steps });
    if (s?.rating === 'Poor') s = null;
  }
  if (run && (!s || s.none || s.from <= m.now || above(run, s) || run.to >= s.to && !above(s, run))) s = run;
  if (!s) s = soon(); // the plan keeps to its usual hours, so once they're gone look through the rest of the day
  return s ?? null;
});

// The one thing to do: the best of the plan's, from now until dark, or tomorrow. Null when nothing's worth it.
export const topPick = (m, i) => once(m, `pick ${i}`, () => i ? m.plans[1].find(p => p.pick) ?? null : m.plans[0].map(p => finest(m, p.activity, 0)).filter(p => p && !p.none).reduce((a, b) => !a || rank(b) > rank(a) ? b : a, null));

// The same outlook for just one of the things you sail, so each can have its own stars, best times and beach.
const NOT_SAIL = new Set([...NOT_WALK, 'walk', ...SHORE].filter(a => a !== 'sail'));
export const sailing = (m, craft) => once(m, `sailing ${craft}`, () => ({ ...m, kin: undefined, crafts: [craft], off: NOT_SAIL, acts: ['sail'], plans: m.days.map(d => plan(d, m.f.at, m.beaches, m.now, NOT_SAIL, [craft])) }));
// And for the sandbank alone: how the paddle over rates while its tide's up, whether or not stand-up paddle is switched on. `plan(i)` is its day. Null when the sandbank's switched off.
const ONLY_PADDLE = new Set([...NOT_WALK, 'walk', ...SHORE].filter(a => a !== 'paddle'));
export const banked = m => once(m, 'banked', () => { const beaches = m.beaches.filter(b => b.bank); return beaches.length ? { ...m, kin: undefined, only: undefined, beaches, off: ONLY_PADDLE, acts: ['paddle'], plan: i => once(m, `banked ${i}`, () => plan(m.days[i], m.f.at, beaches, m.now, ONLY_PADDLE, m.crafts)) } : null; });

// Every half hour of a day, from first light to last, and how everything rates for the whole of it: the lesser of its two ends, so that a stretch stops where the
// words say it does. The one we're in is how things are now.
export const through = (m, i) => once(m, `through ${i}`, () => {
  const d = m.days[i], at = t => ratedAt(m, t).all, list = [];
  for (let t = Math.ceil(d.first / HALF) * HALF; t <= d.last; t += HALF) list.push({ t, all: !i && t <= m.now && m.now < t + HALF && m.now >= d.first && m.now <= d.set ? ratedAt(m).all : at(t).map(p => { const q = its(at(t + HALF), p.activity); return q && !lost(q) && above(p, q) ? q : p; }) });
  return list;
});
