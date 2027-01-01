// The thirds of the coast on the map (thirds.js): a thin line across the sea where one ends and the next starts, and on the water beside it each one's name and its own wind.
// Only the outer two levels have them. The closer two lie wholly in the South, and the compass speaks for it.
import { BORDERS, BESIDE } from './levels.js';
import { calmAir } from './rose.js';
import { compass, speed, unit } from './format.js';

const NAMES = ['North', 'Central', 'South'], COAST = [-2600, 860], { max } = Math; // `COAST` is how far east the land goes at each border, in metres
// Each one's wind, from the north down. `w` is the Passage's, which is the South's and the compass's. The airport's own is in its `by`: that's Central's, and the North's too until the forecast up the coast has given the North its own, `north` (upcoast.js).
const three = (w, north) => w?.by ? [north ?? w.by.airport, w.by.airport, w].map(({ speed, dir }) => ({ speed, dir: dir ?? w.dir })) : []; // the airport gives no direction in light, shifting air
const words = w => w ? [speed(w.speed), ` ${unit()} ${calmAir(w) ? '' : compass(w.dir)}`.trimEnd()] : ['', '–']; // the same as the compass: a number even when it's calm, and a dash when nobody knows

export function borders(long) { // `long` says how wide words are, in rem
  let lines = [], labels = [];
  const turns = [0, 0, 0]; // where each arrow last pointed, so it goes the short way round
  const html = `<linearGradient id="shoal"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".25" stop-color="#fff"/></linearGradient>${BORDERS.map(() => '<rect class="border" fill="url(#shoal)"/>').join('')}${
    NAMES.map(name => `<g class="third"><text>${name}</text><text class="own"><tspan></tspan><tspan></tspan></text><g><path class="to" d="M0-9L6.5 7.5 0 4-6.5 7.5z"/></g></g>`).join('')}`;

  // Where they go at a level, in rem. `X` and `Y` turn metres into rem, the sea stops at `over`, `low` and `edge`, and the buttons' corner starts at `left` and `top`. It gives back the boxes everything else should keep off.
  function fit(level, { X, Y, over, low, edge, corner: [left, top] }) {
    const at = BORDERS.map(Y), shown = at.map(y => level > 1 && y > over + BESIDE - .7 && y < low - BESIDE + .7), wide = unit() === 'kn' ? 6.6 : 7.8; // as wide as a wind and its arrow get
    lines = at.map((y, i) => shown[i] && { y, from: X(COAST[i]) + .9, to: y + .3 > top ? left : edge });
    labels = NAMES.map((_, i) => { // each is under the line it starts at, and the furthest north that's showing is over the line where it ends
      const y = shown[i - 1] ? at[i - 1] + 1.45 : shown[i] ? at[i] - 2.05 : null;
      return y == null ? null : { x: y + 1.6 > top && y - 1 < low ? left : edge - 1.25, y };
    });
    return [...lines.filter(Boolean).map(l => [l.from, l.y - .2, l.to, l.y + .2]), ...labels.filter(Boolean).flatMap(({ x, y }) => [[x - 3.7, y - 1, x, y + .3], [x - wide, y + .3, x, y + 1.7]])];
  }

  // `w` and `north` are the winds, as above, and `boxes` are the names and icons, which each line starts clear of.
  function draw(g, rem, w, north, boxes) {
    const all = three(w, north);
    g.querySelectorAll('.border').forEach((e, i) => {
      const l = lines[i]; e.style.display = l ? '' : 'none'; if (!l) return;
      const from = max(l.from, ...boxes.filter(b => b[1] < l.y + .15 && b[3] > l.y - .15 && b[0] < l.to).map(b => b[2] + .6));
      for (const [k, v] of Object.entries({ x: from, y: l.y - .05, width: max(l.to - from, 0), height: .1 })) e.setAttribute(k, (v * rem).toFixed(1));
    });
    g.querySelectorAll('.third').forEach((e, i) => {
      const l = labels[i], wind = all[i], dir = wind?.dir, said = words(wind), [, text, beside] = e.children, to = beside.firstChild;
      if (dir != null) turns[i] += ((dir + 180 - turns[i] + 540) % 360 + 360) % 360 - 180; // it points the way the wind's going
      to.style.transform = `rotate(${turns[i]}deg)`; to.style.opacity = calmAir(wind) || dir == null ? 0 : 1;
      if (l) {
        said.forEach((s, n) => { text.children[n].textContent = s; }); text.setAttribute('y', 1.4 * rem); e.setAttribute('transform', `translate(${(l.x * rem).toFixed(1)} ${(l.y * rem).toFixed(1)})`);
        beside.setAttribute('transform', `translate(${(-(long(said[0], 1.5, 600, '"Barlow Semi"') + long(said[1], .95, 500) + .85) * rem).toFixed(1)} ${(.95 * rem).toFixed(1)}) scale(${(.06 * rem).toFixed(3)})`);
      }
      e.style.display = l ? '' : 'none'; // last, so its arrow is in place and pointing the right way when it turns up
    });
  }

  return { html, fit, draw,
    say: (w, north) => labels.map((l, i) => l && i < 2 ? ` ${NAMES[i]} ${words(three(w, north)[i]).join('')}.` : '').join(''), // for screen readers, which already have the South's: it's the Passage's
    winds: (w, north, level, Y) => level > 1 && w?.by ? three(w, north).map((o, i) => ({ ...o, to: i < 2 ? Y(BORDERS[i]) : Infinity })) : w }; // for the streaks: each third's own, and how far down the map it goes
}
