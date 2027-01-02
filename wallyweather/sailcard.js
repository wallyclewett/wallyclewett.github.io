// The Sail card for anyone with a kite, a wing or a windsurfer: what's best to take, when and where, with each thing you sail along the top and every launch on a map.
// Which size to take goes by the wind and nothing else. It never asks what you weigh, or what you own: "big" is whichever is your big one. If it's wrong for you, press the one you'd take and it shifts to suit. It says when it has, and one press puts it back.
import { ratedAt, finest, through, sailing, its, lost } from './ahead.js';
import { spread, spotsFor, wayOf, kindOf, FLAT } from './rules.js';
import { picks, nowhere, why, watch, sandy, arrives, line } from './launch.js';
import { there } from './thirds.js';
import { meanDir } from './local.js';
import { windOf, gusts, waterAt, whyNot } from './words.js';
import { stars, bars, STAR, MANY } from './stars.js';
import { activityIcon } from './action.js';
import './windcraft.js';
import { controlIcon } from './weather-icons.js';
import { still } from './spots.js';
import { streaks } from './streaks.js';
import { calm } from './calm.js';
import { HOUR, at12, clock, compass, fullDate, num, span, speed, unit, units, weekday } from './format.js';
import { sunny } from './sunwear.js';

const HALF = HOUR / 2, CALLED = { sail: 'Sailboat', kite: 'Kite', wing: 'Wing', windsurf: 'Windsurf' }, RIG = { kite: 'kite', wing: 'wing', windsurf: 'sail' };
export const nameOf = k => CALLED[k];
const $ = id => document.getElementById(id);
function put(e, html) { // and keeps your place on the keyboard, if what you pressed has been drawn again
  if (e.was === html) return; const { craft, size, usual } = e.contains(document.activeElement) ? document.activeElement.dataset : {};
  e.innerHTML = e.was = html; if (craft || size || usual) e.querySelector(craft ? `[data-craft="${craft}"]` : size ? `[data-size="${size}"]` : '.rack [aria-pressed="true"]')?.focus({ preventScroll: true });
}
const lower = s => s[0].toLowerCase() + s.slice(1), whole = s => s.replace(/(\d) (kn|km\/h) /g, '$1\u00a0$2\u00a0'); // "11 km/h ENE", kept on one line

