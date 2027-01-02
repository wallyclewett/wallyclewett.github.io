// Walking, running, riding, playgrounds, boats and fishing: how each rates at any moment, the best time for it, and the words for both. They go by a path, a park,
// a ramp or a jetty, not a beach, so they're kept apart from rules.js. Scores run from 0 to 1, as there, and every threshold is here.
// The cut-offs were set on two years of past hours at Caloundra, from December 2024 to December 2026, so each number of stars turns up in every season.
import { ramp, relation, pour, GALE } from './rules.js';
import { there } from './thirds.js';
import { uvBand } from './words.js';
import { meanDir } from './local.js';
import { HOUR, at12, compass, num, speed, unit } from './format.js';

const GREAT = .8, GOOD = .6, FAIR = .38, HALF = HOUR / 2;
const word = (score, fair = FAIR) => score >= GREAT ? 'Great' : score >= GOOD ? 'Good' : score >= fair ? 'Fair' : 'Poor';
const mean = list => list.reduce((a, b) => a + b, 0) / list.length, most = (list, k) => Math.max(...list.map(h => h[k] ?? 0));
const heat = h => h.feels ?? h.temp ?? 22, sunny = h => h.uv >= 2.5; // strong enough to cover up for

/* ---------- Where ---------- */
// The path runs up the coast from Golden Beach to Currimundi Lake, so a wind along it is either against you or behind you.
const ALONG = 15, SHELLY = 77; // which way it heads, and which way the coast faces past Kings Beach
const against = dir => { const d = Math.abs(((dir - ALONG + 540) % 360) - 180); return d < 60 ? 'north' : d > 120 ? 'south' : ''; };
// Each walk has its moment: through the trees while the sun's strong or it's blowing, round the cliffs as the sun comes up over the sea, beside the Passage while it's still, and along the boardwalks the rest of the time. After each are the places it can stand on the map, roomiest first.
export const suits = (h, day) => { const { speed } = there(h); return h.uv >= 6 || sunny(h) && heat(h) >= 28 ? 'sun' : speed >= 16 ? 'wind' : h.t < day.rise + HALF && !(h.cloud > 80) ? 'dawn' : speed < 5 ? 'still' : ''; };
const TREES = ['Dicky to Currimundi Lake', 'Ballinger Beach', 'Currimundi Beach', 'Dicky Beach', 'Currimundi Lake'];
const WALKS = { sun: TREES, wind: TREES, dawn: ['Kings to Moffat', 'Shelly Beach', 'Moffat Beach', 'Kings Beach'], still: ['Golden Beach Esplanade', 'Diamond Head', 'Golden Beach'], '': ['Bulcock to Kings', 'Bulcock Beach', 'Happy Valley', 'Kings Beach'] };
// Kings to Moffat is open to the sea, so it gets the open beaches' wind: see thirds.js. The rest get the Passage's, and so does the path to the lake, as its trees keep the extra off.
const OPEN = { open: true }, EXPOSED = new Set(['Kings to Moffat', 'Kings Beach to Moffat', 'Kings Beach']);
const blown = (a, h, day, beach) => { const [where] = spot(a, h, day, beach); return { ...there(h, EXPOSED.has(where) ? OPEN : null), bare: a === 'play' && where === 'Kings Beach' }; };
// Every place for each, and which is best at a moment. The sandbanks and Bribie Island keep most wind off the ramps. A southerly has a kilometre of open water to the Power Boat Club, and less than half that to Maloja Avenue.
const PLACES = {
  stroll: Object.values(WALKS), run: [['Golden Beach to Bulcock', 'Golden Beach', 'Bulcock Beach'], ['Kings Beach to Moffat', 'Shelly Beach', 'Kings Beach', 'Moffat Beach']], bike: [['Golden Beach path', 'Golden Beach', 'Diamond Head']],
  play: [['Ayliffe Park', 'Golden Beach'], ['Kings Beach', 'Kings Beach'], ['Keith Hill Park', 'Diamond Head']], boat: [['Power Boat Club ramp', 'Golden Beach'], ['Maloja Avenue ramp', 'Bulcock Beach'], ['Bells Creek ramp', 'Diamond Head']], fish: [['Golden Beach', 'Golden Beach']],
}, BEST = {
  stroll: (h, day) => WALKS[suits(h, day)],
  run: h => PLACES.run[+(heat(h) >= 26.5 && there(h, OPEN).speed >= 5 && relation(there(h, OPEN).dir, SHELLY) === 'onshore')], // on a hot day, where the sea breeze comes in
  bike: () => PLACES.bike[0],
  play: h => PLACES.play[+!sunny(h)], // under shade sails while the UV calls for it, and fully fenced when it doesn't
  boat: h => PLACES.boat[+(h.speed >= 6 && h.dir > 124 && h.dir < 214)],
  fish: () => PLACES.fish[0],
};
// On a beach's own card it's the one that's there: the best of them if that is, or else the first. `isAt` says whether there's one at all.
const nearby = beach => ([, ...near]) => near.includes(beach), spot = (a, h, day, beach) => { const best = BEST[a](h, day); return !beach || nearby(beach)(best) ? best : PLACES[a].find(nearby(beach)); };
export const isAt = (a, beach) => PLACES[a].some(nearby(beach));

