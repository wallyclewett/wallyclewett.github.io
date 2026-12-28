#!/usr/bin/env python3
"""Build tides/<year>.json: hourly tide predictions for Golden Beach.

Fits harmonic constituents to one year of official Maritime Safety Queensland
10-minute predictions for Military Jetty, Pumicestone Passage (metres above
Lowest Astronomical Tide), then rolls them forward.

    pip install utide pandas
    python make_tides.py 2025.csv ../tides 2026 2030

Use only the newest file: the Passage has changed shape since the Bribie Island
breakthrough, and fitting older years makes the result worse. The page corrects
the remaining drift itself (see calibrate() in tide.js).

Source files (CC BY 4.0):
https://www.data.qld.gov.au/dataset/military-jetty-pumicestone-passage-tide-gauge-predicted-interval-data
"""
import json, re, sys
from pathlib import Path
import numpy as np
import pandas as pd
import utide

LAT = -26.8336
TEN_HOURS = pd.Timedelta(hours=10)  # Queensland is UTC+10 all year
ROW = re.compile(r"(\d\d/\d\d/\d{4})\s*,\s*(\d\d:\d\d)\s*,[^,]*,\s*(-?[\d.]+)")


def read(path):
    rows = ROW.findall(Path(path).read_text(errors="replace"))
    t = pd.to_datetime([f"{d} {h}" for d, h, _ in rows], format="%d/%m/%Y %H:%M") - TEN_HOURS
    return pd.Series([float(v) for *_, v in rows], index=t)


def fit(series):
    s = series[series.index.minute == 0]
    return utide.solve(s.index, s.values, lat=LAT, method="ols", conf_int="none",
                       trend=False, nodal=True, verbose=False,
                       Rayleigh_min=0.95)  # keeps the annual cycle


def predict(coef, times):
    return utide.reconstruct(times, coef, verbose=False, min_SNR=0).h


if __name__ == "__main__":
    src, out, first, last = Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    coef = fit(read(src))
    for year in range(first, last + 1):
        # One spare day each side so the page can interpolate across New Year.
        t = pd.date_range(f"{year - 1}-12-31", f"{year + 1}-01-02", freq="h") - TEN_HOURS
        h = np.round(predict(coef, t) * 1000).astype(int)
        body = {"station": "Military Jetty, Pumicestone Passage", "datum": "LAT",
                "start": int(t[0].timestamp()), "step": 3600, "mm": h.tolist()}
        (out / f"{year}.json").write_text(json.dumps(body, separators=(",", ":")) + "\n")
