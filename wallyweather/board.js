// Today and tomorrow on one time line, a day to a screen: the sky with the tide as its sea, then the wind, then the waves.
import { paintSky, orbs } from './sky.js';
import { sunHeight } from './model.js';
import { SAIL_RANGE, surface } from './rules.js';
import { nearest } from './local.js';
import { BEACHES } from './beaches.js';
import { weatherIcon, activityIcon, dropIcon, sockIcon, tideIcon, waveIcon, moonFace } from './icons.js';
import { HOUR, DAY, at12, clock, hourOf, span, compass, num, speed, toUnit, unit, units } from './format.js';
import { rangeText } from './words.js';

const f1 = v => v.toFixed(1);
// A smooth line that never overshoots its points.
function curve(p) {
  if (p.length < 3) return p.map((q, i) => `${i ? 'L' : 'M'}${f1(q[0])} ${f1(q[1])}`).join('');
  const slope = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0] || 1));
  const m = p.map((_, i) => i === 0 ? slope[0] : i === p.length - 1 ? slope.at(-1) : slope[i - 1] * slope[i] <= 0 ? 0 : 2 * slope[i - 1] * slope[i] / (slope[i - 1] + slope[i]));
  return `M${f1(p[0][0])} ${f1(p[0][1])}` + p.slice(1).map((q, i) => { const d = (q[0] - p[i][0]) / 3; return `C${f1(p[i][0] + d)} ${f1(p[i][1] + m[i] * d)} ${f1(q[0] - d)} ${f1(q[1] - m[i + 1] * d)} ${f1(q[0])} ${f1(q[1])}`; }).join('');
}

// The highest and lowest a line gets between two points across.
function reach(p, a, b) {
  const at = px => { const i = p.findIndex(q => q[0] >= px), [l, r] = [p[i - 1], p[i]]; return !l ? (r ?? p.at(-1))[1] : l[1] + (r[1] - l[1]) * (px - l[0]) / (r[0] - l[0]); };
  const l = [at(a), at(b), ...p.filter(q => q[0] > a && q[0] < b).map(q => q[1])];
  return [Math.min(...l), Math.max(...l)];
}