/* ---------- How good ---------- */
const PARTS = {
  // For the view as much as the exercise, so it's easier on heat than a run is, and harder on cold, wind and showers.
  stroll: h => ({
    storm: +!h.storm,
    heat: ramp(heat(h), [26, 1], [30, .78], [34, .5], [38, .2]),
    sun: ramp(h.uv ?? 0, [3, 1], [6, .88], [12, .7]), // from 6 up it's the shady walk
    cold: ramp(heat(h), [4, .5], [10, .82], [14, 1]),
    wind: ramp(h.speed ?? 0, [12, 1], [15.5, .82], [19.5, .6], [26, .35], [GALE, 0]), // up to 8 m/s is comfortable for a stroll by Lawson's rules, which engineers go by, and over 10 m/s is too much for any walk
    rain: ramp(h.rain ?? 0, [.3, 1], [.7, .55]) * pour(h),
  }),
  run: h => ({
    storm: +!h.storm,
    heat: ramp(heat(h), [22, 1], [27, .68], [32, .42], [37, .1]),
    sun: ramp(h.uv ?? 0, [3, 1], [8, .78], [12, .55]),
    wind: ramp(h.speed ?? 0, [15, 1], [28, .5], [GALE, 0]),
    rain: ramp(h.rain ?? 0, [.4, 1], [.8, .6]) * pour(h),
  }),
  bike: h => ({
    storm: +!h.storm,
    wind: ramp(h.speed, [8, 1], [11, .85], [15, .62], [19, .4], [25, .1]),
    gust: ramp(h.gust ?? 0, [22, 1], [34, .4]),
    heat: ramp(heat(h), [27, 1], [32, .75], [38, .3]), // you make your own breeze
    sun: ramp(h.uv ?? 0, [3, 1], [8, .8], [12, .6]),
    rain: ramp(h.rain ?? 0, [.3, 1], [.7, .55]) * pour(h),
  }),
  play: h => ({
    storm: +!h.storm,
    heat: ramp(heat(h), [27, 1], [31, .76], [36, .35]),
    sun: ramp(h.uv ?? 0, [3, 1], [7, .82], [11, .55]) ** (h.bare ? 2 : 1), // a shade sail helps, but the sun still gets in round it. With none it counts twice
    cold: ramp(heat(h), [6, .5], [13, .85], [16, 1]),
    wind: ramp(h.speed ?? 0, [14, 1], [25, .5], [GALE, 0]),
    rain: ramp(h.rain ?? 0, [.3, 1], [.7, .5]) * pour(h) * ramp(h.wet ?? 0, [.4, 1], [2, .75]), // and slides stay wet for a while
  }),
  // A small open boat on the Passage. The Bureau says over 15 knots doesn't suit small boats.
  boat: h => ({
    storm: +!h.storm,
    wind: ramp(h.speed, [7, 1], [10, .82], [13, .58], [15, .37], [19, 0]),
    gust: ramp(h.gust ?? 0, [17, 1], [23, .72], [30, .2]),
    tide: ramp(h.tide ?? .8, [.15, .7], [.6, 1]), // less water over the banks
    rain: ramp(h.rain ?? 0, [.4, 1], [.8, .65]) * pour(h),
    sun: ramp(h.uv ?? 0, [7, 1], [12, .85]),
  }),
  // Moving water and low light are what anglers go by. Nobody has measured it here.
  fish: (h, day) => ({
    storm: +!h.storm,
    tide: ramp(Math.abs(h.flow ?? .1), [.02, .62], [.11, 1]),
    light: ramp(Math.min(Math.abs(h.t - day.rise), Math.abs(h.t - day.set)) / HOUR, [1.25, 1], [2.75, h.cloud > 65 ? .86 : .74]),
    wind: ramp(h.speed, [8, 1], [12, .82], [18, .4], [24, 0]),
    heat: ramp(heat(h), [30, 1], [37, .6]),
    rain: ramp(h.rain ?? 0, [.5, 1], [.9, .7]) * pour(h),
  }),
};
export const SHORE = Object.keys(PARTS);
export const NAMES = { stroll: 'Walk', run: 'Run', bike: 'Bike', play: 'Play', boat: 'Boat', fish: 'Fish' };
const LIGHT = { stroll: ['first', 'last'], run: ['first', 'last'], bike: ['first', 'last'], play: ['rise', 'set'], boat: ['rise', 'set'], fish: ['first', 'last'], walk: ['first', 'last'] };
const LONG = { stroll: [1], run: [1], bike: [1.5, 1], play: [1.5, 1], boat: [3, 2, 1.5, 1], fish: [2, 1.5, 1], walk: [1] }; // hours you'd want for it, longest first. A shorter one only wins with more stars
const ready = (a, h) => [h.speed, h.dir, h.feels ?? h.temp, h.uv, a === 'boat' ? h.gust : 0].every(v => v != null); // never a guess at the sun, or at a boat's gusts

