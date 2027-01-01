// Nudges, for the iPhone app: a word ahead of time when something you've asked about is going to be good.
// The page works them out while the app is open, and the app's own copy of the brain does when it looks again by itself (iphone/brain/main.js), so they say what the screens say.
import { rate, rank } from './rules.js';
import { because, outing, trip } from './words.js';
import { skies, nextBig, UP } from './skies.js';
import { tops } from './ahead.js';
import { MANY } from './stars.js';
import { HOUR, DAY, at12, hourOf, num, span, fullDate, weekday } from './format.js';

const AHEAD = HOUR, EARLY = 8, EVENING = 19, BED = 21; // an hour's warning. Anything that starts before 8 am is told at 7 the evening before, and nothing is told after 9
const TOGETHER = HOUR / 2, SOON = HOUR / 4, OLD = 6 * HOUR; // those within half an hour of each other go in one. With less than a quarter of an hour's warning there's no point
export const SKIES = { gold: 'sunset', moon: 'moonrise' }; // adding `dawn: 'sunrise'` here, and a switch for it, is all it takes to be told about those too
export const CAN = ['surf', 'swim', 'paddle', 'sail', 'bank', 'pool', 'walk', ...Object.keys(SKIES)]; // what there can be a nudge about
const good = s => /Good|Great/.test(s?.rating);

// The best time for something on one day: { from, to }, with what to call it and why. The plan has most of them.
const rest = new Set(CAN.filter(a => a !== 'walk'));
function walk(m, d) { // the first low tide still to come that's a good one
  for (let w = m.f.at(d.first).walk; w && w.from < d.last; w = m.f.at(w.to + 60).walk) {
    const s = w.to > m.now && rate(m.f.at((w.from + w.to) / 2), d, m.beaches, rest)[0];
    if (good(s)) return { ...s, from: w.from, to: w.to, name: 'dog walk', title: `${s.rating} dog walk at ${s.beach.name}`, why: 'Low tide, so there’s wide, firm sand' };
  }
  return null;
}
const low = s => s[0].toLowerCase() + s.slice(1), named = e => e.supermoon ? 'supermoon' : 'big moonrise';
// A sunset, or a moonrise if it's a big one: `once`, because it's over in minutes, so it's told by when it is, not from when to when.
function show(m, a, i) {
  const e = skies(m, i).find(e => e.key === SKIES[a]), rises = e?.key === 'moonrise'; if (!e?.rating || rises && !e.big) return null;
  const name = rises ? named(e) : SKIES[a], spots = e.spot.split(', over ')[0], from = e.from ? ` from ${spots}` : '', sky = e.head + (/^(No word|Low cloud overhead)/.test(e.more) ? `, but ${low(e.more)}` : /^Enough/.test(e.more) ? `, ${low(e.more)}` : '');
  return { once: true, from: e.t, to: rises ? e.t + UP : m.days[i].golden[e.key === 'sunset' ? 1 : 0][1], rating: e.rating, name, title: rises ? name[0].toUpperCase() + name.slice(1) : `${e.rating} ${name}`,
    why: rises ? `${sky}. Look ${e.way}${from}` : `${sky}. Best just ${e.key === 'sunset' ? 'after it sets' : 'before it rises'}${e.from ? `, from ${e.from}` : ''}`, early: `Forecast so far: ${low(sky)}. Look ${e.way}${from}` };
}
function best(m, a, i) {
  if (a === 'walk') return walk(m, m.days[i]);
  if (a in SKIES) return show(m, a, i);
  const p = m.plans[i].find(s => s.activity === a), s = p?.over ? p.later : p;
  if (!s || s.none || !good(s)) return null;
  const [what, , where] = outing(s), roams = /surf|swim|paddle/.test(a) || s.beach?.craft;
  return { ...s, name: what.toLowerCase(), title: `${trip(s)}${roams ? ` at ${where}` : ''}`, why: because(s, m.tide?.turns), fills: s.beach?.lake };
}
// Each is told once a morning and once an afternoon, however the forecast shifts about, and a big moonrise the evening before as well. `said` is when each was told, or will be.
const early = s => hourOf(s.from) < EARLY, warnings = (a, s) => a === 'moon' ? [true, false] : [early(s)]; // true for the evening before, false for an hour ahead
const date = t => new Date((t + 10 * HOUR) * 1000).toISOString().slice(0, 10), key = ({ a, s, eve }) => `${a} ${date(s.from)} ${eve && !early(s) ? 'eve' : hourOf(s.from) < 12 ? 'am' : 'pm'}`, told = (said, n, now) => said[key(n)] <= now && said[key(n)];
const due = ({ d, s, eve }) => eve ? d.start - (24 - EVENING) * HOUR : s.from - AHEAD, worth = ({ a, s, eve }) => good(s) || a === 'moon' && eve && s.rating === 'Fair'; // the evening before there's time for a fair sky to clear
const active = (m, a) => a in SKIES || m.acts.includes(a);
const all = (m, a) => m.days.flatMap((d, i) => { const s = best(m, a, i); return s ? warnings(a, s).map(eve => ({ a, d, s, eve })).filter(worth) : []; });

