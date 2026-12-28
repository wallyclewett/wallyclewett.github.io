import { loadWeather, loadWind, loadRain, loadAirport, loadMonth, loadSea, loadBuoy, loadGauge } from './data.js';
import { BEACHES } from './beaches.js';
import { loadTide, settle } from './tide.js';
import { build, nearest, peak } from './local.js';
import { sun, moon, moonAt, sunHeight, cloudCode } from './model.js';
import { plan } from './rules.js';
import { describe, because, whyNot, uvBand, coverUp, outing } from './words.js';
import { seaside } from './map.js';
import { board } from './board.js';
import { weatherIcon, skyName, activityIcon, sockIcon, tideIcon, waveIcon, thermoIcon, uvIcon, dropIcon, horizonIcon, glowIcon, controlIcon } from './icons.js';
import { HOUR, DAY, at12, clock, fullDate, weekday, shortDay, hourOf, midnight, span, compass, num, units, speed, unit } from './format.js';

const $ = id => document.getElementById(id);
const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode, or full */ } },
};
const now = () => Date.now() / 1000;
// ?saver leaves off the buttons and pointer, and lets the display sleep as it normally would.
const saver = new URLSearchParams(location.search).has('saver');
document.body.classList.toggle('saver', saver);
try { for (const k of Object.keys(localStorage)) if (k.startsWith('feed-')) localStorage.removeItem(k); } catch { /* nothing to clear */ } // copies kept by the page before this one
units.knots = store.get('unit', 'kn') === 'kn';

/* ---------- Feeds ---------- */
const data = {}, status = {};
const SOURCES = { // name, how to load it, and minutes between checks
  airport: ['Airport weather', loadAirport, 10],
  buoy: ['Caloundra wave buoy', loadBuoy, 10],
  gauge: ['Golden Beach tide gauge', loadGauge, 10],
  wind: ['Wind forecast', loadWind, 30],
  weather: ['Weather forecast', loadWeather, 30],
  rain: ['Rain forecast', loadRain, 30],
  sea: ['Wave forecast', loadSea, 60],
  month: ['Airport history', loadMonth, 24 * 60],
  tide: ['Tide predictions', loadTide, 12 * 60],
};
// The last good copy of each feed stays in the browser, so a reload during an
// outage still has something to show. Copies over a day old, or from a page that kept them differently, are ignored.
const KEEP = ['airport', 'buoy', 'gauge', 'wind', 'weather', 'rain', 'sea', 'month'], COPY = 2;
// Takes the saved copy if it's newer than what's here.
function takeSaved(k) {
  try {
    const { v, at, value } = JSON.parse(store.get(`wally-${k}`, 'null')) ?? {};
    if (v === COPY && now() - at < DAY && at > (status[k]?.at ?? 0)) { data[k] = value; status[k] = { at }; return true; }
  } catch { /* unreadable copy */ }
}
KEEP.forEach(takeSaved);
// Two displays or windows share each reading: one asks while the other waits, then takes its copy.
// The airport's service also wants a second between requests, so its two feeds take turns.
async function alone(k, job) {
  const name = k === 'month' ? 'airport' : k; let mine = false;
  const go = async () => {
    mine = true; let wrong;
    try { await job(); soon(); } catch (e) { wrong = e; }
    if (!wrong || wrong.wait) await new Promise(done => setTimeout(done, name === 'airport' ? 1200 : 200)); // answered, so leave a gap
    if (wrong) throw wrong;
  };
  try { await navigator.locks.request(`wally-${name}`, { signal: AbortSignal.timeout(20000) }, go); }
  catch (e) { if (mine) throw e; await job(); } // no turns in this browser, or the other window has hung
}
const busy = new Set();
const isDue = (s, k) => s.error ? now() >= s.next : now() - (s.at ?? 0) >= SOURCES[k][2] * 60 - 5;
async function refresh(which = isDue) {
  const due = Object.entries(SOURCES).filter(([k]) => !busy.has(k) && which(status[k] ?? {}, k));
  await Promise.all(due.map(async ([k, [, load]]) => {
    busy.add(k);
    try {
      await alone(k, async () => {
        if (KEEP.includes(k) && takeSaved(k)) return;
        data[k] = await load();
        status[k] = { at: now() };
        if (KEEP.includes(k)) store.set(`wally-${k}`, JSON.stringify({ v: COPY, at: now(), value: data[k] }));
      });
    } catch (e) {
      console.warn(k, e);
      // Wait 1, 2, 4, then 8 minutes between tries, or as long as the feed asks, up to half an hour.
      const fails = (status[k]?.fails ?? 0) + 1, wait = Math.min(e.wait ?? 60 * 2 ** Math.min(fails - 1, 3), 1800);
      status[k] = { error: true, at: status[k]?.at, fails, next: now() + wait, why: navigator.onLine ? e.why ?? 'not available' : 'no internet' };
    } finally { busy.delete(k); }
    soon();
  }));
}
// Feeds land in a rush at the start: draw once for each handful.
let queued;
const soon = () => { queued ??= setTimeout(() => { queued = null; draw(); }, 60); };

