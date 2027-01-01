// The page inside the iPhone app. On a phone the app shows it as four screens, each filling the display: what it's like now, the map, today and tomorrow.
// The bar along the bottom that picks between them is the app's own. The page tells it what to show with `tell`, and the app calls the functions in `window.wally`.
// Turn the phone on its side and the day's graphs fill it.
// An iPad gets the whole page, as a browser does. On the website none of this runs.
import { R, rose, aim, calmAir } from './rose.js';
import { streaks } from './streaks.js';
import { calm } from './calm.js';
import { nudges, coming, HOURS } from './nudge.js';
import { horizonIcon } from './weather-icons.js';
import { stars } from './stars.js';
import { PASSAGE, lines } from './thirds.js';
import { HOUR, at12, clock, compass, speed, unit, units } from './format.js';
import { able as skills, heard as where } from './here.js';

const app = window.webkit?.messageHandlers?.wally, root = document.documentElement, upright = matchMedia('(max-width: 659px)'), flat = matchMedia(Math.min(screen.width, screen.height) < 500 ? '(orientation: landscape) and (max-height: 500px)' : 'not all');
const TABS = { now: ['Now', 'cloud.sun.fill'], map: ['Map', 'map.fill'], today: ['Today', 'chart.xyaxis.line'], tomorrow: ['Tomorrow', 'sunrise.fill'] }; // each one's name, and which of Apple's symbols goes with it
export const inApp = !!app, tell = what => app?.postMessage(what);
export const feel = how => tell({ feel: how }); // a tap you can feel: 'tick' for each half hour under your finger, 'tap' for a switch
export const tabbed = () => !!root.dataset.tab, onShow = name => !tabbed() || root.dataset.tab === name; // without tabs everything's on show

let page = {}, tab = 'now', far = {}, wind = null, away = 0, sheet = false;

/* ---------- The four screens ---------- */
export function show(next) {
  if (!Object.hasOwn(TABS, next)) return;
  tab = next;
  if (!tabbed()) return page.go(+(next === 'tomorrow')); // with everything on show, only the graphs have somewhere to go
  if (root.dataset.tab === 'side') return day(+(next === 'tomorrow')); // the rest waits until it's upright again
  if (root.dataset.tab === next) return;
  far[root.dataset.tab] = scrollY; root.dataset.tab = next;
  day(+(next === 'tomorrow')); head(); scrollTo(0, far[next] ?? 0);
  tell({ tab }); dress();
}
// A phone upright shows one of the four. On its side the graphs fill it, for the day you were on, and there's no bar. An iPad has room for the whole page, so it has no bar either.
function lay() {
  const was = root.dataset.tab, bar = upright.matches && !flat.matches, next = flat.matches ? 'side' : bar ? tab : '';
  if (next) { root.dataset.tab = next; day(+(tab === 'tomorrow')); head(); if (was && was !== next) scrollTo(0, far[next] ?? 0); } else delete root.dataset.tab;
  tell({ tabs: bar ? Object.entries(TABS).map(([id, [name, icon]]) => ({ id, name, icon })) : [], tab }); dress();
}
// The day whose graphs are up. On its side, the two names in the corner change it.
const flip = document.createElement('button'), late = document.createElement('p'); let on = 0; flip.type = 'button'; flip.className = 'flip'; late.className = 'late';
function day(n, slide) {
  on = n; put(flip, `<span class="unseen">Show ${n ? 'today' : 'tomorrow'}</span>${['Today', 'Tomorrow'].map((name, i) => `<b aria-hidden="true"${i === n ? ' class="on"' : ''}>${name}</b>`).join('')}`);
  page.look(null); slide ? page.slide(n) : page.jump(n);
}
flip.onclick = () => { feel('tap'); day(1 - on, true); if (tab.startsWith('to')) tab = ['today', 'tomorrow'][on]; }; // turned back upright, it's still on that day
// The graphs take what the day's words leave. They're measured as the screen changes, so the graphs are drawn once, at the right size.
const about = document.getElementById('about'), head = () => { if (about.offsetHeight) root.style.setProperty('--head', `${about.offsetHeight}px`); };
// The app hides its bar while a card is open. The page behind the card keeps the room the bar had, so nothing jumps.
const probe = document.createElement('i'); probe.className = 'probe';
const room = () => { if (!sheet) root.style.setProperty('--bar', `${probe.offsetHeight}px`); };
export function card(open) { sheet = open; tell({ sheet }); }
// The colours past the top and the bottom of the page, for when it's pulled past its ends, whether the bar sits over something dark, and whether there's anything to scroll.
let worn;
export function dress() {
  if (!inApp) return;
  const css = getComputedStyle(root), map = root.dataset.tab === 'map', look = { dark: map || root.dataset.theme === 'dark', still: map || root.dataset.tab === 'side', top: css.getPropertyValue('--deep').split(',').map(Number), bottom: css.getPropertyValue('--paper').trim() }, key = JSON.stringify(look);
  if (key !== worn) { worn = key; tell({ look }); }
}

