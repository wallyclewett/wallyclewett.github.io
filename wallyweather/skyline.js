// The small painted sky on a sunrise, sunset, moonrise or moonset card: what the forecast says you'd see, looking that way from the place it names.
// The sun or moon is at its true bearing, and so is every hill. Hills, sun and moon are drawn a few times bigger than life, as the eye remembers them.
import { light, lerp, clamp, ease, mix, css, hash, noise, cloudy } from './sky.js';
import { calm } from './calm.js';

const WIDE = 59, TALL = 3.5, ROUND = 1.2, rad = Math.PI / 180; // degrees across, how much taller hills are drawn, and how round the corners are
// The hills from Bulcock Beach: a letter for each fifth of a degree from 217° to 323°, and a fiftieth of a degree up for each step. From NASA's 30 m heights (SRTM).
const STEPS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const RIDGE = 'ddddeeeeedefggghhiijihhghhhiihiiijkkjijjkkkkkkkkkkjkkoqnlkklmmllmmmmmmllllpsrnllllllpCCskkjjklmmnmnnmmmmmmkjjjjjjhffhhhhhgghhlpqomoooonmllllknqolkjjjiijrBFIFulhgfggghggggjlnqqpliffffffghijklmmmnnmonlmoonppoooppppqqrrrsruuuwwxyyyxAAzzzzzBEJNPOPQNLIHFCCBAAAAzzBEFEDDCBCCDDDBBCCCEIIIIHGHHIJKMQUWVVUSPPOONNOQSTWWVSPLKKLLLKJJJJLLJKJKKKKIGGGFFFFFFGGGHHFEDDCFFFFFEEEFGGFEEDDEEEEDCAAAzzzyzBCCCDDDDDCCCBCCBCCDDDDCDDDCBDDCAAxwwwxxyyzBBzyzzzzzyyyyxxwvvvtttttttttttuuvvvvvuuttsrrrrqqqqppppnoonmnnnmkjjihihiijjkjjkkkkkjjlmnooonnmllllmmlmnnpsttt';
const hill = b => { const f = (b - 217) * 5, i = Math.floor(f), v = k => STEPS.indexOf(RIDGE[clamp(k, 0, RIDGE.length - 1)]) / 50; return b < 217 || b > 323 ? .4 : lerp(v(i), v(i + 1), f - i); };
const trees = (b, up) => up * (.7 + .3 * noise(b * .7, 7) + .25 * noise(b * 2.3, 3)); // a low line of them along a far shore

// Cloud at three heights: kilometres up, how big and how drawn out each cloud is, how solid, and how soft its edge.
const LAYERS = [['high', 8, 7, 3.4, .72, .3], ['mid', 4, 4.4, 1.8, .85, .2], ['low', 1.1, 1.9, 1.4, .95, .13]];
const ROSE = [244, 116, 134], AMBER = [255, 152, 88], WORTH = { Great: 1, Good: .8, Fair: .5, Poor: .08 }; // how much of its colour a sky with that rating gets, so the picture never says more than the word

// The full moon's face: its seas and brightest craters, [latitude, longitude, width in km], where they really are.
const SEAS = [[33, -16, 1130], [18, -57, 900], [20, -40, 560], [12, -47, 760], [5, -52, 760], [30, -62, 600], [40, -42, 420], [-3, -44, 640], [46, -56, 420], [7, -30, 560], [4, -17, 330], [-10, -23, 440], [-21, -17, 660], [-15, -9, 340], [-24, -39, 410],
  [28, 17.5, 690], [8, 31, 800], [15, 24, 520], [2, 36, 520], [17, 58, 430], [-3, 50, 640], [-13, 53, 440], [-15, 35, 340], [-8, 34, 260], [13, 4, 260], [47, -31, 240], [57, -26, 240], [58, -6, 260], [57, 14, 240], [54, 29, 240]];
