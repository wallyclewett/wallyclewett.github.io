// Nudges, for the iPhone app: a word ahead of time when something you've asked about is going to be good.
// The page works them out while the app is open, and the app's own copy of the brain does when it looks again by itself (iphone/brain/main.js), so they say what the screens say.
import { rate } from './rules.js';
import { because, outing, trip } from './words.js';
import { cloudCode } from './model.js';
import { skyName } from './icons.js';
import { HOUR, at12, hourOf, span } from './format.js';

const AHEAD = HOUR, EARLY = 8, EVENING = 19, BED = 21; // an hour's warning. Anything that starts before 8 am is told at 7 the evening before, and nothing is told after 9
const TOGETHER = HOUR / 2, SOON = HOUR / 4, OLD = 6 * HOUR; // those within half an hour of each other go in one. With less than a quarter of an hour's warning there's no point
export const CAN = ['surf', 'swim', 'paddle', 'sail', 'bank', 'pool', 'walk', 'gold']; // what there can be a nudge about
const good = s => /Good|Great/.test(s?.rating);

// The best time for something on one day: { from, to }, with what to call it and why. The plan has most of them.
const rest = new Set(CAN.filter(a => a !== 'walk'));
const TIMES = {
  walk(m, d) { // the first low tide still to come that's a good one
    for (let w = m.f.at(d.first).walk; w && w.from < d.last; w = m.f.at(w.to + 60).walk) {
      const s = w.to > m.now && rate(m.f.at((w.from + w.to) / 2), d, m.beaches, rest)[0];
      if (good(s)) return { ...s, from: w.from, to: w.to, name: 'dog walk', title: `${s.rating} dog walk at ${s.beach.name}`, why: 'Low tide, so there’s wide, firm sand' };
    }
    return null;
  },
  gold(m, d) { // the evening's, unless cloud or rain will hide it
    const [from, to] = d.golden[1], h = m.f.at((from + to) / 2), code = h.cloud == null ? null : cloudCode(h.cloud);
    return code == null || code > 2 || h.code > 3 || h.rain > .45 ? null : { from, to, rating: 'Good', name: 'golden hour', title: 'Golden hour', why: `${skyName(code)} sky` };
  },
};
function best(m, a, i) {
  if (TIMES[a]) return TIMES[a](m, m.days[i]);
  const p = m.plans[i].find(s => s.activity === a), s = p?.over ? p.later : p;
  if (!s || s.none || !good(s)) return null;
  const [what, , where] = outing(s), roams = /surf|swim/.test(a);
  return { ...s, name: what.toLowerCase(), title: `${trip(s)}${roams ? ` at ${where}` : ''}`, why: because(s, m.tide?.turns), fills: s.beach?.lake };
}
// Each is told once a morning and once an afternoon, however the forecast shifts about. `said` is when each was told, or will be.
const key = (a, s) => `${a} ${new Date((s.from + 10 * HOUR) * 1000).toISOString().slice(0, 10)} ${hourOf(s.from) < 12 ? 'am' : 'pm'}`, told = (said, a, s, now) => said[key(a, s)] <= now && said[key(a, s)];
const early = s => hourOf(s.from) < EARLY, due = (s, d) => early(s) ? d.start - (24 - EVENING) * HOUR : s.from - AHEAD;
const active = (m, a) => a === 'gold' || m.acts.includes(a);

// Everything to tell, soonest first: { at, about, title, body, go }. `m` is the outlook, `want` a set of what you've asked about, `made` when the forecast was fetched.
// With `late`, for when nobody's looking at the screen, it also tells now what it should have told a little while ago.
export function nudges(m, want, { said = {}, made = m.now, late } = {}) {
  const list = m.days.flatMap((d, i) => CAN.filter(a => want.has(a) && active(m, a)).map(a => [a, best(m, a, i)]).filter(([a, s]) => s && s.from > m.now && !told(said, a, s, m.now)).map(([a, s]) => {
    let at = Math.round(due(s, d) / 60) * 60; if (late && at <= m.now && s.from - m.now > SOON && hourOf(m.now) < BED && (!early(s) || hourOf(m.now) >= EVENING)) at = m.now + 5;
    return { a, d, s, at };
  })).filter(n => n.at > m.now).sort((a, b) => a.at - b.at || a.s.from - b.s.from);
  const groups = []; for (const n of list) { const g = groups.at(-1); if (g && n.at - g[0].at <= TOGETHER && n.d === g[0].d) g.push(n); else groups.push([n]); }
  return groups.map(g => {
    g.sort((a, b) => a.s.from - b.s.from);
    const [{ a, d, s, at }] = [...g].sort((a, b) => a.at - b.at), next = at < d.start, first = g[0].s.from, noon = hourOf(first), names = g.map(n => n.s.name);
    const age = at - made > OLD ? ` Forecast from ${at12(made)}${made < at - hourOf(at) * HOUR ? ' yesterday' : ''}.` : '';
    return { at, about: g.map(n => key(n.a, n.s)), ...g.length > 1 ? {
      title: `${next ? 'Tomorrow' : noon < 12 ? 'This morning' : noon < 17 ? 'This afternoon' : 'This evening'}: ${names.slice(0, -1).join(', ')} and ${names.at(-1)}`,
      body: g.map(n => `${n.s.title}, ${span(n.s.from, n.s.to)}`).join('\n') + (age && `\n${age.trim()}`), go: next ? 'tomorrow' : 'now',
    } : { title: `${s.title} ${next ? 'tomorrow' : `from ${at12(s.from)}`}`, body: `${next ? `${span(s.from, s.to)}. ` : s.fills ? '' : `Until ${at12(s.to)}. `}${s.why}.${age}`, go: /walk|gold/.test(a) ? next ? 'tomorrow' : 'now' : a } };
  });
}
// When the next word about something will come, or why there isn't one.
export function coming(m, a, list, said) {
  const [s, i] = m.days.map((_, i) => [best(m, a, i), i]).find(([s]) => s?.to > m.now) ?? [], n = list.find(n => n.about.some(k => k.startsWith(`${a} `))), how = a === 'gold' ? 'On' : s?.rating;
  if (n && !(s?.from <= m.now)) return `Next at ${at12(n.at)}${n.at >= m.days[1].start ? ' tomorrow' : n.go === 'tomorrow' || i ? ', for tomorrow' : ''}`;
  return !s ? m.days.some((d, i) => m.f.at(d.start + 12 * HOUR).speed != null) ? a === 'gold' ? 'Too cloudy today and tomorrow' : 'Nothing good today or tomorrow' : '' : s.from <= m.now ? `${how} now, until ${at12(s.to)}` : told(said, a, s, m.now) ? `Told you at ${at12(told(said, a, s, m.now))}` : `${how} from ${at12(s.from)}${i ? ' tomorrow' : ''}`;
}
