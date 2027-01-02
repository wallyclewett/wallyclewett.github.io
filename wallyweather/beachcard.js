// A beach's own card. Press a beach on the map, or whatever's standing there, and it opens: the beach from the air with its own wind blowing over it, how everything
// there rates right now and when it's next at its best, then what's worth knowing. The sums are the page's own, done for the one beach, so its stars and times agree with every other card.
import { BEACHES } from './beaches.js';
import { calm } from './calm.js';
import { active, kindOf, plan, relation, spotsFor, spread, wayOf, windFor, FLAT, LIKES } from './rules.js';
import { SHORE, isAt, heading } from './shore.js';
import { ratedAt, finest, lost } from './ahead.js';
import { reading, asHour } from './local.js';
import { there } from './thirds.js';
import { why, tideAt, from } from './why.js';
import { leeOf, whyNot, ROCKY } from './words.js';
import { timed } from './names.js';
import { MANY, stars } from './stars.js';
import { calmAir } from './rose.js';
import { streaks } from './streaks.js';
import { activityIcon } from './action.js';
import { controlIcon } from './weather-icons.js';
import { HOUR, at12, compass, fullDate, num, speed, unit } from './format.js';
import { howFar } from './here.js';
import { pictures, credits, swiping } from './gallery.js';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1), named = name => BEACHES.find(b => b.name === name);