/* ---------- Good morning ---------- */
// Once a day, at the hour you choose: the day's best two in the order they come, then the weather. It's told on a poor day too, since that's worth knowing before you load the car.
// It makes no sound, so it's there when you pick up the phone. Anything else due within half an hour of it goes in it.
export const HOURS = [5, 6, 7, 8];
const LEFT = HOUR, LATE = 2 * HOUR, STALE = 12 * HOUR, row = n => '★★★☆☆☆'.slice(3 - n, 6 - n);
const line = (s, at) => { // "Surf at Dicky Beach ★★★ until 7:30 am"
  const [what, link, where] = s.what ? [s.what, s.link, s.where] : outing(s);
  return [what, ...s.what || /surf|swim|paddle|walk/.test(s.activity) || s.beach?.craft ? [link, where] : [], row(MANY[s.rating]), s.all ? 'all day' : s.from <= at ? `until ${at12(s.to)}` : `from ${at12(s.from)}`].filter(Boolean).join(' ');
};
function greet(m, i, at, near, made) {
  const d = m.days[i], w = d.words, fit = list => list.filter(s => s && !s.none && good(s) && (s.from > at || s.to - at >= LEFT)), clear = (a, b) => a.from >= b.to || a.to <= b.from;
  const water = fit(m.plans[i].map(s => s.over ? s.later : s)).sort((a, b) => rank(b) - rank(a)), list = water.length ? water : fit(tops(m, i)).sort((a, b) => MANY[b.rating] - MANY[a.rating] || b.score - a.score);
  const [one] = list, best = [one, water.length ? list.find(s => clear(s, one)) : list[1]].filter(Boolean), all = [...best, ...near.filter(n => !best.some(s => s.activity === n.a)).map(n => n.s)].sort((a, b) => a.from - b.from);
  const said = all.map((s, k) => `${!k ? '' : k < all.length - 1 ? ', ' : all.slice(0, k).every(b => clear(s, b)) ? ', then ' : ' or '}${k ? low(line(s, at)) : line(s, at)}`).join('');
  const day = made >= d.start ? '' : made >= d.start - DAY ? ' yesterday' : ` on ${weekday(made)}`;
  return `${said || 'Nothing worth the trip today'}.${w.max == null ? '' : ` ${num(w.max)}°, ${low(w.sky.split('. ')[1])}`}${at - made > STALE ? ` Forecast from ${at12(made)}${day}.` : ''}`;
}
// The mornings to come: today's if it's still ahead, tomorrow's, and the day after's from `after`, the outlook a day on. So it keeps coming for a day or two if the app's never opened.
function mornings(m, hour, after, said, late) {
  const list = m.days.map((_, i) => [m, i]), next = after?.(); if (next) list.push([next, 1]);
  return list.map(([o, i]) => { const due = o.days[i].start + hour * HOUR; return { o, i, due, k: `morning ${date(due)}`, at: late && due <= m.now && m.now - due < LATE ? m.now + 5 : due }; })
    .filter(({ o, i, at, k }) => at > m.now && !(said[k] <= m.now) && o.f.at(o.days[i].start + 12 * HOUR)?.speed != null);
}

