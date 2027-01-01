// The film's sky, painted by the app's own sums (sky.js) from the 29 December forecast, in two layers: clear sky, and the cloud on its own, so the sun can go behind it.
// node layers.mjs   writes src/clear.raw and src/cloud.raw (RGBA), which layers.py turns into pictures
import fs from 'node:fs'; import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'; import { fileURLToPath } from 'node:url';
const W = new URL('../wallyweather/', import.meta.url).pathname, S = new URL('./src/', import.meta.url).pathname, HOUR = 3600;
const { light, cloudy, hash, noise } = await import(W + 'sky.js'), { sunHeight } = await import(W + 'model.js');
const day = JSON.parse(fs.readFileSync(S + 'day.json')), K = Object.fromEntries(day.keys.map((k, i) => [k, i]));
const at = t => { const u = Math.min(Math.max((t - day.from) / day.step, 0), day.rows.length - 1.001), i = Math.floor(u), f = u - i, a = day.rows[i], b = day.rows[i + 1]; return Object.fromEntries(day.keys.map((k, n) => [k, a[n] == null ? b[n] : b[n] == null ? a[n] : a[n] + (b[n] - a[n]) * f])); };
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b), lerp = (a, b, u) => a + (b - a) * u, mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u)), ease = (v, a, b) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
// The app's cloud is drawn 90 pixels high. Filling a cinema frame it needs finer edges, so this carries its pattern on into three smaller sizes.
const SEED = +(process.env.SEED ?? 0), FINE = +(process.env.FINE ?? 1), fluffy = (x, y) => .86 * cloudy(x, y) + FINE * (.07 * noise(13.1 * x - 9.3 * y + 7, 9.3 * x + 13.1 * y + 2) + .045 * noise(21 * x + 24 * y + 4, 24 * x - 21 * y + 11) + .025 * noise(61 * x - 17 * y, 17 * x + 61 * y + 5));
const LAYERS = [{ key: 'high', mid: .2, deep: .288, sx: .3, sy: 7, solid: .5, soft: .3 }, { key: 'mid', mid: .4, deep: .312, sx: .55, sy: 5.5, solid: .85, soft: .17 }, { key: 'low', mid: .66, deep: .36, sx: .8, sy: 5, solid: .97, soft: .12 }]; // as in sky.js
const RANKED = Array.from({ length: 4000 }, (_, i) => fluffy(i * .37 + .11, (i * .713) % 40)).sort((a, b) => a - b), cutoff = cover => RANKED[Math.min(RANKED.length - 1, Math.floor((1 - cover) * RANKED.length))];
export const FROM = -1, TO = 25, R = 108.7, HORIZON = 1080 - 3.6 * R, TOP = -260, DEEP = HORIZON + 130; // hours and film pixels
const CLEAR = { w: (TO - FROM) * 140, h: 420 }, CLOUD = { pph: 448, k: +(process.env.K ?? 1) }; CLOUD.w = Math.round((TO - FROM) * CLOUD.pph * CLOUD.k); CLOUD.h = Math.round((DEEP - TOP) * CLOUD.k);
function column(t) { const r = at(t), up = sunHeight(t), c = light(up), day_ = ease(up, -8, 10), near = [-2, -1, 0, 1, 2].map(n => n ? at(t + n * 2700) : r), soft = (k, ...w) => { let sum = 0, n = 0; near.forEach((q, i) => { if (w[i] && q[k] != null) { sum += w[i] * q[k]; n += w[i]; } }); return n ? sum / n : null; };
  const all = soft('cloud', 0, 1, 2, 1, 0) ?? 0, cover = clamp((soft('cloud', 1, 2, 3, 2, 1) ?? 0) / 100), flat = mix([26, 38, 56], [176, 192, 204], day_), grey = .85 * cover ** 2.4;
  return { t, day: day_, wet: ease(r.rain ?? 0, .25, .8), sky: [mix(c[0], mix(flat, [96, 116, 134], .5 * day_), grey), mix(c[1], flat, grey), mix(c[2], mix(flat, [216, 224, 228], day_), grey)], lit: c[3], dark: c[4], cut: LAYERS.map(l => { const v = soft(l.key, 0, 1, 2, 1, 0) ?? all; return v < 1 ? 2 : cutoff(clamp(v / 100 * .92 + .02 * Math.min(1, v / 4))); }) }; }
