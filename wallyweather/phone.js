// The page inside the iPhone app. On a phone the app shows it as four screens, each filling the display: what it's like now, the map, today and tomorrow.
// The bar along the bottom that picks between them is the app's own. The page tells it what to show with `tell`, and the app calls the functions in `window.wally`.
// An iPad gets the whole page, as a browser does. On the website none of this runs.
import { R, rose, aim, calmAir } from './rose.js';
import { streaks } from './streaks.js';
import { calm } from './calm.js';
import { HOUR, at12, breeze, clock, compass, speed, unit } from './format.js';

const app = window.webkit?.messageHandlers?.wally, root = document.documentElement, upright = matchMedia('(max-width: 659px)');
const TABS = { now: ['Now', 'cloud.sun.fill'], map: ['Map', 'map.fill'], today: ['Today', 'chart.xyaxis.line'], tomorrow: ['Tomorrow', 'sunrise.fill'] }; // each one's name, and which of Apple's symbols goes with it
export const inApp = !!app, tell = what => app?.postMessage(what);
export const feel = how => tell({ feel: how }); // a tap you can feel: 'tick' for each half hour under your finger, 'tap' for a switch
export const tabbed = () => !!root.dataset.tab, onShow = name => !tabbed() || root.dataset.tab === name; // without tabs everything's on show

let page = {}, tab = 'now', far = {}, wind = null, away = 0, sheet = false;

/* ---------- The four screens ---------- */
export function show(next) {
  if (!Object.hasOwn(TABS, next)) return;
  tab = next;
  if (!tabbed() || root.dataset.tab === next) return;
  far[root.dataset.tab] = scrollY; root.dataset.tab = next;
  page.look(null); page.turn(+(next === 'tomorrow')); scrollTo(0, far[next] ?? 0);
  tell({ tab }); dress();
}
// With no room for the bar, on an iPad or a phone on its side, the page shows whole.
function lay() {
  if (upright.matches) root.dataset.tab = tab; else delete root.dataset.tab;
  tell({ tabs: upright.matches ? Object.entries(TABS).map(([id, [name, icon]]) => ({ id, name, icon })) : [], tab }); dress();
}
// The app hides its bar while a card is open. The page behind the card keeps the room the bar had, so nothing jumps.
const probe = document.createElement('i'); probe.className = 'probe';
const room = () => { if (!sheet) root.style.setProperty('--bar', `${probe.offsetHeight}px`); };
export function card(open) { sheet = open; tell({ sheet }); }
// The colours past the top and the bottom of the page, for when it's pulled past its ends, whether the bar sits over something dark, and whether there's anything to scroll.
let worn;
export function dress() {
  if (!inApp) return;
  const css = getComputedStyle(root), still = root.dataset.tab === 'map', look = { dark: still || root.dataset.theme === 'dark', still, top: css.getPropertyValue('--deep').split(',').map(Number), bottom: css.getPropertyValue('--paper').trim() }, key = JSON.stringify(look);
  if (key !== worn) { worn = key; tell({ look }); }
}

// Pull the page down and it asks every feed again. The line under the name of the screen says so, then when it was done. At other times it says how old the readings are, if they're old.
let word = '', old = '', hush;
export const said = () => tabbed() ? word || old : '';
const line = () => { root.toggleAttribute('data-old', !word && !!old); page.draw(); };
export function note(text) { if (inApp && text !== old) { old = text; line(); } }
async function refresh() {
  const put = text => { word = text; line(); };
  clearTimeout(hush); put('Updating'); await Promise.all([page.refresh(), new Promise(ok => setTimeout(ok, 700))]); // long enough to read
  put(navigator.onLine ? `Updated ${clock(Date.now() / 1000)}` : 'No internet'); hush = setTimeout(put, 3000, '');
}

