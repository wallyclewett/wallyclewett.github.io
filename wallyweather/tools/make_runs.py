#!/usr/bin/env python3
"""Work out the line to sail from each launch, for each of the 16 compass winds: RUNS in rules.js.

It goes by the map's own water mask, photo-water.webp: 10 m a dot, and water where it's more than half there. That's
from the same satellite pass as the map's photo (Sentinel-2, 6 December 2026). So it knows where the water was that
day, and which way the wind blows, but not how deep it is.

For flat water it also goes by rough.png, beside this: the ground that CLEAR in rules.js was measured on. White is
rough, which is town, or trees from that same pass. It's 10 m a dot with north up, and its middle is -26.790, 153.137.
Contains modified Copernicus Sentinel data 2026.

Where the launches are, and which way each faces, are read
from beaches.js, and which ones are used, and which are flat water, from rules.js.

    pip install pillow numpy
    python make_runs.py ..            prints RUNS, to paste into rules.js after a new pass or a new launch
    python make_runs.py .. out.json   and writes it out as JSON too

The rule: from the launch, take the longest clear reach across the wind. On the open sea, that's 800 m straight out
and back. On flat water, clear means water all the way, and no town or deep trees close upwind of it.
"""
import json, math, os, re, sys
import numpy as np
from PIL import Image

SITE = sys.argv[1]
read = lambda name: open(f"{SITE}/{name}", encoding="utf-8").read()
BEACHES, RULES, LEVELS = read("beaches.js"), read("rules.js"), read("levels.js")

# The mask covers what the map's second level does.
W, E, N, SO = (int(re.search(rf"photo: 'photo',.*?{side}: (-?\d+)", LEVELS).group(1)) for side in ("west", "east", "north", "south"))
mask = np.asarray(Image.open(f"{SITE}/photo-water.webp"))[..., 3] > 127
ROWS, COLS = mask.shape
DOT = (E - W) / COLS
rough = np.asarray(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "rough.png")).convert("L")) > 127

names = lambda text: re.findall(r"'([^']+)'", text)
FLAT = names(re.search(r"export const FLAT = \[(.*?)\]", RULES).group(1))
USED = [n for part in re.findall(r"from: \[(.*?)\]", RULES) + [re.search(r"\n  sail: \[(.*?)\]", RULES).group(1)] for n in names(part)]
USED = sorted(set(USED), key=USED.index)
SPOTS = {n: tuple(map(int, re.search(rf"name: '{n}'.*?x: (-?\d+), y: (-?\d+), faces: (\d+)", BEACHES).groups())) for n in USED}
SPOTS = dict(sorted(SPOTS.items(), key=lambda s: s[1][1]))  # from the north down

STEP = 10  # metres, the size of a dot
OFF = 40  # metres past the first water, so a line starts afloat
BAND = 30  # degrees either side of square to the wind: still a reach out, and a reach back
SHY = 40  # metres to stop short of whatever ends it
FAR = 2000  # metres, as far as anything is followed
OUT = 800  # metres, what's drawn on the open sea
LEE = 150  # metres upwind that flat water has to be clear of town and trees, on two of three rays 8 degrees apart
DEEP = 30  # metres of trees before they count
LEAST = 150  # metres, under which there's no line worth drawing


def wet(x, y):
    i, j = int((x - W) / DOT), int((y - N) / DOT)
    return 0 <= i < COLS and 0 <= j < ROWS and bool(mask[j, i])


def ground(x, y):
    lat, lon = -26.81 - y / 110800, 153.13 + x / 99400  # as in beaches.js
    row, col = int(600 + (-26.790 - lat) * 11080), int(600 + (lon - 153.137) * 9940)
    return (row, col) if 0 <= row < rough.shape[0] and 0 <= col < rough.shape[1] else None


def shut_in(x, y, wind):
    hits = 0
    for turn in (-8, 0, 8):
        (dx, dy), deep = heading(wind + turn), 0
        for m in range(0, LEE + 1, 10):
            at = ground(x + dx * m, y + dy * m)
            deep = deep + 1 if at and rough[at] else 0
            if deep * 10 >= DEEP:
                hits += 1
                break
    return hits >= 2


def heading(degrees):
    a = math.radians(degrees)
    return math.sin(a), -math.cos(a)


def afloat(x, y, faces):
    dx, dy = heading(faces)
    for r in range(0, 400, STEP):
        if wet(x + dx * r, y + dy * r):
            return round(x + dx * (r + OFF)), round(y + dy * (r + OFF))
    raise SystemExit(f"no water within 400 m of {x}, {y}")


def clear(start, course, lee_of=None):  # on flat water, `lee_of` is where the wind's from
    (x, y), (dx, dy), r = start, heading(course), 0
    good = lambda x, y: wet(x, y) and (lee_of is None or ground(x, y) is not None and not shut_in(x, y, lee_of))
    if lee_of is not None and shut_in(x, y, lee_of):
        return 0
    while r < FAR and good(x + dx * (r + STEP), y + dy * (r + STEP)):
        r += STEP
    return r


def line(start, faces, flat, wind):
    best = None
    for side in (-90, 90):
        for d in range(-BAND, BAND + 1, 5):
            course = (wind + side + d) % 360
            r = clear(start, course, wind if flat else None)
            square = 1 - .3 * abs(d) / BAND  # a small lean towards dead across
            open_ = r >= FAR
            if flat:
                length = FAR if open_ else max(r - SHY, 0)
                score = length * square
            else:  # with room all the way, the squarest that heads out to sea. Any with room beats any without
                length = OUT if open_ else min(max(r - SHY, 0), OUT)
                score = 1e6 * open_ + length * (square + .2 * math.cos(math.radians(course - faces)))
            if length >= LEAST and (not best or score > best[0]):
                best = score, round(course) % 360, length
    return best and list(best[1:])


out = {}
for name, (x, y, faces) in SPOTS.items():
    start = afloat(x, y, faces)
    out[name] = {"from": start, "runs": [line(start, faces, name in FLAT, i * 22.5) for i in range(16)]}
    runs = out[name]["runs"]
    if name not in FLAT:  # a reach on the open sea is the same with the wind from the other side, so the page keeps half of them
        assert runs[:8] == runs[8:]
        runs = runs[:8]
    print(f"  '{name}': [[{start[0]}, {start[1]}], " + ", ".join(f"[{r[0]}, {r[1]}]" if r else "null" for r in runs) + "],")
if len(sys.argv) > 2:
    json.dump(out, open(sys.argv[2], "w"))
