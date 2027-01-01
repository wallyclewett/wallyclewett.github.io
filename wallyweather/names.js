// Finds each beach's name a clear spot on the map. Everything here is in rem, across and down the map.
import { ratedAt, its, banked } from './ahead.js';
import { whyNot } from './words.js';
import { at12, shortDay } from './format.js';

const LEFT = ['Wurtulla Beach', 'Currimundi Lake', 'Currimundi Beach', 'Ballinger Beach', 'Dicky Beach', 'Moffat Beach', 'Bulcock Beach']; // names that would rather sit to the left of their beach
const { abs, min, max } = Math, sum = (l, f) => l.reduce((s, v) => s + f(v), 0);
const hit = (a, b) => max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1])); // how much two boxes overlap. Each is [left, top, right, bottom]
const GRAZE = .1; // what any overlap at all counts for on the outer levels, as if it were this much bigger

// The sandbank's tide, with why to stay put (`no`) when the weather's too poor for the paddle over while the tide's up. `t` is the moment on show, or null for right now. Leave it out for all of day `i`.
export function bankOn(m, bank, t, i = +(bank?.from >= m.days[1].start)) {
  const one = bank && banked(m), p = one && its(bank.on && t !== undefined ? ratedAt(one, t).all : one.plan(i), 'paddle'); // it's a beach like any other, so this is the paddle there
  return p?.rating === 'Poor' && p.steps?.length && /storm|gust|wind|rain/.test(p.part) ? { ...bank, no: whyNot(p, null, true).split(',')[0].toLowerCase() } : bank;
}
// What to say under the names of the places that go by the tide: while it's on, before it starts, and when that's not until the next day, such as "fills Wed 10 am".
const TIMES = { lake: ['filling until', 'fills from', 'fills '], bank: ['until', 'from', ''], walk: ['dog walk until', 'dog walk from', 'dog walk '] };
export function timed(b, now, beaches) { // the dog walk is at the first of the `beaches` that take dogs
  const k = b.lake ? 'lake' : b.bank ? 'bank' : b === beaches.find(q => q.dogs) ? 'walk' : '', s = now[k];
  return !s ? '' : s.no ? s.no : s.on ? `${TIMES[k][0]} ${at12(s.to)}` : s.next ? `${TIMES[k][2]}${shortDay(s.from)} ${at12(s.from)}` : `${TIMES[k][1]} ${at12(s.from)}`;
}
// The same for a whole day to come: whatever is on an hour after sunrise, or next before sunset.
export function timesOn(d, at) {
  const h = at(d.rise + 3600), by = s => s && (s.no || s.from < d.set) ? s : null;
  return { lake: by(h.lake), bank: by(h.bank), walk: by(h.walk) };
}

