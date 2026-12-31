#!/usr/bin/env python3
"""Build the map's closest photo, Golden Beach to Kings Beach at 2.5 m a dot, plus its mask of where the water is.

The satellite's 10 m dots are too coarse this close. So the houses, streets, trees and jetties take their detail from
Queensland's aerial photo of July to September 2022 (Sunshine Coast LGA, 10 cm), and the colours, the sand and the
water stay the satellite's, because the sandbanks have moved since. It covers WEST to EAST and NORTH to SOUTH in metres
from (-26.81, 153.13), as in make_photo.py, and starts from the photo and mask that makes.

Aerial photo: "Queensland imagery latest state program public basemap service", (c) State of Queensland (Department of
Natural Resources and Mines, Manufacturing and Regional and Rural Development), CC BY-NC 4.0, changed as above. That
means for non-commercial use only: anything sold needs another photo here.
https://www.data.qld.gov.au/dataset/queensland-imagery-latest-state-program-public-basemap-service

    pip install rasterio pillow numpy
    python make_near.py ../photo ../photo-near
"""
import concurrent.futures as cf, io, json, os, sys, urllib.parse, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from rasterio.warp import transform

FAR, OUT = sys.argv[1:3]
WEST, EAST, NORTH, SOUTH, DOT = -1700, 2100, -3600, 5400, 2.5
SIZE = (int((EAST - WEST) / DOT), int((SOUTH - NORTH) / DOT))
SERVER = "https://spatial-img.information.qld.gov.au/arcgis/rest/services/Basemaps/LatestStateProgram_AllUsers/ImageServer/exportImage?"
E0, N0 = (v[0] for v in transform("EPSG:4326", "EPSG:32756", [153.13], [-26.81]))
# The jetties are thinner than the satellite can see, so they're marked by hand: metres east and south, end to end.
JETTIES = [[(-1068, 2590), (-1028, 2608), (-1026, 2604)], [(-1003, 2309), (-973, 2344)], [(-1129, 2455), (-1115, 2455)],
           [(-852, 945), (-826, 949), (-829, 968)], [(1299, -748), (1296, -766), (1288, -773)]]


def strip(i, deep=(SOUTH - NORTH) // 5):  # the server allows 2,048 dots down at most, so it comes in five, at 1 m a dot
    top = N0 - NORTH - i * deep
    ask = dict(bbox=f"{E0 + WEST},{top - deep},{E0 + EAST},{top}", bboxSR=32756, imageSR=32756, size=f"{EAST - WEST},{deep}", format="jpg", compressionQuality=92,
               interpolation="RSP_BilinearInterpolation", mosaicRule=json.dumps(dict(mosaicMethod="esriMosaicLockRaster", lockRasterIds=[5636])), f="image")
    with urllib.request.urlopen(SERVER + urllib.parse.urlencode(ask), timeout=60) as r:
        return Image.open(io.BytesIO(r.read())).convert("RGB")


def cut(path, dot, mode):  # the same ground out of the wider photo
    return Image.open(path).convert(mode).crop(((WEST + 2700) / dot, (NORTH + 9000) / dot, (EAST + 2700) / dot, (SOUTH + 9000) / dot)).resize(SIZE, Image.BICUBIC)


def step(v, a, b):
    u = np.clip((v - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


part = lambda im: np.asarray(im, "f4") / 255
def blur(a, metres):
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255).astype("u1"))
    return part(im.filter(ImageFilter.GaussianBlur(metres / DOT)))


whole = Image.new("RGB", (EAST - WEST, SOUTH - NORTH))
with cf.ThreadPoolExecutor(2) as pool:
    for i, im in enumerate(pool.map(strip, range(5))):
        whole.paste(im, (0, i * im.height))
air, sat, mask = whole.resize(SIZE, Image.LANCZOS), cut(f"{FAR}.webp", 5, "RGB"), cut(f"{FAR}-water.webp", 10, "RGBA")
wet = mask.getchannel("A")
x, y = np.meshgrid(WEST + np.arange(SIZE[0]) * DOT, NORTH + np.arange(SIZE[1]) * DOT)

# The aerial photo takes the satellite's colours, matched where both see the town.
town = (part(wet) < .05) & (y < 3400) & (x < 800)
s, a, tone = blur(sat, 14), blur(air, 14), part(air).copy()
for c in range(3):
    slope, start = np.polyfit(a[..., c][town][::40], s[..., c][town][::40], 1)
    tone[..., c] = np.clip(tone[..., c] * slope + start, 0, 1)
# Its detail goes where the two agree and it's dry, all through the town, and along the jetties. It fades out up north, under the page's words.
same, dry = 1 - step(np.abs(blur(tone, 16) - blur(sat, 16)).mean(2), .07, .15), 1 - step(blur(wet, 3), .25, .7)
small = (SIZE[0] // 4, SIZE[1] // 4)
shore = blur(np.asarray(wet.resize(small, Image.BOX).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(2)).resize(SIZE, Image.BICUBIC), "f4") / 255, 3)
town = (1 - step(shore, .02, .3)) * np.maximum(1 - step(x, -700, -560), 1 - step(y, -560, -420)) * (1 - step(y, 3300, 3700) * step(x, -900, -700))
pier = Image.new("L", SIZE, 0)
for line in JETTIES:
    ImageDraw.Draw(pier).line([((e - WEST) / DOT, (n - NORTH) / DOT) for e, n in line], fill=255, width=4)
use = (np.maximum(np.maximum(same, town) * dry, blur(pier, 2)) * (1 - step(-y, 1250, 1800)))[..., None]
town, fine, soft, wide = town[..., None], blur(tone, 7), blur(sat, 5), blur(tone, 40)
soft = soft * (1 - town) + (wide + (blur(sat, 40) - wide) * .6 + (fine - wide)) * town
out = np.clip((soft + tone - fine) * use + part(sat) * (1 - use), 0, 1)

img = Image.fromarray((out * 255).astype("u1")).filter(ImageFilter.UnsharpMask(.8, 45, 2))
img.save(f"{OUT}.webp", quality=58, method=6)
img.save(f"{OUT}.avif", quality=46, speed=3, subsampling="4:2:0")
alpha = mask.resize(small, Image.LANCZOS).getchannel("A")
Image.merge("LA", [Image.new("L", small, 0), alpha]).save(f"{OUT}-water.webp", quality=60, method=6)
print(img.size, *(f"{f} {os.path.getsize(f) // 1024} KB" for f in (f"{OUT}.webp", f"{OUT}.avif", f"{OUT}-water.webp")))
