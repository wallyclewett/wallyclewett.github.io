// Why one beach beats the rest for a surf, what keeps it from more stars, and how the others are going.
// It all comes from the parts of their scores, by spread() in rules.js, so the words can't disagree with the stars.
import { relation, spotsFor, LIKES, FLAT } from './rules.js';
import { MANY } from './stars.js';
import { meanDir } from './local.js';
import { there } from './thirds.js';
import { HOUR, speed, units } from './format.js';

const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']; export const from = way => WAYS[Math.round(way / 45) % 8].replace('-', '-\u2060'); // kept on one line
const mean = l => l.reduce((a, b) => a + b, 0) / l.length, cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const list = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`, NUMBER = ['no stars', 'one star', 'two stars'];
// What the steps come to. `wind` and `swell` are where they're from, and `at` is the wind at any beach and what it does there.
const gist = steps => ({ speed: mean(steps.map(h => h.speed)), wind: meanDir(steps), swell: meanDir(steps, 'waveDir'), wave: mean(steps.map(h => h.wave)),
  at: b => { const l = steps.map(h => there(h, b)); return { speed: mean(l.map(h => h.speed)), way: relation(meanDir(l), b.faces) }; } });
const FELT = 1.5; // knots: less of a difference than that isn't worth a word
// How far ahead one beach's part is of another's. They multiply, so it goes by the ratio.
const gap = (a, b, k) => Math.log(Math.max(a.parts[k], .02) / Math.max(b.parts[k], .02));
const small = g => g.wave < 1;

// What puts the best beach ahead: two things at most, the biggest first, and only what makes a difference.
const EDGE = ['wind', 'swell', 'size', 'tide'], CLEAR = .06;
const leads = ([best, ...rest]) => {
  const by = Object.fromEntries(EDGE.map(k => [k, rest.length ? mean(rest.map(s => gap(best, s, k))) : 0]));
  return EDGE.filter(k => by[k] >= CLEAR).sort((a, b) => by[b] - by[a]).slice(0, 2);
};
function ahead(ks, [best, ...rest], g) {
  if (!ks.length) return rest.length && rest.filter(s => s.rating === best.rating).length >= rest.length / 2 ? 'most beaches are about the same' : '';
  const way = b => g.at(b).way, mine = way(best.beach), less = rest.length && mean(rest.map(s => g.at(s.beach).speed)) - g.at(best.beach).speed >= FELT && rest.filter(s => way(s.beach) === mine).length >= rest.length / 2, tops = k => rest.every(s => s.parts[k] <= best.parts[k] + .01);
  const alone = spotsFor('surf').every(b => b.name === best.beach.name || way(b) !== mine); // "only" counts the beaches that are switched off too
  const say = {
    wind: () => { const w = `${from(g.wind)}erly`; return mine === 'offshore' ? alone ? `the only beach with the ${w} offshore` : `the ${w}’s offshore here` : alone && mine === 'cross' ? `the only beach where the ${w} isn’t onshore` : less ? 'there’s less wind here' : `the ${w} does ${tops('wind') ? 'the least' : 'less'} harm here`; },
    swell: () => { const s = from(g.swell); return best.parts.swell > .95 ? `the ${s} swell comes straight in` : `more of the ${s} swell gets in`; },
    size: () => small(g) ? `it gets more size than ${tops('size') ? 'the rest' : 'most'}` : 'it takes the edge off a big swell',
    tide: () => 'the tide suits it',
  };
  return ks.map(k => say[k]()).join(', and ');
}

// What keeps the best beach from more stars.
const SPOILS = { size: g => small(g) ? 'small waves' : 'big waves', period: () => 'weak waves', wind: (g, b) => `${speed(g.at(b).speed)}\u00a0${units.knots ? 'knots' : 'km/h'} of wind`, swell: () => 'the angle of the swell', rain: () => 'rain' };
function held(best, g, n) {
  const by = Object.keys(SPOILS).sort((a, b) => best.parts[a] - best.parts[b]), few = by.filter(k => best.parts[k] < .9).slice(0, 2), ks = few.length ? few : by.slice(0, 1);
  const both = ks.length > 1 && ks.includes('size') && ks.includes('period'), what = both ? small(g) ? 'small, weak waves' : 'big waves close together' : list(ks.map(k => SPOILS[k](g, best.beach)));
  return `${cap(what)} ${ks.length > 1 || /waves$/.test(what) ? 'keep' : 'keeps'} it to ${NUMBER[n]}`;
}

// A sentence or two about the first of `all`, which is the beach that was picked. `brief` is only what puts it ahead.
export function why(all, steps, brief) {
  const [best] = all, g = gist(steps), n = MANY[best.rating], ks = leads(all), lead = cap(ahead(ks, all, g));
  if (brief || !n) return lead && `${lead}.`;
  const full = k => best.parts[k] >= .97, push = full('period'), good = full('size') && !(ks.includes('size') && small(g)) ? `The waves are a good size${push ? ', with plenty of push' : ''}` : push ? 'Plenty of push in the waves' : lead ? '' : 'Everything lines up';
  return [lead, n < 3 ? held(best, g, n) : good].filter(Boolean).map(s => `${s}.`).join(' ');
}

// Why another beach comes behind: in a few words, and then when that goes for most of a few beaches.
const FAR = ['A long walk or paddle', 'Mostly a long walk or paddle'];
const ALONE = { onshore: ['Onshore', 'Mostly onshore'], cross: ['Cross-shore', 'Mostly cross-shore'], offshore: ['Offshore', 'Mostly offshore'] };
const WORSE = { onshore: ['More onshore', 'Mostly more onshore'], cross: ['Closer to onshore', 'Mostly closer to onshore'], offshore: ['Less offshore', 'Mostly less offshore'] };
function behind(s, best, g) {
  const k = [...EDGE, 'reach'].reduce((a, b) => gap(best, s, b) > gap(best, s, a) ? b : a), { way, speed: blows } = g.at(s.beach), ours = g.at(best.beach);
  if (gap(best, s, k) < .05) return s.rating === best.rating ? ['Much the same', 'Much the same'] : ['Only just behind', 'Mostly just behind'];
  if (k === 'wind') return way !== ours.way ? ALONE[way] : blows - ours.speed >= FELT ? ['Windier', 'Mostly windier'] : WORSE[way];
  if (k === 'swell') return s.parts.swell < .6 ? ['Misses most of the swell', 'Most of the swell misses'] : ['Swell comes at an angle', 'Swell mostly at an angle'];
  if (k === 'size') return small(g) ? ['Smaller waves', 'Mostly smaller waves'] : ['Bigger, rougher waves', 'Mostly bigger, rougher waves'];
  if (k === 'reach') return FAR;
  const likes = LIKES[s.beach.name]; return Array(2).fill(likes[0][1] < likes.at(-1)[1] ? 'Better with more tide' : 'Better with less tide');
}

// The other beaches, best first, as { name, rating, reason, names }, `names` being each beach's own. Neighbours with the same stars share a line, and so do all that have none. If that's still too many, or they're all
// going the same, so do any with the same stars for the same reason.
const NEAR = [['Wurtulla Beach', 'Currimundi Beach'], ['Dicky Beach', 'Ballinger Beach'], ['Moffat Beach'], ['Kings Beach'], ['Happy Valley', 'Bribie Island North', 'Bribie Island South']], LINES = 4, LONG = 30;
const called = names => { // "Dicky and Ballinger", "Happy Valley and Bribie"
  const both = ['North', 'South'].every(n => names.includes(`Bribie Island ${n}`));
  return list(NEAR.flat().filter(n => names.includes(n) && !(both && n.endsWith('South'))).map(n => n.replace(both ? ' Island North' : ' Island', '').replace(' Beach', '')));
};
const most = reasons => { // what goes for the most of them, and whether that's all. A long way isn't why, if there's anything else
  const count = {}, l = reasons.filter(r => r !== FAR), from = l.length ? l : reasons; for (const [r] of from) count[r] = (count[r] ?? 0) + 1;
  return from.reduce((a, b) => count[b[0]] > count[a[0]] ? b : a)[+(Object.keys(count).length > 1)];
};
export function others([best, ...rest], steps) {
  const g = gist(steps), lines = [], groups = [];
  for (const s of rest) {
    const reason = behind(s, best, g), near = NEAR.find(l => l.includes(s.beach.name)), mate = lines.find(l => l.rating === s.rating && near.includes(l.names[0]));
    if (mate) { mate.names.push(s.beach.name); mate.reasons.push(reason); } else lines.push({ names: [s.beach.name], rating: s.rating, reasons: [reason] });
  }
  const like = l => l.rating + most(l.reasons), fold = lines.length > LINES || lines.every(l => like(l) === like(lines[0]));
  for (const l of lines) {
    const same = groups.find(([o]) => o.rating === l.rating && (!MANY[l.rating] || fold && like(o) === like(l)));
    if (same) same.push(l); else groups.push([l]);
  }
  return groups.flatMap(ls => {
    const names = ls.flatMap(l => l.names), rating = ls[0].rating, short = called(names), line = (name, l) => ({ name, rating, reason: most(l.flatMap(o => o.reasons)), names: l.flatMap(o => o.names) });
    if (ls.length > 1 && (names.length === rest.length || !MANY[rating])) return line('Everywhere else', ls);
    if (ls.length < 2 || short.length <= LONG) return line(short, ls);
    return names.length > rest.length / 2 ? line('Most others', ls) : ls.map(l => line(called(l.names), [l]));
  });
}

// Where else it's good for a stand-up paddle right now, best first, as others() has it. Any with the same stars for the same reason share a line.
export function flats([best, ...rest], steps) {
  const g = gist(steps), lines = [], short = n => n === 'Golden Beach' ? n : n.replace(' Beach', '');
  for (const s of rest.filter(s => MANY[s.rating])) {
    const k = ['flat', 'wind', 'tide'].reduce((a, b) => gap(best, s, b) > gap(best, s, a) ? b : a), { way, speed: blows } = g.at(s.beach), sea = !FLAT.includes(s.beach.name);
    const reason = sea && way === 'offshore' && blows >= 4 ? 'Offshore, so stay close in' : gap(best, s, k) < .05 ? 'Much the same' : k === 'flat' ? 'Small waves' : k === 'tide' ? 'Better with more tide' : way === 'offshore' ? 'Into the wind on the way back' : best.beach.lake ? 'Less sheltered' : 'A bit windier';
    const mate = lines.find(l => l.rating === s.rating && l.reason === reason); if (mate) mate.names.push(s.beach.name); else lines.push({ names: [s.beach.name], rating: s.rating, reason });
  }
  return lines.map(({ names, ...l }) => ({ name: names.length > 2 && names.length === rest.length ? 'Everywhere else' : names.length > 4 ? 'Most others' : names.length > 1 ? list(names.map(short)) : names[0], names, ...l }));
}

// What the tide's doing at the surf beaches, from the `ocean` side's in tide.js. It's good to about half an hour.
export function tideAt(ocean, now) {
  const i = ocean?.turns.findIndex(e => e.t > now), last = ocean?.turns[i - 1], next = ocean?.turns[i]; if (!last || !next) return '';
  const turn = [last, next].find(e => Math.abs(e.t - now) < HOUR / 3), up = (ocean.at(now) - Math.min(last.h, next.h)) / Math.abs(next.h - last.h);
  return turn ? `${turn.high ? 'High' : 'Low'} tide about now` : `${up < .3 ? 'Low' : up > .7 ? 'High' : 'Mid'} tide, ${next.high ? 'rising' : 'falling'}`;
}
