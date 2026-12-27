import { loadWeather, loadWind, loadRain, loadAirport, loadMonth, loadSea, loadBuoy, loadGauge } from './data.js';
import { BEACHES } from './beaches.js';
import { loadTide, settle } from './tide.js';
import { build, nearest, peak } from './local.js';
import { sun, sunHeight } from './model.js';
import { plan } from './rules.js';
import { describe, because, whyNot, uvBand, coverUp, DO } from './words.js';
import { seaside } from './map.js';
import { board } from './board.js';
import { weatherIcon, skyName, activityIcon, sockIcon, tideIcon, waveIcon, thermoIcon, uvIcon, dropIcon, horizonIcon, controlIcon } from './icons.js';
import { HOUR, DAY, at12, clock, fullDate, weekday, shortDay, hourOf, midnight, span, compass, num, units, speed, unit } from './format.js';

const $ = id => document.getElementById(id);
const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode, or full */ } },
};
const now = () => Date.now() / 1000;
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
// outage still has something to show. Copies over a day old are ignored.
const KEEP = ['airport', 'buoy', 'gauge', 'wind', 'weather', 'rain', 'sea', 'month'];
for (const k of KEEP) {
  try {
    const { at, value } = JSON.parse(store.get(`wally-${k}`, 'null')) ?? {};
    if (now() - at < DAY) { data[k] = value; status[k] = { at }; }
  } catch { /* unreadable copy */ }
}
const busy = new Set();
const isDue = (s, k) => s.error ? now() >= s.next : now() - (s.at ?? 0) >= SOURCES[k][2] * 60 - 5;
async function refresh(which = isDue) {
  const due = Object.entries(SOURCES).filter(([k]) => !busy.has(k) && which(status[k] ?? {}, k));
  await Promise.all(due.map(async ([k, [, load]]) => {
    busy.add(k);
    try {
      data[k] = await load();
      status[k] = { at: now() };
      if (KEEP.includes(k)) store.set(`wally-${k}`, JSON.stringify({ at: now(), value: data[k] }));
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
let m = null, tideKey = [], tide = null, cursor = null;
function think() {
  const t = now(), t0 = midnight(t);
  if (data.tide && (tideKey[0] !== data.tide || tideKey[1] !== data.gauge)) { tide = settle(data.tide, data.gauge); tideKey = [data.tide, data.gauge]; }
  const f = build(data, s => tide?.level(s) ?? null, t, t0 - 3 * HOUR, t0 + 51 * HOUR);
  const days = [t0, t0 + DAY].map(start => ({ start, ...sun(start) }));
  for (const d of days) d.peak = peak(d, f.hours, data.airport);
  const plans = days.map(d => plan(d, f.at, BEACHES, t));
  const next = tide?.turns.find(e => e.t > t);
  return { t0, now: t, f, days, plans, tide, airport: data.airport, buoy: data.buoy, cursor, rising: next?.high };
}
// Conditions at any time: measured where there's a reading, forecast where there isn't.
// The airport is 25 km north, and gives no direction in light, shifting winds.
function reading(t, live) {
  const h = m.f.at(t), last = (list, hours) => { const r = list?.at(-1); return r && t - r.t < hours * HOUR ? r : null; };
  const seen = (list, hours) => live ? last(list, hours) : t < now() ? nearest(list, t, 1200) : null;
  const a = seen(data.airport, 1.5), b = seen(data.buoy, 3);
  return {
    h, live, tide: h.tide, temp: a?.temp ?? h.temp, humidity: a?.humidity ?? h.humidity, feels: h.feels,
    wind: a ? { speed: a.speed, dir: a.dir ?? h.dir, gust: a.gust, seen: a } : h.speed == null ? null : { speed: h.speed, dir: h.dir, gust: h.gust },
    wave: b ? { h: b.h, period: b.period ?? h.period, dir: b.dir ?? h.waveDir } : h.wave == null ? null : { h: h.wave, period: h.period, dir: h.waveDir },
  };
}

// A button's picture, and its name for the tooltip and screen readers.
const face = (id, html, name) => { const b = $(id); if (b.title !== name) { b.innerHTML = html; b.title = name; b.setAttribute('aria-label', name); } };

/* ---------- Left: now, or whichever hour you point at ---------- */
const map = seaside($('map')), chart = board($('board'), look);
const stat = (name, icon, value, a, b) => `<div class="stat">${icon}<p class="value"><span class="unseen">${name}: </span>${value}</p><p class="more"><b>${a}</b>${b ? `<span>${b}</span>` : ''}</p></div>`;
function drawNow() {
  const live = cursor == null, t = cursor ?? now(), r = m.look = reading(t, live), { h, wind, wave, temp } = r;
  $('time').textContent = live ? clock(t) : at12(t);
  $('date').textContent = live ? fullDate(t) : `${midnight(t) === m.t0 ? 'Today' : t >= m.t0 + 2 * DAY ? weekday(t) : 'Tomorrow'}, ${t < now() ? 'earlier' : 'forecast'}`;
  $('sky-now').innerHTML = h.code == null ? '' : weatherIcon(h.code, sunHeight(t) > -1) + `<span>${skyName(h.code)}</span>`;
  if (live || !$('logo').firstChild) $('logo').innerHTML = sockIcon(wind?.speed ?? 12);
  const next = m.tide?.turns.find(e => e.t > t), day = (m.tide?.turns ?? []).filter(e => Math.abs(e.t - t) < 14 * HOUR).map(e => e.h), lo = Math.min(...day, r.tide ?? 9), hi = Math.max(...day, r.tide ?? 0);
  const sst = data.buoy?.findLast(o => o.sst != null)?.sst, uv = h.uv == null ? null : Math.max(0, Math.round(h.uv)), band = uv == null ? { key: 'none' } : uvBand(uv), none = 'Not available';
  $('stats').innerHTML = [
    stat('Temperature', thermoIcon(temp), temp == null ? '–' : `${num(temp)}°`, temp == null ? none : `Feels like ${num(r.feels ?? temp)}°`, r.humidity == null ? '' : `Humidity ${num(r.humidity)}%`),
    stat('UV', uvIcon(band.key), uv ?? '–', uv == null ? none : `${band.name} UV`, uv == null ? '' : coverUp(t, m.f.at)),
    stat('Tide', tideIcon(r.tide == null ? .5 : (r.tide - lo) / (hi - lo || 1), next?.high), r.tide == null ? '–' : `${num(r.tide, 1)}<small>m</small>`, next ? `${next.high ? 'Rising' : 'Falling'} to ${num(next.h, 1)} m` : none, next ? `${next.high ? 'High' : 'Low'} at ${at12(next.t)}` : ''),
    stat('Waves', waveIcon(), wave ? `${num(wave.h, 1)}<small>m</small>` : '–', wave ? `${num(wave.period)} seconds, ${compass(wave.dir)}` : none, live && sst != null ? `Water ${num(sst)}°` : ''),
  ].join('');
  // Pins mark the plan's beaches: today's, or tomorrow's once today is done.
  const left = m.plans[0].filter(p => !p.none && !p.over), pins = left.length ? left : m.plans[1].filter(p => !p.none);
  map.draw({ wind, waves: wave, pins });
}
let looking;
function look(t) {
  if (!m || t === cursor) return;
  cursor = m.cursor = t;
  looking ??= requestAnimationFrame(() => { looking = null; drawNow(); chart.mark(cursor, m.look); });
}

/* ---------- Top right: each day and its plan ---------- */
const fact = (icon, text, name) => `<li title="${name}">${icon}<span class="unseen">${name}: </span>${text}</li>`;
function row(p) {
  if (p.none) return `<li class="skip"><span class="disc none">${activityIcon(p.activity)}</span><p class="when"><b>No ${p.activity}</b></p><p class="what"><span>${whyNot(p)}</span></p></li>`;
  const on = p.from <= m.now && !p.over, soonest = p.from - m.now, wait = Math.round(soonest / 60);
  const state = p.over ? 'Earlier today' : on ? 'On now' : wait <= 90 ? `In ${wait} min` : p.pick ? 'Best of the day' : hours(p.to - p.from);
  return `<li class="go ${p.rating.toLowerCase()}${p.pick ? ' pick' : ''}${p.over ? ' over' : ''}"><span class="disc ${p.rating.toLowerCase()}">${activityIcon(p.activity)}</span>
    <p class="when"><b>${on ? `Now to ${at12(p.to)}` : span(p.from, p.to)}</b><span>${state}</span></p><p class="what"><b>${DO[p.activity]} at ${p.beach.name}</b><span>${because(p, m.airport)}</span></p><p class="tag">${p.rating}</p></li>`;
}
const hours = s => { const h = s / HOUR; return h === 1 ? '1 hour' : `${Math.floor(h) || ''}${h % 1 ? '½' : ''} hours`; };
let shown = '';
function drawDays() {
  const html = m.days.map((d, i) => {
    const w = describe(d, m.f.hours, m.now), wait = !data.wind && !status.wind?.error, blank = m.plans[i].every(p => p.none && !p.steps.length);
    return `<section class="day" aria-labelledby="day-${i}"><header>${w.code == null ? '' : weatherIcon(w.code, !w.night)}
      <h2 id="day-${i}">${i ? 'Tomorrow' : 'Today'}<span>${weekday(d.start + HOUR)}</span></h2>
      <p class="words">${w.sky ?? (status.weather?.error ? 'Weather not available right now.' : 'Loading…')}</p>
      ${w.max == null ? '' : `<p class="temps"><b>${num(w.max)}°</b><span>${num(w.min)}°</span></p>`}</header>
      <ul class="facts">${w.rain == null ? '' : fact(dropIcon(), `${Math.round(w.rain * 20) * 5}%`, w.night ? 'Chance of rain tonight' : 'Chance of rain, daytime')}${d.peak ? fact(sockIcon(d.peak.speed), `${speed(d.peak.speed)} ${unit()} ${compass(d.peak.dir)}, ${at12(d.peak.t)}`, `Strongest wind, ${d.peak.seen ? 'measured' : 'forecast'}`) : ''}${fact(horizonIcon(true), at12(d.rise), 'Sunrise')}${fact(horizonIcon(false), at12(d.set), 'Sunset')}${w.uv == null ? '' : fact(`<i class="uv uv-${uvBand(w.uv).key}">UV</i>`, num(w.uv), 'Highest UV')}</ul>
      ${wait || blank ? `<p class="no-plan">${wait ? 'Working out the plan…' : 'No plan yet: it needs the wind, weather and wave forecasts.'}</p>` : `<ol class="plan">${m.plans[i].map(row).join('')}</ol>`}</section>`;
  }).join('');
  if (html !== shown) { $('days').innerHTML = html; shown = html; } // leave it be, so icons keep moving smoothly
}

/* ---------- Table, footer, theme ---------- */
function drawTable() {
  if ($('hours').hidden) return;
  $('hours').innerHTML = `<table><thead><tr>${['Time', 'Sky', 'Temp', 'UV', 'Rain', 'Wind forecast', 'Gusts', 'Wind measured', 'Tide', 'Waves'].map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${
    m.f.hours.filter(h => h.t >= m.t0 && h.t < m.t0 + 2 * DAY).map(h => {
      const o = h.t <= m.now && nearest(data.airport, h.t, 1200), v = m.tide?.level(h.t);
      return `<tr${h.t === Math.floor(m.now / HOUR) * HOUR ? ' class="at-now"' : ''}><th scope="row">${shortDay(h.t)} ${at12(h.t)}</th><td>${h.code == null ? '–' : skyName(h.code)}</td><td>${h.temp == null ? '–' : `${num(h.temp)}°`}</td><td>${h.uv == null ? '–' : num(h.uv)}</td><td>${h.rain == null ? '–' : `${Math.round(h.rain * 20) * 5}%`}</td><td>${h.speed == null ? '–' : `${speed(h.speed)} ${unit()} ${compass(h.dir)}`}</td><td>${h.gust == null ? '–' : speed(h.gust)}</td><td>${o ? `${speed(o.speed)} ${unit()} ${o.speed ? compass(o.dir) || 'shifting' : ''}` : ''}</td><td>${v == null ? '–' : `${num(v, 1)} m`}</td><td>${h.wave == null ? '–' : `${num(h.wave, 1)} m, ${num(h.period)} s ${compass(h.waveDir)}`}</td></tr>`;
    }).join('')}</tbody></table>`;
}
function drawSources() {
  const all = Object.entries(SOURCES).map(([k, [name]]) => ({ name, ...status[k] })), failed = all.filter(s => s.error), good = all.filter(s => !s.error && s.at);
  $('sources').innerHTML = failed.length ? [...new Set(failed.map(s => s.why))].map(why => {
    const l = failed.filter(s => s.why === why), old = l.map(s => s.at).filter(Boolean);
    return `<span class="fail">${why === 'no internet' ? 'No internet' : `${l.map((s, i) => i ? s.name.replace(/^(Airport|Wind|Weather|Rain|Wave|Tide)/, c => c.toLowerCase()) : s.name).join(', ')}: ${why}`}${old.length ? `, showing data from ${clock(Math.min(...old))}` : ''}. Next try ${clock(Math.min(...l.map(s => s.next)))}.</span>`;
  }).join(' ') : good.length < all.length ? 'Loading…' : `Updated ${clock(Math.max(...good.map(s => s.at)))}.${m.f.tuned ? ' Wind tuned to Sunshine Coast Airport.' : ''}`;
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
  drawNow(); drawDays(); drawSources(); drawTable();
  if ($('hours').hidden) chart.draw(m);
}

/* ---------- Controls ---------- */
const names = () => face('unit', units.knots ? 'kn' : 'km/h', `Wind in ${units.knots ? 'knots' : 'km/h'}. Change unit`);
const fullName = () => face('full', controlIcon(document.fullscreenElement ? 'exit' : 'full'), document.fullscreenElement ? 'Leave full screen' : 'Full screen');
names(); fullName(); face('table', controlIcon('table'), 'Show as a table');
$('unit').onclick = () => { units.knots = !units.knots; store.set('unit', units.knots ? 'kn' : 'kmh'); names(); draw(); };
$('theme').onclick = () => { store.set('theme', { auto: 'light', light: 'dark', dark: 'auto' }[store.get('theme', 'auto')]); draw(); };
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
// After a few quiet seconds the pointer and controls fade away.
let idle;
const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { document.body.classList.add('idle'); look(null); }, 6000); };
for (const e of ['pointermove', 'pointerdown', 'keydown']) addEventListener(e, wake, { passive: true });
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
  for (const a of document.getAnimations?.() ?? []) if (a.animationName) { if (a.playState === 'running') a.pause(); a.currentTime += rested; }
  rested = 0;
})();

/* ---------- Keeping it running ---------- */
let lock;
async function stayAwake() { // stops the display from sleeping, where supported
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
draw(); refresh(() => true).then(() => chart.start());
document.fonts.ready.then(soon); // words change size when their font arrives
setInterval(() => refresh(), 60 * 1000);
stayAwake();
// Reload once a day, at 3 am, so an always-on display picks up new versions of this page.
setInterval(() => { if (Date.now() - opened > 20 * HOUR * 1000 && Math.floor(hourOf(now())) === 3 && navigator.onLine) location.reload(); }, 60 * 1000);
