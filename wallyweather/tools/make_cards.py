#!/usr/bin/env python3
"""Build the picture at the top of each beach's card: the beach from straight above, north up, 1600 x 800, all in one look.

From Kings Beach north, the land, sand, surf and the sea's texture are Queensland's aerial photo of July to September
2022 (Sunshine Coast LGA, 10 cm, asked for here at 50 cm), and the colour of the deeper water is the satellite's, since
the aerial is pieced together from passes that don't match out there. South of Kings Beach the sand and the channels
have moved since 2022, so there all the sand and water is the satellite's, soft at 10 m a dot, and the aerial gives only
the streets, roofs and trees (and the concrete in HARD). Each FRAMES entry is the middle of the picture, in metres east and south of
(-26.81, 153.13) like beaches.js, how many metres it is across, and whether the satellite gives the sand.

Aerial photo: "Queensland imagery latest state program public basemap service", (c) State of Queensland (Department of
Natural Resources and Mines, Manufacturing and Regional and Rural Development), CC BY-NC 4.0, changed as above. That
means for non-commercial use only: anything sold needs another photo here.
https://www.data.qld.gov.au/dataset/queensland-imagery-latest-state-program-public-basemap-service
Satellite: Copernicus Sentinel-2 L2A, from the public sentinel-cogs bucket on AWS. Free to use with the credit
"Contains modified Copernicus Sentinel data <year>". It's the same pass as the map's photo, a calm clear morning.

    pip install rasterio pillow numpy opencv-python-headless
    python make_cards.py <folder for the downloads> .. [beach names]

Everything downloaded is kept in that folder, so a second run fetches nothing.
"""
import io, json, os, sys, time, urllib.parse, urllib.request
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
if os.environ.get("SSL_CERT_FILE"):
    os.environ.setdefault("CURL_CA_BUNDLE", os.environ["SSL_CERT_FILE"])
import cv2, numpy as np, rasterio
from PIL import Image
from rasterio.warp import transform
from rasterio.windows import from_bounds

FRAMES = {
    "Wurtulla Beach": (1060, -5750, 1180, False),
    "Currimundi Lake": (640, -4985, 1180, False),
    "Currimundi Beach": (1050, -4400, 1180, False),
    "Ballinger Beach": (1180, -3600, 1180, False),
    "Dicky Beach": (1230, -3250, 1180, False),
    "Moffat Beach": (1320, -2545, 1180, False),
    "Shelly Beach": (2200, -1463, 1180, False),
    "Kings Beach": (1480, -660, 1180, False),
    "Bulcock Beach": (-20, -160, 1800, True),
    "Happy Valley": (900, 30, 1800, True),
    "Golden Beach": (-350, 620, 1800, True),
    "Bribie Island North": (520, 960, 1800, True),
    "Sandbank": (-280, 1330, 1800, True),
    "Bribie Island South": (180, 1700, 1800, True),
    "Diamond Head": (-1010, 3306, 1900, True),
}
# Concrete at the water's edge that the satellite is too coarse to see, so the aerial keeps it: west, north, east and south, in the same metres.
HARD = [(-1883, 3420, -1864, 3450)]  # the June Street boat ramp
KEEP, OUT, *NAMES = sys.argv[1:]
SCENE, WEST, NORTH, EAST, SOUTH = "56/J/NR/2026/9/S2B_56JNR_20260920_0_L2A", -2700, -7000, 4500, 5000
BUCKET = "/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/"
SERVER = "https://spatial-img.information.qld.gov.au/arcgis/rest/services/Basemaps/LatestStateProgram_AllUsers/ImageServer/exportImage?"
E0, N0 = (v[0] for v in transform("EPSG:4326", "EPSG:32756", [153.13], [-26.81]))
EDGE, DOT = 300, .5  # metres worked out beyond the picture, so nothing's cut short at its edges, and metres a dot
cv2.setNumThreads(1)


