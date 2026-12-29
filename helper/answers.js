// Boils the brain's work down to the few answers a Watch, a widget or a menu bar needs, to the end of tomorrow.
import { outlook } from '../wallyweather/outlook.js';
import { sun, sunHeight } from '../wallyweather/model.js';
import { reading, asHour } from '../wallyweather/local.js';
import { rate, rank } from '../wallyweather/rules.js';
import { BEACHES } from '../wallyweather/beaches.js';
import { uvBand } from '../wallyweather/words.js';
import { look, saying, place } from '../apple-tv/brain/screen.js';
import { HOUR, DAY, compass } from '../wallyweather/format.js';

export const DO = ['surf', 'swim', 'paddle', 'sail', 'bank', 'pool'], LETTER = { Poor: 'p', Fair: 'f', Good: 'g', Great: 'G' };
const STARS = { Great: 3, Good: 2, Fair: 1 }, worth = p => 9 * Math.min(STARS[p?.rating] ?? 0, p?.activity === 'pool' ? 2 : 3) + rank(p); // as on the TV
const whole = v => v == null ? null : Math.round(v), tenth = v => v == null ? null : +v.toFixed(1);
export function answers(data, now) {
  const o = outlook(data, now), m = { ...o, id: 1, next: sun(o.t0 + 2 * DAY) }, v = look(m, { day: 0, t: null, on: '', rest: true }), r = v.r, turn = m.tide?.turns.find(e => e.t > now), [today, tomorrow] = m.days;
  const plan = i => m.plans[i].filter(p => !p.none && !p.over).sort((x, y) => x.from - y.from).map(p => ({ do: p.activity, rate: p.rating, from: whole(p.from), to: whole(p.to), where: p.beach.name, ...(p.pick ? { best: 1 } : {}) }));
  const start = Math.ceil(now / 1800) * 1800, ahead = Array.from({ length: 97 }, (_, i) => start + i * 1800).filter(t => t < today.start + 2 * DAY), on = t => t >= tomorrow.start ? tomorrow : today;
  const each = ahead.map(t => { const list = sunHeight(t) > -6 ? rate(asHour(reading(m, t)), on(t), BEACHES) : []; return DO.map(k => list.find(p => p.activity === k && !p.none)); });
  const runs = list => list.reduce((out, v, i) => { if (v && v !== out.at(-1)?.[1]) out.push([i, v]); return out; }, []), best = list => list.reduce((a, p, i) => worth(p) > worth(list[a]) ? i : a, 0); // places only when they change
  const hourly = f => Array.from({ length: 49 }, (_, i) => f(today.start + i * HOUR));
  return {
    v: 1, made: whole(now), rated: whole(v.dark ?? now), // after dark, the ratings are for sunrise
    best: DO.indexOf(v.top?.activity), now: { wind: whole(r.wind?.speed), gust: whole(r.gust), dir: whole(r.wind?.dir), way: compass(r.wind?.dir), temp: whole(r.temp), uv: whole(r.h.uv), uvName: r.h.uv == null ? null : uvBand(whole(r.h.uv)).name, wave: tenth(r.wave?.h), period: whole(r.wave?.period), tide: tenth(r.tide), rising: turn?.high, sky: r.h.code },
    rates: v.rates.filter(p => DO.includes(p.activity)).map(p => ({ do: p.activity, rate: p.none && !p.steps?.length ? null : p.rating, say: saying(m, v, p), where: place(p) })),
    ahead: { from: start, step: 1800, top: each.map(e => e.some(p => LETTER[p?.rating] && p.rating !== 'Poor') ? best(e) : '-').join(''), ...Object.fromEntries(DO.map((k, i) => [k, each.map(e => LETTER[e[i]?.rating] ?? '-').join('')])), where: Object.fromEntries(DO.map((k, i) => [k, runs(each.map(e => e[i] && place(e[i])))])) },
    plan: [plan(0), plan(1)],
    hours: { from: today.start, wind: hourly(t => whole(m.f.at(t).speed)), gust: hourly(t => whole(m.f.at(t).gust)), dir: hourly(t => whole(m.f.at(t).dir / 10)), tide: hourly(t => tenth(m.tide?.level(t))), uv: hourly(t => t < today.start + 2 * DAY ? whole(asHour(reading(m, t)).uv) : 0) },
    seen: (m.airport ?? []).filter(q => q.t >= today.start && q.t <= now && q.speed != null).map(q => [Math.round((q.t - today.start) / 60), whole(q.speed)]), // measured, by the minute of the day
    turns: (m.tide?.turns ?? []).filter(e => e.t > today.start && e.t < today.start + 2 * DAY).map(e => [whole(e.t), tenth(e.h), +!!e.high]),
    sun: [today, tomorrow].map(d => [whole(d.rise), whole(d.set)]), top: [today, tomorrow].map(d => [whole(d.words.max), whole(d.words.min)]),
  };
}
