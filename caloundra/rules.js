// When to surf, swim and sail. Every threshold is here: change them to suit.
// Each score runs from 0 to 1. Speeds are knots, heights metres.
export const SAIL_RANGE = [12, 18]; // knots
export const GOOD = .55, FAIR = .3;
const MORNING_ENDS = 11, SAILING_ENDS = 18; // hour of the day

const SURF_AT = ['Dicky Beach', 'Moffat Beach', 'Kings Beach'];
const SWIM_AT = ['Kings Beach', 'Bulcock Beach', 'Golden Beach', 'Moffat Beach', 'Dicky Beach'];
const IN_PASSAGE = ['Bulcock Beach', 'Golden Beach'];

// Straight lines between [value, score] points, flat beyond the ends.
const ramp = (v, ...pts) => {
  if (v <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) {
    const [a, p] = pts[i - 1], [b, q] = pts[i];
    return p + (q - p) * (v - a) / (b - a);
  }
  return pts.at(-1)[1];
};
const between = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
export const relation = (wind, faces) => { const d = between(wind, faces); return d < 60 ? 'onshore' : d > 120 ? 'offshore' : 'cross'; };
const stormy = h => h.weather_code >= 95;

const SCORE = {
  surf(h, beach) {
    if (stormy(h)) return 0;
    const size = ramp(h.wave_height, [.4, 0], [.6, .5], [1, 1], [1.8, 1], [3, .2]);
    const period = ramp(h.wave_period, [5, .4], [8, .7], [11, 1]);
    const clean = {
      offshore: ramp(h.wind_speed_10m, [12, 1], [22, .3]),
      cross: ramp(h.wind_speed_10m, [4, 1], [14, .2]),
      onshore: ramp(h.wind_speed_10m, [3, 1], [12, .1]),
    }[relation(h.wind_direction_10m, beach.faces)];
    const reach = ramp(between(h.wave_direction, beach.faces), [30, 1], [90, .4]); // does the swell get in?
    return size * period * clean * reach;
  },
  swim(h, beach) {
    if (stormy(h)) return 0;
    const wind = ramp(h.wind_speed_10m, [6, 1], [16, .2]);
    const wet = h.precipitation > .5 ? .5 : 1;
    if (IN_PASSAGE.includes(beach.name)) return wind * wet * ramp(h.tide ?? .8, [.3, .4], [.9, 1]); // better with water in
    const open = ramp(between(h.wave_direction, beach.faces), [45, 1], [100, .5]);
    return wind * wet * ramp(h.wave_height * open, [.6, 1], [1.5, .2]);
  },
  sail(h) {
    if (stormy(h) || h.wind_gusts_10m > 30) return 0;
    const [lo, hi] = SAIL_RANGE; // good inside the range, fair within 2 kn of it
    return ramp(h.wind_speed_10m, [lo - 3, 0], [lo - 2, .3], [lo, .8], [lo + 1, 1], [hi - 1, 1], [hi, .8], [hi + 2, .3], [hi + 3, 0]) * ramp(h.tide ?? .8, [.1, .6], [.6, 1]);
  },
};

// Best run of hours for one activity in one day, or null.
function best(activity, hours, beaches) {
  let top = null;
  for (const beach of beaches) {
    const s = hours.map(h => SCORE[activity](h, beach));
    const peak = Math.max(...s), at = s.indexOf(peak);
    if (!(peak >= FAIR)) continue;
    let a = at, b = at;
    const keep = Math.max(FAIR, peak * .75);
    while (a > 0 && s[a - 1] >= keep) a--;
    while (b < s.length - 1 && s[b + 1] >= keep) b++;
    if (b === a) continue; // an hour alone isn't worth packing the car
    const worth = peak + (b - a) * .01; // longer windows break ties
    if (!top || worth > top.worth) top = { activity, beach, worth, good: peak >= GOOD, from: hours[a].t, to: hours[b].t + 3600, hour: hours[at] };
  }
  return top;
}

// `hours` carry weather, waves and tide together; `day` has sunrise and sunset.
export function plan(day, hours, beaches, now, hourOf) {
  const pick = names => beaches.filter(b => names.includes(b.name));
  const light = hours.filter(h => h.t >= day.sunrise - 1800 && h.t + 3600 <= day.sunset + 1800 && h.t + 1800 > now);
  const until = end => light.filter(h => hourOf(h.t) < end);
  const am = until(MORNING_ENDS), pm = until(SAILING_ENDS);
  return {
    surf: am.length ? best('surf', am.filter(h => h.wave_height != null), pick(SURF_AT)) : null,
    swim: am.length ? best('swim', am.filter(h => h.wave_height != null), pick(SWIM_AT)) : null,
    sail: pm.length ? best('sail', pm, pick(['Golden Beach'])) : null,
  };
}
