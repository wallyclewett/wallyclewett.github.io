// Where to launch a kite, a wing or a windsurfer: the best place for flat water and the best for waves, each with why it suits the wind and what to watch for. Only the words and the sums are here. The Sail card draws them.
import { offOf, spotsFor, spread, wayOf, FLAT } from './rules.js';
import { there } from './thirds.js';
import { meanDir } from './local.js';
import { waterAt, whyNot } from './words.js';
import { at12, num } from './format.js';
import { MANY } from './stars.js';

const flat = b => FLAT.includes(b.name), mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
const SHALLOW = .6, FULL = 1.2; // metres of tide, from `room` in rules.js: a foil's score is down to .85 at the first, and a kite's to .9 at the second
const COSTS = .85, GUSTY = .9, ROCKY = .9, ROUGH = .9, SANDY = .95; // a part of the score under these is worth a warning
// Which way the wind comes at Golden Beach. The gap to the sea is to the east and south-east, and the Passage runs north and south from there.
const passage = dir => dir == null ? 'land' : dir < 50 || dir >= 320 ? 'down' : dir <= 170 ? 'sea' : dir <= 230 ? 'up' : 'land';

/* ---------- Which two ---------- */
// The session's own beach first, with its own stars, then the best for the other kind of water over the same half hours. With the stars equal, that's the first of its kind in the rules' list, as it is for the session.
// `steps` is the time it's for, and `rest` the whole of the session, for its tide. Each has its `beach`, `rating`, `parts` and `steps`, with the wind it gets there.
export function picks(m, craft, { beach, rating, to }, steps, rest = steps) {
  const all = spread('sail', steps, m.beaches, [craft]), order = spotsFor('sail', m.beaches, [craft]), of = name => all.find(q => q.beach.name === name), from = steps[0].t, tide = { turns: m.tide?.turns ?? [], levels: rest.filter(h => h.tide != null), from, to };
  const make = q => ({ ...q, craft, tide, kind: flat(q.beach) ? 'flat water' : 'waves', steps: steps.map(h => there(h, q.beach)) });
  const other = order.map(b => of(b.name)).filter(q => flat(q.beach) !== flat(beach)).reduce((a, b) => !a || MANY[b.rating] > MANY[a.rating] ? b : a, null);
  return [{ ...of(beach.name), rating }, other].filter(Boolean).map(make);
}
// Why there's nowhere for the other kind: the nearest thing to it, and the part of its score that's lowest. "Dicky Beach: straight onshore, 14 to 15 kn E".
export const nowhere = ({ beach, parts, steps }) => `${beach.name}: ${whyNot({ activity: 'sail', beach, steps, part: Object.keys(parts).reduce((a, b) => parts[b] < parts[a] ? b : a) }).replace(/^./, c => c.toLowerCase())}`;

/* ---------- Why there ---------- */
const IN_PASSAGE = {
  sea: 'the wind comes straight off the sea through the gap, with no trees in the way', down: 'the wind blows down the Passage, over a kilometre or more of flat water',
  up: 'the wind blows up the Passage, over flat water', land: 'Bribie Island keeps the swell out, whatever the sea’s doing',
};
// At a beach with waves, by how far round the wind is from straight on. Only what's good about it: outside these it's something to watch for.
const ONTO = 20, OFF = 100, BLOWS = [[ONTO, ''], [70, 'the wind’s partly onshore, so it brings you back in'], [OFF, 'the wind blows along the beach, so you ride straight out and back'], [181, '']];
const FROM = ['a northerly', 'a north-easterly', 'an easterly', 'a south-easterly', 'a southerly', 'a south-westerly', 'a westerly', 'a north-westerly'], SWELL = .6; // metres, enough to ride in on
export function why({ beach, steps }) {
  const dir = meanDir(steps); if (flat(beach)) return `Why: ${IN_PASSAGE[passage(dir)]}.`;
  const wave = mean(steps.map(h => h.wave).filter(v => v != null)), from = meanDir(steps, 'waveDir'), blows = dir == null ? '' : BLOWS.find(([most]) => offOf(dir, beach.faces) < most)[1];
  const swell = wave == null ? '' : wave >= SWELL ? `there’s ${from == null ? 'a' : FROM[Math.round(from / 45) % 8]} swell to ride in` : blows && 'the waves are small'; // small waves are no reason on their own
  return `Why: ${[blows, swell].filter(Boolean).join(', and ') || 'it’s the best of the wave beaches in this wind'}.`;
}

