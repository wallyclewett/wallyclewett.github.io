// The brain the watch runs: the page's own sums, in a small engine that comes with the app, so the watch works with the phone left at home.
// The app calls `wally`, at the foot of this file: `gather` first, then `glance` for the complications.
import './dates.js';                                                       // first, because everything else writes times with it
import { answered, failed, rang } from '../../apple-tv/brain/host.js'; // and this stands in for the browser
import { data, status, recall, refresh } from '../../apple-tv/brain/feeds.js';
import * as likes from '../../apple-tv/brain/likes.js';
import { DAY, midnight, units } from '../../wallyweather/format.js';
import { world } from './then.js';
import { FACES, times, face, blank } from './faces.js';
import { SCREEN, SCREENS, SPOTS, spoken, about, FULL } from './screens.js';
import { nameOf } from './parts.js';
import { worth } from './worth.js';
import { next, wanted, land, read, tables } from './post.js';

const MINUTE = 60, now = () => Date.now() / 1000;
// Minutes before each feed is worth asking for again. Only the wind goes off quickly: the airport reports every half hour. Forecasts are redone every few hours, and a watch has a small battery.
const GOOD = { airport: 11, cape: 50, buoy: 50, gauge: 110, wind: 170, weather: 170, rain: 110, sea: 350, far: 350, month: 24 * 60, tide: 24 * 60 };
const due = (s, k) => k in GOOD && (s.error ? now() >= s.next : now() - (s.at ?? 0) >= GOOD[k] * MINUTE);

const LIST = Object.entries(FACES).flatMap(([kind, shapes]) => Object.keys(shapes).map(shape => `${kind} ${shape}`));
let start, then;
const settings = () => { likes.recall(); units.knots = tv.saved('unit') !== 'kmh'; };
globalThis.wally = {
  gather() { settings(); recall(); refresh(() => {}, due).then(() => tv.gathered()); },
  // While the app is shut (see post.js): when to look next, and what to book for then, as [[name, address], …]. Then `landed` for each that comes, and `read` once they all have.
  next: () => String(next(now())),
  wanted: async t => { settings(); if (!start) recall(); return JSON.stringify(await wanted(t)); },
  landed(k, state, body, retry) { land(k, state, body, retry); },
  read: async () => { settings(); recall(); await read(); return 'true'; }, // what the complications got for themselves is on the shelf too
  // Looks at what has come, before anything's drawn from it: { made, end, news, list }. `end` is as far ahead as it goes, and `news` is when the latest of it came, or nothing if there's none. The tide tables aren't news, because they come with the app.
  async glance() {
    settings(); if (!start) recall(); await tables(due); start = now(); then = world(data, start, likes.beaches(), new Set(likes.off)); // a switch pressed from here on waits for the next look
    return JSON.stringify({ made: start, end: midnight(start) + 2 * DAY, news: data.wind || data.airport ? Math.max(...Object.entries(status).map(([k, s]) => k === 'tide' ? 0 : s.at ?? 0)) : null, list: LIST });
  },
  // Then one of the list at a time, to be easy on the memory: { made, next, list: [{ at, say, label, behind, k }, …] }. A drawing is a string, so the app only unpacks the one it's showing, and one that's the same as the last isn't sent.
  // It goes to the end of tomorrow, then says that it doesn't know: an old picture must never look like a new one.
  face(name) {
    const [kind, shape] = name.split(' '), list = [], add = (at, { k, ...more }) => { const e = { at, ...more, k: JSON.stringify(k.flat(3).filter(Boolean)) }, was = list.at(-1); if (!was || was.k !== e.k || was.say !== e.say || was.label !== e.label || was.behind !== e.behind) list.push(e); };
    for (const m of times(kind, start, then(start)).map(then).filter(Boolean)) add(m.now, face(kind, shape, m));
    add(midnight(start) + 2 * DAY, blank(shape)); return JSON.stringify({ made: start, next: next(start), list });
  },
  worth: () => JSON.stringify(worth(start, then)), // when each card should come up by itself, once there's been a glance
  // One of the app's screens at `t`, which is any time from now to the end of tomorrow, or nothing for right now: { made, size, k, say, spots }. `spots` are what can be pressed. `scale` is how
  // much smaller than `size` it'll be shown, so that it's still easy to read on a small watch. `glance` comes first.
  screen(name, t, scale) { const m = then(t ?? start) ?? then(start); return JSON.stringify({ made: start, size: SCREEN, k: SCREENS[name](m, scale).flat(4).filter(Boolean), say: spoken[name](m), ...(name === 'good' && { spots: SPOTS(m) }) }); },
  about(a, t, scale) { const { k, say } = about(then(t ?? start) ?? then(start), a, scale) ?? {}; return k && JSON.stringify({ made: start, size: SCREEN, k: k.flat(4).filter(Boolean), say }); },
  // What can be switched off, and the units: [{ k, name, on }, …]. `flip` is one of them, or 'kmh'.
  switches() { settings(); return JSON.stringify([...FULL.map(k => ({ k, name: nameOf(k), on: !likes.off.has(k) })), { k: 'kmh', name: 'Kilometres an hour', on: !units.knots }]); },
  flip(k) { settings(); if (k === 'kmh') tv.save('unit', units.knots ? 'kmh' : 'kn'); else likes.flip(k); },
  answered, failed, rang,
};
