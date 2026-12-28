// Every icon, drawn on a 48 by 48 grid. Movement lives in style.css, and stops for people who ask for less.

/* ---------- Weather ---------- */
const rays = (n, a, b) => [...Array(n)].map((_, i) => `<path d="M0 ${-a}V${-b}" transform="rotate(${i * 360 / n})"/>`).join('');
const sunAt = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><g class="i-rays" stroke="var(--i-sun)" stroke-width="2.6" stroke-linecap="round">${rays(8, 13.5, 17.5)}</g><circle r="9.5" fill="var(--i-sun)"/><circle r="9.5" fill="var(--i-sun-2)" class="i-glow"/></g>`;
const moonAt = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path class="i-moon" d="M5.5-11.5A12.5 12.5 0 1 0 11.5 6 10 10 0 0 1 5.5-11.5z" fill="var(--i-moon)"/></g>`;
const star = (x, y, r, late) => `<path class="i-star" style="animation-delay:${late}s" d="M${x} ${y - r}l${r * .28} ${r * .72} ${r * .72} ${r * .28}-${r * .72} ${r * .28}-${r * .28} ${r * .72}-${r * .28}-${r * .72}-${r * .72}-${r * .28} ${r * .72}-${r * .28}z" fill="var(--i-moon)"/>`;
const PUFF = 'M13.5 34.5a7.5 7.5 0 0 1-.6-14.98 11 11 0 0 1 21.05-1.98A8.75 8.75 0 0 1 34.25 34.5z';
const cloud = (dx = 0, dy = 0, k = 1, back = false) => `<g transform="translate(${dx} ${dy}) scale(${k})"><path class="${back ? 'i-drift-2' : 'i-drift'}" d="${PUFF}" fill="var(--i-cloud${back ? '-2' : ''})"/></g>`;
const drops = (list, y = 37) => list.map(([x, late]) => `<path class="i-drop" style="animation-delay:${late}s" d="M${x} ${y}l-1.8 5.5" stroke="var(--i-rain)" stroke-width="2.8" stroke-linecap="round"/>`).join('');
const WEATHER = {
  clear: day => day ? sunAt(24, 24, 1.15) : moonAt(22, 25, 1.15) + star(37, 13, 4.5, 0) + star(42, 25, 2.8, -1.3),
  part: day => (day ? sunAt(31, 17, .82) : moonAt(32, 15, .72) + star(42, 8, 3, -.7)) + cloud(-1, 3),
  cloud: () => cloud(15, -1, .72, true) + cloud(-1, 4),
  fog: () => cloud(0, -3) + '<path class="i-slide" d="M10 37h26" stroke="var(--i-cloud)" stroke-width="2.8" stroke-linecap="round"/><path class="i-slide i-back" d="M14 43h26" stroke="var(--i-cloud-2)" stroke-width="2.8" stroke-linecap="round"/>',
  drizzle: () => cloud(0, -2) + drops([[19, 0], [30, -.6]]),
  rain: () => cloud(0, -2) + drops([[16, 0], [24, -.7], [32, -.35]]),
  shower: day => (day ? sunAt(32, 14, .72) : moonAt(33, 12, .66)) + cloud(-1, 0) + drops([[15, 0], [23, -.7], [31, -.35]], 38),
  storm: () => cloud(0, -3) + drops([[13, 0], [35, -.5]], 36) + '<path class="i-bolt" d="M25.5 29l-6.5 9h5l-2.5 8 9-11h-5.5l3-6z" fill="var(--i-sun)"/>',
};
const SKY = [
  [0, 'Clear', 'clear'], [1, 'Mostly clear', 'clear'], [2, 'Partly cloudy', 'part'], [3, 'Cloudy', 'cloud'],
  [48, 'Fog', 'fog'], [57, 'Drizzle', 'drizzle'], [67, 'Rain', 'rain'], [77, 'Snow', 'rain'],
  [82, 'Showers', 'shower'], [86, 'Snow showers', 'rain'], [99, 'Thunderstorms', 'storm'],
];
export const skyName = code => (SKY.find(s => code <= s[0]) ?? SKY[3])[1];
export const weatherIcon = (code, day = true, cls = '') => {
  const [, name, kind] = SKY.find(s => code <= s[0]) ?? SKY[3];
  return `<svg class="icon ${cls}" viewBox="0 0 48 48" role="img" aria-label="${name}">${WEATHER[kind](day)}</svg>`;
};

