#!/usr/bin/env python3
"""Build the map's photo from a Sentinel-2 satellite pass, plus a mask of where the water is.

Source: Copernicus Sentinel-2 L2A at 10 m, from the public sentinel-cogs bucket on AWS. Free to
use with the credit "Contains modified Copernicus Sentinel data <year>". The photo covers WEST to
EAST and NORTH to SOUTH in metres from (-26.81, 153.13), the same grid as coast.json.

    pip install rasterio pillow numpy
    python make_photo.py 56/J/NR/2026/9/S2B_56JNR_20260920_0_L2A ../photo

It saves the photo twice: most browsers take the AVIF, and the page falls back to the WebP. (The AVIF there
now was made from the WebP, with the same settings, using Pillow 13.)

The TV app has its own copy, with a little more to the west and east and less to the south. Give the four
edges to get a JPEG of just the photo:
    python make_photo.py 56/J/NR/2026/9/S2B_56JNR_20260920_0_L2A ../../apple-tv/app/Map/photo -3600 5000 -8700 5300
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

SCENE, OUT, *edges = sys.argv[1:]
WEST, EAST, NORTH, SOUTH = map(int, edges or (-2700, 4500, -9000, 7400))
BUCKET = "/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/"
E0, N0 = (v[0] for v in transform("EPSG:4326", "EPSG:32756", [153.13], [-26.81]))
SIZE = ((SOUTH - NORTH) // 5, (EAST - WEST) // 5)  # twice the satellite's 10 m


def band(name):
    with rasterio.open(f"{BUCKET}{SCENE}/{name}.tif") as d:
        w = from_bounds(E0 + WEST, N0 - SOUTH, E0 + EAST, N0 - NORTH, d.transform)
        return d.read(1, window=w, out_shape=SIZE, resampling=Resampling.lanczos).astype("f4") / 10000


def step(v, a, b):
    u = np.clip((v - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype("u1")).filter(ImageFilter.GaussianBlur(r)), "f4") / 255


with cf.ThreadPoolExecutor(4) as pool:
    red, green, blue, nir = pool.map(band, ["B04", "B03", "B02", "B08"])
rgb = np.clip(np.dstack([red, green, blue]), 0, 1)
# Water reflects green and swallows near infrared.
water = blur(step((green - nir) / (green + nir + 1e-4), -.05, .15) * (1 - step(nir, .09, .14)), 1.2)[..., None]

grey = lambda a: a @ [.3, .59, .11]
def tone(a, floor, white, gamma, colour):  # exposure, contrast, then colour strength
    a = np.clip((a - floor) / (white - floor), 0, None) ** gamma
    a = a / (1 + .25 * a ** 2)  # rolls the brightest roofs and sand off gently
    g = grey(a)[..., None]
    return np.clip(g + (a - g) * colour, 0, 1)

land = tone(rgb, np.array([.010, .014, .010]), .36, .66, 1.1) * [.84, .85, .82]
sea = tone(rgb, np.array([.004, .008, .006]), np.array([.17, .165, .155]), .70, 1.22) * [.80, 1.05, 1.04]
out = np.clip(land * (1 - water) + sea * water, 0, 1)
img = Image.fromarray((out * 255).astype("u1")).filter(ImageFilter.UnsharpMask(1.6, 70, 2))
if edges:
    img.save(f"{OUT}.jpg", quality=88, subsampling=0, optimize=True)
    sys.exit(print(img.size, os.path.getsize(f"{OUT}.jpg") // 1024, "KB"))
img.save(f"{OUT}.webp", quality=74, method=6)
img.save(f"{OUT}.avif", quality=50, speed=2, subsampling="4:2:0")  # what most browsers get, at a bit over half the size
alpha = Image.fromarray((step(water[..., 0], .35, .9) * 255).astype("u1")).resize((SIZE[1] // 2, SIZE[0] // 2), Image.LANCZOS)
Image.merge("LA", [Image.new("L", alpha.size, 0), alpha]).save(f"{OUT}-water.webp", quality=60, method=6)
print(img.size, *(f"{f} {os.path.getsize(f) // 1024} KB" for f in (f"{OUT}.webp", f"{OUT}.avif", f"{OUT}-water.webp")))