// A name can go beside its beach, a little higher or lower, or right above or below: off the pins, the other names and whatever is in `taken`.
// `sea` has the lines and words of each third (borders.js), when they're on the map.
// `list` has a beach (`b`) with where it is (`x`, `y`), how many pins it has (`n`), what goes under its name (`say`) and how wide its words are (`long`).
// A long name can have a shorter one too, for when there's no room (`b.brief`): give `slim`, how wide that is with what goes under it, and it's used.
// `first`, `last` and `low` are where names can start, end and finish, `disc` is a pin: its reach, the step to the next one and the gap to a name,
// and `shifts` how far up or down a name can go beside its beach.
export function arrange(list, { taken, sea = [], first, last, low, disc: { reach, step, gap }, shifts = [0, -.85, .85] }) {
  // Where two beaches are close, a pin moves up or down the coast a little so it doesn't cover its neighbour.
  list = list.map(o => ({ ...o })).sort((a, b) => a.y - b.y);
  for (let n = 0; n < 6; n++) list.forEach((a, i) => list.slice(i + 1, i + 3).forEach(b => {
    const apart = a.n && b.n ? 2 * reach - .1 : a.n || b.n ? reach + .5 : 0, across = abs(a.x - b.x), short = across < apart ? Math.sqrt(apart ** 2 - across ** 2) - (b.y - a.y) : 0;
    if (short > .01) { const share = a.n && b.n ? short / 2 : short; if (a.n) a.y -= share; if (b.n) b.y += share; }
  }));
  const all = [...taken, ...sea], wide = sea.length > 0; // with the thirds on the map it's more crowded, so icons keep off everything too, and a name above or below its beach can line up with one side of it or sit a touch lower
  const lap = wide ? (a, b) => { const v = hit(a, b); return v && v + GRAZE; } : hit; // and there, two things that only just touch are still worth moving apart
  const options = list.map(o => {
    const { b, n, say, x, y } = o, more = step * max(0, n - 1), near = (n ? gap : .8) + more, r = n ? reach : .45, deep = say ? .2 : .75;
    return [[b.name, o.long, 0], ...o.slim ? [[b.brief, o.slim, 1.5]] : []].flatMap(([words, long, extra]) => {
      const choice = (side, tx, ty, a, cost, named = side) => { // `side` is where the pins go, `named` the name, `ty` its first line's foot, and `a` where `tx` falls along it
        const from = tx - long * a, name = [from, ty - .85, from + long, ty + (say ? 1.3 : .25)], pin = [min(x, x + side * more) - r, y - r, max(x, x + side * more) + r, y + r];
        const off = max(0, first - from) + max(0, from + long - last) + max(0, name[3] - low);
        return { ...o, words, tx, ty, a, side, boxes: [name, pin], cost: cost + extra + (named < 0 === LEFT.includes(b.name) ? 0 : .8) + 20 * off + 9 * sum(all, t => lap(name, t) + (wide ? lap(pin, t) : 0)) };
      };
      return [1, -1].flatMap(side => [
        ...shifts.map(shift => choice(side, x + side * near, y + shift + (say ? -.12 : .32), side > 0 ? 0 : 1, abs(shift) / 2)),
        choice(side, x + side * more / 2, y - r - 1.35 + deep * .5, .5, .7), choice(side, x + side * more / 2, y + r + .95, .5, .75),
        ...wide ? [choice(side, x - side * r, y - r - 1.35 + deep * .5, side < 0 ? 1 : 0, .9), choice(side, x - side * r, y + r + .95, side < 0 ? 1 : 0, .95), choice(side, x + side * more / 2, y + r + 1.65, .5, 1)] : [],
        ...n > 1 ? shifts.map(shift => choice(side, x - side * gap, y + shift + (say ? -.12 : .32), side < 0 ? 0 : 1, .4 + abs(shift) / 2, -side)) : [], // the name one way and the pins the other
      ]);
    }).sort((a, b) => a.cost - b.cost);
  }).sort((a, b) => b[0].cost - a[0].cost); // the hardest to place goes first
  // Only neighbours get in each other's way: those whose names could reach each other, wherever they went.
  const spans = options.map(l => l.flatMap(o => o.boxes).reduce((a, b) => [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])])), near = spans.map(([a, b, c, d], i) => spans.map((_, j) => j).filter(j => j !== i && hit([a, b - .5, c, d + .5], spans[j])));
  const lost = (o, p) => { const [a, b, c, d] = o.boxes[0], far = o.y > b && o.y < d ? .75 : 1.5; return wide && hit([a - far, b + .4, c + far, d - .4], p.boxes[1]) ? 1.5 : 0; }; // a name that ends beside another beach's pin looks like that one's, and more so when its own is above or below it
  const touch = (o, p) => 9 * sum(o.boxes, a => sum(p.boxes, b => lap(a, b))) + lost(o, p) + lost(p, o), clash = options.map((l, i) => options.map((m, j) => j > i && near[i].includes(j) ? l.map(o => m.map(p => touch(o, p))) : null));
  const cost = (i, a, j, b) => (i < j ? clash[i][j]?.[a][b] : clash[j][i]?.[b][a]) ?? 0, meet = (i, j) => clash[min(i, j)][max(i, j)]?.some(l => l.some(v => v));
  // It finds the best mix for each cluster of names on its own.
  const clusters = options.reduce((all, _, i) => { const by = all.filter(g => g.some(j => meet(i, j))); return [...all.filter(g => !by.includes(g)), [...by.flat(), i]]; }, []), mix = [];
  for (const g of clusters) {
    let best = { cost: Infinity }, tries = 4000; // the first few hundred nearly always have it
    (function seek(n, chosen, sofar, left) { // `left` is what each choice would cost the names still to place, clashes and all
      if (!left.length) { best = { chosen, cost: sofar }; return; }
      const [here, ...later] = left;
      for (const k of here.map((_, k) => k).sort((a, b) => here[a] - here[b])) { // tries the likely ones first, and gives up on any mix that can't win
        if (tries-- < 0 && best.chosen) return;
        const now = sofar + here[k], next = later.map((l, j) => l.map((v, m) => v + cost(g[n], k, g[n + 1 + j], m)));
        if (now + sum(next, l => min(...l)) < best.cost - 1e-6) seek(n + 1, [...chosen, k], now, next);
      }
    })(0, [], 0, g.map(i => options[i].map(o => o.cost)));
    best.chosen.forEach((k, n) => { mix[g[n]] = options[g[n]][k]; });
  }
  // Then it eases them apart: any name with a roomier spot takes it.
  const close = (o, p) => { const [a, b, c, d] = o.boxes[0], [e, f, g, h] = p.boxes[0], q = o.boxes[1]; return .4 * hit([a, b - .5, c, d + .5], p.boxes[0]) + 4 * (hit([a - .4, b, c + .4, d], p.boxes[1]) + hit([e - .4, f, g + .4, h], q)); };
  for (let n = 0; n < 4; n++) options.forEach((l, i) => {
    const price = o => o.cost + near[i].reduce((s, j) => s + touch(o, mix[j]) + close(o, mix[j]), 0);
    mix[i] = l.map(o => [price(o), o]).reduce((a, b) => b[0] < a[0] - 1e-6 ? b : a, [price(mix[i]), mix[i]])[1];
  });
  return mix;
}
