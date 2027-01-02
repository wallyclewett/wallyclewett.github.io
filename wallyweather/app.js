import { loadWeather, loadWind, loadRain, loadFar, loadAirport, loadMonth, loadSea, loadBuoy, loadGauge } from './data.js';
import { BEACHES, BANK } from './beaches.js';
import { loadTide } from './tide.js';
import { SEEN, loadMouth } from './mouth.js';
import { loadCape } from './cape.js';
import { loadCoast, upCoast, upNorth } from './upcoast.js';
import { outlook } from './outlook.js';
import { nearest, reading } from './local.js';
import { moonAt, sunHeight } from './model.js';
import { skies, pill } from './skies.js';
import { VIEW, skyline } from './skyline.js';
import { because, atOnce, whyNot, uvBand, sunNext, outing, rainWords, BRIEFLY } from './words.js';
import { why, others, flats, tideAt } from './why.js';
import { spread, kindOf, CRAFTS } from './rules.js';
import { NAMES, heading } from './shore.js';
import { ratedAt, tops, finest, topPick, through, land, goes as on, its, lost } from './ahead.js';
import { PATH, FACTS, ABOUT } from './places.js';
import { mapped, spots, listen } from './spots.js';
import * as rigs from './sailcard.js';
import { MANY, stars, star, bars } from './stars.js';
import { seaside } from './map.js';
import { LEVELS } from './levels.js';
import { beachcard } from './beachcard.js';
import { tideGraph, daySwitch } from './tidecard.js';
import { board } from './board.js';
import { timesOn, bankOn } from './names.js';
import { weatherIcon, dayIcon, outside, skyName, sockIcon, tideIcon, waveIcon, thermoIcon, uvIcon, dropIcon, horizonIcon, glowIcon, controlIcon, play } from './weather-icons.js';
import { activityIcon } from './action.js';
import './moves.js'; // the shore's icons
import { canCloud } from './clouds.js';
import { loadRadar, radar, view } from './radar.js';
import { expect, HERE } from './rain.js';
import { asking, ask, sendOn, typing } from './feedback.js';
import { CAN } from './nudge.js';
import { scale, wardrobe, SUNSCREEN, sunny } from './sunwear.js';
import * as phone from './phone.js';
import { OPTION, locate, locating, closest, closer, away, distance, nearFirst } from './here.js';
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
// Any activity or beach can be switched off. The browser keeps the list of what's off, so anything new starts on. The sandbank was an activity once: if it was off then, the beach is off now.
const off = new Set(); try { JSON.parse(store.get('off', '[]')).forEach(k => off.add(k)); } catch { /* unreadable */ }
if (off.delete('bank')) off.add(BANK);
const isOn = b => !off.has(b.name);
// And Sail covers whichever of these you have. It's the sailboat until you say so.
let crafts = CRAFTS.slice(0, 1); try { const kept = JSON.parse(store.get('craft', '[]')), list = CRAFTS.filter(k => kept.includes(k)); if (list.length) crafts = list; } catch { /* unreadable */ }

