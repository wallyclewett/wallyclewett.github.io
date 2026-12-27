// Times, units and small words. Everything shows Queensland time, wherever the page is opened.
export const HOUR = 3600, DAY = 86400;
const fmt = opts => { const f = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Brisbane', ...opts }); return t => f.format(t * 1000).replace(/\s/g, ' '); };
export const clock = fmt({ hour: 'numeric', minute: '2-digit' });
const bare = fmt({ hour: 'numeric' });
// "9 am" or "9:30 am", kept on one line.
export const at12 = t => { const s = Math.round(t / 60) * 60; return (s % HOUR ? clock(s) : bare(s)).replace(' ', '\u00a0'); };
export const weekday = fmt({ weekday: 'long' });
export const shortDay = fmt({ weekday: 'short' });
export const fullDate = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const hourOf = t => ((t + 10 * HOUR) % DAY) / HOUR; // Queensland is UTC+10 all year
export const midnight = t => t - (t + 10 * HOUR) % DAY;
export const span = (a, b) => { const [x, y] = [at12(a), at12(b)]; return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -3)} to ${y}` : `${x} to ${y}`; };

const NAMES = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = d => d == null ? '' : NAMES[Math.round(d / 22.5) % 16];
export const num = (v, dp = 0) => v == null || Number.isNaN(v) ? '–' : v.toFixed(dp).replace(/^-(0(\.0+)?)$/, '$1');

export const units = { knots: true };
export const toUnit = kn => units.knots ? kn : kn * 1.852;
export const speed = kn => kn == null ? '–' : String(Math.round(toUnit(kn)));
export const unit = () => units.knots ? 'kn' : 'km/h';
const BEAUFORT = [[1, 'Calm'], [4, 'Light air'], [7, 'Light breeze'], [11, 'Gentle breeze'], [17, 'Moderate breeze'], [22, 'Fresh breeze'], [28, 'Strong breeze'], [34, 'Near gale'], [Infinity, 'Gale']];
export const breeze = kn => BEAUFORT.find(b => kn < b[0])[1];
