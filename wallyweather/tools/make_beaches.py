#!/usr/bin/env python3
"""Measure the beaches for beaches.js: metres east and south of (-26.81, 153.13), and the way each faces.

Most were marked by eye on the map's own photo, and here the way they face comes from its water mask
(photo-water.webp, from make_photo.py): the average of the line along the shore, and of the bearing from the middle
of the land to the middle of the water within 600 m and within 300 m. Where the sand hasn't moved, three come from
OpenStreetMap instead, through an Overture Maps release (ODbL), with the 600 m bearing.
Ballinger Beach is where the council's directory puts it, by Ann Street. Bulcock Beach is Queensland's own place name,
moved onto the sand, and Diamond Head is the middle of the foreshore the council calls by that name, from Lamerough
Canal to the June Street boat ramp.

The places on the map's outer levels, in levels.js, are the nearest bit of shore to each beach's coordinates. They're
measured on those levels' own masks (from make_outer.py, beside the first): the way the sea lies, averaged over 350 m.

    pip install numpy pillow pyarrow shapely
    python make_beaches.py ../photo-water.webp 2026-12-16.0
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageFilter

PHOTO, RELEASE = sys.argv[1:3]
WEST, EAST, NORTH, SOUTH = -2700, 4500, -9000, 7400  # the photo, as in make_photo.py
# Where each is marked, where to measure if that's elsewhere, and how far the straight of its shore runs, north to south.
# Both parts of Bribie are measured down their ocean side, because their ends curl round into the entrance between them.
MARKED = {
    "Wurtulla Beach": ((745, -5750), None, (-6600, -5200)),
    "Currimundi Beach": ((725, -4400), None, (-4900, -3650)),
    "Ballinger Beach": ((845, -3540), None, (-3680, -3380)),
    "Dicky Beach": ((905, -3190), None, (-3500, -2860)),
    "Moffat Beach": ((1150, -2460), None, (-2600, -2320)),
    "Bulcock Beach": ((175, -320), None, (-380, -220)),
    "Happy Valley": ((560, -150), None, (-250, 300)),
    "Bribie Island North": ((240, 1015), (330, 800), (450, 950)),
    "Bribie Island South": ((-200, 1780), (-60, 2300), (2000, 3200)),
    "Diamond Head": ((-1215, 3000), None, (2650, 3400)),
}
INSIDE = {"Bulcock Beach": (230, -1), "Diamond Head": (-1480, 1)}  # inside the Passage: start on the land here, and head for the water, west or east
MAPPED = ["Shelly Beach", "Kings Beach", "Golden Beach"]

water = np.asarray(Image.open(PHOTO).convert("RGBA"))[..., 3] > 127
STEP = (EAST - WEST) / water.shape[1]
xs, ys = WEST + (np.arange(water.shape[1]) + .5) * STEP, NORTH + (np.arange(water.shape[0]) + .5) * STEP
gx, gy = np.meshgrid(xs, ys)
bearing = lambda east, south: math.degrees(math.atan2(east, -south)) % 360


def shore(y, start=None, way=-1):  # coming in from the sea, where the land starts. Or out from the land at `start`, where the water does
    row = water[int((y - NORTH) / STEP)]
    if start is None:
        return xs[np.flatnonzero(~row)[-1]] + STEP / 2
    wet = np.flatnonzero(row & ((xs - start) * way > 0))
    return xs[wet[0] if way > 0 else wet[-1]] - way * STEP / 2


def along(top, bottom, start=None, way=1):
    y = np.arange(top, bottom + 1, 20)
    return bearing(way, np.polyfit(y, [shore(v, start, way) for v in y], 1)[0] * -way)


def middles(x, y, reach):
    near = np.hypot(gx - x, gy - y) < reach
    wet, dry = near & water, near & ~water
    return bearing(gx[wet].mean() - gx[dry].mean(), gy[wet].mean() - gy[dry].mean())


for name, ((x, y), at, straight) in MARKED.items():
    ways = [along(*straight, *INSIDE.get(name, ())), *(middles(*(at or (x, y)), reach) for reach in (600, 300))]
    print(f"  {{ name: '{name}', x: {x}, y: {y}, faces: {sum(ways) / 3:.0f} }},")

# ---------- Further out ----------
AWAY = {
    "north": ((-9500, -27000, 20), 350, {"Maroochydore": (-26.6600, 153.1040), "Cotton Tree": (-26.6525, 153.1005), "Alexandra Headland": (-26.6715, 153.1110),
                                         "Mooloolaba": (-26.6815, 153.1200), "Kawana": (-26.7010, 153.1350), "Bokarina": (-26.7390, 153.1345)}),
    "coast": ((-24000, -66000, 50), 500, {"Noosa": (-26.3850, 153.0890), "Peregian": (-26.4800, 153.0985), "Coolum": (-26.5290, 153.0905), "Marcoola": (-26.5930, 153.1005)}),
}
for which, ((west, north, dot), reach, places) in AWAY.items():
    mask = Image.open(PHOTO.replace("-water", f"-{which}-water")).convert("RGBA").getchannel("A")
    soft = np.asarray(Image.fromarray((np.asarray(mask) > 127).astype("u1") * 255).filter(ImageFilter.GaussianBlur(reach / dot)), "f4") / 255
    south, east = np.gradient(soft)
    ex, ey = np.meshgrid(west + (np.arange(soft.shape[1]) + .5) * dot, north + (np.arange(soft.shape[0]) + .5) * dot)
    for name, (lat, lon) in places.items():
        off = np.hypot(ex - (lon - 153.13) * 99350, ey - (-26.81 - lat) * 110800)
        i = np.unravel_index(np.argmin(np.where(abs(soft - .5) < .07, off, np.inf)), off.shape)
        print(f"  {{ name: '{name}', x: {ex[i]:.0f}, y: {ey[i]:.0f}, faces: {bearing(east[i], south[i]):.0f} }},")

# ---------- OpenStreetMap ----------
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely
from shapely.geometry import box

W, S, E, N = 153.03, -26.90, 153.23, -26.72
KX, KY = math.cos(math.radians(26.81)) * 111320, 110800


def load(kind):
    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ.get("HTTPS_PROXY"),
                         tls_ca_file_path=os.environ.get("SSL_CERT_FILE", ""))
    data = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme=base/type={kind}", filesystem=s3, format="parquet")
    b = lambda k: pc.field("bbox", k)
    rows = data.to_table(columns=["names", "subtype", "geometry"], filter=(b("xmin") < E) & (b("xmax") > W)
                         & (b("ymin") < N) & (b("ymax") > S)).to_pylist()
    metres = lambda a: (a - [153.13, -26.81]) * [KX, KY]
    return [((r["names"] or {}).get("primary"), r["subtype"], shapely.transform(shapely.from_wkb(r["geometry"]), metres)) for r in rows]


land_rows, water_rows = load("land"), load("water")
view = box((W - 153.13) * KX, (S + 26.81) * KY, (E - 153.13) * KX, (N + 26.81) * KY)
land = shapely.union_all([shapely.make_valid(g) for _, s, g in land_rows if s == "land"]).intersection(view)
inland = shapely.union_all([shapely.make_valid(g) for _, s, g in water_rows
                            if g.geom_type.endswith("Polygon") and s in ("river", "canal", "lake", "water") and g.area > 15000])
inland = inland.intersection(land)
wet = view.difference(land).union(inland)
for want in MAPPED:
    c = next(g for n, s, g in land_rows if s == "sand" and n == want).centroid
    near = c.buffer(600)
    a, b = near.intersection(wet).centroid, near.difference(wet).centroid
    print(f"  {{ name: '{want}', x: {c.x:.0f}, y: {-c.y:.0f}, faces: {bearing(a.x - b.x, b.y - a.y):.0f} }},")
