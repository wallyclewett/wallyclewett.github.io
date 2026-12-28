#!/usr/bin/env python3
"""Build breaker.js: the outline of a breaking wave for the surfing icon, from swell to whitewater.

A steep wave over shallow water is let go, and gravity does the rest. The full equations for
moving water are solved on the surface alone (Longuet-Higgins and Cokelet 1976; Vinje and Brevig
1981), until the lip has curled over and nearly landed. The lip then falls freely for the last
moment. The icon stretches the result upwards, and what comes after, the collapse and the
whitewater, is drawn by hand: this method stops where the water breaks up.

    pip install numpy
    python breaker.py ../breaker.js
"""
import sys
import numpy as np

# ---------- The wave ----------
# The wave is 2 pi long and gravity is 1. Height and depth are given as parts of its length.
HEIGHT, DEPTH, POINTS, KEEP, END = .13, .1, 180, .02, 3.155  # past the end the lip is too thin for this many points
TAU = 2 * np.pi

def slope(f):  # how fast something changes from point to point, all the way round
    return sum(c * np.roll(f, -s) for c, s in zip(np.array([-1, 9, -45, 0, 45, -9, 1]) / 60, range(-3, 4)) if c)

def smooth(f):  # takes out zigzags from one point to the next, and nothing else
    return (-np.roll(f, 2) + 4 * np.roll(f, 1) + 10 * f + 4 * np.roll(f, -1) - np.roll(f, -2)) / 16

def simulate():
    a, h, n = HEIGHT * TAU / 2, DEPTH * TAU, POINTS
    base = np.arange(n) * TAU / n; x0 = base - np.pi
    X, y = x0 - base, a * np.cos(x0); phi = a * np.sqrt(np.tanh(h)) * np.cosh(y + h) / np.sinh(h) * np.sin(x0)
    odd = (np.arange(n)[:, None] - np.arange(n)[None]) % 2 == 1

    def rate(X, y, phi):  # how fast each bit of water moves, and how its push changes
        z = X + base + 1j * y; zx = slope(X) + TAU / n + 1j * slope(y); p = slope(phi)
        D = z[None, :] - z[:, None]; np.fill_diagonal(D, 1)
        A = np.where(odd, 1 / np.tan(D / 2), 0) * zx[:, None]                               # the surface
        B = .5 / np.tan((np.conj(z)[None, :] - 2j * h - z[:, None]) / 2) * zx[:, None]      # its mirror image in the sea floor
        q = np.linalg.solve(np.pi * np.eye(n) + A.imag + B.imag, (A.real - B.real) @ p)
        F = (p + 1j * q) / zx; u, v = F.real, -F.imag
        return u, v, .5 * (u * u + v * v) - y, np.abs(zx)

    out, t, step_no, last = [], 0, 0, -1
    while t < END:
        k1 = rate(X, y, phi); u, v, _, gap = k1; dt = min(.01, .7 * np.min(gap / (np.hypot(u - u.mean(), v) + .3)))
        if t - last >= KEEP - 1e-9: out.append((t, X + base, y.copy())); last = t
        now = (X, y, phi); k2 = rate(*(q + dt / 2 * k for q, k in zip(now, k1))); k3 = rate(*(q + dt / 2 * k for q, k in zip(now, k2))); k4 = rate(*(q + dt * k for q, k in zip(now, k3)))
        X, y, phi = (q + dt / 6 * (a + 2 * b + 2 * c + d) for q, a, b, c, d in zip(now, k1, k2, k3, k4))
        t += dt; step_no += 1
        if step_no % 4 == 0: X, y, phi = smooth(X), smooth(y), smooth(phi)
    return [np.array(q) for q in zip(*out)]

T, XS, YS = simulate()

def frame(t):
    if t <= T[-1]:
        i = min(max(int(np.searchsorted(T, t)), 1), len(T) - 1); u = (t - T[i - 1]) / (T[i] - T[i - 1])
        return XS[i - 1] * (1 - u) + XS[i] * u, YS[i - 1] * (1 - u) + YS[i] * u
    # Past the end everything keeps its speed, and the lip, which touches nothing, falls.
    a, b = len(T) - 5, len(T) - 2; dt = T[b] - T[a]; even = lambda q: np.convolve(np.r_[q[-2:], q, q[:2]], np.ones(5) / 5, "valid")
    U, V = even((XS[b] - XS[a]) / dt), even((YS[b] - YS[a]) / dt); x, y, s = XS[b], YS[b], t - T[b]
    tip = np.where(np.diff(x, append=x[0] + TAU) < 0)[0][0]; lip = np.exp(-((np.arange(POINTS) - tip) / 9) ** 2)
    return x + U * s, y + V * s * (.35 + .65 * lip) - .5 * s * s * lip

