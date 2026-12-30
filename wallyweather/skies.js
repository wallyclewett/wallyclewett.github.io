// Whether the clouds will be any good for each sunrise, sunset and big moonrise, which way to look, and where from. The page and the apps share it, so it's all sums and words.
// High and middle cloud catch the colour, and low cloud rarely does. But the light that colours them skims the ground 170 to 385 km away, so it needs a clear gap out there too.
// Scores run from 0 to 1, and so do shares of cloud. Times are Unix seconds, and bearings are degrees from true north.
import { sun, sunHeight, sunWay, moonLook, fullMoon, cloudCode } from './model.js';
import { ramp } from './rules.js';
import { bearing } from './rain.js';
import { skyName } from './icons.js';
import { HOUR, DAY, at12, span, hourOf, midnight, compass, weekday, fullDate } from './format.js';

const MINUTE = 60;
const GREAT = .8, GOOD = .6, FAIR = .35;
const CLEAR = .5;              // a clear, cloudless sunrise or sunset is Fair: a soft glow, with nothing to catch the colour. From .6 it would be Good
const COLOUR = 10 * MINUTE;    // the best colour comes this long before sunrise and after sunset, so that's when the cloud matters
const TRUST = 6 * HOUR;        // sooner than this, the forecast is close enough to call it the clouds
const word = s => s >= GREAT ? 'Great' : s >= GOOD ? 'Good' : s >= FAIR ? 'Fair' : 'Poor';

/* ---------- The rule ---------- */
// Cloud to catch the colour, times a clear gap for the light. `gap` is how clear it is 200 and 300 km out towards the sun, or null if there's no telling: then it's never Great.
export function colour({ low, mid, high, wet, gap }) {
  const canvas = 1 - (1 - mid) * (1 - high), seen = canvas * (1 - low), open = gap ?? (1 - low) * (1 - mid), lit = seen * open, clear = (1 - low) * (.5 + .5 * open);
  let score = Math.max(ramp(lit, [0, 0], [.15, .6], [.4, .8], [.8, 1]), ramp(clear, [.35, .1], [.75, CLEAR]) * (canvas > .5 && open < .4 ? .5 : 1));
  if (gap == null) score = Math.min(score, GREAT - .01);
  if (wet) score = Math.min(score, .3);
  const why = wet ? 'wet' : low > .6 ? 'low' : score >= GOOD ? 'lit' : canvas > .5 && open < .5 ? 'grey' : low > .35 ? 'patchy' : canvas < .2 ? 'clear' : open < .5 ? 'blocked' : 'some';
  return { score, why, seen, open };
}
// A moonrise near full. `sea` is the low cloud 60 km out, under it, and `sun` how high the sun is as it comes up: it's pale by day, and best from dusk on.
export function moonup({ low, mid, wet, sea, full = 1, sun = -6 }) {
  const clear = (1 - (sea ?? low)) * (1 - .5 * low) * (1 - .7 * mid), light = ramp(sun, [-1, 1], [3, .78], [8, .5]);
  let score = wet ? Math.min(.3, clear) : ramp(clear, [.2, 0], [.45, .35], [.65, .6], [.82, .8], [1, 1]) * light * ramp(full, [.9, .4], [.96, .85], [.985, 1]);
  if (sea == null) score = Math.min(score, GREAT - .01);
  return { score, why: wet ? 'wet' : (sea ?? low) > .5 ? 'sea' : low > .6 ? 'low' : clear < .65 ? 'some' : 'clear' };
}

/* ---------- The moon ---------- */
const NEARLY = .965; // lit this much, it looks full
// Whether a moonrise is rated at all, and whether it's worth going out for: up close to sunset, `late` minutes after it.
export const rises = ({ full }, late) => ({ near: full > NEARLY && late > -65 && late < 100, big: full > NEARLY && late > -25 && late < 50 });
// Full moons that are super by the stricter test, nine tenths of the way in from the year's furthest full moon to its nearest: the day, how far off in km, and the last one that was closer.
const SUPER = { '2026-11-25': [360765], '2026-12-24': [356738, 'January 2018'], '2027-01-22': [357644], '2028-01-12': [360268], '2028-02-11': [356721, 'January 2018'], '2028-03-11': [358071] };
const USUAL = 381100; // km, the average full moon

