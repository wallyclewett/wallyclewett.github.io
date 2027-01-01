// The map's four levels, from close in to the whole Sunshine Coast. `photo` covers `west` to `east` and `north` to `south`, in metres from (-26.81, 153.13), as in
// tools/make_photo.py, make_near.py and make_outer.py. `cell` is how finely swell.js works out the waves there, in metres, and `gap` how far apart they look beside today's map.
import { BEACHES } from './beaches.js';

const { max, min } = Math;
export const LEVELS = [
  { name: 'Golden Beach to Kings Beach', photo: 'photo-near', west: -1700, east: 2100, north: -3600, south: 5400, cell: 25, gap: 1.2 },
  { name: 'Golden Beach to Wurtulla', photo: 'photo', west: -2700, east: 4500, north: -9000, south: 7400, cell: 40, gap: 1, least: 200, edge: [714, 13.9] },
  { name: 'Golden Beach to Cotton Tree', photo: 'photo-north', west: -9500, east: 9500, north: -27000, south: 14000, cell: 100, gap: .8, least: 400, edge: [714, 9.8] },
  { name: 'Golden Beach to Noosa', photo: 'photo-coast', west: -24000, east: 24000, north: -66000, south: 42000, cell: 250, gap: .65, least: 600, edge: [714, 9.2] },
];
export const HOME = LEVELS[1]; // every beach on the list, and nothing further off

// What each level names. The closest has the beaches round the Passage and its entrance, and the next all of them. The outer two pick a few, and add these. They're for looking at:
// each says its own wind (upcoast.js), and nothing out there gets suggested. tools/make_beaches.py works out where they are and the way they face.
const CLOSE = ['Kings Beach', 'Bulcock Beach', 'Happy Valley', 'Golden Beach', 'Bribie Island North', 'Sandbank', 'Bribie Island South'];
export const AWAY = [
  { name: 'Noosa', x: -4075, y: -47075, faces: 0 }, { name: 'Peregian', x: -3075, y: -36575, faces: 96 }, { name: 'Coolum', x: -3625, y: -31125, faces: 87 }, { name: 'Marcoola', x: -3025, y: -24025, faces: 87 },
  { name: 'Maroochydore', x: -2470, y: -16690, faces: 80 }, { name: 'Cotton Tree', x: -2830, y: -17550, faces: 45 }, { name: 'Alexandra Headland', brief: 'Alex Headland', x: -1870, y: -15350, faces: 45 }, { name: 'Mooloolaba', x: -890, y: -14350, faces: 49 },
  { name: 'Kawana', x: 630, y: -12070, faces: 90 }, { name: 'Bokarina', x: 550, y: -7870, faces: 85 },
];
const at = name => BEACHES.find(b => b.name === name) ?? AWAY.find(b => b.name === name), kings = at('Kings Beach'), happy = at('Happy Valley'), golden = at('Golden Beach'), bribie = at('Bribie Island South');
const NAMES = [CLOSE, null, ['Cotton Tree', 'Alexandra Headland', 'Mooloolaba', 'Kawana', 'Bokarina', 'Wurtulla Beach', 'Dicky Beach', 'Kings Beach', 'Golden Beach'], ['Noosa', 'Peregian', 'Coolum', 'Marcoola', 'Maroochydore', 'Mooloolaba', 'Kings Beach']];
// Where the thirds meet (thirds.js), in metres like the rest: between Mooloolaba and Kawana, then between Kings Beach and Happy Valley. Each one's name and its wind take BESIDE, in rem, next to the line: see borders.js.
export const BORDERS = [-12550, -450], BESIDE = 3.5;
const TOWN = { ...kings, name: 'Caloundra' }; // from out there, one name does for all of it
// The places on a level, out of the beaches that are switched on.
export function placesOn(level, on) {
  if (!NAMES[level]) return on;
  return NAMES[level].map(name => on.find(b => b.name === name) ?? AWAY.find(b => b.name === name)).filter(Boolean).map(b => level === 3 && b.name === kings.name ? TOWN : b);
}

