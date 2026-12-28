// Real clouds over the beaches: the last 40 minutes from the Himawari-9 weather satellite, as a loop.
// It takes a picture every ten minutes, saved about fifteen minutes later, and sees 1 km to a dot. So the satellite says where the cloud
// is, how thick, and which way it's going, and this draws puffs to match, about the size real ones are.
import { COAST, CELL, NX, NY, COARSE, EVERY, PX, PY, TILE } from './coast.js';
import { clock } from './format.js';
import { sunWay } from './model.js';

const STEP = 600, LATE = 720;              // seconds between pictures, and the soonest one turns up
const PACE = 20, REST = 3000, SWAP = 1500, MOST = 5; // the loop runs 20 times as fast as the sky, rests on the newest, then melts back to the start
const { min, max, abs, floor, hypot } = Math, ease = (a, b, v) => { const u = min(max((v - a) / (b - a), 0), 1); return u * u * (3 - 2 * u); };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const canCloud = [globalThis.Worker, globalThis.DecompressionStream, globalThis.OffscreenCanvas, globalThis.WebGL2RenderingContext].every(Boolean);

/* ---------- The helper that reads the pictures ---------- */
let helper, asked = 0;
const waiting = new Map();
function ask(...job) {
  if (!helper) {
    helper = new Worker(new URL('satellite.js', import.meta.url), { type: 'module' });
    helper.onmessage = ({ data: [id, answer, wrong] }) => { const [yes, no] = waiting.get(id); waiting.delete(id); wrong ? no(new Error(wrong)) : yes(answer); };
    helper.onerror = e => { helper.terminate(); helper = null; for (const [, no] of waiting.values()) no(new Error(e.message ?? 'the helper would not start')); waiting.clear(); };
  }
  return new Promise((yes, no) => { waiting.set(++asked, [yes, no]); helper.postMessage([asked, ...job]); });
}
// Which way the clouds near the beaches went, in metres each ten minutes: the closer an answer, the more it counts.
function settle(raws) {
  let u = 0, v = 0, n = 1e-9;
  for (const [raw, much] of raws) for (let i = 0; i < PX * PY; i++) {
    const far = hypot((i % PX + .5) * COARSE * EVERY * CELL + COAST.west, (floor(i / PX) + .5) * COARSE * EVERY * CELL + COAST.north) / 2e4, w = much * min(raw[i * 3 + 2], .04) / (1 + far * far) ** 3;
    u += w * raw[i * 3]; v += w * raw[i * 3 + 1]; n += w;
  }
  return [u, v].map(d => d / n * COARSE * CELL);
}

