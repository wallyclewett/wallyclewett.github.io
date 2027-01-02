#!/usr/bin/env python3
"""Work out the line to sail from each launch, for each of the 16 compass winds: RUNS in rules.js.

It goes by the map's own water mask, photo-water.webp: 10 m a dot, and water where it's more than half there. That's
from the same satellite pass as the map's photo (Sentinel-2, 6 December 2026). So it knows where the water was that
day, and which way the wind blows, but not how deep it is. Where the launches are, and which way each faces, are read
from beaches.js, and which ones are used, and which are flat water, from rules.js.

    pip install pillow numpy
    python make_runs.py ..            prints RUNS, to paste into rules.js after a new pass or a new launch
    python make_runs.py .. out.json   and writes it out as JSON too

The rule: from the launch, take the longest clear reach across the wind. On the open sea, that's 800 m straight out
and back.
"""
import json, math, re, sys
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

names = lambda text: re.findall(r"'([^']+)'", text)
FLAT = names(re.search(r"export const FLAT = \[(.*?)\]", RULES).group(1))
USED = [n for part in re.findall(r"from: \[(.*?)\]", RULES) + [re.search(r"\n  sail: \[(.*?)\]", RULES).group(1)] for n in names(part)]
USED = sorted(set(USED), key=USED.index)
SPOTS = {n: tuple(map(int, re.search(rf"name: '{n}'.*?x: (-?\d+), y: (-?\d+), faces: (\d+)", BEACHES).groups())) for n in USED}
SPOTS = dict(sorted(SPOTS.items(), key=lambda s: s[1][1]))  # from the north down

STEP = 10  # metres, the size of a dot
OFF = 40  # metres past the first water, so a line starts afloat
BAND = 30  # degrees either side of square to the wind: still a reach out, and a reach back
SHY = 40  # metres to stop short of sand or land
FAR = 2000  # metres, as far as anything is followed
OUT = 800  # metres, what's drawn on the open sea
LEAST = 150  # metres, under which there's no line worth drawing


def wet(x, y):
    i, j = int((x - W) / DOT), int((y - N) / DOT)
    return 0 <= i < COLS and 0 <= j < ROWS and bool(mask[j, i])


def heading(degrees):
    a = math.radians(degrees)
    return math.sin(a), -math.cos(a)


def afloat(x, y, faces):
    dx, dy = heading(faces)
    for r in range(0, 400, STEP):
        if wet(x + dx * r, y + dy * r):
            return round(x + dx * (r + OFF)), round(y + dy * (r + OFF))
    raise SystemExit(f"no water within 400 m of {x}, {y}")


def clear(start, course):
    (x, y), (dx, dy), r = start, heading(course), 0
    while r < FAR and wet(x + dx * (r + STEP), y + dy * (r + STEP)):
        r += STEP
    return r


def line(start, faces, flat, wind):
    best = None
    for side in (-90, 90):
        for d in range(-BAND, BAND + 1, 5):
            course = (wind + side + d) % 360
            r = clear(start, course)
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
    assert out[name]["runs"][:8] == out[name]["runs"][8:]  # a reach is the same with the wind from the other side, so the page keeps half of them
    print(f"  '{name}': [[{start[0]}, {start[1]}], " + ", ".join(f"[{r[0]}, {r[1]}]" if r else "null" for r in out[name]["runs"][:8]) + "],")
if len(sys.argv) > 2:
    json.dump(out, open(sys.argv[2], "w"))