/* ---------- Everything worked out from the feeds ---------- */
// A day's golden and blue hours, in order.
const glow = ({ first, last, golden: [[a, b], [c, d]] }) => [['Blue', first, a], ['Golden', a, b], ['Golden', c, d], ['Blue', d, last]];
let m = null, tideKey = [], tide = null, cursor = null, day = 0; // the day on show: 0 today, 1 tomorrow
function think() {
  const t = now(), t0 = midnight(t);
  if (data.tide && (tideKey[0] !== data.tide || tideKey[1] !== data.gauge)) { tide = settle(data.tide, data.gauge); tideKey = [data.tide, data.gauge]; }
  const f = build(data, s => tide?.level(s) ?? null, t, t0 - 3 * HOUR, t0 + 51 * HOUR);
  const days = [t0, t0 + DAY].map(start => ({ start, ...sun(start), moon: moon(start) }));
  for (const d of days) {
    const sea = f.hours.filter(h => h.wave != null && h.t >= d.start + 5 * HOUR && h.t <= d.start + 18 * HOUR);
    Object.assign(d, { peak: peak(d, f.hours, data.airport), words: describe(d, f.hours, t), wave: sea.length ? sea.reduce((s, h) => s + h.wave, 0) / sea.length : null });
  }
  const plans = days.map(d => plan(d, f.at, BEACHES, t)), glows = [0, 1, 2].flatMap(i => glow(sun(t0 + i * DAY)));
  const next = tide?.turns.find(e => e.t > t);
  return { t0, now: t, f, days, day, plans, glows, tide, airport: data.airport, buoy: data.buoy, cursor, rising: next?.high, weather: [data.weather, data.rain, data.sea, data.buoy] };
}
// Conditions at any time: measured where there's a reading, forecast where there isn't.
// The airport is 25 km north, and gives no direction in light, shifting winds.
function reading(t, live) {
  const h = m.f.at(t), last = (list, hours) => { const r = list?.at(-1); return r && t - r.t < hours * HOUR ? r : null; };
  const seen = (list, hours, near = 1200) => live ? last(list, hours) : t < now() ? nearest(list, t, near) : null;
  const a = seen(data.airport, 1.5), b = seen(data.buoy, 3, HOUR / 2); // the buoy skips a reading now and then
  return {
    h, live, tide: h.tide, temp: a?.temp ?? h.temp, humidity: a?.humidity ?? h.humidity, feels: h.feels,
    wind: a ? { speed: a.speed, dir: a.dir ?? h.dir, gust: a.gust, seen: a } : h.speed == null ? null : { speed: h.speed, dir: h.dir, gust: h.gust },
    wave: b ? { h: b.h, top: b.top ?? h.top, period: b.period ?? h.period, dir: b.dir ?? h.waveDir } : h.wave == null ? null : { h: h.wave, top: h.top, period: h.period, dir: h.waveDir },
  };
}

// Leaves things be when nothing changed, so icons keep moving smoothly.
const fill = (id, html) => { const e = $(id); if (e.was !== html) e.innerHTML = e.was = html; };
// A button's picture, and its name for the tooltip and screen readers.
const face = (id, html, name) => { const b = $(id); if (b.title !== name) { b.innerHTML = html; b.title = name; b.setAttribute('aria-label', name); } };