def step(v, a, b):
    u = np.clip((v - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


grey = lambda a: (a @ np.float32([.3, .59, .11]))[..., None]
blur = lambda a, r: cv2.GaussianBlur(a, (0, 0), r, borderType=cv2.BORDER_REPLICATE)
def among(a, where, r):  # a blur that only looks at some of the picture
    return blur(a * (where if a.ndim == 2 else where[..., None]), r) / np.maximum(blur(where, r), 1e-4)[(...,) if a.ndim == 2 else (..., None)]


def tile(x, y):  # a square kilometre of the aerial photo
    path = f"{KEEP}/a{DOT}_{x}_{y}.jpg"
    if not os.path.exists(path):
        ask = dict(bbox=f"{E0 + x},{N0 - y - 1000},{E0 + x + 1000},{N0 - y}", bboxSR=32756, imageSR=32756, size="2000,2000", format="jpg", compressionQuality=92,
                   interpolation="RSP_BilinearInterpolation", mosaicRule=json.dumps(dict(mosaicMethod="esriMosaicLockRaster", lockRasterIds=[5636])), f="image")
        with urllib.request.urlopen(urllib.request.Request(SERVER + urllib.parse.urlencode(ask), headers={"User-Agent": "weather-page-test/1.0"}), timeout=90) as r:
            got = r.read()
        Image.open(io.BytesIO(got)).load()
        open(path, "wb").write(got)
        time.sleep(.6)
    return np.asarray(Image.open(path).convert("RGB"))


def aerial(x, y, wide, high):  # from its north-west corner
    out = np.zeros((int(high / DOT), int(wide / DOT), 3), "u1")
    for ty in range(int(y // 1000 * 1000), int(y + high), 1000):
        for tx in range(int(x // 1000 * 1000), int(x + wide), 1000):
            big, ox, oy = tile(tx, ty), int((tx - x) / DOT), int((ty - y) / DOT)
            part = big[max(0, -oy):out.shape[0] - oy, max(0, -ox):out.shape[1] - ox]
            out[max(0, oy):max(0, oy) + part.shape[0], max(0, ox):max(0, ox) + part.shape[1]] = part
    return out.astype("f4") / 255


def satellite():  # red, green, blue and near infrared, 10 m a dot
    path = f"{KEEP}/{SCENE.rsplit('/', 1)[1]}.npy"
    if not os.path.exists(path):
        bands = []
        for name in ("B04", "B03", "B02", "B08"):
            with rasterio.open(f"{BUCKET}{SCENE}/{name}.tif") as d:
                bands.append(d.read(1, window=from_bounds(E0 + WEST, N0 - SOUTH, E0 + EAST, N0 - NORTH, d.transform), out_shape=((SOUTH - NORTH) // 10, (EAST - WEST) // 10)))
        np.save(path, np.dstack(bands))
    return np.load(path).astype("f4") / 10000


def tone(a, floor, white, gamma, colour):  # as make_photo.py: exposure, contrast, then colour strength
    a = np.clip((a - np.float32(floor)) / (np.float32(white) - np.float32(floor)), 0, None) ** gamma
    a = a / (1 + .25 * a ** 2)
    return np.clip(grey(a) + (a - grey(a)) * colour, 0, 1)


raw = satellite()
rgb, nir, green = raw[..., :3], raw[..., 3], raw[..., 1]
WATER = step((green - nir) / (green + nir + 1e-4), -.05, .15) * (1 - step(nir, .09, .14))
land, sea = tone(rgb, [.010, .014, .010], .36, .66, 1.1) * np.float32([.84, .85, .82]), tone(rgb, [.004, .008, .006], [.17, .165, .155], .70, 1.22) * np.float32([.80, 1.05, 1.04])
# The open sea and the Passage, without the canals. White water glows in the infrared as sand does, but it's never yellow. It's only looked for in the surf, as roofs beside the Passage are white too.
body = cv2.morphologyEx((WATER > .5).astype("u1"), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
body = cv2.dilate(body, np.ones((7, 7), "u1")) & (WATER > .5).astype("u1")
_, names = cv2.connectedComponents(body)
body = (names == names[len(names) // 2, -5]).astype("u1")
near = lambda a, dots: cv2.dilate(a, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * dots + 1,) * 2))
foam = step(rgb[..., 2] / (rgb[..., 0] + 1e-4), .80, .95) * near(cv2.morphologyEx(body, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (51, 51))), 14) * near(body, 4)
WATER = np.maximum(WATER, foam)
# The same test before it's squeezed to yes or no: 0 is the waterline, and how far off 0 says how sure it is, which finds the line between two dots.
LINE = np.clip(np.maximum(np.minimum(((green - nir) / (green + nir + 1e-4) - .05) / .2, (.115 - nir) / .05), foam * 2 - 1), -1, 1)
body = np.maximum(body, (foam > .5).astype("u1"))
# What the satellite gives south of Kings Beach: the water, all that isn't green within 20 m of it, and the bare even ground beyond, which is sand. Streets and roofs are never that even.
bright, leafy = rgb.mean(2), blur((nir - rgb[..., 0]) / (nir + rgb[..., 0] + 1e-4), .7)
uneven = np.sqrt(np.maximum(blur(bright ** 2, 1.2) - blur(bright, 1.2) ** 2, 0)) / (blur(bright, 1.2) + .02)
bare = cv2.morphologyEx(((leafy < .28) & (uneven < .15)).astype("u1"), cv2.MORPH_OPEN, np.ones((3, 3), "u1"))
shore = near(body, 2) & (leafy < .33).astype("u1")
_, names = cv2.connectedComponents(near(bare, 1) & (leafy < .33).astype("u1") | shore, connectivity=4)
LOOSE = (names == names[len(names) // 2, -5]).astype("u1") | near(body, 6) & (WATER > .5).astype("u1")
# Away from the town, only real stands of trees are left to the aerial: weed on a sandbank is part of the sandbank.
_, names = cv2.connectedComponents(cv2.morphologyEx(1 - LOOSE, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21))), connectivity=4)
town = near((names == names[len(names) // 2, 0]).astype("u1"), 6)
trees = cv2.morphologyEx((leafy > .30).astype("u1") & (1 - LOOSE), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
_, stands, about, _ = cv2.connectedComponentsWithStats(trees)
trees = (trees & (about[stands, cv2.CC_STAT_AREA] > 250)).astype("u1")
LOOSE = np.where((town == 0) & (near(trees, 2) & (leafy > .30) == 0), 1, LOOSE).astype("u1")
_, names, about, _ = cv2.connectedComponentsWithStats(LOOSE, connectivity=4)
LOOSE = np.where((about[names, cv2.CC_STAT_AREA] < 400) & (near(body, 3) == 0), 0, LOOSE).astype("f4")  # thin heath in the middle of an island stays the aerial's
WATER = blur(WATER, .7)
OFF = cv2.distanceTransform(body, cv2.DIST_L2, 5) * 10  # metres out from the sand
sea = sea * (1 - .22 * step(grey(sea), .40, .75))  # the shallows, held down to the aerial photo's
dry = step(grey(land), .42, .60) * step(rgb[..., :1] - rgb[..., 2:], .02, .06)
land = land * (1 + dry * np.float32([.07, .01, -.10]))
land[..., 1] += .9 * np.maximum(0, (land[..., 0] + land[..., 2]) / 2 - land[..., 1] + .012) * (1 - step(grey(land)[..., 0], .25, .40))  # heath goes purple from space
even = lambda a: grey(a) + blur(a - grey(a), 1.3)  # each colour is taken a moment apart, so a boat or a wave leaves a rainbow. Its brightness stays
SPACE = even(land * (1 - WATER[..., None]) + sea * WATER[..., None])
# A dot on the waterline is half of each. Either side of it takes its colour from the nearest dots that are all one or the other.
def pure(a, sure):
    all_of_it = cv2.erode(sure, np.ones((3, 3), "u1"))[..., None]
    return even(a * all_of_it + among(a, sure ** 4 + 1e-3, .8) * (1 - all_of_it))
LAND, SEA = pure(land, 1 - WATER), pure(sea, WATER)
DEEP = among(SPACE, (OFF > 70).astype("f4"), 5)  # the sea's colour, without its surf


def firm(a, glare, metres=8):
    """Turns a soft step into a clean edge, where there's a clear one, at its half-way line. What's even stays even."""
    l, k = grey(a)[..., 0], cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * metres + 1,) * 2)
    low, high = cv2.erode(l, k), cv2.dilate(l, k)
    low, high = blur(low, metres / 2), blur(high, metres / 2)
    way = (l - low) / np.maximum(high - low, 1e-3)
    want = low + (high - low) * step(way, .32, .68)
    sure = step(high - low, .05, .12) * (1 - step(high, *glare))  # white water and wakes have no edge to find, so they stay soft
    return a * (1 + sure * (want / np.maximum(l, .02) - 1))[..., None]


def grade(c, w):
    """The one look: teal to blue sea with its depth kept, warm clean sand, quiet greens and roofs."""
    l = (c @ np.float32([.25, .6, .15]))[..., None]
    sea = (l + (c - l) * .73) ** .90 * np.float32([.96, .97, 1.03]) + np.float32([.006, .012, .022])
    foam = step(c.min(2, keepdims=True), .40, .62)
    sea = sea * (1 - foam) + (l * np.float32([.975, .985, .985]) + (c - l) * .12) * foam
    sea = np.dstack([np.minimum(sea[..., 0], sea[..., 1] * .99), sea[..., 1], np.maximum(sea[..., 2], sea[..., 1] * .99)])  # no pink in the white water
    sand = step((c[..., 0] - c[..., 2])[..., None], .012, .06) * step(l, .40, .58)
    green = step(c[..., 1:2] - .5 * (c[..., :1] + c[..., 2:3]), -.004, .02) * (1 - step(l, .30, .52))
    roof = step(l, .45, .85) * (1 - sand)
    land = c * (1 - .1 * roof) * (1 - roof * .5) + c.mean(2, keepdims=True) * np.float32([1, .985, .965]) * (1 - .1 * roof) * roof * .5 + green * l * np.float32([-.05, .03, -.07])
    land = land * (1 - sand * .55) + np.float32([.90, .805, .675]) * (l / .80) ** .8 * sand * .55
    land = np.clip(land, 0, 1) ** .88
    land = (.40 + (land - .40) * .80) * np.float32([1.015, 1, .975]) * (1 - sand) + land * sand
    return land * (1 - w) + sea * w


def picture(name):
    x, y, wide, moved = FRAMES[name]
    left, top, w, h = round(x - wide / 2 - EDGE), round(y - wide / 4 - EDGE), wide + 2 * EDGE, wide // 2 + 2 * EDGE
    size, small = (int(w / DOT), int(h / DOT)), (w // 5, h // 5)
    def cut(a, size, dot, how=cv2.INTER_CUBIC):  # the satellite's ground, at this picture's size
        return cv2.warpAffine(a, np.float32([[10 / dot, 0, (WEST - left) / dot + 5 / dot - .5], [0, 10 / dot, (NORTH - top) / dot + 5 / dot - .5]]), size, flags=how, borderMode=cv2.BORDER_REPLICATE)
    up = lambda a: cv2.resize(a, size, interpolation=cv2.INTER_CUBIC)
    air = aerial(left, top, w, h)
    if moved:
        metre = (w, h)
        dry, sea = (np.clip(up(firm(cut(a, metre, 1), glare)), 0, 1) for a, glare in ((LAND, (2, 3)), (SEA, (.50, .60))))
        line, soft = cut(LINE, metre, 1), (cut(WATER, metre, 1) > .5).astype("u1")
        for side, sign in ((soft, 1), (1 - soft, -1)):  # never more than 7 m from the half-way line of the soft edge
            line = np.where(cv2.distanceTransform(side, cv2.DIST_L2, 5) > 7, sign, line)
        for sign in (1, -1):  # a speck smaller than four of the satellite's dots could be anything, so it isn't drawn
            here = (line * sign > 0).astype("u1")
            _, names, about, _ = cv2.connectedComponentsWithStats(here, connectivity=4)
            known = np.bincount(names.ravel(), ((soft * 2. - 1) * sign > 0).ravel())  # and nor is one the soft picture doesn't have
            speck = cv2.dilate(((about[:, cv2.CC_STAT_AREA] < 400) | (known == 0))[names].astype("u1") & here, np.ones((5, 5), "u1")) > 0
            line = np.where(speck, -sign, line)
        wet = np.clip(up(step(line, -.14, .14)), 0, 1)[..., None]  # a couple of metres from sand to water
        loose = cut(LOOSE, small, 5, cv2.INTER_LINEAR)
        # Any sand or water left in the aerial beside that is from 2022 too, so it goes the same way.
        little = cv2.resize(air, small, interpolation=cv2.INTER_AREA)
        bright, by = blur(little.mean(2), 1), cv2.distanceTransform((loose < .5).astype("u1"), cv2.DIST_L2, 5) * 5
        even = np.sqrt(np.maximum(blur(little.mean(2) ** 2, 2) - blur(little.mean(2), 2) ** 2, 0))
        disc = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
        old = cv2.morphologyEx(((by < 160) & (bright > .50) & (even < .075) | (by < 60) & (even < .022)).astype("u1"), cv2.MORPH_OPEN, disc(7))
        old |= cv2.morphologyEx(((by < 45) & (bright > .42) & (even < .09)).astype("u1"), cv2.MORPH_OPEN, disc(3))
        loose = step(blur(np.maximum(loose, cv2.dilate(old, np.ones((5, 5), "u1")).astype("f4")), 1.6), .12, .55)
        hard = np.zeros(size[::-1], "f4")
        for a, b, c, d in HARD:
            hard[max(int((b - top) / DOT), 0):max(int((d - top) / DOT), 0), max(int((a - left) / DOT), 0):max(int((c - left) / DOT), 0)] = 1
        loose = (np.clip(up(loose), 0, 1) * (1 - blur(hard, 4)))[..., None]
        out = grade(air, np.float32(0)) * (1 - loose) + (grade(dry, np.float32(0)) * (1 - wet) + grade(sea, np.float32(1)) * wet) * loose
    else:
        little = cv2.resize(air, small, interpolation=cv2.INTER_AREA)
        off, deep = cut(OFF, small, 5, cv2.INTER_LINEAR), cut(DEEP, small, 5)
        bright = little.mean(2)
        calm = (off > 15).astype("f4") * (1 - step(bright - blur(bright, 12), .06, .14)) * (bright > .03) + 1e-5
        low = among(little, calm, 5)
        rough = among((bright - low.mean(2)) ** 2, calm, 30)
        gain = np.clip(.03 / np.sqrt(rough + 1e-6), .35, 1.3)  # glare makes some of the sea much rougher than the rest
        blue = among(step(np.minimum(little[..., 1], little[..., 2] + .03) - little[..., 0], -.045, 0), calm, 2)
        use = blur(np.maximum(step(off, 150, 420), step(off, 0, 75) * blue), 1.5)
        # Dry sand at Kings Beach came out grey: bright smooth ground by the water takes the other beaches' warmth.
        shore = cv2.distanceTransform((off <= 0).astype("u1"), cv2.DIST_L2, 5) * 5
        even = np.sqrt(np.maximum(blur(bright ** 2, 1.2) - blur(bright, 1.2) ** 2, 0))
        dry = np.clip(up(blur(step(bright, .60, .68) * (1 - step(even, .035, .07)) * (1 - step(shore, 110, 150)) * (shore > 0), 1)), 0, 1)
        use, off, d = np.clip(up(use), 0, 1)[..., None], up(off), (air - up(low)).mean(2, keepdims=True)
        red = air[..., :1] - air[..., 2:]
        big, white = step(d, .12, .3), step(d, .10, .30) * step(air.min(2, keepdims=True), .42, .68)
        sea = up(deep) + d * np.float32([.9, 1.02, 1.05]) * (up(gain)[..., None] * (1 - big) + big)
        sea = sea * (1 - white) + np.maximum(air.mean(2, keepdims=True) * np.float32([.985, 1, 1.01]), sea.mean(2, keepdims=True)) * white
        surf = step(air.min(2, keepdims=True), .48, .68) * step(off, -2, 12)[..., None] * (1 - step(red, .03, .07))
        air = air * (1 + dry[..., None] * (1 - step(red, .05, .09)) * (1 - surf) * np.float32([.05, 0, -.075]))
        wet = np.maximum(np.maximum(use, surf), step(off, 35, 100)[..., None])
        out = grade(np.clip(air * (1 - use) + sea * use, 0, 1), wet)
    e = int(EDGE / DOT)
    out = cv2.resize(out[e:-e, e:-e], (1600, 800), interpolation=cv2.INTER_AREA)
    if not moved:
        l = grey(out)[..., 0]
        out = out + (l - blur(l, 1))[..., None] * .25
    else:
        if loose[e:-e, e:-e].min() > .99:
            print(name, "has none of the aerial photo in it, so its card mustn't credit one: see NO_AERIAL in ../beachcard.js")
        # A trace of grain, so the smooth water sits with the sharp town.
        out = out + np.random.default_rng(1).normal(0, .006, out.shape[:2])[..., None] * cv2.resize(loose[e:-e, e:-e], (1600, 800), interpolation=cv2.INTER_AREA)[..., None]
    out = np.clip(out, 0, 1)
    return Image.fromarray(((out * .7 + .3 * out * out * (3 - 2 * out)) * 255 + .5).astype("u1"))


for name in NAMES or FRAMES:
    img, path = picture(name), f"{OUT}/beach-{name.lower().replace(' ', '-')}"
    for kind, most, best, more in ("webp", 260, 74, dict(method=6)), ("avif", 170, 54, dict(speed=3, subsampling="4:2:0")):
        for quality in range(best, 30, -4):  # glittering sea takes the most room, and hides the most
            img.save(f"{path}.{kind}", quality=quality, **more)
            if os.path.getsize(f"{path}.{kind}") < most * 1024:
                break
    print(name, *(f"{f} {os.path.getsize(f'{path}.{f}') // 1024} KB" for f in ("avif", "webp")), flush=True)
