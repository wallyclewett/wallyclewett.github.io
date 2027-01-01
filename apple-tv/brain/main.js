// The app's brain: it keeps the feeds fresh, follows the remote and says what to draw. The app calls `wally`, at the foot of this file (see Brain.swift).
import { net, answered, failed, rang } from './host.js'; // first, because it stands in for the browser
import { data, status, recall, refresh, retry, again, essentials, trouble } from './feeds.js';
import { outlook } from '../../wallyweather/outlook.js';
import { sun } from '../../wallyweather/model.js';
import { expect, HERE } from '../../wallyweather/rain.js';
import { rainWords } from '../../wallyweather/words.js';
import { HOUR, DAY } from '../../wallyweather/format.js';
import { chance, side, SIDES } from './look.js';
import { screen, spots, tab, half, aim } from './screen.js';
import * as likes from './likes.js';
import * as radar from './radar.js';
import { banner } from './banner.js';

const now = () => Date.now() / 1000, HALF = HOUR / 2, QUIET = 60e3, WATCH = 5 * QUIET; // left alone this long, the screen goes back to right now. The radar and the sky get longer, because they're for watching

/* ---------- Drawing ---------- */
let m = null, count = 0, sent = {}, page = '', queued = null, next = null, minute = null, quiet = null, still = false;
const s = { set: 'water', day: 0, t: null, view: null, on: '', card: '', rest: true }; // where the remote is: see look() in look.js. `view` is what has the day's place on the right, if anything: 'radar', 'likes' or 'sky'
function think() {
  const o = outlook(data, now(), likes.beaches(), likes.off), r = data.radar, e = r && expect(r, HERE, Math.max(o.now - r.t, 0) / 60);
  const says = rainWords(e, r?.t, o.now), long = says.long || (!status.radar?.error ? 'Loading' : net.onLine ? 'Not available right now' : 'No internet');
  const due = k => !data[k] && !status[k]?.error; // still on its way
  m = { ...o, id: ++count, next: sun(o.t0 + 2 * DAY), waiting: due('wind'), airing: due('weather'), surging: due('sea'), wet: { here: e?.here, short: says.short, long } }; turnOver();
}
// Midnight makes tomorrow today, and takes yesterday off the graph.
function turnOver() { if (s.t != null) { if (s.t < m.t0) s.t = null; s.day = +(s.t >= m.t0 + DAY); } }
// Sends the app whatever has changed since last time, as one line of JSON.
const news = (k, v) => { const j = JSON.stringify(v); if (sent[k] === j) return null; sent[k] = j; return j; };
const told = list => Object.entries(list).map(([k, v]) => { const j = news(k, v); return j && `"${k}":${j}`; }).filter(Boolean);
const send = out => { if (out.length) tv.show(`{${out}}`); };
const ways = () => told({ spots: spots(m, s), day: tab(s), set: half(m, s), home: !s.day && s.t == null && !s.view }); // where the remote can go from here
// `go` moves the remote's focus there, and `turn` says it's another day, set or view.
function draw(go) {
  const { sea, on, parts } = screen(m, s, trouble()), fresh = parts.map(p => news(`part ${p.id}`, p)).filter(Boolean), out = [...(fresh.length ? [`"parts":[${fresh}]`] : []), ...told({ sea }), ...ways()], places = spots(m, s);
  const to = s.rest ? on : places[s.on] ? s.on : s.on === 'like all' ? likes.last : s.view === 'sky' ? 'sky sunset' : tab(s); // left alone, it rests on the best card. If where it was has gone, it goes to what's nearest
  if (go || s.on !== to) { s.on = to; out.push(`"go":${JSON.stringify(to)}`); }
  const was = page; page = `${s.view ?? side(m, s.set)}${!s.view || s.view === 'sky' ? m.days[s.day].start : ''}`; if (page !== was) out.push('"turn":true');
  send(out);
}
const soon = k => { if (k === 'radar') radar.fresh(redraw); queued ??= setTimeout(() => { queued = null; think(); draw(); }, 60); }; // feeds land in a rush at the start, so draw once for each handful
const redraw = () => { if (s.view === 'radar') draw(); };
const show = () => { next ??= setTimeout(() => { next = null; draw(); }); }; // once it has heard every press that's waiting, so quick ones share a picture
function tick(go) { // on the minute, every minute
  clearTimeout(minute); minute = setTimeout(tick, (60 - now() % 60) * 1000 + 20);
  think(); draw(go); refresh(soon);
}

