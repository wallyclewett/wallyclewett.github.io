// Where to walk, run, ride, play, launch a boat and fish: the path, the spots on each card's map, and what's worth knowing. In metres east and south of (-26.81, 153.13), like beaches.js.
// It comes from the council's pages, the state's fishing and boating pages, and OpenStreetMap, all read in late December 2026 and on New Year's Day. A few have no published spot, so they're where their address is.
import { heading } from './shore.js';
import { units } from './format.js';

const COUNCIL = 'https://www.sunshinecoast.qld.gov.au/experience-sunshine-coast/', PARKS = `${COUNCIL}beaches-and-parks/beaches-and-parks-directory/`, STATE = 'https://www.qld.gov.au/';

/* ---------- The path ---------- */
// The council's Coastal Pathway, from Bells Creek at the southern end of Golden Beach to Currimundi Lake: 13.9 km. No point on it has moved more than 9 m.
export const PATH = [[-1842, 3428], [-1737, 3460], [-1692, 3449], [-1647, 3473], [-1549, 3469], [-1454, 3403], [-1246, 3017], [-1184, 2777], [-1080, 2594], [-1078, 2518], [-1098, 2533], [-1167, 2521], [-1154, 2400], [-1087, 2380], [-1075, 2353], [-1032, 2323], [-1028, 2285], [-1012, 2274], [-1018, 2250], [-956, 2132], [-915, 2115], [-896, 2061], [-867, 1927], [-886, 1880], [-867, 1837], [-856, 1753], [-868, 1732], [-860, 1510], [-825, 1354], [-884, 1156], [-888, 971], [-937, 1004], [-888, 971], [-874, 734], [-788, 436], [-737, 90], [-692, -54], [-628, -161], [-584, -269], [-613, -326], [-559, -405], [-528, -409], [-495, -461], [-463, -463], [-460, -485], [-434, -461], [-403, -466], [-410, -448], [-435, -444], [-410, -448], [-399, -466], [-381, -554], [-144, -538], [-90, -478], [-3, -457], [63, -421], [71, -399], [114, -382], [148, -396], [143, -385], [222, -346], [290, -261], [337, -277], [364, -260], [458, -297], [630, -308], [661, -329], [726, -321], [951, -459], [991, -530], [1111, -680], [1174, -744], [1261, -789], [1260, -813], [1276, -833], [1409, -816], [1526, -863], [1635, -829], [1667, -804], [1797, -851], [1934, -821], [2017, -842], [2042, -866], [2034, -907], [1961, -1040], [1876, -1110], [1890, -1132], [1948, -1145], [1884, -1238], [1839, -1363], [1820, -1374], [1799, -1493], [1780, -1527], [1774, -1602], [1788, -1632], [1792, -1770], [1749, -1880], [1810, -2014], [1813, -2072], [1739, -2133], [1350, -2193], [1340, -2214], [1227, -2284], [1206, -2219], [1257, -2209], [1268, -2231], [1257, -2209], [1206, -2219], [1227, -2284], [1175, -2325], [966, -2423], [858, -2420], [905, -2847], [916, -2865], [924, -2851], [981, -2889], [924, -2851], [864, -2953], [859, -3027], [840, -3065], [851, -3103], [807, -3169], [821, -3282], [765, -3284], [744, -3390], [780, -3405], [784, -3425], [753, -3540], [799, -3545], [818, -3528], [743, -3576], [705, -3579], [575, -3821], [568, -3896], [592, -3948], [626, -3966], [615, -4099], [646, -4174], [645, -4316], [626, -4363], [549, -4449], [589, -4677], [587, -4718], [545, -4701]];
const near = (x, y) => PATH.reduce((a, [p, q], i) => { const d = Math.hypot(p - x, q - y); return d < a.d ? { d, i } : a; }, { d: Infinity }).i, stretch = (from, to) => PATH.slice(near(...from), near(...to) + 1);
// The parts of it worth running, then the four walks, by the names shore.js gives them.
export const STRETCHES = { 'Golden Beach to Bulcock': stretch([-1842, 3428], [148, -396]), 'Kings Beach to Moffat': stretch([1111, -680], [1268, -2231]),
  'Golden Beach Esplanade': stretch([-1842, 3428], [-628, -161]), 'Bulcock to Kings': stretch([148, -396], [1409, -816]), 'Kings to Moffat': stretch([1409, -816], [1268, -2231]), 'Dicky to Currimundi Lake': stretch([981, -2889], [545, -4701]) };
