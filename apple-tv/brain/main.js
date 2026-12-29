// The app's brain: it keeps the feeds fresh, follows the remote and says what to draw. The app calls `wally`, at the foot of this file (see Brain.swift).
import { net, answered, failed, rang } from './host.js'; // first, because it stands in for the browser
import { data, status, recall, refresh, retry, trouble } from './feeds.js';
import { outlook } from '../../wallyweather/outlook.js';
import { sun } from '../../wallyweather/model.js';
import { HOUR, DAY } from '../../wallyweather/format.js';
import { screen, spots, look } from './screen.js';
import { banner } from './banner.js';

const now = () => Date.now() / 1000, HALF = HOUR / 2, QUIET = 60e3; // left alone this long, the screen goes back to right now

/* ---------- Drawing ---------- */
let m = null, count = 0, sent = {}, day = null, queued = null, minute = null, quiet = null;
const s = { day: 0, t: null, on: '', rest: true }; // where the remote is: see look() in screen.js
function think() {
  const o = outlook(data, now());
  m = { ...o, id: ++count, next: sun(o.t0 + 2 * DAY), waiting: !data.wind && !status.wind?.error };
}
// Sends the app whatever has changed since last time, as one line of JSON. `go` moves the remote's focus there, and `turn` says it's another day.
function draw(go) {
  const { sea, on, parts } = screen(m, s, trouble()), out = [], news = (k, v) => { const j = JSON.stringify(v); if (sent[k] === j) return null; sent[k] = j; return j; };
  const add = (k, v) => { const j = news(k, v); if (j) out.push(`"${k}":${j}`); };
  const fresh = parts.map(p => news(`part ${p.id}`, p)).filter(Boolean);
  if (fresh.length) out.push(`"parts":[${fresh}]`);
  add('sea', sea); add('spots', spots()); add('day', s.day ? 'tomorrow' : 'today'); add('home', !s.day && s.t == null);
  const to = s.rest ? on : s.on; if (go || s.on !== to) { s.on = to; out.push(`"go":"${to}"`); } // left alone, it rests on the best card
  if (day !== m.days[s.day].start) { day = m.days[s.day].start; out.push('"turn":true'); }
  if (out.length) tv.show(`{${out}}`);
}
const soon = () => { queued ??= setTimeout(() => { queued = null; think(); draw(); }, 60); }; // feeds land in a rush at the start, so draw once for each handful
function tick(go) { // on the minute, every minute
  clearTimeout(minute); minute = setTimeout(tick, (60 - now() % 60) * 1000 + 20);
  think(); draw(go); refresh(soon);
}

/* ---------- The remote ---------- */
const settle = () => { clearTimeout(quiet); Object.assign(s, { day: 0, t: null, rest: true }); };
const home = () => { settle(); draw(true); };
const stir = () => { s.rest = false; clearTimeout(quiet); quiet = setTimeout(home, QUIET); };
const turn = day => { if (day !== s.day) Object.assign(s, { day, t: null }); };
function focus(id, moved) { // `moved` is false when it was the app that moved it
  s.on = id; if (!moved) return;
  stir();
  if (id === 'today' || id === 'tomorrow') turn(+(id === 'tomorrow'));
  draw();
}
function press(id) {
  stir();
  if (id === 'today' || id === 'tomorrow') { turn(+(id === 'tomorrow')); s.t = null; }
  else if (id === 'wind') s.t = null;
  else { // to its next good time, or back again
    const { slot } = look(m, s), at = slot && slot.activity === id && (slot.from > m.now ? slot.from : null);
    if (slot?.activity === id) s.t = s.t === at ? null : at;
  }
  draw();
}
function step(n) { // along the graph, half an hour at a time, from the start of today to the end of tomorrow
  stir();
  const pick = m.plans[1].find(p => p.pick), from = s.t ?? (s.day ? null : m.now);
  const t = from == null ? pick?.from ?? m.days[1].start + 9 * HOUR : n > 0 ? (Math.floor(from / HALF) + n) * HALF : (Math.ceil(from / HALF) + n) * HALF;
  s.t = Math.min(Math.max(t, m.t0), m.t0 + 2 * DAY - HALF); s.day = +(s.t >= m.t0 + DAY);
  draw();
}

function wake(day) { // the app is on the screen again, so draw it all: right now, or the day that a picture on the home screen has asked for
  sent = {}; settle(); if (day) { stir(); s.on = day; s.day = +(day === 'tomorrow'); }
  tick(true);
}

globalThis.wally = {
  start(day) { recall(); wake(day); },
  wake, focus, press, step, home,
  online(yes) { const was = net.onLine; net.onLine = yes; if (yes && !was) retry(soon); },
  // For the home screen: the feeds, then its pictures. There's little memory there, so nothing else is worked out.
  gather() { recall(); refresh(() => {}).then(() => tv.gathered()); },
  banner(w, h) { think(); return JSON.stringify(banner(m, w, h)); },
  answered, failed, rang,
};
