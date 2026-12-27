// Two days on one time line: the sky with the tide as its sea, then the wind, then the waves.
import { paintSky, orbs } from './sky.js';
import { sunHeight } from './model.js';
import { SAIL_RANGE } from './rules.js';
import { weatherIcon, activityIcon, dropIcon, sockIcon, tideIcon, waveIcon } from './icons.js';
import { HOUR, DAY, at12, clock, hourOf, compass, num, speed, toUnit, unit, units } from './format.js';
import { rangeText } from './words.js';

const f1 = v => v.toFixed(1);
// A smooth line that never overshoots its points.
function curve(p) {
  if (p.length < 3) return p.map((q, i) => `${i ? 'L' : 'M'}${f1(q[0])} ${f1(q[1])}`).join('');
  const slope = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0] || 1));
  const m = p.map((_, i) => i === 0 ? slope[0] : i === p.length - 1 ? slope.at(-1) : slope[i - 1] * slope[i] <= 0 ? 0 : 2 * slope[i - 1] * slope[i] / (slope[i - 1] + slope[i]));
  return `M${f1(p[0][0])} ${f1(p[0][1])}` + p.slice(1).map((q, i) => { const d = (q[0] - p[i][0]) / 3; return `C${f1(p[i][0] + d)} ${f1(p[i][1] + m[i] * d)} ${f1(q[0] - d)} ${f1(q[1] - m[i + 1] * d)} ${f1(q[0])} ${f1(q[1])}`; }).join('');
}