/* ---------- Left: now, or whichever hour you point at ---------- */
const map = seaside($('map')), chart = board($('board'), look, turn);
const stat = (name, icon, value, a, b) => `<div class="stat">${icon}<p class="value"><span class="unseen">${name}: </span>${value}</p><p class="more"><b>${a}</b>${b ? `<span>${b}</span>` : ''}</p></div>`;
function drawNow() {
  const live = cursor == null, t = cursor ?? now(), r = m.look = reading(t, live), { h, wind, wave, temp } = r;
  $('time').textContent = live ? clock(t) : at12(t);
  $('date').textContent = live ? fullDate(t) : `${midnight(t) === m.t0 ? 'Today' : t >= m.t0 + 2 * DAY ? weekday(t) : 'Tomorrow'}, ${t < now() ? 'earlier' : 'forecast'}`;
  $('sky-now').innerHTML = h.code == null ? '' : weatherIcon(h.code, sunHeight(t) > -1) + `<span>${skyName(h.code)}</span>`;
  if (live || !$('logo').firstChild) $('logo').innerHTML = sockIcon(wind?.speed ?? 12);
  const next = m.tide?.turns.find(e => e.t > t), near = (m.tide?.turns ?? []).filter(e => Math.abs(e.t - t) < 14 * HOUR).map(e => e.h), lo = Math.min(...near, r.tide ?? 9), hi = Math.max(...near, r.tide ?? 0);
  const sst = data.buoy?.findLast(o => o.sst != null)?.sst, uv = h.uv == null ? null : Math.max(0, Math.round(h.uv)), band = uv == null ? { key: 'none' } : uvBand(uv), none = 'Not available';
  $('stats').innerHTML = [
    stat('Temperature', thermoIcon(temp), temp == null ? '–' : `${num(temp)}°`, temp == null ? none : `Feels like ${num(r.feels ?? temp)}°`, r.humidity == null ? '' : `Humidity ${num(r.humidity)}%`),
    stat('UV', uvIcon(band.key), uv ?? '–', uv == null ? none : `${band.name} UV`, uv == null ? '' : coverUp(t, m.f.at)),
    stat('Tide', tideIcon(r.tide == null ? .5 : (r.tide - lo) / (hi - lo || 1), next?.high), r.tide == null ? '–' : `${num(r.tide, 1)}<small>m</small>`, next ? `${next.high ? 'Rising' : 'Falling'} to ${num(next.h, 1)} m` : none, next ? `${next.high ? 'High' : 'Low'} at ${at12(next.t)}` : ''),
    stat('Waves', waveIcon(), wave ? `${num(wave.h, 1)}<small>m</small>` : '–', wave ? [wave.period != null && `${num(wave.period)} seconds`, compass(wave.dir)].filter(Boolean).join(', ') : none, wave ? [`Biggest ${num(wave.top, 1)} m`, live && sst != null && `water ${num(sst)}°`].filter(Boolean).join(', ') : ''),
  ].join('');
  // Sun and moon for the day in view. Once a month or so the moon doesn't rise, or set, until the day after: then say which.
  const d = m.days.findLast(d => t >= d.start), rise = (name, at, age) => `<li>${horizonIcon(name.toLowerCase(), age)}<b>${at12(at)}</b><span>${name}${at < d.start + DAY ? '' : ` ${shortDay(at)}`}</span></li>`;
  fill('rises', rise('Sunrise', d.rise) + rise('Sunset', d.set) + rise('Moonrise', d.moon.rise, moonAt(d.moon.rise).age) + rise('Moonset', d.moon.set, moonAt(d.moon.set).age));
  // Golden hour, as photographers' apps show it: the one that's on or the next one, with a countdown and the sky it should have.
  const lit = m.glows.find(([, a, b]) => t >= a && t < b), [name, from, to] = lit ?? m.glows.find(([n, a]) => n === 'Golden' && a > t), sky = m.f.at((from + to) / 2);
  const wait = Math.ceil(((lit ? to : from) - t) / 60), away = [wait >= 60 && `${Math.floor(wait / 60)} h`, wait % 60 && `${wait % 60} min`].filter(Boolean).join(' ');
  $('gold').className = `gold${lit ? ` lit ${name.toLowerCase()}` : ''}`;
  fill('glow', glowIcon(name)); // on its own, so the countdown doesn't restart its shimmer every minute
  fill('glow-when', `<b>${name} hour</b><span>${lit ? `Until ${at12(to)}` : span(from, to)}</span>`);
  fill('glow-wait', `<b>${!live ? from < d.start + DAY ? '' : weekday(from) : lit ? `${away} left` : `In ${away}`}</b><span>${sky.code == null ? '' : skyName(sky.code > 3 ? sky.code : cloudCode(sky.cloud))}</span>`);
  map.draw({ wind, waves: wave, pins: m.plans[day].filter(p => !p.none && !p.over) }); // pins mark where the plan goes
}
let looking;
function look(t) {
  if (!m || t === cursor) return;
  cursor = m.cursor = t;
  looking ??= requestAnimationFrame(() => { looking = null; drawNow(); chart.mark(cursor, m.look); });
}

