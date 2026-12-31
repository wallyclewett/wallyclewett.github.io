// Everything worked out from the feeds: the hours ahead, today and tomorrow, and the plan for each. The page and the TV app share it.
import { BEACHES } from './beaches.js';
import { settle } from './tide.js';
import { build, peak, change } from './local.js';
import { sun, moon } from './model.js';
import { plan, active } from './rules.js';
import { describe } from './words.js';
import { HOUR, DAY, midnight } from './format.js';

let from = [], tide = null; // the tide takes a moment to settle, so only when its feeds change
// `beaches` are the ones switched on, and `off` holds the activities switched off.
export function outlook(data, now, beaches = BEACHES, off = new Set()) {
  const t0 = midnight(now);
  if (data.tide && (from[0] !== data.tide || from[1] !== data.gauge)) { tide = settle(data.tide, data.gauge); from = [data.tide, data.gauge]; }
  const f = build(data, tide, now, t0 - 3 * HOUR, t0 + 51 * HOUR);
  const days = [t0, t0 + DAY].map(start => ({ start, ...sun(start), moon: moon(start) }));
  for (const d of days) {
    const sea = f.hours.filter(h => h.wave != null && h.t >= d.start + 5 * HOUR && h.t <= d.start + 18 * HOUR);
    Object.assign(d, { peak: peak(d, f.hours, data.airport), words: describe(d, f.hours, now), wave: sea.length ? sea.reduce((s, h) => s + h.wave, 0) / sea.length : null });
  }
  return { t0, now, f, days, plans: days.map(d => plan(d, f.at, beaches, now, off)), tide, airport: data.airport, cape: data.cape, change: change(data.cape, data.airport, now, f.hours), buoy: data.buoy, beaches, off, acts: active(beaches, off) };
}
