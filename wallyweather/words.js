// Says the forecast and the plan in plain words.
import { rainDay, cloudCode } from './model.js';
import { relation, inRange, kindOf, wayOf, windFor, SAIL_RANGE, FLAT } from './rules.js';
import { BANK } from './beaches.js';
import { meanDir } from './local.js';
import { bearing } from './rain.js';
import { HOUR, at12, midnight, span as stretch, compass, num, speed, unit } from './format.js';

const mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
const cap = s => s[0].toUpperCase() + s.slice(1);
const top = (list, key) => list.reduce((a, b) => a == null || b[key] > a[key] ? b : a, null);

/* ---------- The day ---------- */
const cover = (c, late) => { const fine = late ? 'clear' : 'sunny'; return [fine, `mostly ${fine}`, 'partly cloudy', 'cloudy'][cloudCode(c)]; };
// By day this covers what's left of 6 am to 6 pm. From 5 pm it covers the evening, which isn't night until the sun's down.
export function describe(day, hours, now = 0) {
  const between = (a, b) => hours.filter(h => h.t >= day.start + a * HOUR && h.t < day.start + b * HOUR), known = l => l.filter(h => h.temp != null);
  const all = known(between(0, 24));
  const late = now > day.start + 17 * HOUR && now < day.start + 24 * HOUR, night = late && now > day.set, spell = late ? [17, 24] : [6, 18];
  const full = known(between(...spell)), left = full.filter(h => h.t > now - HOUR / 2), span = left.length > 1 ? left : full;
  if (all.length < 18 || !span.length) return {};
  const cloud = l => cover(mean(l.map(h => h.cloud)), late), am = span.filter(h => h.t < day.start + 12 * HOUR), pm = span.filter(h => h.t >= day.start + 12 * HOUR);
  const sky = am.length > 1 && pm.length > 1 && cloud(am) !== cloud(pm) ? `${cap(cloud(am))} morning, ${cloud(pm)} afternoon` : cap(cloud(span)) + (late ? night ? ' night' : ' evening' : '');
  const rain = rainDay(span.map(h => h.rain)), wettest = top(span, 'rain');
  const heavy = wettest.rain - mean(span.map(h => h.rain)) > .1; // is there a clear worst time?
  const when = heavy ? ` around ${at12(wettest.t)}` : '';
  const wet = rain > .7 ? `${span.some(h => h.mm >= 4) ? 'Heavy rain' : 'Rain'} likely${when}` : rain > .45 ? `Showers about${heavy ? `, mainly${when}` : ''}` : rain > .22 ? `Slight chance of a shower${when}` : rain > .075 ? 'Probably dry' : 'Dry';
  const storms = known(between(late ? 17 : 6, 24)).filter(h => h.code >= 95 && h.t > now - HOUR), storm = storms[0], last = storms.find((h, i) => !(storms[i + 1]?.t - h.t <= 2 * HOUR));
  const stormy = storm && (last === storm ? `around ${at12(storm.t)}` : last.t >= day.start + 22 * HOUR ? `from ${at12(storm.t)}` : stretch(storm.t, last.t + HOUR));
  // The icon shows the usual sky, unless rain or a storm deserves the spot.
  const code = storm ? 95 : rain > .7 ? 63 : rain > .45 ? 80 : cloudCode(mean(span.map(h => h.cloud)));
  return { sky: `${sky}. ${storm ? `Storms possible ${stormy}` : wet}.`, rain, code, late, night, max: Math.max(...all.map(h => h.temp)), min: Math.min(...all.map(h => h.temp)), uv: top(known(between(6, 18)), 'uvTop')?.uvTop };
}