/* ---------- Top right: the day and its plan, and a card for the other day ---------- */
const fact = (icon, text, name) => `<li title="${name}">${icon}<span class="unseen">${name}: </span>${text}</li>`;
const isOn = p => p.from <= m.now && !p.over, when = p => isOn(p) ? `Now to ${at12(p.to)}` : span(p.from, p.to);
function row(p) {
  if (p.none) return `<li class="skip"><span class="disc none">${activityIcon(p.activity)}</span><p class="when"><b>No ${p.activity}</b></p><p class="what"><span>${whyNot(p)}</span></p></li>`;
  const wait = Math.round((p.from - m.now) / 60);
  const state = p.over ? 'Earlier<i> today</i>' : isOn(p) ? 'On now' : wait <= 90 ? `In ${wait} min` : p.pick ? 'Best<i> of the day</i>' : hours(p.to - p.from); // phones drop the <i>
  return `<li class="go ${p.rating.toLowerCase()}${p.pick ? ' pick' : ''}${p.over ? ' over' : ''}"><span class="disc ${p.rating.toLowerCase()}">${activityIcon(p.activity)}</span>
    <p class="when"><b>${when(p)}</b><span>${state}</span></p><p class="what"><b>${outing(p)}</b><span>${because(p, m.airport, m.tide?.turns)}</span></p><p class="tag">${p.rating}</p></li>`;
}
const hours = s => { const h = s / HOUR; return h === 1 ? '1 hour' : `${Math.floor(h) || ''}${h % 1 ? '½' : ''} hours`; };
const dayName = i => i ? 'Tomorrow' : 'Today', gust = d => `${speed(d.peak.speed)} ${unit()} ${compass(d.peak.dir)}, ${at12(d.peak.t)}`;
function drawDay() {
  const d = m.days[day], w = d.words, plan = m.plans[day], wait = !data.wind && !status.wind?.error, blank = plan.every(p => p.none && !p.steps.length);
  fill('day', `<header>${w.code == null ? '' : weatherIcon(w.code, !w.night)}
      <h2 id="day-name">${dayName(day)}<span>${weekday(d.start + HOUR)}</span></h2>
      ${w.max == null ? '' : `<p class="temps"><b>${num(w.max)}°</b><span>${num(w.min)}°</span></p>`}
      <p class="words">${w.sky?.replace('. ', '.<br>') ?? (status.weather?.error ? 'Weather not available right now.' : 'Loading…')}</p>
      <ul class="facts">${w.rain == null ? '' : fact(dropIcon(), `${Math.round(w.rain * 20) * 5}%`, w.night ? 'Chance of rain tonight' : 'Chance of rain, daytime')}${d.peak ? fact(sockIcon(d.peak.speed), gust(d), `Strongest wind, ${d.peak.seen ? 'measured' : 'forecast'}`) : ''}${w.uv == null ? '' : fact(`<span class="uv uv-${uvBand(w.uv).key}">UV</span>`, `${num(w.uv)}`, `Highest UV, ${uvBand(w.uv).name.toLowerCase()}`)}${d.wave == null ? '' : fact(waveIcon(), `${num(d.wave, 1)} m`, 'Waves, on average by day')}</ul></header>
    ${wait || blank ? `<p class="no-plan">${wait ? 'Working out the plan…' : 'No plan yet: it needs the wind, weather and wave forecasts.'}</p>` : `<ol class="plan">${plan.map(row).join('')}</ol>`}`);
  // The other day, small: press it to swap.
  const i = 1 - day, o = m.days[i], v = o.words, best = m.plans[i].find(p => p.pick), done = m.plans[i].some(p => p.over), some = m.plans[i].some(p => p.steps.length);
  $('other').className = `other${i ? '' : ' back'}`;
  fill('other', `<span class="head">${i ? '' : controlIcon('back')}<b class="title"><span class="unseen">Show </span>${dayName(i)}</b>${i ? controlIcon('next') : ''}</span>
    ${v.code == null ? '' : `${weatherIcon(v.code, !v.night)}<span class="temps"><b>${num(v.max)}°</b> <span>${num(v.min)}°</span></span>`}
    ${o.peak ? `<span class="sock">${sockIcon(o.peak.speed)}</span><span class="blow"><span class="unseen">Strongest wind </span>${gust(o)}</span>` : ''}
    ${best ? `<span class="disc ${best.rating.toLowerCase()}">${activityIcon(best.activity)}</span><span class="best"><b>${best.rating} ${best.activity}</b> <span>${when(best)}</span></span>` : `<span class="best none">${done ? 'All done for today' : some ? 'Nothing worth the trip' : wait ? 'Loading…' : 'No forecast yet'}</span>`}`);
}
// Swap days: press the card, slide the chart sideways, or walk along it with the arrow keys.
function turn(n) {
  if (n === day || !m) return;
  day = m.day = n;
  $('day').className = `day ${n ? 'from-right' : 'from-left'}`;
  drawDay(); drawNow(); drawTable();
}
const go = n => $('board').hidden ? turn(n) : chart.slide(n);