/* ---------- Activities: white on a coloured disc ---------- */
const ripple = (y, cls = '') => `<path class="i-ripple ${cls}" d="M-8 ${y}q4-3.4 8 0t8 0 8 0 8 0 8 0 8 0 8 0 8 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`;
const ACTIVITY = {
  sail: `<g class="i-rock"><path d="M22.4 8v23H12.2C13 23 16.5 14 22.4 8zM25.6 11.5c5.5 5 8.9 11.7 9.6 19.5h-9.6z" fill="currentColor"/><path d="M9.5 33.5h29l-3.6 4.7a3 3 0 0 1-2.4 1.2H15.5a3 3 0 0 1-2.4-1.2z" fill="currentColor"/></g>${ripple(43.5)}`,
  swim: `<g class="i-bob"><circle cx="34.5" cy="19" r="4.6" fill="currentColor"/><path d="M9 29.5l11-8.2-4.6-5.4 9.6-3.4" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 21.3l8.5 8.2" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linecap="round"/></g>${ripple(34)}${ripple(41, 'i-back')}`,
  paddle: `<g class="i-rock"><circle cx="19.6" cy="7.6" r="3.9" fill="currentColor"/><path d="M19.4 15.6l1 9.6M20.2 25l-4.4 9.6M20.6 25l5.6 9.4" fill="none" stroke="currentColor" stroke-width="4.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M19.6 15.4l8.6-2.2M19.8 17l10.6 5.2" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M26.6 8.4l6.8 21.4" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><path d="M32.2 28.2c2.4-1 4.5 1 5.4 4 .9 2.8.5 5.4-1.2 6-1.6.5-3.3-1.2-4.2-4-1-2.9-1.3-5.3 0-6z" fill="currentColor"/><path d="M4.5 35.6c9.6 1.3 29.4 1.3 39 0-1.5 2.9-4.8 4.1-9 4.1h-21c-4.2 0-7.5-1.2-9-4.1z" fill="currentColor"/></g>${ripple(44.5)}`,
  surf: `<g class="i-curl"><path d="M5 38.5c7.5 0 9.8-4.6 11.2-10.8C18 19.5 24 13 32 13c5 0 8.8 2.5 11 6.5-4.2-1.6-8.2-.7-9.7 2.8-2 4.7 1.7 11.2 9.7 16.2z" fill="currentColor"/><circle cx="37" cy="9.5" r="1.7" fill="currentColor" class="i-spray"/><circle cx="42.5" cy="13.5" r="1.3" fill="currentColor" class="i-spray" style="animation-delay:-.8s"/></g>${ripple(43.5)}`,
};
export const activityIcon = (name, cls = '') => `<svg class="act ${cls}" viewBox="0 0 48 48" aria-hidden="true">${ACTIVITY[name]}</svg>`;

