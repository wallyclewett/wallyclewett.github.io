#!/usr/bin/env python3
"""Build the map behind the rain radar: Gympie to the Gold Coast's edge, 227 km by 218 km, as if by moonlight.
The TV app's is wider and not as tall, to suit its screen.

Source: Copernicus Sentinel-2 L2A from the public sentinel-cogs bucket on AWS, the same as make_photo.py. Free to use
with the credit "Contains modified Copernicus Sentinel data <year>". Two clear passes four days apart cover it: the
first has the land, the second the islands and the sea to the east.

It's cut and stretched to sit exactly on the radar's own tiles (Web Mercator, zoom 7, 512 dots a tile), from WEST to
EAST and NORTH to SOUTH in dots from the top left of tile 118/73. radar.js has the same corner and size, and so does
the TV app's own radar.js for the second one. The page's other map, further out, is make_region_wide.py's.
The third is for the page's two closer levels: 114 km by 109 km, three times as fine, with Caloundra in the middle.

    pip install rasterio pillow numpy
    python make_region.py ../region.webp
    QUALITY=80 python make_region.py ../../apple-tv/app/Map/region.jpg 24 488 305 625
    FINE=12 QUALITY=25 python make_region.py ../region-near.webp 122 330 365 565
"""
import concurrent.futures as cf, math, os, sys
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
if os.environ.get("SSL_CERT_FILE"):
    os.environ.setdefault("GDAL_CURL_CA_BUNDLE", os.environ["SSL_CERT_FILE"])
import numpy as np, rasterio
from PIL import Image, ImageFilter
from rasterio.enums import Resampling
from rasterio.transform import Affine
from rasterio.warp import reproject

WEST, EAST, NORTH, SOUTH = map(int, sys.argv[2:6]) if len(sys.argv) > 2 else (24, 440, 265, 665)
FINE = int(os.environ.get("FINE", 4))  # how many dots of the picture to one of the radar's
PASSES = [("S2A", "20260808", "MS NS MR NR MQ NQ"), ("S2C", "20260812", "NS NR NQ PS PR PQ")]
BUCKET = "/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/56/J/"
WORLD = 2 * math.pi * 6378137
DOT = WORLD / (128 * 512) / FINE
GRID = Affine(DOT, 0, (118 * 512 + WEST) * FINE * DOT - WORLD / 2, 0, -DOT, WORLD / 2 - (73 * 512 + NORTH) * FINE * DOT)
SIZE = ((SOUTH - NORTH) * FINE, (EAST - WEST) * FINE)


def band(job):
    craft, day, square, name = job
    scene = f"{square}/{day[:4]}/{int(day[4:6])}/{craft}_56J{square}_{day}_0_L2A/{name}.tif"
    out = np.zeros(SIZE, "f4")
    try:
        with rasterio.open(BUCKET + scene) as d:
            n = d.height // (4 if FINE > 4 else 10)  # 40 m or 100 m to a dot is plenty
            a = d.read(1, out_shape=(n, n), resampling=Resampling.average).astype("f4")
            reproject(a, out, src_transform=d.transform * Affine.scale(d.width / n), src_crs=d.crs, src_nodata=0, dst_transform=GRID, dst_crs="EPSG:3857", dst_nodata=0, resampling=Resampling.cubic)
    except rasterio.errors.RasterioIOError as e:
        print("no", scene, str(e)[:80])
    return out / 10000


def step(v, a, b):
    u = np.clip((v - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype("u1")).filter(ImageFilter.GaussianBlur(r)), "f4") / 255


jobs = [(c, d, s, b) for c, d, squares in PASSES for s in squares.split() for b in ("B04", "B03", "B02", "B08")]
with cf.ThreadPoolExecutor(8) as pool:
    got = dict(zip(jobs, pool.map(band, jobs)))
layers = []
for c, d, squares in PASSES:
    a = np.zeros((*SIZE, 4), "f4")
    for s in squares.split():
        b = np.dstack([got[c, d, s, n] for n in ("B04", "B03", "B02", "B08")])
        a = np.where((a[..., :1] <= 0) & (b.min(2, keepdims=True) > 0), b, a)
    layers.append(a)
first, second = layers
have = [(a.min(2) > 0).astype("f4") for a in layers]
edge = step(blur(have[0], 3.5 * FINE), .55, .98)[..., None] * have[0][..., None]  # fades from the first pass into the second
a = np.where(have[1][..., None] > 0, first * edge + second * (1 - edge), first)
seen = np.maximum(*have)[..., None]
np.save(os.environ.get("RAW", "/dev/null"), a) if os.environ.get("RAW") else None
red, green, blue, nir = np.moveaxis(a, 2, 0)
water = blur(step((green - nir) / (green + nir + 1e-4), -.05, .2) * (1 - step(nir, .08, .13)), .8)[..., None]
water = np.where(seen > 0, water, 1)
# Out past the islands it's all open sea: no glare, passing cloud or ships.
out_at_sea = step(np.arange(SIZE[1]) / FINE + WEST, 312, 320)[None, :, None]
water = np.maximum(water, out_at_sea)

rgb = np.clip(a[..., :3], 0, 1)
grey = lambda v: (v @ [.3, .59, .11])[..., None]
land = np.clip(rgb / .22, 0, None) ** .8
land = grey(land) + (land - grey(land)) * .9
land = land * [.62, .74, .80] * .76 + [.012, .035, .055]
shoal = np.clip((grey(rgb) - .035) / .10, 0, 1)
SEA = np.array([.030, .125, .195])
out = land * (1 - water) + (SEA + shoal * [.03, .16, .17] * (seen > 0) * (1 - out_at_sea)) * water
Image.fromarray((np.clip(out, 0, 1) * 255).astype("u1")).save(sys.argv[1], quality=int(os.environ.get("QUALITY", 52)))
print(sys.argv[1], SIZE[::-1], os.path.getsize(sys.argv[1]) // 1024, "KB")
