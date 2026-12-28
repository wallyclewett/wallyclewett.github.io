// Says the forecast and the plan in plain words.
import { rainDay, cloudCode } from './model.js';
import { relation, inRange, SAIL_RANGE } from './rules.js';
import { meanDir } from './local.js';
import { HOUR, at12, span as stretch, compass, num, speed, unit } from './format.js';

const mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
const cap = s => s[0].toUpperCase() + s.slice(1);
const top = (list, key) => list.reduce((a, b) => a == null || b[key] > a[key] ? b : a, null);

/* ---------- The day ---------- */
const cover = (c, night) => { const fine = night ? 'clear' : 'sunny'; return [fine, `mostly ${fine}`, 'partly cloudy', 'cloudy'][cloudCode(c)]; };
// By day this covers what's left of 6 am to 6 pm. From 5 pm it covers the evening.
export function describe(day, hours, now = 0) {
  const between = (a, b) => hours.filter(h => h.t >= day.start + a * HOUR && h.t < day.start + b * HOUR), known = l => l.filter(h => h.temp != null);
  const all = known(between(0, 24));
  const night = now > day.start + 17 * HOUR && now < day.start + 24 * HOUR, spell = night ? [17, 24] : [6, 18];
  const full = known(between(...spell)), left = full.filter(h => h.t > now - HOUR / 2), span = left.length > 1 ? left : full;
  if (all.length < 18 || !span.length) return {};
  const cloud = l => cover(mean(l.map(h => h.cloud)), night), am = span.filter(h => h.t < day.start + 12 * HOUR), pm = span.filter(h => h.t >= day.start + 12 * HOUR);
  const sky = am.length > 1 && pm.length > 1 && cloud(am) !== cloud(pm) ? `${cap(cloud(am))} morning, ${cloud(pm)} afternoon` : cap(cloud(span)) + (night ? ' night' : '');
  const rain = rainDay(span.map(h => h.rain)), wettest = top(span, 'rain');
  const heavy = wettest.rain - mean(span.map(h => h.rain)) > .1; // is there a clear worst time?
  const when = heavy ? ` around ${at12(wettest.t)}` : '';
  const wet = rain > .7 ? `Rain likely${when}` : rain > .45 ? `Showers about${heavy ? `, mainly${when}` : ''}` : rain > .22 ? `Slight chance of a shower${when}` : rain > .075 ? 'Probably dry' : 'Dry';
  const storms = known(between(night ? 17 : 6, 24)).filter(h => h.code >= 95 && h.t > now - HOUR), storm = storms[0], last = storms.find((h, i) => !(storms[i + 1]?.t - h.t <= 2 * HOUR));
  const stormy = storm && (last === storm ? `around ${at12(storm.t)}` : last.t >= day.start + 22 * HOUR ? `from ${at12(storm.t)}` : stretch(storm.t, last.t + HOUR));
  // The icon shows the usual sky, unless rain or a storm deserves the spot.
  const code = storm ? 95 : rain > .7 ? 63 : rain > .45 ? 80 : cloudCode(mean(span.map(h => h.cloud)));
  return { sky: `${sky}. ${storm ? `Storms possible ${stormy}` : wet}.`, rain, code, night, max: Math.max(...all.map(h => h.temp)), min: Math.min(...all.map(h => h.temp)), uv: top(known(between(6, 18)), 'uvTop')?.uvTop };
}

/* ---------- UV ---------- */
const UV = [[3, 'Low', 'low'], [6, 'Moderate', 'mid'], [8, 'High', 'high'], [11, 'Very high', 'very'], [Infinity, 'Extreme', 'extreme']];
export const uvBand = v => { const [, name, key] = UV.find(u => Math.round(v) < u[0]); return { name, key }; };
// The advice in Australia: cover up whenever the UV is 3 or more.
export function coverUp(t, at) {
  const strong = s => at(s).uv >= 2.5, on = strong(t);
  for (let s = Math.ceil(t / 600) * 600; s < t + 20 * HOUR; s += 600) if (strong(s) !== on) return `Cover up ${on ? 'until' : 'from'} ${at12(s)}`;
  return '';
}

