// Each beach: metres east and south of (-26.81, 153.13), and the bearing it faces.
// Shelly, Kings and Golden Beach are measured from OpenStreetMap, and the rest from the satellite photo, both by tools/make_beaches.py.
// OpenStreetMap runs Dicky a kilometre too far north, over Currimundi Beach, and the sand has moved since: Happy Valley's now runs on
// to Bribie's old northern tip, so Bribie is marked where the island starts today, below the entrance that broke through in 2022.
export const BEACHES = [
  { name: 'Wurtulla Beach', x: 745, y: -5750, faces: 88, dogs: true }, // off the lead all day from Moondara Drive to Currimundi Creek
  { name: 'Currimundi Lake', x: 470, y: -5030, lake: true }, // the lagoon inside its mouth, where the sea runs in
  { name: 'Currimundi Beach', x: 725, y: -4400, faces: 86 },
  { name: 'Dicky Beach', x: 905, y: -3190, faces: 75 },
  { name: 'Moffat Beach', x: 1150, y: -2460, faces: 60 },
  { name: 'Shelly Beach', x: 1890, y: -1463, faces: 77 },
  { name: 'Kings Beach', x: 1119, y: -635, faces: 149 },
  { name: 'Golden Beach', x: -787, y: 542, faces: 100 },
  { name: 'Happy Valley', x: 560, y: -150, faces: 116 },
  { name: 'Bribie Island', x: -200, y: 1780, faces: 96 },
];
