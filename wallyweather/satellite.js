// Finds the clouds in each picture from the Himawari-9 weather satellite. Runs off to the side for clouds.js, so the page never stutters.
// By day this uses what the satellite sees, 1 km to a dot. At night it uses the heat, 2 km to a dot, where cold cloud tops stand out
// against warm land and sea, though very low cloud can hide.
import { sunHeight } from './model.js';
import { COAST, CELL, NX, NY, COARSE, EVERY, PX, PY, TILE } from './coast.js';

const HOST = 'https://noaa-himawari9.s3.amazonaws.com/', ROOT = 'AHI-L2-FLDK-ISatSS/'; // piece 71 of the 88 that make up each picture
const EYES = { // how many dots across, then where the first one looks and how far apart they are, in millionths of a radian
  light: { name: 'OR_HFD-010-B11-M1C02-T071', wide: 1100, left: 30724.4, top: 61462.8, dot: 27.944 },
  heat: { name: 'OR_HFD-020-B12-M1C13-T071', wide: 550, left: 30710.5, top: 61448.8, dot: 55.888 },
};
const N = NX * NY, SCAN = 420; // seconds the satellite takes to work its way down to us
const { min, max, floor, round, sin, cos, tan, atan, asin, sqrt, hypot, exp, PI } = Math, RAD = PI / 180;
const ease = (a, b, v) => { const u = min(max((v - a) / (b - a), 0), 1); return u * u * (3 - 2 * u); };