/* ---------- Drawing ---------- */
// Where the light comes from: how far off a cloud 800 m up throws its shadow, back towards the sun, and how dark. At night, from the top left.
function lamp(t) {
  const [east, south, up] = sunWay(t), day = ease(.03, .2, up), far = 800 / max(up, .1), [x, y] = [east * far * day - 420 * (1 - day), south * far * day - 420 * (1 - day)], k = min(1, 900 / hypot(x, y));
  return [x * k, y * k, .2 + .26 * day];
}
const FLAT = 'in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const DRAW = `precision highp float; precision highp sampler2DArray;
uniform sampler2DArray cloud; uniform sampler2D puff; uniform vec3 map; uniform vec2 go, trail; uniform vec3 sun; uniform float high, slot, part, melt, show, age, veil;
out vec4 ink;
float at(vec2 m, float n) { // the satellite's dots, joined with a smooth curve
  vec2 p = (m - vec2(${COAST.west}., ${COAST.north}.)) / ${CELL}. - .5, i = floor(p), f = p - i, g = 1. - f;
  vec2 a = g * g * g / 6., b = (4. - 6. * f * f + 3. * f * f * f) / 6., d = f * f * f / 6., c = 1. - a - b - d, l = a + b, r = c + d, s = i - .5 + b / l, e = i + 1.5 + d / r;
  vec2 k = 1. / vec2(${NX}., ${NY}.);
  return (texture(cloud, vec3(vec2(s.x, s.y) * k, n)).r * l.x + texture(cloud, vec3(vec2(e.x, s.y) * k, n)).r * r.x) * l.y + (texture(cloud, vec3(vec2(s.x, e.y) * k, n)).r * l.x + texture(cloud, vec3(vec2(e.x, e.y) * k, n)).r * r.x) * r.y;
}
float near(vec2 m, float n) { return texture(cloud, vec3((m - vec2(${COAST.west}., ${COAST.north}.)) / ${CELL}. / vec2(${NX}., ${NY}.), n)).r; } // quicker, for shadows
float thick(vec2 m) { // each picture slid towards the other, and one faded into the next
  float now = mix(at(m - go * part, slot), at(m + go * (1. - part), slot + 1.), part);
  return melt > 0. ? mix(now, at(m, 0.), melt) : now;
}
// Puffs, drifting with the cloud and slowly changing shape: two sizes laid over each other, a little bent.
vec2 bend(vec2 q) { return vec2(texture(puff, q / 14e3 + age * .004, 1.).r, texture(puff, q.yx / 14e3 - age * .004, 1.).r) - .5; }
float heap(vec2 q, vec2 w, float blur) { return .74 * texture(puff, (q + w * 420.) / 7300., blur).r + .26 * texture(puff, mat2(.8, .6, -.6, .8) * (q + w * 160.) / 2900. + age * .013, blur).r; }
float even(float h) { return 1. / (1. + exp(8. * (.5 - h))); } // so half of it is above a half, and so on
void main() {
  vec2 m = (vec2(gl_FragCoord.x, high - gl_FragCoord.y) - map.xy) * map.z, q = m - trail, w = bend(q), up = normalize(sun.xy), far = m + sun.xy;
  float c = thick(m), h = heap(q, w, 0.), d = even(h) - 1. + c; // how far the puffs stand up here
  float body = smoothstep(0., .34, d), a = (.12 * c + body * (.72 + .06 * c)) * veil;
  float slope = h - heap(q + up * 45., w, 0.), hill = h - heap(q + up * 200., w, 1.), crease = h - heap(q, w, 3.); // each lobe is lit on the sunny side, and dark where it meets the next
  float light = clamp(.58 + 2.2 * slope + 1.3 * hill + 1.2 * min(crease, .09) + .26 * smoothstep(0., .6, d), 0., 1.);
  float over = even(heap(far - trail, bend(far - trail), 2.)) - 1. + mix(near(far - go * part, slot), near(far + go * (1. - part), slot + 1.), part);
  float shade = sun.z * smoothstep(-.1, .4, over) * (1. - a) * (1. - melt * .5);
  ink = vec4(mix(vec3(.42, .5, .6), vec3(1.), light) * a, a + shade) * show;
}`;

// `say` gets the time of the picture on show, or what's wrong.
export function clouds(canvas, say) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' }), spot = {}, known = {}, skipped = new Set();
  let on = false, shots = [], loop = [], busy = false, fails = 0, next = 0, run = null, broken = !gl, sent = false, drawn = '', show = 0, t = 0, rest = 0, said = '', tile = null, making = false, trail = [0, 0].map(() => Math.random() * 1e5), age = 0;

  /* The pictures: newest first, three at a time, then each new one as it turns up. */
  async function refresh(soon) { // `soon` when the internet has just come back
    const now = Date.now() / 1000;
    if (!on || busy || broken || now < next && !soon || document.hidden) return;
    busy = true;
    if (!tile && !making) { making = true; ask('puffs').then(p => { tile = p; drawn = ''; }, () => { making = false; }); }
    const newest = floor((now - LATE) / STEP) * STEP, oldest = newest - (MOST - 1) * STEP, want = Array.from({ length: MOST }, (_, i) => newest - i * STEP).filter(t => !skipped.has(t) && !shots.some(s => s.t === t));
    const old = t && t < oldest ? oldest - STEP : oldest; // the one on show stays until the loop has passed it
    if (shots[0]?.t < old) { shots = shots.filter(s => s.t >= old); join(); }
    let wrong = null;
    await Promise.all([1, 2, 3].map(async () => {
      while (on && !wrong && want.length) {
        const t = want.shift();
        try {
          const p = await ask('picture', t, known);
          if (p) { shots = [...shots, p].sort((a, b) => a.t - b.t); join(); } else if (t < newest - STEP) skipped.add(t);
        } catch (e) { wrong ??= e; }
      }
    }));
    busy = false;
    if (wrong) console.warn('clouds', wrong);
    if (wrong || on && !shots.length) next = Date.now() / 1000 + 60 * 2 ** min(fails++, 3); else fails = 0;
    join();
    if (on && !wrong && want.length) refresh(true); // switched off and on again partway
  }
  // The loop is the run of pictures up to the newest. A gap only breaks it while the missing one may still be on its way.
  function join() {
    loop = shots.slice(max(shots.findLastIndex((s, i) => i && s.t - shots[i - 1].t > STEP && busy), 0));
    loop.forEach((s, i) => {
      const b = loop[i + 1]; if (!b || s.to === b.t) return;
      s.to = b.t; s.raw = null; ask('drift', s.small, b.small, (b.t - s.t) / STEP).then(raw => { if (s.to === b.t) { s.raw = raw; sent = false; drawn = ''; } }, () => { s.to = null; });
    });
    sent = false; drawn = ''; if (on) tell();
  }
  function tell() {
    const near = loop.filter(s => abs(s.t - t) < STEP), text = broken ? 'No data' : near.length ? near.every(s => s.much < .03) ? 'Clear' : clock(floor(t / STEP) * STEP).split(' ')[0] : busy || !fails ? 'Loading' : navigator.onLine ? 'No data' : 'Offline'; // short, to leave room for the names
    if (text !== said) say(said = text);
  }

  /* The loop. */
  function start() {
    run = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, FLAT], [gl.FRAGMENT_SHADER, DRAW]]) { const s = gl.createShader(kind); gl.shaderSource(s, `#version 300 es\n${code}`); gl.compileShader(s); gl.attachShader(run, s); }
    gl.linkProgram(run);
    if (!gl.getProgramParameter(run, gl.LINK_STATUS) && !gl.isContextLost()) { console.warn('clouds', gl.getProgramInfoLog(run)); broken = true; return; }
    gl.useProgram(run);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    [['cloud', gl.TEXTURE_2D_ARRAY, gl.CLAMP_TO_EDGE], ['puff', gl.TEXTURE_2D, gl.REPEAT]].forEach(([name, kind, edge], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, gl.createTexture()); gl.uniform1i(gl.getUniformLocation(run, name), unit);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, unit ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, edge], [gl.TEXTURE_WRAP_T, edge]]) gl.texParameteri(kind, k, v);
    });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, TILE, TILE, 0, gl.RED, gl.UNSIGNED_BYTE, tile); gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.R8, NX, NY, MOST + 1);
    sent = false;
  }
  function send() {
    loop.forEach((s, i) => {
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, NX, NY, 1, gl.RED, gl.UNSIGNED_BYTE, s.thick);
      s.go = settle([[-1, .5], [0, 1], [1, .5]].map(([d, w]) => [loop[i + d]?.raw, w]).filter(l => l[0]));
    });
    sent = true;
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); run = null; drawn = ''; canvas.style.visibility = 'hidden'; }); // or the browser paints it white
  canvas.addEventListener('webglcontextrestored', () => { canvas.style.visibility = ''; });
  function draw(melt) {
    const i = max(0, loop.findLastIndex(s => s.t <= t)), a = loop[i], b = loop[i + 1], look = [t.toFixed(1), melt, show].join();
    if (look === drawn || gl.isContextLost() || !tile) return; // nothing has moved
    if (!run) start();
    if (broken) return;
    if (!sent) send();
    const k = canvas.width / spot.W, from = b ? a : loop[i - 1] ?? a, gap = ((b ?? a).t - from.t) / STEP;
    const set = { map: [spot.x * k, spot.y * k, 1 / (spot.k * k)], high: canvas.height, slot: b ? i : max(i - 1, 0), part: b ? (t - a.t) / (b.t - a.t) : i ? 1 : 0, go: from.go.map(v => v * gap), trail, sun: lamp(t), melt, show, age, veil: 1 - .32 * ease(.5, .95, b ? a.much + (b.much - a.much) * (t - a.t) / (b.t - a.t) : a.much) };
    gl.viewport(0, 0, canvas.width, canvas.height);
    for (const [name, v] of Object.entries(set)) gl[`uniform${v.length ?? 1}f`](gl.getUniformLocation(run, name), ...[v].flat());
    gl.drawArrays(gl.TRIANGLES, 0, 3); drawn = look;
  }
  return {
    turn(yes) { on = yes; said = ''; if (yes) { next = 0; refresh(); tell(); } },
    know(facts) { for (const k in facts) if (facts[k] != null) known[k] = facts[k]; }, // the sea's temperature and the air's
    fit(next) { Object.assign(spot, next); const k = min(next.dpr, 1.5); canvas.width = next.W * k; canvas.height = next.H * k; drawn = ''; },
    refresh,
    move(gone) { // milliseconds since the last time
      if (broken || !spot.W) return;
      if (!loop.length || !tile) { if (drawn) { gl.clear(gl.COLOR_BUFFER_BIT); drawn = ''; } show = t = 0; return; }
      const last = loop.at(-1).t, on = gone / 1000 * PACE; let melt = 0;
      show = calm.matches ? 1 : min(1, show + gone / 900);
      if (!t || calm.matches) { t = last; rest = REST; } // the newest first
      else if (t < last) {
        const go = loop.findLast(s => s.t <= t)?.go ?? [0, 0];
        t = min(max(t, loop[0].t) + on, last); trail = trail.map((v, i) => v + go[i] * on / STEP); age += on / STEP; rest = REST;
      } else if (loop.length > 2) { rest -= gone; melt = ease(SWAP, 0, max(rest, 0)); if (rest <= 0) { t = loop[0].t; melt = 0; } }
      draw(melt); tell();
    },
  };
}
