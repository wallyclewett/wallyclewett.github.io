// What a UV number means, on three steps from sweet to roasty, and what to wear for it: three things when it's toasty and five when it's roasty, in little pictures, and in words for each thing you do.
import { uvBand, sunNext } from './words.js';
import { HOUR, at12, num } from './format.js';

// The steps are the World Health Organization's. The Cancer Council's advice here is all five from "toasty" up.
const cut = (d, w = 1.9) => `<path d="${d}" fill="none" stroke="var(--uv)" stroke-width="${w}"/>`, solid = d => `<path d="${d}"/>`; // `cut` is in the disc's own colour, so it looks cut out
const PICTURES = {
  shirt: ['Shirt', `<g class="billow">${solid('M17.6 10.4c1.3 2.3 3.7 3.5 6.4 3.5s5.1-1.2 6.4-3.5l6.7 2.7a3 3 0 0 1 1.7 1.8l4 11.7-5.7 2.1-3.7-6.9V36a2.4 2.4 0 0 1-2.4 2.4H17a2.4 2.4 0 0 1-2.4-2.4V21.8l-3.7 6.9-5.7-2.1 4-11.7a3 3 0 0 1 1.7-1.8z')}${cut('M14.6 22.4v-4.4M33.4 22.4v-4.4M6.2 23.7l6 2.2M41.8 23.7l-6 2.2', 1.5)}</g>`],
  sunscreen: ['Sunscreen', `<g class="squeeze">${solid('M20.2 7.5h7.6a1.4 1.4 0 0 1 1.4 1.4v4.4H18.8V8.9a1.4 1.4 0 0 1 1.4-1.4zM17.6 15h12.8c2 1 3.3 2.9 3.3 5.2v17.3a3.3 3.3 0 0 1-3.3 3.3H17.6a3.3 3.3 0 0 1-3.3-3.3V20.2c0-2.3 1.3-4.2 3.3-5.2z')}<text x="24" y="32.2">50+</text></g>`],
  hat: ['Hat', `<g class="doff">${solid('M14.2 26.2c.3-9 3.4-14.9 7-14.9 1.3 0 1.9.7 2.8.7s1.5-.7 2.8-.7c3.6 0 6.7 5.9 7 14.9 3.6.5 6.7 1.3 9 2.4-3.3 4.7-10.5 7.9-18.8 7.9S8.5 33.3 5.2 28.6c2.3-1.1 5.4-1.9 9-2.4z')}${cut('M14.7 24.3c2.7 1.3 5.8 1.9 9.3 1.9s6.6-.6 9.3-1.9', 2.3)}</g>`],
  sunnies: ['Sunnies', `${solid('M4.8 17.3c5.6-1.2 11.6-1.3 16.3-.2 1.9.4 3.9.4 5.8 0 4.7-1.1 10.7-1 16.3.2v3.1c-1 .3-1.5.9-1.7 2.1-1.1 6.3-3.8 9-8.5 9-4.3 0-6.8-2.6-7.7-8-.3-1.6-.7-2.2-1.3-2.2s-1 .6-1.3 2.2c-.9 5.4-3.4 8-7.7 8-4.7 0-7.4-2.7-8.5-9-.2-1.2-.7-1.8-1.7-2.1z')}<g class="glint">${cut('M12 26.8l4.8-6.4M32.3 26.8l4.8-6.4', 2)}</g>`],
  shade: ['Shade', `<g class="sway">${solid('M24 8.3c9.7 0 17.3 6.7 18.3 15.9-2-1.6-4.3-1.6-6.1.2-1.9-1.9-4.3-1.9-6.1 0-1.9-1.9-4.3-1.9-6.1 0-1.9-1.9-4.3-1.9-6.1 0-1.9-1.9-4.3-1.9-6.1 0-1.8-1.8-4.1-1.8-6.1-.2C6.7 15 14.3 8.3 24 8.3z')}${cut('M24 9.5c-3.7 3.3-5.8 8.3-6.1 14.6M24 9.5c3.7 3.3 5.8 8.3 6.1 14.6', 1.5)}<path d="M24 24v15" fill="none" stroke="currentColor" stroke-width="2.6"/></g><path d="M12.5 40.3c3.5-1.5 7.5-2 11.5-2s8 .5 11.5 2" fill="none" stroke="currentColor" stroke-width="2.6"/>`],
};
const FOR = { toasty: ['shirt', 'sunscreen', 'hat'], roasty: ['shirt', 'sunscreen', 'hat', 'sunnies', 'shade'] };
export const wardrobe = key => FOR[key] ? `<ul class="wear uv-${key}" aria-label="What to wear">${FOR[key].map(k => `<li><svg viewBox="0 0 48 48" aria-hidden="true">${PICTURES[k][1]}</svg>${PICTURES[k][0]}</li>`).join('')}</ul>` : '';
// The number on a bar of the three steps, each as long as the numbers in it, and what it'll do to you. It's as strong here in summer as the far end of the bar.
const STEPS = [['sweet', 'Sweet', '0 to 2', 'You’re sweet. No hat needed.'], ['toasty', 'Toasty', '3 to 7', 'You’ll get toasted. Cover up, and find some shade.'], ['roasty', 'Roasty', '8 and up', 'You’ll get roasted. Cover up, and keep out of the midday sun if you can.']], END = 14;
export const scale = uv => { const { key } = uvBand(uv); return `<div class="scale"><ol>${STEPS.map(([k, name, from]) => `<li class="uv-${k}"${k === key ? ' aria-current="true"' : ''}><b>${name}</b> <span>${from}</span></li>`).join('')}</ol><i class="uv-${key}" style="left:${(100 * Math.min(Math.max(uv, .35) + .5, END - .35) / END).toFixed(1)}%" aria-hidden="true"></i></div><p class="means">${STEPS.find(s => s[0] === key)[3]}</p>`; };
// From the Cancer Council's own page on using it.
export const SUNSCREEN = '<p class="slather">Sunscreen goes on 20 minutes before, then every two hours. <a href="https://www.cancer.org.au/cancer-information/causes-and-prevention/sun-safety/sunscreen/advice" target="_blank" rel="noopener">Cancer Council</a></p>';