/* ---------- Words ---------- */
const LONG = { N: 'north', E: 'east', S: 'south', W: 'west' }, way = d => [...compass(d)].map(c => LONG[c]).join('-');
const NAMES = { sunrise: 'Sunrise', sunset: 'Sunset', moonrise: 'Moonrise', moonset: 'Moonset' };
const when = (t, i) => `${i ? 'Tomorrow' : hourOf(t) >= 17 ? 'Tonight' : 'Today'} at ${at12(t)}`;
const long = min => [min >= 60 && `${Math.floor(min / 60)} h`, min % 60 && `${min % 60} min`].filter(Boolean).join(' ');
const SUN = {
  wet: ['Rain due about then', 'Rain about then'], low: ['Low cloud in the way', '', 'Low cloud seldom takes the colour'], grey: ['Thick cloud all the way out', '', 'Little light gets in under it'],
  patchy: ['Patches of low cloud', '', 'Any colour comes in the gaps'], clear: ['A clear sky', '', 'A soft glow, with no cloud to colour'], blocked: ['Cloudy further out', '', 'It stops most of the light getting here'], some: ['A little high cloud', '', 'A touch of colour at best'],
};
function sunWords({ why, score, seen, open }, sky, gone) {
  if (why === 'lit') return [sky.high * (1 - sky.mid) >= sky.mid ? 'High cloud to catch the light' : 'Cloud to catch the light', sky.gap == null ? 'No word on the cloud further out' : score >= GREAT ? 'Clear further out, so the light gets through' : open < .7 ? 'Cloud further out takes some of the light' : 'Not a lot of it, so softer colour'];
  const [head, past, more = ''] = SUN[why];
  return why === 'wet' ? [gone ? past : head, !gone && seen * open > .15 ? 'High cloud could glow if it holds off' : ''] : [head, sky.gap == null ? 'No word on the cloud further out' : more];
}

/* ---------- Where from ---------- */
const VIEW = { sea: 'open sea', strip: 'Bribie’s low strip', hills: 'the hinterland', land: 'land' }, PEAKS = [232, 251]; // the Glass House Mountains, from Bulcock Beach
const ORDER = ['Dicky Beach', 'Shelly Beach', 'Moffat Beach', 'Kings Beach', 'Ballinger Beach', 'Currimundi Beach', 'Wurtulla Beach', 'Bulcock Beach', 'Golden Beach', 'Diamond Head'];
function place(to, beaches) {
  const east = to < 180, all = ORDER.map(n => beaches.find(b => b.name === n)).filter(Boolean).map(b => [b, b.sees?.find(([a, z]) => to >= a && to <= z)?.[2]]).filter(([, over]) => over), over = all[0]?.[1] ?? (east ? 'sea' : 'hills');
  const l = all.filter(q => q[1] === over).map(q => q[0].name), view = over === 'hills' && to >= PEAKS[0] && to <= PEAKS[1] ? 'the Glass House Mountains' : VIEW[over];
  const names = n => { const s = l.slice(0, n), shared = s.length > 1 && s.every(k => k.endsWith(' Beach')), q = s.map((k, j) => shared && j < s.length - 1 ? k.slice(0, -6) : k); return q.length > 1 ? `${q.slice(0, -1).join(', ')} or ${q.at(-1)}` : q[0]; };
  for (let n = 3; n; n--) if (l.length >= n && `${names(n)}, over ${view}`.length <= 45) return { spot: `${names(n)}, over ${view}`, from: l[0], over };
  return { spot: `Over ${view}`, from: null, over };
}

