// Where you are. It's off until you press the arrow on the map, and Options turns it off again. The browser says where the device is, or the iPhone app does, and that
// stays on the device: it's never sent anywhere and never saved. All that's kept is the choice, on or off. With it on, the map has a blue dot, a beach's card says how
// far away it is, and "right now" names the nearer of two beaches that rate the same. Nobody's stars change, and no times do: see `twin`.
import { BEACHES } from './beaches.js';
import { LEVELS } from './levels.js';
import { spread, REACH } from './rules.js';
import { SHORE, isAt, moment, shoreNow, shoreBest } from './shore.js';
import { reading, asHour } from './local.js';
import { there } from './thirds.js';
import { num } from './format.js';

const LAT = -26.81, LON = 153.13, SOUTH = 110800, EAST = 99400; // every spot is in metres east and south of this point: see beaches.js
const WIDEST = LEVELS.at(-1), AT = 300, ROUGH = 300, STALE = 120e3; // off the widest photo there's no dot. Within `AT` metres of a beach you're there, and a fix that's only good to more than `ROUGH` can't say so
const app = globalThis.window?.webkit?.messageHandlers?.wally; // in the iPhone app, the app finds the phone, so iOS asks once, as it does for any app: see iphone/app/Where.swift
const kept = { get: () => { try { return localStorage.getItem('here') === 'on'; } catch { return false; } }, set: yes => { try { localStorage.setItem('here', yes ? 'on' : 'off'); } catch { /* private mode, or full */ } } };

let fix = null, beyond = false; // where you are, as { x, y, within } in metres, while that's on the map. `beyond` is being somewhere off it
let on = false, id = null, finding = false, asked = false, told = null, since = 0; // whether it's looking, the browser's name for that, whether it has yet to find you, whether a press began it, and where the page last heard you were, and when
let skilled = false, page = {}, map = {}, button = null, note = null, dots = [], toast = null, view = null, views = [], frame = null, hush, lag;
const can = () => app ? skilled : 'geolocation' in navigator && isSecureContext && !document.body.classList.contains('saver'); // the monitor's button-free view has nobody to press anything
const open = () => page.beaches?.() ?? BEACHES; // the beaches that are switched on

/* ---------- How far ---------- */
const far = b => b?.x == null || !fix ? null : Math.hypot(b.x - fix.x, b.y - fix.y), rough = () => fix.within > ROUGH, called = name => BEACHES.find(b => b.name === name);
const reach = names => fix ? Math.min(Infinity, ...(names ?? []).map(n => far(called(n)) ?? Infinity)) : null; // how far the nearest of these beaches is
const nearest = (list = open()) => list.filter(b => b.x != null).reduce((a, b) => !a || far(b) < far(a) ? b : a, null);
// The beach you're standing at, if the fix is good enough to say. The sandbank's middle is only 300 m off Golden Beach's shore, so it takes being nearer.
const standing = () => { const b = fix && !rough() ? nearest() : null; return b && far(b) <= (b.bank ? AT / 2 : AT) ? b : null; };
// A distance in words: to the nearest 50 m, then in kilometres. A rough fix only says "about", and nothing at all for what's inside its own doubt.
const span = d => rough() ? d <= Math.max(fix.within, 1000) ? '' : `about ${num(d / 1000)} km` : d < 975 ? `${Math.max(Math.round(d / 50) * 50, 50)} m` : d < 9950 ? `${num(d / 1000, 1)} km` : `${num(d / 1000)} km`;
const named = b => b.bank ? `the ${b.name}` : b.name, cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const ARROW = full => `<svg viewBox="0 0 48 48" fill="${full ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M39 9L8.5 21.6l14 3.9 3.9 14z"/></svg>`;
// For a beach's card, under its name: "You're here", or how far away it is. Nothing while it's off, or you're off the map.
export function howFar(b) {
  const d = far(b); if (d == null) return '';
  return `<span class="howfar">${ARROW(true)}${b.name === standing()?.name ? 'You’re here' : span(d) ? `${cap(span(d))} away` : 'You’re close by'}.</span> `;
}
const small = (d, names) => d == null || d === Infinity ? '' : ` <small class="howfar">${names.includes(standing()?.name) ? 'you’re here' : span(d) || 'close by'}</small>`;
// Beside a place's name in an activity's card: "350 m". `p` is how it rates, at a beach or at somewhere `near` a few.
export const away = p => p?.near ? small(reach(p.near), p.near) : small(far(p?.beach), [p?.beach?.name]);
// And in a list of beaches, for a line that `names` just one.
export const distance = names => names?.length === 1 ? small(far(called(names[0])), names) : '';
// Lines that rate the same, the nearer first. Each has the `names` of its beaches, and they come in best first.
export function nearFirst(list) {
  if (!fix) return list;
  return list.map((o, i) => ({ o, i, d: reach(o.names) })).sort((a, b) => a.o.rating === b.o.rating ? a.d - b.d || a.i - b.i : a.i - b.i).map(({ o }) => o);
}

