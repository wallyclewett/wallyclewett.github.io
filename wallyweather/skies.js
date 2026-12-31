// Whether the clouds will be any good for each sunrise, sunset and big moonrise, which way to look, and where from. The page and the apps share it, so it's all sums and words.
// High and middle cloud catch the colour, and low cloud rarely does. But the light that colours them skims the ground 170 to 385 km away, so it needs a clear gap out there too.
// Scores and shares of cloud run from 0 to 1, times are Unix seconds, and bearings are degrees from true north.
import { sun, sunHeight, sunWay, moon, moonLook, fullMoon, cloudCode } from './model.js';
import { ramp } from './rules.js';
import { bearing } from './rain.js';
import { skyName } from './icons.js';
import { HOUR, DAY, at12, span, hourOf, midnight, compass, weekday, fullDate } from './format.js';

const MINUTE = 60;
/* ---------- What's easy to change ---------- */
const GREAT = .8, GOOD = .6, FAIR = .35; // the least each needs
const CLEAR = .5;           // what a clear, cloudless sky scores: a soft glow, with nothing to catch the colour, so Fair. From .6 it would be Good
const COLOUR = 10 * MINUTE; // the best colour comes this long before sunrise and after sunset, so that's when the cloud matters
const NEAR = 6 * HOUR;      // any closer, and at most one more forecast can come in to change it
export const UP = 20 * MINUTE; // how long a big moon keeps the golden hour's button once it has risen
const NEARLY = .955;        // lit this much, the moon looks full. It's big if it also comes up from 25 minutes before sunset to 50 after: 19 evenings in 2027

/* ---------- The rule ---------- */
const word = s => s >= GREAT ? 'Great' : s >= GOOD ? 'Good' : s >= FAIR ? 'Fair' : 'Poor', below = .01;
// Cloud to catch the colour, times a clear gap for the light. `gap` is how clear it is 200 and 300 km out towards the sun. With no word on that it's taken as usual, which is .7, and never rates Great.
// Over the two years to December 2026 this called 13% of sunsets Great, 15% Good, 52% Fair and 21% Poor, and 9, 10, 42 and 40% of sunrises.
export function colour({ low, mid, high, wet, gap }) {
  const canvas = 1 - (1 - mid) * (1 - high), out = gap ?? .7, lit = canvas * (1 - low) * out, clear = (1 - low) * (.5 + .5 * out);
  const score = Math.max(ramp(lit, [0, 0], [.15, GOOD], [.4, GREAT], [.8, 1]), ramp(clear, [FAIR, .1], [.75, CLEAR]) * (canvas > .5 && out < .4 ? .5 : 1));
  const most = wet ? .3 : low > .6 ? GOOD - below : gap == null ? GREAT - below : 1, s = Math.min(score, most); // under that much low cloud you can't see what's lit
  const why = wet ? 'wet' : low > .6 ? 'low' : s >= GOOD ? 'lit' : canvas > .5 && out < .5 ? 'grey' : low > .35 ? 'patchy' : out < .5 ? 'blocked' : s < FAIR ? 'patchy' : canvas < .2 ? 'clear' : 'some';
  return { score: s, why, canvas, lit };
}
// A moonrise near full. `sea` is the low cloud 60 km out, right under it, or if there's no word on that, what's here. `sun` is how high the sun is: the moon's pale by day, and best from dusk on.
export function moonup({ low, mid, wet, sea, full = 1, sun = -6 }) {
  const clear = (1 - (sea ?? low)) * (1 - .5 * low) * (1 - .7 * mid), sky = ramp(clear, [.2, 0], [.45, FAIR], [.65, GOOD], [.82, GREAT], [1, 1]), light = ramp(sun, [-1, 1], [3, .78], [8, .5]) * ramp(full, [.9, .4], [.96, .85], [.985, 1]);
  const score = wet ? Math.min(.3, clear) : Math.min(sky * light, sea == null ? GREAT - below : 1);
  return { score, why: wet ? 'wet' : cloudCode(100 * mid) > 2 ? 'over' : (sea ?? low) > .5 ? 'sea' : score >= GOOD ? 'clear' : sky >= .75 ? 'pale' : low > .6 ? 'low' : 'some' };
}