/* ---------- Which size to take ---------- */
// Everyone's off their big one somewhere around 16 knots, and onto their small one by the low twenties. Your own come from what you press, and the browser keeps them.
const SIZES = ['Big', 'Middle', 'Small'], BIG = 16, SMALL = 20, MOST = 25;
const shift = {}; try { const kept = JSON.parse(localStorage.getItem('sizes')); for (const k in RIG) if (Math.abs(kept?.[k]) <= MOST) shift[k] = +kept[k]; } catch { /* nothing kept, or unreadable */ }
const edges = k => [BIG, SMALL].map(v => +speed(v + (shift[k] ?? 0))), size = (k, kn) => { const [a, b] = edges(k), v = +speed(kn); return v < a ? 0 : v <= b ? 1 : 2; }; // by the numbers on show, so "16 knots" is never under 16
function learn(k, n, kn) { // the least it can move for that to be the one, with a knot to spare
  if (size(k, kn) === n) return; const was = shift[k] ?? 0, half = (v, way) => Math[way](v * 2) / 2, to = n === 0 ? Math.max(was, half(kn - BIG + 1, 'ceil')) : n === 2 ? Math.min(was, half(kn - SMALL - 1.5, 'floor')) : Math.min(Math.max(was, half(kn - SMALL + .5, 'ceil')), half(kn - BIG - 1, 'floor'));
  shift[k] = Math.min(Math.max(to, -MOST), MOST); keep();
}
const keep = () => { try { localStorage.setItem('sizes', JSON.stringify(shift)); } catch { /* private mode, or full */ } };
const goodFor = (k, n) => { const [a, b] = edges(k); return [`Under ${a}`, `${a} to ${b}`, `Over ${b}`][n]; }, by = () => units.knots ? 'knots' : 'km/h'; // more wind, smaller one
// Small, middle and big, to scale: what's on the grass beside the car.
const SHAPE = {
  wing: 'M2 27C8 8 27 1 46 3C66 5 82 15 88 27C80 24 74 27 67 30C59 26 52 28 45 33C38 28 31 26 23 30C16 26 9 25 2 27Z',
  kite: 'M4 33C6 13 24 2 45 2C66 2 84 13 86 33C80 31 77 27 72 24C66 27 60 24 56 20C49 23 41 23 34 20C30 24 24 27 18 24C13 27 10 31 4 33Z',
  windsurf: 'M44 2C60 12 70 32 66 46C58 51 46 53 34 52C37 36 40 18 44 2Z',
}, BAR = { wing: '<path d="M45 6V31"/>', kite: '', windsurf: '<path d="M37 40L67 41"/>' }, TIGHT = { wing: '0 0 90 36', kite: '0 0 90 36', windsurf: '30 0 40 54' };
const rack = (k, n) => `<div class="rack" role="group" aria-label="Which you’d take">${[2, 1, 0].map(i => `<button type="button" data-size="${i}" aria-pressed="${i === n}"><svg viewBox="${TIGHT[k]}" style="--big:${[1, .77, .56][i]}" aria-hidden="true"><path d="${SHAPE[k]}"/>${BAR[k]}</svg>${SIZES[i]}<small>${lower(goodFor(k, i))}<span class="unseen"> ${by()}</span></small></button>`).join('')}</div>`;
// The sizes through the day, along the bottom of its stars. A size that only comes up for one half hour is left out.
function strip(k, day, n, beach) {
  const all = day.map(({ p }) => p && MANY[p.rating] && p.steps?.length ? size(k, there(p.steps[0], beach).speed) : null), runs = [];
  all.forEach((z, i) => { const around = all[i - 1]; if (z != null && around != null && around === all[i + 1]) z = all[i] = around; if (runs.at(-1)?.z === z) runs.at(-1).to = i + 1; else runs.push({ z, from: i, to: i + 1 }); });
  const took = runs.filter(r => r.z != null); if (!took.length) return '';
  return `<div class="sizes" style="--n:${day.length}" aria-hidden="true">${took.map(({ z, from, to }) => `<i${z === n ? ' class="yes"' : ''} style="grid-column:${from + 1}/${to + 1}">${to - from >= SIZES[z].length * .6 ? SIZES[z] : ''}</i>`).join('')}</div><span class="unseen">${took.map(({ z, from, to }) => `${SIZES[z]} from ${at12(day[from].t)} to ${at12(day[to - 1].t + HALF)}`).join(', ')}.</span>`;
}

/* ---------- The launches ---------- */
// It's laid out 450 dots across, like the other cards' maps, and an em is 16 of those. In metres from the middle of the big map. It goes from Currimundi down to Happy Valley, or as far as the last launch or line to sail.
// `TALL` is as tall as it gets, in dots: past that it takes in more each way instead, mostly of the sea.
const WIDE = 4640, WEST = -1270, NORTH = -4900, SOUTH = 1150, TALL = 690, em = v => `${(v / 16).toFixed(2)}em`; let west, north, K, HIGH; const X = x => (x - west) * K, Y = y => (y - north) * K;
function frame(list, lines) {
  north = Math.min(NORTH, ...lines.map(l => l.to[1] - 300)); const deep = Math.max(SOUTH, ...list.map(({ beach: b }) => b.y + 420), ...lines.flatMap(l => [l.beach.y + 1000, l.to[1] + 420])) - north, wide = Math.max(WIDE, deep * 450 / TALL);
  K = 450 / wide; HIGH = Math.round(deep * K); west = Math.min(WEST - (wide - WIDE) * .4, 4490 - wide); const land = $('card-map').firstElementChild, { style } = land.querySelector('img');
  land.style.setProperty('--high', HIGH); style.left = em(X(-2700)); style.top = em(Y(-9000)); style.width = em(7200 * K); style.height = em(16400 * K);
}
const MAP = `<div class="land launches"><picture><source type="image/avif" srcset="photo.avif"><img src="photo.webp" alt=""></picture><canvas></canvas><div id="runs"></div><div id="launches"></div></div>
  <figcaption>These launches come from riders’ guides, some of them old. Check the signs, keep well clear of swimmers, and ask a local before your first time. <a href="https://www.sunshinecoast.qld.gov.au/living-and-community/community-facilities/sports-and-leisure/beaches/patrolled-beaches" target="_blank" rel="noopener">Patrolled beaches</a></figcaption>`;
