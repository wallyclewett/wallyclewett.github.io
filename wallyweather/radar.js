// The rain radar's card: three hours of rain over the coast, at four zooms, each twice as far out as the last. Two hours are pictures of what's been, one every ten minutes, which is
// all the feed keeps. The third is where the newest one's heading, and says it's only likely.
// The page itself loads just the last few, to say whether rain's on its way (see rain.js). The rest come when you open the card. It opens on now, runs on through the
// next hour while they load, then goes round from the start. The wider pictures come first, because they say which way it's all going. Until a closer one arrives, the wider one stands in.
// The feed has nothing closer than zoom 7, so the two closest levels draw that 2 and 4 times bigger, over a finer map.
import { aside } from './aside.js';
import { BEACHES } from './beaches.js';
import { calm } from './calm.js';
import { dots, JOBS } from './echo.js';
import { arrow } from './flow.js';
import { HOUR, at12, compass } from './format.js';
import { controlIcon } from './icons.js';
import { AWAY } from './levels.js';
import { pinch } from './pinch.js';
import { bearing, HERE, KM, STEP, WIDE } from './rain.js';
import { KEY, pictures, spotAt, TOWNS } from './shots.js';
import { showers, SLOTS } from './showers.js';

const shots = pictures(dots); export const loadRadar = shots.load;

const SPOT = '-26.8290/153.1165', W = 416, H = 400; // the middle of every picture, the same place as HERE, and how much of one each photo covers, in dots
// Levels are 1 for the whole region, 0 for half of that, where it opens the first time, then -1 and -2. What a device keeps is one of those, and 0 and 1 mean what they did when they were all there was.
const IN = -2, OUT = 1, MAPS = [{ zoom: 7, photo: 'region.webp', home: [202, 200], at: 0 }, { zoom: 6, photo: 'region-wide.webp', home: [208, 200], at: 1 }, { photo: 'region-near.webp', home: [208, 200], at: -1 }]; // `home` is where the middle is on the photo, and `at` the level it just fills. See tools/make_region.py
const RINGS = [5, 10, 25, 50, 100], AFAR = [['Noosa', -26.384, 153.09], ['Gympie', -26.19, 152.665, 'left'], ['Rainbow Beach', -25.904, 153.09], ['Brisbane', -27.47, 153.025], ['Gold Coast', -28.0, 153.43], ['Toowoomba', -27.56, 151.95], ['Kingaroy', -26.54, 151.84], ['Hervey Bay', -25.29, 152.85, 'left'], ['Bundaberg', -24.866, 152.349], ['Byron Bay', -28.643, 153.612, 'left'], ['Warwick', -28.219, 152.034], ['Dalby', -27.18, 151.26]];
// Closer in, his own beaches come first, then the towns a shower crosses. The coast's are from beaches.js and levels.js, and the rest are in shots.js. Bribie Island's is by eye from the photo, down its ocean side, as its tip is right beside the middle.
// Pelican Waters, Beerwah and Landsborough are from the Queensland Government's place names gazetteer, www.data.qld.gov.au, CC BY 4.0.
const spot = (name, side, as = name) => { const b = [...BEACHES, ...AWAY].find(b => b.name === name); return [as, -26.81 - b.y / 110800, 153.13 + b.x / 99400, side]; };
const INLAND = [['Beerwah', -26.8583, 152.9589], ['Landsborough', -26.8092, 152.9656]];
const NEARER = [['Bribie Island', -26.9, 153.135], spot('Kings Beach'), spot('Mooloolaba'), spot('Kawana'), spot('Currimundi Beach', '', 'Currimundi'), spot('Coolum'), spot('Maroochydore'), spot('Noosa'), ...INLAND, ...['Maleny', 'Caboolture', 'Redcliffe', 'Cape Moreton'].map(name => TOWNS.find(t => t[0] === name))], NEAREST = [spot('Kings Beach'), ['Bribie Island', -26.865, 153.135], spot('Currimundi Beach', '', 'Currimundi'), ['Pelican Waters', -26.8325, 153.1003, 'left'], spot('Kawana'), ...INLAND, spot('Mooloolaba'), spot('Maroochydore')];
const LAYERS = [[0, TOWNS], [1, AFAR], [-1, NEARER], [-2, NEAREST]]; // each level's own names
const PACE = 5000 / 12, BEAT = 700, REST = 1500, FADE = 260, GLIDE = 420, PATIENT = 2500; // milliseconds for each ten minutes, to pause at the newest picture, to rest at the end, to fade back to the start, to zoom, and to wait for a late picture
const BACK = 2 * HOUR, AHEAD = HOUR, ALL = BACK + AHEAD, OLD = 25 * 60, SURE = .5; // how much of it is pictures and how much isn't. An older picture than OLD, or rain with no clear direction, says nothing about the next hour
const { min, max, abs, floor, round, hypot, sin, cos, PI } = Math, ease = v => { const u = min(max(v, 0), 1); return u * u * (3 - 2 * u); }, off = ([lat, lon]) => { const [x, y] = spotAt(lat, lon); return [(x - HERE[0]) * KM, (y - HERE[1]) * KM].map(v => v.toFixed(1)); };

