// Rates each activity at any moment, and finds the best times for it. Every threshold is here: change them to suit.
// Scores run from 0 to 1. Speeds are knots, heights metres, times Unix seconds.
import { BANK, BEACHES } from './beaches.js';
import { there } from './thirds.js';
import { meanDir } from './local.js';

export const SAIL_RANGE = [12, 18];               // the wind you like, in the sailboat
const HOURS = { surf: [5, 11], swim: [5, 11], sail: [8, 18], paddle: [5, 19], pool: [7, 19] }; // earliest start and latest finish, while it's light
const AT_LAKE = [5, 18], LATER = .85;             // the tide sets the time for the lake, though a morning swim still comes first
const SESSION = { surf: [2, 1.5, 1], swim: [1], sail: [3, 2.5, 2], paddle: [2, 1.5], pool: [1.5, 1] }; // hours, longest first
const GREAT = .8, GOOD = .6;
const FAIR = { surf: .35, swim: .35, sail: .35, paddle: .45, pool: .45, walk: .35 }; // below this it's poor: for sailing, more than a knot or so outside the wind you like
const WORTH = { ...FAIR, sail: .5 };              // a whole session has to do better than that
const EXTRA = { paddle: .1, pool: .08 }; // these fit around the others: enough to nudge their times, not to push one out
const AGAIN = .5;                                 // worth a second go later in the day
const RARE = { sail: 1.3, surf: 1.25, paddle: 1.1, swim: 1, pool: .7 }; // good wind and good surf come less often, so they win "best of the day"
export const rank = p => p?.score ? p.score * RARE[p.activity] + (p.score >= GOOD) + (p.score >= FAIR[p.activity]) : 0; // though anything good beats anything fair, and that beats anything poor
const PLACES = {
  surf: ['Dicky Beach', 'Wurtulla Beach', 'Currimundi Beach', 'Ballinger Beach', 'Moffat Beach', 'Kings Beach', 'Bribie Island North', 'Happy Valley', 'Bribie Island South'], // when two rate the same, the first wins
  swim: ['Kings Beach', 'Dicky Beach', 'Currimundi Beach', 'Moffat Beach', 'Ballinger Beach', 'Happy Valley', 'Bribie Island North', 'Bribie Island South', 'Currimundi Lake'], // only beaches with waves, and the lake while the sea runs in
  sail: ['Golden Beach', 'Diamond Head'],
  paddle: ['Golden Beach', 'Diamond Head', 'Bulcock Beach', BANK, 'Currimundi Lake', 'Kings Beach', 'Moffat Beach', 'Dicky Beach', 'Currimundi Beach', 'Wurtulla Beach', 'Happy Valley'], // standing up, anywhere the water's flat. The first is home: across to Bribie Island and back. The sandbank's one more beach, out in the Passage: paddle over on any board while the tide's up, then chill or surf the baby waves
  pool: ['Pool'], // at the resort, so it isn't on the map
  walk: ['Wurtulla Beach', 'Ballinger Beach'], // with the dog at low tide. It only shows on the map
};
const HOME = ['sail', 'walk']; // these keep to the first of theirs that's switched on
const GUARDS = { 'Kings Beach': 1, 'Dicky Beach': 1, 'Currimundi Beach': 1, 'Bribie Island North': .85, 'Bribie Island South': .85 }, NONE = .92; // lifeguards for part of the day, or a long way from help. Happy Valley's come and go with the season
export const REACH = { 'Bribie Island North': .96, 'Bribie Island South': .92 }; // a long walk down the sand from Happy Valley, or a paddle, so they have to be clearly better
export const FLAT = ['Golden Beach', 'Diamond Head', 'Bulcock Beach', 'Currimundi Lake', BANK]; // no swell gets in, so they're flat whatever the sea is doing