// A moment with what these need besides: how fast the tide's moving, in metres an hour, and how much it has rained in the two hours before.
export function moment(h, at) {
  const [a, b] = [h.t - 900, h.t + 900].map(t => at(t).tide);
  return { ...h, flow: a == null || b == null ? null : (b - a) * 2, wet: [0, .5, 1, 1.5].reduce((sum, back) => sum + (at(h.t - back * HOUR).mm ?? 0) / 2, 0) };
}
const score = (a, h, day) => { const worst = Object.entries(PARTS[a](h, day)).sort((x, y) => x[1] - y[1]); return { score: worst.reduce((x, y) => x * y[1], 1), part: worst[0][0], worst }; };
const BRIEF = { 'Dicky to Currimundi Lake': 'Dicky to the lake', 'Golden Beach Esplanade': 'Golden Beach', 'Golden Beach to Bulcock': 'Golden Beach path', 'Kings Beach to Moffat': 'Kings to Moffat', 'Power Boat Club ramp': 'Power Boat Club', 'Maloja Avenue ramp': 'Maloja Avenue', 'Bells Creek ramp': 'Bells Creek' }; // for a narrow column
const LINK = { stroll: '', run: '', bike: 'the', play: 'at', boat: 'from', fish: 'at' }; // "Bike the Golden Beach path"
const placed = (a, h, day, beach) => { const [where, ...near] = spot(a, h, day, beach); return { what: NAMES[a], link: LINK[a], where, brief: BRIEF[where], near, ...(a === 'stroll' && { suits: where === BEST.stroll(h, day)[0] ? suits(h, day) : '' }) }; }, nowhere = a => ({ activity: a, what: NAMES[a], link: '', where: '', near: [], none: true });