/* ---------- The sun ---------- */
// The UV in three steps, the World Health Organization's own: nothing to do under 3, cover up from there, and from 8 keep out of the middle of the day too.
const SUN = [[3, 'Sweet', 'sweet'], [8, 'Toasty', 'toasty'], [Infinity, 'Roasty', 'roasty']];
export const uvBand = v => { const [, name, key] = SUN.find(u => Math.round(v) < u[0]); return { name, key }; };
const sunAt = (at, t) => { const v = at(t).uv; return v == null ? null : uvBand(v); };
// What it turns into after `t`, and when, or nothing once the forecast runs out.
export function sunNext(t, at) {
  const now = sunAt(at, t);
  for (let s = Math.ceil(t / 600) * 600; now && s < t + 20 * HOUR; s += 600) { const then = sunAt(at, s); if (then && then.key !== now.key) return { ...then, t: s, tomorrow: midnight(s) > midnight(t) }; }
  return null;
}
// A day's strongest sun, and the hours it's that strong, to the nearest one. It's only `all` day when the day never gets past sweet.
export function sunOf({ start }, at) {
  const list = []; for (let t = start + 4 * HOUR; t <= start + 20 * HOUR; t += 600) { const v = at(t).uv; if (v != null) list.push({ t, v }); }
  if (!list.length) return null;
  const uv = Math.max(...list.map(s => s.v)), band = uvBand(uv), on = list.filter(s => uvBand(s.v).key === band.key), [from, to] = [on[0], on.at(-1)].map(s => Math.round(s.t / HOUR) * HOUR);
  return { ...band, uv, from, to, all: band.key === 'sweet' };
}

/* ---------- The plan ---------- */
// What to do, and where: "Surf", "at", "Dicky Beach".
const DO = { surf: ['Surf', 'at'], swim: ['Swim', 'at'], paddle: ['Stand-up paddle', 'at'], sail: ['Sail', 'at'], kite: ['Kite', 'at'], wing: ['Wing', 'at'], windsurf: ['Windsurf', 'at'], bank: [BANK, '', 'off Golden Beach'], pool: ['Pool', '', 'at the resort'], walk: ['Dog walk', 'at'] };
export const outing = s => { const [what, link, where = s.beach?.name] = DO[kindOf(s)]; return where ? [what, link, where] : [what, '', '']; };
export const BRIEFLY = { paddle: 'Paddle' }; // where there's only room for a word
export const trip = s => `${s.rating} ${{ bank: 'at the sandbank', pool: 'pool swim', kite: 'kiting', wing: 'winging', windsurf: 'windsurfing' }[kindOf(s)] ?? s.activity}`; // "Great sail"
const SHORE = { onshore: 'Onshore', offshore: 'Offshore', cross: 'Cross-shore' };
export const windOf = steps => {
  const [low, high] = [Math.min(...steps.map(h => h.speed)), Math.max(...steps.map(h => h.speed))], [a, b] = [low, high].map(speed);
  return high < .5 ? 'No wind' : `${a === b ? a : `${a} to ${b}`} ${unit()} ${compass(meanDir(steps))}`;
};
const plain = steps => windOf(steps).replace(/ [NESW]+$/, ''); // without its direction
const ashore = s => { const wind = s.beach.lake || s.steps.length > 1 ? windOf(s.steps) : plain(s.steps); return wind === 'No wind' || s.beach.lake ? wind : `${SHORE[relation(meanDir(s.steps), s.beach.faces)]} ${wind}`; };
const sure = p => Math.min(90, Math.round(p * 10) * 10);
const rangeText = () => `${speed(SAIL_RANGE[0])} to ${speed(SAIL_RANGE[1])} ${unit()}`;
export const gusts = steps => { const most = Math.max(...steps.map(h => h.gust ?? 0)); return most > Math.max(...steps.map(h => h.speed)) + 1 ? `, gusts ${speed(most)}` : ''; };
export const waterAt = beach => FLAT.includes(beach.name) ? 'flat water' : 'waves';
const FOR = {
  surf: s => {
    const wave = mean(s.steps.map(h => h.wave)), period = mean(s.steps.map(h => h.period));
    return `${num(wave, 1)} m at ${num(period)} s. ${ashore(s)}`;
  },
  swim: s => `${s.beach.lake ? `Filling until ${at12(s.steps[0].lake.to)}` : `${num(mean(s.steps.map(h => h.wave)), 1)} m waves`}. ${ashore(s)}`,
  sail: s => {
    const gust = Math.max(...s.steps.map(h => h.gust ?? 0));
    return `${windOf(s.steps)}${gust ? `, gusts ${speed(gust)}` : ''}. ${sure(mean(s.steps.map(inRange)))}% sure`;
  },
  rig: s => `${windOf(s.steps)}${gusts(s.steps)}. ${waterAt(s.beach).replace(/^./, c => c.toUpperCase())}`, // by kite, wing or windsurfer
  paddle: (s, turns) => { // the high or low tide nearest the middle of it, or off an open beach, the waves
    if (s.beach && !FLAT.includes(s.beach.name) && !s.beach.bank) return `${num(mean(s.steps.map(h => h.wave)), 1)} m waves. ${windOf(s.steps)}`;
    const mid = (s.from + s.to) / 2, turn = (turns ?? []).reduce((a, b) => !a || Math.abs(b.t - mid) < Math.abs(a.t - mid) ? b : a, null);
    return `${turn ? `${turn.high ? 'High' : 'Low'} tide ${at12(turn.t)}. ` : ''}${windOf(s.steps)}`;
  },
  bank: (s, turns) => FOR.paddle(s, turns),
  pool: s => `In the shade, ${num(mean(s.steps.map(h => h.temp)))}°`,
  walk: s => `Low tide ${at12(s.steps[0].walk.low)}`,
};
export const because = (s, turns) => FOR[s.beach?.craft ? 'rig' : s.activity](s, turns);
// The same for one moment, where the tide's height says more than its next turn. `few` keeps it to three or four words.
export function atOnce(s, day, turns, few) {
  const [h] = s.steps, gust = h.gust > h.speed + 1 ? `, gusts ${speed(h.gust)}` : '', wind = windOf(s.steps);
  if (s.rating === 'Poor') return whyNot(s, day, few);
  if (s.activity === 'sail') return few ? wind : `${wind}${gust}`;
  if (s.activity === 'pool') return h.pool.on ? because(s) : `Shade from ${at12(h.pool.from)}`;
  if (s.activity === 'bank') return few ? `Best until ${at12(h.bank.to)}` : `Tide up until ${at12(h.bank.to)}. ${wind}`;
  if (s.activity === 'walk') return `${few ? 'Until' : 'Firm sand until'} ${at12(h.walk.to)}`;
  if (few) return s.activity === 'surf' ? `${num(h.wave, 1)} m, ${wind === 'No wind' ? 'no wind' : relation(h.dir, s.beach.faces).replace('cross', 'cross-shore')}` : s.activity === 'paddle' ? wind : because(s).split('. ')[0];
  return s.activity === 'paddle' && FLAT.includes(s.beach?.name) ? `${windOf(s.steps)}${h.tide == null ? '' : `. Tide ${num(h.tide, 1)} m, ${turns?.find(e => e.t > h.t)?.high ? 'rising' : 'falling'}`}` : because(s);
}