/* ---------- Supermoons ---------- */
// Full moons nine tenths of the way in from that year's furthest point to its nearest, by JPL's tables: the day here, and how many km away. The first two are there so the later ones can say since when.
const SUPER = Object.entries({ '1930-01-15': 356405, '2018-01-02': 356602, '2026-11-25': 360765, '2026-12-24': 356738, '2027-01-22': 357644, '2028-01-12': 360268, '2028-02-11': 356721, '2028-03-11': 358071,
  '2029-03-01': 359659, '2029-03-30': 356681, '2029-04-28': 358382, '2030-04-18': 359659, '2030-05-17': 357029, '2030-06-16': 358782, '2031-06-05': 359675, '2031-07-05': 357018, '2031-08-03': 358653,
  '2032-07-23': 359512, '2032-08-21': 356886, '2032-09-19': 358651, '2033-09-09': 359471, '2033-10-08': 356829, '2033-11-07': 358802, '2034-10-27': 358883, '2034-11-26': 356446, '2034-12-25': 358938,
  '2035-12-15': 358360, '2036-01-13': 356529, '2036-02-12': 359678 }).map(([day, km]) => ({ noon: Date.parse(day) / 1000 + 2 * HOUR, year: day.slice(0, 4), km }));
const USUAL = 381100; // km away, the average full moon
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function closest(s) {
  const last = SUPER.findLast(q => q.noon < s.noon && q.km < s.km);
  return last && s.noon - last.noon > 2 * 365 * DAY ? `Closest full moon since ${MONTHS[new Date(last.noon * 1000).getUTCMonth()]} ${last.year}` : SUPER.some(q => q.year === s.year && q.km < s.km) ? `One of the closest of ${s.year}` : `Closest full moon of ${s.year}`;
}

// Whether a moonrise gets a rating, and whether it's worth going out for: `set` is when the sun goes down that day.
function rises(t, set) { const late = (t - set) / MINUTE, near = moonLook(t).full > NEARLY && late > -65 && late < 100; return { late, near, big: near && late > -25 && late < 50 }; }
// The next big one after the outlook's two days.
export function nextBig(t0) {
  for (let k = 0; ; k++) for (let i = -2, full = midnight(fullMoon(t0 + (k * 29.53 + 2) * DAY)); i <= 2; i++) { const day = full + i * DAY, { rise } = moon(day); if (day >= t0 + 2 * DAY && rise < day + DAY && rises(rise, sun(day).set).big) return rise; }
}

