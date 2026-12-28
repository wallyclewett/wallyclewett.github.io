// Today and tomorrow on one time line, a day to a screen: the sky with the tide as its sea, then the wind, then the waves.
import { paintSky, orbs } from './sky.js';
import { sunHeight } from './model.js';
import { SAIL_RANGE } from './rules.js';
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
    const css = getComputedStyle(box), own = k => parseFloat(css.getPropertyValue(k)) * r, top = own('--lead') + own('--strip'), skyH = Math.max(9.5 * r, Math.min((H - top) * .35, 16 * r)), skyB = top + skyH;
    const two = hour < 1.5 * r, waveB = H - .1 * r, waveT = waveB - own('--waves'), wordsT = waveT - (two ? 2.6 : 1.6) * r, windT = skyB + 3.8 * r, windB = wordsT - .6 * r; // wave words take two lines on a phone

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
    const arcY = h => top + horizon - Math.sin(Math.max(h, -8) * Math.PI / 180) * horizon * .66;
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

    /* ---------- Wind ---------- */
    const seen = inside(m.airport), wind = hours.filter(h => h.speed != null), ahead = wind.filter(h => h.t > now), stop = seen.at(-1)?.t ?? now;
    const most = Math.max(...wind.map(h => h.speed + (h.t > now ? h.margin * .7 : 0)), ...seen.map(o => o.speed), SAIL_RANGE[1] + 3);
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
      const before = wind.filter(h => h.t <= now + HOUR);
      if (before.length > 1) out.push(`<path d="${curve(before.map(at))}" class="said"/>`);
      if (to.length > 1) out.push(`<path d="${curve(to)}" class="wind" stroke="url(#line)"/>`);
      if (done.length > 1) out.push(`<path d="${curve(done)}" class="seen"/>`);
      for (const [cx, cy] of start) for (const c of ['pulse', 'dot']) out.push(`<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${.36 * r}" class="${c}"/>`);
      // Name each day's strongest wind.
      for (const { peak: top } of days) {
        if (!top || top.speed < 5) continue;
        if (top.t !== stop) out.push(`<circle cx="${f1(x(top.t))}" cy="${f1(y(top.speed))}" r="${.36 * r}" class="${top.seen ? 'dot' : 'peak'}"/>`);
        put(x(top.t), y(top.speed) - .95 * r, `<tspan class="big">${speed(top.speed)} ${unit()}</tspan> ${at12(top.t)}`, 'halo ink strongest');
      }
      // Speed and direction every few hours: measured where we have it.
      for (const t of ticks) {
        const o = t <= now && seen.find(q => Math.abs(q.t - t) < 1200), h = o || hours.find(p => p.t === t);
        if (h?.speed == null) continue;
        const dir = h.dir ?? hours.find(p => p.t === t)?.dir, cx = x(t), cy = skyB + 2.8 * r, gone = t < now ? ' gone' : '';
        put(cx - .15 * r, cy, speed(h.speed), `speed${gone}${h.speed >= SAIL_RANGE[0] - .5 && h.speed <= SAIL_RANGE[1] + .5 ? ' in' : ''}`, 'end');
        if (dir != null && h.speed >= 1) out.push(`<path transform="translate(${f1(cx + .85 * r)} ${f1(cy - .46 * r)}) rotate(${Math.round(dir + 180)}) scale(${.066 * r})" d="M0-9L6.5 7.5 0 4-6.5 7.5z" class="way${gone}"/>`);
      }
    } else put(1.5 * r, (windT + windB) / 2, 'Wind not available right now', 'ink', 'start');

    /* ---------- Waves ---------- */
    const waves = hours.filter(h => h.wave != null), buoy = inside(m.buoy).filter(b => b.t <= now);
    const tall = Math.max(1.5, ...waves.map(h => h.wave), ...buoy.map(b => b.h)) * 1.1, waveY = v => waveB - v / tall * (waveB - waveT);
    if (waves.length) {
      for (let v = 1; waveY(v) > waveT + r; v += tall > 3.3 ? 2 : 1) { out.push(`<path d="M0 ${f1(waveY(v))}H${W}" class="grid"/>`); axis.push(`<span class="num" style="top:${f1(waveY(v))}px">${v} m</span>`); }
      const p = [...buoy.map(b => [x(b.t), waveY(b.h)]), ...waves.filter(h => h.t > (buoy.at(-1)?.t ?? 0)).map(h => [x(h.t), waveY(h.wave)])];
      out.push(`<path d="${curve(p)}L${f1(p.at(-1)[0])} ${f1(waveB)}L${f1(p[0][0])} ${f1(waveB)}z" class="wave-fill"/><path d="${curve(p)}" class="wave"/>`);
      for (const t of every(two ? 6 : [4, 6].find(n => n * hour > 7.4 * r) ?? 8)) {
        const h = hours.find(q => q.t === t), cls = `halo ink${t < now ? ' gone' : ''}`, more = `${num(h?.period)} s ${compass(h?.waveDir)}`;
        if (h?.wave == null) continue;
        put(x(t), wordsT + 1.2 * r, `<tspan class="big">${num(h.wave, 1)} m</tspan>${two ? '' : ` ${more}`}`, cls);
        if (two) put(x(t), wordsT + 2.2 * r, more, cls);
      }
    } else put(1.5 * r, waveB - r, 'Waves not available right now', 'ink', 'start');

    /* ---------- Sessions: a beam of light through the sky and the wind ---------- */
    const beams = [], discs = [];
    for (const p of m.plans.flat()) {
      if (p.none) continue;
      const a = f1(x(p.from)), w = f1(x(p.to) - x(p.from)), fade = p.over ? ' gone' : '';
      const mid = Math.max(x((p.from + p.to) / 2), (discs.at(-1)?.at ?? -9 * r) + 2.35 * r); // discs sit side by side on a phone
      beams.push(`<rect x="${a}" y="${f1(top)}" width="${w}" height="${f1(skyH)}" class="beam${fade}"/><rect x="${a}" y="${f1(windT)}" width="${w}" height="${f1(windB - windT)}" class="beam-2${fade}"/>`);
      discs.push({ at: mid, html: `<span class="disc ${p.rating.toLowerCase()}${fade}" style="left:${f1(mid)}px;top:${f1(top + 1.55 * r)}px">${activityIcon(p.activity)}</span>` });
    }

    /* ---------- Put it together ---------- */
    const [a, b] = [(SAIL_RANGE[0] - .5) / max, (SAIL_RANGE[1] + .5) / max], nx = x(now);
    const zones = (...o) => [[0, 'wind', o[0]], [a, 'wind', o[1]], [a, 'go', o[2]], [b, 'go', o[2]], [b, 'strong', o[2]], [1, 'strong', o[2]]].map(([at, c, k]) => `<stop offset="${at.toFixed(3)}" stop-color="var(--l-${c})" stop-opacity="${k}"/>`).join('');
    const across = `gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${f1(windB)}" y2="${f1(windT)}"`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><radialGradient id="glow"><stop offset="0" stop-color="#fff3c4" stop-opacity=".95"/><stop offset=".35" stop-color="#ffe9a8" stop-opacity=".4"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
      <linearGradient id="zones" ${across}>${zones(.05, .26, .42)}</linearGradient><linearGradient id="line" ${across}>${zones(1, 1, 1)}</linearGradient></defs>
      ${beams.join('')}${out.join('')}
      <path class="now-line"/>
      <g class="cursor" visibility="hidden"><path d="M0 ${f1(top)}V${f1(skyB + .2 * r)}m0 ${f1(3.1 * r)}V${H}"/>${['tide', 'wind', 'wave'].map(k => `<circle r="${.36 * r}" class="${k}"/><text class="big ${k}"></text>`).join('')}<g class="hour"><rect x="${-2.6 * r}" y="${skyB + .15 * r}" width="${5.2 * r}" height="${1.45 * r}" rx="${.72 * r}"/><text y="${skyB + 1.22 * r}" text-anchor="middle"></text></g></g>`;
    labels.innerHTML = `${some ? `<span class="range-name" style="margin-top:${f1(hi + .3 * r)}px">${two ? '' : 'Your range, '}${rangeText()}</span>` : ''}${discs.map(d => d.html).join('')}<span class="flag" style="left:${f1(within(nx, now, 2.6))}px;top:${f1(skyB + .15 * r)}px">${clock(now)}</span>`;
    // The strongest wind's name keeps clear of the range's, then sits to one side of the line for now.
    const range = labels.querySelector('.range-name'), rangeT = hi + .3 * r;
    for (const n of svg.querySelectorAll('.strongest')) {
      const q = n.getBBox(), half = q.width / 2, mid = q.x + half, page = mid < wide ? 0 : wide, level = range && q.y < rangeT + range.offsetHeight && q.y + q.height > rangeT;
      const least = page + (level ? .7 * r + range.offsetWidth : .3 * r) + half, most = page + wide - .3 * r - half, sides = [nx - half - .5 * r, nx + half + .5 * r];
      let to = Math.min(Math.max(mid, least), most);
      if (to > sides[0] && to < sides[1]) to = (mid < nx ? sides : sides.toReversed()).find(v => v >= least && v <= most && Math.abs(v - mid) < half + 1.2 * r) ?? to;
      n.setAttribute('x', f1(to));
    }
    // That line steps around the wind numbers and any words still in its way.
    const words = [...svg.querySelectorAll(':scope > text')].map(n => n.getBBox()).filter(q => q.x - .3 * r < nx && q.x + q.width + .3 * r > nx).map(q => [q.y, q.y + q.height]);
    let path = '', from = top;
    for (const [up, down] of [...words, [skyB + .2 * r, skyB + 3.3 * r]].sort((p, q) => p[0] - q[0])) { if (up > from) path += `M${f1(nx)} ${f1(from)}V${f1(up)}`; from = Math.max(from, down); }
    svg.querySelector('.now-line').setAttribute('d', `${path}M${f1(nx)} ${f1(from)}V${H}`);
    const row = (at, icon, name) => `<p class="row" style="top:${f1(at)}px">${icon}<b>${name}</b></p>`;
    names.innerHTML = row(top + .1 * r, weatherIcon(2, true, 'still'), 'Sky') + row(skyB - 4.4 * r, tideIcon(.55, m.rising), 'Tide') + row(skyB + .35 * r, sockIcon(14), 'Wind') + row(wordsT - (two ? .1 : .9) * r, waveIcon(), 'Waves') + axis.join('');
    scale = { t0, t1, x, r, within, y: { tide: v => top + seaY(v), wind: y, wave: waveY } };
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
    const { r, x, within } = scale, at = x(t), left = within(at, t, 7) < at;
    g.setAttribute('transform', `translate(${f1(at)} 0)`);
    g.querySelector('.hour').setAttribute('transform', `translate(${f1(within(at, t, 2.7) - at)} 0)`);
    g.querySelector('.hour text').textContent = at12(t);
    const say = { tide: [now.tide, v => `${num(v, 1)} m`], wind: [now.wind?.speed, v => `${speed(v)} ${unit()} ${v < 1 ? '' : compass(now.wind.dir)}`], wave: [now.wave?.h, v => `${num(v, 1)} m`] };
    for (const [k, [v, words]] of Object.entries(say)) {
      const dot = g.querySelector(`circle.${k}`), text = g.querySelector(`text.${k}`), y = v == null ? 0 : scale.y[k](v);
      dot.setAttribute('opacity', v == null ? 0 : 1); dot.setAttribute('cy', f1(y));
      text.textContent = v == null ? '' : words(v); text.setAttribute('x', (left ? -.8 : .8) * r); text.setAttribute('y', f1(y - .5 * r)); text.setAttribute('text-anchor', left ? 'end' : 'start');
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