const place = ([name, lat, lon, side = '']) => { const [x, y] = off([lat, lon]); return `<span class="town" style="--x: ${x}; --y: ${y}" data-side="${/left/.test(side) ? 'left' : ''}">${name}</span>`; };
export const view = () => `<div class="region">${[1, 0].map(i => `<img class="ground" data-map="${i}" src="${MAPS[i].photo}" alt="">`).join('')}<img class="ground" data-map="2" alt=""><canvas id="rain" role="img"></canvas>
    <svg aria-hidden="true">${RINGS.map(() => '<circle/>').join('')}</svg>
    <div aria-hidden="true">${RINGS.map(km => `<span class="far">${km} km</span>`).join('')}${LAYERS.map(([, names]) => `<div class="towns">${names.map(place).join('')}</div>`).join('')}<span class="town here" style="--x: 0; --y: 0">Caloundra</span></div>
    <p class="taken" hidden><b id="radar-at"></b><span id="radar-ago"></span></p>
    <button id="radar-far" class="beyond" type="button" hidden></button>
    <span class="zoom layer"><button id="radar-out" type="button" aria-label="Zoom out" title="Zoom out">${controlIcon('further')}</button><button id="radar-in" type="button" aria-label="Zoom in" title="Zoom in">${controlIcon('closer')}</button></span></div>
  <div class="player"><button id="reel" type="button"></button><div class="track"><input id="wind-back" type="range" min="0" max="${ALL}" step="60" value="${BACK}" aria-label="Time on the radar"><p id="radar-marks" aria-hidden="true"></p></div></div>
  <div class="radar-foot"><p class="key"><span>Light</span>${KEY.map(c => `<i style="background: ${c}"></i>`).join('')}<span>Heavy</span></p><p>Weather data by <a href="https://www.rainviewer.com/">RainViewer</a>. Map contains modified Copernicus Sentinel data 2026.</p></div>`;