const row = n => [0, 1, 2].map(i => `<path${i < n ? ' class="on"' : ''} transform="translate(${i * 17.5})scale(.72)" d="${STAR}"/>`).join('');
// The words go round the lines, never the other way about. Each goes beside its place if it can, and otherwise a little up or down, or on the other side. `solid` is what's taken: [left, top, right, bottom], or a line.
const wordy = (s, size) => s.length * size * .52, beside = [0, -12, 12, -20, 20, -28, 28, -36, 36, -46, 46, -56, 56, -68, 68];
const crosses = ([a, b, c, d], { x1, y1, x2, y2 }) => { for (let i = 0; i <= 50; i++) { const x = x1 + (x2 - x1) * i / 50, y = y1 + (y2 - y1) * i / 50; if (x > a - 5 && x < c + 5 && y > b - 4 && y < d + 4) return true; } return false; };
const inked = (p, q) => Math.max(0, Math.min(p[2], q[2]) - Math.max(p[0], q[0])) * Math.max(0, Math.min(p[3], q[3]) - Math.max(p[1], q[1])); // how much of one is under the other
const hits = (p, q) => q.x1 == null ? p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1] : crosses(p, q);
const choices = ({ x, y, reach, wide, up, down, left }, solid) => [left, !left].flatMap((left, n) => beside.map(dy => { // it ends at `tx` if it's on the left, and starts there if not
  const tx = x + (left ? -reach : reach), box = [left ? tx - wide : tx, y + dy - up, left ? tx : tx + wide, y + dy + down];
  return { tx, ty: y + dy, left, box, cost: n * 20 + Math.abs(dy) + taken(box, solid) + (box[0] < 5 || box[2] > 445 || box[1] < 3 || box[3] > HIGH - 3 ? 2000 : 0) };
}));
const taken = (box, solid) => solid.reduce((a, q) => a + (!hits(box, q) ? 0 : q.x1 == null ? 200 + inked(box, q) : 3000), 0);
function settle(words, solid) { // each takes its best place, then goes round again in case a later one wants to be where it is. It's done from each of them first, and the best of those is kept
  const all = words.map(w => choices(w, solid)); let best = null;
  for (let first = 0; first < all.length; first++) {
    const at = [], turn = all.map((_, i) => (i + first) % all.length), cost = i => c => c.cost + taken(c.box, Object.values(at).filter(q => q !== at[i]).map(q => q.box));
    for (let n = 0; n < 4; n++) for (const i of turn) { const of = cost(i); at[i] = all[i].map(c => [of(c), c]).reduce((a, b) => b[0] < a[0] ? b : a)[1]; }
    const sum = at.reduce((a, c, i) => a + cost(i)(c), 0); if (!best || sum < best.sum) best = { sum, at };
  }
  return best?.at ?? [];
}
const length = m => m >= 950 ? `${num(m / 1000, 1)} km` : `${Math.round(m / 50) * 50} m`; // it's measured to 10 m, which is finer than anyone sails
const POINTS = { N: 'north', E: 'east', S: 'south', W: 'west' }, pointed = d => [...compass(d)].map(c => POINTS[c]).join('-');
// How each one rates for the same time as the card's words, with the one to go to bigger, and the lines to sail. Bulcock used to be one of them.
function launches(k, list, at, wind, bulcock, lines) {
  const shut = bulcock && k !== 'sail' ? [X(bulcock.x), Y(bulcock.y)] : null, runs = lines.map(l => ({ ...l, x1: X(l.x), y1: Y(l.y), x2: X(l.to[0]), y2: Y(l.to[1]) }));
  const solid = [...runs, ...list.map(({ beach: b }) => { const r = b === at ? 23 : 17; return [X(b.x) - r, Y(b.y) - r, X(b.x) + r, Y(b.y) + r]; }), ...runs.map(l => [l.x2 - 6, l.y2 - 6, l.x2 + 6, l.y2 + 6]), ...wind?.dir == null ? [] : [[355, 0, 450, 48]], ...shut ? [[shut[0] - 11, shut[1] - 11, shut[0] + 11, shut[1] + 11]] : []];
  const places = settle([...list.map(({ beach: b, say }) => ({ x: X(b.x), y: Y(b.y), reach: b === at ? 28 : 21, wide: Math.max(wordy(b.name, 16), wordy(say, 14)), up: 16, down: 35 })), ...runs.map(l => ({ x: l.x2, y: l.y2, reach: 10, wide: wordy(length(l.far), 20), up: 12, down: 12, left: l.x2 < l.x1 })), ...shut ? [{ x: shut[0], y: shut[1], reach: 14, wide: wordy('Stay off: closed in', 14), up: 12, down: 21, left: true }] : []], solid);
  const end = q => q.left ? ' text-anchor="end"' : '', off = places.at(-1), dots = n => n.toFixed(1);
  const words = list.map(({ beach: b, rating, say }, i) => { const q = places[i]; return `<text x="${q.tx}" y="${q.ty - 3}"${end(q)}>${b.name}</text><g class="stars" transform="translate(${q.left ? q.tx - 54 : q.tx - 2} ${q.ty + 1})">${row(MANY[rating])}</g><text class="say" x="${q.tx}" y="${q.ty + 31}"${end(q)}>${say}</text>`; }).join('');
  const ends = runs.map((l, i) => { const q = places[list.length + i], d = `M${dots(l.x1)} ${dots(l.y1)}L${dots(l.x2)} ${dots(l.y2)}`; return `<path class="bed" pathLength="1" d="${d}"/><path pathLength="1" d="${d}"/><g data-run="${l.beach.name}"><circle cx="${dots(l.x2)}" cy="${dots(l.y2)}" r="4.6"/><text x="${dots(q.tx)}" y="${dots(q.ty + 5.5)}"${end(q)}>${length(l.far)}</text></g>`; }).join('');
  put($('runs'), ends && `<svg viewBox="0 0 450 ${HIGH}" data-for="${on.day} ${k}" aria-hidden="true">${ends}</svg>`);
  const runFrom = b => { const l = lines.find(l => l.beach.name === b.name); return l ? ` Line to sail: ${length(l.far)} to the ${pointed(l.course)}.` : ''; };
  return `<svg viewBox="0 0 450 ${HIGH}" aria-hidden="true">${words}${shut ? `<text x="${off.tx}" y="${off.ty + 1}"${end(off)}>${bulcock.name}</text><text class="say stay" x="${off.tx}" y="${off.ty + 17}"${end(off)}>Stay off: closed in</text>` : ''}</svg>
    ${wind?.dir == null ? '' : `<span class="blows"><svg viewBox="0 0 24 24" style="rotate:${Math.round(wind.dir + 180)}deg" aria-hidden="true"><path d="M12 2.5L19 20.5L12 16.4L5 20.5z"/></svg>${compass(wind.dir)}</span>`}${shut ? `<i class="disc shut" style="left:${em(shut[0])};top:${em(shut[1])}"></i>` : ''}
    ${list.map(({ beach: b, rating }) => `<span class="disc ${rating.toLowerCase()}${b === at ? ' chosen' : ''}" style="left:${em(X(b.x))};top:${em(Y(b.y))}">${b === at ? activityIcon(k) : still(k)}</span>`).join('')}
    <ul class="unseen">${list.map(({ beach: b, rating, say }) => `<li>${b.name}: ${MANY[rating]} out of 3 stars. ${say}.${runFrom(b)}</li>`).join('')}${shut ? `<li>${bulcock.name}: stay off, it’s closed in</li>` : ''}</ul>`;
}
let air = null; // the wind over the map: { canvas, blow, wind, at }
function blown(wind) {
  const canvas = document.querySelector('.launches > canvas'); if (!canvas) { air = null; return; }
  if (air?.canvas !== canvas) air = { canvas, ...streaks(canvas, 90), at: 0 };
  air.wind = wind; const W = canvas.clientWidth, H = canvas.clientHeight; if (!W) return;
  if (air.W !== W || air.H !== H) { Object.assign(air, { W, H }); air.fit(W, H, parseFloat(getComputedStyle(document.documentElement).fontSize), Math.min(devicePixelRatio || 1, 3)); for (let i = 0; i < 40; i++) air.blow(1 / 30, i * 33, wind, '#fff'); } else if (calm.matches) air.blow(0, 0, wind, '#fff');
}
export const move = gone => { if (air && !calm.matches) air.blow(gone / 1000, air.at += gone, air.wind, '#fff'); };