/* ---------- The remote ---------- */
const swap = view => { if (view === s.view) return; if (s.view === 'radar') radar.close(); s.view = view; if (view === 'radar') radar.open(still, redraw); };
const settle = () => { clearTimeout(quiet); swap(null); Object.assign(s, { day: 0, t: null, card: '', rest: true }); };
const home = () => { settle(); draw(true); };
let from = null; // where the time line was when the sky was opened
const back = () => { // out of the sky, to where you were. From anywhere else, home to right now
  if (s.view !== 'sky') return home();
  swap(null); Object.assign(s, from, { on: 'sky' }); turnOver(); delete sent.home; stir(); draw(true); // the app takes Back to mean home until it's told again
};
const stir = () => { s.rest = false; clearTimeout(quiet); quiet = setTimeout(home, /radar|sky/.test(s.view) ? WATCH : QUIET); };
let since = 0; // the day that was showing, right now or at its best times, before the remote went to another time
const jump = t => { if (s.t == null) since = s.day; s.t = t; s.day = +(t >= m.t0 + DAY); }, plain = () => { if (s.t != null) Object.assign(s, { day: since, t: null }); }; // to another time, and back again
const TABS = ['today', 'tomorrow', 'radar', 'likes'];
function turn(id) { // to a day, or to what can take its place
  const day = id === 'tomorrow' ? 1 : 0, view = TABS.indexOf(id) > 1 ? id : null;
  if (day !== s.day || view !== s.view) Object.assign(s, { day, t: null });
  swap(view);
}
const flip = id => { if (s.set === id) return; s.set = id; tv.save('set', id); }; // between Water and Shore, which it remembers
function focus(id, moved) { // `moved` is false when it was the app that moved it
  const was = s.on, came = list => list.includes(id) && !list.includes(was); s.on = id; if (!moved) return;
  const showing = came(TABS) ? tab(s) : came(SIDES) ? side(m, s.set) : id; // going along the tabs shows each in turn, and so does the switch. Coming to them from somewhere else changes nothing: it goes to the one that's showing
  if (id !== showing) { s.on = showing; stir(); return draw(true); }
  if (TABS.includes(id)) turn(id); else if (SIDES.includes(id)) flip(id); else if (!/^(wind|sky|reel)$/.test(id)) s.card = id;
  if (TABS.includes(id) || SIDES.includes(id)) send(ways()); // ahead of the picture, which takes longer, so a quick press can't land on something that's going
  stir(); show();
}
function press(id) {
  if (TABS.includes(id)) { turn(id); s.t = null; }
  else if (SIDES.includes(id)) flip(id);
  else if (id === 'wind') plain();
  else if (id === 'reel') radar.press();
  else if (id === 'sky') { const e = aim(m, s); from = { day: s.day, t: s.t }; Object.assign(s, { view: 'sky', day: e.day, t: null, on: `sky ${e.key}` }); stir(); return draw(true); }
  else if (id.startsWith('sky ')) return stir(); // there's nothing more to it
  else if (id.startsWith('like ')) { likes.flip(id.slice(5)); soon(); } // the switch goes over at once, and the map and the ratings follow
  else { const t = chance(m, id, s.day); if (t == null) again(soon); else if (s.t === t) plain(); else jump(t); } // to its next good time, or back again. With no forecast to go by, it asks for one
  stir(); show();
}
function step(n) { // along the graph, half an hour at a time, from the start of today to the end of tomorrow. On the radar, a picture at a time, and in the sky, a day
  stir(); if (s.on === 'reel') { radar.step(n); return show(); }
  if (s.view === 'sky') { s.day = +(n > 0); return show(); }
  const pick = m.plans[1].find(p => p.pick), from = s.t ?? (s.day ? null : m.now);
  const t = from == null ? pick?.from ?? m.days[1].start + 9 * HOUR : n > 0 ? (Math.floor(from / HALF) + n) * HALF : (Math.ceil(from / HALF) + n) * HALF;
  jump(Math.min(Math.max(t, m.t0), m.t0 + 2 * DAY - HALF));
  show();
}

function wake(day) { // the app is on the screen again, so draw it all: right now, or the day that a picture on the home screen has asked for
  sent = {}; settle(); if (day) { s.on = day; turn(day); stir(); }
  tick(true);
}

globalThis.wally = {
  start(day, quiet) { still = quiet; likes.recall(); recall(); if (SIDES.includes(tv.saved('set'))) s.set = tv.saved('set'); wake(day); }, // `quiet` for people who prefer no movement
  wake, focus, press, step, home: back, calm(quiet) { still = quiet; },
  online(yes) { const was = net.onLine; net.onLine = yes; if (yes && !was) retry(soon); },
  // For the home screen: the feeds, then its pictures. There's little memory there, so nothing else is worked out.
  gather() { likes.recall(); recall(); essentials().then(() => tv.gathered()); },
  banner(w, h) { think(); return JSON.stringify(banner(m, w, h)); },
  answered, failed, rang,
};