// Pull the page down and it asks every feed again. The line under the name of the screen says so, then when it was done: on an iPad, it's the date's. At other times a phone says there how old the readings are, if they're old.
let word = '', old = '', hush;
export const said = () => word || (tabbed() ? old : '');
const line = () => { root.toggleAttribute('data-old', !word && !!old); put(late, old); page.draw(); };
export function note(text) { if (inApp && text !== old) { old = text; line(); } }
async function refresh() {
  const put = text => { word = text; line(); };
  clearTimeout(hush); put('Updating'); await Promise.all([page.refresh(), new Promise(ok => setTimeout(ok, 700))]); // long enough to read
  put(navigator.onLine ? `Updated ${clock(Date.now() / 1000)}` : 'No internet'); hush = setTimeout(put, 3000, '');
}

/* ---------- The first screen's wind ---------- */
const hero = document.createElement('section'), GROW = 1.08; // a little bigger than the map's
hero.className = 'hero'; hero.setAttribute('aria-label', 'Wind now');
hero.innerHTML = '<canvas aria-hidden="true"></canvas><svg class="big-rose" aria-hidden="true"></svg><div class="told"></div>';
const [air, dial, told] = hero.children;
let gusts;
function size() {
  const { clientWidth: w, clientHeight: h } = air, rem = parseFloat(getComputedStyle(root).fontSize), half = (R + .9) * GROW * rem;
  if (!w) return;
  gusts.fit(w, h, rem, Math.min(devicePixelRatio || 1, 2));
  dial.setAttribute('viewBox', `${-half} ${-half} ${2 * half} ${2 * half}`); dial.innerHTML = `<g class="rose" transform="scale(${GROW})">${rose(rem)}</g>`;
  aim(dial, wind); if (calm.matches) gusts.blow(0, 0, wind, '#fff');
}
export function now({ wind: w, gust, change, waiting, cape }) {
  if (!tabbed()) return;
  wind = w; if (dial.firstChild) aim(dial, w);
  const said = !w ? waiting ? '' : 'No wind reading' : PASSAGE, words = lines(w, gust, cape, Date.now() / 1000);
  put(told, `<span class="unseen">Wind ${w ? `${speed(w.speed)} ${unit()} ${calmAir(w) ? '' : compass(w.dir)}` : ''}</span><b class="${change ? 'news' : ''}">${change ? `Southerly by ${at12(change.by)}` : said}</b>${words.map(t => `<span>${t}</span>`).join('')}`);
}
const put = (e, html) => { if (e.was !== html) e.innerHTML = e.was = html; };
export function move(at, gone) { if (tab === 'now' && tabbed() && wind && !calm.matches && scrollY < hero.offsetTop + hero.offsetHeight) gusts.blow(gone / 1000, at, wind, '#fff'); }