/* ---------- The nearer of two that rate the same ---------- */
// Where you are is about right now, so it only has a say in what the page names for right now, and for a time that has already begun. Everything is rated first, exactly as it is
// with this off. Then, where a nearer beach has the same stars, its name goes there instead, with its own wind and waves in the words. For a time that's begun, it has to have the
// same stars at every half hour of it, and for the whole of it. So no stars change, no times, and not the order things come in. Best times later on, tomorrow's and the day's plan
// are left alone, and so is anything with no stars. Bribie Island and the sandbank are over the water, which is further than it looks (rules.js), so they only take a name's place
// when you're standing on them.
const rated = (a, hours, m) => spread(a, hours, m.beaches, m.crafts), its = (list, b) => list.find(q => q.beach.name === b.name && q.beach.craft === b.craft);
const weakest = l => Object.keys(l).reduce((a, b) => l[b] < l[a] ? b : a), over = b => b.bank || b.name in REACH;
// `now` is this moment as measured, and `run` the forecast for each half hour of the time `p` runs for, if it's one of those.
function twin(m, p, now, run = []) {
  const own = p.beach, mine = far(own); if (mine == null || p.none || p.rating === 'Poor') return p;
  const each = [now, ...run].map(h => rated(p.activity, [h], m)), all = run.length ? [...each, rated(p.activity, run, m)] : each;
  if (!all.every(l => Object.keys(its(l, own)?.parts ?? {}).length)) return p; // no forecast for part of it
  const level = q => all.every(l => its(l, q.beach)?.rating === its(l, own).rating); // the same stars all the way through
  const q = all.at(-1).filter(q => q.beach.craft === own.craft && far(q.beach) < mine - 1 && level(q) && (!over(q.beach) || q.beach.name === standing()?.name)).reduce((a, b) => !a || far(b.beach) < far(a.beach) ? b : a, null); if (!q) return p;
  return { ...p, beach: q.beach, ...(p.part && { part: weakest(its(each[0], q.beach).parts) }), steps: p.steps.map((s, i) => there(run[i] ?? now, q.beach)) };
}
// The shore's have one place at a time, picked for the weather: see shore.js. `at` rates the one that's by a beach, and this gives the others that are nearer than `p`'s, the nearest first.
function places(p, at) {
  const mine = reach(p.near), seen = new Set([p.where]), list = [];
  for (const b of BEACHES.filter(b => b.x != null && isAt(p.activity, b.name))) { const q = at(b.name); if (!q.none && !seen.has(q.where) && reach(q.near) < mine - 1) list.push(q); seen.add(q.where); }
  return list.sort((x, y) => reach(x.near) - reach(y.near));
}
function ashore(m, p, now, day) {
  if (p.none || p.rating === 'Poor' || !p.near) return p;
  const full = moment(now, m.f.at), q = places(p, name => shoreNow(p.activity, full, day, name)).find(q => q.rating === p.rating);
  return q ? { ...q, score: p.score } : p;
}
const known = new WeakMap(); // worked out once for each outlook, and again when you've moved
const once = (m, key, work) => { let have = known.get(m); if (have?.fix !== fix) known.set(m, have = { fix, all: new Map() }); if (!have.all.has(key)) have.all.set(key, work()); return have.all.get(key); };
// Everything as it rates at a moment, from ratedAt() in ahead.js. `t` is the hour that's pointed at, or null for now.
export function closest(m, { all, day, dark }, t) {
  if (!fix || t != null || dark) return all;
  return once(m, all, () => { const now = asHour(reading(m, null)); return all.map(p => SHORE.includes(p.activity) ? ashore(m, p, now, day) : twin(m, p, now)); });
}
// And the best of today's times, from finest() in ahead.js, when it's one that's on now: "Now to 9 am". Its times stay as they are.
export function closer(m, s) {
  if (!fix || !s || s.none || !(s.now || s.from <= m.now)) return s;
  return once(m, s, () => {
    const now = asHour(reading(m, null)), day = m.days[0], a = s.activity;
    if (!SHORE.includes(a)) return !s.beach || !s.steps?.length ? s : s.now ? twin(m, s, now) : twin(m, s, now, s.steps.map(o => m.f.at(o.t)));
    if (s.now) return { ...ashore(m, s, now, day), now: true };
    const q = s.near && places(s, name => shoreBest(a, day, m.f.at, m.now, now, name)).find(q => q.rating === s.rating && q.from === s.from && q.to === s.to);
    return q ? { ...q, score: s.score } : s;
  });
}