/* ---------- Instruments ---------- */
// A windsock fills as the wind rises: limp when calm, straight out by 15 knots.
export function sockIcon(knots) {
  const k = Math.min((knots ?? 0) / 15, 1), drop = 74 * (1 - k) ** 1.3;
  const beat = (1.5 - .9 * k).toFixed(2), part = (x, w, a, b, fill) => `<path d="M${x} ${-a}L${x + w} ${-b}V${b}L${x} ${a}z" fill="${fill}"/>`;
  return `<svg class="icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M9 5v40" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
    <g transform="translate(10 12) rotate(${drop.toFixed(0)})"><g class="i-flap" style="--beat:${beat}s">${part(0, 9, 6.5, 5.7, 'var(--wind)')}${part(9, 8, 5.7, 5, 'var(--i-sock)')}<g class="i-flap i-tail" style="--beat:${beat}s">${part(17, 8, 5, 4.3, 'var(--wind)')}${part(25, 7, 4.3, 3.7, 'var(--i-sock)')}</g></g></g></svg>`;
}
// A tide staff: `full` runs from 0 at today's low to 1 at today's high.
export const tideIcon = (full, rising) => {
  const y = 40 - 30 * Math.min(Math.max(full, 0), 1);
  return `<svg class="icon" viewBox="0 0 48 48" aria-hidden="true"><defs><clipPath id="tide-clip"><rect x="7" y="5" width="22" height="38" rx="6"/></clipPath></defs>
    <rect x="7" y="5" width="22" height="38" rx="6" fill="var(--i-well)"/><g clip-path="url(#tide-clip)"><path class="i-ripple" d="M-9 ${y}q4-3 8 0t8 0 8 0 8 0 8 0 8 0V50H-9z" fill="var(--water)"/></g>
    <g class="${rising ? 'i-rise' : 'i-fall'}"><path d="M39.5 ${rising ? 32 : 16}V${rising ? 17 : 31}M34 ${rising ? 22.5 : 25.5}l5.5 ${rising ? -6 : 6} 5.5 ${rising ? 6 : -6}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
};
export const waveIcon = () => `<svg class="icon" viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke-width="3.6" stroke-linecap="round">
  <path class="i-ripple" d="M-10 15q5-6 10 0t10 0 10 0 10 0 10 0 10 0 10 0" stroke="var(--water)" opacity=".45"/><path class="i-ripple i-back" d="M-10 26q5-6 10 0t10 0 10 0 10 0 10 0 10 0 10 0" stroke="var(--water)" opacity=".7"/><path class="i-ripple" d="M-10 37q5-6 10 0t10 0 10 0 10 0 10 0 10 0 10 0" stroke="var(--water)"/></g></svg>`;
export const thermoIcon = temp => {
  const y = 30 - 21 * Math.min(Math.max(((temp ?? 20) - 5) / 35, 0), 1);
  return `<svg class="icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M17.5 10a6.5 6.5 0 0 1 13 0v17.2a10.5 10.5 0 1 1-13 0z" fill="var(--i-well)"/><path class="i-mercury" d="M24 ${y}V34" stroke="var(--i-hot)" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="35.5" r="6.2" fill="var(--i-hot)"/></svg>`;
};
export const dropIcon = () => '<svg class="icon" viewBox="0 0 48 48" aria-hidden="true"><path class="i-drip" d="M24 6c7 8.5 12 15 12 22a12 12 0 0 1-24 0c0-7 5-13.5 12-22z" fill="var(--i-rain)"/></svg>';
// The moon's lit part, as seen from the south, where it grows from the left. `age` runs from 0 at new to .5 at full.
export function moonFace(r, age) {
  const k = Math.cos(age * 2 * Math.PI), grow = age < .5;
  return `<path d="M0 ${-r}A${r} ${r} 0 0 ${grow ? 0 : 1} 0 ${r}A${Math.abs(k) * r} ${r} 0 0 ${(k > 0) === grow ? 1 : 0} 0 ${-r}z" fill="#f4ecd2"/>`;
}
// Sunrise is a pale morning with the sun up. Sunset is a purple dusk with a red sun half gone. The moon does the same by night.
const HORIZON = {
  sunrise: () => '<path d="M0 0h48v48H0z" fill="#bfe3f7"/><circle class="i-sunup" cx="24" cy="24" r="9.5" fill="#ffab17"/>',
  sunset: () => '<path d="M0 0h48v48H0z" fill="#5b3a78"/><path d="M0 22h48v26H0z" fill="#c9527a"/><circle class="i-sundown" cx="24" cy="34" r="9.5" fill="#ff6a3d"/>',
  moonrise: age => `<path d="M0 0h48v48H0z" fill="#31488f"/><g fill="#fff"><circle cx="11" cy="17" r="1.3"/><circle cx="37" cy="13" r="1.6"/><circle cx="40" cy="26" r="1.1"/></g><g class="i-sunup"><g transform="translate(24 22) rotate(-18)"><circle r="9.5" fill="#16234a"/>${moonFace(9.5, age)}</g></g>`,
  moonset: age => `<path d="M0 0h48v48H0z" fill="#0d1531"/><path d="M0 24h48v24H0z" fill="#232a5c"/><g class="i-sundown"><g transform="translate(24 34) rotate(-18)"><circle r="9.5" fill="#3a4478"/>${moonFace(9.5, age)}</g></g>`,
};
// Golden hour is a pale sun low in an amber sky, with its light on the water. Blue hour is the glow it leaves, and the first stars.
const GLOW = {
  Golden: '<path d="M0 0h48v48H0z" fill="#ff9d3c"/><path d="M0 0h48v17H0z" fill="#ffc35c"/><circle class="i-glow" cx="24" cy="27" r="14" fill="#ffe08a"/><circle cx="24" cy="27" r="8.5" fill="#fff6da"/><path d="M0 31h48v17H0z" fill="#1678b3"/><g class="i-glint" stroke="#ffe08a" stroke-width="2.4" stroke-linecap="round"><path d="M16 34.5h16"/><path d="M19 38.5h10"/><path d="M21.5 42.3h5"/></g>',
  Blue: '<path d="M0 0h48v48H0z" fill="#2c4c9e"/><path d="M0 21h48v12H0z" fill="#6b93e6"/><path d="M0 27h48v6H0z" fill="#b9c4f0"/><g class="i-glint" fill="#fff"><circle cx="15" cy="13" r="1.5"/><circle cx="32" cy="10" r="1.8"/><circle cx="37" cy="18" r="1.1"/></g><path d="M0 31h48v17H0z" fill="#123a6b"/>',
};
export const glowIcon = name => `<svg class="icon" viewBox="0 0 48 48" aria-hidden="true"><defs><clipPath id="glow-clip"><circle cx="24" cy="24" r="21"/></clipPath></defs><g clip-path="url(#glow-clip)">${GLOW[name]}</g></svg>`;
export const horizonIcon = (name, age) => `<svg class="icon" viewBox="0 0 48 48" aria-hidden="true"><defs><clipPath id="hz-clip"><circle cx="24" cy="24" r="21"/></clipPath></defs><g clip-path="url(#hz-clip)">${HORIZON[name](age)}<path d="M0 35h48v13H0z" fill="#1678b3"/></g></svg>`;
export const uvIcon = band => `<svg class="icon uv-${band}" viewBox="0 0 48 48" aria-hidden="true"><g transform="translate(24 24)"><g class="i-rays" stroke="var(--uv)" stroke-width="3" stroke-linecap="round">${rays(12, 18, 21.5)}</g><circle r="14.5" fill="var(--uv)"/><text y="5" text-anchor="middle" fill="var(--uv-ink)">UV</text></g></svg>`;

/* ---------- Buttons ---------- */
const CONTROL = {
  table: '<path d="M8 12h32M8 24h32M8 36h32M19 12v24"/>', charts: '<path d="M7 34l10-12 9 7L41 12"/><path d="M7 41h34"/>',
  auto: '<circle cx="24" cy="24" r="14"/><path d="M24 10a14 14 0 0 1 0 28z" fill="currentColor"/>', next: '<path d="M18 10l14 14-14 14"/>', back: '<path d="M30 10L16 24l14 14"/>',
  light: '<circle cx="24" cy="24" r="7.5" fill="currentColor"/><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11.3 11.3l3.5 3.5M33.2 33.2l3.5 3.5M11.3 36.7l3.5-3.5M33.2 14.8l3.5-3.5"/>', dark: '<path d="M29 8a17 17 0 1 0 11 24A15 15 0 0 1 29 8z" fill="currentColor"/>',
  full: '<path d="M8 18V8h10M30 8h10v10M40 30v10H30M18 40H8V30"/>', exit: '<path d="M18 8v10H8M40 18H30V8M30 40V30h10M8 30h10v10"/>',
};
export const controlIcon = name => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CONTROL[name]}</svg>`;
