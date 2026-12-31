// Draws the rain on the radar card at any moment and at any zoom, on the graphics chip. Between two pictures the rain slides along its arrows
// while one picture turns into the next, so a shower moves and grows instead of blinking. For the hour ahead the newest picture follows them on.
import { WIDE } from './rain.js';
import { inks } from './shots.js';
import { FEW } from './flow.js';

export const SLOTS = 15; // how many pictures it holds of each kind: two hours of them, and room for the next to arrive
const DRY = 9, HALF = WIDE / 2; // what a dry dot counts as beside a wet one, so the edges come out soft
const FLAT = 'in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const DRAW = `precision highp float; precision highp sampler2DArray;
uniform sampler2DArray close, wide, wind; uniform sampler2D ink; uniform vec2 mid, a, b; uniform float high, size, sharp, part, arrows, ahead, show;
out vec4 dye;
float soft(sampler2DArray s, vec2 at, float n) { // the picture's dots, joined with a smooth curve
  vec2 p = at - .5, i = floor(p), f = p - i, g = 1. - f, a = g * g * g / 6., b = (4. - 6. * f * f + 3. * f * f * f) / 6., d = f * f * f / 6., c = 1. - a - b - d, l = a + b, r = c + d;
  vec2 u = (i - .5 + b / l) / ${WIDE}., v = (i + 1.5 + d / r) / ${WIDE}.;
  return ((texture(s, vec3(u.x, u.y, n)).r * l.x + texture(s, vec3(v.x, u.y, n)).r * r.x) * l.y + (texture(s, vec3(u.x, v.y, n)).r * l.x + texture(s, vec3(v.x, v.y, n)).r * r.x) * r.y) * 255.;
}
float inside(vec2 p) { vec2 e = min(p, ${WIDE}. - p); return min(e.x, e.y); }
// How strong the rain is at a spot, in the wider picture's dots. \`n\` is where that picture and the closer one are kept, or -1 while there isn't a closer one. It goes on top, and fades out at its edges.
float rain(vec2 p, vec2 n) {
  vec2 q = (p - ${HALF}.) * 2. + ${HALF}.; float k = n.y < 0. ? 0. : smoothstep(2., 26., inside(q)) * sharp;
  float far = k < 1. ? mix(${DRY}., soft(wide, p, n.x), smoothstep(0., 4., inside(p))) : ${DRY}.; return k > 0. ? mix(far, soft(close, q, n.y), k) : far;
}
vec2 arrow(vec2 p) { return texture(wind, vec3(p / ${WIDE}., arrows)).xy; }
void main() {
  vec2 p = (vec2(gl_FragCoord.x, high - gl_FragCoord.y) - mid) * size + ${HALF}.; float v;
  if (ahead > 0.) { for (int i = 0; i < 6; i++) p -= arrow(p) * clamp(ahead - float(i), 0., 1.); v = rain(p, a); }
  else if (part > 0.) { vec2 g = arrow(p); v = mix(rain(p - g * part, a), rain(p + g * (1. - part), b), part); }
  else v = rain(p, a);
  vec4 c = texture(ink, vec2((v * 4. + .5) / ${inks.length / 4}., .5)); dye = vec4(c.rgb * c.a, c.a) * show;
}`;

// `again` hears that the graphics chip has been reset, as it is when a phone sleeps, so everything has to be sent again.
export function showers(canvas, again) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return null;
  let run = null, at = {}, drawn = '';
  const array = (unit, kind, wide, deep) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); smooth(gl.TEXTURE_2D_ARRAY); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, kind, wide, wide, deep); };
  const smooth = kind => { for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(kind, k, v); };
  function start() {
    run = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, FLAT], [gl.FRAGMENT_SHADER, DRAW]]) { const s = gl.createShader(kind); gl.shaderSource(s, `#version 300 es\n${code}`); gl.compileShader(s); gl.attachShader(run, s); }
    gl.linkProgram(run); if (!gl.getProgramParameter(run, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(run) || 'the rain would not draw');
    gl.useProgram(run); at = new Proxy({}, { get: (all, k) => all[k] ??= gl.getUniformLocation(run, k) });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    ['wide', 'close'].forEach((name, unit) => { array(unit, gl.R8, WIDE, SLOTS); gl.uniform1i(at[name], unit); }); array(2, gl.RG16F, FEW, SLOTS); gl.uniform1i(at.wind, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); smooth(gl.TEXTURE_2D); gl.uniform1i(at.ink, 3);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, inks.length / 4, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(inks.buffer)); drawn = '';
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); run = null; canvas.style.visibility = 'hidden'; }); // or the browser paints it white
  canvas.addEventListener('webglcontextrestored', () => { canvas.style.visibility = ''; start(); again(); });
  start();
  return {
    // One picture, into its slot. `far` is 1 for a wider one.
    put(slot, far, d) { if (!run) return; for (let i = 0; i < d.length; i++) if (!d[i]) d[i] = DRY; gl.activeTexture(gl.TEXTURE0 + 1 - far); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, slot, WIDE, WIDE, 1, gl.RED, gl.UNSIGNED_BYTE, d); drawn = ''; },
    aim(slot, { x, y }) { if (!run) return; const v = new Float32Array(FEW * FEW * 2); for (let i = 0; i < x.length; i++) { v[i * 2] = x[i]; v[i * 2 + 1] = y[i]; } gl.activeTexture(gl.TEXTURE2); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, slot, FEW, FEW, 1, gl.RG, gl.FLOAT, v); drawn = ''; },
    draw(set) { // everything the drawing goes by, so it only draws when something has changed
      const look = Object.values(set).flat().map(v => +v.toFixed(3)).join(); if (!run || look === drawn || gl.isContextLost()) return; drawn = look;
      gl.viewport(0, 0, canvas.width, canvas.height); for (const [k, v] of Object.entries({ high: canvas.height, ...set })) gl[`uniform${v.length ?? 1}f`](at[k], ...[v].flat());
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
