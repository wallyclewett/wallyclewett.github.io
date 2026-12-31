// The swell on the map. Works out when each wave reaches each patch of water, slowing in the
// shallows and bending round the headlands, then has the graphics chip draw the crests arriving.
// The direction, period and height are real, and a crest arrives once every wave period.
// The seabed is a guess (a metre deeper for every 90 m from shore), and the gaps between
// crests are stretched so you can see them.
import { HOME } from './levels.js';
const RAD = Math.PI / 180;

// Which cells are water, and how far each is from land. A level's photo is WIDE by TALL metres, cut into NX by NY cells.
function survey(mask, { west, east, north, south, cell: CELL }) {
  const WIDE = east - west, TALL = south - north, NX = Math.round(WIDE / CELL), NY = Math.round(TALL / CELL), N = NX * NY;
  const c = Object.assign(document.createElement('canvas'), { width: NX, height: NY }), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(mask, 0, 0, NX, NY);
  const px = g.getImageData(0, 0, NX, NY).data, wet = new Uint8Array(N), far = new Float32Array(N);
  for (let i = 0; i < N; i++) { wet[i] = px[i * 4 + 3] > 127; far[i] = wet[i] ? 1e6 : 0; }
  const near = (i, x, y, dx, dy) => { if (x + dx >= 0 && x + dx < NX && y + dy >= 0 && y + dy < NY) far[i] = Math.min(far[i], far[i + dx + dy * NX] + CELL * Math.hypot(dx, dy)); };
  for (let y = 0, i = 0; y < NY; y++) for (let x = 0; x < NX; x++, i++) for (const [dx, dy] of [[-1, 0], [0, -1], [-1, -1], [1, -1]]) near(i, x, y, dx, dy);
  for (let y = NY - 1, i = N - 1; y >= 0; y--) for (let x = NX - 1; x >= 0; x--, i--) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) near(i, x, y, dx, dy);
  return { wet, far, WIDE, TALL, CELL, NX, NY, N };
}
// How far a flat front from the open sea has to travel to reach each cell, where slow() stretches the distance.
function travel({ wet, CELL, NX, NY, N }, way, slow) {
  const T = new Float32Array(N).fill(Infinity), flat = i => (i % NX) * CELL * way[0] + Math.floor(i / NX) * CELL * way[1];
  for (let i = 0; i < N; i++) {
    const x = i % NX, y = Math.floor(i / NX);
    if (wet[i] && (x === 0 && way[0] > 0 || x === NX - 1 && way[0] < 0 || y === 0 && way[1] > 0 || y === NY - 1 && way[1] < 0)) T[i] = flat(i);
  }
  for (let pass = 0; pass < 8; pass++) { // each pass sweeps from a different corner
    const right = pass & 1, up = pass & 2;
    for (let b = 0; b < NY; b++) for (let a = 0; a < NX; a++) {
      const x = right ? NX - 1 - a : a, y = up ? NY - 1 - b : b, i = x + y * NX;
      if (!wet[i]) continue;
      const h = Math.min(x ? T[i - 1] : Infinity, x < NX - 1 ? T[i + 1] : Infinity), v = Math.min(y ? T[i - NX] : Infinity, y < NY - 1 ? T[i + NX] : Infinity), s = slow(i), gap = Math.abs(h - v);
      const t = gap < s ? (h + v + Math.sqrt(2 * s * s - gap * gap)) / 2 : Math.min(h, v) + s;
      if (t < T[i]) T[i] = t;
    }
  }
  return { T, flat };
}
function field(chart, dir, period) {
  const { CELL, NX, NY, N } = chart;
  const way = [-Math.sin(dir * RAD), Math.cos(dir * RAD)], long = 1.56 * period * period; // east and south; deep-water wavelength
  const drag = chart.far.map(d => { const a = 2 * Math.PI * (1 + Math.min(d, 9000) / 90) / long; return CELL / Math.tanh(a / Math.sqrt(Math.tanh(a))); });
  const { T } = travel(chart, way, i => drag[i]), open = travel(chart, way, () => CELL);
  const out = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const reached = Number.isFinite(T[i]), round = 2 * Math.sqrt(Math.max(0, open.T[i] - open.flat(i) - CELL) / long); // the longer way round the land, the weaker
    out.set([reached ? T[i] : 0, reached ? (1 + round) ** -1.6 : 0, chart.far[i], +reached], i * 4);
  }
  for (let pass = 0; pass < 3; pass++) { // carry the edges a little way inland, so crests run right up to the sand
    const was = out.slice();
    for (let y = 1; y < NY - 1; y++) for (let x = 1; x < NX - 1; x++) {
      const i = x + y * NX;
      if (was[i * 4 + 3]) continue;
      let n = 0, t = 0, a = 0;
      for (const j of [i - 1, i + 1, i - NX, i + NX]) if (was[j * 4 + 3]) { n++; t += was[j * 4] + drag[j]; a += was[j * 4 + 1]; }
      if (n) out.set([t / n, a / n, 0, 1], i * 4);
    }
  }
  return out;
}

