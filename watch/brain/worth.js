// When each card is worth seeing. Turn the crown on any watch face and there's a pile of them, and the watch puts one on top by itself at these times: see
// `relevance` in faces/Faces.swift. That's while the wind's good for a sail or about to swing, while the waves are good for a surf, for anything with three
// stars, and for a good sunrise or sunset. There's nearly always something with two, so that's no reason to put itself forward.
import { HOUR } from '../../wallyweather/format.js';
import { mood, pick, suns, LATE } from './faces.js';
import { count } from './parts.js';

const HALF = HOUR / 2, AHEAD = HOUR, { floor, max } = Math; // an hour's notice, as the iPhone gives
const WHY = { wind: mood.wind, waves: mood.waves, best: m => { const p = pick(m); return p?.on && p.n > 2 ? 'good' : ''; } }, CARDS = Object.keys(WHY);

// From now to the end of tomorrow, the one that matters most first, because the watch may only use some of them: { wind: [{ from, to }, …], … }.
export function worth(start, then) {
  const list = Object.fromEntries(CARDS.map(k => [k, []]));
  for (let t = start, m = then(t), next; m; t = next, m = then(t)) {
    next = (floor(t / HALF) + 1) * HALF;
    for (const k of CARDS) { const why = WHY[k](m), last = list[k].at(-1); if (!why) continue; if (last?.why === why && t - AHEAD <= last.to) last.to = next; else list[k].push({ why, from: t, to: next }); }
  }
  const now = then(start), times = all => all.sort((a, b) => (b.why === 'swing') - (a.why === 'swing')).map(q => ({ from: max(start, q.from - AHEAD), to: q.to }));
  return { ...Object.fromEntries(CARDS.map(k => [k, times(list[k])])), sun: now ? suns(now).filter(e => count(e) > 1 && e.t + LATE > start).map(e => ({ from: max(start, e.t - AHEAD), to: e.t + LATE })) : [] };
}
