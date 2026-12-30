// Paints two days of sky from the forecast: daylight, cloud at three heights, rain, stars and moon,
// with the tide as the sea. Everything drawn is data, apart from the exact shape of each cloud.
import { sunHeight, moonAt } from './model.js';

const HOUR = 3600;
export const lerp = (a, b, u) => a + (b - a) * u, clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
export const ease = (v, a, b) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
export const mix = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
export const css = (c, a = 1) => `rgba(${c.map(v => Math.round(v))},${a})`;

// Colours by the sun's height: the sky's top, middle and horizon, then a cloud's lit and shaded sides, then the sea.
const LIGHT = [
  [-16, [5, 12, 28], [9, 20, 42], [16, 32, 58], [40, 54, 78], [15, 24, 42], [9, 38, 62]],
  [-9, [12, 26, 58], [27, 44, 88], [58, 68, 112], [66, 74, 108], [24, 32, 60], [14, 48, 76]],
  [-4, [32, 58, 112], [92, 94, 142], [214, 134, 116], [226, 142, 124], [74, 68, 108], [36, 76, 108]],
  [0, [48, 96, 158], [146, 150, 178], [250, 174, 104], [255, 196, 150], [122, 108, 138], [44, 100, 136]],
  [6, [50, 118, 190], [126, 176, 214], [252, 218, 162], [255, 236, 212], [146, 152, 174], [32, 116, 156]],
  [18, [36, 118, 204], [98, 174, 228], [198, 228, 240], [255, 255, 255], [158, 178, 196], [20, 122, 168]],
  [90, [22, 104, 196], [78, 162, 226], [172, 220, 242], [255, 255, 255], [156, 180, 200], [14, 124, 172]],
];
export function light(h) {
  let i = 1;
  while (i < LIGHT.length - 1 && h > LIGHT[i][0]) i++;
  const [a, b] = [LIGHT[i - 1], LIGHT[i]], u = clamp((h - a[0]) / (b[0] - a[0]));
  return a.slice(1).map((c, k) => mix(c, b[k + 1], u));
}

/* Smooth noise, the same every time, so clouds don't jump when the page redraws. */
export const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
// Four sizes of it, each turned its own way so the grid it's made on doesn't show.
export const cloudy = (x, y) => .5 * noise(x, y) + .25 * noise(1.68 * x - 1.26 * y + 9, 1.26 * x + 1.68 * y) + .15 * noise(1.89 * x - 3.86 * y + 3, 3.86 * x + 1.89 * y + 5) + .1 * noise(7.82 * x + 3.81 * y, 7.82 * y - 3.81 * x + 1);
// How much noise sits below each value, so 40% cover paints 40% of the band.
const RANKED = Array.from({ length: 4000 }, (_, i) => cloudy(i * .37 + .11, (i * .713) % 40)).sort((a, b) => a - b);
export const cutoff = cover => RANKED[Math.min(RANKED.length - 1, Math.floor((1 - cover) * RANKED.length))];

// Each layer: where it sits (0 top, 1 horizon), how thick, how stretched, how solid. A bank thins out towards its
// edges, billowing at the top and flatter underneath, so even a full one never looks cut off.
const LAYERS = [
  { key: 'high', mid: .2, deep: .288, sx: .3, sy: 7, solid: .5, soft: .3 },
  { key: 'mid', mid: .4, deep: .312, sx: .55, sy: 5.5, solid: .85, soft: .17 },
  { key: 'low', mid: .66, deep: .36, sx: .8, sy: 5, solid: .97, soft: .12 },
];