# ---------- The outlines ----------
# Every outline has the same landmarks, with the same number of points between them, so one melts into the next:
# the back of the wave, its crest, the tip of the lip, the back of the barrel, the trough, and the water ahead.
COUNT = [9, 8, 9, 8, 6]
ACROSS, STRETCH, LOW = 13.2, 2.25, -.32  # icon units to one of the wave's, how much taller than life, and still water

def ease(a, b, v): u = np.clip((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)

def wave(t, crest, tall):
    x, y = frame(t); X = np.concatenate([x + TAU * k for k in (-1, 0, 1, 2)]); Y = np.tile(y, 4); n = POINTS
    c = max((i for i in range(n // 2, len(X) - n) if Y[i] == Y[i - 6:i + 7].max()), key=lambda i: Y[i]); d = np.diff(X)
    tip = next((i for i in range(c, c + n) if d[i] <= 0), None)
    if tip is not None and tip < c + n * .6:
        barrel = next(i for i in range(tip, tip + n) if d[i] > 0); trough = barrel + int(np.argmin(Y[barrel:barrel + 45]))
    else:  # nothing has tipped over yet, so these are just places on the face
        trough = c + int(np.argmin(Y[c:c + n])); fall = Y[c] - Y[trough]
        tip, barrel = (c + int(np.argmax(Y[c:trough] < Y[c] - fall * q)) for q in (.38, .62))
    u = (X - X[c]) * ACROSS; ends = [int(np.argmin(abs(u[:c] + 36))), c, tip, barrel, trough, trough + int(np.argmin(abs(u[trough:trough + n // 2] - 34)))]
    line = []
    for i, count in enumerate(COUNT):
        a, b = ends[i], ends[i + 1]; far = np.r_[0, np.cumsum(np.hypot(np.diff(X[a:b + 1]), np.diff(Y[a:b + 1]) * STRETCH))]
        at = np.interp(np.linspace(0, far[-1], count + 1)[i > 0:], far, np.arange(a, b + 1)); line += zip(np.interp(at, np.arange(len(X)), u), np.interp(at, np.arange(len(Y)), Y))
    u, y = np.array(line).T; calm = ease(-36, -12, u) * (1 - ease(17, 32, u))  # flat water at both ends
    return np.c_[crest + u, np.maximum(y - LOW, -.02) * ACROSS * STRETCH * calm * tall]

def whitewater(crest, high, nose, tail):  # a long slope behind, a round steep front
    n = sum(COUNT[1:4]); back = [(crest + u, high * np.exp(-(u / tail) ** 2)) for u in np.linspace(-36, 0, COUNT[0] + 1)]
    front = [(crest + nose * np.sin(a), high * max(np.cos(a), 0) ** .8) for a in np.linspace(0, np.pi / 2, n + 1)[1:]]
    return np.array(back + front + [(x, 0) for x in np.linspace(crest + nose, crest + 34, COUNT[4] + 1)[1:]])

MOMENTS = [
    (0, wave(0, -13, 0)), (.13, wave(0, -3, .33)), (.25, wave(.4, 6, .7)), (.36, wave(.9, 12.5, .97)), (.45, wave(2.2, 16.5, 1.05)), (.52, wave(2.6, 18.4, 1.06)),
    (.58, wave(3, 19.8, 1.06)), (.625, wave(3.22, 20.8, 1.05)), (.665, wave(3.42, 21.6, 1.03)),
    (.73, whitewater(24.5, 17.5, 14.5, 13)), (.82, whitewater(29, 11, 14.5, 14)), (.94, whitewater(35, 5.6, 13, 15)), (1.08, whitewater(41, 2, 12, 16)), (1.22, whitewater(46, 0, 12, 17)),
]

def short(v, places=1): s = f"{round(float(v), places):g}"; return "0" if s == "-0" else s.replace("0.", ".", 1) if abs(v) < 1 else s

rows = ",\n".join("  [" + ", ".join([short(p, 3)] + [short(v) for v in line.ravel()]) + "]" for p, line in MOMENTS)
open(sys.argv[1], "w").write(f"""// The outline of a breaking wave, from swell to whitewater, on the icons' 48 by 48 grid. Up to the moment the lip lands it's worked out
// from the equations for water by tools/breaker.py, then stretched upwards. After that it's drawn by hand.
// Each row is a moment, from 0 where the swell sets out to 1.22 where it's gone, then the distance along and the height of each point:
// from the back of the wave (0) over the crest (9), round the lip (17) and the barrel (26) to the trough (34), and out ahead.
export default [
{rows},
];
""")
print(f"{len(MOMENTS)} outlines of {len(MOMENTS[0][1])} points")