// What sets one surf beach apart from the next, beside how it faces. What isn't here is the same as Dicky Beach.
// `SIZE` is how big the waves usually are there, beside Dicky's 1 m. Surf Life Saving's averages are 1.5 m at Wurtulla, a little less towards the creek, under 1 m at Moffat and .5 to 1 m at Kings.
// They're judged by eye, so only half of each difference counts. There's none for Currimundi, which goes between its neighbours.
const SIZE = { 'Wurtulla Beach': 1.25, 'Currimundi Beach': 1.15, 'Moffat Beach': .95, 'Kings Beach': .87 };
const TAKES = { 'Moffat Beach': 90 }; // where the swell comes straight in from, if that isn't the way it faces: surf guides have Moffat taking it from the south-east too
export const LIKES = { 'Moffat Beach': [[.4, .92], [1, 1]], 'Happy Valley': [[.9, 1], [1.5, .9]] }; // a light touch of tide, as [metres, score]: Moffat's easier to ride with more of it, and Happy Valley's better with less

const POOL = { name: 'Pool' };

// What you can sail. Everyone starts with the first, the sailboat, and ticks the others if they have them. They're all `sail`, so there's one of them on the page: the best of what's ticked.
export const CRAFTS = ['sail', 'kite', 'wing', 'windsurf'];
const BOAT = CRAFTS.slice(0, 1);
// `wind` is in knots, and `gusts` how far they go over it. Makers' charts and riding schools have kites and wings going from 12 knots or so, and everyone's happy by 15 or 16. `likes` is the green on the wind's graph.
// `from` is where each launches, and with the stars equal the first wins, unless another on flat water has a much longer line to sail (`launchOf` below): kites where there's the most sand, the others on flat water. Moffat is where wingers go in a south-easterly: it blows along the beach there,
// and the swell bends in round the headland. Kites are left out of it because of the rocky point, and out of Diamond Head because there's no room to launch one.
// After Moffat, Currimundi comes before Dicky for these two because it faces due east, so a northerly and a southerly both blow along it. It's all from riders' guides, some of them older than the sand that closed
// the channel at Bulcock, so it's a first guess for someone who rides here to put right. Bulcock is left out, as it's closed in now and full of swimmers.
const RIGS = {
  kite: { wind: [[10, 0], [12, .45], [15, .9], [17, 1], [26, 1], [31, .4], [36, 0]], gusts: [[7, 1], [12, .6], [17, .1]], likes: [14, 27], from: ['Dicky Beach', 'Currimundi Beach', 'Golden Beach', 'Happy Valley'] },
  wing: { wind: [[10, 0], [12, .5], [14, .9], [16, 1], [25, 1], [31, .45], [36, 0]], gusts: [[8, 1], [14, .7], [20, .3]], likes: [14, 26], from: ['Golden Beach', 'Diamond Head', 'Moffat Beach', 'Currimundi Beach', 'Dicky Beach', 'Happy Valley'] },
  windsurf: { wind: [[10, 0], [12, .4], [15, .75], [18, 1], [28, 1], [34, .5], [40, 0]], gusts: [[8, 1], [14, .7], [20, .3]], likes: [15, 29], from: ['Golden Beach', 'Diamond Head', 'Moffat Beach', 'Currimundi Beach', 'Dicky Beach', 'Happy Valley'] },
};
const LAUNCHES = Object.fromEntries(Object.entries(RIGS).map(([craft, { from }]) => [craft, from.map(n => ({ ...BEACHES.find(b => b.name === n), craft }))])); // each is a beach that knows what it's for
// Metres of open water upwind, 120 m off the sand, by compass point from north. 5000 is open sea. Measured on the satellite picture of 6 December 2026 (Sentinel-2, 10 m): the run ends at town, or at trees 30 m deep.
// Golden Beach's is the best of Ayliffe Park, the gap and the Power Boat Club, since you can launch anywhere along it.
const CLEAR = {
  'Currimundi Beach': [5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 1360, 410, 280, 250, 250, 280, 370, 780],
  'Dicky Beach': [5000, 5000, 5000, 5000, 5000, 5000, 5000, 1080, 480, 330, 240, 210, 220, 260, 370, 830],
  'Moffat Beach': [5000, 5000, 5000, 5000, 5000, 5000, 520, 340, 260, 230, 240, 260, 270, 230, 280, 1350],
  'Happy Valley': [350, 780, 1070, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 750, 660, 680, 1230, 410, 340],
  'Golden Beach': [2050, 1790, 5000, 5000, 5000, 5000, 5000, 5000, 2830, 5000, 800, 470, 330, 310, 390, 670],
  'Diamond Head': [480, 2840, 5000, 5000, 5000, 800, 590, 610, 5000, 5000, 480, 230, 170, 160, 180, 280],
};
// The same for a wind from any direction, straight across between the two nearest points.
export const clear = (beach, dir) => {
  const list = CLEAR[beach.name]; if (!list || dir == null) return 5000;
  const at = (dir + 360) % 360 / 22.5, i = Math.floor(at), a = list[i % 16], b = list[(i + 1) % 16]; return a + (b - a) * (at - i);
};
// The line to sail from each launch: where it starts, in metres like beaches.js, then its course and how far it goes, for a wind from north, then each compass point round. tools/make_runs.py works it out and prints this.
// On the open sea it's 800 m out and back, across the wind. There are eight, because the other eight are the same again.
// On flat water it's the longest clear reach across the wind, 2 km at most, by the map's water and the rough ground that `clear` was measured on. It stops 40 m short of land, and of anywhere with town or 30 m of trees less than 150 m upwind. Null is no line: the town's wind.
// It knows where the water was on the day of that picture, and nothing about how deep it is.
const RUNS = {
  'Currimundi Beach': [[775, -4403], [90, 800], [112, 800], [135, 800], [158, 800], [10, 800], [22, 800], [45, 800], [68, 800]],
  'Dicky Beach': [[982, -3211], [90, 800], [112, 800], [135, 800], [138, 800], [0, 800], [22, 800], [45, 800], [68, 800]],
  'Moffat Beach': [[1219, -2500], [90, 800], [112, 800], [115, 800], [2, 800], [5, 800], [22, 800], [45, 800], [68, 800]],
  'Happy Valley': [[704, -80], [90, 800], [112, 800], [135, 800], [158, 800], [180, 800], [192, 800], [65, 800], [68, 800]],
  'Golden Beach': [[-728, 552], [110, 820], [108, 770], [110, 720], [188, 690], [15, 960], [22, 1060], [15, 960], [98, 350], [110, 830], [108, 790], [110, 830], null, null, null, null, null],
  'Diamond Head': [[-1168, 3016], [95, 820], [108, 750], [110, 750], [168, 690], [30, 1470], [28, 2000], [30, 1470], [58, 970], [95, 820], [108, 750], [110, 750], null, null, null, null, null],
};
// The one for a wind, by its nearest compass point: { x, y, course, far }, or null.
export const runOf = (beach, dir) => {
  const [from, ...runs] = RUNS[beach?.name] ?? [], run = dir == null || !from ? null : runs[Math.round(dir / 22.5) % runs.length];
  return run ? { x: from[0], y: from[1], course: run[0], far: run[1] } : null;
};
// Which launch to go to, out of some with the same stars: the first. But if that's flat water, and another has a line to sail that's at least `LONGER` metres longer, it's that one. Less than that isn't worth going elsewhere for, which is a first guess.
const LONGER = 200;
export const launchOf = (list, dir) => {
  const [a] = list, far = q => runOf(q.beach, dir)?.far ?? 0; if (!a || !FLAT.includes(a.beach.name)) return a;
  const best = list.filter(q => FLAT.includes(q.beach.name) && q.beach.craft === a.beach.craft).reduce((a, b) => far(b) > far(a) ? b : a); return far(best) >= far(a) + LONGER ? best : a;
};
// Rocks close to a launch, as the compass bearings they lie between from 120 m off the sand. Moffat's are the north side of its headland, 260 to 520 m away from the south-east round to the south (the same picture as above).
// A wind that would carry you onto them costs stars. It's why Moffat is for a wind from the east round to the south, with the headland upwind and open beach downwind. How much it costs is a first guess.
const ROCKS = { 'Moffat Beach': [125, 200] };
// The degrees between where the wind carries you and the nearest of those: none when it's straight at them, and 180 with no rocks about.
export const offRocks = (beach, dir) => {
  const rocks = ROCKS[beach.name]; if (!rocks || dir == null) return 180;
  const to = (dir + 180) % 360, [a, b] = rocks; return to >= a && to <= b ? 0 : Math.min(apart(to, a), apart(to, b));
};
export const kindOf = p => p.beach?.craft ?? p.craft ?? p.activity; // 'kite' for a sail that's best by kite
export const windFor = (crafts = BOAT) => { const all = crafts.map(k => RIGS[k]?.likes ?? SAIL_RANGE); return [Math.min(...all.map(r => r[0])), Math.max(...all.map(r => r[1]))]; };