/* ---------- Table, footer, theme ---------- */
function drawTable() {
  if ($('hours').hidden) return;
  $('hours').innerHTML = `<table><thead><tr>${['Time', 'Sky', 'Temp', 'UV', 'Rain', 'Wind forecast', 'Gusts', 'Wind measured', 'Tide', 'Wave forecast', 'Biggest', 'Chop', 'Waves measured'].map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${
    m.f.hours.filter(h => h.t >= m.days[day].start && h.t < m.days[day].start + DAY).map(h => {
      const o = h.t <= m.now && nearest(data.airport, h.t, 1200), b = h.t <= m.now && nearest(data.buoy, h.t, HOUR / 2), v = m.tide?.level(h.t);
      return `<tr${h.t === Math.floor(m.now / HOUR) * HOUR ? ' class="at-now"' : ''}><th scope="row">${shortDay(h.t)} ${at12(h.t)}</th><td>${h.code == null ? '–' : skyName(h.code)}</td><td>${h.temp == null ? '–' : `${num(h.temp)}°`}</td><td>${h.uv == null ? '–' : num(h.uv)}</td><td>${h.rain == null ? '–' : `${Math.round(h.rain * 20) * 5}%`}</td><td>${h.speed == null ? '–' : `${speed(h.speed)} ${unit()} ${compass(h.dir)}`}</td><td>${h.gust == null ? '–' : speed(h.gust)}</td><td>${o ? `${speed(o.speed)} ${unit()} ${o.speed ? compass(o.dir) || 'shifting' : ''}` : ''}</td><td>${v == null ? '–' : `${num(v, 1)} m`}</td><td>${h.wave == null ? '–' : `${num(h.wave, 1)} m, ${num(h.period)} s ${compass(h.waveDir)}`}</td><td>${h.top == null ? '–' : `${num(h.top, 1)} m`}</td><td>${h.chop == null ? '–' : `${num(h.chop, 1)} m`}</td><td>${b ? `${num(b.h, 1)} m, ${num(b.period)} s ${compass(b.dir)}` : ''}</td></tr>`;
    }).join('')}</tbody></table>`;
}
function drawSources() {
  // One failed try isn't news while there's still something to show: the next is minutes away. The airport's history only fine-tunes the wind.
  const all = Object.entries(SOURCES).map(([k, [name]]) => ({ name, ...status[k], quiet: status[k]?.fails === 1 && (status[k].at || k === 'month') && status[k].why !== 'no internet' }));
  const failed = all.filter(s => s.error && !s.quiet);
  $('sources').innerHTML = failed.length ? [...new Set(failed.map(s => s.why))].map(why => {
    const l = failed.filter(s => s.why === why), old = l.map(s => s.at).filter(Boolean);
    return `<span class="fail">${why === 'no internet' ? 'No internet' : `${l.map((s, i) => i ? s.name.replace(/^(Airport|Wind|Weather|Rain|Wave|Tide)/, c => c.toLowerCase()) : s.name).join(', ')}: ${why}`}${old.length ? `, showing data from ${clock(Math.min(...old))}` : ''}. Next try ${clock(Math.min(...l.map(s => s.next)))}.</span>`;
  }).join(' ') : all.some(s => !s.at && !s.quiet) ? 'Loading…' : `Updated ${clock(Math.max(...all.map(s => s.at ?? 0)))}.${m.f.tuned ? ' Wind tuned to Sunshine Coast Airport.' : ''}`;
}
function drawTheme() {
  const pick = store.get('theme', 'auto'), night = sunHeight(now()) < -2;
  document.documentElement.dataset.theme = pick === 'auto' ? night ? 'dark' : 'light' : pick;
  face('theme', controlIcon(pick), { auto: 'Colours: automatic, dark after sunset', light: 'Colours: light', dark: 'Colours: dark' }[pick]);
  map.tint();
}
function draw() {
  drawTheme();
  m = think();
  $('day').className = 'day'; // it only slides in when the day changes
  drawNow(); drawDay(); drawSources(); drawTable();
  if ($('hours').hidden) chart.draw(m);
}