// Fits a level to its part of the screen: how many dots to a metre (`k`), where (-26.81, 153.13) goes (`x`, `y`) and the middle of the compass (`rose`), all in dots.
// `box` is that part: `W` and `H` in dots, `rem` dots to a rem, then in rem where names can start and stop (`over`, `low`), how far down the photo can start (`sky`), the room on the left that
// the hardware covers (`notch`), where the compass's side ends (`edge`), how far the compass reaches from its middle (`reach`), the corner the buttons take (`aside` by `foot`) and how much of that width the names further out keep above (`shy`).
export function fit(level, on, { W, H, rem, over, low, sky, notch, edge, reach, aside, foot, shy = aside }) {
  const l = LEVELS[level], wide = W / rem, tall = H / rem, most = min((l.east - l.west - 50) / wide, (l.south - l.north - 100) / (tall - sky)), side = edge - reach - 1.25; // `most` metres to a rem before the photo runs out
  const clear = 2 * reach + 6; let m, x, y, rose; // `clear` is how far down the compass and its words go
  if (!level) {
    // Up close it's all about the water: Golden Beach's shore runs down the left side with the Passage beside it, Kings is at the top, and the open sea gets the rest, with the compass out over it, right under Happy Valley's name.
    m = min(max((kings.x - golden.x) / (wide - notch - 8.45), (bribie.y - kings.y) / max(low - over - 2.7, 8), 80), most);
    x = max(min(notch + 2.55 - golden.x / m, -l.west / m), wide - l.east / m); y = over + 1.6 - kings.y / m;
  } else {
    // Further out, it takes in all its places, clear of the words above and below. Any far enough east go under the compass, or above the buttons. The South keeps enough sea for its name: above the buttons, or on a phone's outer two beside them.
    const list = placesOn(level, on), ys = list.map(b => b.y), [first, last] = ys.length ? [min(...ys), max(...ys)] : [-5750, 1780], south = (level > 1 && shy < aside ? low : low - foot) - BESIDE;
    const start = m => max(min(notch + l.edge[1] - (l.edge[0] - l.west) / m, 0), wide - (l.east - l.west) / m), across = (b, m) => start(m) + (b.x - l.west) / m;
    const room = m => [max(...list.map(b => over + (across(b, m) > side - reach - 1.6 ? clear : 1.1) - b.y / m)), min(south - BORDERS[1] / m, ...list.map(b => low - (across(b, m) + .6 > edge - aside - 1.8 || level > 1 && across(b, m) + 9.5 > edge - shy - 1.8 ? foot + 2 : level === 2 && shy < aside && across(b, m) < 8 ? 3.7 : 1.6) - b.y / m))]; // how far up and down that lets it go. On a phone Golden Beach's name goes under it, as the South's is on its right
    // The compass keeps to the top right while the first line across the sea can stay clear under it (`under`), even if the map has to move down a little. If it can't, the compass goes to the bottom right, above the next line or the buttons (`above`).
    const [line, next] = level > 1 ? BORDERS : [BORDERS[1], Infinity], under = m => over + clear + BESIDE - line / m, above = m => low - foot - clear - BESIDE - line / m;
    const tight = m => { const [top, end] = room(m); return top > end + .05 || level < 2 && under(m) > end && above(m) < top; };
    m = max((last - first) / max(low - over - 2.7, 8), l.least); while (m < most && tight(m)) m *= 1.01;
    m = min(m, most); const [top, end] = room(m), up = under(m) <= end; x = start(m) - l.west / m; y = min(max((over + low) / 2 - (first + last) / 2 / m, top), end);
    y = up ? max(y, under(m)) : max(min(y, above(m)), top); rose = [side, up ? over + reach + 1.2 : min(low - foot, y + next / m) - reach - 4.6];
  }
  y = max(min(y, sky - l.north / m), tall - l.south / m); // it can start a little way down, behind the words
  rose ??= [side, y + happy.y / m + reach + 2.6];
  return { k: rem / m, x: x * rem, y: y * rem, rose: rose.map(v => v * rem) };
}
// Where the map is at any point between two levels, `u` being 0 at the closest and 3 at the furthest. It zooms about the one spot that doesn't move, at an even pace.
export function between(views, u) {
  const i = min(Math.floor(u), LEVELS.length - 1), a = views[i], b = views[i + 1], f = u - i;
  if (!f || !b) return a;
  const k = a.k ** (1 - f) * b.k ** f, w = (a.k - k) / (a.k - b.k), s = f * f * (3 - 2 * f), mix = (p, q, w) => p + (q - p) * w;
  return { k, x: mix(a.x, b.x, w), y: mix(a.y, b.y, w), rose: a.rose.map((v, j) => mix(v, b.rose[j], s)) };
}
// And the other way: which point has that many dots to a metre.
export function pointAt(views, k) {
  for (let i = 0; i < views.length - 1; i++) if (k > views[i + 1].k) return max(i + Math.log(views[i].k / k) / Math.log(views[i].k / views[i + 1].k), i);
  return views.length - 1;
}