/* ---------- On the map ---------- */
const NEXT = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 10l14 14-14 14"/></svg>';
// The dot. The map says where everything is each time it moves: `stand` gets the fit it's at, every level's fit, and the part of the box that names can use.
// `with_` has the map's own `fit`, for when the arrow turns up beside its buttons, `zoom` to go to a level, and the `level` it's on or going to.
// The dot goes over the beaches' names and under their icons, and the ring round it under both, so it shows round a beach you're standing at. Its press is under theirs, so a beach always opens its own card.
export function marker(box, with_) {
  const layer = (name, html) => Object.assign(document.createElement('div'), { className: name, innerHTML: html }); map = with_;
  const [press, ring, seen] = [['whereat', '<button type="button" class="me" aria-haspopup="dialog" hidden><b></b></button>'], ['wherering', '<span hidden><i></i><em class="pulse"></em></span>'], ['wheredot', '<span hidden><b></b></span>']].map(l => layer(...l));
  box.insertBefore(press, box.querySelector('.doors')); box.insertBefore(ring, box.querySelector('.marks')); box.append(seen); dots = [press, ring, seen].map(l => l.firstChild);
  dots[0].onclick = () => { const name = dots[0].dataset.near; if (name) page.open?.(name); }; // pressing it opens the nearest beach's card
  return { stand(at, all, room) { view = at; views = all; frame = room; place(); } };
}
// Whether a fit of the map has you in sight: on the box, below the words at the top and above those at the bottom.
const sees = v => { const [x, y] = [v.x + fix.x * v.k, v.y + fix.y * v.k], { W, rem, over, low } = frame; return x > rem && x < W - rem && y > (over + .6) * rem && y < (low - .6) * rem; };
// "You're at Golden Beach", "350 m from Golden Beach" or, for the dot's own name, "You're 350 m from Golden Beach".
function whereabouts(b, you) {
  if (b.name === standing()?.name) return `You’re ${b.bank ? 'on' : 'at'} ${named(b)}`;
  const d = span(far(b)), words = d ? `${d} from ${named(b)}` : `near ${named(b)}`;
  return you ? `You’re ${words}` : cap(words);
}
function place() {
  const [dot, ring] = dots; if (!dot) return;
  const show = on && !!fix && !!view && !!frame, [x, y] = show ? [view.x + fix.x * view.k, view.y + fix.y * view.k] : [0, 0], seen = show && x > -30 && x < frame.W + 30 && y > -30 && y < frame.H + 30;
  for (const e of dots) { e.hidden = !seen; if (seen) e.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; }
  if (!seen) return;
  const b = nearest(); ring.style.setProperty('--ring', `${(2 * fix.within * view.k).toFixed(0)}px`); // how sure it is
  if (b) dot.dataset.near = b.name; else delete dot.dataset.near;
  const label = b ? whereabouts(b, true) : 'You’re here'; if (dot.getAttribute('aria-label') !== label) dot.setAttribute('aria-label', label);
}
/* ---------- What it says ---------- */
const PRIVATE = 'Your location stays on this device.', WORDS = {
  finding: 'Finding you…', lost: 'Can’t find where you are right now.', beyond: 'You’re too far away to show on this map.',
  denied: app ? 'Location is off for Wally Weather.<button type="button" data-where="settings">Open Settings</button>' : 'Location is off for this site. Allow it in your browser’s settings, then try again.',
};
function say(html, stay) {
  clearTimeout(hush); if (!toast) return;
  if (html) toast.style.maxWidth = `min(21rem, ${Math.max(toast.parentElement.getBoundingClientRect().right - document.getElementById('map').getBoundingClientRect().left - 12, 180).toFixed(0)}px)`; // inside the map, however narrow
  if (toast.innerHTML !== html) toast.innerHTML = html;
  if (html && !stay) hush = setTimeout(say, 7000, '');
}
// Where you are, in words that open the nearest beach's card, with the map at the closest level that has you on it.
function show() {
  if (beyond || !fix) return say(beyond ? WORDS.beyond : WORDS.lost);
  const b = nearest(), to = frame ? views.findIndex(sees) : -1;
  say(b ? `<button type="button" data-near="${b.name}" aria-haspopup="dialog">${whereabouts(b)}${NEXT}</button>` : 'You’re here.');
  if (frame && (to < 0 ? views.length - 1 : to) !== map.level?.()) map.zoom?.(to < 0 ? views.length - 1 : to);
}
// The arrow, Options and the dot, as things stand.
function paint() {
  const able = can(), state = !on ? 'off' : finding ? 'busy' : 'found';
  if (button && button.dataset.state !== state) {
    const name = state === 'found' ? 'Show where I am' : `Show where I am on the map. ${PRIVATE}`;
    button.dataset.state = state; button.innerHTML = ARROW(state === 'found'); button.setAttribute('aria-pressed', on); button.title = name; button.setAttribute('aria-label', name);
  }
  if (button && button.hidden === able) { button.hidden = !able; map.fit?.(); } // the map makes room for its buttons
  for (const i of document.querySelectorAll('input[name="here"]')) { i.checked = i.value === (on ? 'on' : 'off'); i.closest('.pick').hidden = !able; }
  if (note) note.hidden = !able;
  place();
}
const fault = why => { if (note) { note.textContent = why ? WORDS[why].replace(/<button.*$/, '') : `${PRIVATE} It’s never sent anywhere or saved.`; note.classList.toggle('wrong', !!why); } };

