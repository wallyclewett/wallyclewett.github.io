// Each beach, north to south: metres east and south of (-26.81, 153.13), and the bearing it faces.
// Shelly, Kings and Golden Beach are measured from OpenStreetMap, and the rest from the satellite photo, both by tools/make_beaches.py.
// OpenStreetMap runs Dicky a kilometre too far north, over Currimundi Beach, and the sand has moved since. Bribie Island is in two parts,
// either side of the entrance that broke through in 2022. The north is its old tip, which sand now joins to Happy Valley, marked at its
// southern end because that's the best of it. The south is where the rest of the island starts.
// `sees` is what's in front as the sun and moon rise and set, from one bearing to another: open sea, Bribie's low strip over the Passage, or water and then the hills. It's from the
// 30 m heights Copernicus publishes and the satellite photo. Those heights can't see trees and houses within 150 m, and are older than the entrance, so Bribie South's sea is from the photo.
// What isn't listed has land in the way: from Kings the headland hides anything north of 82°. The sandbank is left out, since the tide covers it.
// `third` is which part of the map's wind it gets: see thirds.js. Those without one are in the south.
export const BEACHES = [
  { name: 'Wurtulla Beach', third: 'central', x: 745, y: -5750, faces: 88, dogs: true, sees: [[56, 125, 'sea']] }, // off the lead all day from Moondara Drive to Currimundi Creek
  { name: 'Currimundi Lake', third: 'central', x: 470, y: -5030, lake: true, sees: [[259, 289, 'hills']] }, // the lagoon inside its mouth, where the sea runs in
  { name: 'Currimundi Beach', third: 'central', x: 725, y: -4400, faces: 86, sees: [[56, 125, 'sea']] },
  { name: 'Ballinger Beach', third: 'central', x: 845, y: -3540, faces: 75, dogs: true, sees: [[56, 125, 'sea']] }, // dogs can go off the lead north of Ann Street
  { name: 'Dicky Beach', third: 'central', x: 905, y: -3190, faces: 75, sees: [[56, 125, 'sea']] },
  { name: 'Moffat Beach', third: 'central', x: 1150, y: -2460, faces: 60, sees: [[56, 115, 'sea']] },
  { name: 'Shelly Beach', third: 'central', x: 1890, y: -1463, faces: 77, sees: [[56, 125, 'sea']] },
  { name: 'Kings Beach', third: 'central', x: 1119, y: -635, faces: 149, sees: [[82, 125, 'sea']] },
  { name: 'Bulcock Beach', x: 175, y: -320, faces: 245, sees: [[237, 303, 'hills']] }, // in the Passage, with no waves. The sand now reaches across it to Bribie Island, so it looks west
  { name: 'Happy Valley', x: 560, y: -150, faces: 116, sees: [[70, 125, 'sea'], [237, 289, 'hills']] },
  { name: 'Golden Beach', x: -787, y: 542, faces: 100, sees: [[64, 125, 'strip']] },
  { name: 'Bribie Island North', brief: 'Bribie North', x: 240, y: 1015, faces: 117, sees: [[56, 125, 'sea'], [237, 303, 'hills']] },
  { name: 'Sandbank', x: -577, y: 1275, faces: 100, bank: true }, // in the Passage. This is the middle of it at high tide, 300 m from Golden Beach, which says when the wind is against you on the way home
  { name: 'Bribie Island South', brief: 'Bribie South', x: -200, y: 1780, faces: 96, sees: [[56, 125, 'sea'], [237, 303, 'hills']] },
  { name: 'Diamond Head', x: -1215, y: 3000, faces: 109, sees: [[56, 125, 'strip']] }, // the foreshore south of the canal, as far as the June Street boat ramp
];
export const BANK = BEACHES.find(b => b.bank).name; // change its name above, and every screen follows, but for "Great at the sandbank" in words.js