// Why it isn't worth going, through a day or at one moment.
export const whyNot = (s, day, few) => few && s.steps.length > 1 ? reason(s, day, few).split(', ')[0] : reason(s, day, few);
function reason(s, day, few) {
  const { part, steps, activity } = s, one = steps.length === 1, blow = few ? plain : windOf;
  if (!steps.length) return few ? 'Not available' : 'No forecast right now';
  if (part === 'dark') return steps[0].t < day.first || steps[0].t > day.last ? 'Too dark' : steps[0].t < day.rise ? 'Before sunrise' : 'After sunset';
  const winds = steps.map(h => h.speed), most = Math.max(...winds), calm = Math.min(...winds), wave = mean(steps.map(h => h.wave)), craft = s.beach?.craft;
  if (part === 'storm') return 'Storms about';
  if (part === 'gust') return `Too gusty, ${few ? '' : 'up to '}${speed(Math.max(...steps.map(h => h.gust ?? 0)))} ${unit()}`;
  if (part === 'size') return wave < 1 ? `Too small, ${num(wave, 1)} m` : `Too big, ${num(wave, 1)} m`;
  if (part === 'period') return `Weak swell, ${num(mean(steps.map(h => h.period)))} s`;
  if (part === 'waves') return `Too ${wave < .5 ? 'flat' : 'rough'}, ${num(wave, 1)} m`;
  if (part === 'flat') return `Not flat, ${num(wave, 1)} m waves`;
  if (part === 'rain') return 'Too wet';
  if (craft && part === 'way') return few || most < .5 ? wayOf(meanDir(steps), s.beach.faces) : `${wayOf(meanDir(steps), s.beach.faces)}, ${windOf(steps)}`;
  if (craft && part === 'room') return craft === 'wing' ? `Too shallow to foil${one ? `, ${num(steps[0].tide, 1)} m` : ''}` : 'No sand to launch from';
  if (craft && part === 'wind' && most >= .5) { // the wind it likes, without the sailboat's top end
    const [low, high] = windFor([craft]);
    return most < low ? `Too light, ${one ? blow(steps) : `${speed(most)} ${unit()} at most`}` : calm > high ? `Too strong, ${one ? blow(steps) : `${speed(calm)} ${unit()} or more`}` : few ? 'Not for long' : 'Enough wind, but not for long';
  }
  if (part === 'wind' && activity === 'sail' && most < .5) return 'No wind';
  if (part === 'wind' && activity === 'sail') return most < SAIL_RANGE[0] + .5 ? `Too light, ${one ? blow(steps) : `${speed(most)} ${unit()} at most`}` : calm > SAIL_RANGE[1] - .5 ? `Too strong, ${one ? blow(steps) : `${speed(calm)} ${unit()} or more`}` : few ? 'Too changeable' : `Only touches ${rangeText()} briefly`;
  if (part === 'wind') return `Too windy, ${one && !few && /surf|swim/.test(activity) ? ashore(s).replace(/^./, c => c.toLowerCase()) : blow(steps)}`;
  if (part === 'shade') return one ? `Shade from ${at12(steps[0].pool.from)}` : few ? 'Not much shade' : 'Not in the shade for long';
  if (part === 'tide' && s.beach?.lake) return few ? 'Not much water' : 'Not much water coming in';
  if (/tide|fun/.test(part) && activity === 'bank') { // it's a few hours off, or not coming today
    const { t, tide, bank } = steps[0];
    return !one ? few ? 'No good high tide' : 'No good high tide by day' : tide > 1.45 ? 'Waves over the top' : bank && midnight(bank.from) === midnight(t) ? `${few ? 'Best' : 'Tide up'} from ${at12(bank.from)}` : `Tide too low${few ? '' : `, ${num(tide, 1)} m`}`;
  }
  if (part === 'tide' && activity === 'walk') { // the firm sand is a few hours off, or gone for the day
    const { t, walk } = steps[0], soon = one && walk && midnight(walk.from) === midnight(t);
    return soon ? `${few ? 'From' : 'Firm sand from'} ${at12(walk.from)}` : one ? few ? 'High tide' : 'High tide, soft sand' : few ? 'No low tide' : 'No low tide by day';
  }
  if (part === 'warm') return `Sand too hot${few ? '' : `, ${num(Math.max(...steps.map(h => h.temp)))}°`}`;
  if (part === 'tide') return one ? `Tide too low, ${num(steps[0].tide, 1)} m` : few ? 'Tide too low' : 'Calm only at low tide';
  if (part === 'cold') return 'Too cold';
  if (part === 'swell') return `${compass(meanDir(steps, 'waveDir'))} swell misses ${one || few ? 'it' : 'the beaches'}`;
  return 'Not worth the trip';
}