/* ---------- Reading a picture ---------- */
// The direction to each cell of our map, in millionths of a radian across and down, seen from 35,786 km above 140.7 degrees east.
// High cloud looks up to 8 km further from the satellite than it is, which this leaves alone.
let way;
function look() {
  const at = new Float32Array(N * 2), a = 6378137, b = 6356752.31414, H = 35785863 + a, e2 = 1 - (b / a) ** 2;
  for (let j = 0, i = 0; j < NY; j++) for (let k = 0; k < NX; k++, i++) {
    const lat = -26.81 - (COAST.north + (j + .5) * CELL) / 110800, lon = 153.13 + (COAST.west + (k + .5) * CELL) / (cos(26.81 * RAD) * 111320);
    const c = atan((b / a) ** 2 * tan(lat * RAD)), l = (lon - 140.7) * RAD, r = b / sqrt(1 - e2 * cos(c) ** 2);
    const x = H - r * cos(c) * cos(l), y = -r * cos(c) * sin(l), z = r * sin(c);
    at[i * 2] = asin(-y / sqrt(x * x + y * y + z * z)) * 1e6; at[i * 2 + 1] = -atan(z / x) * 1e6;
  }
  return at;
}
// The file is a scientific format with one packed block inside. Its index, marked TREE, says where the block starts and how long it is.
async function unpack(file, wide) {
  const b = new DataView(file), end = min(b.byteLength - 64, 3e5), n = wide * wide;
  for (let i = 0; i < end; i++) if (b.getUint32(i) === 0x54524545 && b.getUint8(i + 4) === 1) {
    const from = Number(b.getBigUint64(i + 56, true)), block = new Blob([new Uint8Array(file, from, b.getUint32(i + 24, true))]);
    const raw = new Uint8Array(await new Response(block.stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), out = new Int16Array(n);
    if (raw.length !== 2 * n) break;
    for (let k = 0; k < n; k++) out[k] = raw[k] | raw[k + n] << 8; // all the low bytes come first, then all the high ones
    return out;
  }
  throw new Error('not the picture we know');
}
// Onto our map, with a curve through the four nearest dots each way, which keeps edges crisp.
function project(dots, { wide, left, top, dot }) {
  const out = new Float32Array(N), w = f => [((2 - f) * f - 1) * f / 2, ((3 * f - 5) * f * f + 2) / 2, ((4 - 3 * f) * f + 1) * f / 2, (f - 1) * f * f / 2];
  way ??= look();
  for (let i = 0; i < N; i++) {
    const x = min(max((way[i * 2] - left) / dot, 1), wide - 2.01), y = min(max((way[i * 2 + 1] - top) / dot, 1), wide - 2.01), k = floor(x), j = floor(y), u = w(x - k), v = w(y - j);
    let s = 0;
    for (let q = 0; q < 4; q++) { const r = (j + q - 1) * wide + k - 1; s += v[q] * (u[0] * dots[r] + u[1] * dots[r + 1] + u[2] * dots[r + 2] + u[3] * dots[r + 3]); }
    out[i] = s;
  }
  return out;
}
async function ask(path) {
  const r = await fetch(HOST + path, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r;
}
async function read(t) { // null if it isn't there: too soon, or one of the two a day the satellite skips
  const [day, time] = new Date(t * 1000).toISOString().split('T'), folder = `${ROOT}${day.replaceAll('-', '/')}/${time.slice(0, 2)}${time.slice(3, 5)}/`;
  const sun = ease(4, 10, sunHeight(t + SCAN)), out = { t, sun };
  await Promise.all([sun > 0 && 'light', sun < 1 && 'heat'].filter(Boolean).map(async eye => {
    const key = (await (await ask(`?list-type=2&prefix=${folder}${EYES[eye].name}`)).text()).match(/<Key>([^<]+)/)?.[1];
    if (key) out[eye] = project(await unpack(await (await ask(key)).arrayBuffer(), EYES[eye].wide), EYES[eye]);
  }));
  return sun > 0 && !out.light || sun < 1 && !out.heat ? null : out;
}

/* ---------- Telling cloud from ground ---------- */
// What bare land looks like nearby: judged from the clearest dots in each patch, `share` of the way through them, and kept between limits.
const BLOCK = 40, BX = Math.ceil(NX / BLOCK), BY = Math.ceil(NY / BLOCK);
function bare(dots, land, share, low, high, usual) {
  const found = new Float32Array(BX * BY).fill(NaN);
  for (let y = 0; y < BY; y++) for (let x = 0; x < BX; x++) {
    const l = [];
    for (let j = y * BLOCK; j < min((y + 1) * BLOCK, NY); j += 2) for (let k = x * BLOCK; k < min((x + 1) * BLOCK, NX); k += 2) if (land[j * NX + k] > .95) l.push(dots[j * NX + k]);
    if (l.length > 30) found[y * BX + x] = min(max(l.sort((a, b) => a - b)[floor(l.length * share)], low), high);
  }
  const soft = found.map((_, i) => { let s = 0, n = 0; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const x = i % BX + k, y = floor(i / BX) + j, v = found[y * BX + x], w = j || k ? 1 : 2; if (x >= 0 && x < BX && y >= 0 && y < BY && v === v) { s += v * w; n += w; } } return n ? s / n : usual; });
  return (k, j) => {
    const x = min(max((k + .5) / BLOCK - .5, 0), BX - 1.001), y = min(max((j + .5) / BLOCK - .5, 0), BY - 1.001), a = floor(x), b = floor(y), u = x - a, v = y - b, r = b * BX + a;
    return (soft[r] * (1 - u) + soft[r + 1] * u) * (1 - v) + (soft[r + BX] * (1 - u) + soft[r + BX + 1] * u) * v;
  };
}
let land; // how much of each cell is land
async function ground() {
  const r = await fetch('coast-land.png'); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const g = new OffscreenCanvas(NX, NY).getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(await createImageBitmap(await r.blob()), 0, 0, NX, NY);
  const px = g.getImageData(0, 0, NX, NY).data; return Float32Array.from({ length: N }, (_, i) => px[i * 4] / 255);
}
// How much of the ground each cell hides, from 0 for clear to 1 for solid white.
const KELVIN = .064208984, COLD = -204.15; // the heat picture's scale, to degrees
function cloud(p, land, { water = 24, air = 22 }) {
  const out = new Float32Array(N), s = sin(sunHeight(p.t + SCAN) * RAD), clear = .078 * s + .018 * (1 - exp(-s / .11)); // how bright bare ground looks under this sun
  const heat = c => (c - COLD) / KELVIN, lit = p.light && bare(p.light, land, .1, clear * 1536, clear * 3072, clear * 2048), warm = p.heat && bare(p.heat, land, .85, heat(air - 9), heat(air + 12), heat(air - 2));
  for (let j = 0, i = 0; j < NY; j++) for (let k = 0; k < NX; k++, i++) {
    let a = 0;
    if (lit) { const ground = (clear + (lit(k, j) / 2048 - clear) * land[i]) * 1.12 + .004; a += p.sun * min(max((p.light[i] / 2048 - ground) / (.74 * s - ground), 0), 1) ** .85; }
    if (warm) { // degrees colder than the ground. Clear sea looks about 4 degrees cooler than it is, through the damp air
      const cold = water - 4 + (warm(k, j) * KELVIN + COLD - 1.5 - water + 4) * land[i] - p.heat[i] * KELVIN - COLD;
      a += (1 - p.sun) * (.36 * ease(2, 16, cold) + .6 * ease(14, 66, cold));
    }
    out[i] = a * min(max((way[i * 2] - 30760) / 400, 0), 1); // fades out at the edge of the picture
  }
  return out;
}

/* ---------- Which way it went ---------- */
// Slides patches of one picture over the next to find where each fits best. clouds.js puts the answers together.
const FX = NX / COARSE | 0, FY = NY / COARSE | 0, PATCH = 10, SKIP = 2; // patches reach 10 blocks each way, looking at every second one
const shrink = c => { const out = new Float32Array(FX * FY); for (let y = 0; y < FY; y++) for (let x = 0; x < FX; x++) { let s = 0; for (let j = 0; j < COARSE; j++) for (let k = 0; k < COARSE; k++) s += c[(y * COARSE + j) * NX + x * COARSE + k]; out[y * FX + x] = sqrt(s / COARSE ** 2); } return out; };
function drift(a, b, gap) {
  const reach = min(12, round(6 * gap)), wide = 2 * reach + 1, raw = new Float32Array(PX * PY * 3), score = new Float32Array(wide * wide);
  for (let py = 0; py < PY; py++) for (let px = 0; px < PX; px++) {
    const cx = px * EVERY + 1, cy = py * EVERY + 1; let rough = 0, mean = 0, n = 0;
    if (hypot((cx + .5) * COARSE * CELL + COAST.west, (cy + .5) * COARSE * CELL + COAST.north) > 6e4) continue; // too far from the beaches to matter
    for (let j = -PATCH; j <= PATCH; j += SKIP) for (let k = -PATCH; k <= PATCH; k += SKIP) { const v = a[min(max(cy + j, 0), FY - 1) * FX + min(max(cx + k, 0), FX - 1)]; mean += v; rough += v * v; n++; }
    rough = rough / n - (mean / n) ** 2;
    if (rough < .0012) continue; // nothing to follow
    let best = Infinity, bi = 0;
    for (let dy = -reach, i = 0; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++, i++) {
      let s = 0, m = 0;
      for (let j = -PATCH; j <= PATCH; j += SKIP) for (let k = -PATCH; k <= PATCH; k += SKIP) {
        const x = cx + k, y = cy + j, X = x + dx, Y = y + dy;
        if (x < 0 || y < 0 || x >= FX || y >= FY || X < 0 || Y < 0 || X >= FX || Y >= FY) continue;
        const d = a[y * FX + x] - b[Y * FX + X]; s += d * d; m++;
      }
      score[i] = m > n / 3 ? s / m + .0008 * rough * (dx * dx + dy * dy) : 1e9; // the nearer of two equal fits
      if (score[i] < best) { best = score[i]; bi = i; }
    }
    const dx = bi % wide, dy = floor(bi / wide), dip = (l, m, r) => l > 1e8 || r > 1e8 || l + r - 2 * m <= 0 ? 0 : (l - r) / (2 * (l + r - 2 * m));
    const sx = dx && dx < wide - 1 ? dip(score[bi - 1], best, score[bi + 1]) : 0, sy = dy && dy < wide - 1 ? dip(score[bi - wide], best, score[bi + wide]) : 0;
    raw.set([(dx - reach + sx) / gap, (dy - reach + sy) / gap, rough * max(.02, 1 - best / rough) ** 2], (py * PX + px) * 3);
  }
  return raw;
}

/* ---------- Puffs ---------- */
// Heaped cloud as it looks from above: round lobes on round lobes. Evened out, so a third of it is above two thirds, and so on.
function puffs() {
  const out = new Float32Array(TILE * TILE), dice = (x, y, n) => { const v = sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return v - floor(v); };
  const lobes = (x, y, n) => { // round the nearest of n by n scattered points
    const i = floor(x * n), j = floor(y * n); let d = 9;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const p = (i + a + n) % n, q = (j + b + n) % n, u = i + a + dice(p, q, n) - x * n, v = j + b + dice(q, p, n + .5) - y * n; d = min(d, u * u + v * v); }
    return 1 - min(sqrt(d), 1);
  };
  const soft = (x, y, n) => { const i = floor(x * n), j = floor(y * n), u = ease(0, 1, x * n - i), v = ease(0, 1, y * n - j), g = (a, b) => dice((i + a) % n, (j + b) % n, n + .25); return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v; };
  for (let i = 0; i < out.length; i++) {
    const x = (i % TILE) / TILE, y = floor(i / TILE) / TILE, w = .55 * lobes(x, y, 7) + .28 * lobes(x, y, 15) + .17 * lobes(x, y, 31), p = .65 * soft(x, y, 9) + .35 * soft(x, y, 18); // nothing over 1 km: that's for the satellite to say
    out[i] = w * (.35 + .65 * p) + .25 * p;
  }
  const rank = Array.from(out.keys()).sort((a, b) => out[a] - out[b]), even = new Uint8Array(out.length); rank.forEach((i, r) => { even[i] = r / rank.length * 256; });
  return even;
}

/* ---------- Taking orders ---------- */
const JOBS = {
  async picture(t, facts) {
    land ??= await ground();
    const p = await read(t), thick = p && cloud(p, land, facts);
    let much = 0; // on average over the beaches
    if (p) for (let j = 0; j < 20; j++) for (let k = 0; k < 11; k++) much += thick[(j - 10 - COAST.north / CELL) * NX + k - 5 - COAST.west / CELL | 0] / 220;
    return p && { t, much, thick: Uint8Array.from(thick, v => v * 255), small: shrink(thick) };
  },
  drift, puffs,
};
onmessage = async ({ data: [id, job, ...given] }) => {
  try { postMessage([id, await JOBS[job](...given)]); } catch (e) { postMessage([id, null, `${e?.message ?? e}`]); }
};
