// The wind at each place along the coast north of here, for the map's outer levels. It's only asked for while one of them is on show.
import { getJSON } from './data.js';
import { AWAY } from './levels.js';
import { BEACHES } from './beaches.js';

const HOUR = 3600, rad = Math.PI / 180, BASE = AWAY.findIndex(b => b.name === 'Marcoola'); // it's in front of the airport, which the North's wind comes from
const MODELS = ['ecmwf_ifs', 'ukmo_global_deterministic_10km', 'icon_global']; // the ones that see the most detail, 9 to 13 km apart
// For each hour, how much the wind at each place differs from Marcoola's: knots from the east, and from the north.
export async function loadCoast() {
  const spots = AWAY.map(b => [-26.81 - b.y / 110800, 153.13 + b.x / 99400]);
  const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${spots.map(p => p[0].toFixed(2))}&longitude=${spots.map(p => p[1].toFixed(2))}` +
    `&cell_selection=sea&timeformat=unixtime&timezone=Australia%2FBrisbane&wind_speed_unit=kn&forecast_days=3&hourly=wind_speed_10m,wind_direction_10m&models=${MODELS}`);
  const part = (p, m, i) => { const h = j[p].hourly, s = h[`wind_speed_10m_${m}`]?.[i], d = h[`wind_direction_10m_${m}`]?.[i]; return s == null || d == null ? null : [s * Math.sin(d * rad), s * Math.cos(d * rad)]; };
  const list = j[0].hourly.time.map((t, i) => ({ t, by: Object.fromEntries(AWAY.map((b, n) => {
    const gaps = MODELS.map(m => [part(BASE, m, i), part(n, m, i)]).filter(g => g[0] && g[1]).map(([a, b]) => [b[0] - a[0], b[1] - a[1]]);
    return [b.name, gaps.length ? [0, 1].map(k => Math.round(gaps.reduce((s, g) => s + g[k], 0) / gaps.length * 100) / 100) : null];
  })) })).filter(r => Object.values(r.by).some(Boolean));
  if (!list.length) throw new Error('no wind up the coast');
  return list;
}
// The wind at one of them: the North's, changed by that much. Bokarina and Kawana lie between Wurtulla, where Central ends, and Mooloolaba, where North starts, so they get some of each.
const [NORTH, CENTRAL] = ['Mooloolaba', 'Wurtulla Beach'].map(name => [...AWAY, ...BEACHES].find(b => b.name === name).y);
export function upCoast(list, name, t, wind) {
  const h = Math.floor(t / HOUR) * HOUR, by = t => list?.find(r => r.t === t)?.by[name], a = by(h), b = by(h + HOUR) ?? a, { north, central } = wind?.by ?? {};
  if (!a || !north || north.speed && north.dir == null) return null;
  const u = Math.min(Math.max((AWAY.find(b => b.name === name).y - CENTRAL) / (NORTH - CENTRAL), 0), 1), blow = (w, f) => w.speed * f((w.dir ?? north.dir ?? 0) * rad);
  const [e, n] = [Math.sin, Math.cos].map((f, i) => u * (blow(north, f) + a[i] + (b[i] - a[i]) * (t - h) / HOUR) + (1 - u) * blow(central, f));
  return { speed: Math.hypot(e, n), dir: (Math.atan2(e, n) / rad + 360) % 360 };
}
