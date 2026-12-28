#!/usr/bin/env python3
"""Build the small map of where the land is, which the clouds need: bare ground is brighter than bare sea, and warmer by day.

Source: Copernicus Sentinel-2 L2A from the public sentinel-cogs bucket on AWS, as in make_photo.py, from two
cloudless mornings: 20 September 2026, and 3 September where that pass didn't reach. Free to use with the credit
"Contains modified Copernicus Sentinel data <year>". It covers WEST to EAST and NORTH to SOUTH in metres from
(-26.81, 153.13), the same as coast.js. White is land, black is sea.

    pip install rasterio pillow numpy scipy
    python make_coast.py ../coast-land.png
"""
import concurrent.futures as cf, os, sys
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
if os.environ.get("SSL_CERT_FILE"):
    os.environ.setdefault("CURL_CA_BUNDLE", os.environ["SSL_CERT_FILE"])
import numpy as np, rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.warp import transform
from rasterio.windows import from_bounds
from scipy.ndimage import binary_opening, distance_transform_edt, gaussian_filter, label

OUT = sys.argv[1]
WEST, EAST, NORTH, SOUTH = -112000, 128000, -200000, 160000
PIXEL, CELL = 160, 2000  # metres, while working it out and in the finished map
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


def morning(scenes):  # one picture from many squares: green and near infrared
    with cf.ThreadPoolExecutor(8) as pool:
        bands = list(pool.map(read, [(s, b) for s in scenes for b in ("B03", "B08")]))
    pic, got = np.zeros((*SIZE, 2), "f4"), np.zeros(SIZE, bool)
    for i in range(len(scenes)):
        a = np.dstack(bands[i * 2:i * 2 + 2])
        new = (a.min(2) > 0) & ~got
        pic[new], got = a[new], got | new
    return pic, got


def step(v, a, b):
    u = np.clip((v - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def wetness(p):  # water reflects green and swallows near infrared
    return step((p[..., 0] - p[..., 1]) / (p[..., 0] + p[..., 1] + 1e-4), -.05, .15) * (1 - step(p[..., 1], .09, .14))


late, seen = morning(LATE)
early, seen2 = morning(EARLY)
known = seen | seen2
wet = wetness(np.where(seen[..., None], late, early))
# Clouds and foam offshore aren't land: land is one of the big pieces, and everything else out there is sea.
solid, _ = label(binary_opening((wet < .5) & known, iterations=1))
sizes = np.bincount(solid.ravel())
sizes[0] = 0
ground = np.isin(solid, np.flatnonzero(sizes * (PIXEL / 1000) ** 2 > 2))  # islands over 2 square kilometres
x = np.broadcast_to(WEST + (np.arange(SIZE[1]) + .5) * PIXEL, SIZE)
y = np.broadcast_to((NORTH + (np.arange(SIZE[0]) + .5) * PIXEL)[:, None], SIZE)
ground &= (x < 45000) & ~((x > 14000 + np.clip((-165000 - y) / 2, 0, 14000)) & (y < 15000))  # nothing but sea out there
land = np.clip(gaussian_filter((ground | ((wet < .5) & (distance_transform_edt(~ground) < 3))).astype("f4"), .6), 0, 1)
cells = Image.fromarray((land * 255).astype("u1")).resize(((EAST - WEST) // CELL, (SOUTH - NORTH) // CELL), Image.BOX)
cells.save(OUT, optimize=True)
print(cells.size, f"{os.path.getsize(OUT) / 1024:.1f} KB", "nothing seen on", round(float((~known).mean()), 3))
