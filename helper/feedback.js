// Takes one piece of feedback, checks it, and files it in a private place. It keeps nothing about who or where the sender is, unless they choose to leave an address.
import { BANK } from '../wallyweather/beaches.js';

const DO = { surf: 'Surf', swim: 'Swim', paddle: 'Stand-up paddle', sail: 'Sail', bank: BANK, boat: 'Boat', fish: 'Fish', stroll: 'Walk', run: 'Run', bike: 'Bike', play: 'Play', walk: 'Dog walk', pool: 'Pool', sunrise: 'Sunrise', sunset: 'Sunset', moonrise: 'Moonrise', app: 'The app' };
const HOW = { lighter: 'lighter than we said', windier: 'windier than we said', gusty: 'gustier than we said', rough: 'rougher than we said', flat: 'flatter than we said', small: 'smaller waves than we said', big: 'bigger waves than we said', shallow: 'too shallow', deep: 'too deep', shade: 'no shade yet', sun: 'too hot in the sun', cold: 'colder than we said', busy: 'too crowded', cloud: 'cloud in the way', plain: 'not much colour', wet: 'too wet', soft: 'softer sand than we said', bites: 'nothing biting', better: 'better than we said', worse: 'worse than we said', broken: 'something is broken', idea: 'an idea', other: 'something else' };
const NUMBERS = ['wind', 'gust', 'dir', 'wave', 'period', 'tide', 'temp', 'feels', 'uv', 'rain', 'shade', 'low', 'mid', 'high', 'gap'], ON = ['web', 'iphone', 'ipad', 'mac', 'tv', 'watch'];
const plain = (s, most) => typeof s === 'string' ? s.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most) : '';
const fence = s => s.replace(/[\\`*_{}[\]()#+!|<>@~-]/g, c => `\\${c}`).replace(/https?:/gi, 'link:'); // shows as typed: no links, pictures, or names that ping people

const clock = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Brisbane', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); // slow to make, so it's made as the helper loads and not for each report

export function tidy(raw) { // only what's expected gets through
  if (!raw || typeof raw !== 'object' || !(raw.about in DO) || !['yes', 'no', 'note'].includes(raw.was)) return null;
  const said = {}; for (const k of NUMBERS) { const v = raw.said?.[k]; if (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 2000) said[k] = Math.round(v * 100) / 100; }
  const how = Array.isArray(raw.how) ? [...new Set(raw.how.filter(k => k in HOW))].slice(0, 5) : [], words = plain(raw.words, 600), from = plain(raw.from, 120), at = Number.isInteger(raw.at) && raw.at > 1.7e9 && raw.at < 4e9 ? raw.at : null;
  if (raw.was !== 'yes' && !how.length && !words) return null; // nothing to go on
  return { about: raw.about, was: raw.was, how, words, from: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from) ? from : '', at, where: plain(raw.where, 40), rate: ['Poor', 'Fair', 'Good', 'Great'].includes(raw.rate) ? raw.rate : null, said, on: ON.includes(raw.on) ? raw.on : 'web', app: plain(raw.app, 24) };
}
export function letter(f) { // as an issue: a line to read, then the numbers to run again
  const what = DO[f.about], when = f.at ? clock.format(f.at * 1000) : '', how = f.how.map(k => HOW[k]).join(', ');
  return {
    title: `${what}${f.where && !['bank', 'pool'].includes(f.about) ? `${['stroll', 'run', 'bike', 'boat'].includes(f.about) ? ',' : ' at'} ${f.where}` : ''}: ${f.was === 'yes' ? 'spot on' : how || f.words.slice(0, 60)}`.slice(0, 120),
    labels: [f.about, { yes: 'spot on', no: 'not quite', note: 'note' }[f.was], f.on],
    body: [when && `**When:** ${when}`, f.rate && `**We said:** ${f.rate}${f.said.wind != null ? `, ${f.said.wind} knots` : ''}${f.said.tide != null ? `, tide ${f.said.tide} m` : ''}${f.said.feels != null ? `, feels like ${Math.round(f.said.feels)}°` : ''}${f.said.low != null ? `, cloud ${f.said.low}% low, ${f.said.mid}% middle and ${f.said.high}% high, the way out ${f.said.gap == null ? 'not known' : `${f.said.gap}% clear`}` : ''}`, `**They said:** ${f.was === 'yes' ? 'spot on' : how || 'see below'}`, f.words && `> ${fence(f.words)}`, f.from && `**Reply to:** ${fence(f.from)}`, '', '```json', JSON.stringify({ ...f, words: undefined, from: undefined }), '```'].filter(s => s != null && s !== '' && s !== false).join('\n\n'),
  };
}