/* ---------- A day's four ---------- */
function sky(m, key, t) {
  const at = key === 'sunrise' ? t - COLOUR : key === 'sunset' ? t + COLOUR : t, h = m.f.at(at), far = m.f.far(at), part = v => v == null ? null : v / 100;
  const wet = h.code >= 95 || h.rain >= .5 || h.mm > .15 && h.rain >= .3;
  return { low: part(h.low), mid: part(h.mid), high: part(h.high), gap: key === 'sunrise' ? far.up : key === 'sunset' ? far.down : far.sea == null ? null : 1 - far.sea, rain: h.rain, wet, sun: sunHeight(t) };
}
function event(m, i, key, t) {
  const d = m.days[i], s = sky(m, key, t), gone = t < m.now, moony = key.startsWith('moon'), known = s.low != null, look = moony ? moonLook(t) : null, to = Math.round(bearing(...look?.way ?? sunWay(t))) % 360;
  let r = null, big = false, supermoon = false, third, head = 'No forecast right now', more = '';
  if (moony) {
    const late = (t - d.set) / MINUTE, is = key === 'moonrise' ? rises(look, late) : {}, full = fullMoon(t), day = new Date((full + 10 * HOUR) * 1000).toISOString().slice(0, 10), [km, since] = SUPER[day] ?? [];
    big = !!is.big; supermoon = !!km && Math.abs(full - t) < 12.5 * HOUR; Object.assign(s, { full: look.full, tilt: look.tilt, turn: look.turn, wide: look.wide });
    const far = supermoon ? km : look.far, wider = USUAL / far - 1, size = Math.abs(wider) < .015 ? 'About its usual size' : `${Math.round(Math.abs(wider) * 100)}% ${wider > 0 ? 'wider' : 'narrower'} and ${Math.round(Math.abs((1 + wider) ** 2 - 1) * 100)}% ${wider > 0 ? 'brighter' : 'dimmer'} than usual`;
    const gap = Math.round((midnight(full) - m.t0) / DAY), next = full > t ? full : fullMoon(full + 29.53 * DAY);
    third = supermoon ? { label: 'Supermoon', head: since ? `Closest full moon since ${since}` : `Only ${Math.round(km / 1000)},000 km away`, more: size } : look.full > NEARLY ? { label: 'Full moon', head: `Full ${gap === 0 ? 'today' : gap === 1 ? 'tomorrow' : gap === -1 ? 'yesterday' : `on ${weekday(full)}`}`, more: size } : { label: 'How full', head: `${Math.round(look.full * 100)}% lit, and ${next - t < 14.77 * DAY ? 'growing' : 'shrinking'}`, more: `Full moon on ${fullDate(next)}` };
    if (known) {
      r = is.near ? moonup({ ...s, sea: s.gap == null ? null : 1 - s.gap }) : null; const w = r?.why ?? (s.wet ? 'wet' : 'plain'), gapMin = Math.round(late), dark = s.sun < -12 ? 'in the dark' : s.sun < -3 ? 'in the last light' : s.sun < 1 ? 'as the light goes' : 'so it’s pale';
      head = { wet: gone ? 'Rain about then' : 'Rain due about then', sea: 'Low cloud out to sea', low: 'Low cloud overhead', some: 'Some cloud about', clear: s.gap == null ? 'Clear here' : 'Clear out to sea', plain: ['A clear sky', 'Mostly clear', 'Partly cloudy', 'Cloudy'][cloudCode(m.f.at(t).cloud)] }[w];
      more = is.near ? (s.gap == null ? 'No word on the cloud out to sea' : `Up ${long(Math.abs(gapMin))} ${gapMin < 0 ? 'before' : 'after'} sunset, ${dark}`) : key === 'moonrise' ? s.sun > 0 ? 'It comes up by day, so it’s pale' : 'It comes up in the dark' : s.sun > 0 ? 'It goes down by day, so it’s pale' : 'It goes down in the dark';
    }
  } else {
    if (known) { r = colour(s); [head, more] = sunWords(r, s, gone); }
    third = { label: 'Golden hour', head: span(...d.golden[+(key === 'sunset')]), more: `The best colour comes just ${key === 'sunset' ? 'after it sets' : 'before it rises'}` };
  }
  return { key, name: NAMES[key], t, when: when(t, i), to, way: way(to), brief: compass(to), rating: r && word(r.score), label: t - m.now > TRUST ? 'Forecast so far' : 'The clouds', head, more, ...place(to, m.beaches), third, big, supermoon, sky: s };
}
// Sunrise, sunset, moonrise and moonset on one of the outlook's two days, in time order. Once a month or so the moon doesn't rise, or set, until the day after: then it's left out.
export function skies(m, i) {
  const d = m.days[i], ends = d.start + DAY;
  return [['sunrise', d.rise], ['sunset', d.set], ['moonrise', d.moon.rise], ['moonset', d.moon.set]].filter(([, t]) => t < ends).sort((a, b) => a[1] - b[1]).map(([key, t]) => event(m, i, key, t));
}

/* ---------- The golden hour's button ---------- */
const glows = ({ first, last, golden: [[a, b], [c, d]] }) => [['Blue', first, a], ['Golden', a, b], ['Golden', c, d], ['Blue', d, last]];
const UP = 20 * MINUTE; // how long a big moon has the button once it's up
const skyLine = (m, t) => { const h = m.f.at(t); return h.code == null ? '' : skyName(h.code > 3 ? h.code : cloudCode(h.cloud)); };
// What it says at `t`: the golden or blue hour that's on, or the next golden hour. A big moonrise has it instead when that comes before the golden hour is over.
export function pill(m, t = m.now) {
  const live = t === m.now, list = [0, 1, 2].flatMap(i => glows(m.days[i] ?? sun(m.t0 + i * DAY)).map(g => [...g, i])), on = list.find(([, a, b]) => t >= a && t < b), [name, from, to, i] = on ?? list.find(([n, a]) => n === 'Golden' && a > t);
  const today = m.days.findLast(d => t >= d.start) ?? m.days[0], key = hourOf(from) < 12 ? 'sunrise' : 'sunset', golden = list.find(([n, , b]) => n === 'Golden' && b > t);
  const moon = [0, 1].flatMap(j => skies(m, j).filter(e => e.big && e.rating !== 'Poor').map(e => ({ ...e, day: j }))).find(e => e.t > t ? e.t < golden[2] : t - e.t < UP && on?.[0] !== 'Golden');
  const lit = on ? name.toLowerCase() : null, wait = (at, left) => { const min = Math.ceil((at - t) / 60); return !live ? at < today.start + DAY ? '' : weekday(at) : left ? `${long(min)} left` : min > 0 ? `In ${long(min)}` : 'Up now'; };
  if (moon) return { key: 'moonrise', day: moon.day, from: moon.t, to: moon.t + UP, name: moon.supermoon ? 'Supermoon' : 'Big moonrise', when: at12(moon.t), lit, wait: wait(moon.t), rating: moon.rating, line: moon.rating ? `${moon.rating} moonrise` : skyLine(m, moon.t) };
  const e = i < 2 && skies(m, i).find(e => e.key === key), rating = e ? e.rating : null;
  return { key: i < 2 ? key : 'sunset', day: Math.min(i, 1), from, to, name: `${name} hour`, when: on ? `Until ${at12(to)}` : span(from, to), lit, wait: wait(on ? to : from, on), rating, line: rating ? `${rating} ${key}` : skyLine(m, (from + to) / 2) };
}
