// The coast in thirds, as people there speak of it: South is Bribie Island and the Passage up to Point Cartwright, Central goes on to Point Arkwright, and North to Noosa.
// On the map each has its own wind (borders.js). Central's is Sunshine Coast Airport's, which stands in it, North's is the airport's too, changed by what the forecast sees further up (upcoast.js), and South's is the Passage's.
//
// Nothing measures the wind in the Passage. The airport is 25 km north of it and a kilometre back from the beach. Cape Moreton is 40 km the other way, on the tip of its island.
// On New Year's Day 2027 one said 9 knots and the other 26, with about 15 on the Passage, so the Passage gets a share of both. So do the open beaches from Kings up to Wurtulla, which get a little more of the sea's.
// The Passage's shares were tried on three places in Moreton Bay that do have readings, from 2021 to 2025. On a south-easterly afternoon they were 2.7 to 2.8 knots out on average, and the airport
// alone 3.0 to 3.4. They did better on calm mornings too: when the airport has 4 knots at dawn, the water has about 6. Nothing has checked them on the Passage itself.
// The open beaches' come from Caloundra Head, read by eye from 1970 to 1992. In the afternoon it had 1.3 times the airport's wind from the south-east, and .7 to .9 of it from the north.
import { cycle, dot } from './model.js';
import { HOUR, at12, compass, hourOf, speed, unit } from './format.js';
import { calmAir } from './rose.js';

const rad = Math.PI / 180, clip = v => Math.min(Math.max(v, 0), 1);
const day = t => clip(Math.min((hourOf(t) - 9) / 3, (24 - hourOf(t)) / 4)); // none until 9 am, all from noon to 8 pm
const SHARE = { // how much of the airport's wind, then of Cape Moreton's: the sea has more of a say by the afternoon
  passage: u => [.6 - .1 * u, .3 + .1 * u],
  open: u => [.4 - .2 * u, .38 + .22 * u],
  airport: () => [1, 0],
};
const WHERE = Object.keys(SHARE);

// The way the wind comes from, over a few { speed, dir }, each with its share.
function way(list) {
  let e = 0, n = 0;
  for (const [share, w] of list) if (w.dir != null && share) { e += share * w.speed * Math.sin(w.dir * rad); n += share * w.speed * Math.cos(w.dir * rad); }
  return e || n ? (Math.atan2(e, n) / rad + 360) % 360 : list.find(([share, w]) => share && w.dir != null)?.[1].dir ?? null;
}
// The wind in each place at `t`, from the airport's, `air`, and Cape Moreton's: { passage, open, airport }, each with its speed, dir and gust.
// Early on, which way it blows is the airport's word alone. At dawn it comes off the land, and it did at Caloundra Head four mornings in five while Cape Moreton had 10 to 16 knots from the south-east.
export function winds(t, air, cape) {
  const u = day(t);
  return Object.fromEntries(WHERE.map(k => {
    const [a, c] = SHARE[k](u), speed = Math.max(0, a * air.speed + c * cape.speed);
    return [k, { speed, dir: way([[a, air], [c * u, cape]]), gust: air.gust == null ? null : Math.max(speed, air.gust + speed - air.speed) }];
  }));
}

// What Cape Moreton usually has when the airport has this, for when it hasn't said, and for the hours ahead. From eight years of hours, 2018 to 2025.
const USUAL = [4.605, 2.769, .113, -.859, -.342, 1.014, -.229, -.006];
export const usualCape = (t, { speed, dir }) => ({ speed: Math.max(0, dot([...cycle(t), speed, ...[Math.cos, Math.sin].map(f => dir == null ? 0 : speed * f(dir * rad))], USUAL)), dir });

const HOLDS = 2.5 * HOUR; // it reports on the hour, a while after
function capeAt(cape, t) {
  const i = cape.findLastIndex(r => r.t <= t), a = cape[i], b = cape[i + 1];
  if (!a || !b || b.t - a.t > HOLDS) return a && t - a.t < HOLDS ? a : b && b.t - t < HOUR ? b : null;
  const u = (t - a.t) / (b.t - a.t); return { t, speed: a.speed + (b.speed - a.speed) * u, dir: way([[1 - u, a], [u, b]]) };
}
// What's been measured: each of the airport's readings, with its wind made into the Passage's, and each place's in `by`. `air` is what the airport said itself, and `sea` what Cape Moreton did, if it has lately.
// The newest goes with the Cape's newest, even if that's from a little later.
export const measured = (airport, cape = []) => (airport ?? []).map((r, i, all) => { const sea = capeAt(cape, i < all.length - 1 ? r.t : Math.max(r.t, cape.at(-1)?.t ?? 0)), by = winds(r.t, r, sea ?? usualCape(r.t, r)); return { ...r, ...by.passage, by, air: r, sea }; });
// What goes under a compass: where its wind is, then what it came from, "Airport 12, Cape 26". Once the airport's is old, or there's nothing from the Cape, its time says more.
export const PASSAGE = 'On the Passage';
export const stations = ({ t, air, sea }, now) => `Airport ${speed(air.speed)}, ${sea && !(now - t > 50 * 60) ? `Cape ${speed(sea.speed)}` : at12(t)}`;
// The same with more room: the gusts, and what each station has.
export function lines(w, gust, cape, now) {
  const sea = cape?.at(-1), has = o => `${speed(o.speed)} ${unit()} ${compass(o.dir)}`.trim();
  return [w && !calmAir(w) && gust != null && Math.round(gust) > Math.round(w.speed) && `Gusts to ${speed(gust)}`, w && (w.seen ? `Airport ${has(w.seen.air)}, ${at12(w.seen.t)}` : 'Forecast'), sea && now - sea.t < 2.5 * HOUR && `Cape Moreton ${has(sea)}`].filter(Boolean);
}

// An hour as it is at one beach, for rating it there: the open beaches have their own wind, and the rest the Passage's.
export function there(h, beach) {
  const w = h.by?.[beach?.open ? 'open' : 'passage']; if (!w) return h;
  return { ...h, speed: w.speed, dir: w.dir ?? h.dir, gust: w.gust ?? (h.gust == null ? null : Math.max(w.speed, h.gust + w.speed - h.speed)) };
}