/* ---------- Words ---------- */
// They hold afterwards too, since this morning's sunrise can still be opened at noon.
const LONG = { N: 'north', E: 'east', S: 'south', W: 'west' }, NAMES = { sunrise: 'Sunrise', sunset: 'Sunset', moonrise: 'Moonrise', moonset: 'Moonset' };
const lasts = min => [min >= 60 && `${Math.floor(min / 60)} h`, (min % 60 || !min) && `${min % 60} min`].filter(Boolean).join(' ');
const UNKNOWN = 'No word on the cloud further out', much = share => cloudCode(100 * share); // how cloudy, on the page's own scale: 0 clear, 1 mostly clear, 2 partly cloudy, 3 cloudy
const rainy = ({ rain }, h, gone) => h.code >= 95 || h.storm ? 'Storms about then' : gone ? 'Rain about then' : rain >= .5 ? 'Rain due about then' : 'Might rain about then';
function sunWords({ why, score, canvas, lit }, s, h, gone) {
  const kind = s.high * (1 - s.mid) >= s.mid ? 'High cloud' : 'Cloud', some = `${much(1 - (1 - s.low) * (1 - canvas)) > 1 ? 'Patches of' : 'A little'} ${s.low < canvas ? kind.toLowerCase() : 'cloud'}`, thin = Math.min(canvas, 1 - s.low, s.gap ?? 1), more = {
    wet: gone || lit < .15 ? '' : `${kind === 'Cloud' ? 'The cloud' : kind} could glow if ${h.code >= 95 || h.storm ? 'they hold' : 'it holds'} off`,
    low: score < FAIR ? 'It hides most of the colour' : 'Any colour comes through the gaps', patchy: 'Any colour comes through the gaps', grey: 'Little light gets in underneath',
    blocked: 'It stops most of the light getting here', clear: `A soft glow, with ${canvas < .1 ? 'no' : 'little'} cloud to colour`, some: 'Enough for a touch of colour',
    lit: score >= GREAT ? s.gap >= .75 ? 'Clear further out, so plenty gets in' : 'Gaps further out let it in' : thin === canvas ? 'Enough for some colour' : thin === s.gap ? 'Cloud further out takes some of it' : 'Low cloud hides some of it',
  }[why];
  const head = { wet: rainy(s, h, gone), low: score < FAIR ? 'Low cloud in the way' : 'Mostly low cloud', patchy: 'Patches of low cloud', grey: 'Cloudy here and further out', blocked: 'Cloudy further out',
    clear: s.low < .1 && canvas < .1 ? 'A clear sky' : 'Mostly clear', some, lit: canvas < .5 ? some : `${kind} to catch the light` }[why];
  return [head, s.gap == null ? UNKNOWN : more];
}
// What the moon's coming up, or going down, looks like: in the light or the dark, and for a big one, how long before or after sunset.
function moonWords(r, s, h, key, late, gone) {
  if (!r) return [s.wet ? rainy(s, h, gone) : h.code > 3 ? skyName(h.code) : ['A clear sky', 'Mostly clear', 'Partly cloudy', 'Cloudy'][cloudCode(h.cloud)], `It ${key === 'moonrise' ? 'comes up' : 'goes down'} ${s.sun > 0 ? 'by day, so it’s pale' : 'in the dark'}`];
  const view = 1 - (s.gap ?? 1 - s.low) * (1 - s.mid), over = Math.max(view, 1 - (1 - s.low) * (1 - s.mid)), min = Math.round(Math.abs(late)), up = min < 3 ? 'Up just as the sun sets' : late < 0 ? `Up ${lasts(min)} before sunset, so it starts pale` : `Up ${lasts(min)} after sunset, ${s.sun > -4 ? 'in good light' : s.sun > -12 ? 'in the last light' : 'in the dark'}`;
  const head = { wet: rainy(s, h, gone), sea: s.gap == null ? 'Low cloud overhead' : 'Low cloud out to sea', low: 'Low cloud overhead', over: 'Cloud right across', some: ['Some cloud about', 'Some cloud about', 'Partly cloudy', 'Cloudy'][much(over)], pale: 'Up before dark, so it’s pale', clear: much(view) > 1 ? 'Partly cloudy' : `${much(view) ? 'Mostly clear' : 'Clear'} ${s.gap == null ? 'here' : 'out to sea'}` }[r.why];
  return [head, s.gap == null ? 'No word on the cloud out to sea' : { sea: 'So it shows late, once it clears the cloud', low: 'It slips behind that as it climbs', over: 'It may not show through', some: much(over) > 2 && 'It may not show through', pale: `${much(view) ? 'Mostly clear' : 'Clear out to sea'}, and better as it darkens`, clear: much(s.low) > 1 && 'Low cloud overhead, so catch it early' }[r.why] || up];
}
function moonSize(look, t) {
  const full = fullMoon(t), off = (full - t) / DAY, s = SUPER.find(q => Math.abs(q.noon - full) < DAY), at = Math.abs(off) < .52, wider = USUAL / (s?.km ?? look.far) - 1, by = v => `${Math.round(Math.abs(v) * 100)}%`;
  const size = Math.abs(wider) < .015 ? 'About its usual size' : `${by(wider)} ${wider > 0 ? 'wider' : 'narrower'}${at ? ` and ${by((1 + wider) ** 2 - 1)} ${wider > 0 ? 'brighter' : 'dimmer'}` : ''} than usual`;
  if (s && at) return { label: 'Supermoon', head: closest(s), more: size };
  if (look.full > NEARLY) return { label: 'Full moon', head: at ? 'At its fullest' : `${Math.abs(off) < 1.5 ? 'A day' : 'Two days'} ${off > 0 ? 'before' : 'after'} it’s full`, more: size };
  const next = off > 0 ? full : fullMoon(full + 29.53 * DAY), growing = next - t < 14.77 * DAY;
  return { label: 'How full', head: look.full < .02 ? 'A new moon, too thin to see' : `${Math.round(look.full * 100)}% lit, and ${growing ? 'growing' : 'shrinking'}`, more: `Full moon on ${fullDate(next)}` };
}

