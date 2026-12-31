// The brain the watch runs: the page's own sums, in a small engine that comes with the app, so the watch works with the phone left at home.
// The app calls `wally`, at the foot of this file: `gather` first, then `glance` for the complications.
import './dates.js';                                                       // first, because everything else writes times with it
import { answered, failed, rang } from '../../apple-tv/brain/host.js'; // and this stands in for the browser
import { data, status, recall, refresh } from '../../apple-tv/brain/feeds.js';
import * as likes from '../../apple-tv/brain/likes.js';
import { HOUR, hourOf, units } from '../../wallyweather/format.js';
import { world } from './then.js';
import { INKS } from './inks.js';
import { FACES, SIZES, times, face } from './faces.js';
import { SCREEN, SCREENS, SPOTS, about } from './screens.js';

const MINUTE = 60, now = () => Date.now() / 1000;
// Minutes before each feed is worth asking for again. Only the wind goes off quickly: the airport reports every half hour. Forecasts are redone every few hours, and a watch has a small battery.
const GOOD = { airport: 11, cape: 50, buoy: 50, gauge: 110, wind: 170, weather: 170, rain: 110, sea: 350, far: 350, month: 24 * 60, tide: 24 * 60 };
const due = (s, k) => k in GOOD && (s.error ? now() >= s.next : now() - (s.at ?? 0) >= GOOD[k] * MINUTE);

// The airport's reports are on the hour and the half hour, and turn up about 13 minutes later. So ask at a quarter past and a quarter to: two of the four or so looks an hour that Apple allows. Overnight, once an hour.
export function next(t) { const hour = Math.floor(t / HOUR) * HOUR, asleep = hourOf(t) >= 21 || hourOf(t) < 4; return [15, 45, 75].filter(q => q !== 45 || !asleep).map(q => hour + q * MINUTE).find(q => q - t > 4 * MINUTE); }

const LIST = Object.entries(FACES).flatMap(([kind, shapes]) => Object.keys(shapes).map(shape => `${kind} ${shape}`));
let start, then;
const settings = () => { likes.recall(); units.knots = tv.saved('unit') !== 'kmh'; };
globalThis.wally = {
  gather() { settings(); recall(); refresh(() => {}, due).then(() => tv.gathered()); },
  // What the complications need to know before they're drawn: { made, heard, next, inks, sizes, list }. `heard` is when the wind was last measured.
  glance() { start = now(); then = world(data, start, likes.beaches(), likes.off); return JSON.stringify({ made: start, heard: data.airport?.at(-1)?.t ?? null, next: next(start), inks: INKS, sizes: SIZES, list: LIST }); },
  // Then one of the list at a time, to be easy on the memory: [{ at, say, label, k }, …]. A drawing is a string, so the app only unpacks the one it's showing, and one that's the same as the last isn't sent.
  face(name) {
    const [kind, shape] = name.split(' '), list = [];
    for (const m of times(kind, start, then(start)).map(then).filter(Boolean)) { const { k, ...more } = face(kind, shape, m), e = { at: m.now, ...more, k: JSON.stringify(k.flat(3).filter(Boolean)) }, was = list.at(-1); if (!was || was.k !== e.k || was.say !== e.say || was.label !== e.label) list.push(e); }
    return JSON.stringify(list);
  },
  // One of the app's screens at `t`, which is any time from now to the end of tomorrow, or nothing for right now: { k, spots }. `spots` are what can be pressed. `glance` comes first.
  screen(name, t) { const m = then(t ?? start) ?? then(start); return JSON.stringify({ size: SCREEN, k: SCREENS[name](m).flat(4).filter(Boolean), ...(name === 'good' && { spots: SPOTS(m) }) }); },
  about(a, t) { const k = about(then(t ?? start) ?? then(start), a); return k && JSON.stringify({ size: SCREEN, k: k.flat(4).filter(Boolean) }); },
  answered, failed, rang,
};
