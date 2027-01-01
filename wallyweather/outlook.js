// Everything worked out from the feeds: the hours ahead, today and tomorrow, and the plan for each. The page and the TV app share it.
import { BEACHES } from './beaches.js';
import { settle } from './tide.js';
import { build, peak, change, ours } from './local.js';
import { measured } from './thirds.js';
import { sun, moon } from './model.js';
import { plan, active, windFor } from './rules.js';
import { describe } from './words.js';
import { HOUR, DAY, midnight } from './format.js';

let from = [], tide = null; // the tide takes a moment to settle, so only when its feeds change
// `beaches` are the ones switched on, `off` holds the activities switched off, and `crafts` is what you sail: see CRAFTS in rules.js.
export function outlook(data, now, beaches = BEACHES, off = new Set(), crafts = ['sail']) {
  const t0 = midnight(now);
  if (data.tide && [data.tide, data.gauge, data.mouth].some((d, i) => d !== from[i])) { tide = settle(data.tide, data.gauge, data.mouth); from = [data.tide, data.gauge, data.mouth]; }
  const cape = ours(data.cape, data.airport, now), here = measured(data.airport, cape), f = build({ ...data, cape }, tide, now, t0 - 3 * HOUR, t0 + 51 * HOUR); // `here` is the wind they've measured, as the Passage's
  const days = [t0, t0 + DAY].map(start => ({ start, ...sun(start), moon: moon(start) }));
  for (const d of days) {
    const sea = f.hours.filter(h => h.wave != null && h.t >= d.start + 5 * HOUR && h.t <= d.start + 18 * HOUR);
    Object.assign(d, { peak: peak(d, f.hours, here), words: describe(d, f.hours, now), wave: sea.length ? sea.reduce((s, h) => s + h.wave, 0) / sea.length : null });
  }
  return { t0, now, f, days, plans: days.map(d => plan(d, f.at, beaches, now, off, crafts)), tide, here, airport: data.airport, cape: data.cape, change: change(data.cape, data.airport, now, f.hours), buoy: data.buoy, mouth: data.mouth, beaches, off, crafts, range: windFor(crafts), acts: active(beaches, off, crafts) };
}
