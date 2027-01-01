// What to show at a moment: which activities, how each rates, the best of them, and the good time to mark. The TV's screen, its home screen and the pictures for small screens share it, so it knows nothing of how any of them look.
// What's best, and until when, is the page's own answer: see ahead.js.
import { reading } from '../../wallyweather/local.js';
import { rank } from '../../wallyweather/rules.js';
import { land, goes, its, lost, ratedAt, tops, finest, topPick, through } from '../../wallyweather/ahead.js';
import { NAMES } from '../../wallyweather/shore.js';
import { MANY } from '../../wallyweather/stars.js';
import { BRIEFLY, atOnce, whyNot, outing } from '../../wallyweather/words.js';
import { HOUR, at12, span, speed } from '../../wallyweather/format.js';

export const ACTIVITIES = ['surf', 'swim', 'paddle', 'sail', 'bank', 'pool'], onNow = m => ACTIVITIES.filter(k => m.acts.includes(k)); // the plan's own, for a screen with no room for the rest
// The page's two sets of six, in the order they show. The page has a walk too (`stroll`), which isn't on the TV yet. `up` is the ones that are on, and with a whole set off it's always the other that shows.
export const SETS = { water: ['surf', 'swim', 'paddle', 'sail', 'bank', 'boat'], shore: ['fish', 'run', 'bike', 'play', 'walk', 'pool'] }, SIDES = Object.keys(SETS);
export const up = (m, set) => SETS[set].filter(a => goes(m, a)), nameOf = a => NAMES[a] ?? outing({ activity: a })[0], brief = a => BRIEFLY[a] ?? nameOf(a); // `brief` is for where there's only room for a word
export const side = (m, set) => { const [k, other] = set === 'shore' ? ['shore', 'water'] : ['water', 'shore']; return up(m, k).length || !up(m, other).length ? k : other; };
// Does the other set have something with three stars when the one that's showing has nothing? The pool's great most afternoons, so it doesn't count.
export const beckons = (m, rates, set) => { const great = k => up(m, k).some(a => a !== 'pool' && its(rates, a)?.rating === 'Great'); return !great(set) && great(SIDES.find(k => k !== set)); };

// Which is best right now: the most stars, then whatever comes less often. A great pool swim is there most afternoons, so it ranks as a good one.
const level = p => Math.min(MANY[p.rating], p.activity === 'pool' ? 2 : 3), worth = p => !p || lost(p) ? -1 : 9 * level(p) + (land(p.activity) || p.activity === 'walk' ? p.score ?? 0 : rank(p));
export { worth };
// The one thing to do on a day. With the shore showing, it's the best of the shore's, if there's any worth it.
export const choice = (m, set, i) => { const pick = topPick(m, i), own = set === 'shore' ? up(m, set) : []; return !own.length || own.includes(pick?.activity) ? pick : own.map(a => finest(m, a, i)).reduce((a, b) => !b || b.none || a && worth(a) >= worth(b) ? a : b, null) ?? pick; };
// Where a press on a card goes, from either day: the start of the activity's next good time, today's if that's still to come and tomorrow's if not. With none in sight, it's when tomorrow comes closest, where the card says what's wrong with it. Null without a forecast.
export const chance = (m, a, day) => {
  const good = [day, 1].map(i => finest(m, a, i)).find(p => p && !p.none && p.from > m.now), rest = good ? [] : through(m, 1).map(({ t, all }) => ({ t, p: its(all, a) })).filter(q => q.p && !lost(q.p));
  return good?.from ?? rest.reduce((a, b) => b.p.score > a.p.score ? b : a, rest[rest.length >> 1])?.t ?? null; // the middle of the day, if it never comes close
};
// `s` is where the remote is: the set of activities, the day (0 or 1), the time picked on the graph (or null for now), the part of the screen it's on, the card it came from, and whether it has been left alone.
export function look(m, s) {
  const d = m.days[s.day], live = s.t == null, set = s.set && side(m, s.set), best = s.day === 1 && live, t = s.t ?? m.now, r = reading(m, s.t);
  const { at: when, dark, day: on, all } = ratedAt(m, s.t), rates = best ? [...m.plans[1], ...tops(m, 1)] : all, acts = set ? up(m, set) : onNow(m), pick = choice(m, set, s.day);
  // The remote rests on the day's best if that has begun and nothing's rated higher right now, or else on whatever's best right now.
  const first = acts.map(k => its(rates, k)).reduce((a, b) => a && worth(a) >= worth(b) ? a : b, null), begun = (best || live && !dark && pick?.from <= m.now) && acts.includes(pick?.activity) && its(rates, pick.activity), top = begun && level(begun) >= level(first) ? begun : first;
  // The graph marks the best time for the activity in `focus`, which stays while the remote's on the graphs under its card. Left alone, it's the best thing to do that day.
  const planned = m.acts.some(a => a !== 'walk'), focus = (s.rest ? null : acts.includes(s.on) ? s.on : /^(wind|sky)$/.test(s.on) && acts.includes(s.card) ? s.card : null) ?? (planned ? null : top?.activity ?? null), next = focus ? finest(m, focus, s.day) : pick;
  const slot = !next || next.none ? null : next.from == null ? { ...next, from: m.now, to: (Math.floor(m.now / HOUR * 2) + 1) * HOUR / 2 } : next; // one that's at its best this minute has only this half hour to mark
  return { d, live, dark, best, t, r, when, on, acts, rates, top, focus, next, slot };
}

/* ---------- In words ---------- */
export const timeOf = (p, now) => p.now ? 'Now' : p.all ? 'All day' : p.from <= now ? `Now to ${at12(p.to)}` : span(p.from, p.to);
export const southerly = (m, few) => m.change && `Southerly likely by ${at12(m.change.by)}${few || m.change.speed == null ? '' : `, about ${speed(m.change.speed)} kn`}`;
export const place = p => { if (land(p.activity)) return p.brief ?? p.where; return outing(p)[2]; };
export const cap = s => s[0].toUpperCase() + s.slice(1);
export const because = (m, v, p, few) => p.say ? few ? p.few : p.say : p.none ? whyNot(p, null, few) : atOnce(p, v.on, m.tide?.turns, few); // the shore's come with their own words
// The place, or the reason, in a few words.
export const saying = (m, v, p) => p.none ? because(m, v, p, true) : v.best ? timeOf(p, m.now) : p.rating === 'Poor' || /bank|pool|walk/.test(p.activity) ? because(m, v, p, true) : cap(place(p));
