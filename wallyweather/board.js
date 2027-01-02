// Today and tomorrow on one time line, a day to a screen: the sky with the tide as its sea, then the wind, then the waves.
import { paintSky, orbs } from './sky.js';
import { sunHeight } from './model.js';
import { SAIL_RANGE, surface, kindOf } from './rules.js';
import { nearest, reading } from './local.js';
import { weatherIcon, outside, dropIcon, sockIcon, tideIcon, waveIcon, moonFace, play } from './weather-icons.js';
import { activityIcon } from './action.js';
import { starsAt, WIDE } from './stars.js';
import { calm } from './calm.js';
import { tabbed } from './phone.js';
import { HOUR, DAY, at12, clock, hourOf, span, compass, num, speed, toUnit, unit, units } from './format.js';

const f1 = v => v.toFixed(1), HALF = HOUR / 2, ARM = 11; // how far the words by your finger's line can reach, in ems
// A smooth line that never overshoots its points.
function slopes(p) {
  const slope = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0] || 1));
  return p.map((_, i) => i === 0 ? slope[0] : i === p.length - 1 ? slope.at(-1) : slope[i - 1] * slope[i] <= 0 ? 0 : 2 * slope[i - 1] * slope[i] / (slope[i - 1] + slope[i]));
}
function curve(p) {
  if (p.length < 3) return p.map((q, i) => `${i ? 'L' : 'M'}${f1(q[0])} ${f1(q[1])}`).join('');
  const m = slopes(p);
  return `M${f1(p[0][0])} ${f1(p[0][1])}` + p.slice(1).map((q, i) => { const d = (q[0] - p[i][0]) / 3; return `C${f1(p[i][0] + d)} ${f1(p[i][1] + m[i] * d)} ${f1(q[0] - d)} ${f1(q[1] - m[i + 1] * d)} ${f1(q[0])} ${f1(q[1])}`; }).join('');
}

// Where that line is at any point across, so a dot can ride along it. Null off either end.
const leans = new WeakMap();
function along(p, px) {
  const i = p?.length > 1 ? p.findIndex(q => q[0] >= px) : -1; if (i < 1) return i ? null : p[0][0] - px < 1 ? p[0][1] : null;
  const [a, b] = [p[i - 1], p[i]], wide = b[0] - a[0], u = (px - a[0]) / wide, v = 1 - u; if (p.length < 3) return a[1] * v + b[1] * u;
  const m = leans.get(p) ?? leans.set(p, slopes(p)).get(p); return v * v * (a[1] * (1 + 2 * u) + m[i - 1] * wide * u) + u * u * (b[1] * (1 + 2 * v) - m[i] * wide * v);
}

// The highest and lowest a line gets between two points across.
function reach(p, a, b) {
  const at = px => { const i = p.findIndex(q => q[0] >= px), [l, r] = [p[i - 1], p[i]]; return !l ? (r ?? p.at(-1))[1] : l[1] + (r[1] - l[1]) * (px - l[0]) / (r[0] - l[0]); };
  const l = [at(a), at(b), ...p.filter(q => q[0] > a && q[0] < b).map(q => q[1])];
  return [Math.min(...l), Math.max(...l)];
}