const RAYS = [[-43, -11, 2.2, 1], [10, -20, 2, .75], [8, -38, 1.3, .6], [24, -47, 1.2, .8], [16, 47, 1, .5]];
const point = (la, lo) => [Math.cos(la * rad) * Math.sin(lo * rad), Math.sin(la * rad), Math.cos(la * rad) * Math.cos(lo * rad)], away = (a, b) => Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) / rad;
const SEA = SEAS.map(([la, lo, km]) => [point(la, lo), km / 60.6, Math.min(1, .45 + km / 900)]), SPOT = RAYS.map(([la, lo, r, q]) => [point(la, lo), r, q]);
// `full` is how much is lit, `tilt` which way the lit edge leans and `turn` which way its north points, both clockwise from the top. By day it's pale, and the sky shows through its seas.
function moonFace(size, { full, tilt, turn }, day) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = c.getContext('2d'), img = g.createImageData(size, size), p = img.data, R = size / 2 - 1, co = Math.cos(turn * rad), si = Math.sin(turn * rad);
  const phase = Math.acos(clamp(2 * full - 1, -1, 1)), sun = [Math.sin(phase) * Math.sin(tilt * rad), Math.sin(phase) * Math.cos(tilt * rad), Math.cos(phase)];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + .5 - size / 2) / R, y = -(j + .5 - size / 2) / R, d = Math.hypot(x, y), o = (j * size + i) * 4; if (d > 1.03) continue;
    const e = Math.min(d, .999), k = d ? e / d : 0, z = Math.sqrt(1 - e * e), lit = full > .985 ? 1 : ease(x * k * sun[0] + y * k * sun[1] + z * sun[2], -.03, .3), u = (x * co - y * si) * k, v = (x * si + y * co) * k;
    let sea = 0, glow = 0; const n = cloudy(u * 5 + 20, v * 5 + 30) - .5, fine = cloudy(u * 15 + 50, v * 15 + 9) - .5;
    if (lit > .02) { const q = [u, v, z]; for (const [at, r, deep] of SEA) sea = Math.max(sea, deep * (1 - ease(away(q, at) / r + n * .8 + fine * .3, .7, 1.36))); for (const [at, r, b] of SPOT) { const a = away(q, at); glow += b * (.22 * (1 - ease(a, r * .6, r * 2)) + .1 * (1 - ease(a, r, r * 7))); } }
    const w = clamp((lerp(1.02, .7, sea * .94) + fine * lerp(.14, .06, sea) + n * .05 + glow) * lerp(1, .93, ease(d, .8, 1)), .4, 1.12), tint = mix(mix([255, 244, 218], [255, 208, 146], ((j + .5) / size) ** 1.3), [244, 248, 252], day);
    p[o] = Math.min(255, tint[0] * lerp(w, 1, .12)); p[o + 1] = Math.min(255, tint[1] * w); p[o + 2] = Math.min(255, tint[2] * w ** 1.12);
    p[o + 3] = 255 * clamp((1 - d) * R + .5) * lerp(lit, lit * lerp(.86, w, .55), day);
    if (lit < 1 && day < 1) { const ash = .075 * (1 - full) * (1 - day) * clamp((1 - d) * R + .5) * (1 - lit), all = p[o + 3] / 255 + ash; if (all) for (const [n, v] of [150, 166, 190].entries()) p[o + n] = lerp(p[o + n], v, ash / all); p[o + 3] = 255 * all; } // the rest of a thin moon, just showing
  }
  g.putImageData(img, 0, 0); return c;
}

