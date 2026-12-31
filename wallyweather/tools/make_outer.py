#!/usr/bin/env python3
"""Build the map's two outer photos from one Sentinel-2 satellite pass: Golden Beach to Cotton Tree, and to Noosa.
Each gets a mask of where the water is.

Source and credit are as in make_photo.py, and so are the colours. Out here the open sea also shows algae slicks, boats
and the joins between the satellite's tiles, and the mask takes some of those for land, which would throw shadows in
the waves. So it cleans them out of both. The sandbanks south of Caloundra stay as they are, and so do Mudjimba Island and
the corner of Moreton Island. The deep sea takes the navy of the photo make_photo.py makes, so nothing jumps as you zoom.

    pip install rasterio pillow numpy scipy
    python make_outer.py north ../photo ../photo-north 56/J/NR/2026/9/S2B_56JNR_20260920_0_L2A
    python make_outer.py coast ../photo ../photo-coast 56/J/NR/2026/9/S2B_56JNR_20260920_0_L2A 56/J/MR/2026/9/S2B_56JMR_20260920_0_L2A 56/J/NS/2026/9/S2B_56JNS_20260920_0_L2A 56/J/MS/2026/9/S2B_56JMS_20260920_0_L2A
"""
import concurrent.futures as cf, os, sys
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
for name in ("CURL_CA_BUNDLE", "GDAL_CURL_CA_BUNDLE") if os.environ.get("SSL_CERT_FILE") else ():
    os.environ.setdefault(name, os.environ["SSL_CERT_FILE"])
import numpy as np, rasterio
from PIL import Image, ImageFilter
from rasterio.enums import Resampling
from rasterio.warp import transform
from rasterio.windows import from_bounds
from scipy import ndimage as nd