// `look(t)` hears which hour is under the pointer, and `turn(n)` which day has slid into view: 0 today, 1 tomorrow.
// Each graph has a card of its own, on every screen. The cards, their titles and their scales hold still, and only the lines slide. A phone's titles say what the lines come to as well, as there's no room beside them.
export function board(box, look, turn) {
  box.innerHTML = '<div class="days" role="group" aria-label="Which day"><i></i><button type="button" aria-pressed="true">Today</button><button type="button" aria-pressed="false">Tomorrow</button></div><div class="frames" aria-hidden="true"></div><div class="names" aria-hidden="true"></div><div class="scroll" tabindex="0" role="group" aria-label="Sky, tide, wind and waves through the day, then tomorrow. Use the left and right arrow keys to see any hour, and how each activity rates then."><div class="reel" aria-hidden="true"><canvas class="sky"></canvas><svg class="plot"></svg><svg class="plot aim"></svg><div class="strip"></div><div class="labels"></div><i class="page"></i><i class="page"></i></div><a class="beacon" href="https://www.bom.gov.au/products/IDQ60901/IDQ60901.99496.shtml" target="_blank" rel="noopener" draggable="false" title="Live wind at the North West 10 beacon, on the Bureau’s site">North West 10<span class="unseen"> beacon’s live wind, on the Bureau’s site</span><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 35 35 13M17 13h18v18"/></svg></a></div>';
  const [pick, frames, names, scroll] = box.children, [thumb, ...ends] = pick.children, [reel, beacon] = scroll.children, [canvas, svg, aim, strip, labels] = reel.children;
  let scale = null, painted = null, last = null, framed = false, page = 0, goal = 0, laid = 0, held = false, late = null, boxed = false; // the day on show, the one it's sliding to, how wide each is, whether a finger's down, and what's waiting to be drawn

  function draw(m) {
    if (held) { late = m; return; } // not under a finger: the slide would catch on it
    last = m; late = null;
    const W = reel.clientWidth, H = reel.clientHeight;
    if (!W || !H) return;
    laid ||= scroll.clientWidth;
    const r = parseFloat(getComputedStyle(document.documentElement).fontSize), { t0, now, f, tide, days, beaches } = m, t1 = t0 + 2 * DAY, [sails, surfs, swims] = ['sail', 'surf', 'swim'].map(a => m.acts.includes(a)); // what's off leaves no marks
    const live = reading(m), nx = (now - t0) / (t1 - t0) * W, x = t => (t - t0) / (t1 - t0) * W, wide = W / 2, hour = W / 48, inside = l => (l ?? []).filter(p => p.t >= t0 && p.t <= t1), hours = inside(f.hours);
    const out = [], put = (tx, ty, s, cls = '', anchor = 'middle', more = '') => out.push(`<text x="${f1(tx)}" y="${f1(ty)}" class="${cls}" text-anchor="${anchor}"${more}>${s}</text>`);
    const within = (px, t, by) => { const left = t < t0 + DAY ? 0 : wide; return Math.min(Math.max(px, left + by * r), left + wide - by * r); }; // keeps words clear of the ends of their day
    const every = n => { const l = []; for (let t = t0; t < t1; t += n * HOUR) if (hourOf(t)) l.push(t); return l; }, gap = hour > 1.7 * r ? 2 : 3, ticks = every(gap);

    const damp = t => Math.round((hours.find(p => p.t === t)?.rain ?? 0) * 20) * 5; // the chance of rain, to the nearest 5%

    /* ---------- Heights ---------- */
    const css = getComputedStyle(box), own = k => (parseFloat(css.getPropertyValue(k)) || 0) * r, dry = !ticks.some(t => damp(t) >= 15), top = own('--lead') + own('--strip') - (dry ? own('--dry') : 0); framed = own('--framed') > 0; boxed = framed || own('--boxed') > 0; // `framed` is a phone, and `boxed` anywhere with cards. On a phone, a dry day's row of raindrops goes to the graphs
    const feet = own('--feet'), under = feet ? .4 * r + feet : .5 * r, foot = surfs ? (boxed ? 2 : 1.7) * r : boxed ? under : .3 * r, room = H - top - 11.7 * r - feet - foot; // on a phone, what the titles, the numbers and the gaps leave for the lines
    const two = hour < 1.5 * r, stack = gap * hour < 5.4 * r, left = H - top - (stack ? 7.2 : 6.3) * r - under - foot; // the wave numbers stack when there's no room side by side. Off a phone, `left` is what the numbers and the gaps leave for the lines
    // Off a phone the sky gets what its names and pictures need, and the wind always gets the most of the rest.
    const skyH = framed ? Math.max(.34 * room, 7.5 * r) : boxed ? Math.min(Math.max(.34 * left, Math.min(9.4 * r, .375 * left)), 16 * r) : Math.max(own('--air'), Math.min((H - top) * own('--share') / r, 16 * r));
    const skyB = boxed ? Math.round(top + skyH) : top + skyH, squat = !boxed && skyH < 8 * r; // a phone on its side has a low sky, so its words and pictures have to share
    const waveB = H - foot, waveT = waveB - Math.max(2 * r, framed ? .22 * room : boxed ? Math.min(.39 * (left - skyH), 7.2 * r) : own('--waves')), wordsT = waveT - (stack ? 2.8 : 1.9) * r;
    const windT = skyB + (framed ? 5.4 : boxed ? 3.3 : 3.8) * r, windB = Math.max(windT + 3 * r, framed ? waveT - 6.3 * r - feet : boxed ? waveT - (stack ? 3.9 : 3) * r - under : wordsT - .6 * r), flagY = skyB + (framed ? -.18 : boxed ? -.3 : .15) * r; // neither is ever less than a sliver: halfway through a turn there's no room at all
    const cards = framed ? [[0, skyB], [skyB + 1.1 * r, windB + .4 * r + feet], [windB + 1.1 * r + feet, H]] : boxed ? [[0, skyB], [skyB + .8 * r, windB + under], [windB + under + .7 * r, H]] : [];
    // The scale's numbers sit on their lines at the left of both days, or at the right while the line for now would run into them. `chips` is where, so that words and arrows keep clear. Off a phone the titles are in the rows of numbers, so the first of those make way.
    const swap = boxed && nx < 3.6 * r, axis = [], chips = [], rung = (at, words) => { axis.push(`<span class="num" style="top:${f1(at)}px">${words}</span>`); if (boxed) for (const from of swap ? [wide, W] : [0, wide]) { const ends = [.4 * r, (1.1 + .5 * words.length) * r].map(k => from + (swap ? -k : k)); chips.push([Math.min(...ends), at - .6 * r, Math.max(...ends), at + .6 * r]); } };
    box.classList.toggle('swap', swap);
    const past = px => framed || !boxed || px % wide > 8.4 * r;

    /* ---------- Hours, weather, temperature and rain ---------- */
    strip.innerHTML = ['Today', 'Tomorrow'].map((name, i) => `<b class="name" style="left:${f1(i * wide)}px">${name}</b>`).join('') + ticks.map(t => {
      const h = f.hours.find(p => p.t === t), wet = damp(t);
      return `<div class="tick${t < now - gap / 2 * HOUR ? ' gone' : ''}" style="left:${f1(x(t))}px"><span>${at12(t)}</span>${h?.temp == null ? '' : `${weatherIcon(h.code, sunHeight(t) > -1, Math.abs(t - now) <= gap / 2 * HOUR ? 'live' : 'still', outside(t, h))}<b>${num(h.temp)}°</b>`}${wet >= 15 ? `<i>${dropIcon(wet / 100)}${wet}%</i>` : ''}</div>`;
    }).join('');

    /* ---------- Sky and sea ---------- */
    Object.assign(canvas.style, { top: `${top}px`, width: `${W}px`, height: `${skyB - top}px` }); // on a phone it ends on a whole dot, where its corners do
    const turns = (tide?.turns ?? []).filter(e => e.t > t0 - 7 * HOUR && e.t < t1 + 7 * HOUR), high = Math.max(1.6, ...turns.map(e => e.h)), low = Math.min(0, ...turns.map(e => e.h));
    const seaY = v => skyH - (2.4 + (v - low) / (high - low) * 2.6) * r, sea = t => seaY(tide?.level(t) ?? (high + low) / 2), horizon = skyH - 3.6 * r;
    const key = [W, H, r, t0, tide, ...m.weather]; // painting takes a moment, so only when something changed
    if (!painted || key.some((v, i) => v !== painted[i])) { painted = key; paintSky(canvas, { t0, t1, at: f.at, sea, horizon, rem: r, scale: Math.min(devicePixelRatio || 1, 2) }); }
    const arcY = h => top + horizon - Math.sin(Math.max(h, -8) * Math.PI / 180) * horizon * .6;
    const shade = t => { const h = f.at(t); return 1 - .72 * Math.min(1, Math.max(h.low ?? 0, h.mid ?? 0, .6 * (h.high ?? 0)) / 100); };
    for (const d of days) {
      const p = []; for (let t = d.rise; t <= d.set; t += 900) p.push([x(t), arcY(sunHeight(t))]);
      out.push(`<path d="${curve(p)}" class="arc"/>`);
    }
    // Golden hours: the sun's path turns gold while the sun is low.
    const glows = days.flatMap((d, i) => d.golden.map((g, n) => [...g, i, m.skies[i].find(e => e.key === (n ? 'sunset' : 'sunrise'))])).map(([a, b, i, e]) => {
      const p = [], good = /Good|Great/.test(e?.rating); for (let i = 0; i <= 8; i++) { const t = a + (b - a) * i / 8; p.push([x(t), arcY(sunHeight(t))]); }
      out.push(`<path d="${curve(p)}" class="gilt"/>`);
      return { a, b, at: within(x((a + b) / 2), a, 3.6), y: Math.max(arcY(6), top + 5.9 * r), name: good ? e.name : 'Golden hour', more: e ? ` data-sky="${e.key}" data-day="${i}"` : '', rated: good ? ` data-stars="${e.rating}"` : '' };
    });
    let prior = -Infinity;
    const tides = turns.filter(e => e.t >= t0 && e.t < t1).map(e => {
      const at = within(x(e.t), e.t, 2.3), up = at - prior < 3.9 * r; // no room beside the last one: name it above the line
      prior = at;
      return { ...e, at, up, y: top + seaY(e.h) };
    });
    for (const o of days.flatMap(d => orbs(d.start, d.start + DAY))) {
      if (o.kind === 'sun') { // where it is now, or at its highest
        const up = Math.abs(now - o.t) < 12 * HOUR && sunHeight(now) > 0, t = up ? now : o.t, a = shade(t);
        out.push(`<g transform="translate(${f1(x(t))} ${f1(arcY(sunHeight(t)))})"><circle r="${3.6 * r}" fill="url(#glow)" opacity="${f1(a * .9)}"/><circle r="${.95 * r}" fill="#ffe08a" opacity="${(.35 + .65 * a).toFixed(2)}"/><circle r="${.78 * r}" fill="#fff6d6" opacity="${(.2 + .8 * a).toFixed(2)}"/></g>`);
      } else {
        const mx = within(x(o.t), o.t, 2), words = tides.find(e => e.up && Math.abs(e.at - mx) < 3.3 * r), gold = !two && !squat && glows.find(g => Math.abs(g.at - mx) < 4.2 * r);
        const my = Math.min(arcY(Math.min(o.height, 60)), words ? Math.max(words.y - 4 * r, top + 1.2 * r) : H, gold ? Math.max(gold.y - 4.3 * r, top + 1.1 * r) : H); // clear of a tide's name, and a golden hour's
        out.push(`<g transform="translate(${f1(mx)} ${f1(my)}) rotate(-18)" opacity="${(.3 + .7 * shade(o.t)).toFixed(2)}"><circle r="${.95 * r}" fill="#25395a"/>${moonFace(.95 * r, o.age)}</g>`);
      }
    }
    if (!two && !squat) for (const { a, b, at, y, name, more, rated } of glows) { put(at, y - 2.5 * r, name, 'glow big', 'middle', more + rated); put(at, y - 1.45 * r, span(a, b), 'glow', 'middle', more); } // press them for the card
    // The sea turns bright while it runs into Currimundi Lake by day, with the times beside the high tide's.
    if (!two && swims && beaches.some(b => b.lake)) for (const { from, to } of tide?.lake.fills ?? []) {
      const e = tides.find(q => q.high && q.t > from && q.t < to), d = days.find(q => to > q.rise && from < q.set);
      if (!e || !d || e.up) continue;
      const page = e.t < t0 + DAY ? 0 : wide, by = 6.4 * r, ok = v => v > page + 3.6 * r && v < page + wide - 3.6 * r && tides.every(q => q.up || Math.abs(v - q.at) > 5.5 * r);
      const usual = [e.at - by, e.at + by].find(ok); if (!usual) continue;
      const at = Math.abs(usual - nx) < 3.8 * r ? [nx - 3.8 * r, nx + 3.8 * r].filter(ok).sort((a, b) => Math.abs(a - usual) - Math.abs(b - usual))[0] ?? usual : usual; // clear of the line for now
      const y = Math.max(...[-3.4, 0, 3.4].map(k => top + sea(t0 + (at + k * r) / W * (t1 - t0))));
      const p = []; for (let t = Math.max(from, d.start); t <= Math.min(to, d.start + DAY); t += 600) p.push([x(t), top + sea(t)]);
      out.push(`<path d="${curve(p)}" class="fills"/>`);
      put(at, y + 1.35 * r, 'Lake fills', 'on-sea lake big'); put(at, y + 2.25 * r, span(from, to), 'on-sea lake');
    }
    for (const { t, h, high, at, up, y } of tides) {
      const base = y - (up ? 3 * r : 0), over = up ? ' over' : '';
      out.push(`<circle cx="${f1(x(t))}" cy="${f1(y)}" r="${.27 * r}" fill="#fff"/>`);
      const named = boxed && high && !up && skyB - y > 3.4 * r, by = named ? 1 : 0; if (named) put(at, base + 1.15 * r, 'High tide', 'on-sea'); // there's no column on a phone to name it
      put(at, base + (1.2 + by) * r, `${num(h, 1)} m`, `on-sea big${over}`); put(at, base + (2.1 + by) * r, at12(t), `on-sea${over}`);
    }

    // An arrow showing which way the wind or waves are heading.
    const arrows = [], arrow = (cx, cy, dir, cls, size = 1) => { if (dir != null) arrows.push({ x: cx - .6 * r, y: cy - .6 * r, width: 1.2 * r, height: 1.2 * r }) && out.push(`<path transform="translate(${f1(cx)} ${f1(cy)}) rotate(${Math.round(dir + 180)}) scale(${.066 * size * r})" d="M0-9L6.5 7.5 0 4-6.5 7.5z" class="way${cls}"/>`); };

    /* ---------- Wind ---------- */
    const seen = inside(m.here), cape = inside(m.cape).filter(o => o.t <= now), wind = hours.filter(h => h.speed != null), ahead = wind.filter(h => h.t > now), stop = seen.at(-1)?.t ?? now;
    const most = Math.max(...wind.map(h => h.speed + (h.t > now ? h.margin * .7 : 0)), ...ahead.map(h => (h.gust ?? 0) + .5), ...seen.map(o => o.speed), ...cape.map(o => o.speed + 1), framed ? live.gust ?? 0 : (live.gust ?? 0) / (1 - 1.5 * r / (windB - windT)), SAIL_RANGE[1] + 3), liked = m.range ?? SAIL_RANGE; // with room for the words on the gusts right now. `liked` is the wind for what you sail
    const plain = units.knots ? 10 : 20 / 1.852, max = Math.max(Math.ceil(most / 2) * 2, boxed ? 2 * plain / (1 - .9 * r / (windB - windT)) : 0), y = v => windB - v / max * (windB - windT), each = framed && windB - y(plain) < 1.9 * r ? 2 * plain : plain; // two numbers at the least, though in a gale a phone only has room for every second one
    const [lo, hi] = liked.map(v => Math.max(y(v), windT)); // a kite's goes off the top on most days
    let blow = [], puffs = [], ways = []; // the wind's line, the gusts', and where Cape Moreton's arrows are
    if (wind.length || seen.length) {
      if (sails) out.push(`<rect y="${f1(hi)}" width="${W}" height="${f1(lo - hi)}" class="range"/>`);
      for (let v = 0; v <= max; v += each) { out.push(`<path d="M0 ${f1(y(v))}H${W}" class="${v ? 'grid' : 'axis'}"/>`); if (boxed ? v && y(v) > windT + .85 * r : true) rung(y(v), `${Math.round(toUnit(v))}`); }
      // The best line we have: measured until now, forecast after.
      const at = p => [x(p.t), y(p.speed)], done = seen.map(at), carry = !ahead.length && seen.length && live.wind?.seen ? [[nx, y(live.wind.speed)]] : [], start = seen.length && now - stop < 3 * HOUR ? [done.at(-1)] : [];
      const to = [...start, ...wind.filter(h => h.t > Math.max(stop, start.length ? 0 : now)).map(at)];
      blow = seen.length ? [...done, ...carry, ...to.slice(start.length)] : wind.map(at);
      if (blow.length > 1) out.push(`<path d="${curve(blow)}L${f1(blow.at(-1)[0])} ${f1(windB)}L${f1(blow[0][0])} ${f1(windB)}z" fill="url(#zones)"/>`);
      const fan = [{ t: now, speed: live.wind?.speed ?? 0, margin: 0 }, ...ahead];
      if (ahead.length > 1) out.push(`<path d="${curve(fan.map(h => [x(h.t), y(h.speed + h.margin)]))}L${fan.toReversed().map(h => `${f1(x(h.t))} ${f1(y(Math.max(0, h.speed - h.margin)))}`).join('L')}z" class="spread"/>`);
      puffs = [...(ahead.length && live.h.gust != null ? [{ t: now, gust: live.gust ?? Math.max(live.h.gust, live.wind.speed) }] : []), ...ahead].filter(h => h.gust != null).map(h => [x(h.t), y(h.gust)]);
      if (puffs.length > 1) out.push(`<path d="${curve(puffs)}" class="gusts"/>`);
      const before = wind.filter(h => h.t <= now + HOUR);
      if (before.length > 1) out.push(`<path d="${curve(before.map(at))}" class="said"/>`);
      if (to.length > 1) out.push(`<path d="${curve(to)}" class="wind" stroke="url(#line)"/>`);
      if (done.length > 1) out.push(`<path d="${curve([...done, ...carry])}" class="seen"/>`); // without a forecast, the last reading carries on to now
      // Cape Moreton's wind, out to sea: a fine line, with an arrow an hour, or every second one on a phone, pointing where it's going.
      if (cape.length) {
        const flags = cape.filter((o, i) => o.dir != null && (!two || (cape.length - 1 - i) % 2 === 0) && !(boxed && x(o.t) < .5 * r)); ways = flags.map(o => at(o)).map(([a, b]) => [a - .4 * r, b - .4 * r, a + .4 * r, b + .4 * r]);
        out.push(`<path d="${curve(cape.map(at))}" class="cape"/>`, ...flags.map(o => `<path transform="translate(${at(o).map(f1)}) rotate(${Math.round(o.dir + 180)}) scale(${(.05 * r).toFixed(2)})" d="M0-9L6.5 7.5 0 4-6.5 7.5z" class="cape-way"/>`));
        const o = cape.at(-1); put(0, 0, `Cape Moreton <tspan class="big">${speed(o.speed)} ${unit()} ${compass(o.dir)}</tspan>${now - o.t > 1.5 * HOUR ? ` at ${at12(o.t)}` : ''}`, 'halo cape-name', 'end');
      }
      // Name each day's strongest wind, unless it's now.
      for (const { peak: top } of days) {
        if (!top || top.speed < 5 || Math.abs(top.t - now) < .75 * HOUR) continue;
        out.push(`<circle cx="${f1(x(top.t))}" cy="${f1(y(top.speed))}" r="${.36 * r}" class="${top.seen ? 'dot' : 'peak'}"/>`);
        put(x(top.t), y(top.speed), `<tspan class="big">${speed(top.speed)} ${unit()}</tspan> ${at12(top.t)}`, 'halo ink strongest blow');
      }
      // The value at the line for now names the gusts. Tomorrow has none, so name them a few hours from the peak, where their line leaves room.
      for (const { start: from, peak: top } of days.slice(+(!framed && live.gust != null && windB - y(live.wind.speed) > 1.6 * r))) {
        const first = Math.max(now + 1.5 * HOUR, from + HOUR), last = from + 21 * HOUR, late = top?.t + 4 * HOUR <= last, t = late ? Math.max(first, top.t + 4 * HOUR) : top?.t - 4 * HOUR;
        if (puffs.length > 1 && t >= first && t <= last) put(x(t), reach(puffs, x(t) - (late ? 0 : 2.8 * r), x(t) + (late ? 2.8 * r : 0))[0] - .5 * r, 'Gusts', 'note puff', late ? 'start' : 'end');
      }
      // Speed and direction every few hours: measured where we have it.
      for (const t of ticks) {
        const o = t <= now && seen.find(q => Math.abs(q.t - t) < 1200), h = o || hours.find(p => p.t === t);
        if (h?.speed == null || !past(x(t))) continue;
        const cy = windT - (framed ? .55 : boxed ? .7 : 1) * r, gone = t < now ? ' gone' : '';
        put(x(t) - .15 * r, cy, speed(h.speed), `speed${gone}${sails && h.speed >= liked[0] - .5 && h.speed <= liked[1] + .5 ? ' in' : ''}`, 'end');
        if (h.speed >= 1) arrow(x(t) + (stack ? .57 : .85) * r, cy - .46 * r, h.dir ?? hours.find(p => p.t === t)?.dir, gone, stack ? .9 : 1); // on a phone it keeps close, or it reads as the next number's
      }
    } else put(1.5 * r, (windT + windB) / 2, 'Wind not available right now', 'ink', 'start');

    /* ---------- Waves ---------- */
    const waves = hours.filter(h => h.wave != null), buoy = inside(m.buoy).filter(b => b.t <= now), read = buoy.at(-1)?.t ?? 0, on = waves.filter(h => h.t > read), biggest = h => h.top ?? h.wave;
    // Its scale has a number every half metre if they fit, and two at the least, which can take a little more headroom.
    const deep = waveB - waveT, highest = Math.max(1.6, ...waves.map(biggest), ...buoy.map(b => Math.max(b.top ?? b.h, b.one ?? 0))) * 1.06, step = [.5, 1, 1.5, 2, 3].find(n => n / highest * deep > (framed ? 1.25 : 1.4) * r) ?? 4, tall = Math.max(highest, boxed ? 2 * step / (1 - .6 * r / deep) : 0), waveY = v => waveB - v / tall * deep;
    let line = [], tops = [], chop = [];
    if (waves.length || buoy.length > 1) {
      const spot = k => p => [x(p.t), waveY(p[k])], under = p => `${curve(p)}L${f1(p.at(-1)[0])} ${f1(waveB)}L${f1(p[0][0])} ${f1(waveB)}z`;
      for (let v = 0; waveY(v) > waveT - .2 * r; v += step) { out.push(`<path d="M0 ${f1(waveY(v))}H${W}" class="${v ? 'grid' : 'axis'}"/>`); if (v && waveY(v) > waveT + (boxed ? .55 : .8) * r) rung(waveY(v), `${v} m`); }
      // Usual height, with the biggest waves above it and the chop raised by local wind below. Measured until now, forecast after.
      const start = buoy.length && now - read < 3 * HOUR ? [spot('h')(buoy.at(-1))] : [], to = [...start, ...on.map(spot('wave'))];
      const carry = !on.length && start.length ? [{ t: now, h: live.wave.h, top: live.wave.top }] : [], readings = [...buoy, ...carry];
      line = [...readings.map(spot('h')), ...on.map(spot('wave'))], tops = [...readings.map(spot('top')), ...on.map(h => [x(h.t), waveY(biggest(h))])];
      const choppy = days.map(d => waves.filter(h => h.chop != null && h.t >= d.start && h.t <= d.start + DAY)).filter(l => l.some(h => h.chop >= .15)), rough = [...new Set(choppy.flat())]; // only days with enough to name
      chop = rough.map(spot('chop'));
      out.push(`<path d="${under(line)}" class="wave-fill"/><path d="${curve(tops)}L${line.toReversed().map(q => q.map(f1).join(' ')).join('L')}z" class="sets"/><path d="${curve(tops)}" class="crest"/>`);
      if (chop.length > 1) out.push(`<path d="${under(chop)}" class="chop"/><path d="${curve(chop)}" class="chop-line"/>`);
      for (const b of buoy) if (b.one != null) out.push(`<circle cx="${f1(x(b.t))}" cy="${f1(waveY(b.one))}" r="${f1(.13 * r)}" class="one"/>`); // the biggest single wave each half hour
      const before = waves.filter(h => h.t <= now + HOUR);
      if (before.length > 1) out.push(`<path d="${curve(before.map(spot('wave')))}" class="said wet"/>`);
      if (to.length > 1) out.push(`<path d="${curve(to)}" class="wave"/>`);
      if (buoy.length > 1) out.push(`<path d="${curve(readings.map(spot('h')))}" class="seen"/>`);
      for (const t of ticks) {
        const o = t <= now && nearest(buoy, t, HOUR / 2), h = hours.find(p => p.t === t), v = o ? o.h : h?.wave;
        if (v == null || !past(x(t))) continue;
        const cx = x(t), cy = wordsT + 1.3 * r, gone = t < now ? ' gone' : '', dir = o?.dir ?? h?.waveDir, beat = o?.period ?? h?.period, period = beat == null ? '' : `${num(beat)} s`;
        if (stack) { put(cx, cy, num(v, 1), `speed${gone}`); arrow(cx - .72 * r, cy + .74 * r, dir, ` wet${gone}`); put(cx + .02 * r, cy + 1.06 * r, period, `beat${gone}`, 'start'); }
        else { const snug = gap * hour < 6.2 * r ? .25 * r : 0; put(cx - .15 * r + snug, cy, num(v, 1), `speed${gone}`, 'end'); arrow(cx + .85 * r, cy - .46 * r, dir, ` wet${gone}`); put(cx + 1.75 * r - snug, cy, period, `beat${gone}`, 'start'); } // where it's tight, a long swell's 12 s would run into the next number
      }
      // Name the layers where you'd look first: just after now, or tomorrow morning.
      for (const d of days) {
        const t = Math.min(Math.max(now + 2.2 * HOUR, d.start + 7 * HOUR), d.start + 22 * HOUR), h = f.at(t);
        if (now >= d.start + DAY || h.wave == null) continue;
        if (framed) put(x(t), waveB, 'Biggest', 'strongest most'); // its title says how big
        else if (d !== days[0] || !live.wave) put(x(t), waveB, `Biggest <tspan class="big">${num(biggest(h), 1)} m</tspan>`, 'ink strongest most');
        const worst = rough.filter(q => q.t >= Math.max(now, d.start) + 2 * HOUR && q.t <= d.start + 22 * HOUR).reduce((a, b) => !a || b.chop > a.chop ? b : a, null);
        if (worst?.chop >= .15) put(x(worst.t), waveB, `Chop ${num(worst.chop, 1)} m`, 'ink strongest rough');
      }
      // Say where the readings come from, if there's room between their line and the chop.
      const from = boxed && !swap ? 3.5 * r : .7 * r, room = (x(Math.min(now, t0 + DAY)) - from) / r, long = room > 16.8, near = l => l.filter(([px]) => px < from + (long ? 16.3 : 8.3) * r).map(q => q[1]);
      const noteY = Math.max(...near(buoy.map(spot('h')))) + 1.35 * r;
      if (buoy.length > 1 && room > 8.8 && noteY < Math.min(waveB, ...near(chop)) - .35 * r) put(from, noteY, long ? 'Measured by the Caloundra wave buoy' : 'Measured by buoy', 'note', 'start');
    } else put(1.5 * r, waveB - r, 'Waves not available right now', 'ink', 'start');
    // What the wind does to the surf while it's light. Spells under an hour and a half join the one before.
    const runs = [];
    if (surfs) for (const d of days) {
      const slots = []; for (let t = Math.round(d.first / HALF) * HALF; t < d.last - 900; t += HALF) { const h = f.at(t + 900); if (h.speed != null) slots.push({ t, v: surface(h, beaches) }); }
      const mine = [];
      slots.forEach(({ t }, i) => {
        const near = slots.slice(Math.max(0, i - 1), i + 2), v = near.reduce((s, q) => s + q.v, 0) / near.length, kind = v >= .8 ? 'Clean' : v >= .45 ? 'Bumpy' : 'Messy', run = mine.at(-1);
        if (run?.kind === kind) run.to = t + HALF; else mine.push({ kind, from: t, to: t + HALF });
      });
      for (let i; mine.length > 1 && (i = mine.findIndex(q => q.to - q.from < 1.5 * HOUR)) >= 0;) {
        const [q] = mine.splice(i, 1), by = mine[i - 1] ?? mine[i]; by.from = Math.min(by.from, q.from); by.to = Math.max(by.to, q.to);
        if (mine[i]?.kind === mine[i - 1]?.kind) { mine[i - 1].to = mine[i].to; mine.splice(i, 1); }
      }
      runs.push(...mine);
    }
    for (const { kind, from, to } of runs) {
      const a = x(from) + 1, b = x(to) - 1, cls = `${kind.toLowerCase()}${to <= now ? ' gone' : ''}`, [l, q] = nx > a && nx < b ? (nx - a > b - nx ? [a, nx] : [nx, b]) : [a, b]; // the word goes on the longer side of now
      out.push(`<rect x="${f1(a)}" y="${f1(waveB + .35 * r)}" width="${f1(b - a)}" height="${f1(1.3 * r)}" rx="${f1(.3 * r)}" class="surface ${cls}"/>`);
      if (q - l > 3.1 * r) put((l + q) / 2, waveB + 1.33 * r, kind, `surface-name ${cls}`);
    }
    if (runs.length) axis.push(`<span class="num surf" style="top:${f1(waveB + r)}px">Surf</span>`);
    if (feet) for (const t of ticks) for (const at of surfs ? [windB] : [windB, waveB]) put(x(t), at + 1.05 * r, at12(t), 'foot');

    /* ---------- Sessions: a beam of light through the sky, the wind and, for a surf or swim, the waves ---------- */
    const beams = [], discs = [];
    for (const p of m.plans.flat()) {
      if (p.none || p.over || p.spare) continue;
      const a = f1(x(p.from)), w = f1(x(p.to) - x(p.from));
      const mid = Math.max(x((p.from + p.to) / 2), (discs.at(-1)?.at ?? -9 * r) + (framed ? 2.2 : 2.35) * r); // discs sit side by side on a phone
      beams.push(`<rect x="${a}" y="${f1(top)}" width="${w}" height="${f1(skyH)}" class="beam"/><rect x="${a}" y="${f1(windT)}" width="${w}" height="${f1(windB - windT)}" class="beam-2"/>${/surf|swim/.test(p.activity) && !p.beach.lake ? `<rect x="${a}" y="${f1(waveT)}" width="${w}" height="${f1(waveB - waveT)}" class="beam-2"/>` : ''}`);
      discs.push({ at: mid, y: top + (framed ? 1.25 : 1.35) * r, ...p });
    }

    /* ---------- Put it together ---------- */
    const [a, b] = [(liked[0] - .5) / max, Math.min((liked[1] + .5) / max, 1)];
    const zones = (...o) => (sails ? [[0, 'wind', o[0]], [a, 'wind', o[1]], [a, 'go', o[2]], [b, 'go', o[2]], [b, 'strong', o[2]], [1, 'strong', o[2]]] : [[0, 'wind', o[0]], [1, 'wind', o[2]]]).map(([at, c, k]) => `<stop offset="${at.toFixed(3)}" stop-color="var(--l-${c})" stop-opacity="${k}"/>`).join('');
    const across = `gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${f1(windB)}" y2="${f1(windT)}"`;
    // The value on each line right now, named like those under the pointer.
    scale = { t0, t1, x, r, nx, within, top, flagY, lines: { wind: blow, gust: puffs, wave: line, most: tops }, y: { tide: v => top + seaY(v), wind: y, gust: y, wave: waveY, most: waveY }, waveT, waveB, windT, windB, squat };
    const plots = boxed ? [[top, skyB], [windT, windB], [waveT, waveB + (surfs ? 1.65 : 0) * r]] : [[top, skyB + .2 * r], [skyB + 3.3 * r, H]]; // how far down the page the line for a moment goes
    const [side, turned] = beside(nx, now), marks = values(live, nx, side), here = marks.map(({ k, at, words, base }) =>
      `${/^w/.test(k) ? `<circle cx="${f1(nx)}" cy="${f1(at)}" r="${.36 * r}" class="pulse"/>` : ''}<circle cx="${f1(nx)}" cy="${f1(at)}" r="${.36 * r}" class="dot"/>${words && `<text x="${f1(nx + side)}" y="${f1(base)}" class="halo live ${k}" text-anchor="${turned}">${words}</text>`}`).join('');
    if (framed) { // the most tomorrow gets to, for the titles
      const l = hours.filter(h => h.t >= days[1].start), most = of => l.reduce((a, b) => (of(b) ?? -1) > (of(a) ?? -1) ? b : a, {}), sea = most(h => h.wave);
      scale.most = { wind: days[1].peak, gust: most(h => h.gust).gust, wave: sea.wave == null ? null : { h: sea.wave, period: sea.period, dir: sea.waveDir, top: biggest(most(biggest)) } };
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><radialGradient id="glow"><stop offset="0" stop-color="#fff3c4" stop-opacity=".95"/><stop offset=".35" stop-color="#ffe9a8" stop-opacity=".4"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
      <linearGradient id="zones" ${across}>${zones(.05, .26, .42)}</linearGradient><linearGradient id="line" ${across}>${zones(1, 1, 1)}</linearGradient></defs>
      <path class="hours high"/><path class="hours"/>${beams.join('')}${out.join('')}
      <path class="now-line"/>${here}`;
    // The line under your finger, or the pointer, has a layer to itself, so it can move without the lines being painted again.
    aim.setAttribute('viewBox', `${f1(-ARM * r)} 0 ${f1(2 * ARM * r)} ${H}`); Object.assign(aim.style, { left: `${f1(-ARM * r)}px`, width: `${f1(2 * ARM * r)}px` });
    aim.innerHTML = `<g class="cursor" visibility="hidden"><path d="${plots.map(([a, b]) => `M0 ${f1(a)}V${f1(b)}`).join('')}"/>${['tide', 'wind', 'gust', 'wave', 'most'].map(k => `<circle r="${.36 * r}" class="${k}"/><text class="big ${k}"></text>`).join('')}<g class="hour"><rect x="${-2.6 * r}" y="${f1(flagY)}" width="${5.2 * r}" height="${1.45 * r}" rx="${.72 * r}"/><text y="${f1(flagY + 1.07 * r)}" text-anchor="middle"></text></g></g>`;
    const all = c => [...svg.querySelectorAll(c)], box4 = n => { const q = n.getBBox(); return [q.x, q.y, q.x + q.width, q.y + q.height]; };
    for (const n of all('[data-stars]')) { // a good sunset's stars go after its name, with the pair centred on it
      const { x: left, width } = n.getBBox(), high = .92 * r, room = .4 * r, back = (room + WIDE * high) / 2, { stars, sky, day } = n.dataset; n.setAttribute('x', f1(+n.getAttribute('x') - back));
      n.insertAdjacentHTML('afterend', `<g class="starry" data-sky="${sky}" data-day="${day}">${starsAt(stars, left - back + width + room, +n.getAttribute('y') + .06 * r, high)}</g>`);
    }
    // Every other name keeps clear of the line for now and its values. If one can't stay close to what it names, it goes.
    const hits = (list, b, by = .3 * r) => list.some(q => q[0] < b[2] + by && q[2] > b[0] - by && q[1] < b[3] && q[3] > b[1]);
    const half = (squat ? 1.1 : 1.2) * r, round = d => [d.at - half, d.y - half, d.at + half, d.y + half], sky = all('.on-sea, .glow, .starry').map(box4);
    if (squat) discs.forEach((d, i) => { // each in the nearest spot that's clear of the tide's names: a little to one side, or down in the sea
      const { at, y } = d, taken = [...sky, ...discs.slice(0, i).map(round)], spots = [0, .5, -.5, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, 3, -3].flatMap(k => [[Math.abs(k), at + k * r, y], [Math.abs(k) + 1.2, at + k * r, skyB - 1.2 * r]]).sort((a, b) => a[0] - b[0]);
      const free = spots.find(([, at, y]) => !hits(taken, round({ at, y }), 0)); if (free) [, d.at, d.y] = free;
    });
    labels.innerHTML = `${discs.map(d => `<span class="disc ${d.rating.toLowerCase()}" style="left:${f1(d.at)}px;top:${f1(d.y)}px">${activityIcon(kindOf(d))}</span>`).join('')}<span class="flag" style="left:${f1(within(nx, now, 2.9))}px;top:${f1(flagY)}px">${clock(now)}</span>`;
    const taken = [[nx, 0, nx, H], ...all('.live').map(box4), ...chips];
    for (const n of all('.strongest')) {
      const q = n.getBBox(), half = q.width / 2, mid = q.x + half, dot = n.classList.contains('blow') ? +n.getAttribute('y') : null, rise = +n.getAttribute('y') - q.y, page = mid < wide ? 0 : wide, least = page + .3 * r + half, last = page + wide - .3 * r - half, from = Math.min(Math.max(mid, least), last);
      // They go under their own line if there's room, else above it. The biggest wave's can also squeeze in under its line, as the numbers are just above.
      const [own, floor, roof, drop, tight, foot = .27 * r] = n.classList.contains('most') ? [tops, line, [[0, waveT - .3 * r]], ...(framed ? [.58 * q.height + .3 * r, 1.15 * r, .53 * r] : [1.25 * r, 1.15 * r])] : n.classList.contains('rough') ? [chop, [[0, waveB]], line, 1.05 * r] : [blow, [[0, windB]], [[nx - 1, windT], ...puffs], 1.45 * r]; // gusts are only drawn from now on
      const sit = (px, high) => {
        const [[up, down], [below], [, above]] = [own, floor, roof].map(l => reach(l, px - half, px + half)), gap = high ? 0 : below - down;
        return gap > drop + foot ? down + drop : up - above > 1.45 * r ? up - .42 * r : gap > tight ? down + gap / 2 + .43 * r : null;
      };
      let to; // the nearest place that's free. The strongest wind can go either side of its line, and off a phone it keeps clear of Cape Moreton's arrows if it can
      for (const clear of dot != null && !two && ways.length ? [true, false] : [false]) for (let by = 0; !to && by < half + 1.2 * r; by += .25 * r) for (const px of [from - by, from + by]) for (const high of dot != null ? [false, true] : [false]) {
        const at = !to && px >= least && px <= last ? sit(px, high) : null, b = at != null && [px - half, at - rise, px + half, at - rise + q.height];
        if (b && !hits(taken, b, (dot != null ? .8 : .3) * r) && !(clear && hits(ways, b, 0)) && !(dot != null && Math.max(b[1] - dot, dot - b[3]) > 1.6 * r)) { to = [px, at]; taken.push(b); } // any further from its dot and it'd name something else
      }
      if (!to && n.classList.contains('rough')) for (let by = 0; !to && by < wide / 2; by += .25 * r) for (const px of [from - by, from + by]) { // no room under the chop's line or over it, so its name lies along the bottom, across the line, with an edge to read it by
        const at = waveB - foot, b = !to && px >= least && px <= last && [px - half, at - rise, px + half, at - rise + q.height];
        if (b && !hits(taken, b)) { to = [px, at]; taken.push(b); n.classList.add('halo'); }
      }
      if (to) { n.setAttribute('x', f1(to[0])); n.setAttribute('y', f1(to[1])); } else n.remove();
    }
    // Cape Moreton's name goes by the end of its line, wherever it covers the least, on two lines if there isn't room for one. Before dawn there's no room at all, so the line goes too.
    const named = svg.querySelector('.cape-name');
    if (named) {
      const line = cape.map(o => [x(o.t), y(o.speed)]), said = wind.map(h => [x(h.t), y(h.speed)]), [, tip] = line.at(-1), value = named.querySelector('tspan'), dots = all(':scope > .dot, :scope > .peak').map(box4); let best = null;
      for (const drop of [0, 1.15 * r]) {
        if (best) break;
        if (drop) { value.setAttribute('x', 0); value.setAttribute('dy', f1(drop)); }
        const { width: w, height: h, y: up } = named.getBBox();
        for (let end = nx - .6 * r; end - w > .4 * r; end -= .5 * r) {
          const [a, b] = [end - w, end], [own, over, guess] = [line, blow, said].map(l => l.length ? reach(l, a, b) : [Infinity, -Infinity]);
          for (const base of [own[0] - .75 * r - drop, own[1] + 1.4 * r, tip - .75 * r - drop, tip + .3 * r - drop / 2, tip + 1.4 * r]) {
            const top = base + up, foot = top + h, meets = ([p, q]) => q > top + .2 * r && p < foot - .2 * r;
            if (top < windT || foot > windB + .1 * r || hits(taken, [a, top, b, foot], (framed ? .5 : .2) * r)) continue;
            const cost = 3 * (meets(own) + meets(over) + hits(dots, [a, top, b, foot], .1 * r)) + meets(guess) + .12 * (nx - end) / r + .15 * Math.abs(base - .3 * r - tip) / r; if (!best || cost < best.cost) best = { cost, end, base };
          }
        }
      }
      if (best) { for (const n of value.hasAttribute('x') ? [named, value] : [named]) n.setAttribute('x', f1(best.end)); named.setAttribute('y', f1(best.base)); taken.push(box4(named)); } else for (const n of all('[class*=cape]')) n.remove();
    }
    for (const n of all('.puff, .note')) if (hits(taken, box4(n))) n.remove();
    const said = all('.halo, .note').map(box4).map(([a, b, c, d]) => [a, b + .2 * (d - b), c, d - .15 * (d - b)]); all('.cape-way').forEach((n, i) => { if (hits([...said, ...chips], ways[i], 0)) n.remove(); }); // an arrow behind words would poke out from under them
    // The Bureau shows the wind out in the Bay only on its own page, so the graph has a way there: at the top of today's wind or the bottom, in the first spot that's clear of words, and of the lines if it can be.
    const w = beacon.offsetWidth, h = beacon.offsetHeight;
    if (w) {
      const words = [...taken, ...all(':scope > text').map(box4)], lines = [blow, puffs, cape.map(o => [x(o.t), y(o.speed)])].filter(l => l.length), spots = [windT + .35 * r, windB - h - .35 * r].flatMap(up => Array.from({ length: Math.max(1, Math.floor((wide - w - 1.2 * r) / (.5 * r))) }, (_, i) => [(.7 + .5 * i) * r, up]));
      const free = ([a, up]) => !hits(words, [a, up, a + w, up + h], .5 * r), clear = s => free(s) && lines.every(l => { const [p, q] = reach(l, s[0], s[0] + w); return q < s[1] - .1 * r || p > s[1] + h + .1 * r; }), [a, up] = spots.find(clear) ?? spots.find(free) ?? spots[0];
      beacon.style.translate = `${f1(a)}px ${f1(up)}px`;
    }
    // If words are in the way of the tide's value, it tries a little higher, under the line, then the other side.
    const level = svg.querySelector('.live.tide'); sky.push(...discs.map(round));
    if (level) {
      const { base, above } = marks.find(q => q.k === 'tide'), tries = [[side, turned], [-side, side > 0 ? 'end' : 'start']].flatMap(([dx, to]) => (squat ? [base, above] : [0, -.5, -1, 1.85].map(by => base + by * r)).map(y => [dx, to, y]));
      if (!tries.some(([dx, to, y]) => { level.setAttribute('x', f1(nx + dx)); level.setAttribute('text-anchor', to); level.setAttribute('y', f1(y)); const b = box4(level); return !hits(sky, b) && b[0] > 0 && b[2] < wide && b[1] > top - .2 * r; })) level.remove();
    }
    // Lines down the page for now and for each hour named at the top. They skip the numbers, and step around any words and arrows in their way.
    const words = [...svg.querySelectorAll(':scope > :is(text, .starry)')].map(n => n.getBBox()).concat(arrows).sort((p, q) => p.y - q.y);
    const down = (px, from, to) => {
      const piece = (a, b) => b - a > .2 * r ? `M${f1(px)} ${f1(a)}V${f1(b)}` : ''; // no crumbs between two words
      let path = '';
      for (const q of words) if (q.x - .3 * r < px && q.x + q.width + .3 * r > px && q.y < to && q.y + q.height > from) { path += piece(from, q.y); from = q.y + q.height; }
      return path + piece(from, to);
    };
    const lines = ticks.map(x).filter(px => Math.abs(px - nx) > .4 * r), rule = (name, d) => svg.querySelector(name).setAttribute('d', d.join(''));
    rule('.now-line', plots.map(([a, b]) => down(nx, a, b)));
    rule('.hours.high', lines.map(px => down(px, top, skyB)));
    rule('.hours:not(.high)', lines.flatMap(px => [down(px, windT, windB), down(px, waveT, waveB + (surfs ? 1.65 : 0) * r)]));
    const row = (at, icon, name) => `<p class="row" style="top:${f1(at)}px">${icon}<b>${name}</b></p>`;
    frames.innerHTML = cards.map(([a, b]) => `<i style="top:${f1(a)}px;height:${f1(b - a)}px"></i>`).join('');
    const sock = sockIcon(live.wind?.speed ?? 14, { ...live.wind, gust: live.gust }), near = turns.filter(e => Math.abs(e.t - now) < 14 * HOUR).map(e => e.h).concat(live.tide ?? []), low1 = Math.min(...near), full = live.tide == null ? .5 : (live.tide - low1) / (Math.max(...near) - low1 || 1);
    const title = (at, icon, name) => `<div class="title" style="top:${f1(at)}px">${icon}<b>${name}</b>${framed ? '<p></p><p></p>' : ''}</div>`, corner = at => `<i class="corner" style="top:${f1(at)}px"></i>`;
    const heads = framed ? [cards[1][0], cards[2][0]] : [windT - .7 * r, wordsT + 1.3 * r].map(base => base - 1.17 * r); // beside the numbers, each title stands on the same line as they do
    names.innerHTML = boxed ? `${corner(skyB)}${framed ? '' : corner(cards[1][1]) + (surfs ? '' : corner(H))}${title(heads[0], sock, 'Wind')}${title(heads[1], waveIcon(live.wave), 'Waves')}${axis.join('')}` : row(top + .1 * r, weatherIcon(2, true, 'still'), 'Sky') + row(skyB - 4.4 * r, tideIcon(full, m.rising), 'Tide') + row(skyB + .35 * r, sock, 'Wind') + row(wordsT - (stack ? .1 : .9) * r, waveIcon(live.wave), 'Waves') + axis.join('');
    if (framed) {
      scale.words = all(':scope > text:is(.on-sea, .halo, .note, .strongest):not(.live)').map(n => [n, box4(n)]);
    }
    if (page !== m.day) jump(m.day); // changed while the table was showing
    when = undefined; follow(scroll.scrollLeft / laid); mark(m.cursor);
  }
  // On a phone each title carries what its lines come to: right now, at the hour you press, or the most tomorrow gets to.
  function say(t) {
    const on = t == null ? -1 : +(t >= last.days[1].start), said = names.querySelectorAll('.title p');
    for (const i of [0, 1]) {
      const at = i === on ? t : null, { wind, gust, wave } = i && at == null ? scale.most : reading(last, at), when = `<i>${at != null ? at12(at) : i ? 'Up to' : 'Now'}</i>`;
      [!wind ? '' : `${when}<b>${speed(wind.speed)}<small> ${unit()}</small></b>${wind.speed < 1 ? '' : `<span>${compass(wind.dir)}</span>`}${gust == null ? '' : `<em>Gusts ${speed(gust)}</em>`}`,
        !wave ? '' : `${when}<b>${num(wave.h, 1)}<small> m</small></b><span>${wave.period == null ? '' : `${num(wave.period)} s `}${compass(wave.dir)}</span>${wave.top == null ? '' : `<em>Biggest ${num(wave.top, 1)}</em>`}`,
      ].forEach((html, k) => { const p = said[2 * k + i]; if (p.was !== html) p.innerHTML = p.was = html; });
    }
  }

  /* ---------- Sliding between today and tomorrow ---------- */
  const settle = () => { laid = scroll.clientWidth; scroll.scrollLeft = page * laid; follow(page); };
  const jump = n => { page = goal = n; settle(); }, slide = n => { goal = n; scroll.scrollTo({ left: n * scroll.clientWidth, behavior: calm.matches ? 'auto' : 'smooth' }); };
  // How far across it is, from 0 to 1. On a phone the switch goes with the finger, and each day's values take over half way.
  function follow(p) {
    p = Math.min(Math.max(p || 0, 0), 1); thumb.style.transform = `translateX(${(100 * p).toFixed(2)}%)`;
    names.querySelectorAll('.title p').forEach((q, i) => { q.style.opacity = Math.min(Math.max(i % 2 ? 2.6 * p - 1.6 : 1 - 2.6 * p, 0), 1).toFixed(3); });
    const pill = labels.querySelector('.flag');
    if (pill) pill.style.opacity = framed && p ? Math.max(1 - 5 * p, 0).toFixed(3) : '';
    box.classList.toggle('ahead', framed && p > .99); // late at night, the marks for now would poke into tomorrow
    clear(p);
    ends.forEach((b, i) => { const on = `${i === Math.round(p)}`; if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
  }
  // The scale's numbers make way for the line under the pointer.
  const clear = (p = page) => { const at = boxed && scale && line != null ? scale.x(line) - Math.round(p) * laid : NaN; box.classList.toggle('over', box.classList.contains('swap') ? at > laid - 3.2 * scale.r : at < 3.2 * scale?.r); };
  // The words above the graphs take more room on some days than others. On a phone the graphs hold their place on the screen while those change, if they're at least this far up it.
  function hold(change, far = 1) {
    const was = box.getBoundingClientRect(); change();
    if (!framed || tabbed() || !was.height || was.bottom < 0 || was.top > far * innerHeight) return;
    const by = box.getBoundingClientRect().top - was.top; if (Math.abs(by) >= 1) scrollBy(0, by);
  }
  let rest, slid = -1e9, dropped = false; // when it last moved, and whether that let go of an hour
  function arrive() { // it has come to rest on a day, so now the rest of the page can catch up
    const w = scroll.clientWidth, n = Math.round(scroll.scrollLeft / w);
    if (held || !w || w !== laid || Math.abs(scroll.scrollLeft - n * w) > 2) return;
    if (framed && n !== page) { page = goal = n; hold(() => turn(n)); }
    if (dropped) { dropped = false; if (last.cursor != null) look(null); }
    if (late) { const m = late; late = null; draw(m); }
  }
  const soon = () => { clearTimeout(rest); rest = setTimeout(arrive, 120); }, lift = () => { held = false; soon(); };
  scroll.addEventListener('scroll', () => {
    const w = scroll.clientWidth, n = Math.round(scroll.scrollLeft / w);
    if (!w || n === page && w === laid && !framed) return;
    if (w !== laid || tabbed() && n !== goal) return settle(); // someone turned the phone, so where it's got to means nothing: back to the day it was on
    if (!framed) { page = n; return turn(n); }
    follow(scroll.scrollLeft / w); slid = performance.now(); soon(); if (held && !dropped && last?.cursor != null) { dropped = true; mark(null, true); } // a swipe is about the day, not the hour
  }, { passive: true });
  scroll.addEventListener('scrollend', arrive);
  scroll.addEventListener('touchstart', e => { held = true; for (const end of ['touchend', 'touchcancel']) e.target.addEventListener(end, lift, { once: true, passive: true }); }, { passive: true }); // on what was touched, as drawing can take it off the page
  ends.forEach((b, i) => { b.onclick = () => { drop(); slide(i); }; });
  // Any sideways swipe on a trackpad turns the page. Left to itself, the browser springs back unless it covers half the chart.
  let swept = 0, before = 0;
  scroll.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    const by = e.deltaX * (e.deltaMode ? 30 : 1); // some browsers count in lines
    if (e.timeStamp - before > 200 || swept * by < 0) swept = 0; // a new swipe
    before = e.timeStamp;
    if (Math.abs(swept) >= 40) return; // turned already: the rest is the trackpad coasting
    swept += by;
    if (Math.abs(swept) >= 40) slide(+(swept > 0));
  }, { passive: false });

  // The values where one moment crosses the lines: which line, how high, the words, and how high they go. `fine` is where the line really is, between one half hour and the next, so each dot can sit on its own.
  function values(now, px, side, fine) {
    const { r, y, lines, windT, windB, waveT, waveB, squat } = scale, { wind, wave } = now, out = {}, level = fine != null ? last.tide?.level(fine) : null;
    const add = (k, v, words) => { if (v != null) out[k] = { k, at: fine == null ? y[k](v) : k === 'tide' ? y.tide(level ?? v) : along(lines[k], px) ?? y[k](v), words: words.trim() }; };
    add('tide', now.tide, `${num(now.tide ?? 0, 1)} m`);
    add('wind', wind?.speed, wind && `${speed(wind.speed)} ${unit()} ${wind.speed < 1 ? '' : compass(wind.dir)}`);
    add('gust', now.gust, `Gusts ${speed(now.gust ?? 0)}`);
    add('wave', wave?.h, wave && `${num(wave.h, 1)} m${wave.period == null ? '' : ` ${num(wave.period)} s`} ${compass(wave.dir)}`);
    add('most', wave?.top, wave && `Biggest ${num(wave.top ?? 0, 1)} m`);
    // The highest and lowest each line gets while it passes the words, up to a point: any further and the words would lose their dot.
    for (const q of Object.values(out)) {
      const far = px + side + Math.sign(side) * .56 * r * q.words.length, [up, down] = lines[q.k]?.length ? reach(lines[q.k], Math.min(px, far), Math.max(px, far)) : [q.at, q.at];
      q.above = Math.min(q.at - .5 * r, Math.max(up, q.at - 1.3 * r) - .38 * r); q.below = Math.max(q.at + 1.35 * r, Math.min(down, q.at + 1.3 * r) + 1.22 * r); q.roof = Math.max(up, q.at - 1.3 * r) - .3 * r;
    }
    // The wind and the usual waves are named under their lines if there's room, and the gusts above theirs. In light air the wind's words need that spot, so the gusts go.
    const { tide, wind: a, gust: b, wave: c, most: d } = out;
    if (tide) tide.base = squat || framed && tide.above < scale.top + 3.4 * r ? tide.below : tide.above; // a low sky has its pictures up there
    for (const [q, floor] of [[a, windB], [c, waveB]]) if (q) q.base = q.below < floor - .25 * r ? q.below : q.above;
    if (b) { b.base = Math.max(b.above, windT + .2 * r); if (a.base === a.above && !framed) delete out.gust; }
    // The biggest waves go between the two lines, else on top, clear of the numbers there. If neither fits, the dot stands alone.
    if (d) {
      const under = c.base === c.above, top = Math.min(d.above, under ? c.base - 1.25 * r : Infinity);
      d.base = !under && d.below < c.roof ? d.below : top > waveT + .9 * r ? top : d.at + 1.35 * r;
      if (c.base - d.base < 1.2 * r) d.words = ''; // nor do they go under the usual waves' words, where they'd read as the smaller
    }
    if (framed) for (const q of [a, b, c, d]) if (q) q.words = ''; // they're in the titles
    return Object.values(out);
  }
  // They go to the right of the line, or to its left near the end of the day.
  const beside = (px, t) => scale.within(px, t, 8.6) < px ? [-.8 * scale.r, 'end'] : [.8 * scale.r, 'start'];

  // The same under the pointer, at a half hour. `fine` is where the line really is, on its way from one of those to the next: the dots go with it, and the words keep to the half hour. A finger crossing now takes it straight through, with now's own words.
  let when, line = null, read, room; // the half hour its words are for, where the line is, what was read there, and how much room the tide's height takes
  const set = (n, k, v) => { if (n.getAttribute(k) !== v) n.setAttribute(k, v); };
  function mark(t, only, fine = t) { // `only` here: the rest of the page hears about it later
    const g = aim.firstElementChild, flag = labels.querySelector('.flag'), on = fine != null, fresh = t !== when || on !== !!read;
    if (last && !only) last.cursor = t;
    line = on ? fine : null;
    if (!g || !scale) return;
    when = t;
    if (fresh) {
      read = on ? reading(last, t) : null;
      g.setAttribute('visibility', on ? 'visible' : 'hidden');
      box.classList.toggle('looking', on);
      if (framed) say(t);
      if (!on) for (const [n] of scale.words ?? []) n.classList.remove('under');
    }
    clear();
    const { x, within, r } = scale, at = on ? x(fine) : null, covers = at != null && Math.abs(at - scale.nx) < 5.3 * r;
    if (flag.hidden !== covers) flag.hidden = covers; // its own flag is in the way of the one for now
    if (at == null) return;
    const [side, turned] = beside(at, fine), list = values(read, at, side, fine), [, tide] = g.querySelectorAll('.tide'), moved = fresh || tide.getAttribute('text-anchor') !== turned;
    aim.style.transform = `translateX(${at.toFixed(2)}px)`;
    set(g.querySelector('.hour'), 'transform', `translate(${f1(within(at, fine, 2.9) - at)} 0)`);
    if (fresh) g.querySelector('.hour text').textContent = t == null ? flag.textContent : at12(t);
    for (const dot of g.querySelectorAll('circle')) {
      const text = dot.nextSibling, v = list.find(q => dot.classList.contains(q.k)), words = v?.words ?? '';
      set(dot, 'opacity', v ? '1' : '0'); if (text.textContent !== words) text.textContent = words;
      if (v) { set(dot, 'cy', v.at.toFixed(2)); set(text, 'x', f1(side)); set(text, 'y', f1(v.base)); set(text, 'text-anchor', turned); }
    }
    if (!framed) return;
    const base = list.find(q => q.k === 'tide')?.base; if (moved && base != null) { const q = tide.getBBox(); room = [q.x, q.y - base, q.x + q.width, q.y - base + q.height]; }
    const around = base == null ? null : [at + room[0], base + room[1], at + room[2], base + room[3]]; // words make way for the line, and for the tide's height then
    for (const [n, [a, b, c, d]] of scale.words) n.classList.toggle('under', a < at + .2 * r && c > at - .2 * r || !!around && a < around[2] && c > around[0] && b < around[3] && d > around[1]);
  }
  const orNow = t => t != null && Math.abs(t - last.now) <= HOUR / 4 ? null : t; // close enough
  // The moment under a point across, to the dot, and the half hour that's for, always in the day on show. `near` takes the closest one when it's off either end.
  function across(px, near) {
    const { left, right, width } = scroll.getBoundingClientRect(); if (!near && (px < left || px > right)) return [null, null];
    const start = scale.t0 + (framed ? Math.round(scroll.scrollLeft / width) : page) * DAY, far = Math.min(Math.max((px - left) / width, 0), .9993) * DAY;
    return [start + far, orNow(start + Math.min(Math.round(far / HALF), 47) * HALF)];
  }
  // With a finger down the line goes wherever that does. For a mouse or a press it eases over to the nearest half hour, and it settles on that once a finger lifts. The rest of the page only ever hears about half hours.
  let hand = null, touched = false, spot = null, due = 0, then = 0;
  const steer = (px, near) => { if (!scale) return; spot = [px, near]; due ||= requestAnimationFrame(glide); }, drop = () => { cancelAnimationFrame(due); due = 0; look(null); };
  function glide(at) {
    const [fine, t] = across(...spot), to = hand?.on ? fine : t; let off = t == null || line == null || hand?.on || calm.matches ? 0 : (line - to) * Math.exp(-(at - then < 60 ? at - then : 16) / 30);
    if (Math.abs(off) * laid < DAY / 2) off = 0; // half a dot
    due = 0; then = at; slid = performance.now();
    if (t !== last.cursor) look(t, true);
    mark(t, false, hand?.on ? fine : t == null ? t : to + off);
    if (off) due = requestAnimationFrame(glide); else if (!hand?.on) look(t);
  }
  // A finger slides along the hours, or holds still for a moment to start right there. From then on the page stays put, however the finger curves. Up or down scrolls it as ever.
  // The day changes with the switch, with a swipe along the row of hours above the sky, or in the iPhone app with its bar.
  let rolled = -1e9; // when the page last moved
  addEventListener('scroll', () => { rolled = performance.now(); if (hand && !hand.on) clearTimeout(hand.still); }, { passive: true });
  const free = () => { const was = hand; clearTimeout(was?.still); hand = null; return was; }, grip = () => { hand.on = true; if (!hand.turns) steer(hand.at, true); };
  box.addEventListener('touchstart', e => {
    const was = free(); if (was?.on && !was.turns) steer(was.at, true); // a second finger has come down, to zoom
    touched = true; if (e.touches.length > 1 || !scale || pick.contains(e.target)) return;
    const { clientX: x, clientY: y } = e.touches[0]; hand = { x, y, at: x, turns: !tabbed() && y < canvas.getBoundingClientRect().top };
    if (!hand.turns && performance.now() - rolled > 200) hand.still = setTimeout(grip, beacon.contains(e.target) || back(e.touches[0]) ? 450 : 250); // a slow press on the link or the hour is still a press
  }, { passive: true });
  box.addEventListener('touchmove', e => {
    if (!hand) return; const { clientX: x, clientY: y } = e.touches[0], by = Math.abs(x - hand.x), up = Math.abs(y - hand.y); hand.at = x;
    if (!hand.on) { // which way is it going?
      if (!e.cancelable || Math.max(by, up) >= 5 && up > 1.2 * by) return void free(); // that's for the page
      if (by < 5) return; clearTimeout(hand.still); hand.on = true;
    }
    if (e.cancelable) e.preventDefault(); // this is what holds the page still
    if (!hand.turns) steer(x, true);
  }, { passive: false });
  const lifted = e => {
    const was = free(); if (!was?.on) return;
    if (e.cancelable) e.preventDefault(); // or it would count as a press as well
    if (!was.turns) steer(was.at, true); else if (Math.abs(was.at - was.x) >= 40) { drop(); slide(+(was.at < was.x)); }
  };
  box.addEventListener('touchend', lifted, { passive: false }); box.addEventListener('touchcancel', lifted);
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') pick.contains(e.target) || beacon.contains(e.target) ? drop() : steer(e.clientX); });
  const back = ({ clientX: x, clientY: y }) => { const q = (framed || touched) && last.cursor != null && aim.querySelector('.hour').getBoundingClientRect(), r = scale?.r; return q && x > q.left - .4 * r && x < q.right + .4 * r && y > q.top - .9 * r && y < q.bottom + .9 * r; }; // press the hour itself to go back to now
  box.addEventListener('pointerdown', e => { touched = e.pointerType !== 'mouse'; });
  box.addEventListener('click', e => { if (!pick.contains(e.target) && !beacon.contains(e.target)) back(e) ? drop() : steer(e.clientX); });
  box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') drop(); });
  box.addEventListener('focusout', drop);
  box.addEventListener('keydown', e => {
    const step = { ArrowLeft: -HOUR, ArrowRight: HOUR }[e.key];
    if (e.key === 'Escape') { drop(); return tabbed() || slide(0); }
    if (!step || !scale) return;
    e.preventDefault();
    const [from, to] = tabbed() ? [scale.t0 + page * DAY, scale.t0 + (page + 1) * DAY - HOUR] : [scale.t0, scale.t1], t = Math.min(Math.max(Math.round(((last.cursor ?? Math.max(last.now, scale.t0 + page * DAY)) + step) / HOUR) * HOUR, from), to); // in the app each day's a screen of its own
    look(orNow(t)); if (page !== +(t >= scale.t0 + DAY)) slide(1 - page);
  });
  new ResizeObserver(() => { if (last) { settle(); draw(last); play(performance.now(), true); } }).observe(box); // too late for the drum, so the new icons are drawn here
  return { draw, mark: t => { if (!hand?.on) mark(t); }, slide, jump, hold, sliding: () => (framed || hand) && performance.now() - slid < 150 };
}
