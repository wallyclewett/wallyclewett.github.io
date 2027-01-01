// A rating as three stars: Great is three, Good two, Fair one, and Poor three empty ones, with the reason in words beside them.
// The rules and the nudges keep the words, and each screen turns them into stars with what's here.
export const MANY = { Great: 3, Good: 2, Fair: 1, Poor: 0 }, STAR = 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z';
const HIGH = 20.2; export const WIDE = 71.2 / HIGH; // how many times as wide as they're high
const row = n => [0, 1, 2].map(i => `<path${i < n ? ' class="on"' : ''} d="${STAR}"${i ? ` transform="translate(${25 * i})"` : ''}/>`).join('');
export const stars = rating => Object.hasOwn(MANY, rating ?? '') ? `<svg class="stars" viewBox="1.4 1.4 71.2 ${HIGH}" role="img" aria-label="${MANY[rating]} out of 3 stars">${row(MANY[rating])}</svg>` : '';
export const star = say => `<svg class="stars star" viewBox="1.4 1.4 21.2 ${HIGH}" role="img" aria-label="${say}"><path class="on" d="${STAR}"/></svg>`;
// The same as part of a drawing, `high` and with their bottom left corner at `x` and `y`. They're on a dark edge, to show up against the sky.
export const starsAt = (rating, x, y, high) => { const k = high / HIGH, to = v => v.toFixed(2); return `<g transform="translate(${to(x - 1.4 * k)} ${to(y - (1.4 + HIGH) * k)}) scale(${k.toFixed(4)})"><g class="edge">${row(0)}</g><g class="stars">${row(MANY[rating])}</g></g>`; };
// Something's stars through a day: a bar each half hour, taller for more. `list` has each one's time and rating, and what's before `now` is faded.
export function bars(list, now, name) {
  if (!list.some(s => MANY[s.rating])) return '';
  const from = list[0].t, long = list.at(-1).t + 1800 - from, at = t => `${((t - from) / long * 100).toFixed(2)}%`, hours = [6, 9, 12, 15, 18].map(h => list.find(s => (s.t / 3600 + 10) % 24 === h)?.t).filter(Boolean); // Queensland is UTC+10 all year
  return `<div class="bars" aria-hidden="true">${list.map(s => `<i class="n${MANY[s.rating] ?? 0}${s.t + 1800 <= now ? ' gone' : ''}"></i>`).join('')}${now > from && now < from + long ? `<b style="left:${at(now)}"></b>` : ''}${hours.map(t => `<span style="left:max(1.05em,${at(t)})">${name(t)}</span>`).join('')}</div>`;
}