const HOUR = 3600, HALF = 1800;
// Straight lines between [value, score] points, flat beyond the ends.
export const ramp = (v, ...pts) => {
  if (v <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) {
    const [a, p] = pts[i - 1], [b, q] = pts[i];
    return p + (q - p) * (v - a) / (b - a);
  }
  return pts.at(-1)[1];
};
const apart = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
export const relation = (wind, faces) => { const d = apart(wind, faces); return d < 60 ? 'onshore' : d > 120 ? 'offshore' : 'cross'; };
export const offOf = (wind, faces) => apart(wind, faces); // the degrees between the wind and straight onshore
// The same for a rider, by how far round the wind is from straight on.
const WAYS = [[20, 'Straight onshore'], [70, 'Partly onshore'], [100, 'Along the beach'], [125, 'Partly offshore'], [181, 'Offshore']];
export const wayOf = (wind, faces) => WAYS.find(([most]) => apart(wind, faces) < most)[1];
// What each of those would give, or a mix of two near where they meet, so a few degrees' swing can't turn a mess into glass.
const by = (wind, faces, onshore, cross, offshore) => wind == null ? cross : ramp(apart(wind, faces), [45, onshore], [75, cross], [105, cross], [135, offshore]);

// How much of the shine a real downpour takes off, over and above the chance of rain: a few millimetres in the hour and you'd stay in. `GALE` is where the Bureau's gale warnings start.
export const pour = h => ramp(h.mm ?? 0, [2, 1], [6, .4]), GALE = 34;

