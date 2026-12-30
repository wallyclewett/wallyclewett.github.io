// What to show at a moment: the ratings, the best of them, and the good time to mark. The TV's screen, the small screens and the helper share it, so it knows nothing of how any of them look.
import { reading, asHour, SOON } from '../../wallyweather/local.js';
import { rate, rank, lasting } from '../../wallyweather/rules.js';
import { atOnce, whyNot, outing } from '../../wallyweather/words.js';
import { at12, span } from '../../wallyweather/format.js';

export const ACTIVITIES = ['surf', 'swim', 'paddle', 'sail', 'bank', 'pool'], onNow = m => ACTIVITIES.filter(k => m.acts.includes(k)); // in the order they show, and the ones that are on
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
  return { d, live, dark, best, t, r, when, on, acts, rates, top, slot };
}

/* ---------- In words ---------- */
export const timeOf = (p, now) => p.from <= now ? `Now to ${at12(p.to)}` : span(p.from, p.to);
export const southerly = m => m.change && `Southerly coming, usually here by ${at12(m.change.t + SOON)}`;
export const place = p => { const [, , where] = outing(p); return p.activity === 'paddle' ? `to ${where}` : where; };
export const cap = s => s[0].toUpperCase() + s.slice(1);
// The place, or the reason, in a few words.
export const saying = (m, v, p) => p.none ? whyNot(p, null, true) : v.best ? timeOf(p, m.now) : p.rating === 'Poor' || /bank|pool/.test(p.activity) ? atOnce(p, v.on, m.tide?.turns, true) : cap(place(p));