// How it rates at a moment, at its best place or at a `beach`. `h` comes from `moment`, and `day` has `first` and `last` light, `rise` and `set`.
export function shoreNow(a, h, day, beach) {
  if (!ready(a, h)) return nowhere(a); h = blown(a, h, day, beach);
  const [from, to] = LIGHT[a], dark = h.t < day[from] || h.t > day[to], s = { ...score(a, h, day), ...(dark && { score: 0, part: 'dark' }) };
  const p = { activity: a, ...placed(a, h, day, beach), ...s, rating: word(s.score), steps: [h] };
  return { ...p, say: words(p, day), few: words(p, day, true) };
}
// The best time in a day for something, from `now` on: the whole stretch that keeps as many stars as its best hour or so. `rated` gives a moment's score, and `fair` is the least for one star.
// Null when there's no forecast, or no light left.
export function best(a, day, now, rated, fair = FAIR) {
  const [from, to] = LIGHT[a], steps = [];
  for (let t = Math.max(Math.ceil(day[from] / HALF), Math.floor(now / HALF)) * HALF; t <= day[to]; t += HALF) { const s = rated(t); if (s) steps.push({ t, ...s }); }
  const earns = v => [fair, GOOD, GREAT].filter(least => v >= least).length; let top = null; if (steps.length < 2) return null;
  for (const hours of LONG[a]) {
    const n = Math.min(hours * 2, steps.length - 1); let most = null;
    for (let i = 0; i + n < steps.length; i++) { const l = steps.slice(i, i + n + 1).map(s => s.score), v = .6 * mean(l) + .4 * Math.min(...l); if (!most || v > most.v + 1e-6) most = { v, i, j: i + n }; }
    if (!top || earns(most.v) > earns(top.v)) top = most;
  }
  let { v, i, j } = top; const rating = word(v, fair), least = { Great: GREAT, Good: GOOD, Fair: fair }[rating] ?? 2;
  while (steps[i - 1]?.score >= least) i--; while (steps[j + 1]?.score >= least) j++;
  if (least < 1) { while (j - i > 1 && steps[i].score < least) i++; while (j - i > 1 && steps[j].score < least) j--; } // and a weak end isn't part of it
  const run = steps.slice(i, j + 1), low = run.reduce((x, y) => y.score < x.score ? y : x), { t, h, score, ...why } = low;
  return { activity: a, rating, none: rating === 'Poor', from: run[0].t, to: run.at(-1).t, all: now < day[from] && run.length === steps.length, steps: run.map(s => s.h), low: low.h, ...why, score: v };
}
// `live` is what it's like right now, for the half hour we're in: it's been measured, so it beats the forecast.
export function shoreBest(a, day, at, now = 0, live = null, beach) {
  const p = best(a, day, now, t => { let h = moment(live && t <= now ? live : at(t), at); return ready(a, h) && (h = blown(a, h, day, beach), { h, ...score(a, h, day) }); }); if (!p) return { ...nowhere(a), rating: 'Poor', steps: [] };
  Object.assign(p, placed(a, p.none ? p.low : middle(p.steps), day, beach));
  return { ...p, say: words(p, day), few: words(p, day, true) };
}