/* ---------- Finding you ---------- */
const metres = (lat, lon) => [(lon - LON) * EAST, (LAT - lat) * SOUTH], onMap = ([x, y]) => x >= WIDEST.west && x <= WIDEST.east && y >= WIDEST.north && y <= WIDEST.south;
// Tells the page, which draws its lists and any open card again: at once when you turn up or go, and otherwise when you've moved 20 m, at most every two seconds.
function tell(now) {
  clearTimeout(lag);
  if (!(!told !== !fix || fix && (Math.hypot(fix.x - told.x, fix.y - told.y) >= 20 || fix.within > ROUGH !== told.within > ROUGH))) return;
  const wait = now === true ? 0 : since + 2000 - Date.now(); if (wait > 0) { lag = setTimeout(tell, wait); return; }
  told = fix; since = Date.now(); page.moved?.();
}
function got(lat, lon, within) {
  if (!on || !Number.isFinite(lat) || !Number.isFinite(lon)) return; // it was turned off while this was on its way
  const here = metres(lat, lon), first = finding; finding = false; beyond = !onMap(here);
  fix = beyond ? null : { x: here[0], y: here[1], within: Math.max(+within || 0, 0) };
  if (first) { kept.set(true); fault(); }
  paint(); if (first && asked) show(); asked = false; tell(first);
}
// `why` is 'denied' when you, or the device, said no, and anything else when it just can't tell.
function lost(why) {
  if (!on) return;
  const no = why === 'denied'; if (!no && !finding) return; // it had you a moment ago, and it's still looking
  const said = asked; stop(); if (no) kept.set(false);
  if (said) { say(WORDS[no ? 'denied' : 'lost']); fault(no ? 'denied' : 'lost'); }
}
const listen = () => { if (app) app.postMessage({ where: 'start' }); else id = navigator.geolocation.watchPosition(p => got(p.coords.latitude, p.coords.longitude, p.coords.accuracy), e => lost(e.code === 1 ? 'denied' : 'none'), { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }); };
const deaf = () => { if (app) app.postMessage({ where: 'stop' }); else if (id != null) { navigator.geolocation.clearWatch(id); id = null; } };
function begin(pressed) {
  if (!can() || on) return;
  on = true; asked = pressed; finding = true; fault(); if (pressed) say(`${WORDS.finding} ${PRIVATE}`, true);
  paint(); listen();
}
function stop() {
  if (on) deaf();
  on = finding = asked = beyond = false; fix = null; say(''); paint(); tell(true);
  for (const e of document.querySelectorAll('.howfar')) e.remove(); // a card that's shut isn't drawn again, so nothing of it stays there either
}
// From Options: on, which may ask, or off.
export function locating(yes) { if (yes) begin(true); else { stop(); kept.set(false); fault(); } }
// The arrow: the first press turns it on, and after that it shows where you are.
function press() { if (!on) begin(true); else if (!finding) show(); }
// Next time it only starts by itself if it's already allowed to, so opening the page never asks.
async function resume() {
  if (!kept.get() || on || !can()) return;
  if (app) return app.postMessage({ where: 'how' });
  try { if ((await navigator.permissions.query({ name: 'geolocation' })).state === 'granted') begin(false); } catch { /* this browser can't say, so it waits for a press */ }
}
// The iPhone app's side of it. `able` hears what the app can do. `heard` gets each place it finds as { at: [lat, lon], within }, { no: 'denied' } or { no: 'lost' } when it can't,
// and { may: 'yes' } in answer to `how`, if iOS already allows it.
export function able(list) { skilled = !!list?.includes('where'); paint(); resume(); }
export function heard(text) {
  let word; try { word = JSON.parse(text); } catch { return; }
  if (word?.at) got(+word.at[0], +word.at[1], +word.within); else if (word?.no) lost(word.no); else if (word?.may === 'yes' && kept.get() && !on) begin(false);
}

