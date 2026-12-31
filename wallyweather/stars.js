// A rating as three stars: Great is three, Good two, Fair one, and Poor three empty ones, with the reason in words beside them.
// The rules, the nudges and the apps keep the words. Only the page turns them into stars, here.
const MANY = { Great: 3, Good: 2, Fair: 1, Poor: 0 }, STAR = 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9z';
const HIGH = 20.2; export const WIDE = 71.2 / HIGH; // how many times as wide as they're high
const row = n => [0, 1, 2].map(i => `<path${i < n ? ' class="on"' : ''} d="${STAR}"${i ? ` transform="translate(${25 * i})"` : ''}/>`).join('');
export const stars = rating => Object.hasOwn(MANY, rating ?? '') ? `<svg class="stars" viewBox="1.4 1.4 71.2 ${HIGH}" role="img" aria-label="${MANY[rating]} out of 3 stars">${row(MANY[rating])}</svg>` : '';
// The same as part of a drawing, `high` and with their bottom left corner at `x` and `y`. They're on a dark edge, to show up against the sky.
export const starsAt = (rating, x, y, high) => { const k = high / HIGH, to = v => v.toFixed(2); return `<g transform="translate(${to(x - 1.4 * k)} ${to(y - (1.4 + HIGH) * k)}) scale(${k.toFixed(4)})"><g class="edge">${row(0)}</g><g class="stars">${row(MANY[rating])}</g></g>`; };