// Everything to tell, soonest first: { at, about, title, body, go }, and `quiet` for no sound. `m` is the outlook, `want` a set of what you've asked about, `made` when the forecast was fetched.
// With `late`, for when nobody's looking at the screen, it also tells now what it should have told a little while ago. `hour` is when to say good morning, if you've asked for that: see above for `after`.
export function nudges(m, want, { said = {}, made = m.now, late, hour, after } = {}) {
  let list = CAN.filter(a => want.has(a) && active(m, a)).flatMap(a => all(m, a)).filter(n => n.s.from > m.now && !told(said, n, m.now)).map(n => {
    let at = Math.round(due(n) / 60) * 60; if (late && at <= m.now && n.s.from - m.now > SOON && hourOf(m.now) < BED && (!n.eve || hourOf(m.now) >= EVENING && m.now < n.d.start)) at = m.now + 5;
    return { ...n, at };
  }).filter(n => n.at > m.now).sort((a, b) => a.at - b.at || a.s.from - b.s.from);
  const notes = (hour ? mornings(m, hour, after, said, late) : []).map(({ o, i, at, k }) => {
    const near = list.filter(n => Math.abs(n.at - at) <= TOGETHER && !(n.a in SKIES)); list = list.filter(n => !near.includes(n));
    return { at, about: [k, ...near.map(key)], title: 'Good morning', body: greet(o, i, at, near, made), go: 'now', quiet: true };
  });
  const groups = []; for (const n of list) { const g = groups.at(-1); if (g && n.at - g[0].at <= TOGETHER && n.d === g[0].d) g.push(n); else groups.push([n]); }
  return [...notes, ...groups.map(g => {
    g.sort((a, b) => a.s.from - b.s.from);
    const [{ a, d, s, eve, at }] = [...g].sort((a, b) => a.at - b.at), next = at < d.start, first = g[0].s.from, noon = hourOf(first), names = g.map(n => n.s.name);
    const age = at - made > OLD ? ` Forecast from ${at12(made)}${made < at - hourOf(at) * HOUR ? ' yesterday' : ''}.` : '';
    return { at, about: g.map(key), ...g.length > 1 ? {
      title: `${next ? 'Tomorrow' : noon < 12 ? 'This morning' : noon < 17 ? 'This afternoon' : 'This evening'}: ${names.slice(0, -1).join(', ')} and ${names.at(-1)}`,
      body: g.map(({ s }) => s.once ? `${s.title} at ${at12(s.from)}` : `${s.title}, ${span(s.from, s.to)}`).join('\n') + (age && `\n${age.trim()}`), go: next ? 'tomorrow' : 'now',
    } : s.once ? { title: `${s.title}${next ? ' tomorrow' : ''} at ${at12(s.from)}`, body: `${eve && a === 'moon' ? s.early : s.why}.${age}`, go: a }
      : { title: `${s.title} ${next ? 'tomorrow' : `from ${at12(s.from)}`}`, body: `${next ? `${span(s.from, s.to)}. ` : s.fills ? '' : `Until ${at12(s.to)}. `}${s.why}.${age}`, go: a === 'walk' ? next ? 'tomorrow' : 'now' : a } };
  })].sort((a, b) => a.at - b.at);
}
// When the next word about something will come, or why there isn't one. For a big moonrise it's when that is, since they're weeks apart.
export function coming(m, a, list, said) {
  if (a === 'moon') {
    const [e, i] = m.days.map((_, i) => [skies(m, i).find(e => e.big), i]).find(([e]) => e?.t + UP > m.now) ?? [], name = e && (e.supermoon ? 'Supermoon' : 'Big moonrise');
    return !e ? `The next one is ${fullDate(nextBig(m.t0))}` : e.t <= m.now ? `${name} up now` : e.rating !== 'Poor' ? `${name} ${low(e.when)}` : `${name} ${i ? 'tomorrow' : 'tonight'}, but ${e.sky.wet ? 'rain’s due' : 'it’s too cloudy'}`;
  }
  const mine = all(m, a), n = mine.find(n => n.s.to > m.now), s = n?.s, i = n?.d === m.days[1], next = list.find(n => n.about.some(k => k.startsWith(`${a} `)));
  if (next && !(s?.from <= m.now)) return `Next at ${at12(next.at)}${next.at >= m.days[1].start ? ' tomorrow' : next.go === 'tomorrow' || i ? ', for tomorrow' : ''}`;
  if (!s) return a in SKIES ? skies(m, 1).some(e => e.rating) ? `No good ${SKIES[a]} ${m.days[0].golden[SKIES[a] === 'sunset' ? 1 : 0][1] > m.now ? 'today or ' : ''}tomorrow` : '' : m.days.some(d => m.f.at(d.start + 12 * HOUR).speed != null) ? 'Nothing good today or tomorrow' : '';
  return s.from <= m.now ? `${s.rating} now, until ${at12(s.to)}` : told(said, n, m.now) ? `Told you at ${at12(told(said, n, m.now))}` : `${s.rating} ${s.once ? 'at' : 'from'} ${at12(s.from)}${i ? ' tomorrow' : ''}`;
}