export function board(box, look) {
  box.innerHTML = '<div class="names" aria-hidden="true"></div><div class="scroll"><div class="reel" aria-hidden="true"><canvas class="sky"></canvas><svg class="plot"></svg><div class="strip"></div><div class="labels"></div></div></div>';
  const [names, scroll] = box.children, reel = scroll.firstChild, [canvas, svg, strip, labels] = reel.children;
  let scale = null, painted = null, last = null;

  function draw(m) {
    last = m;
    const W = reel.clientWidth, H = reel.clientHeight;
    if (!W || !H) return;
    const r = parseFloat(getComputedStyle(document.documentElement).fontSize), { t0, now, f, tide, days } = m, t1 = t0 + 2 * DAY;
    const x = t => (t - t0) / (t1 - t0) * W, inside = l => (l ?? []).filter(p => p.t >= t0 && p.t <= t1), hours = inside(f.hours);
    const out = [], put = (tx, ty, s, cls = '', anchor = 'middle') => out.push(`<text x="${f1(tx)}" y="${f1(ty)}" class="${cls}" text-anchor="${anchor}">${s}</text>`);
    const ticks = []; for (let t = t0; t < t1; t += 3 * HOUR) ticks.push(t);

    /* ---------- Heights ---------- */
    const lead = (parseFloat(getComputedStyle(box).getPropertyValue('--lead')) || 0) * r, top = lead + 6.35 * r, skyH = Math.max(9.5 * r, Math.min((H - top) * .36, 16 * r)), skyB = top + skyH;
    const waveB = H - .1 * r, waveT = waveB - 3 * r, windT = skyB + 3.8 * r, windB = waveT - 1.7 * r;

    /* ---------- Hours, weather, temperature and rain ---------- */
    strip.innerHTML = ticks.map(t => {
      const h = f.hours.find(p => p.t === t), wet = Math.round((h?.rain ?? 0) * 20) * 5;
      if (hourOf(t) === 0) return `<div class="tick first" style="left:${f1(x(t))}px"><b>${t === t0 ? 'Today' : 'Tomorrow'}</b></div>`;
      return `<div class="tick${t < now - HOUR ? ' gone' : ''}" style="left:${f1(x(t))}px"><span>${at12(t)}</span>${h?.temp == null ? '' : `${weatherIcon(h.code, sunHeight(t) > -1, Math.abs(t - now) < 1.5 * HOUR ? 'live' : 'still')}<b>${num(h.temp)}°</b>`}${wet >= 15 ? `<i>${dropIcon()}${wet}%</i>` : ''}</div>`;
    }).join('');

    /* ---------- Sky and sea ---------- */
    Object.assign(canvas.style, { top: `${top}px`, width: `${W}px`, height: `${skyH}px` });
    const turns = (tide?.turns ?? []).filter(e => e.t > t0 - 7 * HOUR && e.t < t1 + 7 * HOUR), high = Math.max(1.6, ...turns.map(e => e.h)), low = Math.min(0, ...turns.map(e => e.h));
    const seaY = v => skyH - (2.4 + (v - low) / (high - low) * 2.6) * r, sea = t => seaY(tide?.level(t) ?? (high + low) / 2), horizon = skyH - 3.6 * r;
    const key = [W, H, r, f, tide]; // painting takes a moment, so only when something changed
    if (!painted || key.some((v, i) => v !== painted[i])) { painted = key; paintSky(canvas, { t0, t1, at: f.at, sea, horizon, rem: r, scale: Math.min(devicePixelRatio || 1, 2) }); }
    const arcY = h => top + horizon - Math.sin(Math.max(h, -8) * Math.PI / 180) * horizon * .66;
    const shade = t => { const h = f.at(t); return 1 - .72 * Math.min(1, Math.max(h.low ?? 0, h.mid ?? 0, .6 * (h.high ?? 0)) / 100); };
    for (const d of days) {
      const p = []; for (let t = d.rise; t <= d.set; t += 900) p.push([x(t), arcY(sunHeight(t))]);
      out.push(`<path d="${curve(p)}" class="arc"/>`);
    }
    for (const o of orbs(t0, t1)) {
      if (o.kind === 'sun') { // where it is now, or at its highest
        const up = Math.abs(now - o.t) < 12 * HOUR && sunHeight(now) > 0, t = up ? now : o.t, a = shade(t);
        out.push(`<g transform="translate(${f1(x(t))} ${f1(arcY(sunHeight(t)))})"><circle r="${3.6 * r}" fill="url(#glow)" opacity="${f1(a * .9)}"/><circle r="${.95 * r}" fill="#ffe08a" opacity="${(.35 + .65 * a).toFixed(2)}"/><circle r="${.78 * r}" fill="#fff6d6" opacity="${(.2 + .8 * a).toFixed(2)}"/></g>`);
      } else { // lit on the left as it grows, as seen from the south
        const R = .85 * r, k = Math.cos(o.age * 2 * Math.PI), grow = o.age < .5;
        out.push(`<g transform="translate(${f1(Math.min(Math.max(x(o.t), 2 * r), W - 2 * r))} ${f1(arcY(Math.min(o.height, 60)))}) rotate(-18)" opacity="${(.3 + .7 * shade(o.t)).toFixed(2)}"><circle r="${R}" fill="#25395a"/><path d="M0 ${-R}A${R} ${R} 0 0 ${grow ? 0 : 1} 0 ${R}A${Math.abs(k) * R} ${R} 0 0 ${(k > 0) === grow ? 1 : 0} 0 ${-R}z" fill="#f4ecd2"/></g>`);
      }
    }
    for (const e of turns) {
      if (e.t < t0 + 1.3 * HOUR || e.t > t1 - 1.3 * HOUR) continue;
      const y = top + seaY(e.h);
      out.push(`<circle cx="${f1(x(e.t))}" cy="${f1(y)}" r="${.27 * r}" fill="#fff"/>`);
      put(x(e.t), y + 1.2 * r, `${num(e.h, 1)} m`, 'on-sea big'); put(x(e.t), y + 2.1 * r, at12(e.t), 'on-sea');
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
        put(Math.min(Math.max(x(top.t), 5 * r), W - 4 * r), y(top.speed) - .95 * r, `<tspan class="big">${speed(top.speed)} ${unit()}</tspan> ${at12(top.t)}`, 'halo ink');
      }
      // Speed and direction every three hours: measured where we have it.
      for (const t of ticks) {
        if (hourOf(t) === 0) continue;
        const o = t <= now && seen.find(q => Math.abs(q.t - t) < 1200), h = o || hours.find(p => p.t === t);
        if (h?.speed == null) continue;
        const dir = h.dir ?? hours.find(p => p.t === t)?.dir, cx = x(t), cy = skyB + 2.8 * r, gone = t < now ? ' gone' : '';
        put(cx - .15 * r, cy, speed(h.speed), `speed${gone}${h.speed >= SAIL_RANGE[0] - .5 && h.speed <= SAIL_RANGE[1] + .5 ? ' in' : ''}`, 'end');
        if (dir != null && h.speed >= 1) out.push(`<path transform="translate(${f1(cx + .85 * r)} ${f1(cy - .46 * r)}) rotate(${Math.round(dir + 180)}) scale(${.066 * r})" d="M0-9L6.5 7.5 0 4-6.5 7.5z" class="way${gone}"/>`);
      }
    } else put(1.5 * r, (windT + windB) / 2, 'Wind not available right now', 'ink', 'start');

    /* ---------- Waves ---------- */
    const waves = hours.filter(h => h.wave != null), buoy = inside(m.buoy).filter(b => b.t <= now);
    const tall = Math.max(1.5, ...waves.map(h => h.wave), ...buoy.map(b => b.h)) * 1.1, waveY = v => waveB - v / tall * 1.86 * r;
    if (waves.length) {
      const p = [...buoy.map(b => [x(b.t), waveY(b.h)]), ...waves.filter(h => h.t > (buoy.at(-1)?.t ?? 0)).map(h => [x(h.t), waveY(h.wave)])];
      out.push(`<path d="${curve(p)}L${f1(p.at(-1)[0])} ${f1(waveB)}L${f1(p[0][0])} ${f1(waveB)}z" class="wave-fill"/><path d="${curve(p)}" class="wave"/>`);
      for (const t of ticks) {
        const h = hourOf(t) % 6 === 0 && hourOf(t) && hours.find(q => q.t === t);
        if (h?.wave != null) put(x(t), waveT + .75 * r, `<tspan class="big">${num(h.wave, 1)} m</tspan> ${num(h.period)} s ${compass(h.waveDir)}`, `halo ink${t < now ? ' gone' : ''}`);
      }
    } else put(1.5 * r, waveB - r, 'Waves not available right now', 'ink', 'start');

    /* ---------- Sessions: a beam of light through the sky and the wind ---------- */
    const beams = [], discs = [];
    for (const p of m.plans.flat()) {
      if (p.none) continue;
      const a = f1(x(p.from)), w = f1(x(p.to) - x(p.from)), fade = p.over ? ' gone' : '';
      beams.push(`<rect x="${a}" y="${f1(top)}" width="${w}" height="${f1(skyH)}" class="beam${fade}"/><rect x="${a}" y="${f1(windT)}" width="${w}" height="${f1(windB - windT)}" class="beam-2${fade}"/>`);
      discs.push(`<span class="disc ${p.rating.toLowerCase()}${fade}" style="left:${f1(x((p.from + p.to) / 2))}px;top:${f1(top + 1.55 * r)}px">${activityIcon(p.activity)}</span>`);
    }

    /* ---------- Put it together ---------- */
    const [a, b] = [(SAIL_RANGE[0] - .5) / max, (SAIL_RANGE[1] + .5) / max], half = x(t0 + DAY), nx = x(now);
    const zones = (...o) => [[0, 'wind', o[0]], [a, 'wind', o[1]], [a, 'go', o[2]], [b, 'go', o[2]], [b, 'strong', o[2]], [1, 'strong', o[2]]].map(([at, c, k]) => `<stop offset="${at.toFixed(3)}" stop-color="var(--l-${c})" stop-opacity="${k}"/>`).join('');
    const across = `gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${f1(windB)}" y2="${f1(windT)}"`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><radialGradient id="glow"><stop offset="0" stop-color="#fff3c4" stop-opacity=".95"/><stop offset=".35" stop-color="#ffe9a8" stop-opacity=".4"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
      <linearGradient id="zones" ${across}>${zones(.05, .26, .42)}</linearGradient><linearGradient id="line" ${across}>${zones(1, 1, 1)}</linearGradient></defs>
      ${beams.join('')}<path d="M${f1(half)} ${f1(.4 * r)}V${f1(top - .5 * r)}M${f1(half)} ${f1(skyB + .5 * r)}V${H}" class="divide"/>${out.join('')}
      <path class="now-line"/>
      <g class="cursor" visibility="hidden"><path d="M0 ${f1(top)}V${f1(skyB + .2 * r)}m0 ${f1(3.1 * r)}V${H}"/>${['tide', 'wind', 'wave'].map(k => `<circle r="${.36 * r}" class="${k}"/><text class="big ${k}"></text>`).join('')}<rect x="${-2.6 * r}" y="${skyB + .15 * r}" width="${5.2 * r}" height="${1.45 * r}" rx="${.72 * r}"/><text class="hour" y="${skyB + 1.22 * r}" text-anchor="middle"></text></g>`;
    // The line for now steps around the wind numbers and any words in its way.
    const words = [...svg.querySelectorAll(':scope > text')].map(n => n.getBBox()).filter(q => q.x - .3 * r < nx && q.x + q.width + .3 * r > nx).map(q => [q.y, q.y + q.height]);
    let path = '', from = top;
    for (const [up, down] of [...words, [skyB + .2 * r, skyB + 3.3 * r]].sort((p, q) => p[0] - q[0])) { if (up > from) path += `M${f1(nx)} ${f1(from)}V${f1(up)}`; from = Math.max(from, down); }
    svg.querySelector('.now-line').setAttribute('d', `${path}M${f1(nx)} ${f1(from)}V${H}`);
    labels.innerHTML = `${some ? `<span class="range-name" style="margin-top:${f1(hi + .3 * r)}px">Your range, ${rangeText()}</span>` : ''}${discs.join('')}<span class="flag" style="left:${f1(Math.min(Math.max(nx, 2.6 * r), W - 2.6 * r))}px;top:${f1(skyB + .15 * r)}px">${clock(now)}</span>`;
    const row = (at, icon, name) => `<p class="row" style="top:${f1(at)}px">${icon}<b>${name}</b></p>`;
    names.innerHTML = row(top + .1 * r, weatherIcon(2, true, 'still'), 'Sky') + row(skyB - 4.4 * r, tideIcon(.55, m.rising), 'Tide') + row(skyB + .35 * r, sockIcon(14), 'Wind') + row(waveT - .55 * r, waveIcon(), 'Waves') + axis.join('');
    scale = { W, t0, t1, x, r, y: { tide: v => top + seaY(v), wind: y, wave: waveY } };
    mark(m.cursor, m.look);
  }

  // A line under the pointer, with a value wherever it crosses a curve.
  function mark(t, now) {
    const g = svg.querySelector('.cursor');
    if (last) last.cursor = t;
    if (!g || !scale) return;
    g.setAttribute('visibility', t == null ? 'hidden' : 'visible');
    box.classList.toggle('looking', t != null);
    if (t == null) return;
    const { W, r, x } = scale, left = x(t) > W - 7 * r;
    g.setAttribute('transform', `translate(${f1(x(t))} 0)`);
    g.querySelector('.hour').textContent = at12(t);
    const say = { tide: [now.tide, v => `${num(v, 1)} m`], wind: [now.wind?.speed, v => `${speed(v)} ${unit()} ${v < 1 ? '' : compass(now.wind.dir)}`], wave: [now.wave?.h, v => `${num(v, 1)} m`] };
    for (const [k, [v, words]] of Object.entries(say)) {
      const dot = g.querySelector(`circle.${k}`), text = g.querySelector(`text.${k}`), at = v == null ? 0 : scale.y[k](v);
      dot.setAttribute('opacity', v == null ? 0 : 1); dot.setAttribute('cy', f1(at));
      text.textContent = v == null ? '' : words(v); text.setAttribute('x', (left ? -.8 : .8) * r); text.setAttribute('y', f1(at - .5 * r)); text.setAttribute('text-anchor', left ? 'end' : 'start');
    }
  }
  const under = e => { const px = e.clientX - reel.getBoundingClientRect().left; return !scale || px < 0 || px > scale.W ? null : Math.round((scale.t0 + px / scale.W * (scale.t1 - scale.t0)) / 1800) * 1800; };
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') look(under(e)); });
  box.addEventListener('click', e => look(under(e)));
  box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') look(null); });
  box.addEventListener('blur', () => look(null));
  box.addEventListener('keydown', e => {
    const step = { ArrowLeft: -HOUR, ArrowRight: HOUR }[e.key];
    if (e.key === 'Escape') return look(null);
    if (!step || !scale) return;
    e.preventDefault();
    look(Math.min(Math.max(Math.round(((last.cursor ?? last.now) + step) / HOUR) * HOUR, scale.t0), scale.t1));
  });
  new ResizeObserver(() => last && draw(last)).observe(box);
  // On a phone the time line is wider than the screen: start at now.
  const start = () => { if (scale && last) scroll.scrollLeft = scale.x(last.now) - scroll.clientWidth * .3; };
  return { draw, mark, start };
}