/* ---------- Nudges ---------- */
// The page works out what to say and when (nudge.js). The app hands that to iOS, which says it on time even with the app shut, and it tells the page what's been said and whether it's allowed to.
const want = new Set(); let may = 'ask', given = {}, list = [], world, sent, asked;
// Good morning: one a day with the day's best in it, at `hour`, or 0 for not at all. Only an app that knows how shows the switch for it, and until you've said yes or no it offers, at the foot of the Now screen.
let able = false, hour = 0, usual = 6, offering = true; const offer = document.createElement('section'); offer.className = 'offer';
try { const was = localStorage.getItem('morning'); hour = +was || 0; usual = hour || usual; offering = was == null; JSON.parse(localStorage.getItem('nudge') ?? '[]').forEach(a => want.add(a)); } catch { /* unreadable */ }
// After anything changes. `m` is everything worked out from the feeds, `after` gives the same a day on, and `made` is when the forecast came. The app keeps the choices too, for when it looks again by itself.
export function nudge(m, made, after) {
  if (!inApp) return;
  world = m; if (made) list = nudges(m, want, { said: given, made, hour: able && hour, after });
  const news = { keep: { off: JSON.stringify([...m.off]), unit: units.knots ? 'kn' : 'kmh', nudge: JSON.stringify([...want]), morning: `${hour || ''}` }, ...(made && { nudges: { list, made, now: Date.now() / 1000 } }) }, key = JSON.stringify([news.keep, made && list, may]); // and again once it's allowed to
  if (key !== sent) { sent = key; tell(news); }
  ring();
}
export const bell = (a, name, icon = '', ahead = 'An hour ahead, or the evening before') => `<label class="flick bell">${icon}<span><b>${name}</b><small></small></span><input type="checkbox" role="switch" name="${a}" data-ahead="${ahead}"${(a === 'morning' ? hour : want.has(a)) ? ' checked' : ''}></label>`;
const sun = id => `<span class="disc">${horizonIcon('sunrise', .5, id)}</span>`;
export const dawn = () => able ? `<div class="dawn">${bell('morning', 'Good morning', sun('-card'), 'The day’s best, once a day')}<div class="sets" role="group" aria-label="What time">${HOURS.map(h => `<button type="button" data-hour="${h}">${h} am</button>`).join('')}</div><div class="notice"></div></div>` : '';
export const barred = '<p class="barred" hidden>Notifications are off for Wally Weather.<button type="button">Open Settings</button></p>';
// Under each switch, when the next one comes. Under Good morning, the hours to pick from and the next one as it'll look.
function ring() {
  const box = document.querySelector('.dawn'), next = hour && list.find(n => n.quiet);
  if (box) {
    box.querySelector('.sets').hidden = !hour; for (const b of box.querySelectorAll('[data-hour]')) b.setAttribute('aria-pressed', +b.dataset.hour === hour);
    put(box.querySelector('.notice'), next ? `<img src="icon.svg" alt=""><p><b>${next.title}</b><time>${at12(next.at)}${next.at < world.days[1].start ? ' today' : ' tomorrow'}</time></p><p>${next.body.replace(/ Forecast from .*/, '')}</p>` : '');
  }
  offer.hidden = !able || !offering || may === 'no';
  for (const i of document.querySelectorAll('.bell input')) { const e = i.parentElement.querySelector('small'); put(e, i.name === 'morning' ? i.dataset.ahead : !i.checked ? e.closest('.bells.one') ? i.dataset.ahead : '' : may === 'no' ? '' : coming(world, i.name, list, given).replace(/^(Great|Good|Fair)(?= )/, stars)); }
  for (const e of document.querySelectorAll('.barred')) e.hidden = may !== 'no' || !want.size && !hour;
}
const allow = () => { if (may === 'ask') { asked = true; tell({ nudge: 'ask' }); } };
function wake(at) { hour = at; usual = at || usual; offering = false; try { localStorage.setItem('morning', at || ''); } catch { /* full */ } feel('tap'); if (at) allow(); page.nudge(); }
document.addEventListener('change', ({ target }) => {
  if (!target.closest('.bell')) return;
  if (target.name === 'morning') return wake(target.checked ? usual : 0);
  want[target.checked ? 'add' : 'delete'](target.name); try { localStorage.setItem('nudge', JSON.stringify([...want])); } catch { /* full */ }
  feel('tap'); if (target.checked) allow(); page.nudge();
});
document.addEventListener('click', ({ target }) => {
  if (target.closest('.barred button')) tell({ nudge: 'settings' });
  if (target.closest('[data-hour]')) wake(+target.closest('[data-hour]').dataset.hour);
  if (target.closest('.offer button')) { const yes = target.closest('.send'); wake(yes ? usual : 0); if (yes) page.open('nudges'); }
});

/* ---------- Starting ---------- */
export const ready = () => { if (inApp) Promise.race([document.fonts.ready, new Promise(ok => setTimeout(ok, 1500))]).then(() => requestAnimationFrame(() => tell({ ready: true }))); }; // drawn, letters and all, so the app can lift its cover
// `turn` changes the day and `go` slides the graphs to it, `refresh` asks every feed again, and `rest` puts things back as they were when the app opened.
export function start(with_) {
  page = with_;
  for (const [what, keys] of [['keydown', true], ['pointerdown', false]]) addEventListener(what, () => root.toggleAttribute('data-keys', keys), true); // a finger needs no ring round what's chosen, but a keyboard does
  if (!inApp) return;
  document.body.append(probe); new ResizeObserver(room).observe(probe); room();
  gusts = streaks(air, 60); document.getElementById('stats').before(hero); document.querySelector('main').append(flip, late, offer); new ResizeObserver(size).observe(hero);
  new ResizeObserver(head).observe(about);
  document.querySelector('[name=viewport]').content += ', maximum-scale=1, user-scalable=no'; // an app doesn't zoom when you tap twice
  root.classList.add('in-app'); upright.addEventListener('change', lay); flat.addEventListener('change', lay); lay();
  addEventListener('scroll', () => { if (tabbed() && !flat.matches && root.dataset.tab !== 'side') far[root.dataset.tab] = scrollY; }, { passive: true }); // turning the phone moves the page before it says so, so its place is kept as it goes
  offer.innerHTML = `${sun('-offer')}<p><b>Want a good morning?</b><span>The day’s best, waiting on your Lock Screen at 6 am</span></p><div class="pair"><button class="big" type="button">Not now</button><button class="big send" type="button">Turn on</button></div>`; offer.hidden = true;
  dress(); tell({ nudge: 'how' });
  window.wally = { show(next) { page.rest(); show(next); }, refresh, open: page.open, nudged(text) { // on a new phone the switches come across, but not whether it's allowed to
    const word = JSON.parse(text); ({ may, told: given } = word); able = !!word.can?.includes('morning'); skills(word.can); if ((want.size || hour) && !asked) allow(); page.nudge();
  }, where, top: () => scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }) };
  // Back after a while: start again from now. After a few hours, take the newest version of the page too.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { away = Date.now(); return; }
    const gone = away ? Date.now() - away : 0;
    if (gone > 4 * HOUR * 1000 && navigator.onLine) return location.reload();
    if (gone > HOUR / 2 * 1000) { page.rest(); far = {}; show('now'); scrollTo(0, 0); }
  });
}