// Places along it, and how far from the southern end. After each name's words comes where they go: 1 for the right, -1 for the left and 0 for the middle, then how far across and down, in dots.
export const STOPS = [
  [-1080, 2610, 'Military Jetty', '1.3 km', 1], [-720, -200, 'Leach Park', '4.7 km', -1], [160, -400, 'Bulcock Beach', '5.9 km', -1, 14, -20], [1960, -1160, 'Shelly Beach', '8.5 km', -1, 14, -12],
  [1270, -2230, 'Moffat Beach', '10.4 km', -1, 13, 6], [905, -2850, 'Dicky Beach', '11.5 km', 1], [780, -3560, 'Ballinger Beach', '12.5 km', 1], [545, -4700, 'Currimundi Lake', '13.9 km', 1],
];

/* ---------- The spots ---------- */
// `more` shows when you press one. `label` is what the map itself says there, in the same order as above, and `pick` is what shore.js calls it. `kind` gives it its colour.
const GYMS = [
  { x: -1745, y: 3450, kind: 'gym', name: 'Golden Beach gym', more: 'Opposite 193 Esplanade.', label: ['Golden Beach gym', '193 Esplanade', 1, 19, 2] },
  { x: 1040, y: -585, kind: 'gym', name: 'Kings Beach gym', more: 'Under a shade sail.', label: ['Kings Beach gym', 'shade sail, 7 km', 0, 12, 34] },
  { x: -600, y: -5040, kind: 'gym', name: 'Lake gym', more: 'In Crummunda Park, west of where the path ends.', label: ['Lake gym', 'Crummunda Park', 0, 0, 32] },
];
const ALL_ABILITIES = 'Fully fenced and under shade sails. Made for all abilities.';
export const SPOTS = {
  stroll: [ // each in the middle of its walk. The council measures the middle two the same as we do. It starts the top one further up, at Ann Street, and has a shorter loop at Golden Beach
    { x: 681, y: -3624, name: 'Dicky to Currimundi Lake', more: '2.4 km each way, through shady bushland from Ann Street on.', label: ['Dicky to the lake', '2.4 km, shady', 1], pick: 'Dicky to Currimundi Lake' },
    { x: 1804, y: -1464, name: 'Kings to Moffat', more: '2.9 km each way, round the cliffs and past Shelly Beach.', label: ['Kings to Moffat', '2.9 km, cliffs', -1], pick: 'Kings to Moffat' },
    { x: 829, y: -384, name: 'Bulcock to Kings', more: '1.6 km each way, along the boardwalks at Bulcock Beach and Happy Valley.', label: ['Bulcock to Kings', '1.6 km, boardwalks', 0, 0, 34], pick: 'Bulcock to Kings' },
    { x: -877, y: 1902, name: 'Golden Beach Esplanade', more: '4.7 km from end to end, beside the Passage, past parks and playgrounds.', label: ['Golden Beach Esplanade', '4.7 km, beside the Passage', 1], pick: 'Golden Beach Esplanade' },
  ],
  run: GYMS,
  bike: [{ x: -1643, y: -2579, kind: 'ride', name: 'Sugar Bag', more: 'About 5 easy, 6 intermediate and 4 difficult to extreme trails, and a pump track.', label: ['Sugar Bag', ['bike trails', 'and pump track'], 0, 0, 34] }],
  play: [ // `kind` is its shade: a sail over it, trees or a part, or none that the council lists
    { x: -1067, y: -5165, kind: 'part', name: 'Noel Burns Park', more: 'Two playgrounds, both under trees.' },
    { x: -510, y: -5041, kind: 'part', name: 'Crummunda Park', more: 'Under trees, with gym gear and a half-court.', label: ['Crummunda', '', 0, 0, 29] },
    { x: 463, y: -4801, kind: 'part', name: 'Cliff Hargreaves Park', more: 'Trees, right by the lake.', label: ['Currimundi Lake', '', 1] },
    { x: -93, y: -4354, kind: 'sail', name: 'Grahame Stewart Park', more: ALL_ABILITIES, label: ['Grahame Stewart', 'fenced, for all abilities', 0, 0, 30] },
    { x: -1643, y: -2579, kind: 'sail', name: 'Sugar Bag', more: 'Fully fenced and under shade sails, next to the bike trails.', label: ['Sugar Bag', 'fenced', 0, 0, 30] },
    { x: 800, y: -2960, kind: 'part', name: 'Dicky Beach Park', more: 'Under trees, with a skate park.', label: ['Dicky Beach', '', 1] },
    { x: 1080, y: -2370, kind: 'sail', name: 'Eleanor Shipley Park', more: 'Under a shade sail.', label: ['Moffat Beach', 'two parks', -1, 17, 3] },
    { x: 1230, y: -2240, kind: 'part', name: 'Moffat Beach Park', more: 'Surf themed, under trees.' },
    { x: 1927, y: -1161, kind: 'sail', name: 'Shelly Beach Park', more: 'Under a shade sail.', label: ['Shelly Beach', '', -1, 14, -7] },
    { x: 1264, y: -940, kind: 'none', name: 'Kings Beach, amphitheatre', more: 'Fully fenced. A fort with a slide, swings and sand. No shade listed.', pick: 'Kings Beach' },
    { x: 1196, y: -775, kind: 'part', name: 'Kings Beach, north', more: 'Slide and swings by the fountain, which runs from 8 am to 5 pm. Some trees.' },
    { x: 1040, y: -585, kind: 'none', name: 'Kings Beach, south', more: 'A big climbing net. Trees in the park, but none listed over it.', label: ['Kings Beach', 'three, one fenced', -1, 17, -10] },
    { x: 394, y: -291, kind: 'sail', name: 'Happy Valley', more: 'A large one in Clarke Place Park, under a shade sail.', label: ['Happy Valley', '', -1] },
    { x: -836, y: 661, kind: 'sail', name: 'Ayliffe Park', more: 'Under a shade sail. It has a wheelchair swing too, which needs a MLAK key.', label: ['Ayliffe Park', '', 1], pick: 'Ayliffe Park' },
    { x: -900, y: 1031, kind: 'part', name: 'Fraser Park', more: 'Climbing net, monkey bars and a triple slide, under trees.', label: ['Fraser Park', '', 1] },
    { x: -1606, y: 1352, kind: 'part', name: 'Westminster Park', more: 'Under trees.' },
    { x: -1763, y: 1036, kind: 'part', name: 'Pelican Waters Boulevard Park', more: 'Partly under a shade sail.' },
    { x: -1448, y: 760, kind: 'none', name: 'JR Ford Park', more: 'No shade listed. It has a wading pond.' },
    { x: -1581, y: 2718, kind: 'part', name: 'Porter Park', more: 'A fort, climbing net and swings, with plenty of trees.', label: ['Porter Park', '', -1, 13] },
    { x: -1270, y: 3040, kind: 'part', name: 'Keith Hill Park, north', more: 'Under trees, opposite 154 Esplanade.', label: ['Keith Hill Park', 'one at each end', 1, 19, 3], pick: 'Keith Hill Park' },
    { x: -1741, y: 3430, kind: 'sail', name: 'Keith Hill Park, south', more: 'Under a shade sail, opposite 192 Esplanade.' },
    { x: -2223, y: 2981, kind: 'part', name: 'The Basin Park', more: 'Two playgrounds, both partly shaded.' },
    { x: -2036, y: 3387, kind: 'part', name: 'Jensen Park', more: 'Partly shaded and partly fenced.' },
  ],
  boat: [
    { x: 1567, y: -764, name: 'Kings Beach ramp', more: 'On the headland, open to the waves.', label: ['Kings Beach', ['headland, open', 'to the waves'], 0, 0, 32] },
    { x: -401, y: -426, name: 'Maloja Avenue ramp', more: 'A pontoon and ramp shared with the Coast Guard, and a fish cleaning table. Not much trailer parking.', label: ['Maloja Avenue', ['pontoon, fish', 'cleaning table'], 1, 19, -14], pick: 'Maloja Avenue ramp' },
    { x: -560, y: -320, name: 'Short Street ramp', more: 'A small ramp in Leach Park.', label: ['Short Street', '', -1] },
    { x: -999, y: 2308, name: 'Power Boat Club ramp', more: 'There’s a fish cleaning table in Apex Park, next to it.', label: ['Power Boat Club', 'fish cleaning table', -1], pick: 'Power Boat Club ramp' },
    { x: -1136, y: 2710, name: 'Military Jetty ramps', more: 'Two of them, just south of the jetty.', label: ['Military Jetty', 'two ramps', -1, 19, 4] },
    { x: -1870, y: 3458, name: 'Bells Creek ramp', more: 'For small boats, on June Street.', label: ['Bells Creek', 'small boats', 1, 19, 6], pick: 'Bells Creek ramp' },
  ],
  fish: [
    { x: -418, y: -430, name: 'Maloja jetty', more: 'It has a fish cleaning table.', label: ['Maloja jetty', 'fish cleaning table', 0, 0, -36] },
    { x: -899, y: 504, name: 'Golden Beach jetty, north', more: 'One of two, 450 m apart.', label: ['Golden Beach', 'two jetties', -1, 19, 10], pick: 'Golden Beach' },
    { x: -839, y: 947, name: 'Golden Beach jetty, south', more: 'One of two, 450 m apart.', pick: 'Golden Beach' },
    { x: -1000, y: 2290, name: 'Apex Park', more: 'A fish cleaning table, by the Power Boat Club ramp.', label: ['Apex Park', 'fish cleaning table', -1, 19, -10] },
    { x: -1046, y: 2600, name: 'Military Jetty', more: 'At the southern end of Golden Beach.', label: ['Military Jetty', '', -1] },
  ],
};
// East and south of here the marine park allows fewer rods: 100 m out from high water, so it's only as exact as the sand.
export const EDGE = [[-2207, 3616], [-1760, 3616], [-1287, 3767], [-702, 2336], [-750, 1182], [-662, 379], [-512, 66], [-182, -308], [78, -308], [176, -122], [176, 120]];
// Words out on the water, in amber.
export const NOTES = { boat: [[330, 1160, 'The bar', ['always dangerous,', 'so never rated'], 1, 0, 0]], fish: [[-560, 1560, 'Past this line', ['two rods and', 'two hooks in all'], 1, 0, 0], [-700, 3560, 'No fishing zone', ['starts 6 km south', 'of Military Jetty ↓'], 1, 0, -14]] };