// The chance the wind lands inside the sailing range, given how far out the forecast tends to be.
const below = z => { // normal distribution, good to three places
  const t = 1 / (1 + .33267 * Math.abs(z)), p = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t * (.4361836 + t * (-.1201676 + t * .937298));
  return z > 0 ? 1 - p : p;
};
export const inRange = h => {
  const sd = (h.margin ?? 3.3) / 1.28, [lo, hi] = SAIL_RANGE;
  return Math.max(0, below((hi + .5 - h.speed) / sd) - below((lo - .5 - h.speed) / sd));
};

// Currimundi Lake is at its best while the sea runs in, clear and blue, and the bigger the tide the better. It's tucked away from the wind,
// though a beach with waves wins when they're close.
const LAKE = h => ({
  storm: +!h.storm,
  waves: .92,
  tide: h.lake?.on ? ramp((h.t - h.lake.from) / (h.lake.to - h.lake.from), [0, .6], [.3, 1]) * ramp(h.lake.high, [.75, .4], [1, .75], [1.2, .95], [1.4, 1]) : 0,
  wind: ramp(h.speed, [8, 1], [14, .75], [20, .35]),
  cold: ramp(h.temp ?? 22, [12, .6], [20, 1]),
  sun: ramp(h.uv ?? 0, [7, 1], [12, .85]),
  rain: ramp(h.rain ?? 0, [.3, 1], [.7, .6]) * pour(h),
});
// For a kite, a wing or a windsurfer.
const RIGGED = (h, b) => {
  const { wind, gusts } = RIGS[b.craft], flat = FLAT.includes(b.name), tide = h.tide ?? .8;
  return {
    storm: +!h.storm,
    wind: ramp(h.speed, ...wind),
    gust: ramp((h.gust ?? h.speed) - h.speed, ...gusts),
    way: h.dir == null ? 1 : ramp(apart(h.dir, b.faces), [10, .5], [30, 1], [100, 1], [125, .4], [140, 0]), // across the beach, or a bit onto it. Straight on, it's hard to get away, and off it takes you out to sea
    lee: ramp(clear(b, h.dir), [100, .4], [250, .7], [500, 1]), // what's close upwind. Trees about 15 m high, and a headland or buildings 25 to 30 m, leave the wind gusty for 7 to 15 times their height, so 100 to 450 m
    rocks: ramp(offRocks(b, h.dir), [0, .4], [25, .75], [50, 1]),
    room: b.craft === 'kite' ? ramp(tide, [.9, 1], [1.5, .8]) : b.craft === 'wing' && flat ? ramp(tide, [.3, .5], [.6, .85], [.8, 1]) : 1, // sand to launch a kite from, and water under a foil
    waves: flat ? 1 : ramp(h.wave ?? 1, [1.8, 1], [3, .4]), // to get out through
    rain: ramp(h.rain ?? 0, [.4, 1], [.8, .7]) * pour(h),
  };
};
// What matters for each activity. The score is the product of the parts.
const PARTS = {
  surf: (h, b) => ({
    storm: +!h.storm,
    size: ramp(h.wave * (SIZE[b.name] ?? 1), [.4, 0], [.6, .5], [.9, 1], [1.8, 1], [3, .2]),
    period: ramp(h.period ?? 11, [5, .5], [8, .8], [11, 1]),
    wind: by(h.dir, b.faces, ramp(h.speed, [3, 1], [12, .1]), ramp(h.speed, [4, 1], [14, .2]), ramp(h.speed, [12, 1], [22, .3])),
    swell: h.waveDir == null ? 1 : ramp(apart(h.waveDir, TAKES[b.name] ?? b.faces), [30, 1], [90, .4]), // does it get in?
    tide: LIKES[b.name] && h.ocean != null ? ramp(h.ocean, ...LIKES[b.name]) : 1,
    rain: ramp(h.rain ?? 0, [.5, 1], [.9, .85]),
    reach: REACH[b.name] ?? 1,
  }),
  swim: (h, b) => b.lake ? LAKE(h) : ({
    storm: +!h.storm,
    waves: ramp(h.wave * ramp(apart(h.waveDir ?? b.faces, b.faces), [45, 1], [100, .5]), [.2, .4], [.5, 1], [1.1, 1], [1.6, .5], [2.3, .1]), // enough to play in
    wind: ramp(h.speed * by(h.dir, b.faces, 1.2, 1, .8), [3, 1], [8, .72], [15, .15]), // chop
    guards: GUARDS[b.name] ?? NONE,
    cold: ramp(h.temp ?? 22, [12, .6], [20, 1]),
    sun: ramp(h.uv ?? 0, [7, 1], [12, .85]),
    rain: ramp(h.rain ?? 0, [.3, 1], [.7, .6]) * pour(h),
  }),
  sail: (h, b) => b.craft ? RIGGED(h, b) : ({
    storm: +!h.storm,
    gust: +!(h.gust > 30),
    wind: Math.min(1, inRange(h) / .82), // .82 is as sure as a forecast gets
    tide: ramp(h.tide ?? .8, [.1, .6], [.6, 1]),
    rain: ramp(h.rain ?? 0, [.4, 1], [.8, .7]) * pour(h),
  }),
  walk: h => ({
    storm: +!h.storm,
    tide: h.walk?.on ? ramp(Math.abs(h.t - h.walk.low) / HOUR, [1, 1], [2, .75]) : 0,
    warm: ramp(h.temp ?? 22, [28, 1], [35, .5]), // hot sand is hard on paws
    sun: ramp(h.uv ?? 0, [8, 1], [13, .8]),
    wind: ramp(h.speed ?? 0, [15, 1], [25, .5], [GALE, 0]), // blows the sand about
    rain: ramp(h.rain ?? 0, [.4, 1], [.8, .6]) * pour(h),
  }),
  pool: h => ({ // once the building's shadow is over it
    storm: +!h.storm,
    shade: ramp(h.pool.share, [.35, .2], [.75, .9], [.95, 1]),
    cold: ramp(h.temp ?? 25, [18, .4], [24, 1]),
    wind: ramp(h.speed ?? 0, [13, 1], [25, .7], [GALE, 0]),
    rain: ramp(h.rain ?? 0, [.3, 1], [.7, .7]) * pour(h),
  }),
  paddle: (h, b) => ({ // stand-up or kayak: flat water, with enough of it over the sandbanks
    storm: +!h.storm,
    flat: FLAT.includes(b.name) ? 1 : h.wave == null ? 0 : ramp(h.wave * (SIZE[b.name] ?? 1) * ramp(apart(h.waveDir ?? b.faces, TAKES[b.name] ?? b.faces), [45, 1], [100, .5]), [.25, 1], [.5, .45], [.8, 0]),
    wind: ramp(h.speed * (b.lake ? .85 : relation(h.dir, b.faces) !== 'offshore' ? 1 : FLAT.includes(b.name) ? 1.2 : 1.5), [6, 1], [9, .75], [12, .4], [15, 0]) * ramp(h.gust ?? 0, [20, 1], [30, .4]), // offshore makes the trip home harder, and off an open beach it takes you out to sea. The lake's sheltered, and too small for a chop to build
    tide: b.bank ? h.bank?.on ? ramp(h.tide, [.7, .55], [1, 1], [1.45, 1], [1.65, .4]) : 0 : FLAT.includes(b.name) && !(b.lake && h.lake?.no) ? ramp(h.tide ?? .7, [.15, .7], [.7, 1]) : 1, // even the lowest tide leaves a channel, and it can't get at the lake while its mouth's closed. The sandbank is only there to paddle to with clear water all round it, but not washing over it
    cold: ramp(h.temp ?? 22, [11, .7], [18, 1]),
    sun: ramp(h.uv ?? 0, [6, 1], [12, .8]),
    rain: ramp(h.rain ?? 0, [.3, 1], [.7, .6]) * pour(h),
  }),
};
// The parts for one beach, with the wind it gets there.
const parts = (activity, h, beach) => PARTS[activity](there(h, beach), beach);
// What the wind is doing to the surf at the best of the beaches, from 0 for a mess to 1 for glass.
export const surface = (h, beaches) => Math.max(...spotsFor('surf', beaches).map(b => parts('surf', h, b).wind));
const product = l => Object.values(l).reduce((a, b) => a * b, 1), weakest = l => Object.keys(l).reduce((a, b) => l[b] < l[a] ? b : a);
const ready = { surf: h => h.wave != null && h.speed != null, swim: h => h.wave != null && h.speed != null, sail: h => h.speed != null, paddle: h => h.speed != null, pool: h => h.temp != null, walk: h => h.walk != null };

