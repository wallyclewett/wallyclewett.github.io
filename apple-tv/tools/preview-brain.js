// Runs the app's brain for preview.html, standing in for Brain.swift.
const ask = new URLSearchParams(location.search), real = Date.now.bind(Date), shift = ask.get('at') ? Date.parse(`${ask.get('at')}:00+10:00`) - real() : 0, go = fetch.bind(self), wait = setTimeout.bind(self), kept = new Map();
Date.now = () => real() + shift;
const read = url => { const r = new XMLHttpRequest(); r.open('GET', url, false); r.send(); return r.status === 200 ? r.responseText : null; };
const FONTS = [['Barlow', 500, 'Barlow-500'], ['Barlow', 600, 'Barlow-600'], ['Semi', 500, 'BarlowSemiCondensed-500'], ['Semi', 600, 'BarlowSemiCondensed-600']];
await Promise.all(FONTS.map(async ([family, weight, file]) => { const f = new FontFace(family, `url(../../wallyweather/fonts/${file}.woff2)`, { weight: String(weight) }); self.fonts.add(await f.load()); }));
const pen = new OffscreenCanvas(8, 8).getContext('2d'), log = console.log.bind(console);
self.tv = {
  ask: (id, url) => go(url).then(async r => self.wally.answered(id, r.status, await r.text(), r.headers.get('retry-after') ?? ''), e => self.wally.failed(id, e.message)),
  wait: (id, ms) => { wait(() => self.wally.rang(id), ms); },
  file: name => read(`../../wallyweather/${name}`),
  keep: (k, v) => { kept.set(k, v); }, kept: k => kept.get(k) ?? null,
  measure: (s, size, weight, face) => { pen.font = `${weight} ${size}px ${face === 'semi' ? 'Semi' : 'Barlow'}`; return pen.measureText(s).width; },
  log: s => log(s), show: json => postMessage(json),
};
const held = []; onmessage = e => held.push(e.data);
await import('../brain/main.js');
onmessage = ({ data: [name, ...a] }) => { const said = self.wally[name](...a); if (name === 'banner') postMessage(said); };
held.forEach(d => onmessage({ data: d }));
self.wally.start();
