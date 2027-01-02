// Is Currimundi Lake open to the sea? Sand closes its mouth now and then, for weeks at a time, until big rain breaks through or the council digs it out.
// Nobody publishes which it is, but the Sentinel-2 satellites photograph it about every second day, at 10 am, and anyone can read their pictures.
// This finds the newest clear one and looks for the way out: water from the lake to the sea is open, and a bar of sand right across is closed.
// Checked by eye on all 69 clear pictures from 2026, in which it closed five times. 66 were right and three were too close to call. They came five days apart on average, and 17 at most.
import { get } from './data.js';

const STORE = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/', PASSES = 'sentinel-s2-l2a-cogs/56/J/NR/'; // our 110 km square of the map
const ROW = 6030, COLUMN = 1356, SIDE = 44;  // the mouth, in the square's 10 m dots, and how many of them to look at each way
const LAKE = [8, 24, 2, 20], SAND = [0, SIDE, 24, 36], SEA = 32; // in those, the rows and columns with the lake and with the beach, and the first column that's out past it
const OPEN = .57, SHUT = .78, CLOUDY = .35;
const { min, max, floor, ceil } = Math;

// What's known to begin with.
export const SEEN = { open: true, seen: Date.UTC(2026, 11, 26, 0, 4) / 1000, pass: '2026/12/S2A_56JNR_20261226_0_L2A/', tried: [] };

