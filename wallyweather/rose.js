// The compass: how strong the wind is, and an arrow on the side it comes from. The map has one, and so does the iPhone app's first screen.
import { compass, speed, unit } from './format.js';

export const R = 4.6; // its size, in rem
const { sin, cos, PI } = Math;

// About its own middle, `rem` dots to one rem.
export function rose(rem) {
  let ring = '';
  for (let a = 0; a < 360; a += 10) ring += `<path d="M0 ${-R * rem}V${(-R + (a % 90 ? a % 30 ? .28 : .45 : .7)) * rem}" transform="rotate(${a})" stroke-width="${(a % 30 ? .07 : .13) * rem}"/>`;
  return `<circle r="${R * rem}" class="dial"/><g class="ticks">${ring}</g>
      ${['N', 'E', 'S', 'W'].map((n, i) => { const a = i * PI / 2, d = (R - 1.2) * rem; return `<text class="point" x="${sin(a) * d}" y="${-cos(a) * d + .33 * rem}">${n}</text>`; }).join('')}
      <g class="needle"><path d="M0 ${(-R + 1.15) * rem}L${1.05 * rem} ${(-R - .7) * rem}q${-1.05 * rem} ${.55 * rem} ${-2.1 * rem} 0z"/></g>
      <text class="knots" y="${1.05 * rem}"></text><text class="from" y="${2.3 * rem}"></text>`;
}

export const calmAir = w => !w || w.speed < 1; // too light to come from anywhere

let turn = 0; // where the arrow last pointed, so it goes the short way round
export function aim(g, w) {
  const still = calmAir(w), put = (c, text) => { g.querySelector(c).textContent = text; }, needle = g.querySelector('.needle');
  put('.knots', w ? speed(w.speed) : '–');
  put('.from', `${unit() === 'kn' ? 'knots' : 'km/h'}${still ? '' : ` ${compass(w.dir)}`}`);
  needle.style.opacity = still || w.dir == null ? 0 : 1;
  g.querySelectorAll('.point').forEach((n, i) => { n.style.opacity = !still && w.dir != null && Math.abs((w.dir - i * 90 + 540) % 360 - 180) < 13 ? 0 : 1; }); // the arrow takes the letter's place
  if (w?.dir != null) { turn += ((w.dir - turn + 540) % 360 + 360) % 360 - 180; needle.style.transform = `rotate(${turn}deg)`; }
}