/* ---------- Feeds ---------- */
const data = { mouth: SEEN }, status = {};
const SOURCES = { // name, how to load it, and minutes between checks
  airport: ['Airport weather', loadAirport, 10],
  cape: ['Cape Moreton wind', loadCape, 4], // it only asks once an hour's reading is due
  buoy: ['Caloundra wave buoy', loadBuoy, 10],
  gauge: ['Golden Beach tide gauge', loadGauge, 10],
  wind: ['Wind forecast', loadWind, 30],
  weather: ['Weather forecast', loadWeather, 30],
  rain: ['Rain forecast', loadRain, 30],
  far: ['Cloud further out', loadFar, 60], // for sunrises, sunsets and big moonrises
  sea: ['Wave forecast', loadSea, 60],
  month: ['Airport history', loadMonth, 24 * 60],
  tide: ['Tide predictions', loadTide, 12 * 60],
  radar: ['Rain radar', loadRadar, 5],
  coast: ['Wind up the coast', loadCoast, 60], // for the map's outer levels
  mouth: ['Currimundi Lake’s mouth', loadMouth, 6 * 60], // open or closed, from space. The satellites' pictures come out once a day at most
};
// The last good copy of each feed stays in the browser, so a reload during an
// outage still has something to show. Copies over a day old, or from a page that kept them differently, are ignored.
const KEEP = ['airport', 'cape', 'buoy', 'gauge', 'wind', 'weather', 'rain', 'far', 'sea', 'month', 'coast', 'mouth'], COPY = 2;
const LASTS = { month: 7 * DAY, mouth: 400 * DAY }; // the airport's history hardly ages, and the last clear look at the lake is the best there is until the next
// Takes the saved copy if it's newer than what's here.
function takeSaved(k) {
  try {
    const { v, at, value } = JSON.parse(store.get(`wally-${k}`, 'null')) ?? {};
    if (v === COPY && now() - at < (LASTS[k] ?? DAY) && at > (status[k]?.at ?? 0)) { data[k] = value; status[k] = { at }; return true; }
  } catch { /* unreadable copy */ }
}
KEEP.forEach(takeSaved);
// Two displays or windows share each reading: one asks while the other waits, then takes its copy.
// The airport's service also refuses a second request within two seconds, so its two feeds take turns.
async function alone(k, job) {
  const name = k === 'month' ? 'airport' : k; let mine = false;
  const go = async () => {
    mine = true; let wrong;
    try { await job(); soon(); } catch (e) { wrong = e; }
    if (!wrong || wrong.wait) await new Promise(done => setTimeout(done, name === 'airport' ? 2500 : 200)); // answered, so leave a gap
    if (wrong) throw wrong;
  };
  try { await navigator.locks.request(`wally-${name}`, { signal: AbortSignal.timeout(20000) }, go); }
  catch (e) { if (mine) throw e; await job(); } // no turns in this browser, or the other window has hung
}
const busy = new Set();
const inUse = k => k === 'coast' ? map.level() > 1 : k !== 'mouth' || !!self.DecompressionStream && BEACHES.some(b => b.lake && isOn(b));
const quick = (_, k) => k !== 'mouth'; // every feed but the big slow one that hardly ever changes: nobody should wait for that
const isDue = (s, k) => s.error ? now() >= s.next : now() - (s.at ?? 0) >= SOURCES[k][2] * 60 - 5;
async function refresh(which = isDue) {
  const due = Object.entries(SOURCES).filter(([k]) => inUse(k) && !busy.has(k) && which(status[k] ?? {}, k));
  await Promise.all(due.map(async ([k, [, load]]) => {
    busy.add(k);
    try {
      await alone(k, async () => {
        if (KEEP.includes(k) && takeSaved(k)) return;
        data[k] = await load(data[k]);
        status[k] = { at: now() }; if (k === 'radar') rainy.fresh();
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
const zoomed = v => Math.min(Math.max(Math.round(+v) || 0, 0), LEVELS.length - 1); // the map opens on the level this device left it at, or the closest
let m = null, cursor = null, day = 0; // the day on show: 0 today, 1 tomorrow
function think() {
  const o = outlook(data, now(), BEACHES.filter(isOn), off, crafts); if (cursor < o.days[day].start) cursor = null; // midnight has just taken it off the graph
  const r = data.radar, e = r && expect(r, HERE, Math.max(o.now - r.t, 0) / 60);
  return { ...o, day, cursor, skies: [0, 1].map(i => skies(o, i)), wet: { here: e?.here, near: e?.later ?? e?.near, ...rainWords(e, r?.t, o.now) } };
}
// Leaves things be when nothing changed, so icons keep moving smoothly.
const put = (e, html) => { if (e.was !== html) e.innerHTML = e.was = html; }, fill = (id, html) => put($(id), html);
// A button's picture, and its name for the tooltip and screen readers.
const face = (id, html, name) => { const b = $(id); if (b.title !== name) { b.innerHTML = html; b.title = name; b.setAttribute('aria-label', name); } };

/* ---------- Left: now, or whichever hour you point at ---------- */
const map = seaside($('map'), when => { $('clouds').querySelector('b').textContent = when; }, zoomed(store.get('zoom', 0)), (n, chosen) => { if (chosen) store.set('zoom', n); zoomer(n); if (n > 1) refresh(); }), chart = board($('board'), look, turn);
const WAIT = '<span class="wait">Loading</span>', coming = (...ks) => ks.some(k => !data[k] && !status[k]?.error); // still on its way, which isn't the same as not available
// The weather and the sea in four, now or at a picked hour: each one's name, its picture, how much, a word for how that is, and the rest, which is for the card (`full`).
function four(at, full) {
  const t = at ?? m.now, r = reading(m, at), { h, wave, temp } = r, none = (...ks) => coming(...ks) ? WAIT : 'Not available';
  const next = m.tide?.turns.find(e => e.t > t), near = (m.tide?.turns ?? []).filter(e => Math.abs(e.t - t) < 14 * HOUR).map(e => e.h), lo = Math.min(...near, r.tide ?? 9), hi = Math.max(...near, r.tide ?? 0);
  const sst = data.buoy?.findLast(o => o.sst != null)?.sst, uv = h.uv == null ? null : Math.max(0, Math.round(h.uv)), band = uv == null ? { key: 'none' } : uvBand(uv), then = full && sunNext(t, m.f.at);
  return [
    ['Temperature', thermoIcon(temp), temp == null ? '–' : `${num(temp)}°`, '', temp == null ? none('weather', 'airport') : `Feels like ${num(r.feels ?? temp)}°`, r.humidity == null ? '' : `Humidity ${num(r.humidity)}%`],
    ['UV', full ? uvIcon(band.key, h.uv) : badge(band.key), uv ?? '–', band.name?.toLowerCase(), band.name ?? none('weather'), then ? `${then.name} from ${at12(then.t)}` : '', uv == null ? '' : scale(uv) + (wardrobe(band.key) && wardrobe(band.key) + SUNSCREEN)], // the number on the page, and what it means in the card
    ['Tide', tideIcon(r.tide == null ? .5 : (r.tide - lo) / (hi - lo || 1), next?.high), r.tide == null ? '–' : `${num(r.tide, 1)}<small>m</small>`, next && (next.high ? 'rising' : 'falling'), next ? `${next.high ? 'Rising' : 'Falling'} to ${num(next.h, 1)} m` : none('tide'), next ? `${next.high ? 'High' : 'Low'} at ${at12(next.t)}` : '', `<div id="card-day">${daySwitch.html}</div><div id="card-tide"></div>`],
    ['Waves', waveIcon(wave), wave ? `${num(wave.h, 1)}<small>m</small>` : '–', '', wave ? [wave.period != null && `${num(wave.period)} seconds`, compass(wave.dir)].filter(Boolean).join(', ') : none('sea', 'buoy'), wave ? [`Biggest ${num(wave.top, 1)} m`, at == null && sst != null && `water ${num(sst)}°`].filter(Boolean).join(', ') : ''],
  ];
}
const dated = t => `${midnight(t) === m.t0 ? 'Today' : t >= m.t0 + 2 * DAY ? weekday(t) : 'Tomorrow'}, ${t < now() ? 'earlier' : 'forecast'}`; // a picked hour's day
function drawNow() {
  const live = cursor == null, t = cursor ?? m.now, r = reading(m, cursor), { h, wind, wave } = r;
  $('time').textContent = live ? clock(t) : at12(t);
  $('date').textContent = phone.said() || (live ? fullDate(t) : dated(t));
  const wet = live && m.wet.short, code = wet && m.wet.here && !(h.code >= 51) ? 61 : h.code; // what the radar sees comes before the forecast
  $('sky-now').innerHTML = code == null ? '' : weatherIcon(code, sunHeight(t) > -1, '', outside(t, { ...h, ...wind })) + `<span${wet ? ' class="wet"' : ''}>${wet || skyName(code)}</span>`;
  fill('stats', `<span class="unseen">Weather and sea. </span>${four(cursor).map(([name, icon, value, how]) => `<span>${icon}<b><span class="unseen">${name} </span>${value}<span class="unseen">${how ? `, ${how}` : ''}. </span></b></span>`).join('')}<i>${controlIcon('next')}</i>`);
  // The sun and moon, with golden hour, as photographers' apps show it: the one that's on or the next one, with a countdown and how good it should be. A big moonrise gets a turn. Press it for the whole story.
  const g = live && day ? [-2, 2].map(h => pill(m, m.days[1].rise + h * HOUR)).reduce((a, b) => MANY[b.rating] > MANY[a.rating] ? b : a) : pill(m, t); // for tomorrow, it's the better of the two ends of the day
  $('gold').className = `slim gold${g.lit ? ` lit ${g.lit}` : ''}${live && !day && g.from - t < 2 * HOUR ? ' soon' : ''}`; Object.assign($('gold').dataset, { sky: g.key, day: g.day });
  fill('glow', g.key === 'moonrise' ? horizonIcon(g.key, .5, '-gold', { at: g.from, rating: g.rating }) : glowIcon(g.name.split(' ')[0], g.rating)); // on its own, so the countdown doesn't restart its shimmer every minute
  fill('glow-when', `<b>Sun and moon</b><span>${g.name} ${g.when.replace('Until', 'until')}</span>`); fill('glow-wait', `<b>${g.wait}</b><span>${g.rating ? `<small class="unseen">${g.key[0].toUpperCase()}${g.key.slice(1)} </small>${stars(g.rating)}` : g.line}</span>`);
  const best = day && live, { lake, bank: up, walk } = best ? timesOn(m.days[1], m.f.at) : h, bank = best ? bankOn(m, up, undefined, 1) : bankOn(m, up, cursor); // tomorrow's pins go with tomorrow's tides
  drawGlance();
  phone.now({ wind, gust: r.gust, change: live && m.change, waiting: coming('wind', 'airport'), cape: data.cape });
  map.draw({ now: m.now, path: side() === 'shore' && ['stroll', 'run', 'bike'].some(goes) && PATH, beaches: m.beaches, change: live && m.change, wind, waiting: coming('wind', 'airport'), waves: wave, lake, bank, walk: m.acts.includes('walk') ? walk : null, coast: name => upCoast(data.coast, name, t, wind), north: upNorth(data.coast, t, wind), later: live && !!(day || ratedAt(m).dark), pins: drawRates().filter(p => !p.none && p.rating !== 'Poor') }); // pins mark where it's worth going
}
let looking, behind, soonest;
const aimed = document.documentElement.classList;
// While it's `moving` the graph looks after its own line, and the rest of the page catches up. With only the stars in sight above the graphs, as on a phone, just those keep up and the rest waits for a pause.
function look(t, moving) {
  if (!m) return; aimed.toggle('aimed', t != null || !!moving && aimed.contains('aimed')); // the stars for the hour stay up while a finger crosses now
  const fresh = t !== cursor; if (fresh) { cursor = m.cursor = t; if (t != null) phone.feel('tick'); }
  if (!moving) {
    if (!fresh && !behind) return; clearTimeout(behind); behind = null;
    looking ??= requestAnimationFrame(() => { looking = null; chart.hold(drawNow); chart.mark(cursor); });
  } else if (fresh && !looking) {
    const few = phone.tabbed() || aimed.contains('past'); if (few) { clearTimeout(behind); behind = null; soonest ??= setTimeout(() => { soonest = null; drawGlance(); }, 90); }
    behind ??= setTimeout(() => { behind = null; chart.hold(drawNow); }, few ? 300 : 110);
  }
}

/* ---------- Top right: the day, how each activity rates, and a card for the other day ---------- */
const badge = key => `<span class="uv uv-${key}" aria-hidden="true">UV</span>`;
const fact = (icon, text, name) => `<li title="${name}">${icon}<span class="unseen">${name}: </span>${text}</li>`;
const when = p => p.all ? 'All day' : p.from <= m.now ? `Now to ${at12(p.to)}` : span(p.from, p.to);
// Two sets, and the switch beside "Right now" picks which. The shore's own six have their own rules: see shore.js.
const SETS = { water: ['surf', 'swim', 'paddle', 'sail', 'boat'], shore: ['fish', 'stroll', 'run', 'bike', 'play', 'walk', 'pool'] }, nameOf = a => NAMES[a] ?? outing({ activity: a })[0], called = p => BRIEFLY[p.activity] ?? NAMES[p.activity] ?? outing(p)[0]; // "Sail", and "Kite" if that's the one to take
const goes = a => on(m, a), up = k => SETS[k].filter(goes); // the ones that are on
let set = store.get('set', 'water');
const side = () => { const [k, other] = set === 'shore' ? ['shore', 'water'] : ['water', 'shore']; return up(k).length || !up(other).length ? k : other; }, acts = () => up(side()); // with a whole set off, it's always the other
const disc = rated => `disc ${rated === 'poor' ? 'none' : rated}`, placed = p => p.where != null ? [p.what, p.link, p.where] : outing(p);
const late = a => land(a) ? coming('wind', 'weather') : coming('wind'); // is what it's rated on still on its way?
// How each activity rates at a moment: the one you point at, or now. After dark that's the next sunrise.
function ratings(t = cursor) {
  const r = ratedAt(m, t);
  return { ...r, all: closest(m, r, t), title: t != null ? `At ${at12(r.at)}` : r.dark ? `At sunrise<span>, ${at12(r.at)}</span>` : 'Right now' };
}
const row = (a, p) => `<li><span class="disc">${activityIcon(kindOf(p))}</span><b class="name"><span class="do"></span> <span class="at"><i></i> <span class="full"></span><span class="brief"></span></span></b><span class="why"></span><span class="few"></span><b class="when"></b><b class="tag"></b><button class="open" type="button" data-do="${a}"><span class="unseen">More about ${BRIEFLY[a] ? nameOf(a) : called(p)}</span></button></li>`;
// The switch for a list. When nothing in it is great but something in the other one is, the other one gets a star. The pool's great most afternoons, so it doesn't count.
function swaps(list, all) {
  const box = list.parentElement.querySelector('.sets'), it = side(), great = k => up(k).some(a => a !== 'pool' && its(all, a).rating === 'Great'); box.hidden = !up('water').length || !up('shore').length;
  for (const b of box.children) { const k = b.dataset.set; b.setAttribute('aria-pressed', k === it); put(b, `${k[0].toUpperCase()}${k.slice(1)}${k !== it && great(k) && !great(it) ? star(', something’s great') : ''}`); }
}
// Tomorrow shows each at its best until you point at an hour. On a phone the stars at the top have the hour, so it stays at its best there, and today it would only say them `again`.
function drawRates() {
  const hour = cursor != null && !phone.tabbed(), best = day && (!hour || $('glance').offsetWidth > 0), then = best && !hour || ratings();
  const { day: on, all, title } = best ? { all: [...m.plans[1], ...tops(m, 1)], title: 'Best times<span> tomorrow</span>' } : then, list = acts(), rows = list.map(k => its(all, k));
  $('rates').className = best && list.length ? 'best' : ''; $('rates').parentElement.classList.toggle('again', !best && !!list.length);
  swaps($('rates'), all);
  fill('rates', rows.map((p, i) => row(list[i], p)).join('') || '<li class="empty">Every activity is off.<button type="button" data-do="likes">Choose some</button></li>');
  fill('moment', list.length ? title : '');
  rows.forEach((p, i) => {
    const li = $('rates').children[i], part = c => li.querySelector(c), none = lost(p), rated = none ? 'none' : p.rating.toLowerCase(), [what, link, where] = placed(p), wait = none && late(list[i]);
    const say = few => none ? wait ? 'Loading' : few ? 'Not available' : 'No forecast right now' : p.say ? few ? p.few : p.say : !best ? atOnce(p, on, m.tide?.turns, few) : p.none ? whyNot(p, null, few) : because(p, m.tide?.turns);
    li.className = wait ? 'none waiting' : rated; li.firstChild.className = disc(rated);
    put(part('.do'), BRIEFLY[list[i]] ? `<span class="whole">${what}</span><span class="brief">${BRIEFLY[list[i]]}</span>` : what); put(part('.at i'), link); put(part('.at .full'), where); put(part('.at .brief'), p.brief ?? where); put(part('.tag'), none ? '' : stars(p.rating)); put(part('.when'), best && !p.none ? when(p) : '');
    put(part('.why'), say()); put(part('.few'), say(true));
  });
  if (best && !hour) return rows;
  const pins = best ? list.map(k => its(then.all, k)) : rows; return list.includes('walk') ? pins : [...pins, ...then.all.filter(p => p.activity === 'walk')]; // the map shows today's dog walk with either set
}
// The same at the top of a phone, in one row: each activity and its stars.
function drawGlance() {
  const list = acts(); $('glance').parentElement.hidden = !list.length;
  if (!$('glance').offsetWidth) return;
  const { all, title } = ratings(); swaps($('glance'), all);
  fill('glance', list.map(a => { const p = its(all, a); return `<li><button type="button" data-do="${a}"><span class="disc">${activityIcon(kindOf(p))}</span><b>${called(p).split(' ')[0]}</b><span class="word"></span></button></li>`; }).join(''));
  fill('glance-when', title);
  list.forEach((a, i) => {
    const p = its(all, a), li = $('glance').children[i], none = lost(p), rated = none ? 'none' : p.rating.toLowerCase(), wait = none && late(a);
    li.className = wait ? 'none waiting' : rated; li.querySelector('.disc').className = disc(rated); put(li.querySelector('.word'), none ? wait ? 'Loading' : '–' : stars(p.rating));
  });
  if (cursor == null && !aimed.contains('aimed')) return; // the copy that comes down over the graphs keeps its hour while it goes away again
  const [name, row] = $('pin').children; put(name, title); put(row, $('glance').innerHTML.replaceAll('<button', '<button tabindex="-1"'));
}
new IntersectionObserver(l => { const e = l.at(-1); document.documentElement.classList.toggle('past', !e.isIntersecting && e.boundingClientRect.top < 0); }).observe($('glance').parentElement); // that only happens once the row itself is out of sight
const dayName = i => i ? 'Tomorrow' : 'Today', gust = d => `${speed(d.peak.speed)} ${unit()} ${compass(d.peak.dir)}, ${at12(d.peak.t)}`;
function drawDay() {
  const d = m.days[day], w = d.words;
  fill('about', `${w.code == null ? '' : dayIcon(d, m.f.hours, m.now)}
      <h2 id="day-name">${dayName(day)}<span>${phone.tabbed() && phone.said() || weekday(d.start + HOUR)}</span></h2>
      ${w.max == null ? '' : `<p class="temps"><b>${num(w.max)}°</b><span>${num(w.min)}°</span></p>`}
      <p class="words">${w.sky?.replace('. ', '. <br>') ?? (coming('weather') ? WAIT : 'Weather not available right now.')}</p>
      <ul class="facts">${w.rain == null ? '' : fact(dropIcon(w.rain), `${Math.round(w.rain * 20) * 5}%`, w.late ? 'Chance of rain tonight' : 'Chance of rain, daytime')}${d.peak ? fact(sockIcon(d.peak.speed, d.peak), gust(d), `Strongest wind, ${d.peak.seen ? 'so far' : 'forecast'}`) : ''}${w.uv == null ? '' : fact(badge(uvBand(w.uv).key), `${num(w.uv)}`, `Highest UV, ${uvBand(w.uv).name.toLowerCase()}`)}${d.wave == null ? '' : fact(waveIcon({ h: d.wave, period: m.f.at(d.start + 12 * HOUR)?.period }), `${num(d.wave, 1)} m`, 'Waves, on average by day')}</ul>`);
  // The other day, small: press it to swap.
  const i = 1 - day, o = m.days[i], v = o.words, best = topPick(m, i), done = m.plans[i].some(p => p.over), some = m.plans[i].some(p => p.steps.length);
  $('other').className = `other${i ? '' : ' back'}`;
  fill('other', `<span class="head">${i ? '' : controlIcon('back')}<b class="title"><span class="unseen">Show </span>${dayName(i)}</b>${i ? controlIcon('next') : ''}</span>
    ${v.code == null ? '' : `${dayIcon(o, m.f.hours, m.now)}<span class="temps"><b>${num(v.max)}°</b> <span>${num(v.min)}°</span></span>`}
    ${o.peak ? `<span class="sock">${sockIcon(o.peak.speed, o.peak)}</span><span class="blow"><span class="unseen">Strongest wind </span>${gust(o)}</span>` : ''}
    ${!m.acts.length ? '' : best ? `<span class="disc ${best.rating.toLowerCase()}">${activityIcon(kindOf(best))}</span><span class="best"><b>${called(best)} ${stars(best.rating)}</b> <span>${when(best)}</span></span>` : `<span class="best none">${done ? 'All done for today' : some ? 'Nothing worth the trip' : coming('wind') ? WAIT : 'No forecast yet'}</span>`}`);
}
// Swap days: press the card, slide the chart sideways, or walk along it with the arrow keys.
function turn(n) {
  if (n === day || !m) return;
  day = m.day = n; if (cursor != null && cursor >= m.days[1].start !== !!n) { cursor = m.cursor = null; aimed.remove('aimed'); } // an hour of the day that's gone
  $('day').className = `day ${n ? 'from-right' : 'from-left'}`;
  drawDay(); drawNow(); drawTable();
}
const slide = n => $('board').hidden ? turn(n) : chart.slide(n), go = n => phone.tabbed() ? phone.show(n ? 'tomorrow' : 'today') : slide(n);

/* ---------- Table, footer, theme ---------- */
const blew = o => o ? `${speed(o.speed)} ${unit()} ${o.speed ? compass(o.dir) || 'shifting' : ''}` : '';
function drawTable() {
  if ($('hours').hidden) return;
  const tidal = [['lake', 'Lake fills', m.acts.includes('swim') && m.beaches.some(b => b.lake)], ['bank', BANK, m.beaches.some(b => b.bank)], ['walk', 'Dog walk', m.acts.includes('walk')]].filter(([, , on]) => on);
  $('hours').innerHTML = `<table><thead><tr>${['Time', 'Sky', 'Temp', 'UV', 'Rain', 'Wind forecast', 'Gusts', 'Wind so far', 'Airport', 'Cape Moreton', 'Tide', ...tidal.length ? ['At this tide'] : [], 'Wave forecast', 'Biggest', 'Chop', 'Waves measured'].map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${
    m.f.hours.filter(h => h.t >= m.days[day].start && h.t < m.days[day].start + DAY).map(h => {
      const o = h.t <= m.now && nearest(m.here, h.t, 1200), b = h.t <= m.now && nearest(data.buoy, h.t, HOUR / 2), v = m.tide?.level(h.t), suits = tidal.filter(([k]) => m.tide?.[k].at(h.t)?.on).map(([, name]) => name).join(', ');
      return `<tr${h.t === Math.floor(m.now / HOUR) * HOUR ? ' class="at-now"' : ''}><th scope="row">${shortDay(h.t)} ${at12(h.t)}</th><td>${h.code == null ? '–' : skyName(h.code)}</td><td>${h.temp == null ? '–' : `${num(h.temp)}°`}</td><td>${h.uv == null ? '–' : num(h.uv)}</td><td>${h.rain == null ? '–' : `${Math.round(h.rain * 20) * 5}%`}</td><td>${h.speed == null ? '–' : `${speed(h.speed)} ${unit()} ${compass(h.dir)}`}</td><td>${h.gust == null ? '–' : speed(h.gust)}</td><td>${blew(o)}</td><td>${blew(o && o.air)}</td><td>${blew(h.t <= m.now && nearest(data.cape, h.t, 600))}</td><td>${v == null ? '–' : `${num(v, 1)} m`}</td>${tidal.length ? `<td>${suits}</td>` : ''}<td>${h.wave == null ? '–' : `${num(h.wave, 1)} m, ${num(h.period)} s ${compass(h.waveDir)}`}</td><td>${h.top == null ? '–' : `${num(h.top, 1)} m`}</td><td>${h.chop == null ? '–' : `${num(h.chop, 1)} m`}</td><td>${b ? `${num(b.h, 1)} m, ${num(b.period)} s ${compass(b.dir)}` : ''}</td></tr>`;
    }).join('')}</tbody></table>`;
}
let says = '', tuned = false; // the footer's line, which the card of sources says too, and whether both stations have helped with the wind
function drawSources() {
  // One failed try isn't news while what's showing is fresh: the next is minutes away. The airport's history only fine-tunes the wind, and an old copy will do.
  const extra = s => /month|radar|cape|far|coast/.test(s.k), stale = s => s.at && now() - s.at > 2 * HOUR && s.k !== 'tide' && !extra(s); // the page is whole without the extras, and the tide's tables last all year
  const all = Object.entries(SOURCES).filter(([k]) => inUse(k) && k !== 'mouth').map(([k, [name]]) => ({ k, name, ...status[k] })), quiet = s => s.why !== 'no internet' && (s.k === 'far' || (s.k === 'month' ? s.at || s.fails === 1 : s.at && s.fails === 1 && !stale(s))); // the sunset's own card says when it hasn't heard about the cloud further out
  const failed = all.filter(s => s.error && !quiet(s)), from = Math.min(...all.filter(s => s.at && !extra(s) && (failed.includes(s) || stale(s))).map(s => s.at)); // or old and still on its way, just after you open it
  const old = from < Infinity ? `Data from ${from < m.t0 ? 'yesterday, ' : ''}${clock(from)}` : ''; put($('stale'), old); phone.note(old); // on a phone these lines are a long way down, so the top says it too
  tuned = false; says = failed.length ? [...new Set(failed.map(s => s.why))].map(why => {
    const l = failed.filter(s => s.why === why), old = l.filter(s => !extra(s)).map(s => s.at).filter(Boolean);
    return `<span class="fail">${why === 'no internet' ? 'No internet' : `${l.map((s, i) => i ? s.name.replace(/^(Airport|Wind|Weather|Rain|Wave|Tide)/, c => c.toLowerCase()) : s.name).join(', ')}: ${why}`}${old.length ? `, showing data from ${clock(Math.min(...old))}` : ''}. Next try ${clock(Math.min(...l.map(s => s.next)))}.</span>`;
  }).join(' ') : all.some(s => !s.at && !(s.error && quiet(s))) ? 'Loading' : old ? `Updating. ${old}.` : (tuned = m.f.tuned, `Updated ${clock(Math.max(...all.map(s => s.at ?? 0)))}.`);
  put($('sources'), says);
  const year = new Date(data.mouth.seen * 1000).getFullYear(); put($('years'), year > 2026 ? `2026–${year % 100}` : '2026'); // the map's satellite picture, and the newest look at the lake
}
function drawTheme() {
  const pick = store.get('theme', 'auto'), night = sunHeight(now()) < -2;
  document.documentElement.dataset.theme = pick === 'auto' ? night ? 'dark' : 'light' : pick;
  document.querySelector('[name=theme-color]').content = `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--deep')})`; // the browser's own bars match the top of the page
  map.tint(); phone.dress();
}
function draw() {
  drawTheme();
  m = think();
  map.know({ water: data.buoy?.findLast(o => o.sst != null)?.sst, air: reading(m, null).temp });
  $('day').className = 'day'; // it only slides in when the day changes
  chart.hold(() => { drawDay(); drawNow(); drawSources(); drawTable(); }, .5); tell(); // if you're down at the graphs, new words above don't move them
  if ($('hours').hidden) chart.draw(m);
  nudge();
}

/* ---------- An activity's card ---------- */
const southerly = c => `${c.cape ? `It reached Cape Moreton at ${at12(c.cape.t)}, ${speed(c.cape.speed)} ${unit()}. ` : ''}Likely here by ${at12(c.by)}${c.speed == null ? '' : `, about ${speed(c.speed)} ${unit()}`}.`;
// The list rates the moment. Press one for its best times today and tomorrow.
let shown = null, picked = null, graphed = 0; // `graphed` is the day on its graph: 0 today, 1 tomorrow. `picked` is the hour the weather and sea's card is on, or null for now
// Surfing also says why it's that beach, and how the others are going: all of them for right now, and the next best for a `session`. Paddling says where else is good right now.
const going = list => list.length ? `<ul class="others" aria-label="Other beaches">${nearFirst(list).map(o => `<li><p><b>${o.name}</b>${distance(o.names)} <span>${o.reason}</span></p>${stars(o.rating)}</li>`).join('')}</ul>` : '';
function surfing(s, session) {
  if (s.activity === 'paddle' && !session && !s.none && s.rating !== 'Poor' && s.steps?.length) { const all = spread('paddle', s.steps, m.beaches); return ['', going(flats([all.find(q => q.beach === s.beach), ...all.filter(q => q.beach !== s.beach)], s.steps))]; }
  if (s.activity !== 'surf' || s.none || s.rating === 'Poor' || !s.steps?.length) return ['', ''];
  const all = spread('surf', s.steps, m.beaches), by = [all.find(q => q.beach === s.beach), ...all.filter(q => q.beach !== s.beach)], say = why(by, s.steps, session), went = others(by, s.steps);
  return [say && `<span class="why">${say}</span>`, going(session ? went.filter(o => o.rating !== 'Poor').slice(0, 1) : went)];
}
function story(a) {
  const { day: on, all, title } = ratings(null), p = its(all, a), turns = m.tide?.turns, own = land(a) || a === 'walk', roams = land(a) || /surf|swim|paddle/.test(a), [what, link, where] = placed(p), wait = lost(p) && late(a);
  const spot = s => land(a) ? s.where : roams ? s.beach?.name ?? '' : ''; // where changes through the day, so each line says it
  const best = i => {
    const s = closer(m, finest(m, a, i)); if (!s || own && lost(s)) return ['', '', own && (i || lost(p)) ? 'No forecast right now' : 'No more good times today'];
    if (s.none) return [lost(s) ? '' : 'Poor', '', s.say ?? whyNot(s)];
    const [time, place] = [s.now ? 'Now' : when(s), spot(s)];
    const [say, rest] = s.now || s.from <= m.now ? ['', ''] : surfing(s, true); // if it's on now, that's all been said
    return [s.rating, place ? `${time}${own ? ',' : ' at'} ${place}${away(s)}` : time, say + (s.say ?? (s.now ? atOnce(s, on, turns) : because(s, turns))), rest];
  };
  const right = () => { // and right now, or at sunrise once it's dark
    if (lost(p)) return ['', spot(p), 'No forecast right now'];
    const [say, rest] = surfing(p), tide = say && tideAt(m.tide?.ocean, p.steps[0].t);
    return [p.rating, spot(p) && spot(p) + away(p), say + (p.say ?? atOnce(p, on, turns)) + (tide && `. ${tide}`), rest];
  };
  const day = i => wait ? '' : bars(through(m, i).map(s => ({ t: s.t, rating: its(s.all, a).rating })), i ? 0 : m.now, at12);
  const rows = [...a !== 'pool' && m.change ? [['Southerly coming', '', '', southerly(m.change)]] : [], [title, ...right()], ...m.now < m.days[0].set ? [['Best today', ...best(0), day(0)]] : [], ['Best tomorrow', ...best(1), day(1)]];
  return { p, what, where: ABOUT[a] ?? (roams ? '' : `${link} ${where}`.trim()), rated: lost(p) ? 'none' : p.rating.toLowerCase(), rows: rows.map(([when, rating, first, then, ...more]) => `<li class="${rating.toLowerCase() || 'none'}"><h3>${when}</h3><p>${wait ? WAIT : `${first ? `<b>${first}</b>` : ''}${then}`}</p><b class="tag">${stars(rating)}</b>${more.join('')}</li>`).join('') };
}
// What the page says for an activity at one moment, 0 being now. It goes with someone's answer, so a change to the rules can be tried on it.
function facts(a, t) {
  const r = reading(m, t || null), p = its(ratings(t || null).all, a), { wind, wave, h } = r;
  return { at: Math.round(t || m.now), where: p && `${placed(p)[2]}${p.beach?.craft ? `, by ${p.beach.craft}` : ''}`, rate: p && !lost(p) ? p.rating : null, said: { wind: wind?.speed, gust: r.gust, dir: wind?.dir, wave: wave?.h, period: wave?.period, tide: r.tide, temp: r.temp, feels: r.feels, uv: h.uv, rain: h.rain == null ? null : h.rain * 100, shade: h.pool.share * 100 } };
}
function moments() { // now, by day, and each hour back to first light
  const { first, set } = m.days[0], list = m.now >= first && m.now <= set ? [[0, 'Right now']] : [];
  for (let t = Math.floor((Math.min(m.now, set) - 1200) / HOUR) * HOUR; t >= first; t -= HOUR) list.push([t, at12(t)]);
  return list;
}
// What's worth knowing about one, under its times.
const known = (a, p) => [sunny(a, ratings(null).at, m.f.at), ...FACTS[a]?.(p.steps?.[0], p) ?? []].filter(Boolean).map(({ part, head, text, link, warn }) => `<li${warn ? ' class="warn"' : ''}><h3>${part}</h3><p><b>${head}</b>${text}${link ? ` <a href="${link[1]}" target="_blank" rel="noopener">${link[0]}</a>` : ''}</p></li>`).join('');
// Every switch: what you do, then where, north to south.
const flick = (k, name, icon = '') => `<label class="flick">${icon}<span><b>${name}</b><small></small></span><input type="checkbox" role="switch" name="${k}"${off.has(k) ? '' : ' checked'}></label>`;
const switches = () => `<div class="flicks">${Object.entries({ Water: SETS.water, Shore: SETS.shore }).map(([name, list]) => `<fieldset><legend>${name}</legend>${list.map(a => flick(a, nameOf(a), `<span class="disc">${activityIcon(a)}</span>`) + (a === 'sail' ? rigs.picker(crafts, CRAFTS) : '')).join('')}</fieldset>`).join('')}
    <fieldset class="places"><legend>Beaches</legend>${BEACHES.map(b => flick(b.name, b.name)).join('')}</fieldset></div><button id="all-on" class="big" type="button">Switch everything on</button>`;
const RISES = { gold: ['Sunset', 'sunset'], moon: ['Big moonrise', 'moonrise'] }, pic = a => `<span class="disc">${RISES[a] ? horizonIcon(RISES[a][1], .5, '-card') : activityIcon(a === 'sail' ? crafts[0] : a)}</span>`;
const bells = () => `<div class="flicks bells">${phone.barred}${phone.dawn()}<fieldset><legend>An hour ahead, or the evening before</legend>${[...CAN.filter(a => m.acts.includes(a)), ...Object.keys(RISES)].map(a => phone.bell(a, RISES[a]?.[0] ?? (a === 'sail' && !crafts[1] ? called({ activity: a, craft: crafts[0] }) : nameOf(a)), pic(a))).join('')}</fieldset></div>`;
const nudge = () => { const made = ['wind', 'weather', 'sea'].map(k => status[k]?.at).filter(Boolean); if (m) phone.nudge(m, made.length && Math.min(...made), () => after(`${made} ${[...off]} ${crafts} ${m.days[1].start}`)); }; // in the iPhone app, a word ahead of time
let later = {}; const after = key => (later.key === key ? later : later = { key, o: outlook(data, m.now + DAY, BEACHES.filter(isOn), off, crafts) }).o; // the same a day on, kept until there's a new forecast or something's switched
function flip() { // after any change
  store.set('off', JSON.stringify([...off])); store.set('craft', JSON.stringify(crafts)); phone.feel('tap'); draw();
}
$('card').addEventListener('change', ({ target }) => {
  const { name, value, checked } = target; if (shown !== 'likes') return;
  if (name !== 'craft') off[checked ? 'delete' : 'add'](name);
  else if (crafts.length > 1 || checked) crafts = CRAFTS.filter(k => k === value ? checked : crafts.includes(k));
  else { const sail = $('card').querySelector('input[name="sail"]'); off.add('sail'); sail.checked = false; target.checked = true; sail.focus(); } // with nothing to sail there's no Sail. It's ticked again for when you switch that back on
  flip();
});
$('card').addEventListener('click', ({ target }) => { if (target.id === 'all-on') { off.clear(); for (const i of $('card').querySelectorAll('.flick input')) i.checked = true; flip(); $('card').querySelector('input').focus(); } });
function tell() { // again whenever something changes
  if (shown === 'likes') {
    $('all-on').hidden = !off.size;
    for (const i of $('card').querySelectorAll('.flick:has(.disc) input')) put(i.parentElement.querySelector('small'), i.checked && !goes(i.name) ? 'Its beaches are off' : '');
  }
  if (shown === 'radar') { put($('card-name').querySelector('span'), radarSays()); rainy.tell(); }
  if (shown === 'sky') return drawSky();
  if (shown === 'beach') return beach.tell(m, ratings(null).title);
  if (shown === 'air') {
    put($('card-name').querySelector('span'), picked == null ? `Right now, ${clock(m.now)}` : `${at12(picked)} ${dated(picked).replace('To', 'to')}`);
    const at = document.activeElement?.dataset.graph; fill('card-four', four(picked, true).map(([name, icon, value, , a, b, more = '']) => `<li>${icon}<p class="value"><span class="unseen">${name}: </span>${value}</p><p class="more"><b>${a}</b>${b ? `<span>${b}</span>` : ''}</p>${more}</li>`).join(''));
    daySwitch.tell($('card-day'), graphed); if (at && document.activeElement?.dataset.graph !== at) $('card-day').querySelector(`[data-graph="${at}"]`).focus(); // new numbers take the whole list with them
    $('card-day').hidden = !m.tide; return fill('card-tide', tideGraph(m.tide, m.days[graphed].start, picked ?? m.now, m.acts.includes('swim') && m.beaches.some(b => b.lake))); // on its own, as it moves along every minute
  }
  if (shown === 'sources') return fill('card-says', `<b>${says}</b>${tuned ? '<span>Wind worked out from Sunshine Coast Airport and Cape Moreton.</span>' : ''}`);
  if (!shown || PLAIN[shown]) return;
  if ($('launches')) return rigs.tell(m, { wait: late('sail') ? WAIT : '', southerly: m.change ? `<li class="none"><h3>Southerly coming</h3><p>${southerly(m.change)}</p></li>` : '' });
  const { p, rated, rows } = story(shown);
  $('card').querySelector('.disc').className = disc(rated); fill('card-rows', rows);
  if ($('card-facts')) fill('card-facts', known(shown, p));
  if ($('card-map')) fill('card-map', spots(shown, p.where, p.steps && shown === 'bike' ? heading(p.steps) : ''));
}
const rainy = radar($('card'), { level: +store.get('radar-zoom', 0) ? 1 : 0, keep: n => store.set('radar-zoom', n), heard: () => { if (shown === 'radar') tell(); }, coming: () => coming('radar'), named: () => m.wet.near });
const radarSays = () => /^No rain/.test(m.wet.long) && rainy.says() || m.wet.long || (coming('radar') ? 'Loading' : navigator.onLine ? 'Not available right now' : 'No internet'); // the card's pictures reach twice as far
// Where it all comes from: each one's link, its terms in its own words, and what the page takes from it.
const out = (to, name) => `<a href="${to}" target="_blank" rel="noopener">${name}</a>`;
const ORIGINS = [
  [out('https://open-meteo.com/', 'Open-Meteo'), 'The forecasts: weather, wind, rain, cloud and waves.'],
  [`${out('https://www.data.qld.gov.au/', 'Queensland Government')} <small>(CC BY 4.0, tides adapted)</small>`, 'The tides, Golden Beach’s tide gauge and Caloundra’s wave buoy.'],
  [out('https://mesonet.agron.iastate.edu/', 'Iowa State University'), 'Sunshine Coast Airport’s readings.'],
  [`${out('https://registry.opendata.aws/wis2-global-cache/', 'Bureau of Meteorology')} <small>(via the WMO)</small>`, 'Cape Moreton’s wind.'],
  [`${out('https://registry.opendata.aws/noaa-himawari/', 'Himawari-9')} <small>(JMA via NOAA, clouds adapted)</small>`, 'The clouds on the map.'],
  [out('https://registry.opendata.aws/terrain-tiles/', 'Terrain Tiles'), 'The shape of the hills in the sun and moon’s card.'],
  [out('https://www.rainviewer.com/', 'RainViewer'), 'The rain radar.'],
  [`© ${out('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} contributors`, 'Where some of the beaches and other spots are.'],
];
const PICTURES = () => [
  [`${out('https://dataspace.copernicus.eu/', 'Copernicus Sentinel')} <small>(contains modified Copernicus Sentinel data ${$('years').textContent})</small>`, 'The maps, the beaches from above, and whether Currimundi Lake’s mouth is open.'],
  [`${out('https://www.data.qld.gov.au/dataset/queensland-imagery-latest-state-program-public-basemap-service', 'State of Queensland')} <small>(aerial photo © 2022, ${out('https://creativecommons.org/licenses/by-nc/4.0/', 'CC BY-NC 4.0')}, adapted)</small>`, 'The detail in the closest map, and in every beach from above but Bribie Island South.'],
];
const credits = list => `<ul class="origins">${list.map(([name, gives]) => `<li><b>${name}</b><span>${gives}</span></li>`).join('')}</ul>`;
const origins = () => `<ul class="origins"><li><b>Before you go</b><span>Check ${out('https://www.bom.gov.au/qld/warnings/', 'BOM warnings')} and ${out('https://beachsafe.org.au/', 'BeachSafe')}.</span></li><li id="card-says"></li></ul><h3 class="origins-head">Data</h3>${credits(ORIGINS)}<h3 class="origins-head">Pictures</h3>${credits(PICTURES())}`;
const PLAIN = { air: ['Weather and sea', ' '], app: ['Send feedback'], radar: ['Rain radar', ' '], likes: ['Activities and beaches', 'Switch off what you don’t want to see'], nudges: ['Nudges'], sources: ['Sources and safety'] }; // the cards that aren't about one activity
function open(a, i = 0) { // `i` is the day to open on, for the one that has a day to itself
  look(null); shown = a; const more = a === 'sail' && !rigs.simple(m); if (more) rigs.begin(m, i);
  const app = a === 'app', plain = PLAIN[a], { what, where, rated } = plain ? { what: plain[0], where: plain[1] } : story(a), times = app ? [[0]] : plain || rated === 'none' ? [] : moments(); // with no rating there's nothing to ask about
  $('card').className = `card ${plain ? a : more || mapped(a) ? 'mapped' : ''}`;
  $('card').innerHTML = `${more ? rigs.sheet(m) : `<div class="sheet"><header>${app ? '<img src="icon.svg" alt="">' : plain ? '' : `<span class="disc">${activityIcon(a)}</span>`}<h2 id="card-name" tabindex="-1" autofocus>${what}${where ? `<span>${where}</span>` : ''}</h2><button class="close" type="button" aria-label="Close">${controlIcon('close')}</button></header>${a === 'air' ? '<ul id="card-four" class="four"></ul>' : a === 'likes' ? switches() : a === 'nudges' ? bells() : a === 'radar' ? view() : a === 'sources' ? origins() : app ? '' : `<div class="parts"><ul id="card-rows"></ul>${mapped(a) ? '<figure id="card-map" class="spots"></figure>' : ''}<ul id="card-facts"></ul></div>`}`}${a === 'sail' ? `<button id="my-craft" type="button"><span>What you sail</span> <b>${crafts.map(rigs.nameOf).join(', ')}</b>${controlIcon('next')}</button>` : ''}${phone.inApp && CAN.includes(a) ? `<div class="bells one">${phone.bell(a, 'Nudge me when it’s good')}${phone.barred}</div>` : ''}${asking && times.length ? '<div id="ask" class="ask"></div>' : ''}</div>`;
  tell(); nudge(); if ($('ask')) ask($('ask'), a, times, t => facts(a, t)); if (mapped(a)) listen($('card-map'), a);
  const p = !plain && its(ratings(null).all, a), at = p && (p.near ?? (p.beach?.x == null ? [] : [p.beach.name])); if (at?.length && phone.onShow('map')) map.see(at); // so its beach is on the map
  $('card').showModal(); phone.card(true); if (a === 'radar') rainy.open(); if (more) tell();
}

/* ---------- A beach's card ---------- */
// Press a beach on the map. Pressing something in its list goes on to that activity's own card.
const beach = beachcard($('card'), { order: Object.values(SETS).flat(), nameOf, called, late, when });
function openBeach(name) {
  look(null); shown = 'beach'; $('card').className = 'card beach'; $('card').innerHTML = beach.view(name);
  tell(); $('card').showModal(); phone.card(true); beach.open();
}
$('map').addEventListener('click', e => { const name = e.target.closest('[data-beach]')?.dataset.beach; if (name && m && !shown) openBeach(name); });
$('card').addEventListener('click', e => { const a = shown === 'beach' && e.target.closest('button[data-do]')?.dataset.do; if (a) swap(() => open(a)); }); // the button's: each icon has a `data-do` of its own, and a kite's isn't "sail"

/* ---------- The sun and moon's card ---------- */
// A day's four, with the one you've pressed told in full under them: how it'll look, which way and where from.
let sky = null; // the day on show and the one it's on: { day, key }
const telling = () => typing(shown === 'sky' ? sky.key : shown); // halfway through telling us something
function openSky(key, day) {
  look(null); shown = 'sky'; sky = { key, day };
  $('card').className = 'card';
  $('card').innerHTML = `<div class="sheet"><header><span id="sky-icon" class="disc"></span><h2 id="card-name" tabindex="-1" autofocus>Sun and moon<span></span></h2><button class="close" type="button" aria-label="Close">${controlIcon('close')}</button></header><div class="sets" role="group" aria-label="Which day">${[0, 1].map(i => `<button type="button" data-on="${i}">${dayName(i)}</button>`).join('')}</div><ul id="suns" class="suns"></ul>${VIEW}<ul id="card-rows" class="told-3"></ul><div id="sky-bell"></div><div id="sky-ask" class="ask" hidden></div></div>`;
  tell(); $('card').showModal(); phone.card(true); drawSky();
}
function drawSky() {
  // Once a month or so the moon doesn't rise, or set, until the day after: then it says which.
  const d = m.days[sky.day], all = [['sunrise', d.rise], ['sunset', d.set], ['moonrise', d.moon.rise], ['moonset', d.moon.set]].map(([key, t]) => { const own = t < d.start + DAY; return { key, t, own, e: m.skies[sky.day + !own]?.find(e => e.key === key) }; });
  const { e } = all.find(q => q.key === sky.key && q.e) ?? all[0], icon = (key, t, rating) => horizonIcon(key, moonAt(t).age, '-card', { at: t, rating }), tag = r => r ? `<b class="tag">${stars(r)}</b>` : '';
  fill('sky-icon', icon(e.key, e.t, e.rating)); put($('card-name').querySelector('span'), `${e.name}, ${e.when.replace('To', 'to')}`); skyline($('card').querySelector('.skyline'), e);
  for (const b of $('card').querySelectorAll('.sets button')) b.setAttribute('aria-pressed', +b.dataset.on === sky.day);
  fill('suns', all.map(({ key, t, own, e }) => { const inside = `${icon(key, t, e?.rating)}<b>${at12(t)}</b><span>${key[0].toUpperCase()}${key.slice(1)}</span><span class="way">${[!own && `${shortDay(t)}${e ? ',' : ''}`, e && `${e.to}°`, own && e?.brief].filter(Boolean).join(' ')}</span>${e ? `<em>${stars(e.rating)}</em>` : ''}`; return `<li>${e ? `<button type="button" data-sky="${key}">${inside}</button>` : `<div>${inside}</div>`}</li>`; }).join(''));
  for (const b of $('suns').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.sky === e.key);
  fill('card-rows', [[e.label, e.head, e.more, e.rating], ['Where to look', `${e.to}°, ${e.way}`, e.spot], [e.third.label, e.third.head, e.third.more]].map(([part, first, then, rating]) => `<li class="${rating?.toLowerCase() ?? 'none'}"><h3>${part}</h3><p><b>${first}</b>${then}</p>${tag(rating)}</li>`).join(''));
  const box = $('sky-ask'), over = asking && e.rating && e.t < m.now ? `${e.key} ${e.t}` : ''; // once it's been, there's something to ask about
  if ((box.dataset.of ?? '') !== over) { box.dataset.of = over; box.hidden = !over; if (over) ask(box, e.key, [[e.t]], () => ({ at: Math.round(e.t), where: e.from ?? '', rate: e.rating, said: Object.fromEntries(['low', 'mid', 'high', 'gap', 'rain'].map(k => [k, e.sky[k] == null ? null : Math.round(e.sky[k] * 100)])) })); }
  const a = /moon/.test(e.key) ? 'moon' : 'gold', bell = $('sky-bell'); if (!phone.inApp || bell.dataset.a === a) return;
  bell.dataset.a = a; bell.innerHTML = `<div class="bells one">${a === 'moon' ? phone.bell(a, 'Nudge me before a big moonrise', '', 'The evening before, and an hour ahead') : phone.bell(a, 'Nudge me before a good sunset', '', 'An hour ahead')}${phone.barred}</div>`; nudge();
}
// Which one a link or a nudge means: the next of its kind, though a nudge about the moon is always about a big one.
function aim(a) {
  const key = { gold: 'sunset', moon: 'moonrise' }[a] ?? a, list = m.skies.flatMap((l, i) => l.map(e => ({ ...e, i }))).filter(e => e.key === key), next = list.filter(e => e.t > m.now - HOUR);
  const { i } = a === 'moon' && next.find(e => e.big) || next[0] || list[0] || { i: 0 }; return [key, i];
}
$('gold').lastElementChild.innerHTML = controlIcon('next');
for (const id of ['gold', 'card']) $(id).addEventListener('click', e => {
  const { sky: key, on, day } = e.target.closest('[data-sky], [data-on]')?.dataset ?? {}; if (!(key || on) || !m) return;
  if (id === 'card') { if (key) sky.key = key; else sky.day = +on; phone.feel('tap'); drawSky(); } else openSky(key, +day);
});
$('stats').addEventListener('pointerdown', () => { picked = cursor; }); // before the press lets go of the hour
$('credits').innerHTML = `${controlIcon('about')}Sources and safety`; $('credits').onclick = () => { if (m) open('sources'); };
$('stats').addEventListener('click', e => { if (!e.detail) picked = cursor; if (!m) return; graphed = picked == null ? day : +(picked >= m.days[1].start); open('air'); });
$('card').addEventListener('click', ({ target }) => { const b = target.closest('[data-graph]'); if (!b || shown !== 'air') return; graphed = +b.dataset.graph; phone.feel('tap'); tell(); });
$('card').addEventListener('close', () => { if (shown === 'radar') rainy.close(); if (shown === 'beach') beach.close(); shown = null; phone.card(false); });
$('card').addEventListener('click', e => { if (e.target === $('card') || e.target.closest('.close')) $('card').close(); }); // or press anywhere round it
const swap = then => { $('card').addEventListener('close', then, { once: true }); $('card').close(); }; // one card for another
$('card').addEventListener('click', ({ target }) => {
  if (target.closest('#my-craft')) swap(() => { open('likes'); $('card').querySelector('.craft').scrollIntoView({ block: 'center' }); });
  else if ($('launches') && rigs.press(target)) { phone.feel('tap'); tell(); }
});
for (const id of ['rates', 'glance', 'pin']) $(id).addEventListener('click', e => { const b = e.target.closest('button[data-do]'); if (b && m) open(b.dataset.do, id === 'rates' ? day : 0); });
$('pin').addEventListener('mousedown', e => e.preventDefault()); // the graphs let go of their hour when the focus leaves them, which would take this away from under your finger
for (const box of document.querySelectorAll('.sets')) box.addEventListener('click', e => { // water or shore
  const next = e.target.closest('button')?.dataset.set; if (!next || !m || next === side()) return;
  set = next; store.set('set', set); phone.feel('tap'); drawNow();
});

/* ---------- Options ---------- */
const OPTIONS = [['unit', 'Wind', { kn: 'Knots', kmh: 'km/h' }], ['theme', 'Colours', { auto: 'Auto', light: 'Light', dark: 'Dark' }], ['show', 'View', { board: 'Graphs', hours: 'Table' }], ['move', 'Movement', { on: 'On', off: 'Off' }]];
const SET = {
  unit: v => { units.knots = v === 'kn'; },
  theme() {},
  show(v) { for (const id of ['board', 'hours']) $(id).hidden = v !== id; },
  move(v) { document.documentElement.dataset.move = v; },
}, chosen = k => store.get(k, Object.keys(OPTIONS.find(o => o[0] === k)[2])[0]);
OPTIONS.push(OPTION); SET.here = v => locating(v === 'on'); // where you are: see here.js
$('options').innerHTML = OPTIONS.map(([k, name, list]) => `<div class="pick" role="radiogroup" aria-labelledby="pick-${k}"><b id="pick-${k}">${name}</b><span>${Object.entries(list).map(([v, word]) => `<label><input type="radio" name="${k}" value="${v}"${v === (k === 'show' ? 'board' : chosen(k)) ? ' checked' : ''}><span>${word}</span></label>`).join('')}</span></div>`).join('') + `<div class="last"><button id="likes" type="button">Activities and beaches${controlIcon('next')}</button></div>${phone.inApp ? `<div class="last"><button id="nudges" type="button">Nudges${controlIcon('next')}</button></div>` : ''}` + '<div class="last"><button id="full" type="button"></button><button id="say" type="button">Send feedback</button></div>' + `<div class="last"><button id="safety" type="button">Sources and safety${controlIcon('next')}</button></div>`;
SET.move(chosen('move'));
$('options').addEventListener('change', ({ target: { name, value } }) => {
  if (name !== 'show') store.set(name, value); phone.feel('tap');
  SET[name](value); draw();
  if (value === 'hours') { const at = $('hours').querySelector('.at-now'); if (at) $('hours').scrollTop = at.offsetTop - 4 * at.offsetHeight; }
});
const menu = $('menu'), shut = () => { menu.open = false; };
addEventListener('pointerdown', e => { if (!menu.contains(e.target)) shut(); });
menu.addEventListener('focusout', e => { if (e.relatedTarget && !menu.contains(e.relatedTarget)) shut(); });
menu.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) { shut(); menu.firstElementChild.focus(); } });
const fullName = () => { $('full').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen'; };
fullName();
$('other').onclick = () => { look(null); go(1 - day); }; // a finger leaves its hour behind, where a mouse takes it away
// Clouds stay as you left them, except on a phone, where they start off to save data.
let cloudy = false;
function setClouds(yes) {
  cloudy = yes; $('clouds').classList.toggle('on', yes);
  face('clouds', `${controlIcon(yes ? 'cloudy' : 'cloud')}<b>${yes ? '' : 'Clouds'}</b>`, yes ? 'Hide the clouds' : 'Show the clouds, from the satellite');
  map.cloud(yes);
}
// Closer in, or further out. Where it's left is where it opens next time.
function zoomer(n) {
  for (const [id, to, way] of [['closer', n - 1, 'in'], ['further', n + 1, 'out']]) { const l = LEVELS[to]; $(id).disabled = !l; $(id).title = l ? `Zoom ${way}: ${l.name}` : `Zoom ${way}`; $(id).setAttribute('aria-label', $(id).title); }
  document.documentElement.dataset.level = n + 1;
}
const settle = () => map.zoom(zoomed(store.get('zoom', 0))); // back to where it was left, after an activity moved it
addEventListener('keydown', e => { if (/^[-+=_]$/.test(e.key) && !shown && !e.metaKey && !e.ctrlKey && !e.altKey && phone.onShow('map')) map.zoom(map.level() + (/[-_]/.test(e.key) ? 1 : -1), true); });
for (const [id, by] of [['closer', -1], ['further', 1]]) { $(id).innerHTML = controlIcon(id); $(id).onclick = () => map.zoom(map.level() + by, true); }
zoomer(map.level());
locate({ moved: () => { if (m) { chart.hold(drawNow); tell(); } }, beaches: () => m?.beaches, open: name => { if (m && !shown) openBeach(name); } });
$('clouds').onclick = () => { setClouds(!cloudy); store.set('clouds', cloudy ? 'on' : 'off'); };
$('clouds').hidden = !canCloud;
face('radar', `${controlIcon('radar')}<b>Radar</b>`, 'Rain radar'); $('radar').onclick = () => { if (m) open('radar'); }; $('sky-now').onclick = () => { if (m?.wet.short) open('radar'); }; // or press the words about the rain
$('full').onclick = () => { shut(); return document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); };
$('full').hidden = phone.inApp || !document.fullscreenEnabled;
$('say').onclick = () => { shut(); if (m) open('app'); };
$('likes').onclick = () => { shut(); if (m) open('likes'); }; if (phone.inApp) $('nudges').onclick = () => { shut(); if (m) open('nudges'); };
$('safety').onclick = e => { shut(); if (!e.detail) menu.firstElementChild.focus(); if (m) open('sources'); }; // by keyboard, the focus comes back to Options
$('say').hidden = !asking;
document.addEventListener('fullscreenchange', fullName);
// After a few quiet seconds the pointer and controls fade away. After two quiet minutes the page goes back to today.
let idle, home;
const wake = () => {
  document.body.classList.remove('idle'); clearTimeout(idle); clearTimeout(home);
  idle = setTimeout(() => { document.body.classList.add('idle'); look(null); }, 6000);
  home = setTimeout(() => { if (phone.tabbed()) return; if (day) go(0); shut(); if (telling()) return; if (shown) $('card').close(); settle(); }, 120e3);
};
for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, wake, { passive: true });
wake();

/* ---------- Movement ---------- */
// One slow drum for everything: the wind, the swimmers and the rest move 30 times a second, the swell and the other icons 15.
// Left to the browser the icons redraw 60 times, four times the work for a page that's open all day.
let beat = 0, last = 0, rested = 0, lull = 0;
(function drum(at = 0) {
  requestAnimationFrame(drum);
  const gone = Math.min(at - last, 100);
  if (gone < 30) return play(last - lull, true);
  last = at; if (chart.sliding()) { lull += gone; return; } // on a phone it all holds still while the graphs slide past, so they slide smoothly
  at -= lull; rested += gone;
  const full = beat++ % 2 === 0, front = shown && $('card'); // behind an open card everything holds still
  play(at, false, front); if (!front) { if (phone.onShow('map')) map.move(at, gone, full); phone.move(at, gone); }
  if (shown === 'radar') rainy.move(gone); if (shown === 'sail') rigs.move(gone); if (shown === 'beach') beach.move(gone, at);
  if (!full) return;
  // Read them all, then move them all. One at a time, the browser works the page out again for each.
  const icons = (document.getAnimations?.() ?? []).filter(a => a.animationName && !a.animationName.startsWith('enter')).map(a => [a, a.playState === 'running', a.currentTime]);
  for (const [a, runs, t] of icons) { if (runs) a.pause(); if (!front) a.currentTime = t + rested; }
  rested = 0;
})();

/* ---------- Keeping it running ---------- */
let lock;
async function stayAwake() { // stops the display from sleeping, where supported
  if (saver || phone.tabbed()) return; // a phone's battery matters more
  try { lock ??= await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } catch { /* not allowed */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { stayAwake(); refresh(); map.refresh(); draw(); sendOn(); } });
// After sleep or a dropout, try again as soon as the connection returns.
addEventListener('online', () => { refresh((s, k) => s.error || isDue(s, k)); map.refresh(true); sendOn(); });
const opened = Date.now();
let minute = '';
setInterval(() => {
  const t = clock(now());
  if (minute !== t) { minute = t; if (cursor == null) draw(); }
}, 1000);
setClouds(canCloud && store.get('clouds') === 'on' && innerWidth >= 560);
phone.start({ look, go, slide, jump(n) { turn(n); chart.jump(n); }, nudge, draw: () => { drawDay(); drawNow(); }, refresh: () => refresh(quick), open(a) { // from a link, or the menu under the app's icon
  const suns = ['gold', 'moon', 'sunrise', 'sunset', 'moonrise', 'moonset'].includes(a), then = () => suns ? openSky(...aim(a)) : open(a);
  if (!m || !suns && !['radar', 'likes', 'nudges', ...up('water'), ...up('shore')].includes(a)) return;
  if (shown) swap(then); else then();
}, rest() { look(null); shut(); if (shown && !telling()) $('card').close(); settle(); } });
draw(); phone.ready(); refresh(saver ? (s, k) => quick(s, k) && isDue(s, k) : quick); // a screensaver can start many times a day, so it only asks for what's due
document.fonts.ready.then(soon); // words change size when their font arrives
addEventListener('load', () => { setTimeout(map.warm, 3000); setTimeout(refresh, 6000); }); // and have the map's other levels ready, for a smooth zoom. Then there's time for the lake
setInterval(() => { refresh(); map.refresh(); }, 60 * 1000);
stayAwake(); sendOn();
// Once it has all loaded, keep a copy of the page for when there's no signal. See keep.js.
if (navigator.serviceWorker && !saver) addEventListener('load', () => setTimeout(async () => {
  try {
    const { active } = (await navigator.serviceWorker.register(phone.inApp ? 'keep.js?app' : 'keep.js'), await navigator.serviceWorker.ready), home = new URL('.', location).href;
    active.postMessage([...new Set([home, ...map.files().map(f => new URL(f, home).href), ...performance.getEntriesByType('resource').map(e => e.name).filter(u => u.startsWith(home))])]);
  } catch { /* not in this browser */ }
}, 8000));
// Reload once a day, at 3 am, so an always-on display picks up new versions of this page.
setInterval(() => { if (Date.now() - opened > 20 * HOUR * 1000 && Math.floor(hourOf(now())) === 3 && navigator.onLine) location.reload(); }, 60 * 1000);