/* ---------- The card ---------- */
// What you sail, of the ones with somewhere to launch. The page's own card still does for anyone with only a sailboat.
const mine = m => m.crafts.filter(k => spotsFor('sail', m.beaches, [k]).length);
export const simple = m => mine(m).every(k => k === 'sail');
let on = null; // what's on show: { day, craft }
const late = m => m.now > m.days[0].set, none = s => !s || s.none, going = (m, s) => !none(s) && s.from <= m.now; // once the sun's down there's only tomorrow
const finestOf = (m, i) => mine(m).map(k => ({ k, s: finest(sailing(m, k), 'sail', i) }));
// It opens on what the front page has if that gets as many stars as any, or else on the best.
export function begin(m, day) {
  const i = late(m) ? 1 : day, many = ({ s }) => none(s) ? 0 : MANY[s.rating], list = finestOf(m, i), top = list.filter(q => many(q) === Math.max(...list.map(many))), front = kindOf(its(i ? m.plans[1] : ratedAt(m).all, 'sail'));
  on = { day: i, craft: (top.find(q => q.k === front) ?? top[0]).k };
}
export const sheet = m => { const list = mine(m), many = list.length > 1; return `<div class="sheet rigs"><header><span class="disc"></span><h2 id="card-name" tabindex="-1" autofocus>${many ? 'Sail' : CALLED[list[0]]}<span></span></h2><button class="close" type="button" aria-label="Close">${controlIcon('close')}</button></header>
  <div class="parts"><div class="sets" role="group" aria-label="Which day"><button type="button" data-when="0">Today</button><button type="button" data-when="1">Tomorrow</button></div>${many ? '<ul id="crafts" class="suns" aria-label="What you sail"></ul>' : ''}<ul id="card-rows"></ul><figure id="card-map" class="spots">${MAP}</figure><ul id="card-facts"></ul></div>`; };

