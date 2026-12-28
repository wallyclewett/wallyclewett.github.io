// The stretch of coast under the clouds and how finely it's cut up, shared by clouds.js and satellite.js.
export const COAST = { west: -112000, east: 128000, north: -200000, south: 160000 }; // metres from (-26.81, 153.13), as in tools/make_coast.py
export const CELL = 625, NX = (COAST.east - COAST.west) / CELL, NY = (COAST.south - COAST.north) / CELL; // one dot of cloud, in metres, and how many
export const COARSE = 5, EVERY = 3, PX = Math.floor(NX / COARSE / EVERY), PY = Math.floor(NY / COARSE / EVERY); // to follow the clouds: dots to a block, blocks between arrows, and how many arrows
export const TILE = 512; // the puffs come as a square this many dots across, which repeats
