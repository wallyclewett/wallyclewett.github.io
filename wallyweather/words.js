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
export const outing = s => s.activity === 'paddle' ? 'Paddle to Bribie Island' : s.beach ? `${DO[s.activity]} at ${s.beach.name}` : DO[s.activity];
const SHORE = { onshore: 'Onshore', offshore: 'Offshore', cross: 'Cross-shore' };
const windOf = steps => {
  const [low, high] = [Math.min(...steps.map(h => h.speed)), Math.max(...steps.map(h => h.speed))], [a, b] = [low, high].map(speed);
  return high < .5 ? 'No wind' : `${a === b ? a : `${a} to ${b}`} ${unit()} ${compass(meanDir(steps))}`;
};
const ashore = s => { const wind = windOf(s.steps); return wind === 'No wind' || s.beach.lake ? wind : `${SHORE[relation(meanDir(s.steps), s.beach.faces)]} ${wind}`; };
const likely = p => Math.min(90, Math.round(p * 10) * 10);
const rangeText = () => `${speed(SAIL_RANGE[0])} to ${speed(SAIL_RANGE[1])} ${unit()}`;
const FOR = {
  surf: s => {
    const wave = mean(s.steps.map(h => h.wave)), period = mean(s.steps.map(h => h.period));
    return `${num(wave, 1)} m at ${num(period)} s. ${ashore(s)}`;
  },
  swim: s => `${s.beach.lake ? `Filling until ${at12(s.steps[0].lake.to)}` : `${num(mean(s.steps.map(h => h.wave)), 1)} m waves`}. ${ashore(s)}`,
  sail: s => {
    const gust = Math.max(...s.steps.map(h => h.gust ?? 0));
    return `${windOf(s.steps)}${gust ? `, gusts ${speed(gust)}` : ''}. ${likely(mean(s.steps.map(inRange)))}% likely in range`;
  },
  paddle: (s, turns) => { // the high or low tide nearest the middle of it
    const mid = (s.from + s.to) / 2, turn = (turns ?? []).reduce((a, b) => !a || Math.abs(b.t - mid) < Math.abs(a.t - mid) ? b : a, null);
    return `${turn ? `${turn.high ? 'High' : 'Low'} tide ${at12(turn.t)}. ` : ''}${windOf(s.steps)}`;
  },
};
export const because = (s, turns) => FOR[s.activity](s, turns);
// The same for one moment, where the tide's height says more than its next turn.
export function atOnce(s, day, turns) {
  const [h] = s.steps, gust = h.gust > h.speed + 1 ? `, gusts ${speed(h.gust)}` : '';
  if (s.rating === 'Poor') return whyNot(s, day);
  if (s.activity === 'sail') return `${windOf(s.steps)}${gust}`;
  return s.activity === 'paddle' ? `${windOf(s.steps)}${h.tide == null ? '' : `. Tide ${num(h.tide, 1)} m, ${turns?.find(e => e.t > h.t)?.high ? 'rising' : 'falling'}`}` : because(s);
}

// Why it isn't worth going, through a day or at one moment.
export function whyNot(s, day) {
  const { part, steps, activity } = s, one = steps.length === 1;
  if (!steps.length) return 'Forecast not available right now';
  if (part === 'dark') return steps[0].t < day.first || steps[0].t > day.last ? 'Too dark' : steps[0].t < day.rise ? 'Before sunrise' : 'After sunset';
  const winds = steps.map(h => h.speed), most = Math.max(...winds), calm = Math.min(...winds), wave = mean(steps.map(h => h.wave));
  if (part === 'storm') return 'Storms about';
  if (part === 'gust') return `Too gusty, up to ${speed(Math.max(...steps.map(h => h.gust ?? 0)))} ${unit()}`;
  if (part === 'size') return wave < 1 ? `Too small, ${num(wave, 1)} m` : `Too big, ${num(wave, 1)} m`;
  if (part === 'period') return `Weak swell, ${num(mean(steps.map(h => h.period)))} s`;
  if (part === 'waves') return `Too ${wave < .5 ? 'flat' : 'rough'}, ${num(wave, 1)} m`;
  if (part === 'rain') return 'Too wet';
  if (part === 'wind' && activity === 'sail' && most < .5) return 'No wind';
  if (part === 'wind' && activity === 'sail') return most < SAIL_RANGE[0] + .5 ? `Too light, ${one ? windOf(steps) : `${speed(most)} ${unit()} at most`}` : calm > SAIL_RANGE[1] - .5 ? `Too strong, ${one ? windOf(steps) : `${speed(calm)} ${unit()} or more`}` : `Only touches ${rangeText()} briefly`;
  if (part === 'wind') return `Too windy, ${one && activity !== 'paddle' ? ashore(s).replace(/^./, c => c.toLowerCase()) : windOf(steps)}`;
  if (part === 'tide' && s.beach?.lake) return 'Not much water coming in';
  if (part === 'tide') return one ? `Tide too low, ${num(steps[0].tide, 1)} m` : 'Calm only at low tide';
  if (part === 'cold') return 'Too cold';
  if (part === 'swell') return `${compass(meanDir(steps, 'waveDir'))} swell misses ${one ? 'it' : 'the beaches'}`;
  return 'Not worth the trip';
}