/* ---------- The rain radar ---------- */
// What the radar says is coming, from expect() in rain.js: a few words for beside the clock, only when there's rain, and a sentence for the card.
// `t` is when its newest picture was taken.
const OLD = 25 * 60; // too long ago to say what's happening now
export function rainWords(e, t, now) {
  if (!e || now - t > OLD) return { short: '', long: e ? `Last picture ${at12(t)}.` : '' };
  const at = min => { const s = t + min * 60; return s < now + 300 ? null : at12(Math.round(s / 300) * 300); }, away = o => `${Math.round(o.km / 5) * 5 || 5} km ${compass(o.way)}`;
  if (e.here) {
    if (e.to == null) return { short: 'Raining', long: e.go ? 'Raining here now, and for a while yet.' : 'Raining here now.' };
    return at(e.to) ? { short: `Rain until about ${at(e.to)}`, long: `Raining here now, until about ${at(e.to)}.` } : { short: 'Rain nearly over', long: 'Raining here now, but nearly over.' };
  }
  if (e.from != null) {
    const when = at(e.from) ? `about ${at(e.from)}` : 'any minute', rain = e.sure ? 'Rain' : 'Might rain', until = e.sure && e.to != null && at(e.to);
    return { short: `${rain} ${when}`, long: `${rain} here ${when}${until ? `, until about ${until}` : ''}.` };
  }
  const { x = 0, y = 0 } = e.go ?? {}, fast = Math.hypot(x, y) > 1.5; // dots each ten minutes: 5 km/h
  return { short: '', long: !e.near ? 'No rain within 100 km.' : e.later ? `Rain ${away(e.later)}, coming this way.` : `Nearest rain ${away(e.near)}${!e.go ? '' : fast ? `, heading ${compass(bearing(x, y))}` : ', hardly moving'}.` };
}
