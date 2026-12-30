// The world at a moment, worked out from the feeds as the page does. For one still to come, it's what we'd say then if nothing new had arrived:
// a reading that should have been replaced by that time gives way to the forecast.
import { outlook } from '../../wallyweather/outlook.js';
import { reading } from '../../wallyweather/local.js';
import { sun } from '../../wallyweather/model.js';
import { HOUR, DAY } from '../../wallyweather/format.js';

const MINUTE = 60;
// `start` is now, and `t` is now or later. `air` keeps every reading, for the graph's line.
export function moment(data, t, start, beaches, off) {
  const o = outlook(data, t, beaches, off), later = t > start, old = (list, most) => later && t - (list?.at(-1)?.t ?? 0) > most;
  const m = { ...o, next: sun(o.t0 + 2 * DAY), air: o.airport, late: later ? 50 * MINUTE : 1.6 * HOUR, ...(old(o.airport, 50 * MINUTE) && { airport: [] }), ...(old(o.buoy, 95 * MINUTE) && { buoy: [] }) };
  m.live = reading(m); return m;
}