// `level` is where it was left. `keep` hears when that's changed, `heard` when there's more to say
// about the rain, `coming` says whether the page is still waiting for the list of pictures, and `named` is the rain that the card's words are about.
export function radar(card, { level = 0, keep = () => {}, heard = () => {}, coming = () => false, named = () => null } = {}) {
  const $ = id => card.querySelector(`#${id}`), put = (el, words) => { if (el.textContent !== words) el.textContent = words; }, now = () => Date.now() / 1000;
  level = min(max(round(level) || 0, IN), OUT); let on = false, ask = null, rain = null, watch = null, region, towns, photos, rings; // what there is while it's open
  let pics = new Map(), free = [], loop = [], busy = false, turn = 0, asked = 0, sure = false, far; // the pictures by time, each with its slot on the graphics chip, and the run of them up to the newest. `far` is where the nearest rain is on the widest of them
  let t = 0, playing = false, rest = 0, show = 1, held = 0, z = level, goal = level, trip = 0, pointed, w = 0, h = 0, S = 1, rem = 16;

  /* ---------- Loading ---------- */
  const help = (...job) => { if (!ask) return JOBS[job[0]](...job.slice(1)); return ask(...job); };
  async function load() {
    const { host, past } = shots.offered(), id = ++turn, mine = () => on && id === turn; if (!on || !rain || !past.length) return;
    for (const [time, p] of pics) if (!past.some(q => q.time === time)) { free.push(p.slot); pics.delete(time); }
    const url = (p, wide) => p && `${host}${p.path}/${WIDE}/${MAPS[wide].zoom}/${SPOT}/2/0_0.png`, back = past.map((p, i) => ({ p, before: past[i - 1]?.time === p.time - STEP ? past[i - 1] : null })).reverse();
    const jobs = [[0, 1], [1, 4], [4, 99]].flatMap(([a, b]) => [1, 0].flatMap(wide => back.slice(a, b).map(j => ({ ...j, wide })))).filter(({ p, wide }) => !pics.get(p.time)?.has[wide]);
    busy = jobs.length > 0; asked = performance.now(); join(); setTimeout(() => mine() && busy && join(), PATIENT + 50);
    await Promise.all([1, 2, 3, 4].map(async () => {
      for (let j; mine() && (j = jobs.shift());) try {
        const { p, before, wide } = j, r = await help('picture', `${wide} ${p.time}`, url(p, wide), url(before, wide), wide); if (!mine()) return;
        if (!pics.has(p.time)) { const slot = free.pop(); if (slot == null) continue; pics.set(p.time, { t: p.time, slot, has: [false, false], wet: 0 }); rain.aim(slot, { x: [], y: [] }); }
        const q = pics.get(p.time); rain.put(q.slot, wide, r.d); q.has[wide] = true; if (wide) { q.wet = r.wet; q.near = r.near; }
        join(); link(mine);
      } catch (e) { if (mine()) console.warn('radar', e); }
    }));
    if (!mine()) return; busy = false; join(); link(mine);
  }
  // Which way it's all going from each picture to the next, and from the newest on. Once they're all here, the ones either side help steady each.
  function link(mine) {
    const l = [...pics.values()].filter(p => p.has[1]).sort((a, b) => a.t - b.t), pair = (i, much) => l[i] && l[i + 1] && (much === 1 || l[i + 1].t - l[i].t === STEP) ? { a: `1 ${l[i].t}`, b: `1 ${l[i + 1].t}`, much } : null;
    l.forEach((p, i) => {
      const last = i === l.length - 1, pairs = (last ? [pair(i - 1, .99), pair(i - 2, .7), pair(i - 3, .4)] : [pair(i, 1), ...busy || l[i + 1].t - p.t > STEP ? [] : [pair(i - 1, .5), pair(i + 1, .5)]]).filter(Boolean), key = pairs.map(q => q.a + q.b).join();
      if (!pairs.length || p.key === key) return; p.key = key;
      help('arrows', pairs).then(f => { if (!mine() || p.key !== key) return; p.flow = f; p.aimed = true; if (f) rain.aim(p.slot, f); if (last) join(); draw(); }, () => { p.key = ''; });
    });
  }
  function join() { // the run of pictures up to the newest. A gap stops it at first, because the missing one's probably on its way, and then it's bridged
    const all = [...pics.values()].filter(p => p.has[1]).sort((a, b) => a.t - b.t), was = loop.at(-1)?.t;
    if (loop.at(-1)?.aimed && !all.at(-1)?.aimed && all.length > 1) all.pop(); // a new one waits until its arrows are ready, so the hour ahead never blinks out
    loop = all.slice(max(all.findLastIndex((p, i) => i && p.t - all[i - 1].t > STEP * (busy && performance.now() - asked < PATIENT ? 1 : 3)), 0)); const last = loop.at(-1); if (!last) return face();
    if (!t || t === was) t = last.t; // it stays on the newest as that changes
    sure = now() - last.t < OLD && (!last.wet || last.flow?.sure >= SURE); t = min(max(t, loop[0].t), end());
    if (far?.t !== last.t) far = { t: last.t, near: last.near }; far.flow = last.flow;
    marks(); point(); face(); draw(); heard();
  }
  const end = () => loop.at(-1).t + (sure ? AHEAD : 0), start = () => loop.at(-1).t - BACK;

  /* ---------- The words and the bar ---------- */
  function face() {
    const b = $('reel'), none = loop.length < 2 && !sure, name = playing && !none ? 'Pause' : 'Play'; b.disabled = $('wind-back').disabled = none; b.classList.toggle('waiting', busy && (none || held > 400));
    if (!loop.length && rain) { card.querySelector('.taken').hidden = false; put($('radar-ago'), busy || coming() ? 'Loading' : navigator.onLine ? 'No pictures right now' : 'No internet'); }
    if (b.title !== name) { b.innerHTML = controlIcon(playing ? 'pause' : 'play'); b.title = name; b.setAttribute('aria-label', name); }
  }
  const at = v => `calc(.75rem + ${((v - start()) / ALL).toFixed(4)} * (100% - 1.5rem))`; // the middle of the bar's thumb never quite reaches its ends
  function marks() { // the hours along the bar, and now
    const n = now(), a = start(), hours = []; for (let v = floor(a / HOUR + .999) * HOUR; v <= a + ALL; v += HOUR) if (abs(v - n) > 1560) hours.push(`<span style="left: ${at(v)}">${at12(v)}</span>`);
    const html = `${hours.join('')}${n < a + ALL ? `<b style="left: ${at(n)}">Now</b>` : ''}`, box = $('radar-marks'); if (box.was !== html) box.innerHTML = box.was = html;
    const bar = $('wind-back').parentElement; bar.style.setProperty('--from', loop[0].t > a ? at(loop[0].t) : '0px'); bar.style.setProperty('--new', at(loop.at(-1).t)); bar.classList.toggle('sure', sure); bar.classList.toggle('waiting', busy);
  }
  function draw() {
    if (!on || !rain || !loop.length || !w) return;
    const last = loop.at(-1), i = max(loop.findLastIndex(p => p.t <= t), 0), a = loop[i], b = loop[i + 1], part = b ? max(t - a.t, 0) / (b.t - a.t) : 0, ahead = b ? 0 : max(t - last.t, 0) / STEP, slots = p => [p.slot, p.has[0] ? p.slot : -1], D = $('rain').width / w;
    rain.draw({ mid: [w / 2 * D, h / 2 * D], size: 2 ** z / (2 * S * D), sharp: (1 - ease(z)) * (1 - ease(ahead / 2.5)), a: slots(a), b: slots(b ?? a), part, arrows: a.slot, ahead, show: show * (1 - .2 * ease(ahead) - .2 * ahead / 6) });
    const seen = last.t + round((t - last.t) / STEP) * STEP, mins = round((seen - now()) / 60), old = -mins, text = at12(seen), box = card.querySelector('.taken');
    const then = seen === last.t ? 'Latest picture' : seen > last.t ? mins < 3 ? 'Likely about now' : `Likely, in ${mins} min` : old < 60 ? `${old} minutes ago` : `${floor(old / 60)} h ${old % 60 ? `${old % 60} min ` : ''}ago`;
    box.hidden = false; box.classList.toggle('likely', seen > last.t); put($('radar-at'), text); put($('radar-ago'), then);
    const bar = $('wind-back'), v = t - start(); if (+bar.value !== round(v / 60) * 60) bar.value = v; bar.parentElement.style.setProperty('--t', at(t)); if (bar.said !== text + then) { bar.said = text + then; bar.setAttribute('aria-valuetext', `${text}, ${then.toLowerCase()}`); $('rain').setAttribute('aria-label', `Rain on the radar, ${text}, ${then.toLowerCase()}`); }
  }

  /* ---------- The map ---------- */
  function lay() { // everything where it goes at this zoom
    const s = S * 2 ** -z; if (!w) return;
    if (z < 0 && !photos[2].hasAttribute('src')) photos[2].src = MAPS[2].photo; // the finest is only for the closer levels, so it waits to be wanted
    photos.forEach((img, i) => { const { home: [x, y], at } = MAPS[i], k = 2 ** (at - z); img.style.transform = `translate(${w / 2 - x * S * k}px, ${h / 2 - y * S * k}px) scale(${k})`; if (at < OUT) img.style.opacity = 1 - ease((z - at - .5) * 2); });
    region.style.setProperty('--km', `${s / KM}px`); towns.forEach((box, i) => { box.style.opacity = min(max(1 - 2.5 * abs(min(max(z, IN), OUT) - LAYERS[i][0]), 0), 1); });
    rings.forEach(({ c, label, km, x = 0, y = 0, long = 0 }) => { // none so small it crowds the middle, and none whose label has gone off the map
      const k = s / KM, room = min(w / 2 - abs(x) * k - long / 2, h / 2 - abs(y) * k - .6 * rem); c.setAttribute('cx', w / 2); c.setAttribute('cy', h / 2); c.setAttribute('r', (km * k).toFixed(1));
      c.style.opacity = label.style.opacity = long ? ease((km * 2 ** -z - 13) / 6) * ease(room / (.5 * rem)) : 0;
    }); draw();
  }
  function fit() {
    w = region.clientWidth; h = region.clientHeight; rem = parseFloat(getComputedStyle(document.documentElement).fontSize); if (!w || !h) return;
    S = max(1.04 * w / W, 1.03 * h / H, 38 * rem / W); const D = min(devicePixelRatio || 1, 2, Math.sqrt(1.3e6 / (w * h))), c = $('rain'); // rain has soft edges, so a big screen doesn't need every dot
     if (c.width !== round(w * D) || c.height !== round(h * D)) { c.width = round(w * D); c.height = round(h * D); }
    for (const p of photos) p.style.width = `${W * S}px`;
    point(); lay();
  }
  function names() { // each goes on its own side of its dot, or the other where it would run off the map or into something, or not at all. Then the rings' labels go where there's room
    const here = region.querySelector('.here'), half = .6 * rem, edge = region.getBoundingClientRect(); put(here, goal === IN ? 'Golden Beach' : 'Caloundra'); // what the middle is called, close enough to tell the two apart
    const boxes = q => [...region.querySelectorAll(q)].filter(e => !e.hidden).map(e => { const a = e.getBoundingClientRect(); return [a.left - edge.left, a.top - edge.top, a.right - edge.left, a.bottom - edge.top]; }), fixed = [...boxes('.taken, .zoom'), [w / 2 - .5 * rem, h / 2 - .7 * rem, w / 2 + here.offsetWidth, h / 2 + .7 * rem]];
    const clear = ([a, b, c, d], all) => a > half && c < w - half && b > .6 * half && d < h - .6 * half && !all.some(([l, t, r, u]) => a < r && c > l && b < u && d > t); let busy = fixed;
    towns.forEach((box, i) => { const level = LAYERS[i][0], k = S / KM / 2 ** level, all = [...fixed, ...level === goal ? boxes('.beyond') : []]; for (const el of box.children) {
      const x = w / 2 + el.style.getPropertyValue('--x') * k, y = h / 2 + el.style.getPropertyValue('--y') * k, long = el.offsetWidth || el.long, own = el.dataset.side; el.long = long;
      const spread = side => [side ? x - long : x - .3 * rem, y - half, side ? x + .3 * rem : x + long, y + half], side = [own, own ? '' : 'left'].find(side => clear(spread(side), all));
      el.hidden = side == null; el.classList.toggle('left', side === 'left'); if (side != null) all.push(spread(side));
    } if (level === goal) busy = all; });
    const k = S / KM / 2 ** goal; for (const r of rings) { // round from just north of east
      const long = r.label.offsetWidth, turn = [20, -20, 35, -35, 50, -50, 65, -65, 80, -80, 100, -100, 120, -120, 140, -140, 160, -160, 180].map(d => [cos(d * PI / 180) * r.km, -sin(d * PI / 180) * r.km]), fits = ([x, y]) => clear([w / 2 + x * k - long / 2, h / 2 + y * k - half, w / 2 + x * k + long / 2, h / 2 + y * k + half], busy), to = turn.find(fits);
      [r.x, r.y] = to ?? turn[0]; r.long = to || r.km * k > hypot(w, h) / 2 ? long : 0; r.label.style.setProperty('--x', r.x.toFixed(2)); r.label.style.setProperty('--y', r.y.toFixed(2));
    }
  }
  const faces = () => { $('radar-in').disabled = goal === IN; $('radar-out').disabled = goal === OUT; point(); };
  function zoom(n, quick) {
    goal = min(max(n, IN), OUT); keep(goal); faces(); cancelAnimationFrame(trip); const from = z, t0 = performance.now(), time = quick || calm.matches ? 0 : GLIDE;
    (function step(at) { const p = time ? min(max((at - t0) / time, 0), 1) : 1; z = from + (goal - from) * ease(p); lay(); if (p < 1 && on) trip = requestAnimationFrame(step); })(t0);
  }
  // The nearest rain: whatever the card's words are about, so the two always agree, or else what's on the widest picture. `to` is how finely to say how far.
  const nearby = () => { const n = named(), f = far?.near; return n ? { km: n.km, way: n.way, to: 5 } : f ? { km: f.km * 2, way: f.way, to: 10 } : null; }, about = n => round(n.km / n.to) * n.to || n.to;
  const shows = (n, level) => { const a = n.way * PI / 180, k = S / KM / 2 ** level; return level === OUT || abs(sin(a) * n.km * k) < w / 2 && abs(cos(a) * n.km * k) < h / 2; }; // whether it's on the map there
  const outTo = n => { let to = goal; while (to < OUT && !shows(n, to)) to++; return to; };
  // Rain that's too far off to see this close in: a button at the edge of the map, on the side it's on. Press it to zoom out just far enough.
  function point() {
    const b = $('radar-far'), n = nearby(), a = n && n.way * PI / 180; pointed = n?.km; b.hidden = !n || !w || shows(n, goal);
    if (!b.hidden) {
      const far = about(n), html = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 40V9M11 22L24 9l13 13" transform="rotate(${round(n.way)} 24 24)"/></svg>Rain ${far} km`; if (b.was !== html) { b.innerHTML = b.was = html; b.setAttribute('aria-label', `Rain ${far} km ${compass(n.way)}. Zoom out to see it`); }
      const east = n.way < 180, box = region.querySelector(east ? '.zoom' : '.taken'), pad = .7 * rem, up = cos(a) > .4, down = cos(a) < -.4;
      b.style.left = `${east ? w - pad - b.offsetWidth : pad}px`; b.style.top = `${up ? box.offsetTop + box.offsetHeight + .5 * rem : down ? h - pad - b.offsetHeight : h / 2 + rem}px`;
    }
    if (w) names();
  }

  function open() {
    on = true; t = 0; rest = BEAT * 1.6; show = 1; held = 0; loop = []; pics = new Map(); free = Array.from({ length: SLOTS }, (_, i) => i); far = undefined; sure = busy = false; playing = !calm.matches; z = goal;
    region = card.querySelector('.region'); towns = [...region.querySelectorAll('.towns')]; photos = MAPS.map((_, i) => region.querySelector(`[data-map="${i}"]`)); rings = RINGS.map((km, i) => ({ km, c: region.querySelectorAll('circle')[i], label: region.querySelectorAll('.far')[i] })); ask = globalThis.Worker && globalThis.OffscreenCanvas ? aside(new URL('echo.js', import.meta.url)) : null;
    try { rain = showers($('rain'), () => { for (const p of pics.values()) { p.has = [false, false]; p.key = ''; } load(); }); } catch (e) { console.warn('radar', e); rain = null; }
    if (!rain) { card.querySelector('.taken').hidden = false; put($('radar-ago'), 'This browser can’t draw the rain'); }
    $('reel').onclick = () => { playing = !playing; if (playing) { rest = 0; if (loop.length && t >= end()) t = loop[0].t; } face(); };
    $('wind-back').oninput = e => { playing = false; show = 1; t = loop.length ? min(max(start() + +e.target.value, loop[0].t), end()) : 0; face(); draw(); };
    $('wind-back').onkeydown = e => { const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!by) return; e.preventDefault(); e.target.value = +e.target.value + by * STEP; e.target.oninput(e); }; // a picture at a time
    $('radar-in').onclick = () => zoom(goal - 1); $('radar-out').onclick = () => zoom(goal + 1); $('radar-far').onclick = () => { const n = nearby(); zoom(n ? outTo(n) : goal + 1); };
    let from = 0; pinch(region, { start: () => { cancelAnimationFrame(trip); from = z; }, by: v => { const n = from - Math.log2(v); z = n < IN ? max(IN + (n - IN) / 4, IN - .3) : n > OUT ? min(OUT + (n - OUT) / 4, OUT + .12) : n; lay(); }, end: () => zoom(round(min(max(z + (z > from ? .2 : z < from ? -.2 : 0), IN), OUT))), step: n => zoom(goal - (n || (goal > IN ? 1 : -1))) }); // twice in one place goes closer, like the big map
    watch = new ResizeObserver(fit); watch.observe(region); document.fonts?.ready.then(() => on && fit()); fit(); faces(); face(); load();
  }
  return {
    open, close() { on = false; turn++; cancelAnimationFrame(trip); watch?.disconnect(); ask?.stop(); rain?.end(); rain = ask = null; pics.clear(); JOBS.clear(); }, // each picture is a few hundred kilobytes, twice over
    fresh() { if (on) load(); }, tell() { if (!on) return; face(); if (nearby()?.km !== pointed) point(); },
    // What the wider pictures add when there's nothing on the closer ones: where the nearest rain is.
    says() {
      if (!far) return ''; if (!far.near) return 'No rain within 200 km.'; const { km, way } = far.near, a = way * PI / 180, [x, y] = far.flow ? arrow(far.flow, WIDE / 2 + sin(a) * km / KM, WIDE / 2 - cos(a) * km / KM) : [], fast = hypot(x, y) * KM * 2 * 6 > 5;
      return `Nearest rain ${about({ km: km * 2, to: 10 })} km ${compass(way)}${x == null ? '' : fast ? `, heading ${compass(bearing(x, y))}` : ', hardly moving'}.`;
    },
    move(gone) {
      if (!on || !loop.length || !playing) return; const last = loop.at(-1).t, stop = end();
      if (rest > 0) rest -= gone;
      else if (t < stop) { const next = min(t + gone / PACE * STEP, stop); if (t < last && next >= last && stop > last) { t = last; rest = BEAT; } else t = next; if (t === stop) rest = REST; held = 0; }
      if (t === stop && rest <= FADE) {
        const early = busy && loop[0].t > start() + 2 * STEP && held < 5000; // the older ones are still on their way, so wait for them, but not for long
        if (early || loop.length < 2 && !sure) { rest = FADE; held += gone; face(); } else if (rest <= 0) { t = loop[0].t; held = show = 0; face(); }
      }
      show = calm.matches ? 1 : t === stop && rest < FADE ? max(rest, 0) / FADE : min(show + gone / FADE, 1); draw();
    },
  };
}