/* ---------- The plan ---------- */
const DO = { surf: 'Surf', swim: 'Swim', sail: 'Sail' };
export const outing = s => s.activity === 'paddle' ? 'Paddle to Bribie Island' : `${DO[s.activity]} at ${s.beach.name}`;
const SHORE = { onshore: 'Onshore', offshore: 'Offshore', cross: 'Cross-shore' };
const windOf = steps => {
  const [a, b] = [Math.min(...steps.map(h => h.speed)), Math.max(...steps.map(h => h.speed))].map(speed);
  return `${a === b ? a : `${a} to ${b}`} ${unit()} ${compass(meanDir(steps))}`;
};
const likely = p => Math.min(90, Math.round(p * 10) * 10);
export const rangeText = () => `${speed(SAIL_RANGE[0])} to ${speed(SAIL_RANGE[1])} ${unit()}`;
const FOR = {
  surf: s => {
    const wave = mean(s.steps.map(h => h.wave)), period = mean(s.steps.map(h => h.period));
    return `${num(wave, 1)} m at ${num(period)} s. ${SHORE[relation(meanDir(s.steps), s.beach.faces)]} ${windOf(s.steps)}`;
  },
  swim: s => `${num(mean(s.steps.map(h => h.wave)), 1)} m waves. ${SHORE[relation(meanDir(s.steps), s.beach.faces)]} ${windOf(s.steps)}`,
  sail: s => {
    const gust = Math.max(...s.steps.map(h => h.gust ?? 0));
    return `${windOf(s.steps)}${gust ? `, gusts ${speed(gust)}` : ''}. ${likely(mean(s.steps.map(inRange)))}% likely in range`;
  },
  paddle: (s, turns) => { // the high or low tide nearest the middle of it
    const mid = (s.from + s.to) / 2, turn = (turns ?? []).reduce((a, b) => !a || Math.abs(b.t - mid) < Math.abs(a.t - mid) ? b : a, null);
    return `${turn ? `${turn.high ? 'High' : 'Low'} tide ${at12(turn.t)}. ` : ''}${windOf(s.steps)}`;
  },
};
// Once a sail is over, say what the airport measured instead of what was likely.
export function because(s, airport, turns) {
  const seen = s.over && s.activity === 'sail' ? (airport ?? []).filter(r => r.t >= s.from && r.t <= s.to).map(r => r.speed) : [];
  if (seen.length < 3) return FOR[s.activity](s, turns);
  const [a, b] = [Math.min(...seen), Math.max(...seen)].map(speed);
  return `The airport measured ${a === b ? a : `${a} to ${b}`} ${unit()}`;
}

// Why there's no session.
export function whyNot(s) {
  const { part, steps, activity } = s;
  if (!steps.length) return 'Forecast not available right now';
  const winds = steps.map(h => h.speed), most = Math.max(...winds), calm = Math.min(...winds), wave = mean(steps.map(h => h.wave));
  if (part === 'storm') return 'Storms about';
  if (part === 'size') return wave < 1 ? `Too small, ${num(wave, 1)} m` : `Too big, ${num(wave, 1)} m`;
  if (part === 'period') return `Weak swell, ${num(mean(steps.map(h => h.period)))} s`;
  if (part === 'waves') return `Too ${wave < .5 ? 'flat' : 'rough'}, ${num(wave, 1)} m`;
  if (part === 'rain') return 'Too wet';
  if (part === 'wind' && activity === 'sail') return most < SAIL_RANGE[0] + .5 ? `Too light, ${speed(most)} ${unit()} at most` : calm > SAIL_RANGE[1] - .5 ? `Too strong, ${speed(calm)} ${unit()} or more` : `Only touches ${rangeText()} briefly`;
  if (part === 'wind') return `Too windy, ${speed(calm)} to ${speed(most)} ${unit()} ${compass(meanDir(steps))}`;
  if (part === 'tide') return 'Calm only at low tide';
  if (part === 'swell') return `Swell misses the beaches, from the ${compass(meanDir(steps, 'waveDir'))}`;
  return 'Not worth the trip';
}

