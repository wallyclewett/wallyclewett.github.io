// The brain the iPhone app runs when there's no page to ask: for its nudges, when it looks again by itself, and for the widgets. It gathers the same feeds as the page and works out the same answers.
// The Mac app runs it too, for the wind in its menu bar. The app calls `wally`, at the foot of this file: `gather` first, then `nudges`, `glance`, or `widget` for each one.
import { answered, failed, rang, net } from '../../apple-tv/brain/host.js'; // first, because it stands in for the browser
import { data, status, recall, essentials, lookout, trouble } from '../../apple-tv/brain/feeds.js';
import * as likes from '../../apple-tv/brain/likes.js';
import { DAY, units, hourOf } from '../../wallyweather/format.js';
import { outlook } from '../../wallyweather/outlook.js';
import { nudges, SKIES } from '../../wallyweather/nudge.js';
import { glance } from './glance.js';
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

const kept = (name, empty) => { try { return JSON.parse(tv.saved(name)) ?? empty; } catch { return empty; } };
const settings = () => { likes.recall(); units.knots = tv.saved('unit') !== 'kmh'; };
globalThis.wally = {
  // Whatever's due, then says so. It doesn't wait long for the last one. Cape Moreton is slow the first time, and only warns of a southerly, so that's for the widgets and the Mac. The cloud further out is for the nudges about sunsets and the moon.
  // With `still` it asks nobody: it goes by what was here last time, and the tide tables, which come with the app. `offline` is when there's no internet, so it can say so.
  gather(cape, still, offline) {
    net.onLine = !offline; settings(); recall(); const last = cape ? 'cape' : kept('nudge', []).some(a => a in SKIES) && 'far';
    Promise.all(still ? [lookout('tide')] : [essentials(), last && Promise.race([lookout(last), pause(5000)])]).then(() => tv.gathered());
  },
  // What to say and when, as the page would: { list, made, now }, or nothing without a forecast. The app keeps what the page said you've asked about, and what it has already told you.
  nudges() {
    const made = ['wind', 'weather', 'sea'].map(k => status[k]?.at).filter(Boolean); if (!made.length) return '';
    const t = now(), from = Math.min(...made), at = t => outlook(data, t, likes.beaches(), likes.off);
    return JSON.stringify({ list: nudges(at(t), new Set(kept('nudge', [])), { said: kept('told', {}), made: from, late: true, hour: kept('morning', 0), after: () => at(t + DAY) }), made: from, now: t });
  },
  // The Mac's menu bar, and the panel under it: see glance.js. Nothing until there's something to say.
  glance() { const said = glance(outlook(data, now(), likes.beaches(), likes.off), trouble()); return said ? JSON.stringify(said) : ''; },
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
