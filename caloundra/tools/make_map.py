#!/usr/bin/env python3
"""Build coast.json: the Caloundra coastline and beaches as SVG paths in metres
east and south of (-26.81, 153.13).

Source: OpenStreetMap, through an Overture Maps release (ODbL). Each beach's
`faces` is the bearing from the land to the water within 600 m of its middle.

    pip install pyarrow shapely
    python make_map.py 2026-12-16.0 ../coast.json
"""
import json, math, os, sys
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
import shapely
from shapely.geometry import box

RELEASE, OUT = sys.argv[1:3]
WEST, SOUTH, EAST, NORTH = 153.03, -26.90, 153.23, -26.72
BEACHES = ["Dicky Beach", "Moffat Beach", "Shelly Beach", "Kings Beach", "Bulcock Beach", "Golden Beach"]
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


def path(g, tol):
    out = []
    for poly in getattr(shapely.simplify(g, tol), "geoms", [shapely.simplify(g, tol)]):
        for ring in [poly.exterior, *poly.interiors]:
            out.append("M" + "L".join(f"{x:.0f} {-y:.0f}" for x, y in ring.coords[:-1]) + "z")
    return "".join(out)


land_rows, water_rows = load("land"), load("water")
view = box((WEST - 153.13) * KX, (SOUTH + 26.81) * KY, (EAST - 153.13) * KX, (NORTH + 26.81) * KY)
land = shapely.union_all([shapely.make_valid(g) for _, s, g in land_rows if s == "land"]).intersection(view)
inland = shapely.union_all([shapely.make_valid(g) for _, s, g in water_rows
                            if g.geom_type.endswith("Polygon") and s in ("river", "canal", "lake", "water") and g.area > 15000])
inland = inland.intersection(land)
wet = view.difference(land).union(inland)
beaches = []
for want in BEACHES:
    g = next(g for n, s, g in land_rows if s == "sand" and n == want)
    c = g.centroid
    near = c.buffer(600)
    a, b = near.intersection(wet).centroid, near.difference(wet).centroid
    beaches.append({"name": want, "x": round(c.x), "y": round(-c.y), "d": path(g, 3),
                    "faces": round(math.degrees(math.atan2(a.x - b.x, a.y - b.y)) % 360)})
json.dump({"land": path(land, 8), "inland": path(inland, 8), "beaches": beaches}, open(OUT, "w"), separators=(",", ":"))
