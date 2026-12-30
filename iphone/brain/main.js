// The iPhone and iPad widgets' brain. It gathers the same feeds as the page, works out the same answers and says what to draw.
// The widgets call `wally`, at the foot of this file: `gather` first, then `widget` for each one (see Widgets.swift).
import { answered, failed, rang } from '../../apple-tv/brain/host.js'; // first, because it stands in for the browser
import { data, recall, essentials, lookout } from '../../apple-tv/brain/feeds.js';
import * as likes from '../../apple-tv/brain/likes.js';
import { units, hourOf } from '../../wallyweather/format.js';
import { moment } from './moment.js';
import { LOOKS } from './looks.js';
import { draw } from './widgets.js';

const now = () => Date.now() / 1000, MINUTE = 60, pause = ms => new Promise(done => setTimeout(done, ms));

// Widgets can't move by themselves, so each hands the phone a picture for now and one for each quarter hour to come, then each half hour. If the
// phone's slow to ask again it still keeps up. The ones with photos or skies in them have fewer, because the phone only takes so much.
const LATER = { tide: [30, 60, 120], where: [30, 60, 120] }, OFTEN = [15, 30, 45, 60, 90, 120, 150, 180];
const times = (kind, start) => { const list = [start], quarter = 15 * MINUTE; for (const m of LATER[kind] ?? OFTEN) { const t = Math.floor(start / quarter) * quarter + m * MINUTE; if (t - list.at(-1) > 5 * MINUTE) list.push(t); } return list; };
// It asks again every 20 minutes by day and every hour at night: about 54 times a day, inside the 40 to 70 that Apple says to expect.
const again = t => t + (hourOf(t) >= 5 && hourOf(t) < 20 ? 20 : 60) * MINUTE;
const LOCK = /dial|level|strip|best/;

const settings = () => { likes.recall(); units.knots = tv.saved('unit') !== 'kmh'; };
globalThis.wally = {
  // Whatever's due, then says so. Cape Moreton is slow the first time, and only warns of a southerly, so nothing waits long for it.
  gather() { settings(); recall(); Promise.all([essentials(), Promise.race([lookout(), pause(5000)])]).then(() => tv.gathered()); },
  // One widget, `w` by `h` points: { entries: [{ at, say, go, looks: { light: '{ back, k }', … } }], next }. Each look is a string, so the app only unpacks the one it's drawing.
  // `one` asks for just the picture for now.
  widget(kind, w, h, one) {
    const start = now(), entries = (one ? [start] : times(kind, start)).map(t => {
      const m = moment(data, t, start, likes.beaches(), likes.off), looks = {}; let say = '', go = '';
      for (const look of LOCK.test(kind) ? ['lock'] : ['light', 'dark', 'glass']) { const { back, k, ...more } = draw(kind, m, w, h, LOOKS[look]); looks[look] = JSON.stringify({ back, k }); ({ say, go } = more); }
      return { at: t, say, go, looks };
    });
    return JSON.stringify({ entries, next: again(start) });
  },
  answered, failed, rang,
};