const word = (activity, score) => score >= GREAT ? 'Great' : score >= GOOD ? 'Good' : score >= FAIR[activity] ? 'Fair' : 'Poor';
const placesFor = (activity, beaches) => PLACES[activity].map(n => n === POOL.name ? POOL : beaches.find(b => b.name === n)).filter((b, i, all) => b && !(HOME.includes(activity) && all.slice(0, i).some(Boolean))), only = spots => spots.length === 1 ? spots[0] : undefined;
// Where each can be done, with `crafts` for what you sail.
export const spotsFor = (activity, beaches = BEACHES, crafts = BOAT) => activity === 'sail' ? crafts.flatMap(k => LAUNCHES[k]?.filter(l => beaches.some(b => b.name === l.name)) ?? placesFor(activity, beaches)) : placesFor(activity, beaches);
// The activities to rate: all but those switched `off`, and any whose beaches are all off. `beaches` is the list of those that are on.
export const active = (beaches, off, crafts) => Object.keys(PLACES).filter(a => !off?.has(a) && spotsFor(a, beaches, crafts).length);
const unknown = spots => ({ beach: only(spots), ...(spots[0]?.craft && { craft: spots[0].craft }) }); // with no forecast, all there is to say is where it would be, if there's only one place, and what you'd sail
const LIGHT = { surf: 'first', swim: 'rise', sail: 'rise', paddle: 'rise', pool: 'rise', walk: 'first' }; // surfers and dogs can start at first light

