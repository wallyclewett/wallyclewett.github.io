// Each beach: metres east and south of (-26.81, 153.13), and the bearing it faces.
// Shelly, Kings and Golden Beach are measured from OpenStreetMap, and the rest from the satellite photo, both by tools/make_beaches.py.
// OpenStreetMap runs Dicky a kilometre too far north, over Currimundi Beach, and the sand has moved since. Bribie Island is in two parts,
// either side of the entrance that broke through in 2022. The north is its old tip, which sand now joins to Happy Valley, marked at its
// southern end because that's the best of it. The south is where the rest of the island starts.
export const BEACHES = [
  { name: 'Wurtulla Beach', x: 745, y: -5750, faces: 88, dogs: true }, // off the lead all day from Moondara Drive to Currimundi Creek
  { name: 'Currimundi Lake', x: 470, y: -5030, lake: true }, // the lagoon inside its mouth, where the sea runs in
  { name: 'Currimundi Beach', x: 725, y: -4400, faces: 86 },
  { name: 'Dicky Beach', x: 905, y: -3190, faces: 75 },
  { name: 'Moffat Beach', x: 1150, y: -2460, faces: 60 },
  { name: 'Shelly Beach', x: 1890, y: -1463, faces: 77 },
  { name: 'Kings Beach', x: 1119, y: -635, faces: 149 },
  { name: 'Golden Beach', x: -787, y: 542, faces: 100 },
  { name: 'Seth’s Bank', x: -577, y: 1275, faces: 100, bank: true }, // the sandbank in the Passage, named for the cyclone that split Bribie Island beside it. This is the middle of it at high tide, 300 m from Golden Beach, which says when the wind is against you on the way home
  { name: 'Happy Valley', x: 560, y: -150, faces: 116 },
  { name: 'Bribie Island North', x: 240, y: 1015, faces: 117 },
  { name: 'Bribie Island South', x: -200, y: 1780, faces: 96 },
];
export const BANK = BEACHES.find(b => b.bank).name; // change its name above, and every screen follows