if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = new Uint8ClampedArray(CLEAR.w * CLEAR.h * 4);
  for (let i = 0; i < CLEAR.w; i++) { const col = column(day.t0 + (FROM + (i + .5) / CLEAR.w * (TO - FROM)) * HOUR); for (let j = 0; j < CLEAR.h; j++) { const v = Math.min((TOP + (j + .5) / CLEAR.h * (DEEP - TOP)) / HORIZON, 1.02), u = Math.max(v, 0), c = u < .5 ? mix(col.sky[0], col.sky[1], u * 2) : mix(col.sky[1], col.sky[2], (u - .5) * 2), o = (j * CLEAR.w + i) * 4, g = (hash(i, j + 7) - .5) * 1.6; out[o] = c[0] + g; out[o + 1] = c[1] + g; out[o + 2] = c[2] + g; out[o + 3] = 255; } }
  fs.writeFileSync(S + 'clear.raw', out); console.log('clear', CLEAR.w, CLEAR.h);
  const parts = 2, rows = await Promise.all(Array.from({ length: parts }, (_, n) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { n, parts } }); w.on('message', ok); w.on('error', no); })));
  const all = new Uint8Array(CLOUD.w * CLOUD.h * 4); rows.forEach(({ n, px }) => { const a = Math.floor(CLOUD.w * n / parts), b = Math.floor(CLOUD.w * (n + 1) / parts), w = b - a; for (let j = 0; j < CLOUD.h; j++) all.set(px.subarray(j * w * 4, (j + 1) * w * 4), (j * CLOUD.w + a) * 4); }); fs.writeFileSync(S + 'cloud.raw', all); console.log('cloud', CLOUD.w, CLOUD.h);
  fs.writeFileSync(S + 'sky.json', JSON.stringify({ FROM, TO, R, HORIZON, TOP, DEEP, clear: CLEAR, cloud: CLOUD }));
} else if (!isMainThread) {
  const { n, parts } = workerData, a = Math.floor(CLOUD.w * n / parts), b = Math.floor(CLOUD.w * (n + 1) / parts), w = b - a, px = new Uint8ClampedArray(w * CLOUD.h * 4), sun = [-.2, -.035], zoom = CLOUD.pph / R / 1.67;
  for (let i = a; i < b; i++) { const col = column(day.t0 + (FROM + (i + .5) / CLOUD.w * (TO - FROM)) * HOUR), hour = col.t / HOUR % 5000 + SEED;
    for (let j = 0; j < CLOUD.h; j++) { const v = Math.min((TOP + (j + .5) / CLOUD.h * (DEEP - TOP)) / HORIZON, 1.02); let A = 0, C = [0, 0, 0];
      LAYERS.forEach((l, k) => { const band = 1 - Math.abs(v - l.mid) / l.deep; if (band <= 0 || col.cut[k] > 1) return; const thin = 1 - Math.min(1, band * (v < l.mid ? 1.2 : 1.8)), lift = thin * (.22 + thin ** 3 * Math.max(0, .68 - col.cut[k])), nx = hour * zoom * l.sx + k * 71, ny = v * l.sy + k * 19, d = fluffy(nx, ny) - col.cut[k] - lift; if (d <= 0) return;
        const thick = ease(d, 0, l.soft), shade = clamp(.62 + 3.4 * (d - (fluffy(nx + sun[0], ny + sun[1] * l.sy) - col.cut[k] - lift)) - 1.1 * d * (1 + col.wet)), c = mix(mix(col.dark, [70, 84, 100], .35 * col.wet * col.day), col.lit, shade), s = thick * l.solid; C = C.map((q, m) => q * (1 - s) + c[m] * s); A = A * (1 - s) + s; });
      if (A > .002) { const o = (j * w + i - a) * 4; px[o] = C[0] / A; px[o + 1] = C[1] / A; px[o + 2] = C[2] / A; px[o + 3] = A * 255; } } }
  parentPort.postMessage({ n, px: new Uint8Array(px.buffer) });
}
