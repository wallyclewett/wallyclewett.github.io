// The colours of each look: the phone's light and dark modes, its one-colour Home Screens, and the Lock Screen.
// The last two only show how solid something is, so there everything is white, and a disc is pale glass with its figure solid on top.
import { faint } from '../../apple-tv/brain/scene.js';

const WHITE = '#ffffff', glass = o => faint(WHITE, o);
const tones = (good, fair, poor, figure, dim = figure) => ({ great: [good, figure], good: [good, figure], fair: [fair, figure], poor: [poor, dim], none: [poor, dim] }); // the disc, then the figure on it
const pills = (great, on, good, by, edge) => ({ great: { f: great, ink: on }, good: { f: good, ink: by }, fair: { edge } }); // the rating beside a name. A poor one is only words

export const LOOKS = {
  light: {
    paper: '#f5f9fa', ink: '#0a2233', soft: '#48616f', rule: '#0a223321', axis: '#a3b6c0', go: '#08775b', warn: '#b8400f', arrow: '#d44a12', edge: WHITE, lift: faint('#001424', .3), dot: '#0a2233',
    wind: '#d44a12', nice: '#008060', band: faint('#008060', .1), slot: faint('#08775b', .13), under: [faint('#d44a12', .06), faint('#d44a12', .26), faint('#008060', .45)],
    tone: tones('#08775b', '#559c86', '#9fb1bc', WHITE), pill: pills('#08775b', WHITE, '#dcebe6', '#08775b', '#a3b6c0'),
    dyes: { 'i-sun': '#ffb01f', 'i-sun-2': '#ffc857', 'i-moon': '#7f93b8', 'i-cloud': '#9db4c3', 'i-cloud-2': '#c5d4dc', 'i-rain': '#2b8fd8' },
  },
  dark: {
    paper: '#07131c', ink: '#e9f1f4', soft: '#93a9b6', rule: '#e9f1f41f', axis: '#38505f', go: '#2fc796', warn: '#ff9d66', arrow: '#ff8a4a', edge: '#dfe9ed', lift: faint('#000000', .5), dot: '#07131c',
    wind: '#ee7135', nice: '#1fa88a', band: faint('#1fa88a', .16), slot: faint('#2fc796', .15), under: [faint('#ee7135', .05), faint('#ee7135', .3), faint('#1fa88a', .5)],
    tone: tones('#0c8a68', '#2c6353', '#2b3c49', WHITE, '#a9bac6'), pill: pills('#0c8a68', WHITE, '#12352d', '#2fc796', '#38505f'),
    dyes: { 'i-sun': '#ffb01f', 'i-sun-2': '#ffc857', 'i-moon': '#d9dfee', 'i-cloud': '#7f97a7', 'i-cloud-2': '#4d6474', 'i-rain': '#55b0ea' },
  },
  glass: {
    one: true, ink: WHITE, soft: glass(.72), rule: glass(.16), axis: glass(.4), go: WHITE, warn: WHITE, arrow: glass(.85), edge: glass(.9), dot: WHITE,
    wind: glass(.62), nice: WHITE, band: glass(.13), slot: glass(.12), under: [glass(.03), glass(.16), glass(.3)],
    tone: tones(glass(.34), glass(.22), glass(.13), WHITE, glass(.55)), pill: pills(glass(.34), WHITE, glass(.17), WHITE, glass(.4)),
    dyes: { 'i-sun': glass(.72), 'i-sun-2': glass(.72), 'i-moon': WHITE, 'i-cloud': WHITE, 'i-cloud-2': glass(.6), 'i-rain': glass(.85) },
  },
};
LOOKS.lock = { ...LOOKS.glass, soft: glass(.8), band: glass(.2), axis: glass(.5), under: [glass(.16), glass(.16), glass(.16)] };
export const UV = { low: ['#2e8534', WHITE], mid: ['#f5c400', '#2f2500'], high: ['#f7821b', '#331700'], very: ['#dc2f38', WHITE], extreme: ['#8f45c9', WHITE] };
export { glass, WHITE };