/* ---------- Reading a picture ---------- */
// The files are far too big to fetch whole, but they're made of tiles, and an index at the front says where each one is. So this takes the index, then the one tile with the mouth in it.
const PATIENT = 9e4, part = (url, from, to, read) => get(url, read, 2, { headers: { range: `bytes=${from}-${to}` }, signal: AbortSignal.timeout(PATIENT) });
async function dots(url, scale, { high = SIDE / scale, wide = high, top = ROW / scale - high / 2, left = COLUMN / scale - wide / 2, bands = 1 } = {}) { // `scale` is how many 10 m dots make one of this picture's, and `bands` how many numbers each has
  const v = new DataView(await part(url, 0, 4095, res => res.arrayBuffer())), tags = {}, u16 = i => v.getUint16(i, true), u32 = i => v.getUint32(i, true);
  if (u32(0) !== 0x2a4949) throw new Error('not a picture this can read');
  for (let p = u32(4) + 2, n = u16(p - 2); n--; p += 12) tags[u16(p)] = p + 2;
  const tag = (name, i = 0) => { const p = tags[name], wide = u16(p) === 4 ? 4 : 2, from = u32(p + 2) * wide > 4 ? u32(p + 6) : p + 6; return (wide === 4 ? u32 : u16)(from + i * wide); };
  const tile = tag(322), k = floor(top / tile) * ceil(tag(256) / tile) + floor(left / tile), at = tag(324, k);
  const flat = await part(url, at, at + tag(325, k) - 1, res => new Response(res.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const raw = tag(258) === 16 ? new Uint16Array(flat) : new Uint8Array(flat), out = new raw.constructor(high * wide * bands), edge = left % tile;
  for (let r = 0; r < high; r++) for (let b = 0; b < bands; b++) for (let c = 0, i = (top % tile + r) * tile * bands + b, sum = 0; c < edge + wide; c++) { sum += raw[i + c * bands]; if (c >= edge) out[(r * wide + c - edge) * bands + b] = sum; } // each dot is kept as the step from the one before it
  return out;
}

/* ---------- Open or closed ---------- */
const among = (list, share) => { const s = [...list].sort((a, b) => a - b), i = (s.length - 1) * share, k = floor(i); return s[k] + ((s[k + 1] ?? s[k]) - s[k]) * (i - k); };
const patch = (d, [r0, r1, c0, c1]) => d.filter((_, i) => { const r = floor(i / SIDE), c = i % SIDE; return r >= r0 && r < r1 && c >= c0 && c < c1; });
// In near infrared, water is dark and sand is bright. Start from the darkest water in the lake and take the darkest way out to sea. The brightest dot you can't avoid
// is the answer: 0 is as dark as the lake, so there's water all the way, and 1 is as bright as the beach.
export function bar(d) {
  const lake = patch(d, LAKE), dark = lake.indexOf(min(...lake)), wide = LAKE[3] - LAKE[2], start = (LAKE[0] + floor(dark / wide)) * SIDE + LAKE[2] + dark % wide;
  const best = new Float64Array(d.length).fill(Infinity), next = [start]; best[start] = d[start];
  while (next.length) {
    const i = next.pop(), r = floor(i / SIDE), c = i % SIDE;
    for (let y = max(r - 1, 0); y <= min(r + 1, SIDE - 1); y++) for (let x = max(c - 1, 0); x <= min(c + 1, SIDE - 1); x++) { const j = y * SIDE + x, most = max(best[i], d[j]); if (most < best[j]) { best[j] = most; next.push(j); } }
  }
  const water = among(lake, .05), sand = among(patch(d, SAND), .8);
  return (min(...best.filter((_, i) => i % SIDE === SEA)) - water) / (sand - water);
}
// How one pass answers: true for open, false for closed, and null if cloud's in the way, it's half out of the picture, or it's too close to call.
export async function look(pass) {
  const sky = await dots(`${STORE}${PASSES}${pass}SCL.tif`, 2), share = (...kinds) => sky.filter(k => kinds.includes(k)).length / sky.length; // what each dot is: 0 is no picture, 3 a cloud's shadow, and 8 to 10 cloud
  if (share(0) > .03 || share(3, 8, 9, 10) > CLOUDY) return null;
  const x = bar(await dots(`${STORE}${PASSES}${pass}B08.tif`, 1));
  return x < OPEN ? true : x > SHUT ? false : null;
}

// Every pass in a month, as { name, t }. They're named for the day, and it goes over at about 10 am.
const list = month => get(`${STORE}?list-type=2&prefix=${PASSES}${month}/&delimiter=/`, async res => [...(await res.text()).matchAll(/<Prefix>[^<]*?\/(\d+\/\d+\/S2\w_\w+?_(\d{4})(\d\d)(\d\d)_\w+\/)<\/Prefix>/g)].map(([, name, y, m, d]) => ({ name, t: Date.UTC(y, m - 1, d, 0, 4) / 1000 })));
// The newest answer, as { open, seen, pass, tried }: when it was last seen clearly and in which pass, and the passes since then that didn't say. `last` is the answer so far.
export async function loadMouth(last = SEEN, now = Date.now() / 1000) {
  const d = new Date(now * 1000), start = back => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back)), months = [0, 1].slice(0, last.seen < start(0) / 1000 ? 2 : 1).map(back => `${start(back).getUTCFullYear()}/${start(back).getUTCMonth() + 1}`); // this month, and the last if it hasn't been seen since
  const passes = (await Promise.all(months.map(list))).flat().filter(p => p.t > last.seen && !last.tried.includes(p.name)).sort((a, b) => b.t - a.t), tried = [];
  for (const { name, t } of passes) {
    let open; try { open = await look(name); } catch (e) { if (/40[34]/.test(e.message)) continue; throw e; } // its files are still on their way
    if (open != null) return { open, seen: t, pass: name, tried: [...last.tried, ...tried].filter(p => passes.find(q => q.name === p)?.t > t) };
    tried.push(name);
  }
  return { ...last, tried: [...last.tried, ...tried].slice(-40) };
}

// The lake from space for its own card: 1.2 km across, as red, green and blue, a little brighter than it comes. It's the one tile again, about 2.5 MB, so it's only for when somebody looks.
export const VIEW = { top: ROW - 30, left: COLUMN - 66, high: 60, wide: 120, bands: 3 };
export const colours = async pass => (await dots(`${STORE}${PASSES}${pass}TCI.tif`, 1, VIEW)).map(v => min(255, (v / 255) ** .85 * 286));
