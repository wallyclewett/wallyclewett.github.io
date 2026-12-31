#!/usr/bin/env python3
"""Build the wider map behind the rain radar: Hervey Bay to Byron Bay, 454 km by 436 km, in the same colours as make_region.py's.

It has Caloundra in the middle and sits exactly on the radar's zoom 6 pictures, two dots of photo to each of theirs (see
MAPS in radar.js). It's too big for one clear day, so it comes from twelve passes of Copernicus Sentinel-2. For each dot it
takes the one a third of the way up from the darkest, which leaves out both clouds and their shadows. Free to use with the
credit "Contains modified Copernicus Sentinel data <year>".

    pip install rasterio pillow numpy
    python make_region_wide.py ../region-wide.webp
"""
import concurrent.futures as cf, math, os, sys, warnings
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
if os.environ.get("SSL_CERT_FILE"):
    os.environ.setdefault("GDAL_CURL_CA_BUNDLE", os.environ["SSL_CERT_FILE"])
import numpy as np, rasterio
from PIL import Image, ImageFilter
from rasterio.enums import Resampling
from rasterio.transform import Affine
from rasterio.warp import reproject

# Each pass, and its squares with little enough cloud.
PASSES = [
    ("S2B", "20260605", "KP KQ KR KS KT LQ LR LS LT"),
    ("S2C", "20260713", "MP MQ NP NQ NR NS PP PQ PR PS"),
    ("S2B", "20260715", "KP KQ KR KS KT LQ LR LS LT"),
    ("S2A", "20260808", "KP KQ KR KS KT LP LQ LR LS LT MP MQ MR MS MT NQ NR NS NT PS"),
    ("S2B", "20260811", "KQ KR KS KT LR LS LT MP MQ MR MS MT NP NQ NR NS NT PS"),
    ("S2C", "20260812", "MP MQ NP NQ NR NS NT PP PQ PR PS"),
    ("S2A", "20260903", "MP MQ NP NQ NR NS NT PP PQ PR PS"),
    ("S2C", "20260905", "KP KQ KR KS KT LP LQ LR LS LT MP MQ MR MS MT NP NT"),
    ("S2C", "20260915", "KP KQ KR KS KT LP LQ LR LS LT MP MQ MR MS MT NP NQ NR NS NT PS"),
    ("S2B", "20260920", "KP KQ KR KS KT LP LQ LR LS LT MP MQ MR MS MT NP NQ NR NS NT PS"),
    ("S2B", "20261006", "MP MQ NP NQ NS NT PP PQ PR PS"),
    ("S2A", "20261007", "KP KQ KR KS KT LP LR LS LT MQ MS MT NP NQ NR NT PS"),
]
# How far east the land reaches, down the photo. Past it is all open sea: no glare, passing cloud, ships or joins between passes.
COAST = [(0, 925), (60, 925), (100, 912), (370, 836), (436, 868), (520, 836), (620, 840), (790, 850), (850, 960), (885, 968), (1000, 972), (1046, 996), (1100, 975), (1290, 958), (1345, 1000), (1480, 1004), (1545, 1030), (1600, 1026)]
BUCKET = "/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/56/J/"
FINE = 2  # how many dots of the photo to one of the radar's at zoom 7, or four at zoom 6
WEST, EAST, NORTH, SOUTH = 226 - 416, 226 + 416, 465 - 400, 465 + 400  # in dots from the top left of tile 118/73, like make_region.py's
WORLD = 2 * math.pi * 6378137
DOT = WORLD / (128 * 512) / FINE
GRID = Affine(DOT, 0, (118 * 512 + WEST) * FINE * DOT - WORLD / 2, 0, -DOT, WORLD / 2 - (73 * 512 + NORTH) * FINE * DOT)
SIZE = ((SOUTH - NORTH) * FINE, (EAST - WEST) * FINE)
GREY = np.array([.3, .59, .11], "f4")


def band(job):
    craft, day, square, name = job
    scene = f"{square}/{day[:4]}/{int(day[4:6])}/{craft}_56J{square}_{day}_0_L2A/{name}.tif"
    for go in range(3):
        try:
            out = np.zeros(SIZE, "f4")
            with rasterio.open(BUCKET + scene) as d:
                n = d.height // 16
                a = d.read(1, out_shape=(n, n), resampling=Resampling.average).astype("f4")
                reproject(a, out, src_transform=d.transform * Affine.scale(d.width / n), src_crs=d.crs, src_nodata=0, dst_transform=GRID, dst_crs="EPSG:3857", dst_nodata=0, resampling=Resampling.bilinear)
            return out / 10000
        except rasterio.errors.RasterioIOError as e:
            wrong = str(e)[:80]
    sys.exit(f"can't read {scene}: {wrong}")  # a hole would show


def whole(job):
    craft, day, squares = job
    a = np.zeros((*SIZE, 4), "f4")
    with cf.ThreadPoolExecutor(8) as pool:
        for s in squares.split():
            b = np.dstack(list(pool.map(band, [(craft, day, s, n) for n in ("B04", "B03", "B02", "B08")])))
            a = np.where((a.min(2, keepdims=True) <= 0) & (b.min(2, keepdims=True) > 0), b, a)
    a[a.min(2) <= 0] = np.nan
    print(craft, day, f"{np.isfinite(a[..., 0]).mean():.0%}", flush=True)
    return a


def step(v, a, b):
    u = np.clip((v - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype("u1")).filter(ImageFilter.GaussianBlur(r)), "f4") / 255


warnings.filterwarnings("ignore")  # dots no pass has seen
stack = np.stack([whole(p) for p in PASSES])
light = stack[..., :3] @ GREY
count = np.isfinite(light).sum(0)
order = np.argsort(np.where(np.isfinite(light), light, 9), 0)
third = np.clip(np.floor((count - 1) * .34), 0, None).astype(int)
take = lambda k: np.take_along_axis(stack, np.take_along_axis(order, k[None], 0)[..., None], 0)[0]
a = np.nan_to_num((take(third) + take(np.minimum(third + 1, np.maximum(count - 1, 0)))) / 2)
seen = (count > 0).astype("f4")[..., None]

green, nir = a[..., 1], a[..., 3]
water = blur(step((green - nir) / (green + nir + 1e-4), -.05, .2) * (1 - step(nir, .08, .13)), .6)[..., None]
edge = np.interp(np.arange(SIZE[0]), *zip(*COAST))[:, None]
out_at_sea = step(np.arange(SIZE[1])[None, :] - edge, 4, 16)[..., None]
water = np.maximum(water, out_at_sea)

rgb = np.clip(a[..., :3], 0, 1)
grey = lambda v: (v @ GREY)[..., None]
land = np.clip(rgb / .22, 0, None) ** .8
land = grey(land) + (land - grey(land)) * .9
land = land * [.62, .74, .80] * .76 + [.012, .035, .055]
shoal = np.clip((grey(rgb) - .035) / .10, 0, 1)
SEA = np.array([.030, .125, .195])
out = land * (1 - water) + (SEA + shoal * [.03, .16, .17] * seen * (1 - out_at_sea)) * water
Image.fromarray((np.clip(out, 0, 1) * 255).astype("u1")).save(sys.argv[1], quality=int(os.environ.get("QUALITY", 52)))
print(sys.argv[1], SIZE[::-1], os.path.getsize(sys.argv[1]) // 1024, "KB")