/* ---------- In words ---------- */
const range = (list, f) => { const [a, b] = [Math.min(...list), Math.max(...list)].map(v => f(v)); return a === b ? a : `${a} to ${b}`; };
const blow = (steps, way = true) => { const v = steps.map(h => h.speed); return Math.max(...v) < .5 ? 'No wind' : `${range(v, speed)} ${unit()}${way ? ` ${compass(meanDir(steps))}` : ''}`; };
const uv = steps => { const v = most(steps, 'uv'); return uvBand(v).key === 'sweet' ? 'No hat needed' : steps.length > 1 ? `UV up to ${num(v)}` : `UV ${num(v)}`; };
// Which way to ride so the wind brings you home, or nothing when there's hardly any.
export const heading = steps => mean(steps.map(h => h.speed)) < 4 ? '' : against(meanDir(steps) ?? 0) || 'across';
const goes = steps => { const way = heading(steps); return !way ? '' : way === 'across' ? 'Across the path' : `Go ${way} first`; };
const tideWay = steps => { const f = mean(steps.map(h => h.flow ?? 0)); return steps[0].flow == null ? '' : Math.abs(f) < .035 ? steps.length > 1 ? 'Tide turning' : 'Slack tide' : `Tide running ${f > 0 ? 'in' : 'out'}`; };
const middle = steps => steps[steps.length >> 1], bare = t => at12(t).replace(/\s?[ap]m$/, ''); // dawn and dusk go without saying am or pm
const FOR = { // what matters most, then what comes next
  stroll: (s, day, p) => [`Feels like ${range(s.map(heat), num)}°`, { sun: 'Shady path', wind: 'Sheltered path', dawn: `Sunrise ${at12(day.rise)}`, still: 'Hardly any wind' }[p.suits] ?? uv(s)], // and why it's that walk
  run: s => [`Feels like ${range(s.map(heat), num)}°`, uv(s)],
  bike: s => [blow(s), goes(s)],
  play: (s, day, p) => [p.where === 'Keith Hill Park' ? 'Some shade' : p.where !== 'Kings Beach' ? 'Shade sails' : sunny(middle(s)) ? 'No shade' : 'Fully fenced', uv(s)],
  boat: s => { const gust = most(s, 'gust'); return [`${blow(s)}${gust > most(s, 'speed') + 1 ? `, gusts ${speed(gust)}` : ''}`, s.length === 1 && s[0].flow != null && gust < 17.5 ? `Tide ${s[0].flow > 0 ? 'rising' : 'falling'}` : '']; }, // big gusts are news enough on their own
  fish: (s, day) => { const h = middle(s), near = t => Math.abs(h.t - t) < 2 * HOUR; return [tideWay(s), near(day.set) ? `Dusk ${bare(day.set)}` : near(day.rise) ? `Dawn ${bare(day.rise)}` : h.cloud > 65 ? 'Cloudy' : 'Bright sun']; },
};
const FEW = { bike: s => /^Go/.test(goes(s)) ? goes(s) : blow(s), boat: s => blow(s) }; // the one thing to say when there's only room, or time, for one
const THING = { heat: 'heat', sun: 'sun', cold: 'cold', wind: 'wind', gust: 'gusts', rain: 'rain', tide: 'low tide', light: 'bright sun' };
function words(p, day, few) {
  const { activity: a, steps, part, rating, worst } = p, [h] = steps;
  if (rating !== 'Poor') {
    const [first, next] = FOR[a](steps, day, p), wet = part === 'rain' && worst[0][1] < .9; // what's costing it a star
    return few ? FEW[a]?.(steps) ?? first : [wet ? FEW[a]?.(steps) ?? first : first, wet ? h.rain < .4 && a === 'play' ? 'Slides may be wet' : a === 'fish' ? 'Showers' : 'Showers about' : next].filter(Boolean).join('. ');
  }
  if (part === 'dark') return h.t < day.first || h.t > day.last ? 'Too dark' : h.t < day.rise ? 'Before sunrise' : 'After sunset';
  if (part === 'storm') return 'Storms about';
  if (worst[0][1] > .45) { // no one thing is that bad, but two add up
    const [x, y] = worst.map(([k]) => a === 'fish' && k === 'tide' ? 'slack tide' : THING[k]), one = `${x[0].toUpperCase()}${x.slice(1)}`, both = `${one} and ${y}`; return few && both.length > 20 ? one : both;
  }
  const at = few && steps.length === 1 ? '' : 'feels like ';
  return { rain: 'Too wet', tide: a === 'fish' ? 'Slack tide' : `Tide too low, ${num(h.tide, 1)} m`, light: 'Too bright', sun: `Too much sun, UV ${num(most(steps, 'uv'))}`,
    heat: `Too hot, ${at}${num(Math.max(...steps.map(heat)))}°`, cold: `Too cold, ${at}${num(Math.min(...steps.map(heat)))}°`,
    gust: `Too gusty, ${speed(most(steps, 'gust'))} ${unit()}`, wind: `Too windy, ${blow(steps, !few)}` }[part];
}
