#!/usr/bin/env python3
"""Measure the beaches for beaches.js: metres east and south of (-26.81, 153.13), and the way each faces.

Source: OpenStreetMap, through an Overture Maps release (ODbL). Each beach's `faces` is the
bearing from the land to the water within 600 m of its middle.

    pip install pyarrow shapely
    python make_beaches.py 2026-12-16.0
"""
import math, os, sys
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
import shapely
from shapely.geometry import box

RELEASE = sys.argv[1]
WEST, SOUTH, EAST, NORTH = 153.03, -26.90, 153.23, -26.72
BEACHES = ["Dicky Beach", "Moffat Beach", "Shelly Beach", "Kings Beach", "Golden Beach"]
KX, KY = math.cos(math.radians(26.81)) * 111320, 110800


def load(kind):
    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ.get("HTTPS_PROXY"),
                         tls_ca_file_path=os.environ.get("SSL_CERT_FILE", ""))
    data = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme=base/type={kind}", filesystem=s3, format="parquet")
    b = lambda k: pc.field("bbox", k)
    rows = data.to_table(columns=["names", "subtype", "geometry"], filter=(b("xmin") < EAST) & (b("xmax") > WEST)
                         & (b("ymin") < NORTH) & (b("ymax") > SOUTH)).to_pylist()
    metres = lambda a: (a - [153.13, -26.81]) * [KX, KY]
    return [((r["names"] or {}).get("primary"), r["subtype"], shapely.transform(shapely.from_wkb(r["geometry"]), metres)) for r in rows]


land_rows, water_rows = load("land"), load("water")
view = box((WEST - 153.13) * KX, (SOUTH + 26.81) * KY, (EAST - 153.13) * KX, (NORTH + 26.81) * KY)
land = shapely.union_all([shapely.make_valid(g) for _, s, g in land_rows if s == "land"]).intersection(view)
inland = shapely.union_all([shapely.make_valid(g) for _, s, g in water_rows
                            if g.geom_type.endswith("Polygon") and s in ("river", "canal", "lake", "water") and g.area > 15000])
inland = inland.intersection(land)
wet = view.difference(land).union(inland)
for want in BEACHES:
    c = next(g for n, s, g in land_rows if s == "sand" and n == want).centroid
    near = c.buffer(600)
    a, b = near.intersection(wet).centroid, near.difference(wet).centroid
    faces = round(math.degrees(math.atan2(a.x - b.x, a.y - b.y)) % 360)
    print(f"  {{ name: '{want}', x: {c.x:.0f}, y: {-c.y:.0f}, faces: {faces} }},")