/* ---------- Where from ---------- */
// The best spots first: they look over open sea, or for a sunset over water and then the hills. Bribie's low strip hides the first three minutes, so its spots only get a say when those are switched off.
const BEST = ['Dicky Beach', 'Shelly Beach', 'Moffat Beach', 'Kings Beach', 'Ballinger Beach', 'Currimundi Beach', 'Wurtulla Beach', 'Bulcock Beach', 'Happy Valley', 'Bribie Island North', 'Bribie Island South', 'Currimundi Lake', 'Golden Beach', 'Diamond Head'];
const VIEW = { sea: 'open sea', strip: 'Bribie’s low strip', hills: 'the hinterland' }, PEAKS = [234, 250]; // the Glass House Mountains, from Tibrogargan to Beerwah
const names = l => { const all = l.length > 1 && l.every(n => n.endsWith(' Beach')), q = l.map((n, i) => all && i < l.length - 1 ? n.slice(0, -6) : n); return q.length > 1 ? `${q.slice(0, -1).join(', ')} or ${q.at(-1)}` : q[0]; };
function where(to, beaches) {
  const all = BEST.map(n => beaches.find(b => b.name === n)).map(b => [b, b?.sees?.find(([a, z]) => to >= a && to <= z)?.[2]]).filter(q => q[1]), over = all[0]?.[1] ?? (to < 180 ? 'sea' : 'hills');
  const l = all.filter(q => q[1] === over).map(q => q[0]), view = over === 'hills' && to >= PEAKS[0] && to <= PEAKS[1] ? 'the Glass House Mountains' : VIEW[over];
  const spot = [3, 2, 1].filter(n => n <= l.length).map(n => `${names(l.slice(0, n).map(b => b.brief ?? b.name))}, over ${view}`).find(s => s.length <= 45);
  return { spot: spot ?? `Over ${view}`, from: spot ? l[0].name : null, over };
}

/* ---------- A day's four ---------- */
function event(m, i, key, t) {
  const d = m.days[i], moony = /moon/.test(key), at = key === 'sunrise' ? t - COLOUR : key === 'sunset' ? t + COLOUR : t, h = m.f.at(at), far = m.f.far(at), gone = t < m.now, part = v => v == null ? null : v / 100;
  const look = moony ? moonLook(t) : null, to = Math.round(bearing(...look?.way ?? sunWay(t))) % 360, { late, near, big = false } = key === 'moonrise' ? rises(t, d.set) : {};
  const s = { low: part(h.low), mid: part(h.mid), high: part(h.high), gap: key === 'sunrise' ? far.up : key === 'sunset' ? far.down : near && far.sea != null ? 1 - far.sea : null, rain: h.rain, wet: h.code >= 51 || h.storm, sun: sunHeight(t) };
  if (look) for (const k of ['full', 'tilt', 'turn', 'wide']) s[k] = look[k];
  const known = s.low != null && s.mid != null && s.high != null, r = !known ? null : !moony ? colour(s) : near ? moonup({ ...s, sea: s.gap == null ? null : 1 - s.gap }) : null;
  const [head, more] = !known ? ['No word on the cloud', ''] : moony ? moonWords(r, s, h, key, late, gone) : sunWords(r, s, h, gone);
  const third = moony ? moonSize(look, t) : { label: 'Golden hour', head: span(...d.golden[key === 'sunset' ? 1 : 0]), more: `The best colour comes just ${key === 'sunset' ? 'after it sets' : 'before it rises'}` };
  return { key, name: NAMES[key], t, when: `${i ? 'Tomorrow' : hourOf(t) >= 17 ? 'Tonight' : 'Today'} at ${at12(t)}`, to, way: [...compass(to)].map(c => LONG[c]).join('-'), brief: compass(to),
    rating: r && word(r.score), label: t - m.now > NEAR ? 'Forecast so far' : 'The clouds', head, more, ...where(to, m.beaches), third, big, supermoon: third.label === 'Supermoon', sky: s };
}
// Sunrise, sunset, moonrise and moonset on one of the outlook's two days, in time order. About once a month the moon doesn't rise till after midnight, or doesn't set: that one's left out.
const done = new WeakMap(); // an outlook never changes, so each is worked out once
export function skies(m, i) {
  if (!done.has(m)) done.set(m, []);
  const d = m.days[i], ends = d.start + DAY;
  return done.get(m)[i] ??= [['sunrise', d.rise], ['sunset', d.set], ['moonrise', d.moon.rise], ['moonset', d.moon.set]].filter(([, t]) => t < ends).sort((a, b) => a[1] - b[1]).map(([key, t]) => event(m, i, key, t));
}

