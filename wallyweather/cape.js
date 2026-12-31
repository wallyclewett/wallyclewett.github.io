// Wind measured at Cape Moreton Lighthouse, 41 km away across open water. A southerly change sometimes gets there first.
// The Bureau of Meteorology shares its readings with the world's weather services through the WMO, and a public copy sits on Amazon:
// one small file an hour with 42 stations in it, about three minutes past the hour, and two days of them.
import { get } from './data.js';
import { HOUR, midnight } from './format.js';

/* ---------- Reading a file ---------- */
// They come in BUFR, the WMO's own format, which packs each number into as few bits as it can. These are the numbers in one station's
// report, in order, by their codes in the WMO's tables, and how many bits each one takes. A list inside the list repeats.
const BITS = Object.fromEntries('1001:7 1002:10 1015:160 2001:2 4001:12 4002:4 4003:6 4004:5 4005:6 5001:25 6001:26 7030:17 7031:17 10004:14 10051:14 10061:10 10063:4 10062:11 7004:14 10009:17 7032:16 12101:16 12103:16 13003:7 20001:13 13023:14 20010:7 8002:6 20011:4 20013:11 20012:6 20014:11 20017:4 20054:9 5021:16 7021:15 20062:5 13013:16 12113:16 20003:9 4024:12 20004:5 20005:5 14031:11 13011:14 12111:16 12112:16 2002:4 8021:5 4025:12 11001:9 11002:12 11043:9 11041:12 2004:4 13033:10 14002:17 14004:17 14016:15 14028:20 14029:20 14030:20 12049:6'.split(' ').map(p => p.split(':').map(Number)));
const SUN = [4024, 14002, 14004, 14016, 14028, 14029, 14030], REPORT = [1001, 1002, 1015, 2001, 4001, 4002, 4003, 4004, 4005, 5001, 6001, 7030, 7031, 10004, 10051, 10061, 10063, 10062, 7004, 10009, 7032, 12101, 12103, 13003, 7032, 20001, 7032, 13023, 7032,
  20010, 8002, 20011, 20013, 20012, 20012, 20012, [8002, 20011, 20012, 20013], [8002, 20011, 20012, 20014, 20017], 8002, 20054, 8002, 20054, 8002, 20054, 8002, 5021, 7021, 20012, 5021, 7021, 20062, 13013, 12113, 20003, 4024, 20004, 20005, 4024, 14031, 4024, 14031,
  7032, 4024, 13011, 4024, 13011, 7032, 4024, 4024, 12111, 4024, 4024, 12112, 7032, 2002, 8021, 4025, 11001, 11002, 8021, 4025, 11043, 11041, 4025, 11043, 11041, 7032, 4024, 2004, 13033, ...SUN, ...SUN, 4024, 4024, 12049];
const STATION = '94594', YEAR = 4001, WAY = 11001, SPEED = 11002; // the speed is in tenths of a metre a second

// One station's wind out of a file: { t, speed, dir }, or null if it isn't in there.
export function wind(file, station = STATION) {
  const u = new Uint8Array(file); let i = 0, bit = 0;
  while ([66, 85, 70, 82].some((c, n) => u[i + n] !== c)) if (++i > u.length - 8) throw new Error('no report in the file'); // it starts at the letters BUFR
  const long = p => u[p] << 16 | u[p + 1] << 8 | u[p + 2], two = p => u[p] << 8 | u[p + 1];
  let p = i + 8; const extra = u[p + 9] & 128; p += long(p); if (extra) p += long(p);
  if (u[i + 7] !== 4 || u[p + 6] & 64 || two(p + 7) !== 0xC750) throw new Error('the reports are laid out differently'); // edition 4, not squeezed, and layout 3 07 080
  const count = two(p + 4); p += long(p); bit = (p + 4) * 8;
  const end = (p + long(p)) * 8, take = n => { let v = 0; for (; n > 0; n--, bit++) v = v * 2 + (u[bit >> 3] >> 7 - (bit & 7) & 1); return v; };
  for (let s = 0; s < count && bit < end; s++) {
    const f = {};
    for (const code of REPORT) {
      if (Array.isArray(code)) { for (let k = take(8); k > 0; k--) for (const c of code) bit += BITS[c]; continue; }
      const n = BITS[code]; if (n > 32) { bit += n; continue; } // its name
      const v = take(n); f[code] ??= v === 2 ** n - 1 ? null : v; // all ones means missing
    }
    if (`${f[1001]}${String(f[1002]).padStart(3, '0')}` !== station) continue;
    const t = Date.UTC(f[YEAR], f[4002] - 1, f[4003], f[4004], f[4005]) / 1000, speed = f[SPEED] == null ? null : Math.round(f[SPEED] * 1.943844) / 10;
    return speed == null ? null : { t, speed, dir: speed ? f[WAY] : null };
  }
  return null;
}

/* ---------- Fetching ---------- */
// Today's hours so far, and four before them to see a change coming. `have` is what's here already, so after the first time it's one small file an hour.
const STORE = 'https://wis2globalcache.s3.amazonaws.com/', two = n => String(n).padStart(2, '0'), tried = new Set(), LOW = { priority: 'low' };
export async function loadCape(have) {
  const now = Date.now() / 1000, newest = Math.floor((now - 150) / HOUR) * HOUR, from = midnight(newest) - 4 * HOUR, kept = (have ?? []).filter(r => r.t >= from), want = [];
  for (let t = newest; t >= from; t -= HOUR) if (!tried.has(t) && !kept.some(r => r.t === t)) want.push(t);
  // Every sixth hour, every third and the rest are in three folders. Each file's name ends in a number of its own, so ask what's there.
  const name = t => { const d = new Date(t * 1000), h = d.getUTCHours(), k = h % 6 ? h % 3 ? 'N' : 'I' : 'M'; return [`data/de-dwd-gts-to-wis2/data/core/I/S/${k}/K/09/AMMC/A_IS${k}K09AMMC`, `${two(d.getUTCDate())}${two(h)}00`]; };
  const lists = new Map((want.length > 3 ? [...new Set(want.map(t => name(t)[0]))] : want.map(t => name(t).join(''))).map(start => [start, get(`${STORE}?list-type=2&prefix=${encodeURIComponent(start)}`, res => res.text(), 3, LOW)]));
  const got = await Promise.allSettled(want.map(async t => {
    const [folder, hour] = name(t), list = await (lists.get(folder) ?? lists.get(folder + hour)), key = [...list.matchAll(/<Key>([^<]+)</g)].map(m => m[1]).findLast(k => k.startsWith(folder + hour));
    const r = key && await get(STORE + key, async res => wind(await res.arrayBuffer()), 1, LOW); // one try each, so a bad file doesn't hold up the rest: it's asked for again next time
    if (!r && t < newest) tried.add(t); // an old hour that isn't there won't turn up now
    return r;
  }));
  const all = [...kept, ...got.map(g => g.value).filter(Boolean)].sort((a, b) => a.t - b.t);
  if (!all.length) throw got.find(g => g.reason)?.reason ?? new Error('no reading from Cape Moreton');
  return all;
}
