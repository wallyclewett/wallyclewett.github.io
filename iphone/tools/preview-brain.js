// Runs the widgets' brain for preview.html, standing in for Brain.swift.
const held = []; onmessage = e => held.push(e.data); // it's asked before it's ready
const ask = new URLSearchParams(location.search), real = Date.now.bind(Date), shift = ask.get('at') ? Date.parse(`${ask.get('at')}:00+10:00`) - real() : 0, go = fetch.bind(self), wait = setTimeout.bind(self), kept = new Map(), saved = new Map([['off', ask.get('off')], ['unit', ask.get('unit')]]);
Date.now = () => real() + shift;
const read = url => { const r = new XMLHttpRequest(); r.open('GET', url, false); r.send(); return r.status === 200 ? r.responseText : null; };
const FONTS = [['Barlow', 500, 'Barlow-500'], ['Barlow', 600, 'Barlow-600'], ['Semi', 500, 'BarlowSemiCondensed-500'], ['Semi', 600, 'BarlowSemiCondensed-600']];
await Promise.all(FONTS.map(async ([family, weight, file]) => { const f = new FontFace(family, `url(../../wallyweather/fonts/${file}.woff2)`, { weight: String(weight) }); self.fonts.add(await f.load()); }));
const pen = new OffscreenCanvas(8, 8).getContext('2d'), log = console.log.bind(console), letters = new TextDecoder('utf-8', { fatal: true });
const body = bytes => { try { return letters.decode(bytes); } catch { return bytes; } }; // words, or bytes when it isn't words
let ready; const gathered = new Promise(done => { ready = done; });
self.tv = {
  ask: (id, url) => go(url).then(async r => self.wally.answered(id, r.status, body(new Uint8Array(await r.arrayBuffer())), r.headers.get('retry-after') ?? '')).catch(e => self.wally.failed(id, e.message)),
  wait: (id, ms) => { wait(() => self.wally.rang(id), ms); }, file: name => read(`../../wallyweather/${name}`),
  keep: (k, v) => { kept.set(k, v); }, kept: k => kept.get(k) ?? null, save: (k, v) => { saved.set(k, v); }, saved: k => saved.get(k) ?? null,
  measure: (s, size, weight, face) => { pen.font = `${weight} ${size}px ${face === 'semi' ? 'Semi' : 'Barlow'}`; return pen.measureText(s).width; },
  log: s => log(s), gathered: () => ready(),
};
await import('../brain/main.js');
self.wally.gather(); await gathered;
onmessage = ({ data: [kind, w, h] }) => postMessage({ kind, w, h, text: self.wally.widget(kind, w, h) });
held.forEach(d => onmessage({ data: d }));
