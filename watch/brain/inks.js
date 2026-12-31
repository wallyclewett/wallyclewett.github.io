// Every colour the watch uses, by name, so one drawing does for all three ways it can be shown: in full colour, in one colour (the watch paints what's
// marked `tint` in yours and the rest white, so only how solid each is matters), and dimmed, when your wrist is down. An old one is in full colour too, with its time where "Now" was.
const TABLE = {
  ink: ['#ffffff', 1, '#e8eef1'], soft: ['#a9bfcc', .72, '#8295a1'], back: ['#000000', 0, '#000000'],
  go: ['#35d3a2', 1, '#2aa680'], wind: ['#ff914f', .8, '#c4713f'], warn: ['#ffa36b', 1, '#cc8256'], sun: ['#ffd166', .9, '#c79a43'],
  ring: ['#5f7886', .42, '#46586480'], rule: ['#3b4d59', .3, '#2a3740'], band: ['#35d3a238', .2, '#35d3a226'], under: ['#ffffff1c', .1, '#ffffff10'],
  lit: ['#ffffff', 1, '#e8eef100', '#ffffff00'], litsoft: ['#a9bfcc', .72, '#8295a100', '#a9bfcc00'], litgo: ['#35d3a2', 1, '#2aa68000', '#35d3a200'], low: ['#ffffff00', 0, '#e8eef1', '#ffffff'], // the first three only show while it's now, and the last once it isn't
  star: ['#ffbd3e', 1, '#cc9732'], unlit: ['#8a7750', .5, '#5f5238'], bright: ['#ffffff', 1, '#d9dfe2'],
  disc0: ['#2b3c49', .16, '#1b2730'], disc1: ['#2a6a58', .26, '#1b4539'], disc2: ['#0c8a68', .36, '#0a5f49'], figure: ['#ffffff', 1, '#d9e4e0'], idle: ['#9fb2be', .6, '#6f828e'],
  bar1: ['#3f8f78', .5, '#2a5f50'], bar2: ['#35d3a2', 1, '#2aa680'],
  swell: ['#3d97d1', .55, '#2c6f9b'], under2: ['#1a7dba70', .16, '#0f507870'],
  air: ['#0b2839', .13, '#06151f'], sea: ['#1a7dba', .36, '#0f5078'], foam: ['#58b1e6', .7, '#3f86b0'], up: ['#8fd0f5', 1, '#5fa3c9'],
  dusk: ['#2b2350', .1, '#15112a'], dusk2: ['#a04a62', .2, '#4d2230'], dusk3: ['#ff9f55', .3, '#a85f2c'], 
  dawn: ['#274a78', .1, '#122438'], dawn2: ['#8f7fa8', .2, '#443c50'], dawn3: ['#ffc58a', .3, '#a87f56'], night: ['#123a5c', .22, '#0a2134'],
  slate: ['#14232d', 0, '#0a1217'], deep: ['#0a2a45', 0, '#051522'], evening: ['#2a1f48', 0, '#150f24'], morning: ['#183453', 0, '#0c1a2a'], good: ['#0a3f33', 0, '#051f1a'], swing: ['#54280f', 0, '#2a1408'], // behind a card, where there is one
};
const white = o => `#ffffff${Math.round(o * 255).toString(16).padStart(2, '0')}`;
export const INKS = { colour: {}, tint: {}, dim: {}, old: {} };
for (const [name, [colour, solid, dim, old = colour]] of Object.entries(TABLE)) { INKS.colour[name] = colour; INKS.tint[name] = white(solid); INKS.dim[name] = dim; INKS.old[name] = old; }