/* ---------- What to watch for ---------- */
const STANDING = { 'Moffat Beach': 'rocks around the headland, and no lifeguards', 'Dicky Beach': 'swimmers between the flags, all year' }, SEASON = 'swimmers between the flags in season';
const onto = ({ beach, steps }) => offOf(meanDir(steps) ?? beach.faces, beach.faces) < 65, // what costs a launch its stars for the angle is under 30 or over 100, so this is halfway, for a wind that swings
  OUT = 'the wind’s partly offshore, so it carries you out', SAND = 'not much sand to launch from around high tide';
// The tide in the Passage, if it runs out while you're on the water.
function ebb({ craft, tide: { turns, levels, from, to } }) {
  const turn = turns.find(e => e.t > from); if (!turn || turn.high && turn.t >= to) return '';
  const low = craft === 'wing' ? levels.filter(h => h.tide < SHALLOW) : [], gets = ', and it gets shallow for a foil', out = 'out to sea through the gap';
  if (!turn.high) return `the tide’s running ${out} until low tide, ${at12(turn.t)}${low.length ? gets : ''}`;
  const after = low.some(h => h.t > turn.t); return low.length && !after ? `it’s shallow for a foil at first, then the tide turns at ${at12(turn.t)} and runs ${out}` : `the tide turns at ${at12(turn.t)}, then runs ${out}${after ? gets : ''}`;
}
const PASSAGE = q => ebb(q) || (q.craft === 'wing' && q.tide.levels.some(h => h.tide < SHALLOW) ? 'shallow for a foil until the tide fills in'
  : q.parts.way < COSTS ? onto(q) ? 'it’s blowing straight onto the beach, so it’s slow to get out' : OUT
  : q.craft === 'kite' && q.tide.levels.some(h => h.tide >= FULL) ? SAND : 'boats in the channel, and sandbanks that shift');
// The angle goes by the same bands as the map's words, so the two always agree.
function OPEN(q) {
  const dir = meanDir(q.steps), off = dir == null ? ONTO : offOf(dir, q.beach.faces);
  return off < ONTO ? 'it’s blowing straight onto the beach, so it’s hard to get off the sand' : off >= OFF ? OUT
  : q.parts.rocks < ROCKY ? 'the wind carries you towards the headland’s rocks'
  : q.parts.lee < GUSTY ? `gusty close in, with ${q.beach.name === 'Moffat Beach' ? 'the headland' : 'land'} upwind`
  : q.parts.waves < ROUGH ? `${num(mean(q.steps.map(h => h.wave).filter(v => v != null)), 1)}\u00a0m waves to get out through`
  : q.craft === 'kite' && q.parts.room < SANDY ? SAND : STANDING[q.beach.name] ?? SEASON;
}
const warns = q => (flat(q.beach) ? PASSAGE : OPEN)(q);
export const watch = q => `Watch: ${warns(q)}.`, sandy = q => warns(q) === SAND; // `sandy` when it's the sand that's short

/* ---------- On the map ---------- */
// "Off the sea, flat water", or "Along the beach, waves".
const COMES = { sea: 'Off the sea', down: 'Down the Passage', up: 'Up the Passage', land: 'Off the land' };
export const arrives = (beach, dir) => dir == null ? waterAt(beach).replace(/^./, c => c.toUpperCase()) : `${flat(beach) ? COMES[passage(dir)] : wayOf(dir, beach.faces)}, ${waterAt(beach)}`;