/* ---------- The first screen's wind ---------- */
const hero = document.createElement('section'), GROW = 1.08; // a little bigger than the map's
hero.className = 'hero'; hero.setAttribute('aria-label', 'Wind and sea now');
hero.innerHTML = '<canvas aria-hidden="true"></canvas><svg class="big-rose" aria-hidden="true"></svg><div class="told"></div><ul class="four"></ul>';
const [air, dial, told, four] = hero.children;
let gusts;
function size() {
  const { clientWidth: w, clientHeight: h } = air, rem = parseFloat(getComputedStyle(root).fontSize), half = (R + .9) * GROW * rem;
  if (!w) return;
  gusts.fit(w, h, rem, Math.min(devicePixelRatio || 1, 2));
  dial.setAttribute('viewBox', `${-half} ${-half} ${2 * half} ${2 * half}`); dial.innerHTML = `<g class="rose" transform="scale(${GROW})">${rose(rem)}</g>`;
  aim(dial, wind); if (calm.matches) gusts.blow(0, 0, wind, '#fff');
}
// `cells` are the four numbers under the compass: an icon, what it's called, how much, and a word or two.
export function now({ wind: w, gust, change, waiting, cape, cells }) {
  if (!tabbed()) return;
  wind = w; if (dial.firstChild) aim(dial, w);
  const said = !w ? waiting ? '' : 'No wind reading' : breeze(w.speed), sea = cape?.at(-1), fresh = sea && Date.now() / 1000 - sea.t < 2.5 * HOUR;
  const words = [!w || calmAir(w) || gust == null || Math.round(gust) <= Math.round(w.speed) ? '' : `Gusts to ${speed(gust)}`, !w ? '' : w.seen ? `Airport, ${at12(w.seen.t)}` : 'Forecast', fresh ? `Cape Moreton ${speed(sea.speed)} ${unit()} ${compass(sea.dir)}` : ''].filter(Boolean);
  put(told, `<span class="unseen">Wind ${w ? `${speed(w.speed)} ${unit()} ${calmAir(w) ? '' : compass(w.dir)}` : ''}</span><b class="${change ? 'news' : ''}">${change ? 'Southerly coming' : said}</b>${words.map(t => `<span>${t}</span>`).join('')}`);
  put(four, cells.map(([icon, name, value, more]) => `<li>${icon}<span class="unseen">${name}: </span><b>${value}</b><span>${more}</span></li>`).join(''));
}
const put = (e, html) => { if (e.was !== html) e.innerHTML = e.was = html; };
export function move(at, gone) { if (tab === 'now' && tabbed() && wind && !calm.matches && scrollY < hero.offsetTop + hero.offsetHeight) gusts.blow(gone / 1000, at, wind, '#fff'); }

/* ---------- Starting ---------- */
export const ready = () => { if (inApp) Promise.race([document.fonts.ready, new Promise(ok => setTimeout(ok, 1500))]).then(() => requestAnimationFrame(() => tell({ ready: true }))); }; // drawn, letters and all, so the app can lift its cover
// `turn` changes the day, `refresh` asks every feed again, and `rest` puts things back as they were when the app opened.
export function start(with_) {
  page = with_;
  if (!inApp) return;
  document.body.append(probe); new ResizeObserver(room).observe(probe); room();
  gusts = streaks(air, 60); document.querySelector('.now').append(hero); new ResizeObserver(size).observe(hero);
  const about = document.getElementById('about'); new ResizeObserver(() => { if (about.offsetHeight) root.style.setProperty('--head', `${about.offsetHeight}px`); }).observe(about); // the graphs take what the day's words leave
  document.querySelector('[name=viewport]').content += ', maximum-scale=1, user-scalable=no'; // an app doesn't zoom when you tap twice
  root.classList.add('in-app'); upright.addEventListener('change', lay); lay(); dress();
  window.wally = { show(next) { page.rest(); show(next); }, refresh, open: page.open, top: () => scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }) };
  // Back after a while: start again from now. After a few hours, take the newest version of the page too.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { away = Date.now(); return; }
    const gone = away ? Date.now() - away : 0;
    if (gone > 4 * HOUR * 1000 && navigator.onLine) return location.reload();
    if (gone > HOUR / 2 * 1000) { page.rest(); far = {}; show('now'); scrollTo(0, 0); }
  });
}
