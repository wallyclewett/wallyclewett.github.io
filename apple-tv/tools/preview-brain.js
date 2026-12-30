// Runs the app's brain for preview.html, standing in for Brain.swift and Rain.swift.
import { read as dots, track, WIDE } from '../../wallyweather/rain.js';
import { paint, FINE } from '../../wallyweather/shots.js';
const ask = new URLSearchParams(location.search), real = Date.now.bind(Date), shift = ask.get('at') ? Date.parse(`${ask.get('at')}:00+10:00`) - real() : 0, go = fetch.bind(self), wait = setTimeout.bind(self), kept = new Map(), saved = new Map([['off', ask.get('off')]]);
Date.now = () => real() + shift;
const read = url => { const r = new XMLHttpRequest(); r.open('GET', url, false); r.send(); return r.status === 200 ? r.responseText : null; };
const FONTS = [['Barlow', 500, 'Barlow-500'], ['Barlow', 600, 'Barlow-600'], ['Semi', 500, 'BarlowSemiCondensed-500'], ['Semi', 600, 'BarlowSemiCondensed-600']];
await Promise.all(FONTS.map(async ([family, weight, file]) => { const f = new FontFace(family, `url(../../wallyweather/fonts/${file}.woff2)`, { weight: String(weight) }); self.fonts.add(await f.load()); }));
const pen = new OffscreenCanvas(8, 8).getContext('2d'), log = console.log.bind(console), letters = new TextDecoder('utf-8', { fatal: true });
const body = bytes => { try { return letters.decode(bytes); } catch { return bytes; } }; // words, or bytes when it isn't words
const get = (id, url, take) => go(url).then(async r => self.wally.answered(id, r.status, await take(r), r.headers.get('retry-after') ?? '')).catch(e => self.wally.failed(id, e.message));
async function square(r) {
  if (!r.ok) return ''; const pic = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = new OffscreenCanvas(WIDE, WIDE).getContext('2d', { willReadFrequently: true });
  c.drawImage(pic, 0, 0, WIDE, WIDE); return dots(c.getImageData(0, 0, WIDE, WIDE).data);
}
self.tv = {
  ask: (id, url) => get(id, url, async r => body(new Uint8Array(await r.arrayBuffer()))), picture: (id, url) => get(id, url, square), track,
  paint(name, shot, before, west, north, w, h) { const px = paint(shot, before, [west, north, w, h]); if (px) postMessage({ paint: name, px, w: w * FINE }); return !!px; }, wipe: () => postMessage({ wipe: true }),
  beat: () => (performance.timeOrigin + performance.now()) / 1000,
  wait: (id, ms) => { wait(() => self.wally.rang(id), ms); },
  file: name => read(`../../wallyweather/${name}`),
  keep: (k, v) => { kept.set(k, v); }, kept: k => kept.get(k) ?? null, save: (k, v) => { saved.set(k, v); }, saved: k => saved.get(k) ?? null,
  measure: (s, size, weight, face) => { pen.font = `${weight} ${size}px ${face === 'semi' ? 'Semi' : 'Barlow'}`; return pen.measureText(s).width; },
  log: s => log(s), show: json => postMessage(json),
};
const held = []; onmessage = e => held.push(e.data);
await import('../brain/main.js');
onmessage = ({ data: [name, ...a] }) => { const said = self.wally[name](...a); if (name === 'banner') postMessage(said); };
held.forEach(d => onmessage({ data: d }));
self.wally.start('', ask.has('still'));
