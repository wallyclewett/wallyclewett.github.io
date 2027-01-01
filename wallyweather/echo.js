// The rain radar card's helper: it fetches each picture, reads it, tidies it, and works out which way every part of the rain is going.
// It runs off to the side, because each one takes a moment and the page would stutter. Where a browser can't do that, the page runs it itself.
import { read, tidy, patches, nearest, WIDE, STEP } from './rain.js';
import { flow } from './flow.js';

// A patch that never moves, on the wider pictures: where the MacIntyre wind farm turns, 50 km south-west of Warwick. Here in dots from the top left, and how far round it.
const FARM = [119, 414, 16], { hypot, floor } = Math;
const SPECK = 12, SEED = 5; // dots. On a wider picture each one covers four times as much, so there a patch needs less near it ten minutes before. Any fewer dots in the patch itself would let in planes and ships
const kept = new Map(); // by address: each picture's dots as they came, and by name once they're tidied

async function fetched(url) { // twice at most, and never long enough for one bad picture to hold up the rest
  for (let go = 1; ; go++) try { const r = await fetch(url, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.blob(); } catch (e) { if (go > 1) throw e; }
}
export async function dots(url) {
  const pic = await createImageBitmap(await fetched(url), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = globalThis.OffscreenCanvas ? new OffscreenCanvas(WIDE, WIDE) : Object.assign(document.createElement('canvas'), { width: WIDE, height: WIDE });
  const pen = c.getContext('2d', { willReadFrequently: true }); pen.drawImage(pic, 0, 0, WIDE, WIDE); pic.close();
  return read(pen.getImageData(0, 0, WIDE, WIDE).data);
}
const once = (key, make) => { if (!kept.has(key)) { const p = make(); kept.set(key, p); p.catch(() => kept.delete(key)); } return kept.get(key); };
function still(d) { // takes the wind farm out, unless there's rain over it
  const [x, y, far] = FARM; for (const p of patches(d)) if (p.every(i => hypot(i % WIDE - x, floor(i / WIDE) - y) < far)) for (const i of p) d[i] = 0;
  return d;
}

export const JOBS = {
  // One picture, tidied up with the help of the one before it. `name` is which set it's from and when it was taken.
  async picture(name, url, before, wide) {
    const raw = u => once(u, async () => wide ? still(await dots(u)) : dots(u));
    const d = await once(name, async () => { const [a, b] = await Promise.all([raw(url), before && raw(before).catch(() => null)]); return wide ? tidy(a, b, SPECK, SEED) : tidy(a, b); });
    let wet = 0; for (const v of d) if (v) wet++;
    return { d: d.slice(), wet, near: wide && wet ? nearest(d, [WIDE / 2, WIDE / 2]) : null };
  },
  // The arrows from one picture to the next, given the names of each pair that has a say.
  async arrows(pairs) {
    const all = (await Promise.all(pairs.map(async p => { const [a, b] = await Promise.all([kept.get(p.a), kept.get(p.b)]); return a && b && { a, b, much: p.much }; }))).filter(Boolean);
    return all.length ? flow(all) : null;
  },
  async clear() { kept.clear(); },
};
if (!globalThis.document) onmessage = async ({ data: [id, job, ...given] }) => {
  try { const out = await JOBS[job](...given); postMessage([id, out], [out?.d, out?.x, out?.y].filter(Boolean).map(a => a.buffer)); } catch (e) { postMessage([id, null, `${e?.message ?? e}`]); }
};