/* ---------- On the map ---------- */
// Each beach's name, its dot and what stands there all open its card. Under those exact boxes are wider ones, big enough for a finger, so a real name always beats the edge of its neighbour's.
// For the keys they're one stop, like a toolbar: the arrows go from beach to beach, up the coast and down it. It hears the map's `spots` and how big a rem is, each time they're drawn.
export function doors(box) {
  const layer = Object.assign(document.createElement('div'), { className: 'doors' }), all = new Map(); let stop = null;
  for (const [k, v] of Object.entries({ role: 'toolbar', 'aria-label': 'Beaches on the map', 'aria-orientation': 'vertical' })) layer.setAttribute(k, v);
  box.append(layer);
  // Chrome hands a finger's press to whatever it thinks was meant, which can be the next beach along. What's really under the finger wins, and lights up.
  let under = null; const up = () => under?.classList.remove('pressed'); for (const type of ['pointerup', 'pointercancel']) addEventListener(type, up);
  box.addEventListener('pointerdown', e => { up(); under = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-beach]'); under?.classList.add('pressed'); }, true);
  layer.addEventListener('click', e => { if (e.detail && under && !under.contains(e.target)) { e.stopPropagation(); under.lastChild.click(); } }, true);
  const buttons = () => [...layer.querySelectorAll('button')], land = b => { stop = b; for (const o of buttons()) o.tabIndex = o === b ? 0 : -1; };
  layer.addEventListener('focusin', e => land(e.target));
  layer.addEventListener('keydown', e => {
    const list = buttons(), i = list.indexOf(e.target), to = { ArrowUp: i - 1, ArrowLeft: i - 1, ArrowDown: i + 1, ArrowRight: i + 1, Home: 0, End: list.length - 1 }[e.key];
    if (to == null || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); list[Math.min(Math.max(to, 0), list.length - 1)].focus({ preventScroll: true });
  });
  const lay = (e, [a, b, c, d], rem, least = 0) => { const [w, h] = [c - a, d - b].map(v => Math.max(v * rem, least)); e.style.cssText = `left:${((a + c) * rem - w) / 2}px;top:${((b + d) * rem - h) / 2}px;width:${w}px;height:${h}px`; };
  return (spots, rem) => {
    const list = spots.filter(({ b }) => named(b.name)).sort((p, q) => p.b.y - q.b.y), held = layer.contains(document.activeElement);
    for (const [name, e] of all) if (!list.some(({ b }) => b.name === name)) { e.remove(); all.delete(name); }
    layer.hidden = !list.length;
    list.forEach(({ b, say, boxes: [name, pin] }, i) => {
      if (!all.has(b.name)) { const e = document.createElement('span'); e.dataset.beach = b.name; e.innerHTML = '<i></i><i></i><i class="exact"></i><button type="button" class="exact" aria-haspopup="dialog" tabindex="-1"></button>'; all.set(b.name, e); }
      const e = all.get(b.name), [wide, round, disc, button] = e.children, label = [b.name, say].filter(Boolean).join(', '); if (layer.children[i] !== e) layer.insertBefore(e, layer.children[i] ?? null);
      lay(wide, name, rem, 44); lay(round, pin, rem, 44); lay(disc, pin, rem); lay(button, name, rem); if (button.ariaLabel !== label) button.setAttribute('aria-label', label);
    });
    if (!stop?.isConnected) { stop = null; const [first] = buttons(); if (first) { land(first); if (held) first.focus({ preventScroll: true }); } } // the one the keys were on has gone, so they go back to the first
  };
}

/* ---------- The sums ---------- */
// The outlook as it is for one beach: everything's rated there and nowhere else. Of the shore's own, only those with somewhere to do them there are on.
export function atBeach(m, b) {
  const off = new Set([...m.off, 'pool', ...SHORE.filter(a => !isAt(a, b.name))]);
  return { ...m, kin: null, beaches: [b], off, only: b.name, plans: m.days.map(d => plan(d, m.f.at, [b], m.now, off, m.crafts)), acts: active([b], off, m.crafts) };
}
// Everything to do there, best first: how it rates right now, or at sunrise once it's dark, and when to go. Where the page already picks this beach for something, its time is the one to give.
export function going(m, b, order) {
  const one = atBeach(m, b), { all, at, day } = ratedAt(one), i = m.days.indexOf(day), here = p => p && (p.near ? p.near.includes(b.name) : p.beach?.name === b.name); // a kite's beach is that beach with the kite's own notes
  const best = (a, k) => { const p = finest(m, a, k); return here(p) ? p : finest(one, a, k); }, many = p => p && !p.none ? MANY[p.rating] ?? 0 : 0;
  return all.map(p => {
    const n = many(p), today = i ? null : best(p.activity, 0), next = best(p.activity, 1), stay = i ? next : today, later = many(next) > many(today) && many(today) < 2; // tomorrow only when today has nothing good left
    const top = later ? next : today, go = many(top) > n && !(later && n > 1) ? { ...top, i: +later } : null; // better to come. Once it's good, tomorrow can wait
    const on = !go && n && many(stay) === n && (stay.now || stay.from <= at + HOUR / 2); // or how long it stays like this
    return { p, day, go, until: on && !stay.now ? stay.to : null, peak: !!(on && stay.now) };
  }).sort((x, y) => many(y.p) - many(x.p) || order.indexOf(x.p.activity) - order.indexOf(y.p.activity));
}

/* ---------- In words ---------- */
// The top of the card has the wind, the waves and the tide, so a row leaves those figures out and says what they do there. What has a star or two says what's costing it the rest: the part of its score that's lowest.
const SAME = { heat: h => (h.feels ?? h.temp) < 30 ? 'Warm out' : 'Hot out', cold: () => 'Cool out', sun: h => `UV ${num(h.uv)}`, rain: () => 'Showers about' };
const HOLDS = {
  swim: { guards: (h, b) => GUARDED[b.name] ? 'No lifeguards' : 'Easy waves', wind: () => 'A bit choppy', waves: h => h.wave < 1.1 ? 'Hardly any waves' : 'On the rough side', ...SAME }, lake: { tide: ({ t, lake: l }) => (t - l.from) / (l.to - l.from) < .3 ? 'Just starting to fill' : 'Only a small tide', wind: () => 'A bit breezy', ...SAME },
  paddle: { wind: () => 'A bit breezy', flat: () => 'Not quite flat', tide: () => 'Tide’s low', ...SAME }, walk: { warm: () => 'Warm sand for paws', wind: () => 'A bit windy', ...SAME, tide: () => 'Not as much firm sand' },
  bank: { wind: () => 'A breezy paddle over', tide: h => h.tide > 1.2 ? 'Nearly washing over it' : 'Only just enough water', ...SAME, sun: () => 'No shade' }, // a paddle over to the sandbank
  sail: { wind: h => strength(h, 'sail'), tide: () => 'Tide’s low', rain: SAME.rain },
  // for a kite, a wing or a windsurfer, whose beach says which
  rig: { wind: (h, b) => strength(h, b.craft), gust: h => gusts(h), way: (h, b) => wayOf(h.dir, b.faces), lee: (h, b) => leeOf(b), rocks: () => ROCKY, room: (h, b) => b.craft === 'wing' ? 'Shallow for a foil' : 'Not much sand to launch from', waves: () => 'Big waves to get past', rain: SAME.rain },
}, FINE = { swim: 'Easy waves, light wind', lake: 'The sea’s running in', paddle: 'Flat water, light wind', walk: 'Firm sand', bank: 'Water all round, light wind' };
const strength = (h, kind) => { const [least, most] = windFor([kind]); return `${h.speed < (least + most) / 2 ? 'A bit light' : 'A bit strong'}. ${gusts(h)}`; };
const gusts = (h, to = 'to') => h.gust > h.speed + 1 ? `Gusts ${to} ${speed(h.gust)} ${unit()}` : 'Steady wind';
// The shore's own. Their cards' words do, unless it's the wind or the air that's costing a star. Riding and boating start with the wind's figures on theirs, so they have their own.
const COSTS = { ...SAME, wind: () => 'A bit windy', gust: h => gusts(h), tide: (h, a) => a === 'fish' ? 'Tide nearly slack' : 'Tide’s low' };
const ALONE = { bike: ({ steps }) => { const way = heading(steps); return !way ? 'Hardly any wind' : way === 'across' ? 'Wind across the path' : `Go ${way} first`; }, boat: ({ steps: [h], part, rating }) => rating === 'Great' ? h.speed < 4.5 ? 'Hardly any wind' : gusts(h, 'only reach') : part === 'wind' ? gusts(h) : '' };
function onShore(p) {
  const { activity: a, steps: [h], part } = p, [first, next] = p.say.split('. '), then = ALONE[a]?.(p) ?? (part === 'tide' || part === 'wind' && p.suits === 'wind' ? next : first);
  const said = p.rating === 'Great' || !ALONE[a] && /rain|sun|light/.test(part) || /^Feels/.test(first) && /heat|cold/.test(part) || part === 'wind' && /^Wind/.test(then);
  return said ? ALONE[a] ? then : p.say : [COSTS[part](h, a), then].filter(Boolean).join('. ');
}
export function because(p, b, day) {
  const { activity: a, steps: [h] } = p, kind = kindOf(p), k = b.lake && a === 'swim' ? 'lake' : b.bank && a === 'paddle' ? 'bank' : a === 'sail' && kind !== a ? 'rig' : a;
  if (p.rating === 'Poor') {
    if (p.part === 'tide' && a === 'walk') return 'Not enough firm sand';
    if (p.part === 'tide' && b.bank) return h.tide > 1.45 ? 'Waves over the top' : 'Not enough water';
    const say = p.few ?? whyNot(p, day, a !== 'swim' || !b.lake); return /^(Too gusty|Too hot|Weak)/.test(say) ? say : say.split(', ')[0];
  }
  if (a === 'surf') return cap(why([spread(a, p.steps, [b])[0]], p.steps).replace(/ keeps? it to .*$|\.$/, '').replace(/\d+\s(knots|km\/h) of wind/, 'the wind').replace(/the angle of the swell/i, 'the swell’s angle'));
  if (p.say) return onShore(p);
  const { beach, parts } = spread(a, p.steps, [b], a === 'sail' ? [kind] : undefined)[0], low = Object.keys(HOLDS[k]).reduce((x, y) => (parts[y] ?? 1) < (parts[x] ?? 1) ? y : x);
  return p.rating !== 'Great' ? HOLDS[k][low](h, beach) : FINE[k] ?? gusts(h);
}

// The wind there, as { words, does, dir }: how strong, and what it does to the beach. Nothing's onshore on a lake or a sandbank, and after dark the map's word for it is for sunrise, like the stars, so there's none.
function air(m, b) {
  const w = there(asHour(reading(m, null)), b); if (w.speed == null) return null;
  return calmAir(w) || w.dir == null ? { words: calmAir(w) ? 'Calm' : `${speed(w.speed)} ${unit()}`, does: '', ...w } : { ...w, words: `${speed(w.speed)} ${unit()} ${compass(w.dir)}`, does: b.lake || b.bank || ratedAt(m).dark ? '' : { onshore: 'Onshore', cross: 'Cross-shore', offshore: 'Offshore' }[relation(w.dir, b.faces)] };
}
// What's under its name: the sea, then the tide, on the Passage until it turns and off the beaches how it's going.
function sea(m, b) {
  const { wave, h } = reading(m, null), { turns, level, ocean } = m.tide ?? {}, flat = b.bank || FLAT.includes(b.name), next = flat && turns?.find(e => e.t > m.now), passage = next && tideAt({ turns, at: level }, m.now);
  const blows = b.lake ? 0 : air(m, b)?.speed; // the lake's too small for a chop to build
  const water = flat ? blows == null ? '' : blows < 8.5 ? 'Flat water' : blows < 12 ? 'A light chop' : 'Choppy water' : wave && `${num(wave.h, 1)} m waves${wave.dir == null ? '' : ` from the ${from(wave.dir)}`}`;
  const tide = b.lake ? cap(timed(b, h, m.beaches)) : !flat ? tideAt(ocean, m.now) : /now$/.test(passage) ? passage : next && `Tide ${next.high ? 'rising' : 'falling'} until ${at12(next.t)}`;
  return [water, tide].filter(Boolean).map(s => `<span>${s}.</span>`).join(' ');
}

/* ---------- Good to know ---------- */
// What doesn't change from day to day. The lifeguards, dogs, pools and playgrounds are from the council's page for each beach, and its lists of those with lifeguards and without. Its own pages say when they're on.
const GUARDED = { 'Wurtulla Beach': 'None here. Currimundi Beach has them in season.', 'Currimundi Beach': 'In season, from the tower on Watson Street.', 'Ballinger Beach': 'None here. Dicky Beach has them all year.', 'Dicky Beach': 'All year.', 'Moffat Beach': 'None here. Dicky and Kings have them all year.', 'Kings Beach': 'All year.', 'Bulcock Beach': 'Weekends, school holidays and public holidays, September to May.', 'Happy Valley': 'In season.' };
const KNOWN = {
  'Wurtulla Beach': [['Dogs', 'Off the lead all day, from Moondara Drive to the creek.']],
  'Currimundi Lake': [['Swimming', 'At its best while the tide runs in. The bigger the tide, the better.'], ['Gym', 'There’s a free one outdoors, by the lake.']],
  'Ballinger Beach': [['Dogs', 'Off the lead all day, from Gothic Parade to Ann Street.']],
  'Dicky Beach': [['Kids', 'A playground with shady trees, and a skate park.']],
  'Moffat Beach': [['Dogs', 'Off the lead from 4 pm to 8 am.']],
  'Shelly Beach': [['Rock pools', 'Plenty of big ones at low tide.'], ['Kids', 'A playground under a shade sail.'], ['Dogs', 'Off the lead from 4 pm to 8 am. From November to April, only north of Russell Street.']],
  'Kings Beach': [['Ocean pool', '25 m of sea water at the north end, and a wading pool for kids.']],
  'Bulcock Beach': [['The water', 'Sand has closed the old channel, so it’s more of a bay now.']],
  'Happy Valley': [['Kids', 'Shallow pools at low tide, and a big playground under a shade sail.']],
  'Golden Beach': [['The water', 'Bribie Island keeps the swell out.'], ['Sandbank', '300 m out. Paddle over around high tide.']],
  'Bribie Island North': [['Getting there', 'A long walk down the sand from Happy Valley, or a paddle.']],
  'Bribie Island South': [['Getting there', 'A paddle. The sea cut it off from the north in 2022.']],
  Sandbank: [['Getting there', '300 m from Golden Beach, on any kind of board.'], ['Tide', 'Best around high tide, with water all round.'], ['Shade', 'There’s none out there.']],
  'Diamond Head': [['The water', 'Bribie Island keeps the swell out.'], ['Boat ramp', 'Bells Creek ramp, for small boats, on June Street.'], ['Kids', 'Two playgrounds in Keith Hill Park, one under trees and one under a shade sail.']],
};
const LOCKED = [['Swimming', 'Better once big rain or a digger opens it and the tide can run in.'], ...KNOWN['Currimundi Lake'].slice(1)]; // the lake while its mouth's closed
const DIRECTORY = 'https://www.sunshinecoast.qld.gov.au/experience-sunshine-coast/beaches-and-parks/beaches-and-parks-directory/', PAGE = { 'Currimundi Lake': 'https://www.sunshinecoast.qld.gov.au/environment/rivers-and-coast/intermittently-closed-and-open-lakes-and-lagoons', 'Ballinger Beach': 'ballinger-beach-park', 'Happy Valley': 'happy-valley-beach', ...Object.fromEntries(['Wurtulla', 'Currimundi', 'Dicky', 'Moffat', 'Shelly', 'Kings', 'Golden'].map(n => [`${n} Beach`, `${n.toLowerCase()}-beach`])) };
const OVER = { sea: 'over the sea', strip: 'over Bribie’s low strip', hills: 'over the hills' };
// Three at most: for surfing, which wind's offshore there and what tide it likes, then the lifeguards and whatever's special. If there's room, what the sun comes up or goes down over there this week.
function facts(m, b) {
  const likes = LIKES[b.name], surf = spotsFor('surf').includes(b) ? [['Surfing', `Offshore in a ${from(b.faces + 180)}erly.${likes ? ` Better with ${likes[0][1] < likes.at(-1)[1] ? 'more' : 'less'} tide.` : ''}`]] : [];
  const mouth = b.lake && m.mouth, known = mouth?.open === false ? LOCKED : KNOWN[b.name] ?? [], seen = mouth ? [['The mouth', `${mouth.open ? 'Open' : 'Closed up with sand'} when last seen from space, ${fullDate(mouth.seen)}.`]] : [];
  const suns = ['sunrise', 'sunset'].map(k => { const e = m.skies.flat().find(e => e.key === k), over = e && b.sees?.find(([a, z]) => e.to >= a && e.to <= z)?.[2]; return over && `${k} ${OVER[over]}`; }).filter(Boolean);
  return [...surf, ...GUARDED[b.name] ? [['Lifeguards', GUARDED[b.name]]] : [], ...seen, ...known, ...suns.length ? [['View', `${cap(suns.join(', and '))}.`]] : []].slice(0, 3);
}

/* ---------- The card ---------- */
const SPACE = ['Bulcock Beach', 'Happy Valley', 'Bribie Island North', 'Bribie Island South', 'Sandbank']; // the sand has moved since the aerial photo, so these have some of this year's satellite picture in them
const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5V4M5.5 10.5L12 4l6.5 6.5"/></svg>';
const fill = (e, html) => { if (e.was !== html) e.innerHTML = e.was = html; };
// `order` is every activity in the page's own, `nameOf` what one's called, `late` whether what it's rated on is still on its way, and `when` a stretch of time in words.
export function beachcard(card, { order, nameOf, called, late, when }) {
  const $ = s => card.querySelector(s); let b = null, wind = null, blow = null, opened = 0, eyes = [], past = false, tint = '#fff', shots = null;
  card.addEventListener('click', e => { if (b && performance.now() - opened < 400) { e.stopImmediatePropagation(); e.preventDefault(); } }, true); // the second half of a double press on the map, which would shut it again

  function view(name) {
    shots?.stop(); shots = null; b = named(name); const file = `beach-${name.toLowerCase().replaceAll(' ', '-')}`, page = PAGE[name];
    return `<div class="sheet"><header><b aria-hidden="true">${name}</b><button class="close" type="button" aria-label="Close">${controlIcon('close')}</button></header>
      <div class="aerial">${pictures(name, `<picture><source type="image/avif" srcset="${file}.avif"><img src="${file}.webp" width="1200" height="600" alt="${name === 'Sandbank' ? 'The sandbank' : name} from the air"></picture>`, b.lake)}<p class="windy" aria-hidden="true"></p></div>
      <h2 id="card-name" tabindex="-1" autofocus><b>${name}</b><span class="unseen"></span><span class="sea"></span></h2><h3 class="when"></h3><ul class="doing"></ul>
      <div class="head"><h3>Good to know</h3>${page ? `<a href="${new URL(page, DIRECTORY)}" target="_blank" rel="noopener">Council’s page</a>` : ''}</div><dl class="know"></dl>
      <p class="credit">${credits(name)}<span class="sat"></span>Aerial photo © <a href="https://www.data.qld.gov.au/dataset/queensland-imagery-latest-state-program-public-basemap-service" target="_blank" rel="noopener">State of Queensland</a> 2022, <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener">CC BY-NC 4.0</a>, adapted</p></div>`;
  }
  const later = ({ until, peak, go }) => until ? `Until ${at12(until)}` : peak ? 'As good as today gets' : go ? `${go.i ? 'Tomorrow' : 'Today'}, ${when(go).replace(/^[A-Z]/, c => c.toLowerCase())}` : '';
  const [comma, stop] = [', ', '. '].map(s => `<span class="unseen">${s}</span>`), row = ({ p, day, ...rest }) => { // the stops are for reading it aloud
    const a = p.activity, none = lost(p), rated = none || p.rating === 'Poor' ? 'none' : p.rating.toLowerCase(), then = none ? '' : later(rest);
    const say = none ? late(a) ? '<span class="wait">Loading</span>' : 'No forecast right now' : because(p, b, day);
    return `<li><button type="button" data-do="${a}"><span class="disc ${rated}">${activityIcon(kindOf(p))}</span><b class="do">${a === 'sail' ? called(p) : nameOf(a)}</b>${comma}<span class="tag">${none ? '' : stars(p.rating)}</span>${stop}<span class="why">${say}</span>${then ? `${stop}<span class="next">${then}${rest.go ? ` ${stars(rest.go.rating)}` : ''}</span>` : ''}</button></li>`;
  };
  // Again whenever something changes. `title` says which moment the stars are for.
  function tell(m, title) {
    if (!m.beaches.includes(b)) return;
    wind = air(m, b); const { change: c } = m, none = '<li class="empty">Everything here is off.<button type="button" data-do="likes">Choose some</button></li>';
    fill($('.windy'), !wind ? '' : `${wind.dir == null || calmAir(wind) ? '' : `<i style="rotate:${Math.round(wind.dir + 180) % 360}deg">${ARROW}</i>`}<b>${wind.words}</b> ${wind.does}`); $('.windy').hidden = !wind;
    fill($('h2 .unseen'), `. ${wind ? `${[wind.words, wind.does.toLowerCase()].filter(Boolean).join(', ')}. ` : ''}`); fill($('.sea'), `${howFar(b)}${sea(m, b)}${c ? `<em>Southerly likely by ${at12(c.by)}${c.speed == null ? '' : `, about ${speed(c.speed)} ${unit()}`}.</em>` : ''}`);
    fill($('.when'), title); fill($('.doing'), going(m, b, order).map(row).join('') || none);
    fill($('.know'), facts(m, b).map(([part, text]) => `<div><dt>${part}</dt><dd>${text}</dd></div>`).join(''));
    const last = b.lake && m.mouth ? new Date(m.mouth.seen * 1000).getFullYear() : SPACE.includes(b.name) && 2026, year = last > 2026 ? `2026–${last % 100}` : last; fill($('.sat'), year ? `Contains modified <a href="https://dataspace.copernicus.eu/" target="_blank" rel="noopener">Copernicus Sentinel</a> data ${year}. ` : '');
    shots ??= swiping($('.aerial')); shots.tell(b.lake ? m.mouth : null);
    if (calm.matches) still();
  }

  // The wind over the photo, as it blows over the map. It rests while it's out of sight.
  const shut = () => { for (const e of eyes) e?.disconnect(); eyes = []; shots?.stop(); b = blow = wind = shots = null; past = false; }, still = () => blow?.blow(0, 0, wind, tint), fit = () => {
    const canvas = $('.aerial canvas'); if (!canvas) return shut(); // another card has taken its place
    const { clientWidth: W, clientHeight: H } = canvas, rem = parseFloat(getComputedStyle(document.documentElement).fontSize); if (!W || !H) return;
    tint = getComputedStyle(card).getPropertyValue('--gust') || '#fff'; blow = streaks(canvas, Math.round(W * H / rem ** 2 / 9)); blow.fit(W, H, rem, Math.min(devicePixelRatio || 1, 2)); shots?.fit(); if (calm.matches) still();
    eyes[1]?.disconnect(); eyes[1] = new IntersectionObserver(l => { const { boundingClientRect: r, rootBounds: k } = l.at(-1); past = !!k && r.bottom < k.top + 1; $('header').classList.toggle('past', past); }, { root: card, rootMargin: `${Math.round(-3.6 * rem)}px 0px 0px` }); eyes[1].observe($('h2 b')); // once the big name has gone under the top, a small one takes its place
  };
  function open() {
    opened = performance.now(); for (const img of card.querySelectorAll('.aerial img')) { const here = () => img.classList.add('here'); if (img.complete && img.naturalWidth) here(); else img.onload = here; } // until it comes, or with no signal, it's plain sea
    for (const e of eyes) e?.disconnect(); eyes = [new ResizeObserver(fit)]; eyes[0].observe($('.aerial'));
  }
  return { view, tell, open, close: shut, move(gone, at) { if (blow && !past && shots?.airy && !calm.matches) blow.blow(gone / 1000, at, wind, tint); } };
}
