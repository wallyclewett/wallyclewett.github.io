// The small map on an activity's card: the walks, the path, playgrounds, ramps or jetties, on the photo from the big map's second level.
// Point at a spot, or press near one, and it says what's there.
import { PATH, STRETCHES, STOPS, GYM, SPOTS, EDGE, NOTES } from './places.js';
import { activityIcon, draw, STILL } from './action.js';

// It's laid out 450 dots across, where every word has its own clear spot, then the whole thing is scaled to fit. An em is 16 of those dots.
const WIDE = 450, WEST = -2700, NORTH = -5420, K = WIDE / 5180, EM = 16, FULL = [0, 808], WATER = [332, 533]; // how far down it starts, and how tall it is: the ramps and jetties have no need of the suburbs further north
const X = x => (x - WEST) * K, Y = y => (y - NORTH) * K, em = v => `${(v / EM).toFixed(2)}em`, to = v => v.toFixed(1);
export const mapped = a => Object.hasOwn(SPOTS, a);

// The small ones share a picture of their icon holding still.
const small = {}; export const still = a => small[a] ??= (() => {
  const c = document.createElement('canvas'), pen = (c.width = c.height = 96, c.getContext('2d')); pen.scale(2, 2); draw(pen, a, STILL[a], '#fff');
  return `<img src="${c.toDataURL()}" alt="">`;
})();
const line = (points, cls) => `<path class="${cls}" d="M${points.map(([x, y]) => `${to(X(x))} ${to(Y(y))}`).join('L')}"/>`;
const stop = (x, y) => `<circle cx="${to(X(x))}" cy="${to(Y(y))}" r="5"/>`;
const words = (x, y, [name, say, side = 1, dx = 19, dy = say ? -1 : 5.5], cls = '') => { // each bit of small print has a line of its own
  const left = to(X(x) + (side || 1) * dx);
  return `<text class="${cls}" x="${left}" y="${to(Y(y) + dy)}" text-anchor="${side > 0 ? 'start' : side < 0 ? 'end' : 'middle'}">${name}${say ? [].concat(say).map(s => `<tspan class="say" x="${left}" dy="16">${s}</tspan>`).join('') : ''}</text>`;
};
// Which way to ride first: arrows on straight bits of the path with no words over them.
const ALONG = [[-1246, 3017], [-856, 1753], [-884, 971], [-737, 90], [458, -297], [951, -459], [1409, -816], [1788, -1632], [1739, -2133], [905, -2600], [744, -3390], [592, -3948], [549, -4449]];
const arrows = way => ALONG.map(([x, y]) => {
  const i = PATH.reduce((a, [p, q], i) => { const d = Math.hypot(p - x, q - y); return d < a.d ? { d, i } : a; }, { d: Infinity }).i, [a, b] = PATH[Math.max(i - 1, 0)], [c, d] = PATH[Math.min(i + 1, PATH.length - 1)];
  return `<path class="arrow" transform="translate(${to(X(PATH[i][0]))} ${to(Y(PATH[i][1]))}) rotate(${(Math.atan2(d - b, c - a) * 180 / Math.PI + (way === 'south' ? 180 : 0)).toFixed(0)})" d="M-3.4 -5.4L4 0L-3.4 5.4z"/>`;
}).join('');

