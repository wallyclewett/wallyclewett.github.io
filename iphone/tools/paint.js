// Draws the widgets' instructions in a browser, for preview.html.
import { draw as pose, STILL } from '../../wallyweather/action.js';
import { paintSky } from '../../wallyweather/sky.js';
const NS = 'http://www.w3.org/2000/svg', art = new URL('../widgets/Assets.xcassets/', import.meta.url);
const make = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) if (v != null) e.setAttribute(k, v); e.append(...kids.filter(Boolean)); return e; };
let names = 0, look = 'light'; const define = e => { e.id = `d${++names}`; return `url(#${e.id})`; };
const stops = list => list.map(([offset, c]) => make('stop', { offset, 'stop-color': c }));
// Each kind of instruction: see apple-tv/brain/scene.js. The app's own painter is widgets/Painter.swift.
const KINDS = {
  i: n => { const e = make('image', { width: n.w, height: n.h, href: `${art}${n.n}.imageset/${n.n}.jpg`, preserveAspectRatio: 'none' }); if (look === 'glass') e.style.filter = 'grayscale(1)'; return e; },
  g: (n, own) => { const e = make('g', {}, ...n.k.map(k => node(k, own))); if (n.clip) { const [x, y, width, height, rx] = n.clip, c = make('clipPath', {}, make('rect', { x, y, width, height, rx })); own.append(c); e.setAttribute('clip-path', define(c)); } return e; },
  b: (n, own) => { let fill = n.f; if (n.glow) { const g = make('radialGradient', {}, ...stops(n.glow)); own.append(g); fill = define(g); }
    const e = make('rect', { width: n.w, height: n.h, rx: Math.min(n.r, n.w / 2, n.h / 2), fill, stroke: n.edge?.[0], 'stroke-width': n.edge?.[1] }); if (n.shade) e.style.filter = `drop-shadow(0 ${n.shade[1]}px ${n.shade[2] / 2}px ${n.shade[0]})`; return e; },
  p: (n, own) => { let ramp; if (n.ramp) { const [a, b, list, flat] = n.ramp, g = make('linearGradient', { gradientUnits: 'userSpaceOnUse', ...(flat ? { x1: a, x2: b, y1: 0, y2: 0 } : { x1: 0, x2: 0, y1: a, y2: b }) }, ...stops(list)); own.append(g); ramp = define(g); }
    return make('path', { d: n.d, fill: ramp && !n.w ? ramp : n.f ?? 'none', stroke: n.w ? ramp ?? n.c : null, 'stroke-width': n.w, 'stroke-dasharray': n.dash?.join(' '), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); },
  w: n => { const e = make('text', { 'text-anchor': ['start', 'middle', 'end'][2 * (n.a ?? 0)], fill: n.f ?? '#fff', 'font-family': n.face === 'semi' ? 'Barlow Semi' : 'Barlow', 'font-size': n.z, 'font-weight': n.w ?? 500, 'letter-spacing': n.track ? n.track * n.z : null }, n.s); if (n.shade) e.style.filter = `drop-shadow(0 ${n.shade[1]}px ${n.shade[2] / 2}px ${n.shade[0]})`; return e; },
  a: n => { const c = Object.assign(document.createElement('canvas'), { width: n.w * 4, height: n.w * 4 }), g = c.getContext('2d'); c.style.cssText = `width:${n.w}px;height:${n.w}px;border-radius:50%;display:block`; g.scale(c.width / 48, c.width / 48); pose(g, n.n, STILL[n.n], '#fff');
    g.globalCompositeOperation = 'source-in'; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = n.f ?? '#fff'; g.fillRect(0, 0, c.width, c.width); return make('foreignObject', { width: n.w, height: n.w }, c); },
  s: n => { const c = document.createElement('canvas'), q = n.sky, at = (l, t, gap) => { const f = Math.min(Math.max((t - q.from) / gap, 0), l.length - 1), i = Math.min(Math.floor(f), l.length - 2); return l[i] == null || l[i + 1] == null ? l[i] : l[i] + (l[i + 1] - l[i]) * (f - i); };
    c.style.cssText = `width:${n.w}px;height:${n.h}px;display:block`; const e = make('foreignObject', { width: n.w, height: n.h }, c);
    setTimeout(() => paintSky(c, { t0: q.from, t1: q.to, horizon: q.horizon, rem: q.rem, scale: 2, sea: () => 999, at: t => ({ ...Object.fromEntries(['cloud', 'low', 'mid', 'high', 'rain'].map(k => [k, at(q[k], t, 3600)])), wave: null, period: null }) })); return e; },
};
const node = (n, own) => { const e = KINDS[n.t](n, own); e.style.transform = `translate(${n.x ?? 0}px,${n.y ?? 0}px)${n.t === 'g' && n.r ? ` rotate(${n.r}deg)` : ''}${n.t === 'g' && n.s ? ` scale(${n.s})` : ''}`; if (n.o != null) e.style.opacity = n.o; return e; };

// One widget, `w` by `h` points, from what the brain says of it: { back, k }.
export function drawing(parts, w, h, as, say) {
  look = as; const own = make('defs');
  return make('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img', 'aria-label': say }, own, ...[...parts.back, ...parts.k].map(n => node(n, own)));
}
