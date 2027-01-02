// The tide for a day in the weather and sea's card: the sea's surface, with the moon's path over it and, fainter, under it while it's on the far side of the Earth. Then how the high tides go with the moon: the water here runs about 9½ hours behind it, so each high lands about two to four hours ahead of the moon's next passing, and in the picture each crest is just left of a moon.
import { moonAt, sunHeight } from './model.js';
import { light, mix, css, hash } from './sky.js';
import { moonFace } from './icons.js';
import { HOUR, DAY, at12, span, num } from './format.js';

const W = 25, H = 13, SEA = 5.5, SWING = 3, FAR = 4.3, MOON = .95, HALF = 2.35, TALL = 2.6, LOW = 2.5, { PI, abs, min, max, round, sin } = Math; // the picture's in rem on a phone, and grows with the card. `SEA` is how far down the middle of the tide is, `SWING` the most it moves, `FAR` how far from there a moon straight up would be, `HALF` half a label's width and `TALL` its height, and `LOW` the lake's. Its two sides are midnight exactly, so any graph as wide as it is can share its hours
const f = v => +v.toFixed(2), share = (v, all) => `${f(100 * v / all)}%`, height = t => moonAt(t).height;

// When the moon passes: at its highest, and at its lowest, half a day on.
function passes(from, to) {
  const out = []; let [a, b] = [height(from - 600), height(from)];
  for (let t = from; t < to; t += 600) { const c = height(t + 600); if ((b - a) * (c - b) <= 0) out.push({ t: t + 300 * (a - c) / (a - 2 * b + c), up: b > a || b > c, h: b }); [a, b] = [b, c]; }
  return out;
}
// How long before the moon's next passing each high tide comes, in words, to the half hour. Most of the time it's the same for both highs of a day, or half an hour out.
const halves = n => `${n >> 1 || ''}${n % 2 ? '½' : ''}`, hours = n => `${halves(n)} ${n > 2 ? 'hours' : 'hour'}`;
export function leads(highs) {
  const list = highs.map(e => { const p = passes(e.t, e.t + 7 * HOUR).find(p => p.t > e.t); return p && { up: p.up, lead: p.t - e.t }; }).filter(p => p && p.lead >= HOUR / 2 && p.lead <= 6 * HOUR), all = list.map(p => round(p.lead / HOUR * 2)), [least, most] = [min(...all), max(...all)];
  return !list.length ? '' : `High tide comes ${least === most ? 'about ' : `${halves(least)} to `}${hours(most)} before the moon is at its ${list.length > 1 ? 'highest or lowest' : list[0].up ? 'highest' : 'lowest'}.`;
}