const dot = kind => `<i class="disc ${kind}"></i>`, KEY = {
  stroll: '<span><i class="way"></i>Where to walk now</span>',
  run: `<span><i class="way"></i>Where to run now</span><span>${dot('gym')}Gym spots</span>`, bike: `<span><i class="way"></i>The path</span><span>${dot('ride')}Trails</span>`,
  play: `<span>${dot('sail')}Shade sail</span><span>${dot('part')}Trees, or part</span><span>${dot('none')}None listed</span>`, boat: '', fish: '<span><i class="edge"></i>Fewer rods past here</span>',
};
// `where` is the place it's rated for, which stands out, and `way` the way to ride first.
export function spots(a, where, way) {
  const [top, high] = /boat|fish/.test(a) ? WATER : FULL, walks = a === 'stroll', path = walks || /run|bike/.test(a), best = a !== 'bike' && path && STRETCHES[where], turned = /north|south/.test(way);
  const under = path ? `${line(PATH, 'bed')}${line(PATH, best ? 'way rest' : 'way')}${best ? line(best, 'bed') + line(best, 'way') : ''}${walks ? SPOTS.stroll.map(({ pick }) => stop(...STRETCHES[pick][0]) + stop(...STRETCHES[pick].at(-1))).join('') : STOPS.map(([x, y, name, say, side, dx = 12, dy = -1]) => stop(x, y) + words(x, y, [name, say, side, dx, dy])).join('')}${turned ? arrows(way) : ''}` : a === 'fish' ? line(EDGE, 'edge') : '';
  const list = SPOTS[a].map((s, i) => { // the one it's rated for has a bigger disc, so its name moves out a little
    const on = s.pick && s.pick === where, [name, say, side = 1, dx = 19, dy] = s.label ?? []; return { ...s, i, on, label: name && [name, say, side, side && on ? dx + 7 : dx, dy] };
  }), key = `${KEY[a]}${turned ? `<span><i class="arrow">▸</i>Go ${way} first</span>` : ''}<span>Press a ${walks ? 'walk' : 'spot'} for more</span>`;
  return `<div class="land ${a}" style="--high:${high}"><picture><source type="image/avif" srcset="photo.avif"><img src="photo.webp" alt="" style="top:${em(Y(-9000) - top)};width:${em(7200 * K)};height:${em(16400 * K)}"></picture>
    <svg viewBox="0 ${top} ${WIDE} ${high}" aria-hidden="true">${under}${list.map(s => s.label ? words(s.x, s.y, s.label) : '').join('')}${(NOTES[a] ?? []).map(([x, y, ...w]) => words(x, y, w, 'note')).join('')}</svg>
    ${list.map(s => `<button type="button" class="disc ${s.kind ?? ''}${s.on ? ' chosen' : ''}" style="left:${em(X(s.x))};top:${em(Y(s.y) - top)}" data-spot="${s.i}" aria-label="${s.name}. ${s.more}">${s.kind === 'gym' ? GYM : s.on ? activityIcon(a) : still(a)}</button>`).join('')}
    <p class="tip" hidden></p></div><figcaption>${key}</figcaption>`;
}
// Once it's on the page: the nearest spot to the pointer or finger says what it is.
export function listen(box, a) {
  const land = () => box.querySelector('.land'), all = () => [...box.querySelectorAll('[data-spot]')];
  const say = b => {
    const tip = box.querySelector('.tip'); if (!tip || (b ? b.classList.contains('on') : tip.hidden)) return;
    for (const o of all()) o.classList.toggle('on', o === b);
    tip.hidden = !b; if (!b) return;
    const s = SPOTS[a][b.dataset.spot], frame = land(), gap = b.offsetHeight / 2 + frame.clientWidth * .022, edge = frame.clientWidth * .018; tip.innerHTML = `<b>${s.name}</b>${s.more}`;
    const above = b.offsetTop - gap - tip.offsetHeight; // above it, or below when that would run off the top. Its own `left` and `top` are its middle
    tip.style.left = `${Math.min(Math.max(b.offsetLeft - tip.offsetWidth / 2, edge), frame.clientWidth - tip.offsetWidth - edge)}px`; tip.style.top = `${above > edge ? above : b.offsetTop + gap}px`;
  };
  const near = (e, reach) => { // `reach` is how close counts, as a share of the map's width
    const { left, top, width } = land().getBoundingClientRect(), far = b => Math.hypot(b.offsetLeft - (e.clientX - left), b.offsetTop - (e.clientY - top)), b = all().reduce((x, y) => far(y) < far(x) ? y : x);
    return far(b) < reach * width ? b : null;
  };
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') say(near(e, .04)); });
  box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') say(null); });
  box.addEventListener('click', e => say(e.detail ? near(e, .08) : e.target.closest('[data-spot]'))); // a finger's less exact, and a key says which
  box.addEventListener('focusin', e => { if (e.target.dataset.spot && e.target.matches(':focus-visible')) say(e.target); });
}