/* ---------- The golden hour's button ---------- */
const glows = ({ first, last, golden: [[a, b], [c, d]] }, day) => [['Blue', first, a], ['Golden', a, b], ['Golden', c, d], ['Blue', d, last]].map(([name, from, to]) => ({ name, from, to, day, key: hourOf(from) < 12 ? 'sunrise' : 'sunset' }));
const rank = e => ({ Great: 3, Good: 2, Fair: 1, Poor: 0 })[e?.rating] ?? 1;
const skyWords = (m, t) => { const h = m.f.at(t); return h.code == null ? '' : skyName(h.code > 3 ? h.code : cloudCode(h.cloud)); };
// What it says at `t`: the golden or blue hour that's on, or else the next golden hour. A big moonrise has it instead when it's the better of that evening's two, or once the golden hour is over.
export function pill(m, t = m.now) {
  const list = [0, 1, 2].flatMap(i => glows(m.days[i] ?? sun(m.t0 + i * DAY), i)), on = list.find(g => t >= g.from && t < g.to), next = list.find(g => g.name === 'Golden' && g.from > t), g = on ?? next, gold = on?.name === 'Golden' ? on : next;
  const event = (day, key) => day < 2 ? skies(m, day).find(e => e.key === key) : null, rated = event(gold.day, gold.key), today = m.days.findLast(d => t >= d.start) ?? m.days[0];
  const wins = e => e.t < gold.from || e.day === gold.day && gold.key === 'sunset' && (rank(e) > rank(rated) || rank(e) === rank(rated) && e.t < gold.to);
  const big = [0, 1].map(day => ({ ...event(day, 'moonrise'), day })).find(e => e.big && e.rating !== 'Poor' && e.t + UP > t && wins(e));
  const lit = on ? on.name.toLowerCase() : null, wait = (at, ends) => { const min = Math.ceil((at - t) / 60); return t !== m.now ? at < today.start + DAY ? '' : weekday(at) : ends ? `${lasts(min)} left` : min > 0 ? `In ${lasts(min < 180 ? min : Math.round(min / 60) * 60)}` : 'Up now'; };
  if (big) return { key: 'moonrise', day: big.day, from: big.t, to: big.t + UP, name: big.supermoon ? 'Supermoon' : 'Big moonrise', when: at12(big.t), lit, wait: wait(big.t), rating: big.rating, line: big.rating ? `${big.rating} moonrise` : skyWords(m, big.t) };
  const e = event(g.day, g.key), rating = e?.rating ?? null;
  return { key: e ? g.key : 'sunset', day: Math.min(g.day, 1), from: g.from, to: g.to, name: `${g.name} hour`, when: on ? `Until ${at12(g.to)}` : span(g.from, g.to), lit, wait: wait(on ? g.to : g.from, on), rating, line: rating ? `${rating} ${g.key}` : skyWords(m, (g.from + g.to) / 2) };
}