// The hours along the bottom of a day's graph, and where each is across it.
export const HOURS = [3, 6, 9, 12, 15, 18, 21], hoursRow = t0 => `<p class="along" aria-hidden="true">${HOURS.map(h => `<span style="left:${share(h, 24)}">${at12(t0 + h * HOUR)}</span>`).join('')}</p>`;
// Today or tomorrow, for one card's graphs. `tell` keeps it right, and builds it only once, so a press doesn't lose its place.
export const daySwitch = { html: '<div class="sets dayed" role="group" aria-label="Which day"><button type="button" data-graph="0">Today</button><button type="button" data-graph="1">Tomorrow</button></div>',
  tell(box, day) { box.querySelectorAll('[data-graph]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.graph === day)); } };

// The day from `t0`, with a line for `now` if that's in it, and when the sea runs into Currimundi Lake if that's `wanted`.
export function tideGraph(tide, t0, now, wanted) {
  const t1 = t0 + DAY; if (tide?.level(t0) == null || tide.level(t1) == null) return '';
  const turns = tide.turns.filter(e => e.t >= t0 && e.t < t1), near = tide.turns.filter(e => e.t > t0 - 7 * HOUR && e.t < t1 + 7 * HOUR), top = max(1.6, ...near.map(e => e.h)), low = min(0, ...near.map(e => e.h));
  const x = t => (t - t0) / (t1 - t0) * W, back = px => t0 + px / W * (t1 - t0), y = v => SEA + ((top + low) / 2 - v) / (top - low) * SWING, sea = t => y(tide.level(min(max(t, t0), t1))), moon = t => SEA - sin(height(t) * PI / 180) * FAR, steps = (n, draw) => Array.from({ length: n + 1 }, (_, i) => draw(t0 + (t1 - t0) * i / n));
  const line = steps(96, t => `${f(x(t))} ${f(sea(t))}`).join('L'), path = steps(96, t => `${f(x(t))} ${f(moon(t))}`).join('L'), ramp = (id, k) => `<linearGradient id="${id}">${steps(48, t => `<stop offset="${f(x(t) / W)}" stop-color="${css(light(sunHeight(t))[k])}"/>`).join('')}</linearGradient>`;
  const faces = passes(t0, t1).map(p => { const px = min(max(x(p.t), MOON + .3), W - MOON - .3); return { ...p, px, py: moon(back(px)) }; });
  // Each label goes on the side of the sea's surface where the moon isn't. It sits as near its turn as it can, clear of the moon's path and of its neighbour.
  const labels = turns.map(e => ({ ...e, sky: height(e.t) < 0, wish: min(max(x(e.t), HALF + .3), W - HALF - .3) })), trail = steps(96, t => [x(t), moon(t)]);
  const place = (e, at) => { const along = [-1, -.5, 0, .5, 1].map(k => sea(back(at + k * HALF))), edge = e.sky ? min(...along) - .6 : max(...along) + .6, [a, b] = e.sky ? [edge - TALL, edge] : [edge, edge + TALL], hit = trail.filter(([p, q]) => abs(p - at) < HALF + .2 && q > a - .15 && q < b + .15).length + 9 * faces.filter(p => abs(p.px - at) < HALF + MOON && p.py > a - MOON && p.py < b + MOON).length; return { at, y: edge, cost: abs(at - e.wish) + 3 * hit }; };
  for (const side of [true, false]) {
    const l = labels.filter(e => e.sky === side), spots = l.map(e => Array.from({ length: 21 }, (_, i) => e.wish + (i - 10) * .25).filter(v => v >= HALF + .3 - 1e-6 && v <= W - HALF - .3 + 1e-6).map(v => place(e, v))); let best = { cost: Infinity };
    (function pick(i, last, cost, took) { if (cost >= best.cost) return; if (i === l.length) { best = { cost, took }; return; } for (const p of spots[i]) if (p.at - last >= 2 * HALF + .2) pick(i + 1, p.at, cost + p.cost, [...took, p]); })(0, -9, 0, []);
    l.forEach((e, i) => Object.assign(e, best.took[i]));
  }
  // When the lake fills, on its own stretch of sea and in the nearest clear spot under it.
  const nx = x(now), here = now >= t0 && now < t1, ny = here && sea(now), boxes = labels.map(e => [e.at - HALF, e.sky ? e.y - TALL : e.y, e.at + HALF, e.sky ? e.y : e.y + TALL]), hit = (a, b, by = 0) => a[0] < b[2] + by && b[0] < a[2] + by && a[1] < b[3] + by && b[1] < a[3] + by;
  const fills = (wanted ? tide.lake.fills : []).filter(s => turns.some(e => e.high && e.t > s.from && e.t < s.to)).map(s => {
    const from = max(s.from, t0), to = min(s.to, t1), words = span(s.from, s.to), mid = (x(from) + x(to)) / 2, moons = faces.map(p => [p.px - MOON, p.py - MOON, p.px + MOON, p.py + MOON]); let best = null;
    for (const lines of [[words], words.split(/ (?=to )/)]) { // its times on one line, or two where it's tight
      const half = max(2.4, max(...lines.map(l => l.length)) * .262), deep = LOW + (lines.length - 1) * 1.18;
      for (let at = half + .3; at <= W - half - .3; at += .25) { const top = max(...[-1, -.5, 0, .5, 1].map(k => sea(back(at + k * half)))) + .45;
        for (let y = top; y <= H - deep - .1; y += .25) { const box = [at - half, y, at + half, y + deep]; if (boxes.some(q => hit(box, q, .15)) || moons.some(q => hit(box, q, .2))) continue;
          const cost = abs(at - mid) + .4 * (y - top) + 2 * (lines.length - 1) + .5 * trail.filter(([p, q]) => p > box[0] && p < box[2] && q > box[1] && q < box[3]).length + (here && abs(nx - at) < half + .3 ? 6 : 0); if (!best || cost < best.cost) best = { at, y, box, lines, cost }; } } }
    if (best) boxes.push(best.box); const n = max(1, round((to - from) / 900)); return { ...best, words, edge: Array.from({ length: n + 1 }, (_, i) => from + (to - from) * i / n).map(t => `${f(x(t))} ${f(sea(t))}`).join('L') };
  });
  const stars = Array.from({ length: 70 }, (_, i) => [hash(i, 3) * W, hash(i, 8) * (SEA - 1), hash(i, 13)]).filter(([px, py]) => sunHeight(back(px)) < -10 && !labels.some(e => e.sky && abs(e.at - px) < HALF + .4 && py > e.y - TALL - .3)).map(([a, b, c]) => `<circle cx="${f(a)}" cy="${f(b)}" r="${f(.03 + .05 * c ** 3)}" opacity="${f(.3 + .6 * c)}"/>`).join('');
  // The line for the card's time stops at the surface where a label's in its way.
  const by = boxes.filter(b => nx > b[0] - .3 && nx < b[2] + .3), from = by.some(b => b[3] <= ny) ? ny : 0, to = by.some(b => b[1] >= ny) ? ny : H;
  // A faint one for each hour along the bottom goes behind everything, and skips the words.
  const rule = h => { const px = h / 24 * W; if (here && abs(px - nx) < .4) return ''; let at = 0, d = ''; for (const [, a, , b] of boxes.filter(b => px > b[0] - .15 && px < b[2] + .15).sort((a, b) => a[1] - b[1])) { if (a - at > .2) d += `M${f(px)} ${f(at)}V${f(a)}`; at = max(at, b); } return H - at > .2 ? `${d}M${f(px)} ${f(at)}V${H}` : d; };
  const ink = e => { const c = light(sunHeight(back(e.at))), [r, g, b] = mix(c[1], c[2], .5); return r * .3 + g * .59 + b * .11 < 125 ? ' night' : ''; };
  return `<div class="ebb" aria-hidden="true"><svg viewBox="0 0 ${W} ${H}"><defs>${ramp('ebb-high', 1)}${ramp('ebb-low', 2)}${ramp('ebb-sea', 5)}<linearGradient id="ebb-down" x2="0" y2="1"><stop offset=".3" stop-color="#021428" stop-opacity="0"/><stop offset="1" stop-color="#021428" stop-opacity=".6"/></linearGradient><linearGradient id="ebb-fade" x2="0" y2="1"><stop stop-color="#000"/><stop offset=".6" stop-color="#fff"/></linearGradient><mask id="ebb-mask"><path d="M0 0H${W}V${H}H0z" fill="url(#ebb-fade)"/></mask><clipPath id="ebb-under"><path d="M${line}L${W} ${H}L0 ${H}z"/></clipPath><clipPath id="ebb-over"><path d="M${line}L${W} 0L0 0z"/></clipPath></defs>
    <path d="M0 0H${W}V${H}H0z" fill="url(#ebb-high)"/><path d="M0 0H${W}V${H}H0z" fill="url(#ebb-low)" mask="url(#ebb-mask)"/><g fill="#fff">${stars}</g>
    <path d="M${path}" class="ebb-way" clip-path="url(#ebb-over)"/><g clip-path="url(#ebb-under)"><path d="M0 0H${W}V${H}H0z" fill="url(#ebb-sea)"/><path d="M0 0H${W}V${H}H0z" fill="url(#ebb-down)"/><path d="M${path}" class="ebb-way down"/></g>
    <path d="${HOURS.map(rule).join('')}" class="ebb-hours"/>${here ? `<path d="M${f(nx)} ${f(from)}V${f(to)}" class="ebb-now"/>` : ''}<path d="M${line}" class="ebb-line"/>${fills.map(s => `<path d="M${s.edge}" class="ebb-fills"/>`).join('')}
    ${faces.map(p => `<g class="ebb-moon${p.up ? '' : ' down'}" transform="translate(${f(p.px)} ${f(p.py)}) rotate(-18)"><circle r="${MOON}" fill="#25395a"/>${moonFace(MOON, moonAt(p.t).age)}</g>`).join('')}
    ${turns.map(e => `<circle cx="${f(x(e.t))}" cy="${f(y(e.h))}" r=".2" fill="#fff" class="ebb-turn"/>`).join('')}${here ? `<circle cx="${f(nx)}" cy="${f(ny)}" r=".42" class="ebb-dot"/>` : ''}</svg>${labels.map(e => `<p class="${e.sky ? `sky${ink(e)}` : 'sea'}" style="left:${share(e.at, W)};top:${share(e.y, H)}"><b>${num(e.h, 1)} m</b>${at12(e.t)}</p>`).join('')}${fills.filter(s => s.at).map(s => `<p class="fill" style="left:${share(s.at, W)};top:${share(s.y, H)}"><b>Lake fills</b>${s.lines.join('<br>')}</p>`).join('')}</div>${hoursRow(t0)}
    ${turns.length ? `<p class="unseen">${turns.map((e, i) => `${e.high ? i ? 'high' : 'High' : i ? 'low' : 'Low'} tide ${num(e.h, 1)} m at ${at12(e.t)}`).join(', then ')}.${fills.map(s => ` Currimundi Lake fills ${s.words}.`).join('')}</p>` : ''}${(w => w && `<p class="means">${w}</p>`)(leads(turns.filter(e => e.high)))}`;
}
