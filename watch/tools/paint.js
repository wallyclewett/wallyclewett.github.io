// Draws the watch's instructions in a browser, to try them without a watch. The app's own painter is shared/Picture.swift. Each kind of instruction: see apple-tv/brain/scene.js.
import { draw as pose, STILL } from '../../wallyweather/action.js';
import '../../wallyweather/moves.js'; // the shore's five
export const FACE = 'ui-rounded, "SF Pro Rounded", "Nunito Variable", system-ui, sans-serif';
const NS = 'http://www.w3.org/2000/svg', make = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) if (v != null) e.setAttribute(k, v); e.append(...kids.filter(Boolean)); return e; };
let names = 0; const define = e => { e.id = `w${++names}`; return `url(#${e.id})`; };
const drawn = new Map(); // each activity's still picture, in one colour
function figure(name, colour) {
  const key = `${name} ${colour}`; if (drawn.has(key)) return drawn.get(key);
  const c = Object.assign(document.createElement('canvas'), { width: 288, height: 288 }), g = c.getContext('2d'); g.scale(6, 6); pose(g, name, STILL[name], '#fff');
  g.globalCompositeOperation = 'source-in'; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = colour; g.fillRect(0, 0, 288, 288); drawn.set(key, c.toDataURL()); return drawn.get(key);
}
// `inks` is one of the three ways a colour can look: see brain/inks.js. With `yours`, what's marked `tint` is in that colour, as the watch does on a face of one colour.
export function drawing(k, w, h, inks, { yours = null, say = '' } = {}) {
  const own = make('defs'), tone = (c, mine) => { const v = inks[c] ?? c; return mine && yours && v?.startsWith('#ffffff') ? yours + v.slice(7) : v; }, stops = (list, mine) => list.map(([offset, c]) => make('stop', { offset, 'stop-color': tone(c, mine) }));
  const KINDS = {
    g: (n, mine) => { const e = make('g', {}, ...n.k.map(q => node(q, mine))); if (n.clip) { const [x, y, width, height, rx] = n.clip, c = make('clipPath', {}, make('rect', { x, y, width, height, rx })); own.append(c); e.setAttribute('clip-path', define(c)); } return e; },
    b: (n, mine) => make('rect', { width: n.w, height: n.h, rx: Math.min(n.r, n.w / 2, n.h / 2), fill: tone(n.f, mine), stroke: n.edge && tone(n.edge[0], mine), 'stroke-width': n.edge?.[1] }),
    p: (n, mine) => { let ramp; if (n.ramp) { const [y1, y2, list] = n.ramp, g = make('linearGradient', { gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1, y2 }, ...stops(list, mine)); own.append(g); ramp = define(g); }
      return make('path', { d: n.d, fill: ramp && !n.w ? ramp : n.f ? tone(n.f, mine) : 'none', stroke: n.w ? ramp ?? tone(n.c, mine) : null, 'stroke-width': n.w, 'stroke-dasharray': n.dash?.join(' '), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); },
    w: (n, mine) => { const e = make('text', { 'text-anchor': ['start', 'middle', 'end'][2 * (n.a ?? 0)], fill: tone(n.f ?? 'ink', mine), 'font-size': n.z, 'font-weight': n.w ?? 500 }, n.s); e.style.fontFamily = FACE; return e; },
    a: (n, mine) => { const e = make('image', { width: n.w, height: n.w, href: figure(n.n, tone(n.f ?? 'ink', mine).slice(0, 7)) }), o = tone(n.f ?? 'ink', mine).slice(7); if (o) e.setAttribute('opacity', parseInt(o, 16) / 255); return e; },
  };
  const node = (n, mine) => { mine ||= !!n.tint; const e = KINDS[n.t](n, mine); if (n.x || n.y || n.r || n.s) e.setAttribute('transform', `translate(${n.x ?? 0} ${n.y ?? 0})${n.t === 'g' && n.r ? ` rotate(${n.r})` : ''}${n.t === 'g' && n.s ? ` scale(${n.s})` : ''}`); if (n.o != null) e.setAttribute('opacity', n.o); return e; };
  return make('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img', 'aria-label': say }, own, ...k.map(n => node(n, false)));
}