const DRY = ['Wear a shirt, hat and sunscreen.', 'Wear long sleeves, a hat, sunnies and sunscreen.'];
const WEAR = { // toasted, then roasted
  surf: ['Wear a rashie and sunscreen.', 'Wear a rashie and sunscreen, with zinc on your face.'], swim: ['Wear a rashie and sunscreen.', 'Wear a rashie and sunscreen, and find some shade once you’re out.'], pool: Array(2).fill('Wear a rashie and sunscreen, or wait for the shade.'),
  run: ['Wear a hat and sunscreen.', 'Wear a hat, sunnies and sunscreen.'], bike: ['Wear sleeves and sunscreen.', 'Wear long sleeves, sunnies and sunscreen.'], play: ['Put hats and sunscreen on everyone.', 'Put hats, long sleeves and sunscreen on everyone.'],
};
// How the sun will treat you doing `a` from `t`, for its card. Nothing while it's sweet and staying that way.
export function sunny(a, t, at) {
  const { uv, pool } = at(t); if (uv == null || a === 'pool' && pool.share > .5) return null;
  const { key } = uvBand(uv), next = sunNext(t, at), soon = next && next.t < t + 2.5 * HOUR && { then: next.key, when: at12(next.t) }, [toasted, roasted] = WEAR[a] ?? DRY; // about as long as you'd be out
  const part = `UV ${num(Math.max(0, uv))}`; // the number the page shows, then what it'll do to you
  if (key === 'sweet') return soon && { part, head: `You’re sweet until ${soon.when}`, text: `After that, ${toasted[0].toLowerCase()}${toasted.slice(1)}` };
  if (key === 'toasty') return { part, head: !soon ? 'You’ll get toasted' : soon.then === 'sweet' ? `You’ll get toasted until ${soon.when}` : `You’ll get toasted, then roasted from ${soon.when}`, text: soon?.then === 'roasty' ? roasted : toasted };
  return { part, head: soon ? `You’ll get roasted, then toasted from ${soon.when}` : 'You’ll get roasted', text: roasted, warn: true };
}