// Which of several spots to go with: the best, but a paddle stays at `home`, the first of its spots that's on, unless somewhere else gets more stars. For what you sail, `launchOf` picks from those with the most, for a wind from `dir`.
function choose(activity, all, home, dir) {
  const best = all.reduce((a, b) => b.score > a.score ? b : a), rated = word(activity, best.score), same = q => word(activity, q.score) === rated;
  return activity === 'paddle' && home && same(home) ? home : activity === 'sail' && rated !== 'Poor' ? launchOf(all.filter(same), dir) : best;
}

// How each activity rates at one moment, at its best beach. `day` has `first` light, `rise` and `set`. `part` is what holds it back most.
export function rate(h, day, beaches, off, crafts) {
  return active(beaches, off, crafts).map(activity => {
    const spots = spotsFor(activity, beaches, crafts);
    if (!ready[activity](h)) return { activity, none: true, ...unknown(spots) };
    const all = spots.map(beach => { const l = parts(activity, h, beach); return { beach, score: Math.max(0, product(l)), part: weakest(l) }; }), best = choose(activity, all, all[0], h.dir);
    const dark = h.t < day[LIGHT[activity]] || h.t > day[activity === 'walk' ? 'last' : 'set'];
    return { activity, ...best, ...(dark && { score: 0, part: 'dark' }), rating: word(activity, dark ? 0 : best.score), steps: [there(h, best.beach)] };
  });
}