// Paints one moment, looking from bearing `first` to 59° further round. `e` is one of the day's four, from skies.js, and `floor` is where the horizon goes. Everything in it is forecast, apart from the exact shape of each cloud.
export function paint(canvas, e, first, W, H, floor, rem, round = ROUND * rem) {
  const s = e.sky, D = Math.min(devicePixelRatio || 1, 3), g = canvas.getContext('2d'), X = b => (b - first) / WIDE * W, px = W / WIDE * TALL, moon = e.key.startsWith('moon'), at = X(e.to);
  canvas.width = Math.round(W * D); canvas.height = Math.round(H * D); g.scale(D, D); g.beginPath(); g.roundRect?.(0, 0, W, H, round); if (g.roundRect) g.clip(); // it rounds its own corners: left to the style sheet, Chrome can lose the card's when it scrolls
  const low = s.low ?? 0, middle = s.mid ?? 0, high = s.high ?? 0, gap = s.gap ?? 1, wet = s.wet ? 1 : 0, cover = { low, mid: middle, high }, deck = 1 - (1 - high * .75) * (1 - middle) * (1 - low), day = ease(s.sun, -8, 10);
  const glow = (wet ? 0 : gap * (1 - low) ** .8) * (WORTH[e.rating] ?? .6) * (moon ? .16 * ease(s.sun, -9, -3) * (1 - ease(s.sun, 1, 6)) : 1), blank = s.low == null, dull = blank ? .6 : Math.max(e.rating === 'Poor' ? .8 : 0, (1 - glow) * .92 * deck ** 1.5); // how much of the sun's colour reaches the cloud, and how grey that leaves things. With no forecast it's plain
  const [top, mid, far, lit, dark, sea] = light(s.sun), flat = mix([44, 56, 74], [168, 184, 198], day), hills = e.over === 'hills', land = e.over === 'land', open = lerp(.8, .5, wet) * gap, seed = Math.floor((e.t ?? 0) / 21600) % 997;

  // The sky, then cloud on a layer of its own so the sun or moon can go behind it. Small, then stretched: soft by nature and quick to paint.
  const w = Math.round(Math.min(W * 1.2, 520)), h = Math.round(floor / W * w), air = new ImageData(w, h), a = air.data, cloud = new ImageData(w, h), p = cloud.data;
  const rowsAt = v => LAYERS.map(([, up, size, long], n) => { const away = up / Math.tan((2.2 + 34 * v ** 1.15) * rad); return [away / size, long, (n === 2 ? 1 : .9) * ease(away, 60, 160) * gap, 1 - .75 * ease(away, 90, 240)]; }), spot = (n, away, long, az) => [(away * Math.sin(az) + n * 71 + seed * 3.7) / long, away * Math.cos(az) + n * 19 + seed % 31];
  const cuts = LAYERS.map(([k], n) => { // how much of this very picture's pattern sits below each value, so 40% cover paints 40% of it
    if (cover[k] < .02) return null;
    const all = Array.from({ length: 480 }, (_, i) => { const [away, long] = rowsAt((Math.floor(i / 24) + .5) / 20)[n]; return cloudy(...spot(n, away, long, ((i % 24 + .5) / 24 - .5) * WIDE * rad)); }).sort((a, b) => a - b);
    return all[Math.floor((1 - cover[k] * .95) * all.length)];
  });
  for (let j = 0; j < h; j++) {
    const v = 1 - (j + .5) / h, u = 1 - v, rows = rowsAt(v);
    const plain = mix(u < .5 ? mix(top, mid, u * 2) : mix(mid, far, u * 2 - 1), mix(flat, mix(flat, [235, 240, 244], .18), u), dull * lerp(1, 1 - open, ease(u, .72, 1))), warm = mix(ROSE, AMBER, ease(u, .2, .85)), base = mix(plain, warm, .34 * glow * deck * (1 - moon)); // enough lit cloud colours the air as well
    for (let i = 0; i < w; i++) {
      const o = (j * w + i) * 4, grain = (hash(i, j + 7) - .5) * 1.8, az = ((i + .5) / w - .5) * WIDE * rad; let c = null, solid = 0;
      a[o] = base[0] + grain; a[o + 1] = base[1] + grain; a[o + 2] = base[2] + grain; a[o + 3] = 255;
      for (let n = 0; n < 3; n++) {
        if (cuts[n] == null) continue;
        const [away, long, clear, thin] = rows[n], [x, y] = spot(n, away, long, az), cut = cuts[n] + clear * .5, q = cloudy(x, y) - cut; if (q <= 0) continue;
        const under = clamp(.55 + 2.6 * (q - (cloudy(x + .1 / long, y + .25) - cut))), body = mix(mix(mix(dark, [70, 82, 98], .6 * wet), mix(lit, flat, dull * .8), under * lerp(1, .55, wet)), warm, glow * lerp(.55, .92, under)), much = ease(q, 0, LAYERS[n][5]) * LAYERS[n][4] * thin;
        c = c ? mix(c, body, much / (much + solid * (1 - much))) : body; solid += (1 - solid) * much;
      }
      if (c) { p[o] = c[0]; p[o + 1] = c[1]; p[o + 2] = c[2]; p[o + 3] = 255 * solid; }
    }
  }
  const small = Object.assign(document.createElement('canvas'), { width: w, height: h }), k = small.getContext('2d'), lay = img => { k.putImageData(img, 0, 0); g.drawImage(small, 0, 0, W, floor); };
  g.imageSmoothingQuality = 'high'; lay(air);
  const night = ease(-s.sun, 3, 13) * (1 - deck * .9); if (night > .03) for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${(.15 + .65 * hash(i, 21)) * night})`; g.beginPath(); g.arc(hash(i, 3) * W, hash(i, 8) ** 1.4 * floor * .72, (.025 + .035 * hash(i, 13) ** 3) * rem, 0, 7); g.fill(); }

  // The sun just going behind what's there, or the moon just clear of it.
  const ridge = (hills ? hill(e.to) : land ? .8 : e.over === 'strip' ? .36 : 0) * px, seen = (1 - low * .9) * (1 - middle * .6) * (1 - high * .25) * lerp(.4, 1, gap) * (wet ? .15 : blank ? .5 : 1);
  g.save(); g.beginPath(); g.rect(0, 0, W, floor); g.clip();
  const halo = (x, y, r, wide, stops) => { const c = g.createRadialGradient(x, y, r, x, y, wide); stops.forEach(([q, colour]) => c.addColorStop(q, colour)); g.fillStyle = c; g.fillRect(x - wide, y - wide, 2 * wide, 2 * wide); };
  let r, y, shine;
  if (moon) {
    r = 1.35 * rem * ((s.wide ?? .52) / .52) ** 3; y = floor - ridge - r * .8; shine = (1 - day) * seen * (s.full ?? 1) ** 1.6;
    halo(at, y, r * .8, r * 4.6, [[0, `rgba(255,220,164,${.44 * shine})`], [.35, `rgba(255,206,150,${.16 * shine})`], [1, 'rgba(255,200,140,0)']]);
    g.globalAlpha = lerp(.25, 1, seen); g.drawImage(moonFace(Math.round(2 * r * Math.min(D, 2)), s, day), at - r, y - r, 2 * r, 2 * r); g.globalAlpha = 1;
  } else {
    r = .64 * rem; y = floor - ridge - r * .3; shine = seen;
    halo(at, y, 0, r * 7.5, [[0, `rgba(255,228,164,${.8 * shine})`], [.3, `rgba(255,192,112,${.36 * shine})`], [1, 'rgba(255,170,90,0)']]);
    g.fillStyle = `rgba(255,240,202,${lerp(.12, 1, ease(shine, 0, .6))})`; g.beginPath(); g.arc(at, y, r, 0, 7); g.fill();
  }
  lay(cloud);
  g.globalCompositeOperation = 'screen'; halo(at, y, 0, r * (moon ? 3.4 : 9), [[0, `rgba(255,196,124,${(moon ? .16 : .42) * shine})`], [1, 'rgba(255,160,90,0)']]); g.globalCompositeOperation = 'source-over'; g.restore();

  // The hills, the shore in front of them, and the water.
  const shape = (up, colour) => { g.fillStyle = css(colour); g.beginPath(); g.moveTo(0, floor + .5); for (let i = 0; i <= 300; i++) g.lineTo(W * i / 300, floor - up(first + WIDE * i / 300) * px); g.lineTo(W, floor + .5); g.closePath(); g.fill(); };
  if (hills) shape(hill, mix(mix(mix(dark, far, .16), [52, 70, 94], .55), flat, .3 * dull));
  if (hills || land || e.over === 'strip') shape(b => trees(b, land ? .9 : hills ? .24 : .4), mix(mix(dark, [20, 40, 46], .75), far, .05));
  const near = mix(mix(sea, flat, .35 * dull), AMBER, .16 * glow * deck * (1 - moon)), water = g.createLinearGradient(0, floor, 0, H);
  (land ? [[0, mix(dark, [20, 40, 46], .75)], [1, mix(dark, [8, 22, 28], .9)]] : [[0, mix(near, far, .42 * (1 - dull) + .1)], [.35, mix(near, mid, .12)], [1, mix(near, [4, 22, 40], .45)]]).forEach(([q, c]) => water.addColorStop(q, css(c)));
  g.fillStyle = water; g.fillRect(0, floor, W, H - floor); g.lineCap = 'round';
  const dash = (x, y, long, c, a, thick) => { g.strokeStyle = css(c, a); g.lineWidth = thick * rem; g.beginPath(); g.moveTo(x, y); g.lineTo(x + long, y); g.stroke(); };
  if (!land) {
    // Its light on the water, in broken bands that widen towards you, and ripples.
    for (let i = 0; i < 46; i++) { const q = hash(i, 71), half = lerp(r * .5, r * 1.15, q) * (.35 + .75 * hash(i, 72)); dash(at + (hash(i, 73) - .5) * r * .7 - half, floor + rem * (.1 + 2.5 * q ** 1.25), 2 * half, moon ? [255, 216, 156] : [255, 214, 160], (moon ? .66 : .72) * shine * lerp(.9, .35, q), lerp(.056, .12, q)); }
    for (let i = 0; i < 90; i++) { const q = hash(i, 31); dash(hash(i, 47) * W, floor + rem * .13 + (H - floor) * q ** 1.7, lerp(.3, 1.6, q) * (.5 + hash(i, 5)) * rem, mix(far, [255, 255, 255], .4), .05 + .1 * hash(i, 9), lerp(.03, .08, q)); }
  }
  if (wet) for (let i = 0; i < 230; i++) { const x = hash(i, 61) * W * 1.1, y = floor * lerp(.12, 1, hash(i, 62)), len = lerp(.5, 1.25, hash(i, 63)) * rem; g.strokeStyle = `rgba(214,228,240,${.1 + .26 * hash(i, 64)})`; g.lineWidth = .05 * rem; g.beginPath(); g.moveTo(x, y); g.lineTo(x - len * .2, y + len); g.stroke(); }
}

// Fills a box with the view and the bearings under it, and does it again if the box changes size.
const NAMES = { 0: 'North', 45: 'North-east', 90: 'East', 135: 'South-east', 180: 'South', 225: 'South-west', 270: 'West', 315: 'North-west' };
const sized = new ResizeObserver(all => all.forEach(({ target }) => target.isConnected ? draw(target) : sized.unobserve(target)));
function draw(box) {
  const W = box.clientWidth, H = box.clientHeight, e = box.shows; if (!W || !e || box.drawn === `${W} ${H} ${box.key}`) return;
  const again = box.drawn?.startsWith(`${W} ${H} `) && !calm.matches; let canvas = box.querySelector('canvas:last-of-type'); box.drawn = `${W} ${H} ${box.key}`;
  if (again) { const old = canvas, gone = () => old.remove(); canvas = old.cloneNode(); old.after(canvas); canvas.animate({ opacity: [0, 1] }, { duration: 280, easing: 'ease-out' }).finished.then(gone, gone); } // a different one fades in over the last
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), first = 45 * Math.floor(e.to / 45) - 7, x = b => (b - first) / WIDE * W, floor = Math.round(H * .66), base = H - 1.85 * rem, half = 1.5 * rem, round = ROUND * rem, at = clamp(x(e.to), half + .3 * rem, W - half - .3 * rem);
  const marks = Array.from({ length: WIDE }, (_, i) => first + i + 1).filter(b => b % 5 === 0), wide = name => name.length * .24 * rem;
  box.lastChild.setAttribute('viewBox', `0 0 ${W} ${H}`);
  box.lastChild.innerHTML = `<path d="M0 ${base}h${W}V${H - round}a${round} ${round} 0 0 1 ${-round} ${round}H${round}a${round} ${round} 0 0 1 ${-round} ${-round}z" fill="#04182b" fill-opacity=".36"/><path d="${marks.map(b => `M${x(b).toFixed(1)} ${base}v${b % 45 ? .32 * rem : .58 * rem}`).join('')}" stroke="#fff" stroke-opacity=".62" stroke-width="${.07 * rem}"/>${
    marks.filter(b => b % 45 === 0).map(b => { const n = NAMES[b % 360], to = clamp(x(b), wide(n) + .5 * rem, W - wide(n) - .5 * rem); return Math.abs(to - at) < half + wide(n) + .2 * rem ? '' : `<text x="${to}" y="${base + 1.42 * rem}">${n}</text>`; }).join('')
  }<path d="M${x(e.to)} ${floor + .2 * rem}V${base + .3 * rem}" stroke="#fff" stroke-width="${.115 * rem}"/><rect x="${at - half}" y="${base + .2 * rem}" width="${2 * half}" height="${1.4 * rem}" rx="${.7 * rem}" fill="#fff"/><text class="to" x="${at}" y="${base + 1.25 * rem}">${e.to}°</text>`;
  paint(canvas, e, first, W, H, floor, rem);
}
export const VIEW = '<div class="skyline" aria-hidden="true"><canvas></canvas><svg></svg></div>'; // the words beside it say the same
export function skyline(box, e) {
  const key = JSON.stringify([e.key, e.to, e.over, e.rating, e.sky]); if (box.key === key && box.drawn) return;
  box.key = key; box.shows = e; sized.observe(box); draw(box);
}