WHICH, HOME, OUT, *SCENES = sys.argv[1:]
WEST, EAST, NORTH, SOUTH, DOT, ISLAND = dict(north=(-9500, 9500, -27000, 14000, 20, 5), coast=(-24000, 24000, -66000, 42000, 50, 20))[WHICH]  # as in levels.js, then metres a dot, and the smallest land it's sure of, in sq km
BUCKET = "/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/"
E0, N0 = (v[0] for v in transform("EPSG:4326", "EPSG:32756", [153.13], [-26.81]))
SIZE, BANDS = ((SOUTH - NORTH) // DOT, (EAST - WEST) // DOT), ["B04", "B03", "B02", "B08"]


def band(job):
    with rasterio.open(f"{BUCKET}{job[0]}/{job[1]}.tif") as d:
        w = from_bounds(E0 + WEST, N0 - SOUTH, E0 + EAST, N0 - NORTH, d.transform)
        return d.read(1, window=w, out_shape=SIZE, resampling=Resampling.average, boundless=True, fill_value=0).astype("f4") / 10000


def step(v, a, b):
    u = np.clip((v - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype("u1")).filter(ImageFilter.GaussianBlur(r)), "f4") / 255


grey = lambda a: a @ [.3, .59, .11]
def tone(a, floor, white, gamma, colour):  # as in make_photo.py
    a = np.clip((a - floor) / (white - floor), 0, None) ** gamma
    a = a / (1 + .25 * a ** 2)
    g = grey(a)[..., None]
    return np.clip(g + (a - g) * colour, 0, 1)


jobs = [(s, b) for s in SCENES for b in BANDS]
with cf.ThreadPoolExecutor(8) as pool:
    got = dict(zip(jobs, pool.map(band, jobs)))
raw = np.zeros((*SIZE, 4), "f4")
for s in SCENES:  # each fills in what the ones before it don't cover
    a = np.dstack([got[s, b] for b in BANDS])
    raw = np.where((raw.min(2, keepdims=True) <= 0) & (a.min(2, keepdims=True) > 0), a, raw)
rgb, green, nir = np.clip(raw[..., :3], 0, 1), raw[..., 1], raw[..., 3]
water = blur(step((green - nir) / (green + nir + 1e-4), -.05, .15) * (1 - step(nir, .09, .14)), .9)[..., None]
land = tone(rgb, np.array([.010, .014, .010]), .36, .66, 1.1) * [.84, .85, .82]
sea = tone(rgb, np.array([.004, .008, .006]), np.array([.17, .165, .155]), .70, 1.22) * [.80, 1.05, 1.04]
img = Image.fromarray((np.clip(land * (1 - water) + sea * water, 0, 1) * 255).astype("u1")).filter(ImageFilter.UnsharpMask(1.2, 60, 2))
photo, alpha = np.asarray(img, "f4"), step(water[..., 0], .35, .9) * 255

# ---------- Match the deep sea to the map's ----------
weigh = np.array([.3, .59, .11])
def off_shore(rgb, wet, start):  # the usual colour of the open water, out past `start` dots
    return np.median(rgb[(wet > .9) & (np.arange(rgb.shape[1])[None, :] > start)], 0)
with Image.open(f"{HOME}.webp") as im:
    wet = np.asarray(Image.open(f"{HOME}-water.webp").convert("RGBA").getchannel("A").resize(im.size, Image.BILINEAR), "f4") / 255
    want = off_shore(np.asarray(im.convert("RGB"), "f4"), wet, 1150)
wet = alpha / 255
have = off_shore(photo, wet, SIZE[1] * .8)
dark = float(have @ weigh)
deep = np.clip(2.1 - photo @ weigh / dark, 0, 1) * np.clip((wet - .5) / .4, 0, 1)  # all of it where it's as dark as the open sea, none by twice that
deep = blur(deep, 3)[..., None]
photo = np.clip(photo * (1 - deep) + (want + (photo - have) * .7) * deep, 0, 255)

# ---------- Clean the open sea ----------
grow = lambda m, n: nd.binary_dilation(m, iterations=int(n))
dry = alpha < 128
bits, n = nd.label(dry, np.ones((3, 3)))
area = nd.sum(dry, bits, np.arange(n + 1)) * DOT * DOT / 1e6
south = np.array([0] + [c[0] for c in nd.center_of_mass(dry, bits, np.arange(1, n + 1))]) * DOT + NORTH
main = ((area >= ISLAND) | (south > 20000) & (area >= 1))[bits] & dry
off = nd.distance_transform_edt(~main) * DOT  # how far off the coast, in metres
keep = main | dry & (off < 1700)  # Mudjimba Island is 1 km off
gone = grow(dry & ~keep, max(3, 240 / DOT)) & (off >= 900)
alpha = np.where(gone | (off > 1500) & ~grow(keep, 3), 255, alpha)
open_sea = ~grow(keep, 2) & ~gone


def smooth(metres):  # the sea's own colour from round about, without the coast or the slicks
    share = np.maximum(nd.gaussian_filter(open_sea.astype("f4"), metres / DOT), 1e-3)
    return np.stack([nd.gaussian_filter(np.where(open_sea, photo[..., k], 0), metres / DOT) / share for k in range(3)], -1)


deep = 1 - step((np.arange(SIZE[0]) * DOT + NORTH)[:, None], -1500, 2500)  # north of the sandbanks
slick = np.clip(nd.gaussian_filter(grow(gone, max(2, 120 / DOT)).astype("f4"), max(1.5, 90 / DOT)) * 1.6, 0, 1)
near = np.maximum(step(off, 900, 2200) * deep, slick * step(off, 700, 1100))[..., None]
wide = (step(off, 2500, 7000) * deep)[..., None]
out = photo * (1 - near) + smooth(500) * near
out = out * (1 - wide) + smooth(2200) * wide
out += np.random.default_rng(1).normal(0, .8, SIZE)[..., None] * near  # a little grain, so the smooth parts don't band

img = Image.fromarray(np.clip(out, 0, 255).astype("u1"))
img.save(f"{OUT}.webp", quality=74, method=6)
img.save(f"{OUT}.avif", quality=55, speed=4, subsampling="4:2:0")
alpha = Image.fromarray(alpha.astype("u1"))
Image.merge("LA", [Image.new("L", alpha.size, 0), alpha]).save(f"{OUT}-water.webp", quality=60, method=6)
print(img.size, *(f"{f} {os.path.getsize(f) // 1024} KB" for f in (f"{OUT}.webp", f"{OUT}.avif", f"{OUT}-water.webp")))