// How long something that's good now stays good at its beach: to the next half hour at least, if it's still light, and to the end of any good session the `plan` has it in.
// `p` is its rating now, from `rate`.
export function lasting(p, now, day, at, plan) {
  let to = Math.floor(now / HALF + 1) * HALF; if (!(p.score >= GOOD) || to > day.set) return null;
  const known = ready[p.activity], good = h => known(h) && product(parts(p.activity, h, p.beach)) >= GOOD, next = t => there(at(t), p.beach), soon = next(to), steps = [known(soon) ? soon : p.steps[0]]; // with no forecast, what's measured now
  while (to + HALF <= day.set && good(steps.at(-1)) && good(next(to + HALF))) steps.push(next(to += HALF));
  const on = plan.find(s => s.activity === p.activity && s.beach === p.beach && s.from <= now && s.to > to && s.score >= GOOD);
  return { ...p, from: now, to: on?.to ?? to, steps: on?.steps ?? steps };
}

// How good a stretch of time is, from the score at each half hour: most of it is the average, and the rest the worst of them.
const whole = run => .6 * run.reduce((a, b) => a + b, 0) / run.length + .4 * Math.min(...run);

// Every beach for an activity, best first: how each rates over those `steps`, and the `parts` that made it.
// The same spot's stars for just these half hours: what's left of a session, or a stretch to come.
export function restar(p, steps) {
  const each = steps.map(h => parts(p.activity, h, p.beach)), all = each.map(product), score = Math.max(0, whole(all));
  return { ...p, score, rating: word(p.activity, score), part: weakest(each[all.indexOf(Math.min(...all))]), steps };
}
export const shortest = activity => SESSION[activity].at(-1) * HOUR;
export const spread = (activity, steps, beaches, crafts) => spotsFor(activity, beaches, crafts).map(beach => {
  const each = steps.filter(ready[activity]).map(h => parts(activity, h, beach)), score = each.length ? Math.max(0, whole(each.map(product))) : 0;
  return { beach, score, rating: word(activity, score), parts: Object.fromEntries(Object.keys(each[0] ?? {}).map(k => [k, each.reduce((n, p) => n + p[k], 0) / each.length])) };
}).sort((a, b) => b.score - a.score);

// Every session worth having, at its best beach.
function sessions(activity, times, at, spots) {
  const steps = times.map(at).filter(ready[activity]), out = [];
  const scores = spots.map(b => steps.map(h => product(parts(activity, h, b))));
  steps.forEach((h, i) => SESSION[activity].forEach((length, n) => {
    const j = i + length * 2;
    if (steps[j]?.t !== h.t + length * HOUR) return;
    const all = []; spots.forEach((beach, k) => { const run = scores[k].slice(i, j + 1), score = whole(run); if (score >= WORTH[activity] && Math.min(...run) > .2) all.push({ beach, score }); });
    if (!all.length) return;
    const { beach, score } = choose(activity, all, all.find(q => q.beach === spots[0]), meanDir(steps.slice(i, j + 1)));
    out.push({ activity, beach, score, worth: score * (1 - .06 * n) * (EXTRA[activity] ?? 1), from: h.t, to: steps[j].t, steps: steps.slice(i, j + 1).map(h => there(h, beach)) });
  }));
  return { out, steps, spots, scores };
}