/* `scene`: { t0, t1, at(t), sea(t) → pixels from the top, horizon → pixels, rem, scale } */
export function paintSky(canvas, scene) {
  const { t0, t1, at, sea, horizon, rem, scale: dpr } = scene, W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d'), time = x => t0 + x / W * (t1 - t0), X = t => (t - t0) / (t1 - t0) * W;
  ctx.scale(dpr, dpr);

  // The air, a pixel at a time but small, then stretched: soft by nature and quick to paint.
  const w = Math.min(1240, Math.round(W / 2)), h = Math.round(w * H / W * 1.15), img = new ImageData(w, h), px = img.data, floor = horizon / H;
  const columns = Array.from({ length: w }, (_, i) => {
    const t = time((i + .5) / w * W), r = at(t), up = sunHeight(t), c = light(up), day = ease(up, -8, 10);
    const near = [-2, -1, 0, 1, 2].map(n => n ? at(t + n * 2700) : r), soft = (k, ...w) => { let sum = 0, n = 0; near.forEach((q, i) => { if (w[i] && q[k] != null) { sum += w[i] * q[k]; n += w[i]; } }); return n ? sum / n : null; };
    const all = soft('cloud', 0, 1, 2, 1, 0) ?? 0, cover = clamp((soft('cloud', 1, 2, 3, 2, 1) ?? 0) / 100); // cloud comes and goes gently, and it takes more than one cloudy hour to grey the sky
    const flat = mix([26, 38, 56], [176, 192, 204], day), grey = .85 * cover ** 2.4; // an overcast day has no blue in it
    return { t, day, wet: ease(r.rain ?? 0, .25, .8), sky: [mix(c[0], mix(flat, [96, 116, 134], .5 * day), grey), mix(c[1], flat, grey), mix(c[2], mix(flat, [216, 224, 228], day), grey)],
      lit: c[3], dark: c[4], cut: LAYERS.map(l => { const v = soft(l.key, 0, 1, 2, 1, 0) ?? all; return v < 1 ? 2 : cutoff(clamp(v / 100 * .92 + .02 * Math.min(1, v / 4))); }) };
  });
  const sun = [-.35, -.05], zoom = W / rem / ((t1 - t0) / HOUR) / 1.67; // light falls from the upper left; clouds keep their shape however wide an hour is
  for (let i = 0; i < w; i++) {
    const col = columns[i], hour = col.t / HOUR % 5000;
    for (let j = 0; j < h; j++) {
      const v = Math.min((j + .5) / h / floor, 1.02);
      let c = v < .5 ? mix(col.sky[0], col.sky[1], v * 2) : mix(col.sky[1], col.sky[2], (v - .5) * 2);
      LAYERS.forEach((l, k) => {
        const band = 1 - Math.abs(v - l.mid) / l.deep;
        if (band <= 0 || col.cut[k] > 1) return;
        const thin = 1 - Math.min(1, band * (v < l.mid ? 1.2 : 1.8)), lift = thin * (.22 + thin ** 3 * Math.max(0, .68 - col.cut[k])), nx = hour * zoom * l.sx + k * 71, ny = v * l.sy + k * 19;
        const d = cloudy(nx, ny) - col.cut[k] - lift;
        if (d <= 0) return;
        const thick = ease(d, 0, l.soft), shade = clamp(.62 + 3.4 * (d - (cloudy(nx + sun[0], ny + sun[1] * l.sy) - col.cut[k] - lift)) - 1.1 * d * (1 + col.wet));
        c = mix(c, mix(mix(col.dark, [70, 84, 100], .35 * col.wet * col.day), col.lit, shade), thick * l.solid);
      });
      const o = (j * w + i) * 4, grain = (hash(i, j + 7) - .5) * 1.6; // a touch of grain hides banding
      px[o] = c[0] + grain; px[o + 1] = c[1] + grain; px[o + 2] = c[2] + grain; px[o + 3] = 255;
    }
  }
  const small = Object.assign(document.createElement('canvas'), { width: w, height: h });
  small.getContext('2d').putImageData(img, 0, 0);

  // Stars, moon and sun go behind the cloud, so paint clear sky first and the cloud's cover decides how much shows.
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, W, H);
  for (let i = 0; i < W * .6; i++) {
    const x = hash(i, 3) * W, y = hash(i, 8) ** 1.3 * horizon * .92, t = time(x), dark = ease(-sunHeight(t), 7, 14), clear = 1 - clamp((at(t).cloud ?? 0) / 100) * .92;
    if (dark * clear < .05) continue;
    ctx.fillStyle = `rgba(255,255,255,${(dark * clear * (.25 + .7 * hash(i, 21))).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(x, y, (.03 + .05 * hash(i, 13) ** 3) * rem, 0, 7); ctx.fill();
  }

  // Rain falls from the low cloud, thicker as it gets likelier.
  ctx.lineCap = 'round';
  for (let x = 0; x < W; x += rem * .12) {
    const t = time(x), r = at(t), p = ease(r.rain ?? 0, .22, .85), k = Math.round(x);
    for (let n = 0; n < 5; n++) if (hash(k, n * 7 + 1) < p * .75) {
      const y = horizon * lerp(.6, .98, hash(k, n * 13 + 2)), len = rem * lerp(.35, .95, hash(k, n + 40)), day = ease(sunHeight(t), -8, 8);
      ctx.strokeStyle = css(mix([168, 200, 228], [58, 108, 158], day), lerp(.3, .75, hash(k, n + 60) * p));
      ctx.lineWidth = rem * .055;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len * .22, Math.min(y + len, horizon + rem)); ctx.stroke();
    }
  }

  // The sea: its surface is the tide.
  const line = new Path2D(); line.moveTo(0, sea(t0));
  for (let x = 0; x <= W; x += 2) line.lineTo(x, sea(time(x)));
  const body = new Path2D(line); body.lineTo(W, H); body.lineTo(0, H); body.closePath();
  const along = ctx.createLinearGradient(0, 0, W, 0);
  for (let i = 0; i <= 96; i++) { const t = lerp(t0, t1, i / 96), c = light(sunHeight(t)); along.addColorStop(i / 96, css(mix(c[5], mix(c[5], [84, 112, 128], .5), clamp((at(t).cloud ?? 0) / 100) ** 2))); }
  ctx.fillStyle = along; ctx.fill(body);
  ctx.save(); ctx.clip(body);
  const down = ctx.createLinearGradient(0, horizon - rem, 0, H); down.addColorStop(0, 'rgba(2,20,40,0)'); down.addColorStop(1, 'rgba(2,20,40,.62)');
  ctx.fillStyle = down; ctx.fillRect(0, 0, W, H);
  for (let n = 1; n <= 7; n++) { // swell under the surface, as high and as long as the forecast waves
    ctx.beginPath(); let a = 0;
    for (let x = 0; x <= W; x += 2) {
      const r = at(time(x)); a += 2 / (rem * lerp(1.1, 2.4, clamp(((r.period ?? 8) - 4) / 10)));
      const y = sea(time(x)) + n * rem * .62 + Math.sin(a * 2 * Math.PI / 1.6 + n * 1.9) * rem * .13 * clamp(r.wave ?? 1, .3, 2.5);
      x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.strokeStyle = `rgba(190,232,248,${.2 - n * .022})`; ctx.lineWidth = rem * .06; ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = rem * .11; ctx.lineJoin = 'round'; ctx.stroke(line);
}

// Where to draw the sun and moon in a day: the sun at its highest, and the moon at its highest before dawn and after dark.
export function orbs(t0, t1) {
  const out = [];
  for (let d = t0; d < t1; d += 24 * HOUR) {
    let s = null; for (let t = d; t < d + 24 * HOUR; t += 600) { const h = sunHeight(t); if (!s || h > s.height) s = { t, height: h }; }
    out.push({ kind: 'sun', ...s });
  }
  let best = null;
  for (let t = t0; t < t1; t += 900) {
    const m = moonAt(t), night = sunHeight(t) < -5;
    if (night && m.height > 4 && (!best || m.height > best.height)) best = { kind: 'moon', t, ...m };
    if ((!night || t + 900 >= t1) && best) { out.push(best); best = null; }
  }
  return out;
}