export const GYM = '<svg viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-linecap="round" aria-hidden="true"><path d="M15 24h18" stroke-width="3.4"/><path d="M14.4 16.4v15.2M33.6 16.4v15.2" stroke-width="4.6"/><path d="M9.2 19.8v8.4M38.8 19.8v8.4" stroke-width="3.8"/></svg>';

/* ---------- Worth knowing ---------- */
export const ABOUT = { stroll: 'Four walks along the coast', run: '13.9 km of path, and three gym spots', bike: 'The path, and Sugar Bag’s trails', play: '25 playgrounds, and which have shade', boat: 'Seven public ramps', fish: 'Jetties, sizes and rules' };
const WAY = { north: ['North first', 'It’s against you going out, then it blows you home.'], south: ['South first', 'Then it blows you home. There’s only a couple of kilometres of path that way from Golden Beach, so for longer start at Currimundi Lake.'], across: ['Either way', 'The wind’s across the path, so it’s the same out and back.'], '': ['Either way', 'There’s hardly any wind.'] };
const WHY = { // what each walk has going for it, by what shore.js says it suits
  sun: ['Shade while the sun’s strong', 'The path runs through coastal bushland.'], wind: ['Trees to break the wind', 'The path runs through coastal bushland.'], dawn: ['The sun comes up over the sea', 'The path follows the cliffs.'],
  still: ['Calm water beside you', 'There’s hardly any wind, and Bribie Island keeps the swell out.'], '': ['Boardwalks by the beach', 'The one at Happy Valley has seats, and a view from Caloundra Head to Bribie Island.'],
};
// For each, what it's about, the short of it, the rest, and a page to read. `h` is the moment it's rating, or nothing with no forecast, `p` is the rating, and `warn` turns it amber.
export const FACTS = {
  stroll: (h, p) => [...h ? [{ part: 'Why there', head: WHY[p.suits][0], text: WHY[p.suits][1] }] : [],
    { part: 'Look out for', head: 'Turtles, and whales June to October', text: 'You can spot them from the cliffs between Kings and Moffat.', link: ['Council’s page', `${COUNCIL}pathways-tracks-and-trails/coastal-pathway`] },
    { part: 'Prams and wheelchairs', head: 'All but Kings to Moffat', text: 'The council calls the other three accessible.' }],
  run: () => [{ part: 'The path', head: 'Golden Beach to Currimundi Lake', text: 'It follows the water nearly all the way.', link: ['Council’s page', `${COUNCIL}pathways-tracks-and-trails/coastal-pathway`] },
    { part: 'Gym spots', head: 'Golden Beach, Kings Beach and the lake', text: 'The Kings Beach one is under a shade sail.' }],
  bike: h => [...h ? [{ part: 'Which way', head: WAY[heading([h])][0], text: WAY[heading([h])][1] }] : [],
    { part: 'Sugar Bag', head: 'About 15 trails, and a pump track', text: 'Roughly 5 easy, 6 intermediate and 4 difficult to extreme.', link: ['Council’s page', `${PARKS}sugar-bag-road-town-reserve`] },
    { part: 'E-bikes', head: '12 km/h on footpaths, and past anyone walking', text: 'You need to be 16 with at least a learner licence. Kids without one can ride with a parent or caregiver.', link: ['State rules', `${STATE}transport/public/bicycle-riding/safety/electric-bicycle-e-bike-rules`] }],
  play: h => [...h?.uv >= 5 && !(h.cloud > 65) && h.temp >= 22 ? [{ part: 'Slides and swings', head: 'Hot in the sun', text: 'They can burn, so feel them before the kids hop on.', warn: true }] : h?.wet > .4 ? [{ part: 'Slides and swings', head: 'Probably still wet', text: 'It’s rained in the past two hours.', warn: true }] : [],
    { part: 'Fully fenced', head: 'Kings Beach, Grahame Stewart Park and Sugar Bag', text: 'At Kings Beach it’s the one by the amphitheatre.', link: ['Council’s parks', PARKS] }],
  boat: () => [{ part: 'The bar', head: 'Always dangerous, so never rated', text: 'The state’s guide calls it extremely shallow, and says most boats can’t cross it.', link: ['State’s guide', 'https://www.msq.qld.gov.au/-/media/TMROnline/msqinternet/msqfiles/home/boatingmaps/pumicestonebeacon.pdf'], warn: true },
    { part: 'Rated for', head: 'A small open boat on the Passage', text: `No stars from about ${units.knots ? '15 knots' : '28 km/h'}. A bigger boat can take more.` }],
  fish: () => [{ part: 'Legal sizes', head: 'Whiting 23 cm, bream 25, dusky flathead 40 to 75', text: 'Keep up to 30 whiting, 30 bream and 5 flathead each.', link: ['Every size', `${STATE}recreation/activities/boating-fishing/rec-fishing/rules/limits-tidal`] },
    { part: 'Rods', head: 'Three each, with six hooks between them', text: 'Past the dashed line it’s two rods, and two hooks in all.', link: ['Marine park rules', 'https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2019-0175'] },
    { part: 'Rated on', head: 'A moving tide, low light and light wind', text: 'It can’t tell you whether they’re biting.' }],
  walk: () => [{ part: 'Off the lead', head: 'All day at Wurtulla', text: 'From Moondara Drive to Currimundi Creek. The same from Gothic Parade to Ann Street, near Dicky Beach.', link: ['Council’s page', `${PARKS}wurtulla-beach`] }],
};