// If there's no session, which part spoiled it? The sandbank and the pool are judged on the hours they have their tide or shade, if there are any.
const ITS_TIME = { pool: h => h.pool.on }, UP = h => h.bank?.on;
function spoiler(activity, { steps: all, spots, scores }) {
  if (!all.length) return { part: 'none', steps: all, ...unknown(spots) };
  const total = scores.map(s => s.reduce((a, b) => a + b, 0)), k = activity === 'paddle' ? 0 : total.indexOf(Math.max(...total)), sum = {}, own = spots[k].bank ? UP : ITS_TIME[activity], its = own ? all.filter(own) : [], steps = its.length > 2 ? its : all;
  for (const h of steps) for (const [p, v] of Object.entries(parts(activity, h, spots[k]))) sum[p] = (sum[p] ?? 0) + v;
  return { part: weakest(sum), steps: steps.map(h => there(h, spots[k])), beach: spots[k] };
}

const clash = (a, b) => { const pack = a.beach.name === b.beach.name ? 0 : HALF; return a.from < b.to + pack && b.from < a.to + pack; };

// `day` has `start` (midnight), `first` and `last` light, `rise` and `set`. `at(t)` gives conditions at any time.
// Returns one entry per activity in time order. `spare` marks one that's good, but only while something better is on, `over` one that's been, with its next chance `later`, and `none` the ones to skip, and why.
export function plan(day, at, beaches, now = 0, off, crafts) {
  const times = (from, to) => { const l = []; for (let t = Math.ceil(from / HALF) * HALF; t <= to; t += HALF) l.push(t); return l; };
  const light = (k, [a, b]) => times(Math.max(day.start + a * HOUR, day[LIGHT[k]]), Math.min(day.start + b * HOUR, day.set));
  const all = Object.fromEntries(active(beaches, off, crafts).filter(k => HOURS[k]).map(k => [k, sessions(k, light(k, HOURS[k]), at, spotsFor(k, beaches, crafts).filter(b => !b.lake || k !== 'swim'))]));
  const noon = day.start + HOURS.swim[1] * HOUR, lakes = beaches.filter(b => b.lake);
  if (all.swim && lakes.length) {
    const lake = sessions('swim', light('swim', AT_LAKE), at, lakes), late = lake.out.map(s => s.to > noon ? { ...s, worth: s.worth * LATER } : s);
    if (all.swim.spots.length) all.swim.out.push(...late); else all.swim = { ...lake, out: late }; // nowhere else to swim is on
  }

  // The best mix of sessions that don't overlap, with half an hour to change beaches.
  // It tries the best of each first, so it can drop any mix that has no hope of catching up.
  const lists = Object.values(all).map(({ out }) => [...out].sort((a, b) => b.worth - a.worth));
  const hope = lists.map((_, i) => lists.slice(i).reduce((s, l) => s + (l[0]?.worth ?? 0), 0));
  let top = { worth: -1, list: [] };
  const mix = (i, list, worth) => {
    if (worth + (hope[i] ?? 0) <= top.worth + 1e-9) return;
    if (i === lists.length) { top = { worth, list }; return; }
    for (const s of lists[i]) if (!list.some(o => clash(o, s))) mix(i + 1, [...list, s], worth + s.worth);
    mix(i + 1, list, worth);
  };
  mix(0, [], 0);

  // Part-way through the day: keep what's still to come, and look for a second chance at what's gone.
  const done = s => s.to - HALF <= now, keep = top.list.filter(s => !done(s));
  const next = k => { const [s] = all[k].out.filter(o => !done(o)).sort((a, b) => b.worth - a.worth); return s && { ...s, rating: word(k, s.score) }; }; // its best time from here on, whatever else is on
  for (const s of top.list.filter(done)) {
    const again = all[s.activity].out.filter(o => o.score >= AGAIN && o.from > now - HALF && !keep.some(k => clash(k, o))).sort((a, b) => b.worth - a.worth)[0];
    keep.push(again ?? { ...s, over: true, later: next(s.activity) });
  }
  const live = keep.filter(s => !s.over), pick = live.reduce((a, b) => !a || rank(b) > rank(a) ? b : a, null);
  const list = keep.map(s => ({ ...s, pick: s === pick, rating: word(s.activity, s.score) })).sort((a, b) => a.from - b.from);
  return [...list, ...Object.keys(all).filter(k => !list.some(s => s.activity === k)).map(k => {
    const other = next(k);
    return other ? { ...other, spare: true } : { activity: k, none: true, rating: 'Poor', ...spoiler(k, all[k]) };
  })];
}