const EVERY = 'in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const DRAW = `precision highp float;
uniform sampler2D field, water; uniform vec4 photo; uniform vec2 way, wind; uniform vec2 size; uniform float cell, grain, rem, high, gap, beat, time, height, cover;
out vec4 ink;
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec4 at(ivec2 i) { return texelFetch(field, clamp(i, ivec2(0), textureSize(field, 0) - 1), 0); }
vec4 look(vec2 m) { m = m / cell - .5; ivec2 i = ivec2(floor(m)); vec2 f = fract(m); return mix(mix(at(i), at(i + ivec2(1, 0)), f.x), mix(at(i + ivec2(0, 1)), at(i + ivec2(1, 1)), f.x), f.y); }
// White horses: a fleck of foam that rises, slides downwind and fades. More of them as the wind builds.
float horses(vec2 m) {
  vec2 cell = floor(m), d; float id = hash(cell), turn = time / (2. + 2. * hash(cell + 9.)) + id * 17., n = floor(turn), age = turn - n;
  if (hash(cell + n * 3.7) > cover) return 0.;
  d = m - cell - .22 - .56 * vec2(hash(cell + n + 1.3), hash(cell + n + 5.1));
  d = vec2(dot(d, wind) - .14 * age, dot(d, vec2(-wind.y, wind.x)));
  return smoothstep(1., .25, length(vec2(d.x + 3. * d.y * d.y, d.y) * vec2(17., 6.))) * sin(3.1416 * age);
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, high - gl_FragCoord.y), p = (px - photo.xy) / photo.zw, m = p * size;
  float wet = texture(water, p).a;
  if (wet < .02) { ink = vec4(0); return; }
  vec4 f = look(m);
  float u = f.x / gap, s = dot(m, vec2(-way.y, way.x)) / gap, ride = u - beat, bunch = smoothstep(1000., 120., f.z);
  float phase = ride + .7 * noise(vec2(s * .11, ride * .35)) + .22 * noise(vec2(s * .45, ride * .9 + 9.));
  float c = .5 + .5 * cos(6.2832 * phase), drift = u - .5 * beat; // sets travel at half the speed of the waves in them
  float set = smoothstep(.28, .78, .55 * noise(vec2(s * .09 + 7., drift * .28)) + .45 * noise(vec2(s * .26, drift * .9 + 3.)));
  float tall = clamp(height / 1.4, .35, 1.2), power = f.y * tall;
  float light = pow(c, mix(3.5, 6., bunch)) * mix(.05 + .38 * set, .2 + .5 * set, bunch) * power;
  float dark = pow(1. - c, 1.6) * (.08 + .24 * set) * power;
  float surf = 70. + 95. * height, spill = smoothstep(surf, surf * .3, f.z) * min(1., f.y * 1.5) * smoothstep(.15, .5, height);
  light = max(light, spill * exp(-3.2 * fract(-phase)) * (.45 + .55 * noise(m / grain + 40.)));
  light = max(light, horses(px / rem / .95) * smoothstep(40., 160., f.z) * .8);
  ink = vec4(vec3(.9, .97, 1.) * light + vec3(0., .05, .12) * dark * (1. - light), light + dark * (1. - light)) * wet;
}`;

export function swell(canvas, ready, level = HOME) { // `ready` hears each time there's a level to draw
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' }), sea = {}, spot = {}, charts = new Map();
  let run = null, on = level;
  const send = (unit, put) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); put(); const how = unit ? gl.LINEAR : gl.NEAREST; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, how], [gl.TEXTURE_MAG_FILTER, how], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  function start() {
    run = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, EVERY], [gl.FRAGMENT_SHADER, DRAW]]) { const s = gl.createShader(kind); gl.shaderSource(s, `#version 300 es\n${code}`); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(run, s); }
    gl.linkProgram(run); gl.useProgram(run);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(gl.getUniformLocation(run, 'water'), 1);
  }
  // Each level has a chart of its own, made the first time it's wanted.
  function use(next) {
    on = next; if (!gl) return;
    const c = charts.get(on);
    if (c) { if (c.wet) ready(); return; }
    const img = new Image(); charts.set(on, {});
    img.onload = () => { charts.set(next, { ...survey(img, next), mask: img }); if (!run) start(); if (next === on) ready(); };
    img.onerror = () => charts.delete(next); // it can try again
    img.src = `${next.photo}-water.webp`;
  }
  if (gl) {
    use(level);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); run = null; }); // it happens when a computer sleeps
    canvas.addEventListener('webglcontextrestored', () => { for (const c of charts.values()) c.water = c.field = null; start(); ready(); });
  }
  function frame(seconds) {
    const chart = charts.get(on);
    if (!run || !spot.width || !chart?.wet) return;
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
    if (sea.dir == null) return;
    const dir = Math.round(sea.dir / 5) * 5, period = Math.min(Math.max(Math.round(sea.period ?? 8), 3), 20);
    const solved = `${dir} ${period}`, { WIDE, TALL, CELL, NX, NY } = chart;
    if (!chart.water) chart.water = send(1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, chart.mask));
    if (!chart.field || chart.solved !== solved) { chart.solved = solved; gl.deleteTexture(chart.field ?? null); chart.field = send(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, NX, NY, 0, gl.RGBA, gl.FLOAT, field(chart, dir, period))); }
    for (const [unit, t] of [chart.field, chart.water].entries()) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
    const { width, height, left, top, rem, dpr } = spot, w = sea.wind, blow = ((w?.dir ?? 0) + 180) * RAD, one = Math.min(Math.max((((w?.dir == null ? 0 : w.speed) - 8) / 18), 0), 1);
    const set = { photo: [left, top, width, height].map(v => v * dpr), way: [-Math.sin(dir * RAD), Math.cos(dir * RAD)], wind: [Math.sin(blow), -Math.cos(blow)], rem: rem * dpr, high: canvas.height, size: [WIDE, TALL], cell: CELL, grain: Math.max(24, .16 * rem * WIDE / width), gap: rem * (.62 + period * .075) * WIDE / width * on.gap, beat: seconds / period, time: seconds, height: sea.h ?? 1, cover: one * one * (3 - 2 * one) * .75 };
    for (const [k, v] of Object.entries(set)) gl[`uniform${v.length ?? 1}f`](gl.getUniformLocation(run, k), ...[v].flat());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return { frame, use, set: next => Object.assign(sea, next), fit(next) { Object.assign(spot, next); canvas.width = next.W * next.dpr; canvas.height = next.H * next.dpr; } };
}
