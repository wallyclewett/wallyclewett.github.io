// The pictures along the top of a beach's card: a photo or two to show it off, then the beach from the air with its wind blowing over it, and for the lake the newest clear look from space.
// Swipe from one to the next, press the arrows, or use the arrow keys. A beach with only the one has nothing to swipe.
import { calm } from './calm.js';
import { controlIcon } from './weather-icons.js';
import { fullDate } from './format.js';
import { SEEN, VIEW, colours } from './mouth.js';

// Each photo is [its file, what's in it, who took it, where it's kept, its licence]. They've all been cropped to fit.
const PHOTOS = {};
const { round, min, max } = Math, link = (url, words) => `<a href="${url}" target="_blank" rel="noopener">${words}</a>`;
const licence = code => { const [kind, v] = code.split(' '); return kind === 'CC0' ? link('https://creativecommons.org/publicdomain/zero/1.0/', 'CC0') : link(`https://creativecommons.org/licenses/${kind.toLowerCase()}/${v}/`, `CC ${kind} ${v}`); };
export const credits = name => { const list = PHOTOS[name] ?? []; return list.length ? `${list.length > 1 ? 'Photos' : 'Photo'} by ${list.map(([, , by, page, code]) => `${link(page, by)} (${licence(code)})`).join(' and ')}, cropped. ` : ''; };

// `air` is the picture from above. The wind goes over that one and no other, as it's the only one that's a map.
export function pictures(name, air, lake) {
  const all = [
    ...(PHOTOS[name] ?? []).map(([file, alt]) => ['photo', `<picture><source type="image/avif" srcset="${file}.avif"><img src="${file}.webp" width="1200" height="600" alt="${alt}"></picture>`]),
    ['air', `${air}<canvas></canvas>`], ...lake ? [['space', '<div><img alt="" width="120" height="60"><i></i></div><figcaption></figcaption>']] : [],
  ], many = all.length > 1, turn = (way, words) => `<button class="turn ${way}" type="button" aria-label="${words} picture">${controlIcon(way)}</button>`;
  return `<div class="pics"${many ? ' role="group" aria-roledescription="gallery" aria-label="Pictures" tabindex="0"' : ''}>${all.map(([kind, html], i) => `<figure class="${kind}"${many ? ` role="group" aria-label="${i + 1} of ${all.length}"` : ''}>${html}</figure>`).join('')}</div>${many ? `${turn('back', 'Previous')}${turn('next', 'Next')}<p class="dots" aria-hidden="true">${all.map(() => '<i></i>').join('')}</p>` : ''}`;
}

/* ---------- The lake from space ---------- */
// The page comes with one, from the same pass as SEEN. Once there's a newer clear look it's fetched when somebody swipes to it, and kept, so that only happens once for each.
let kept = { ...SEEN, src: 'lake-from-space.webp' }; try { const k = JSON.parse(localStorage.getItem('lake')); if (k?.src && k.seen > kept.seen) kept = k; } catch { /* nothing kept, or unreadable */ }
async function newest({ open, seen, pass }) {
  const c = Object.assign(document.createElement('canvas'), { width: VIEW.wide, height: VIEW.high }), rgb = await colours(pass), d = new ImageData(VIEW.wide, VIEW.high);
  for (let i = 0, j = 0; j < d.data.length; j++) d.data[j] = j % 4 === 3 ? 255 : rgb[i++];
  c.getContext('2d').putImageData(d, 0, 0); kept = { open, seen, pass, src: c.toDataURL('image/webp', .92) };
  try { localStorage.setItem('lake', JSON.stringify(kept)); } catch { /* private mode, or full */ }
}

/* ---------- Swiping ---------- */
// Wires up the pictures in `box`. `airy` is whether the one from above can be seen, `fit` keeps its place when the card changes shape, and `tell` hears about the lake.
export function swiping(box) {
  const strip = box.querySelector('.pics'), figures = [...strip.children], dots = box.querySelectorAll('.dots i'), [back, next] = box.querySelectorAll('.turn'), space = strip.querySelector('.space'), seen = new Set(); let on = -1, mouth = null, busy = false;
  const look = () => { if (!space) return; const [img, say] = [space.querySelector('img'), space.querySelector('figcaption')], when = fullDate(kept.seen), state = kept.open ? 'open' : 'closed up with sand';
    if (img.getAttribute('src') !== kept.src) img.src = kept.src; img.alt = `Currimundi Lake from space on ${when}. Its mouth is ${state}.`; say.textContent = `From space, ${when}`;
    if (!seen.has(space) || busy || !mouth?.pass || mouth.pass === kept.pass || mouth.seen < kept.seen) return;
    busy = true; newest(mouth).then(look, () => {}).finally(() => busy = false); // no signal, perhaps: the last one stays up, with its own date
  };
  const mark = () => {
    const i = min(max(round(strip.scrollLeft / strip.clientWidth) || 0, 0), figures.length - 1); if (i === on) return; on = i; box.dataset.showing = figures[i].className; if (!back) return;
    dots.forEach((e, k) => e.classList.toggle('on', k === i)); const held = document.activeElement; back.hidden = !i; next.hidden = i === figures.length - 1; if (held?.hidden) strip.focus({ preventScroll: true }); // the arrow that was pressed has gone, so the keys stay with the pictures
  };
  const go = (i, smooth = !calm.matches) => strip.scrollTo({ left: min(max(i, 0), figures.length - 1) * strip.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
  strip.addEventListener('scroll', mark, { passive: true }); back?.addEventListener('click', () => go(on - 1)); next?.addEventListener('click', () => go(on + 1));
  if (back) box.addEventListener('keydown', e => { const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!way || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); go(on + way); });
  const eye = new IntersectionObserver(l => { for (const { target, intersectionRatio: part } of l) seen[part > .02 ? 'add' : 'delete'](target); look(); }, { root: strip, threshold: [0, .03] }); for (const f of figures) eye.observe(f); // the next one along touches the edge, and that isn't being seen
  mark(); look();
  return { get airy() { return seen.has(strip.querySelector('.air')); }, fit: () => { if (on > 0) go(on, false); }, tell: m => { mouth = m; look(); }, stop: () => eye.disconnect() };
}