// Everything there is to say about one of them on one day, worked out.
function work(m, k, i) {
  const view = sailing(m, k), { dark, day, all } = ratedAt(view), p = its(all, 'sail'), s = finest(view, 'sail', i), live = !i && !dark, now = going(m, s), hours = through(view, i).map(({ t, all }) => ({ t, p: its(all, 'sail') }));
  // `steps` is the time it's all about: this minute, or the session to come. With nothing worth it, it's this minute, or the day's best chance.
  const chance = hours.reduce((a, b) => (b.p?.score ?? 0) > (a?.p?.score ?? 0) ? b : a, null), beach = none(s) ? null : s.beach, from = none(s) || now ? m.now : s.from, steps = ((now || none(s) && live ? p.steps : none(s) ? chance?.p.steps : s.steps) ?? []).map(h => beach ? there(h, beach) : h);
  const wind = steps.length ? { speed: steps.reduce((n, h) => n + h.speed, 0) / steps.length, dir: meanDir(steps), gust: Math.max(...steps.map(h => h.gust ?? h.speed)) } : null;
  // You take one size for a session, so it goes by the middle of the winds in the first couple of hours.
  const winds = none(s) || k === 'sail' ? [] : [...now ? steps : [], ...hours.filter(({ t }) => t >= from && t <= Math.min(s.to, from + 2.5 * HOUR)).map(({ t }) => there(m.f.at(t), beach))].map(h => h.speed).filter(v => v != null).sort((a, b) => a - b), mid = winds[winds.length >> 1] ?? null;
  const rest = now ? [...steps, ...s.steps.filter(h => h.t > m.now)] : steps; // the whole of the session, once it's begun
  return { k, i, p, s, day, live, now, hours, steps, rest, beach, from, wind, mid, size: mid == null ? null : size(k, mid) };
}
const big = s => s.replace(/^./, c => c.toUpperCase()), named = s => none(s) ? 'poor' : s.rating.toLowerCase(), shade = s => none(s) || lost(s) || s.rating === 'Poor' ? 'none' : named(s); // grey, for anything not worth it

