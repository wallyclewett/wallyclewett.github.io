#!/usr/bin/env python3
"""Build the picture of the whole coast that sits under the clouds, plus a small map of where the land is.

Source: Copernicus Sentinel-2 L2A from the public sentinel-cogs bucket on AWS, as in make_photo.py, from two
cloudless mornings: 20 September 2026, and 3 September where that pass didn't reach. Free to use with the credit
"Contains modified Copernicus Sentinel data <year>". It covers WEST to EAST and NORTH to SOUTH in metres from
(-26.81, 153.13), the same grid as clouds.js. Far from land the sea is one plain blue.

    pip install rasterio pillow numpy scipy
    python make_coast.py ../coast
"""
import concurrent.futures as cf, os, sys
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
if os.environ.get("SSL_CERT_FILE"):
    os.environ.setdefault("CURL_CA_BUNDLE", os.environ["SSL_CERT_FILE"])
import numpy as np, rasterio
from PIL import Image, ImageFilter
from rasterio.enums import Resampling
from rasterio.warp import transform
from rasterio.windows import from_bounds
from scipy.ndimage import binary_opening, distance_transform_edt, gaussian_filter, label

OUT = sys.argv[1]
WEST, EAST, NORTH, SOUTH = -112000, 128000, -200000, 160000
PIXEL, CELL = 160, 2000  # metres, in the picture and in the map of the land
BUCKET = "/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/56/J/"
LATE = [f"{s}/2026/9/S2B_56J{s}_20260920_{n}_L2A" for s, n in [("MR", 0), ("NR", 0), ("MS", 0), ("NS", 0), ("MQ", 0), ("NQ", 0), ("MQ", 1), ("NQ", 1), ("MR", 1), ("MT", 0), ("NT", 0), ("MP", 0), ("NP", 0)]]
EARLY = [f"{s}/2026/9/S2A_56J{s}_20260903_0_L2A" for s in ["NR", "NQ", "PR", "PQ", "NP"]]
E0, N0 = (v[0] for v in transform("EPSG:4326", "EPSG:32756", [153.13], [-26.81]))
SIZE = ((SOUTH - NORTH) // PIXEL, (EAST - WEST) // PIXEL)


def read(job):
    scene, band = job
    out = np.zeros(SIZE, "f4")
    with rasterio.open(f"{BUCKET}{scene}/{band}.tif") as d:
        l, b, r, t = d.bounds
        x0, x1 = max(0, int(np.ceil((l - E0 - WEST) / PIXEL))), min(SIZE[1], int((r - E0 - WEST) // PIXEL))
        y0, y1 = max(0, int(np.ceil((N0 - t - NORTH) / PIXEL))), min(SIZE[0], int((N0 - b - NORTH) // PIXEL))
        if x1 > x0 and y1 > y0:
            w = from_bounds(E0 + WEST + x0 * PIXEL, N0 - NORTH - y1 * PIXEL, E0 + WEST + x1 * PIXEL, N0 - NORTH - y0 * PIXEL, d.transform)
            out[y0:y1, x0:x1] = d.read(1, window=w, out_shape=(y1 - y0, x1 - x0), resampling=Resampling.average).astype("f4") / 10000
    return out


def morning(scenes):  # one picture from many squares: blue, green, red and near infrared
    with cf.ThreadPoolExecutor(8) as pool:
        bands = list(pool.map(read, [(s, b) for s in scenes for b in ("B04", "B03", "B02", "B08")]))
    pic, got = np.zeros((*SIZE, 4), "f4"), np.zeros(SIZE, bool)
    for i in range(len(scenes)):
        a = np.dstack(bands[i * 4:i * 4 + 4])
        new = (a.min(2) > 0) & ~got
        pic[new], got = a[new], got | new
    return pic, got


def step(v, a, b):
    u = np.clip((v - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def wetness(p):  # water reflects green and swallows near infrared
    return step((p[..., 1] - p[..., 3]) / (p[..., 1] + p[..., 3] + 1e-4), -.05, .15) * (1 - step(p[..., 3], .09, .14))


late, seen = morning(LATE)
early, seen2 = morning(EARLY)
both = np.where(seen[..., None], late, early)
known = seen | seen2
wet = wetness(both)
# Clouds and foam offshore aren't land: land is one of the big pieces, and everything else out there is sea.
solid, _ = label(binary_opening((wet < .5) & known, iterations=1))
sizes = np.bincount(solid.ravel())
sizes[0] = 0
ground = np.isin(solid, np.flatnonzero(sizes * (PIXEL / 1000) ** 2 > 2))  # islands over 2 square kilometres
x = np.broadcast_to(WEST + (np.arange(SIZE[1]) + .5) * PIXEL, SIZE)
y = np.broadcast_to((NORTH + (np.arange(SIZE[0]) + .5) * PIXEL)[:, None], SIZE)
ground &= (x < 45000) & ~((x > 14000 + np.clip((-165000 - y) / 2, 0, 14000)) & (y < 15000))  # nothing but sea out there
land = np.clip(gaussian_filter((ground | ((wet < .5) & (distance_transform_edt(~ground) < 3))).astype("f4"), .6), 0, 1)
away = distance_transform_edt(land < .5) * PIXEL  # metres from land


def calm(p, ok):  # takes the sun's glitter off the sea, judged from the near infrared, which water should swallow
    deep = ok & (away > 3000) & (p[..., 3] < .06)
    dark = np.percentile(p[..., 3][deep], 2)
    return np.clip(p[..., :3] - .92 * np.clip(p[..., 3] - dark, 0, .2)[..., None], .001, None)


grey = lambda a: a @ [.3, .59, .11]
def tone(a, floor, white, gamma, colour):  # as in make_photo.py
    a = np.clip((a - floor) / (white - floor), 0, None) ** gamma
    a = a / (1 + .25 * a ** 2)
    g = grey(a)[..., None]
    return np.clip(g + (a - g) * colour, 0, 1)


ink = lambda p: tone(p, np.array([.004, .008, .006]), np.array([.17, .165, .155]), .70, 1.22) * [.80, 1.05, 1.04]
seas = [ink(calm(p, ok)) for p, ok in ((early, seen2), (late, seen))]
OPEN = np.array([.015, .135, .275])  # the plain blue, as far out as the beach photo goes
near = [step(away, 17000, 3500), step(away, 11000, 2500)]
fair = [gaussian_filter((ok & (p[..., 3] < .07) | (away < 1500)).astype("f4"), 2) for p, ok in ((early, seen2), (late, seen))]
sea = np.broadcast_to(OPEN, (*SIZE, 3))
for s, w, f, ok in [(seas[1], near[1], fair[1], seen), (seas[0], near[0], fair[0], seen2)]:
    edge = np.clip(distance_transform_edt(ok) / 60, 0, 1) if not ok.all() else 1  # joins without a seam
    k = (w * step(f, .55, .95) * edge)[..., None]
    sea = sea * (1 - k) + np.maximum(s, OPEN) * k
soil = tone(both[..., :3], np.array([.010, .014, .010]), .36, .66, 1.1) * [.84, .85, .82]
out = np.clip(soil * land[..., None] + sea * (1 - land[..., None]), 0, 1)
img = Image.fromarray((out * 255).astype("u1")).filter(ImageFilter.UnsharpMask(1.2, 60, 2))
img.save(f"{OUT}.webp", quality=72, method=6)
cells = Image.fromarray((land * 255).astype("u1")).resize(((EAST - WEST) // CELL, (SOUTH - NORTH) // CELL), Image.BOX)
cells.save(f"{OUT}-land.png", optimize=True)
print(img.size, cells.size, *(f"{f} {os.path.getsize(f) / 1024:.1f} KB" for f in (f"{OUT}.webp", f"{OUT}-land.png")), "nothing seen on", round(float((~known).mean()), 3))