/* ---------- Controls ---------- */
const names = () => face('unit', units.knots ? 'kn' : 'km/h', `Wind in ${units.knots ? 'knots' : 'km/h'}. Change unit`);
const fullName = () => face('full', controlIcon(document.fullscreenElement ? 'exit' : 'full'), document.fullscreenElement ? 'Leave full screen' : 'Full screen');
names(); fullName(); face('table', controlIcon('table'), 'Show as a table');
$('unit').onclick = () => { units.knots = !units.knots; store.set('unit', units.knots ? 'kn' : 'kmh'); names(); draw(); };
$('theme').onclick = () => { store.set('theme', { auto: 'light', light: 'dark', dark: 'auto' }[store.get('theme', 'auto')]); draw(); };
$('other').onclick = () => go(1 - day);
$('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
$('full').hidden = !document.fullscreenEnabled;
document.addEventListener('fullscreenchange', fullName);
$('table').onclick = () => {
  const on = $('hours').hidden;
  $('hours').hidden = !on; $('board').hidden = on;
  face('table', controlIcon(on ? 'charts' : 'table'), on ? 'Show the charts' : 'Show as a table');
  draw();
  if (on) { const at = $('hours').querySelector('.at-now'); if (at) $('hours').scrollTop = at.offsetTop - 4 * at.offsetHeight; }
};
// After a few quiet seconds the pointer and controls fade away. After two quiet minutes the page goes back to today.
let idle, home;
const wake = () => {
  document.body.classList.remove('idle'); clearTimeout(idle); clearTimeout(home);
  idle = setTimeout(() => { document.body.classList.add('idle'); look(null); }, 6000);
  home = setTimeout(() => { if (day) go(0); }, 120e3);
};
for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, wake, { passive: true });
wake();

/* ---------- Movement ---------- */
// One slow drum for everything: the wind moves 30 times a second, the swell and the icons 15.
// Left to the browser the icons redraw 60 times, four times the work for a page that's open all day.
let beat = 0, last = 0, rested = 0;
(function drum(at = 0) {
  requestAnimationFrame(drum);
  const gone = Math.min(at - last, 100);
  if (gone < 30) return;
  last = at; rested += gone;
  const full = beat++ % 2 === 0;
  map.move(at, gone, full);
  if (!full) return;
  for (const a of document.getAnimations?.() ?? []) if (a.animationName && a.animationName !== 'enter') { if (a.playState === 'running') a.pause(); a.currentTime += rested; }
  rested = 0;
})();

/* ---------- Keeping it running ---------- */
let lock;
async function stayAwake() { // stops the display from sleeping, where supported
  if (saver) return;
  try { lock ??= await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } catch { /* not allowed */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { stayAwake(); refresh(); draw(); } });
// After sleep or a dropout, try again as soon as the connection returns.
addEventListener('online', () => refresh((s, k) => s.error || isDue(s, k)));
const opened = Date.now();
let minute = '';
setInterval(() => {
  const t = clock(now());
  if (minute !== t) { minute = t; if (cursor == null) draw(); }
}, 1000);
draw(); refresh(saver ? isDue : () => true); // a screensaver can start many times a day, so it only asks for what's due
document.fonts.ready.then(soon); // words change size when their font arrives
setInterval(() => refresh(), 60 * 1000);
stayAwake();
// Reload once a day, at 3 am, so an always-on display picks up new versions of this page.
setInterval(() => { if (Date.now() - opened > 20 * HOUR * 1000 && Math.floor(hourOf(now())) === 3 && navigator.onLine) location.reload(); }, 60 * 1000);