// One of the two places to go, with why and what to watch for. Without a star to its name there's only why not.
const pick = q => `<li class="choice ${q.rating.toLowerCase()}"><h3>For ${q.kind}</h3>${q.rating === 'Poor' ? `<p><b>Nothing worth it</b>${whole(nowhere(q))}</p>` : `<p><b>${q.beach.name}</b><em>${why(q)}</em><em>${watch(q)}</em></p><b class="tag">${stars(q.rating)}</b>`}</li>`;

// `wait` is what to say while the forecast's still on its way, and `southerly` the page's own words for one of those.
export function tell(m, { wait, southerly }) {
  const list = mine(m), card = $('card'); if (!list.includes(on.craft)) on.craft = list[0]; if (late(m)) on.day = 1;
  const w = work(m, on.craft, on.day), { k, i, p, s, now, hours, steps, rest, beach, from, wind, size: n } = w, bare = wait || s && lost(s), two = k !== 'sail' && !wait && !none(s) ? picks(m, k, s, steps, rest) : null; on.wind = w.mid; // `bare` has no stars to give
  const sets = card.querySelector('.sets'); sets.hidden = late(m); for (const b of sets.children) b.setAttribute('aria-pressed', +b.dataset.when === i);

  // Along the top: how it is this minute, or which day it's for. Then each of yours at its best that day.
  const disc = card.querySelector('header .disc'); disc.className = `disc ${shade(w.live ? p : s)}`; put(disc, activityIcon(k));
  put($('card-name').querySelector('span'), !w.live ? late(m) ? `Tomorrow, ${weekday(m.days[i].start + HOUR)}` : fullDate(m.days[i].start + HOUR) : now ? `Right now, ${clock(m.now)}` : lost(p) ? 'Right now' : `Right now: ${p.rating === 'Poor' ? whole(lower(whyNot(p, w.day))) : `${stars(p.rating)} ${whole(windOf(p.steps))}`}`);
  if ($('crafts')) put($('crafts'), finestOf(m, i).map(({ k: c, s }) => `<li><button type="button" data-craft="${c}" aria-pressed="${c === k}"><span class="disc ${shade(s)}">${still(c)}</span><b>${CALLED[c]}</b>${wait ? `<span>${wait}</span>` : !s ? '<span>No more today</span>' : lost(s) ? '<span>Not available</span>' : `${stars(s.rating)}<span>${s.none ? whyNot(s, null, true) : `${going(m, s) ? '' : `<i>${at12(s.from)}</i>`}${s.beach.name}`}</span>`}</button></li>`).join(''));

  // When, the day's stars, the best place for flat water and for waves, and which size. A sailboat only has the one place, so it's all in the first row.
  const seas = steps.map(h => h.wave).filter(v => v != null), sea = b => FLAT.includes(b.name) || !seas.length ? waterAt(b) : `${num(seas.reduce((a, b) => a + b) / seas.length, 1)}\u00a0m\u00a0waves`, way = b => { const dir = meanDir(steps.map(h => there(h, b))); return dir == null ? '' : `${wayOf(dir, b.faces)}, `; };
  const end = t => t > m.days[i].set - HALF ? 'dark' : at12(t), time = none(s) ? bare || !s ? '' : 'Not worth rigging up' : now ? `Now until ${end(s.to)}` : end(s.to) === 'dark' ? `${at12(s.from)} until dark` : span(s.from, s.to);
  const says = wait || (!s ? 'No more good times today' : lost(s) ? 'No forecast right now' : s.none ? whyNot(s) : two ? windOf(steps) + gusts(steps) : `${windOf(steps)}${gusts(steps)}. <span>${big(way(beach) + sea(beach))}</span>`);
  put($('card-rows'), `${southerly}<li class="${named(s)}"><h3>${two ? 'Best time' : beach?.name ?? (i ? 'Tomorrow' : 'Today')}</h3><p>${time && !wait ? `<b>${time}</b>` : ''}${says}</p><b class="tag">${bare || !s ? '' : stars(s.rating)}</b>${wait ? '' : bars(hours.map(({ t, p }) => ({ t, rating: p?.rating })), i ? 0 : m.now, at12) + (n == null ? '' : strip(k, hours, n, beach))}</li>${two ? two.map(pick).join('') : ''}
    ${n == null || wait ? '' : `<li class="size"><h3>Which ${RIG[k]}</h3><p><b>Your ${lower(SIZES[n])} one</b><span>At ${speed(w.mid)} ${by()}.</span> ${shift[k] ? '<span>You changed these.</span><button class="usual" type="button" data-usual="1">Put them back</button>' : '<span>Wrong? Press yours</span>'}</p>${rack(k, n)}</li>`}`);

  // Every launch on the map, for the same time.
  const all = steps.length ? spread('sail', steps, m.beaches, [k]).map(q => ({ ...q, say: k === 'sail' ? big(way(q.beach) + waterAt(q.beach)) : arrives(q.beach, meanDir(steps.map(h => there(h, q.beach)))) })) : [];
  const lines = bare || none(s) ? [] : (two ?? [{ beach, rating: s.rating, steps }]).map(line).filter(Boolean); frame(all, lines);
  $('card-map').hidden = !all.length; if (!all.length) put($('runs'), ''); $('card-map').lastElementChild.hidden = k === 'sail'; card.classList.toggle('mapped', !!all.length); put($('launches'), all.length ? launches(k, all, beach, wind, m.beaches.find(b => b.name === 'Bulcock Beach'), lines) : ''); blown(wind);
  const sun = sunny('sail', from, m.f.at), facts = none(s) || wait ? [] : [blowing(m, w), water(m, w, !!two && sandy(two[0])), sun && [sun.part, sun.head, sun.text, sun.warn]].filter(Boolean);
  put($('card-facts'), facts.map(([part, head, text, warn]) => `<li${warn ? ' class="warn"' : ''}><h3>${part}</h3><p><b>${head}</b>${text}</p></li>`).join('')); $('card-facts').hidden = !facts.length;
}
function blowing(m, { i, from, steps, wind }) {
  const rest = m.f.hours.filter(h => h.t > from - HOUR && h.t < m.days[i].set + 2 * HOUR), storm = rest.find(h => h.code >= 95), over = wind.gust - wind.speed, kn = by();
  return ['Wind', storm ? `Storms possible around ${at12(storm.t)}` : over < 5 ? 'Steady' : over < 10 ? 'A bit gusty' : 'Gusty', `${windOf(steps).split(` ${unit()}`)[0]} ${kn}${over < 1 ? '' : `, and up to ${speed(wind.gust)} in the gusts`}${storm ? '. Be off the water well before' : rest.some(h => h.code != null) ? '. No storms forecast' : ''}`, storm];
}
function water(m, { k, from, steps, beach }, said) { // `said` is whether the launch's own row has already mentioned the sand
  const turn = m.tide?.turns.find(e => e.t > from), flat = FLAT.includes(beach.name); if (!turn) return null;
  const say = k === 'kite' ? said ? '' : steps[0].tide >= .9 ? 'Less sand to launch from until it drops' : turn.high && turn.h >= .9 ? 'There’ll be less sand to launch from by then' : '' : !flat ? '' : k === 'wing' ? 'A foil does best near high, with more water over the banks' : turn.high ? 'Your fin gets more water over the banks as it fills' : 'Mind the banks with your fin as it drops';
  return ['Tide', `${turn.high ? 'Rising' : 'Falling'} to ${num(turn.h, 1)} m at ${at12(turn.t)}`, [say, flat && 'It usually runs hardest about halfway between high and low'].filter(Boolean).join('. ')];
}
// Pressing something in it. True if it was one of the card's own.
export function press(target) {
  const { when, craft, size: n, usual } = target.closest('[data-when], [data-craft], [data-size], [data-usual]')?.dataset ?? {};
  if (when) on.day = +when; else if (craft) on.craft = craft; else if (usual) { delete shift[on.craft]; keep(); } else if (n && on.wind != null) learn(on.craft, +n, on.wind); else return false;
  return true;
}

/* ---------- What do you sail? ---------- */
// Under Sail's switch. Press each one you have.
export const picker = (crafts, list) => `<div class="craft" role="group" aria-labelledby="craft-name"><p id="craft-name">What do you sail?</p><div>${list.map(k => `<label><span class="disc">${activityIcon(k)}</span><input type="checkbox" name="craft" value="${k}"${crafts.includes(k) ? ' checked' : ''}><b>${CALLED[k]}</b></label>`).join('')}</div></div>`;
