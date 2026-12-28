// Real clouds over the coast: the last two hours from the Himawari-9 weather satellite, as a loop.
// It takes a picture every ten minutes, saved about fifteen minutes later. Between pictures satellite.js works out which way each bit
// of cloud went, and this slides it along, so the loop flows.
import { NX, NY, COARSE, PX, PY } from './coast.js';
import { clock } from './format.js';

const STEP = 600, LATE = 720;              // seconds between pictures, and the soonest one turns up
const PACE = 600, REST = 3000, SWAP = 700; // the loop runs 600 times as fast as the sky, rests on the newest, then melts back to the start
const { min, max, floor, exp } = Math, ease = (a, b, v) => { const u = min(max((v - a) / (b - a), 0), 1); return u * u * (3 - 2 * u); };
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
// Steadies the answers over their neighbours, in space and time. In cells for each ten minutes.
function settle(raws) {
  const out = new Float32Array(PX * PY * 2), R = 3;
  for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) {
    let u = 0, v = 0, n = 1e-6;
    for (const [raw, much] of raws) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
      const X = x + k, Y = y + j; if (X < 0 || Y < 0 || X >= PX || Y >= PY) continue;
      const i = (Y * PX + X) * 3, w = much * min(raw[i + 2], .04) * exp(-(j * j + k * k) / 3); u += w * raw[i]; v += w * raw[i + 1]; n += w;
    }
    out[(y * PX + x) * 2] = u / n * COARSE; out[(y * PX + x) * 2 + 1] = v / n * COARSE;
  }
  return out;
}

/* ---------- Drawing ---------- */
const FLAT = 'in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const DRAW = `precision highp float; precision highp sampler2DArray;
uniform sampler2DArray cloud, drift; uniform vec4 map; uniform vec2 size; uniform float high, slot, part, gap, melt, show;
out vec4 ink;
float at(vec2 m, float n) { return texture(cloud, vec3(m / size, n)).r; }
float thick(vec2 m, vec2 go) { // each picture slid towards the other, and one faded into the next
  float now = mix(at(m - go * part * gap, slot), at(m + go * (1. - part) * gap, slot + 1.), part);
  return melt > 0. ? mix(now, at(m, 0.), melt) : now;
}
void main() {
  vec2 m = (vec2(gl_FragCoord.x, high - gl_FragCoord.y) - map.xy) * map.zw, go = texture(drift, vec3(m / size, slot)).rg, sun = vec2(-.6, -.8); // in cells
  float a = thick(m, go), lit = thick(m + sun * 2., go), above = thick(m + sun * 6., go);
  vec3 c = mix(vec3(.86, .91, .96), vec3(1.), smoothstep(.1, .7, a)) + clamp((a - lit) * .5, -.12, .12); // sunlit on the upper left
  float shade = .5 * smoothstep(.05, .8, above) * (1. - a);
  ink = vec4(clamp(c, 0., 1.) * a, a + shade) * show;
}`;

// `say` gets the time of the picture on show, or what's wrong. `most` is how many pictures make the loop.
export function clouds(canvas, most, say) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' }), spot = {}, known = {}, skipped = new Set();
  let on = false, shots = [], loop = [], busy = false, fails = 0, next = 0, run = null, broken = !gl, sent = false, drawn = '', show = 0, t = 0, rest = 0, said = '';

  /* The pictures: newest first, three at a time, then each new one as it turns up. */
  async function refresh(soon) { // `soon` when the internet has just come back
    const now = Date.now() / 1000;
    if (!on || busy || broken || now < next && !soon || document.hidden) return;
    busy = true;
    const newest = floor((now - LATE) / STEP) * STEP, oldest = newest - (most - 1) * STEP, want = Array.from({ length: most }, (_, i) => newest - i * STEP).filter(t => !skipped.has(t) && !shots.some(s => s.t === t));
    if (shots[0]?.t < oldest) { shots = shots.filter(s => s.t >= oldest); join(); }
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
    const text = broken ? 'Not available' : loop.length ? clock(floor((t || loop.at(-1).t) / STEP) * STEP) : busy || !fails ? 'Loading…' : navigator.onLine ? 'Not available' : 'No internet';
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
    [['cloud', gl.R8, NX, NY], ['drift', gl.RG16F, PX, PY]].forEach(([name, how, wide, tall], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, how, wide, tall, most);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
      gl.uniform1i(gl.getUniformLocation(run, name), unit);
    });
    sent = false;
  }
  function send() {
    loop.forEach((s, i) => {
      gl.activeTexture(gl.TEXTURE0); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, NX, NY, 1, gl.RED, gl.UNSIGNED_BYTE, s.thick);
      gl.activeTexture(gl.TEXTURE1); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, PX, PY, 1, gl.RG, gl.FLOAT, settle([[-1, .5], [0, 1], [1, .5]].map(([d, w]) => [loop[i + d]?.raw, w]).filter(l => l[0])));
    });
    sent = true;
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); run = null; drawn = ''; canvas.style.visibility = 'hidden'; }); // or the browser paints it white
  canvas.addEventListener('webglcontextrestored', () => { canvas.style.visibility = ''; });
  function draw(melt) {
    const i = max(0, loop.findLastIndex(s => s.t <= t)), a = loop[i], b = loop[i + 1], look = [t.toFixed(1), melt, show].join();
    if (look === drawn || gl.isContextLost()) return; // nothing has moved
    if (!run) start();
    if (broken) return;
    if (!sent) send();
    const k = canvas.width / spot.W, set = { map: [spot.left * k, spot.top * k, NX / (spot.width * k), NY / (spot.height * k)], size: [NX, NY], high: canvas.height, slot: b ? i : max(i - 1, 0), part: b ? (t - a.t) / (b.t - a.t) : i ? 1 : 0, gap: ((b ?? a).t - (b ? a : loop[i - 1] ?? a).t) / STEP, melt, show };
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
      if (!loop.length) { if (drawn) { gl.clear(gl.COLOR_BUFFER_BIT); drawn = ''; show = t = 0; } return; }
      const first = loop[0].t, last = loop.at(-1).t; let melt = 0;
      show = calm.matches ? 1 : min(1, show + gone / 900);
      if (calm.matches || loop.length < 3) t = last;
      else if (rest > 0) { rest -= gone; melt = ease(SWAP, 0, max(rest, 0)); if (rest <= 0) { t = first; melt = 0; } }
      else { t = max(t, first) + gone / 1000 * PACE; if (t >= last) { t = last; rest = REST; } }
      draw(melt); tell();
    },
  };
}