/* ---------- Starting ---------- */
export const OPTION = ['here', 'My location', { off: 'Off', on: 'On' }]; // its row in Options, which is the way to turn it off
// `page.moved` draws the lists and any open card again, `page.beaches` gives the beaches that are switched on, and `page.open` opens one's card.
export function locate(with_) {
  page = with_;
  // The arrow is with the map's buttons on a phone, over closer and further. Anywhere wider those take most of the map's width already, so it's up beside Options. The words that answer it go just above the map's buttons.
  const layers = document.querySelector('.layers'), slim = matchMedia('(max-width: 659px)');
  button = Object.assign(document.createElement('button'), { id: 'locate', className: 'layer', type: 'button', hidden: true, onclick: press });
  toast = Object.assign(document.createElement('p'), { className: 'whereabouts' }); toast.setAttribute('role', 'status'); layers?.insertBefore(toast, layers.children[1] ?? null);
  const home = () => { const [to, next] = slim.matches ? [layers, toast] : [document.querySelector('.brand'), document.getElementById('menu')]; if (to && button.parentElement !== to) { to.insertBefore(button, next); map.fit?.(); } };
  slim.addEventListener('change', home); home();
  toast.addEventListener('click', e => { const name = e.target.closest('[data-near]')?.dataset.near; if (e.target.closest('[data-where]')) app?.postMessage({ where: 'settings' }); else if (name) { say(''); page.open?.(name); } });
  const row = document.querySelector('input[name="here"]')?.closest('.pick');
  if (row) { note = Object.assign(document.createElement('p'), { className: 'private' }); row.after(note); fault(); }
  // It rests while the page is out of sight. Where you were a while ago isn't where you are, so after a couple of minutes it starts again from nothing.
  let gone = 0;
  document.addEventListener('visibilitychange', () => {
    if (!on) return;
    if (document.hidden) { gone = Date.now(); if (!app) deaf(); return; }
    if (Date.now() - gone > STALE) { fix = null; beyond = false; finding = true; paint(); tell(true); }
    if (!app) listen();
  });
  paint(); resume();
}
