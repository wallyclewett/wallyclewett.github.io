// The world at any moment from now to the end of tomorrow, as it would look if nothing new arrived. Every complication is drawn for dozens of these at
// once, so the slow part, planning the two days, is only done once.
import { outlook } from '../../wallyweather/outlook.js';
import { reading, southerly } from '../../wallyweather/local.js';
import { sun, moon } from '../../wallyweather/model.js';
import { HOUR, DAY, midnight } from '../../wallyweather/format.js';

export const LASTS = HOUR; // how long a reading of the wind counts. After an hour the forecast is the better guess: over a year at the airport it was within 3 knots 89% of the time, and an hour-old reading 88%
export const ROLLS = 2 * HOUR; // and of the waves, which change slowly. Over half a year at the buoy, one two hours old was within 20 cm 97% of the time, and the forecast that goes on from it 98%
const left = (plan, t) => plan.map(p => p.none || p.over || p.to - HOUR / 2 > t ? p : { ...p, over: true, later: null }); // a session that's all but over gives way to what's next

export function world(data, start, beaches, off) {
  const o = outlook(data, start, beaches, off), after = o.t0 + 2 * DAY, third = { start: after, ...sun(after), moon: moon(after) };
  for (const k of ['airport', 'buoy']) o[k] = (o[k] ?? []).filter(r => r.t <= start + 600); // a station with its clock wrong must never look measured all day
  const tomorrow = { ...o, t0: o.t0 + DAY, days: [o.days[1], third], plans: [o.plans[1], []] };
  const done = new Map(), once = t => { if (!done.has(t)) done.set(t, moment(t)); return done.get(t); };
  const moment = t => {
    if (t >= after) return null;
    const m = { ...(midnight(t) > o.t0 ? tomorrow : o), kin: o }, old = (list, most) => t - (list?.at(-1)?.t ?? 0) >= most;
    m.now = t; m.start = start; m.last = t >= o.t0 + DAY; m.plans = [left(m.plans[0], t), m.plans[1]]; // `last` is the last day there's a plan for
    m.measured = o.airport; if (old(o.airport, LASTS)) m.airport = []; m.felt = o.buoy; if (old(o.buoy, ROLLS)) m.buoy = [];
    m.live = reading(m); m.sure = !!m.live.wind?.seen; m.wet = m.buoy.length > 0; // the wind, and the waves: measured, not forecast
    if (m.change && (t >= m.change.by || southerly(m.live.wind, 6))) m.change = null; return m; // it's come
  };
  return once;
}
