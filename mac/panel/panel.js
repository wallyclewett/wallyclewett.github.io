// The panel under the menu bar: the wind, the sea, what's good right now and what's coming. It only draws what it's given, by ../../iphone/brain/glance.js.
// The app calls `show` with that. It tells the app how tall it is, and when you want the whole page.
import { activityIcon } from '../../wallyweather/action.js';
import '../../wallyweather/moves.js'; // the shore's icons
import { calm } from '../../wallyweather/calm.js';
import { compass, speed, unit, units } from '../../wallyweather/format.js';
import { R, aim, calmAir, rose } from '../../wallyweather/rose.js';
import { stars } from '../../wallyweather/stars.js';
import { streaks } from '../../wallyweather/streaks.js';
import { play, tideIcon, uvIcon, waveIcon } from '../../wallyweather/weather-icons.js';

const $ = id => document.getElementById(id), root = document.documentElement, tell = news => window.webkit?.messageHandlers?.mac?.postMessage(news);
const put = (e, html) => { if (e.was !== html) e.innerHTML = e.was = html; }; // leaves things be when nothing changed, so the icons keep moving smoothly

/* ---------- Light or dark, with the Mac ---------- */
const dark = matchMedia('(prefers-color-scheme: dark)'), dress = () => { root.dataset.theme = dark.matches ? 'dark' : 'light'; };
dark.addEventListener('change', dress); dress();

/* ---------- The wind ---------- */
const REM = 10, HALF = (R + .9) * REM, air = $('air'), dial = $('dial'), gusts = streaks(air, 28); // the page's own compass, and its streaks behind it
dial.setAttribute('viewBox', `${-HALF} ${-HALF} ${2 * HALF} ${2 * HALF}`); dial.innerHTML = `<g class="rose">${rose(REM)}</g>`;
let wind = null, was = 0; aim(dial, wind);
function fit() { const { clientWidth: w, clientHeight: h } = air; if (w) gusts.fit(w, h, REM, Math.min(devicePixelRatio || 1, 2)); still(); }
function still() { if (!calm.matches) return; gusts.blow(0, 0, wind, '#fff'); play(0); } // for people who ask for less movement
function move(at) { // about thirty times a second, and never with the panel shut: nothing that can't be seen is drawn
  requestAnimationFrame(move); if (calm.matches || at - was < 30) return;
  gusts.blow(Math.min(at - was, 100) / 1000, at, wind, '#fff'); play(at); was = at;
}

/* ---------- The rest ---------- */
const PICTURE = { waves: c => waveIcon(c.sea), tide: c => tideIcon(c.full ?? .5, c.rising), uv: c => uvIcon(c.band ?? 'none', c.value) };
const cell = c => `<li>${PICTURE[c.key](c)}<b><span class="unseen">${c.name}: </span>${c.value ?? '–'}${c.unit ? `<small>${c.unit}</small>` : ''}</b>${c.more.map(t => `<span>${t}</span>`).join('')}</li>`;
const row = r => `<li><span class="disc ${r.rating.toLowerCase()}">${activityIcon(r.key)}</span><p><b>${r.name}</b><span>${r.say}</span></p>${stars(r.rating)}</li>`;
const list = l => `<section>${l.head ? `<h2>${l.head}</h2>` : ''}${l.rows?.length ? `<ul class="rows">${l.rows.map(row).join('')}</ul>` : `<p>${l.none}</p>`}</section>`;
globalThis.show = text => {
  const g = JSON.parse(text), { head, news, more } = g.wind; units.knots = g.unit !== 'kmh'; wind = g.wind.speed == null ? null : g.wind;
  aim(dial, wind); put($('told'), `<span class="unseen">Wind ${wind ? `${speed(wind.speed)} ${unit()} ${calmAir(wind) ? '' : compass(wind.dir)}` : ''}</span><b${news ? ' class="news"' : ''}>${head}</b>${more.map(t => `<span>${t}</span>`).join('')}`);
  put($('cells'), g.cells.map(cell).join('')); put($('lists'), g.lists.map(list).join('')); put($('trouble'), g.trouble); $('trouble').hidden = !g.trouble;
  play(performance.now(), true); still(); size();
};

$('open').onclick = () => tell({ open: true });
addEventListener('keydown', e => { if (e.key === 'Escape') tell({ shut: true }); });
addEventListener('contextmenu', e => e.preventDefault()); // there's nothing in it for a panel
// How tall it is, and the colour at the top of it, which goes up into the panel's pointer. It says so as soon as it's told something new, because nothing's drawn while it's shut.
const size = () => tell({ tall: Math.ceil(document.body.getBoundingClientRect().height), top: getComputedStyle(root).getPropertyValue('--deep').split(',').map(Number) });
new ResizeObserver(size).observe(document.body); dark.addEventListener('change', size);
new ResizeObserver(fit).observe(air);
requestAnimationFrame(move); tell({ ready: true });