// `look(t)` hears which hour is under the pointer, and `turn(n)` which day has slid into view: 0 today, 1 tomorrow.
export function board(box, look, turn) {
  box.innerHTML = '<div class="names" aria-hidden="true"></div><div class="scroll" tabindex="-1"><div class="reel" aria-hidden="true"><canvas class="sky"></canvas><svg class="plot"></svg><div class="strip"></div><div class="labels"></div><i class="page"></i><i class="page"></i></div></div>';
  const [names, scroll] = box.children, reel = scroll.firstChild, [canvas, svg, strip, labels] = reel.children;
  let scale = null, painted = null, last = null, page = 0;

  function draw(m) {
    last = m;
    const W = reel.clientWidth, H = reel.clientHeight;
    if (!W || !H) return;
    const r = parseFloat(getComputedStyle(document.documentElement).fontSize), { t0, now, f, tide, days } = m, t1 = t0 + 2 * DAY;
    const x = t => (t - t0) / (t1 - t0) * W, wide = W / 2, hour = W / 48, inside = l => (l ?? []).filter(p => p.t >= t0 && p.t <= t1), hours = inside(f.hours);
    const out = [], put = (tx, ty, s, cls = '', anchor = 'middle') => out.push(`<text x="${f1(tx)}" y="${f1(ty)}" class="${cls}" text-anchor="${anchor}">${s}</text>`);
    const within = (px, t, by) => { const left = t < t0 + DAY ? 0 : wide; return Math.min(Math.max(px, left + by * r), left + wide - by * r); }; // keeps words clear of the ends of their day
    const every = n => { const l = []; for (let t = t0; t < t1; t += n * HOUR) if (hourOf(t)) l.push(t); return l; }, gap = hour > 1.7 * r ? 2 : 3, ticks = every(gap);

    /* ---------- Heights ---------- */
    const css = getComputedStyle(box), own = k => parseFloat(css.getPropertyValue(k)) * r, top = own('--lead') + own('--strip'), skyH = Math.max(9.5 * r, Math.min((H - top) * .28, 16 * r)), skyB = top + skyH;
    const two = hour < 1.5 * r, stack = gap * hour < 5.4 * r, waveB = H - 1.7 * r, waveT = waveB - own('--waves'), wordsT = waveT - (stack ? 2.8 : 1.9) * r, windT = skyB + 3.8 * r, windB = wordsT - .6 * r; // the wave numbers stack when there's no room side by side

    /* ---------- Hours, weather, temperature and rain ---------- */
    strip.innerHTML = ['Today', 'Tomorrow'].map((name, i) => `<b class="name" style="left:${f1(i * wide)}px">${name}</b>`).join('') + ticks.map(t => {
      const h = f.hours.find(p => p.t === t), wet = Math.round((h?.rain ?? 0) * 20) * 5;
      return `<div class="tick${t < now - gap / 2 * HOUR ? ' gone' : ''}" style="left:${f1(x(t))}px"><span>${at12(t)}</span>${h?.temp == null ? '' : `${weatherIcon(h.code, sunHeight(t) > -1, Math.abs(t - now) <= gap / 2 * HOUR ? 'live' : 'still')}<b>${num(h.temp)}°</b>`}${wet >= 15 ? `<i>${dropIcon()}${wet}%</i>` : ''}</div>`;
    }).join('');

    /* ---------- Sky and sea ---------- */
    Object.assign(canvas.style, { top: `${top}px`, width: `${W}px`, height: `${skyH}px` });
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
    const glows = days.flatMap(d => d.golden).map(([a, b]) => {
      const p = []; for (let i = 0; i <= 8; i++) { const t = a + (b - a) * i / 8; p.push([x(t), arcY(sunHeight(t))]); }
      out.push(`<path d="${curve(p)}" class="gilt"/>`);
      return { a, b, at: within(x((a + b) / 2), a, 3.6), y: arcY(6) };
    });
    let beside = -Infinity;
    const tides = turns.filter(e => e.t >= t0 && e.t < t1).map(e => {
      const at = within(x(e.t), e.t, 2.3), up = at - beside < 3.9 * r; // no room beside the last one: name it above the line
      beside = at;
      return { ...e, at, up, y: top + seaY(e.h) };
    });
    for (const o of days.flatMap(d => orbs(d.start, d.start + DAY))) {
      if (o.kind === 'sun') { // where it is now, or at its highest
        const up = Math.abs(now - o.t) < 12 * HOUR && sunHeight(now) > 0, t = up ? now : o.t, a = shade(t);
        out.push(`<g transform="translate(${f1(x(t))} ${f1(arcY(sunHeight(t)))})"><circle r="${3.6 * r}" fill="url(#glow)" opacity="${f1(a * .9)}"/><circle r="${.95 * r}" fill="#ffe08a" opacity="${(.35 + .65 * a).toFixed(2)}"/><circle r="${.78 * r}" fill="#fff6d6" opacity="${(.2 + .8 * a).toFixed(2)}"/></g>`);
      } else {
        const mx = within(x(o.t), o.t, 2), words = tides.find(e => e.up && Math.abs(e.at - mx) < 3.3 * r), my = Math.min(arcY(Math.min(o.height, 60)), words ? Math.max(words.y - 4 * r, top + 1.2 * r) : H); // clear of a tide's name
        out.push(`<g transform="translate(${f1(mx)} ${f1(my)}) rotate(-18)" opacity="${(.3 + .7 * shade(o.t)).toFixed(2)}"><circle r="${.95 * r}" fill="#25395a"/>${moonFace(.95 * r, o.age)}</g>`);
      }
    }
    if (!two) for (const { a, b, at, y } of glows) { put(at, y - 2.5 * r, 'Golden hour', 'glow big'); put(at, y - 1.45 * r, span(a, b), 'glow'); }
    for (const { t, h, at, up, y } of tides) {
      const base = y - (up ? 3 * r : 0), over = up ? ' over' : '';
      out.push(`<circle cx="${f1(x(t))}" cy="${f1(y)}" r="${.27 * r}" fill="#fff"/>`);
      put(at, base + 1.2 * r, `${num(h, 1)} m`, `on-sea big${over}`); put(at, base + 2.1 * r, at12(t), `on-sea${over}`);
    }

    // An arrow showing which way the wind or waves are heading.
    const arrow = (cx, cy, dir, cls) => { if (dir != null) out.push(`<path transform="translate(${f1(cx)} ${f1(cy)}) rotate(${Math.round(dir + 180)}) scale(${.066 * r})" d="M0-9L6.5 7.5 0 4-6.5 7.5z" class="way${cls}"/>`); };

    /* ---------- Wind ---------- */
    const seen = inside(m.airport), wind = hours.filter(h => h.speed != null), ahead = wind.filter(h => h.t > now), stop = seen.at(-1)?.t ?? now;
    const most = Math.max(...wind.map(h => h.speed + (h.t > now ? h.margin * .7 : 0)), ...ahead.map(h => (h.gust ?? 0) + .5), ...seen.map(o => o.speed), ...days.map(d => (d.peak?.speed ?? 0) / (1 - 1.3 * r / (windB - windT))), SAIL_RANGE[1] + 3); // with room for the strongest wind's name
    const each = units.knots ? 10 : 20 / 1.852, max = Math.ceil(most / 2) * 2, y = v => windB - v / max * (windB - windT), axis = [];
    const [lo, hi] = SAIL_RANGE.map(y), some = wind.length || seen.length;
    if (some) {
      out.push(`<rect y="${f1(hi)}" width="${W}" height="${f1(lo - hi)}" class="range"/>`);
      for (let v = 0; v <= max; v += each) { out.push(`<path d="M0 ${f1(y(v))}H${W}" class="${v ? 'grid' : 'axis'}"/>`); axis.push(`<span class="num" style="top:${f1(y(v))}px">${Math.round(toUnit(v))}</span>`); }
      // The best line we have: measured until now, forecast after.
      const at = p => [x(p.t), y(p.speed)], done = seen.map(at), start = seen.length && now - stop < 3 * HOUR ? [done.at(-1)] : [];
      const to = [...start, ...wind.filter(h => h.t > Math.max(stop, start.length ? 0 : now)).map(at)], both = seen.length ? [...done, ...to.slice(start.length)] : wind.map(at);
      if (both.length > 1) out.push(`<path d="${curve(both)}L${f1(both.at(-1)[0])} ${f1(windB)}L${f1(both[0][0])} ${f1(windB)}z" fill="url(#zones)"/>`);
      if (ahead.length > 1) out.push(`<path d="${curve(ahead.map(h => [x(h.t), y(h.speed + h.margin)]))}L${ahead.toReversed().map(h => `${f1(x(h.t))} ${f1(y(Math.max(0, h.speed - h.margin)))}`).join('L')}z" class="spread"/>`);
      const puffs = ahead.filter(h => h.gust != null).map(h => [x(h.t), y(h.gust)]);
      if (puffs.length > 1) out.push(`<path d="${curve(puffs)}" class="gusts"/>`);
      const before = wind.filter(h => h.t <= now + HOUR);
      if (before.length > 1) out.push(`<path d="${curve(before.map(at))}" class="said"/>`);
      if (to.length > 1) out.push(`<path d="${curve(to)}" class="wind" stroke="url(#line)"/>`);
      if (done.length > 1) out.push(`<path d="${curve(done)}" class="seen"/>`);
      for (const [cx, cy] of start) for (const c of ['pulse', 'dot']) out.push(`<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${.36 * r}" class="${c}"/>`);
      // Name each day's strongest wind.
      for (const { peak: top } of days) {
        if (!top || top.speed < 5) continue;
        if (top.t !== stop) out.push(`<circle cx="${f1(x(top.t))}" cy="${f1(y(top.speed))}" r="${.36 * r}" class="${top.seen ? 'dot' : 'peak'}"/>`);
        put(x(top.t), y(top.speed) - .76 * r, `<tspan class="big">${speed(top.speed)} ${unit()}</tspan> ${at12(top.t)}`, 'halo ink strongest');
      }
      // Name the gusts a few hours from the peak, where their line leaves room.
      for (const { start: from, peak: top } of days) {
        const first = Math.max(now + 1.5 * HOUR, from + HOUR), last = from + 21 * HOUR, late = top?.t + 4 * HOUR <= last, t = late ? Math.max(first, top.t + 4 * HOUR) : top?.t - 4 * HOUR;
        if (puffs.length > 1 && t >= first && t <= last) put(x(t), reach(puffs, x(t) - (late ? 0 : 2.8 * r), x(t) + (late ? 2.8 * r : 0))[0] - .5 * r, 'Gusts', 'note puff', late ? 'start' : 'end');
      }
      // Speed and direction every few hours: measured where we have it.
      for (const t of ticks) {
        const o = t <= now && seen.find(q => Math.abs(q.t - t) < 1200), h = o || hours.find(p => p.t === t);
        if (h?.speed == null) continue;
        const cy = skyB + 2.8 * r, gone = t < now ? ' gone' : '';
        put(x(t) - .15 * r, cy, speed(h.speed), `speed${gone}${h.speed >= SAIL_RANGE[0] - .5 && h.speed <= SAIL_RANGE[1] + .5 ? ' in' : ''}`, 'end');
        if (h.speed >= 1) arrow(x(t) + .85 * r, cy - .46 * r, h.dir ?? hours.find(p => p.t === t)?.dir, gone);
      }
    } else put(1.5 * r, (windT + windB) / 2, 'Wind not available right now', 'ink', 'start');

    /* ---------- Waves ---------- */
    const waves = hours.filter(h => h.wave != null), buoy = inside(m.buoy).filter(b => b.t <= now), read = buoy.at(-1)?.t ?? 0, on = waves.filter(h => h.t > read), biggest = h => h.top ?? h.wave;
    const tall = Math.max(1.6, ...waves.map(biggest), ...buoy.map(b => Math.max(b.top ?? b.h, b.one ?? 0))) * 1.06, waveY = v => waveB - v / tall * (waveB - waveT);
    const mostY = (top, h) => waveY(top) + (waveY(h) - waveY(top) > 1.85 * r ? 1.25 : -.45) * r; // names the biggest waves under their line if there's room, else above it
    let line = [], tops = [], chop = [];
    if (waves.length || buoy.length > 1) {
      const step = [.5, 1, 2].find(n => n / tall * (waveB - waveT) > 1.5 * r) ?? 4, spot = k => p => [x(p.t), waveY(p[k])], under = p => `${curve(p)}L${f1(p.at(-1)[0])} ${f1(waveB)}L${f1(p[0][0])} ${f1(waveB)}z`;
      for (let v = 0; waveY(v) > waveT - .2 * r; v += step) { out.push(`<path d="M0 ${f1(waveY(v))}H${W}" class="${v ? 'grid' : 'axis'}"/>`); if (v && waveY(v) > waveT + .8 * r) axis.push(`<span class="num" style="top:${f1(waveY(v))}px">${v} m</span>`); }
      // Usual height, with the biggest waves above it and the chop raised by local wind below. Measured until now, forecast after.
      const start = buoy.length && now - read < 3 * HOUR ? [spot('h')(buoy.at(-1))] : [], to = [...start, ...on.map(spot('wave'))];
      line = [...buoy.map(spot('h')), ...on.map(spot('wave'))], tops = [...buoy.map(spot('top')), ...on.map(h => [x(h.t), waveY(biggest(h))])];
      const choppy = days.map(d => waves.filter(h => h.chop != null && h.t >= d.start && h.t <= d.start + DAY)).filter(l => l.some(h => h.chop >= .15)), rough = [...new Set(choppy.flat())]; // only days with enough to name
      chop = rough.map(spot('chop'));
      out.push(`<path d="${under(line)}" class="wave-fill"/><path d="${curve(tops)}L${line.toReversed().map(q => q.map(f1).join(' ')).join('L')}z" class="sets"/><path d="${curve(tops)}" class="crest"/>`);
      if (chop.length > 1) out.push(`<path d="${under(chop)}" class="chop"/><path d="${curve(chop)}" class="chop-line"/>`);
      for (const b of buoy) if (b.one != null) out.push(`<circle cx="${f1(x(b.t))}" cy="${f1(waveY(b.one))}" r="${f1(.13 * r)}" class="one"/>`); // the biggest single wave each half hour
      const before = waves.filter(h => h.t <= now + HOUR);
      if (before.length > 1) out.push(`<path d="${curve(before.map(spot('wave')))}" class="said wet"/>`);
      if (to.length > 1) out.push(`<path d="${curve(to)}" class="wave"/>`);
      if (buoy.length > 1) out.push(`<path d="${curve(buoy.map(spot('h')))}" class="seen"/>`);
      for (const [cx, cy] of start) for (const c of ['pulse', 'dot']) out.push(`<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${.36 * r}" class="${c}"/>`);
      for (const t of ticks) {
        const o = t <= now && nearest(buoy, t, HOUR / 2), h = hours.find(p => p.t === t), v = o ? o.h : h?.wave;
        if (v == null) continue;
        const cx = x(t), cy = wordsT + 1.3 * r, gone = t < now ? ' gone' : '', dir = o?.dir ?? h?.waveDir, beat = o?.period ?? h?.period, period = beat == null ? '' : `${num(beat)} s`;
        if (stack) { put(cx, cy, num(v, 1), `speed${gone}`); arrow(cx - .72 * r, cy + .74 * r, dir, ` wet${gone}`); put(cx + .02 * r, cy + 1.06 * r, period, `beat${gone}`, 'start'); }
        else { put(cx - .15 * r, cy, num(v, 1), `speed${gone}`, 'end'); arrow(cx + .85 * r, cy - .46 * r, dir, ` wet${gone}`); put(cx + 1.75 * r, cy, period, `beat${gone}`, 'start'); }
      }
      // Name the layers where you'd look first: just after now, or tomorrow morning.
      for (const d of days) {
        const t = Math.min(Math.max(now + 2.2 * HOUR, d.start + 7 * HOUR), d.start + 22 * HOUR), h = f.at(t);
        if (now >= d.start + DAY || h.wave == null) continue;
        put(x(t), waveB, `Biggest <tspan class="big">${num(biggest(h), 1)} m</tspan>`, 'ink strongest most');
        const worst = rough.filter(q => q.t >= Math.max(now, d.start) + 2 * HOUR && q.t <= d.start + 22 * HOUR).reduce((a, b) => !a || b.chop > a.chop ? b : a, null);
        if (worst?.chop >= .15) put(x(worst.t), waveB, `Chop ${num(worst.chop, 1)} m`, 'ink strongest rough');
      }
      // Say where the readings come from, if there's room between their line and the chop.
      const room = (x(Math.min(now, t0 + DAY)) - x(t0)) / r, long = room > 17.5, near = l => l.filter(([px]) => px < x(t0) + (long ? 17 : 9) * r).map(q => q[1]);
      const noteY = Math.max(...near(buoy.map(spot('h')))) + 1.35 * r;
      if (buoy.length > 1 && room > 9.5 && noteY < Math.min(waveB, ...near(chop)) - .35 * r) put(x(t0) + .7 * r, noteY, long ? 'Measured by the Caloundra wave buoy' : 'Measured by buoy', 'note', 'start');
    } else put(1.5 * r, waveB - r, 'Waves not available right now', 'ink', 'start');
    // What the wind does to the surf while it's light. Spells under an hour and a half join the one before.
    const HALF = HOUR / 2, runs = [];
    for (const d of days) {
      const slots = []; for (let t = Math.round(d.first / HALF) * HALF; t < d.last - 900; t += HALF) { const h = f.at(t + 900); if (h.speed != null) slots.push({ t, v: surface(h, BEACHES) }); }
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
      const a = x(from) + 1, b = x(to) - 1, nx = x(now), cls = `${kind.toLowerCase()}${to <= now ? ' gone' : ''}`, [l, q] = nx > a && nx < b ? (nx - a > b - nx ? [a, nx] : [nx, b]) : [a, b]; // the word goes on the longer side of now
      out.push(`<rect x="${f1(a)}" y="${f1(waveB + .35 * r)}" width="${f1(b - a)}" height="${f1(1.3 * r)}" rx="${f1(.3 * r)}" class="surface ${cls}"/>`);
      if (q - l > 3.1 * r) put((l + q) / 2, waveB + 1.33 * r, kind, `surface-name ${cls}`);
    }
    if (runs.length) axis.push(`<span class="num" style="top:${f1(waveB + r)}px">Surf</span>`);

    /* ---------- Sessions: a beam of light through the sky, the wind and, for a surf or swim, the waves ---------- */
    const beams = [], discs = [];
    for (const p of m.plans.flat()) {
      if (p.none) continue;
      const a = f1(x(p.from)), w = f1(x(p.to) - x(p.from)), fade = p.over ? ' gone' : '';
      const mid = Math.max(x((p.from + p.to) / 2), (discs.at(-1)?.at ?? -9 * r) + 2.35 * r); // discs sit side by side on a phone
      beams.push(`<rect x="${a}" y="${f1(top)}" width="${w}" height="${f1(skyH)}" class="beam${fade}"/><rect x="${a}" y="${f1(windT)}" width="${w}" height="${f1(windB - windT)}" class="beam-2${fade}"/>${/surf|swim/.test(p.activity) ? `<rect x="${a}" y="${f1(waveT)}" width="${w}" height="${f1(waveB - waveT)}" class="beam-2${fade}"/>` : ''}`);
      discs.push({ at: mid, html: `<span class="disc ${p.rating.toLowerCase()}${fade}" style="left:${f1(mid)}px;top:${f1(top + 1.35 * r)}px">${activityIcon(p.activity)}</span>` });
    }

    /* ---------- Put it together ---------- */
    const [a, b] = [(SAIL_RANGE[0] - .5) / max, (SAIL_RANGE[1] + .5) / max], nx = x(now);
    const zones = (...o) => [[0, 'wind', o[0]], [a, 'wind', o[1]], [a, 'go', o[2]], [b, 'go', o[2]], [b, 'strong', o[2]], [1, 'strong', o[2]]].map(([at, c, k]) => `<stop offset="${at.toFixed(3)}" stop-color="var(--l-${c})" stop-opacity="${k}"/>`).join('');
    const across = `gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${f1(windB)}" y2="${f1(windT)}"`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><radialGradient id="glow"><stop offset="0" stop-color="#fff3c4" stop-opacity=".95"/><stop offset=".35" stop-color="#ffe9a8" stop-opacity=".4"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
      <linearGradient id="zones" ${across}>${zones(.05, .26, .42)}</linearGradient><linearGradient id="line" ${across}>${zones(1, 1, 1)}</linearGradient></defs>
      <path class="hours high"/><path class="hours"/>${beams.join('')}${out.join('')}
      <path class="now-line"/>
      <g class="cursor" visibility="hidden"><path d="M0 ${f1(top)}V${f1(skyB + .2 * r)}m0 ${f1(3.1 * r)}V${H}"/>${['tide', 'wind', 'gust', 'wave', 'most'].map(k => `<circle r="${.36 * r}" class="${k}"/><text class="big ${k}"></text>`).join('')}<g class="hour"><rect x="${-2.6 * r}" y="${skyB + .15 * r}" width="${5.2 * r}" height="${1.45 * r}" rx="${.72 * r}"/><text y="${skyB + 1.22 * r}" text-anchor="middle"></text></g></g>`;
    labels.innerHTML = `${some ? `<span class="range-name" style="margin-top:${f1(hi + .3 * r)}px">${two ? '' : 'Your range, '}${rangeText()}</span>` : ''}${discs.map(d => d.html).join('')}<span class="flag" style="left:${f1(within(nx, now, 2.6))}px;top:${f1(skyB + .15 * r)}px">${clock(now)}</span>`;
    // The strongest wind's name keeps clear of the range's, then sits to one side of the line for now.
    const range = labels.querySelector('.range-name'), rangeT = hi + .3 * r;
    for (const n of svg.querySelectorAll('.strongest')) {
      const q = n.getBBox(), half = q.width / 2, mid = q.x + half, page = mid < wide ? 0 : wide, level = range && q.y < rangeT + range.offsetHeight && q.y + q.height > rangeT;
      const least = page + (level ? .7 * r + range.offsetWidth : .3 * r) + half, most = page + wide - .3 * r - half, sides = [nx - half - .5 * r, nx + half + .5 * r];
      let to = Math.min(Math.max(mid, least), most);
      if (to > sides[0] && to < sides[1]) to = (mid < nx ? sides : sides.toReversed()).find(v => v >= least && v <= most && Math.abs(v - mid) < half + 1.2 * r) ?? to;
      n.setAttribute('x', f1(to));
      // The names on the waves go under their own line if there's room, else above it.
      const [own, floor, roof, drop] = n.classList.contains('most') ? [tops, line, [[0, 0]], 1.25 * r] : n.classList.contains('rough') ? [chop, [[0, waveB]], line, 1.05 * r] : [];
      if (own) {
        const [[up, down], [below], [, above]] = [own, floor, roof].map(l => reach(l, to - half, to + half));
        if (below - down > drop + .27 * r) n.setAttribute('y', f1(down + drop)); else if (up - above > 1.45 * r) n.setAttribute('y', f1(up - .42 * r)); else n.remove();
      }
    }
    // The gusts' name gives way to the strongest wind's.
    const named = [...svg.querySelectorAll('.strongest')].map(n => n.getBBox());
    for (const n of svg.querySelectorAll('.puff')) { const a = n.getBBox(); if (named.some(b => a.x < b.x + b.width + .3 * r && b.x < a.x + a.width + .3 * r && a.y < b.y + b.height && b.y < a.y + a.height)) n.remove(); }
    // Lines down the page for now and for each hour named at the top. They skip the numbers, and step around any words in their way.
    const words = [...svg.querySelectorAll(':scope > text')].map(n => n.getBBox()).sort((p, q) => p.y - q.y);
    const down = (px, from, to) => {
      let path = '';
      for (const q of words) if (q.x - .3 * r < px && q.x + q.width + .3 * r > px && q.y < to && q.y + q.height > from) { if (q.y > from) path += `M${f1(px)} ${f1(from)}V${f1(q.y)}`; from = q.y + q.height; }
      return from < to ? `${path}M${f1(px)} ${f1(from)}V${f1(to)}` : path;
    };
    const lines = ticks.map(x).filter(px => Math.abs(px - nx) > .4 * r), rule = (name, d) => svg.querySelector(name).setAttribute('d', d.join(''));
    rule('.now-line', [down(nx, top, skyB + .2 * r), down(nx, skyB + 3.3 * r, H)]);
    rule('.hours.high', lines.map(px => down(px, top, skyB)));
    rule('.hours:not(.high)', lines.flatMap(px => [down(px, windT, windB), down(px, waveT, waveB + 1.65 * r)]));
    const row = (at, icon, name) => `<p class="row" style="top:${f1(at)}px">${icon}<b>${name}</b></p>`;
    names.innerHTML = row(top + .1 * r, weatherIcon(2, true, 'still'), 'Sky') + row(skyB - 4.4 * r, tideIcon(.55, m.rising), 'Tide') + row(skyB + .35 * r, sockIcon(14), 'Wind') + row(wordsT - (stack ? .1 : .9) * r, waveIcon(), 'Waves') + axis.join('');
    scale = { t0, t1, x, r, within, y: { tide: v => top + seaY(v), wind: y, gust: y, wave: waveY, most: waveY }, mostY, waveB, windB };
    if (page !== m.day) { page = m.day; settle(); } // changed while the table was showing
    mark(m.cursor, m.look);
  }

  /* ---------- Sliding between today and tomorrow ---------- */
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), settle = () => { scroll.scrollLeft = page * scroll.clientWidth; };
  const slide = n => scroll.scrollTo({ left: n * scroll.clientWidth, behavior: calm.matches ? 'auto' : 'smooth' });
  scroll.addEventListener('scroll', () => {
    const n = Math.round(scroll.scrollLeft / scroll.clientWidth);
    if (n !== page && scroll.clientWidth) { page = n; turn(n); }
  }, { passive: true });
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

  // A line under the pointer, with a value wherever it crosses a curve.
  function mark(t, now) {
    const g = svg.querySelector('.cursor');
    if (last) last.cursor = t;
    if (!g || !scale) return;
    g.setAttribute('visibility', t == null ? 'hidden' : 'visible');
    box.classList.toggle('looking', t != null);
    if (t == null) return;
    const { r, x, within, mostY, waveB, windB } = scale, at = x(t), left = within(at, t, 7) < at;
    g.setAttribute('transform', `translate(${f1(at)} 0)`);
    g.querySelector('.hour').setAttribute('transform', `translate(${f1(within(at, t, 2.7) - at)} 0)`);
    g.querySelector('.hour text').textContent = at12(t);
    const say = { tide: [now.tide, v => `${num(v, 1)} m`], wind: [now.wind?.speed, v => `${speed(v)} ${unit()} ${v < 1 ? '' : compass(now.wind.dir)}`], gust: [now.wind?.gust, v => low(scale.y.wind(now.wind.speed), windB) ? `Gusts ${speed(v)}` : ''], wave: [now.wave?.h, v => `${num(v, 1)} m${now.wave.period == null ? '' : ` ${num(now.wave.period)} s`} ${compass(now.wave.dir)}`], most: [now.wave?.top, v => `Biggest ${num(v, 1)} m`] };
    const low = (y, floor) => floor - y > 1.7 * r, under = floor => y => y + (low(y, floor) ? 1.35 : -.5) * r;
    const name = { wind: under(windB), wave: under(waveB), most: () => mostY(now.wave.top, now.wave.h) }; // named below the line, to leave the gusts and biggest waves their room
    for (const [k, [v, words]] of Object.entries(say)) {
      const dot = g.querySelector(`circle.${k}`), text = g.querySelector(`text.${k}`), y = v == null ? 0 : scale.y[k](v);
      dot.setAttribute('opacity', v == null ? 0 : 1); dot.setAttribute('cy', f1(y));
      text.textContent = v == null ? '' : words(v); text.setAttribute('x', (left ? -.8 : .8) * r); text.setAttribute('y', f1(v != null && name[k] ? name[k](y) : y - .5 * r)); text.setAttribute('text-anchor', left ? 'end' : 'start');
    }
  }
  // The half hour under the pointer, always in the day on show.
  function under(e) {
    const { left, right, width } = scroll.getBoundingClientRect();
    if (!scale || e.clientX < left || e.clientX > right) return null;
    return scale.t0 + page * DAY + Math.min(Math.round((e.clientX - left) / width * 48), 47) * 1800;
  }
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') look(under(e)); });
  box.addEventListener('click', e => look(under(e)));
  box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') look(null); });
  box.addEventListener('focusout', () => look(null));
  box.addEventListener('keydown', e => {
    const step = { ArrowLeft: -HOUR, ArrowRight: HOUR }[e.key];
    if (e.key === 'Escape') { look(null); return slide(0); }
    if (!step || !scale) return;
    e.preventDefault();
    const t = Math.min(Math.max(Math.round(((last.cursor ?? Math.max(last.now, scale.t0 + page * DAY)) + step) / HOUR) * HOUR, scale.t0), scale.t1);
    look(t); if (page !== +(t >= scale.t0 + DAY)) slide(1 - page);
  });
  new ResizeObserver(() => { if (last) { settle(); draw(last); } }).observe(box);
  return { draw, mark, slide };
}
