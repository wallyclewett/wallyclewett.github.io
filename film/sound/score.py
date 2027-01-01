# The film's music and sea sounds, written from scratch. 80 beats a minute, 48 beats, 36 seconds, in D.
# The piano "says" the words on the screen: the question, each answer, and the name. Everything else is made here from sines and noise.
# Piano: Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0. Run: python3 -I score.py <piano folder> <out folder>
import sys, subprocess, os
import numpy as np
from scipy import signal, ndimage
PIANO, OUT = sys.argv[1], sys.argv[2]
SR, B, END = 48000, .75, 36.0
N = int(END * SR); T = np.arange(N) / SR; rng = np.random.default_rng(7)
NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def m(s):  # 'F#4' to a number
    k = NAMES[s[0]] + (1 if '#' in s else -1 if 'b' in s[1:] else 0); return k + 12 * (int(s[-1]) + 1)
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
db = lambda x: 10 ** (x / 20)
stems = {k: np.zeros((N, 2)) for k in ('piano', 'pluck', 'pad', 'bass', 'drum', 'bell', 'air', 'sea', 'wave', 'foley', 'rush')}
def put(stem, y, t, gain=1., pan=0.):  # pan is -1 to 1
    i = int(round(t * SR)); a = max(0, -i); n = min(len(y) - a, N - i - a)
    if n <= 0: return
    if y.ndim == 1: y = np.stack([y, y], 1)
    th = (pan + 1) * np.pi / 4; stems[stem][i + a:i + a + n] += y[a:a + n] * gain * np.array([np.cos(th), np.sin(th)]) * 1.4142
def curve(pts, t=T):  # smooth bends through points
    x, y = zip(*pts); k = np.clip(np.searchsorted(x, t, 'right') - 1, 0, len(x) - 2); x, y = np.array(x), np.array(y)
    u = np.clip((t - x[k]) / (x[k + 1] - x[k]), 0, 1); u = u * u * (3 - 2 * u); return y[k] + (y[k + 1] - y[k]) * u
fade = lambda n, tau: np.exp(-np.arange(n) / SR / tau)

# ---------- piano ----------
def load(f):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(r, np.float32).reshape(-1, 2).astype(float)
cache = {}; played = []
def sample(note, layer):
    roots = [n for n in range(21, 109) if (n - 21) % 3 == 0]; root = min(roots, key=lambda r: abs(r - note)); key = (root, layer)
    if key not in cache:
        name = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][root % 12] + str(root // 12 - 1)
        y = load(f'{PIANO}/velocity{layer}/package/audio/{name}v{layer}.ogg'); e = np.abs(y).max(1); on = np.argmax(e > .04 * e.max()); y = y[max(0, on - 96):]; y[:48] *= np.linspace(0, 1, 48)[:, None]
        y = y / np.sqrt((y[:int(.8 * SR)] ** 2).mean(0)) * np.sqrt((y[:int(.8 * SR)] ** 2).mean())  # the recording leans to one side: stand each note in the middle, then `pan` places it
        cache[key] = y / np.sqrt((y[:int(.35 * SR)] ** 2).mean())  # every note as loud as the next: the playing decides
    y = cache[key]; r = 2 ** ((note - root) / 12); n = int(len(y) / r)
    if r != 1: x = np.arange(n) * r; y = np.stack([np.interp(x, np.arange(len(y)), y[:, c]) for c in (0, 1)], 1)
    return y
def piano(t, note, v, off, tau=.16):  # v from 0 to 1, off is when the key or the pedal lets go
    note = m(note) if isinstance(note, str) else note; played.append((t, note, off)); layer = [2, 4, 6, 8, 10][int(np.clip(round(v * 5.2 - .6), 0, 4))]
    y = sample(note, layer); n = min(len(y), int((off - t + 6 * tau) * SR)); y = y[:n].copy(); k = int((off - t) * SR)
    if k < n: y[k:] *= fade(n - k, tau)[:, None]
    y[-64:] *= np.linspace(1, 0, 64)[:, None]
    put('piano', y, t + rng.normal(0, .004), .055 * (.25 + v) ** 1.5, np.clip((note - 74) / 80, -.3, .12))  # low notes a little to the left, the tune in the middle
b = lambda x: x * B  # beats to seconds
# The question. An-y good out there?
for t, n, v in [(.375, 'A4', .40), (.5625, 'B4', .36), (.75, 'D5', .44), (1.125, 'E5', .46), (1.5, 'A5', .5)]: piano(t, n, v, 3.0, .5)
piano(1.5, 'E4', .26, 3.0, .5)
# Good for a surf.
for t, n, v, off in [(3.1875, 'A4', .46, 3.5), (3.375, 'A4', .44, 3.6), (3.5625, 'B4', .48, 3.8), (3.75, 'D5', .66, 6.5), (3.75, 'D4', .44, 6.5), (3.75, 'F#4', .4, 6.5)]: piano(t, n, v, off, .3)
for t, n, v in [(4.5, 'A4', .34), (5.25, 'E5', .36), (5.625, 'D5', .32)]: piano(t, n, v, 6.6, .3)
# a swim.
for t, n, v in [(6.75, 'E5', .62), (6.75, 'B3', .4), (6.75, 'G3', .42), (7.5, 'D5', .34), (7.875, 'B4', .34), (8.25, 'E5', .38)]: piano(t, n, v, 8.9, .3)
# a pad-dle.
for t, n, v in [(9.0, 'F#5', .62), (9.0, 'D4', .4), (9.0, 'B3', .4), (9.375, 'E5', .46), (9.75, 'A4', .34), (10.125, 'D5', .36), (10.5, 'F#5', .34)]: piano(t, n, v, 11.1, .2)
# noth-ing. And then nothing.
piano(11.25, 'A4', .5, 11.42, .1); piano(11.4375, 'F#4', .46, 12.2, .25)
# a sail. Under way: the left hand rolls like the water.
piano(13.3125, 'F#5', .5, 13.5, .2); piano(13.5, 'B5', .74, 15.0, .4); piano(13.5, 'B4', .5, 15.0, .4)
for i, n in enumerate(['G2', 'D3', 'B3', 'D4', 'F#4', 'D4', 'B3', 'D3'] + ['A2', 'E3', 'A3', 'C#4', 'E4', 'C#4', 'A3', 'E3']): piano(13.5 + i * .1875, n, .46 if i % 8 == 0 else .3 + .06 * (i % 4 == 0), 15.05 if i < 8 else 16.5, .25)
for t, n, v in [(14.25, 'A5', .46), (14.625, 'F#5', .44), (15.0, 'E5', .6), (15.375, 'A5', .5), (15.75, 'C#6', .54), (16.125, 'B5', .44)]: piano(t, n, v, 16.5, .3)
# a walk. Strolling down.
for t, n, v in [(16.5, 'A5', .6), (16.5, 'D4', .36), (16.5, 'F#3', .4), (16.875, 'F#5', .42), (17.25, 'E5', .4), (17.625, 'D5', .42), (17.25, 'A3', .28)]: piano(t, n, v, 18.0, .3)
for t, n, v in [(18.0, 'B4', .4), (18.0, 'G3', .34), (18.0, 'E3', .36), (18.375, 'D5', .34), (18.75, 'E5', .32)]: piano(t, n, v, 18.96, .14)
# Good night.
for t, n, v in [(19.125, 'F5', .46), (19.125, 'D4', .32), (19.125, 'A3', .3), (19.125, 'Bb2', .36), (19.5, 'D5', .4), (20.25, 'A4', .24)]: piano(t, n, v, 21.0, .5)
# The camera pulls back: the day's own notes again, last one first, as each picture drops into its place.
for t, n, v in [(22.125, 'B5', .5), (22.5, 'A4', .5), (22.875, 'F#5', .52), (23.25, 'E5', .54), (23.625, 'D5', .58)]: piano(t, n, v, 24.1, .3)
for t, n, v in [(24.0, 'D2', .5), (24.0, 'A2', .44), (24.0, 'F#4', .44), (24.0, 'A4', .46), (24.0, 'D5', .62)]: piano(t, n, v, 27.0, .6)
# Your day's already planned. One note a beat, up and over like the sun.
for i, (n, low) in enumerate([('D5', 'D3'), ('F#5', 'A3'), ('A5', 'B2'), ('B5', 'F#3'), ('A5', 'G2'), ('F#5', 'D3')]): t = 27.0 + i * B; piano(t, n, .62 + .05 * np.sin(np.pi * i / 5), t + 1.0, .25); piano(t, m(n) - 12, .4, t + 1.0, .25); piano(t, low, .42, t + 1.0, .25)
# Any good to-mor-row?
piano(31.5, 'E5', .5, 32.0, .3); piano(31.5, 'A2', .36, 33.0, .4)
for t, n, v in [(31.6875, 'A4', .40), (31.875, 'B4', .38), (32.0625, 'D5', .42), (32.25, 'D5', .40), (32.4375, 'E5', .46), (32.625, 'A5', .5)]: piano(t, n, v, 33.1, .4)
# The name, and the sun.
for t, n, v in [(33.0, 'D2', .54), (33.0, 'A2', .46), (33.0, 'D3', .4), (33.375, 'A4', .52), (33.5625, 'B4', .5), (33.75, 'D5', .56), (33.9375, 'F#5', .64), (33.9375, 'D4', .4), (33.9375, 'A3', .38)]: piano(t, n, v, 36.2, .6)

# ---------- plucks: a soft wooden key ----------
def pluck(t, note, v, pan=0.):
    f = hz(m(note) if isinstance(note, str) else note); n = int(.95 * SR); u = np.arange(n) / SR; d = .5 * (440 / f) ** .35
    y = np.sin(2 * np.pi * f * u) * np.exp(-u / d) + .22 * np.sin(4 * np.pi * f * u) * np.exp(-u / (.4 * d)) + .10 * v * np.sin(2 * np.pi * 5.42 * f * u) * np.exp(-u / .035) + .06 * v * np.sin(2 * np.pi * 9.1 * f * u) * np.exp(-u / .014)
    y *= 1 - np.exp(-u / .0012); y[-480:] *= np.linspace(1, 0, 480); put('pluck', y, t + rng.normal(0, .003), .09 * v, pan)
def figure(t0, t1, notes, order, step, v0, v1):
    k = 0; t = t0
    while t < t1 - .01: u = (t - t0) / max(t1 - t0, .01); pluck(t, notes[order[k % len(order)]], (v0 + (v1 - v0) * u) * (1 if k % 4 == 0 else .72 if k % 2 == 0 else .58), .38 * (-1) ** k); k += 1; t = t0 + k * step
EIGHT, SIXTEEN = .375, .1875; roll = [0, 2, 1, 3, 2, 1, 3, 2]
figure(4.5, 6.75, ['D4', 'A4', 'E5', 'F#5'], roll, EIGHT, .30, .5)
figure(6.75, 9.0, ['G4', 'B4', 'D5', 'E5'], roll, EIGHT, .55, .55)
figure(9.0, 11.25, ['F#4', 'A4', 'B4', 'D5'], roll, EIGHT, .6, .6)
pluck(12.375, 'A3', .62, -.1); pluck(12.5625, 'D3', .7, .1)  # a shrug
figure(13.5, 15.0, ['G4', 'B4', 'D5', 'F#5'], roll, SIXTEEN, .4, .5); figure(15.0, 16.5, ['A4', 'C#5', 'E5', 'A5'], roll, SIXTEEN, .5, .34)
figure(16.5, 18.0, ['F#4', 'A4', 'D5', 'E5'], roll, EIGHT, .5, .4); figure(18.0, 18.7, ['E4', 'G4', 'B4', 'D5'], roll, EIGHT, .38, .3)
figure(25.5, 27.0, ['D4', 'A4', 'D5', 'E5'], roll, EIGHT, .22, .6)
for t, ch in [(27.0, ['D4', 'F#4', 'A4', 'D5']), (28.5, ['B3', 'F#4', 'A4', 'D5']), (30.0, ['G4', 'B4', 'D5', 'F#5'])]: figure(t, t + 1.5, ch, [0, 1, 2, 3, 2, 1, 3, 2], SIXTEEN, .5 + .06 * (t - 27), .6 + .06 * (t - 27))
for i, n in enumerate(['D3', 'A3', 'D4', 'E4', 'F#4', 'A4', 'D5', 'E5', 'F#5', 'A5']): pluck(33.0 + .085 * i, n, .24 + .02 * i, -.4 + .08 * i)  # the line bends up into the W

# ---------- pad: three strings a note, a little apart ----------
def table(bright):
    k = np.arange(1, 40)[:, None]; x = np.arange(4096) / 4096; return ((1 / k ** (2.6 - 1.1 * bright)) * np.sin(2 * np.pi * k * x + .7 * k)).sum(0)
DARK, LIGHT = table(0), table(.75)
def pad(t0, t1, notes, v, rise=.5, fall=.9, open0=.1, open1=.35):
    n = int((t1 - t0 + fall) * SR); u = np.arange(n) / SR; env = np.clip(u / rise, 0, 1); env = env * env * (3 - 2 * env); off = np.clip((u - (t1 - t0)) / fall, 0, 1); env *= (1 - off) ** 2; lit = open0 + (open1 - open0) * np.clip(u / (t1 - t0), 0, 1)
    y = np.zeros((n, 2))
    for q, note in enumerate(notes):
        f = hz(m(note))
        for c in (0, 1):
            for cents in (-5.5, .8, 6.1):
                ph = rng.random() + f * 2 ** ((cents * (1 if c else -1) + rng.normal(0, .8)) / 1200) * u + .0006 * f * np.sin(2 * np.pi * (.31 + .07 * q) * u + c) / .31 / 6.28; i = (ph % 1) * 4096; a = i.astype(int); w = i - a
                y[:, c] += (1 - lit) * (DARK[a] * (1 - w) + DARK[(a + 1) % 4096] * w) + lit * (LIGHT[a] * (1 - w) + LIGHT[(a + 1) % 4096] * w)
    put('pad', y * env[:, None], t0, .0105 * v)
pad(0.0, 3.0, ['A2', 'E3', 'B3', 'D4'], .8, 1.6, .5, .05, .25)
pad(3.0, 6.75, ['D3', 'A3', 'E4', 'F#4'], 1.0, .35, .7, .45, .2); pad(6.75, 9.0, ['G2', 'D3', 'B3', 'E4'], 1.0, .35, .7, .3, .25); pad(9.0, 11.2, ['B2', 'F#3', 'A3', 'D4'], 1.0, .35, .18, .3, .3)
pad(13.3, 15.0, ['G2', 'D3', 'B3', 'F#4', 'A4'], 1.2, .5, .6, .3, .6); pad(15.0, 16.5, ['A2', 'E3', 'A3', 'C#4', 'E4'], 1.2, .3, .7, .6, .4)
pad(16.5, 18.0, ['F#2', 'D3', 'A3', 'E4'], .95, .4, .7, .3, .2); pad(18.0, 19.125, ['E2', 'B2', 'G3', 'D4'], .85, .4, .8, .2, .15)
pad(19.1, 21.0, ['Bb2', 'F3', 'A3', 'D4'], .8, .6, 1.2, .12, .05); pad(21.0, 24.0, ['C3', 'G3', 'E4', 'F#4'], 1.25, 2.2, .35, .05, .8)
pad(24.0, 27.0, ['D3', 'A3', 'E4', 'F#4'], .95, .2, .8, .4, .15)
pad(27.0, 28.5, ['D3', 'A3', 'D4', 'F#4'], 1.1, .3, .6, .3, .4); pad(28.5, 30.0, ['B2', 'F#3', 'A3', 'D4'], 1.15, .3, .6, .4, .5); pad(30.0, 31.5, ['G2', 'D3', 'A3', 'B3', 'F#4'], 1.2, .3, .5, .5, .5)
pad(31.5, 33.0, ['A2', 'E3', 'B3', 'D4'], .75, .4, .6, .2, .1); pad(33.0, 35.2, ['D3', 'A3', 'D4', 'F#4', 'A4'], 1.0, .5, 1.0, .35, .15)

# ---------- bass ----------
def bass(t, note, long, v):
    f = hz(m(note)); n = int((long + .5) * SR); u = np.arange(n) / SR; y = np.sin(2 * np.pi * f * u) + .30 * np.sin(4 * np.pi * f * u) * np.exp(-u / .9) + .10 * np.sin(6 * np.pi * f * u) * np.exp(-u / .4)
    env = (1 - np.exp(-u / .02)) * np.exp(-u / 2.4) * np.clip((long + .35 - u) / .35, 0, 1) ** 1.5; put('bass', y * env, t, .12 * v)
for t, n, long, v in [(3.0, 'D2', 3.6, 1.0), (6.75, 'G2', 2.1, .9), (9.0, 'B1', 2.1, .95), (13.5, 'G1', 1.45, 1.1), (15.0, 'A1', 1.45, 1.05), (16.5, 'F#2', 1.45, .8), (18.0, 'E2', 1.1, .7), (19.125, 'Bb1', 1.9, .8), (21.0, 'C2', 2.9, .9), (24.0, 'D2', 2.8, 1.0), (27.0, 'D2', 1.45, 1.05), (28.5, 'B1', 1.45, 1.05), (30.0, 'G1', 1.45, 1.1), (31.5, 'A1', 1.4, .7), (33.0, 'D2', 3.0, 1.0)]: bass(t, n, long, v)

# ---------- drum and shaker: felt, not heard ----------
def thump(t, v, low=46, high=105): n = int(.55 * SR); u = np.arange(n) / SR; f = low + (high - low) * np.exp(-u / .035); put('drum', np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-u / .17) * (1 - np.exp(-u / .003)), t, .22 * v)
sos = signal.butter(2, [4800, 10500], 'bandpass', fs=SR, output='sos'); HISS = signal.sosfilt(sos, rng.normal(0, 1, 4 * SR))
def shake(t, v, pan=.2): n = int(.11 * SR); u = np.arange(n) / SR; i = rng.integers(0, 3 * SR); put('drum', HISS[i:i + n] * (1 - np.exp(-u / .012)) * np.exp(-u / .028), t + rng.normal(0, .003), .032 * v, pan)
for t, v in [(3.0, 1.15), (3.75, .6), (6.75, .8), (7.875, .4), (9.0, .85), (10.125, .45), (13.5, 1.0), (14.25, .5), (15.0, .8), (15.75, .5), (16.5, .6), (24.0, 1.1), (33.0, .9)]: thump(t, v)
for i, t in enumerate(np.arange(25.5, 31.4, B)): thump(t, [.35, .5, .95, .6, .9, .65, 1.0, .7][min(i, 7)])
for a, z, step, v0, v1 in [(6.75, 11.2, EIGHT, .5, .8), (13.5, 16.4, SIXTEEN, .6, .8), (26.25, 31.4, SIXTEEN, .25, 1.0)]:
    for k, t in enumerate(np.arange(a, z, step)): shake(t, (v0 + (v1 - v0) * (t - a) / (z - a)) * ([1, .45, .7, .45][k % 4] if step == SIXTEEN else [.6, 1][k % 2]))

# ---------- bells ----------
def bell(t, note, v, d=1.6, pan=0.):
    f = hz(m(note)); n = int(min(END - t, 3.2 * d) * SR); u = np.arange(n) / SR; y = np.sin(2 * np.pi * f * u) * np.exp(-u / d) + .35 * np.sin(2 * np.pi * 2.756 * f * u + .5) * np.exp(-u / (.28 * d)) + .12 * np.sin(2 * np.pi * 5.404 * f * u) * np.exp(-u / (.1 * d)); put('bell', y * (1 - np.exp(-u / .002)), t, .05 * v, pan)
bell(25.125, 'A6', .5, .5, .12); bell(25.3125, 'A6', .42, .6, .12)  # a polite alarm clock
bell(34.125, 'D6', .62, 1.5, -.12); bell(34.125, 'A6', .30, 1.2, .2)  # the sun settles
for t, n in [(22.125, 'B6'), (22.5, 'A5'), (22.875, 'F#6'), (23.25, 'E6'), (23.625, 'D6')]: bell(t, n, .26, .5, curve([(22.125, .45), (23.625, -.35)], np.array([t]))[0])

# ---------- noise with a moving centre ----------
def breeze(fc, wide, amp, t0, t1, seed, apart=.6):  # fc in Hz and amp along the clock, width in octaves
    n = int((t1 - t0) * SR); u = t0 + np.arange(n) / SR; g = np.random.default_rng(seed); mid = g.normal(0, 1, n); out = []
    for c in (0, 1):
        x = (1 - apart) ** .5 * mid + apart ** .5 * g.normal(0, 1, n); f, s, Z = signal.stft(x, SR, nperseg=2048, noverlap=1536); centre = np.log2(np.maximum(fc(t0 + s), 30)); lf = np.log2(np.maximum(f, 20))[:, None]
        Z *= np.exp(-.5 * ((lf - centre[None]) / wide) ** 2); y = signal.istft(Z, SR, nperseg=2048, noverlap=1536)[1][:n]; out.append(np.pad(y, (0, n - len(y))) * amp(u))
    return np.stack(out, 1)
def pan_along(y, t0, where): p = where(t0 + np.arange(len(y)) / SR); th = (np.clip(p, -1, 1) + 1) * np.pi / 4; mono = y.mean(1, keepdims=True); near = .6; return (near * mono + (1 - near) * y) * np.stack([np.cos(th), np.sin(th)], 1) * 1.4142

# ---------- the sea ----------
far = lambda t: curve([(0, .25), (1.2, .8), (2.3, .6), (6.5, .5), (11.2, .55), (12.2, .85), (13.2, .5), (16.6, .45), (19.2, .6), (20.6, .75), (22.2, .25), (24.2, .5), (27, .35), (31.3, .25), (32.4, .6), (33.2, .5), (34.6, .8), (35.3, .6), (36, 0)], t)
slow = lambda t: 1 + .45 * np.sin(2 * np.pi * t / 5.3 + 1.1) + .25 * np.sin(2 * np.pi * t / 3.1)
stems['sea'] += breeze(lambda t: 420 + 120 * np.sin(2 * np.pi * t / 5.3), 1.1, lambda t: .016 * far(t) * slow(t), 0, END, 11, .8)[:N]
stems['sea'] += breeze(lambda t: 2300 + 500 * np.sin(2 * np.pi * t / 5.3 - .6), .8, lambda t: .010 * far(t) * np.maximum(0, slow(t - .5) - .35), 0, END, 12, .9)[:N]
# the wave: it comes in from the left, breaks, and runs on
where = lambda t: curve([(2.3, -.95), (2.9, -.6), (3.6, -.12), (5.9, -.05), (6.6, -.95), (7.3, -.95)], t)
for fc, wide, amp, seed in [(lambda t: curve([(2.0, 90), (3.05, 150), (4.5, 110), (7, 90)], t), .7, lambda t: .15 * curve([(2.0, 0), (2.9, .8), (3.05, 1), (3.6, .6), (4.6, .4), (5.8, .32), (6.9, 0), (7.2, 0)], t), 21),
                            (lambda t: curve([(2.0, 300), (3.0, 1100), (3.6, 900), (5.5, 700), (7, 400)], t), .9, lambda t: .060 * curve([(2.0, 0), (2.7, .35), (3.05, 1), (3.5, .7), (4.4, .42), (5.8, .34), (6.9, 0), (7.2, 0)], t), 22),
                            (lambda t: curve([(2.0, 2500), (3.1, 5200), (4.4, 4200), (7, 3000)], t), .7, lambda t: .030 * curve([(2.0, 0), (2.9, .3), (3.15, 1), (3.8, .62), (4.6, .36), (5.8, .28), (6.9, 0), (7.2, 0)], t), 23)]:
    put('wave', pan_along(breeze(fc, wide, amp, 2.0, 7.2, seed), 2.0, where), 2.0)

# ---------- water, close up ----------
def drop(t, f, v, pan=0., d=.045, lift=.9): n = int(7 * d * SR); u = np.arange(n) / SR; ph = np.cumsum(f * (1 + lift * u / d * .35)) / SR; put('foley', np.sin(2 * np.pi * ph) * np.exp(-u / d) * (1 - np.exp(-u / .0015)), t, .085 * v, pan)
def splash(t, v, pan=0., size=1., drops=14, seed=0):
    g = np.random.default_rng(seed + int(t * 1000)); n = int((.55 * size + .1) * SR); u = np.arange(n) / SR; x = g.normal(0, 1, (n, 2)); lo = signal.sosfilt(signal.butter(2, [260 / size, 1500], 'bandpass', fs=SR, output='sos'), x, 0); hi = signal.sosfilt(signal.butter(2, [2200, 7800], 'bandpass', fs=SR, output='sos'), x, 0)
    y = lo * ((1 - np.exp(-u / .006)) * np.exp(-u / (.075 * size)))[:, None] + .55 * hi * ((1 - np.exp(-u / .016)) * np.exp(-u / (.13 * size)))[:, None]; put('foley', y, t, .15 * v, pan)
    for _ in range(drops): drop(t + .03 + g.exponential(.13 * size), g.uniform(700, 2400) / size ** .5, v * g.uniform(.10, .4), pan + g.uniform(-.25, .25), g.uniform(.012, .04))
def bloop(t, v, f0, f1, pan=0., d=.16): n = int(6 * d * SR); u = np.arange(n) / SR; f = f0 + (f1 - f0) * (1 - np.exp(-u / (.8 * d))); put('foley', np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-u / d) * (1 - np.exp(-u / .008)), t, .16 * v, pan)
# the swimmer's hands, at the start of each stroke
for t, v, p in [(6.35, .4, .85), (7.55, .62, .05), (8.75, .35, -.95)]: splash(t, v, p, .8, 10, 1)
# the paddle: in with a dip, out with a drip
for t, v, p in [(8.35, .2, .9), (10.85, .4, -.5)]: bloop(t, .4 * v / .4, 190, 330, p, .07); splash(t + .01, .34 * v / .4, p, .7, 5, 2)
for t0, v, p in [(9.3, .5, .08)]:
    for k, (dt, f) in enumerate([(.15, 1250), (.33, 1480), (.5, 1120), (.71, 1700), (.98, 1340)]): drop(t0 + dt, f, v * (1 - .13 * k), p + .05 * k, .035)
# the sandbank: two little laps, and nothing else
for t, v, p in [(11.95, .55, -.25), (13.0, .4, .2)]: put('foley', breeze(lambda s, t=t: 900 + 500 * np.sin(np.pi * np.clip(s - t, 0, 1)), .8, lambda s, t=t, v=v: .30 * v * np.sin(np.pi * np.clip((s - t) / .9, 0, 1)) ** 2, t, t + 1.0, 31 + int(t)), t, 1, p); [drop(t + .35 + .11 * k, 900 + 260 * (k % 3), .22 * v, p, .03) for k in range(4)]
# wind in the sails, tuned to the chord, and water along the hull
gust = lambda t: curve([(12.9, 0), (13.9, .9), (14.5, .6), (15.3, 1), (16.3, .5), (17.0, 0), (17.3, 0)], t)
put('air', breeze(lambda t: 480 + 260 * gust(t), .55, lambda t: .050 * gust(t), 12.9, 17.3, 41), 12.9)
put('air', breeze(lambda t: 3600 + 900 * gust(t), .6, lambda t: .012 * gust(t) * (1 + .4 * np.sin(2 * np.pi * t / 2.1)), 12.9, 17.3, 42), 12.9)
g41 = np.random.default_rng(43)
for note, v in [('B4', 1), ('D5', .8), ('F#5', .9), ('A5', .6)]:
    f = hz(m(note)); k, a = signal.iirpeak(f, 60, fs=SR); i0, i1 = int(12.9 * SR), int(17.3 * SR)
    for c in (0, 1): y = signal.lfilter(k, a, g41.normal(0, 1, i1 - i0)); stems['air'][i0:i1, c] += y / y.std() * .0032 * v * gust(T[i0:i1])
# the dog: four soft feet and the tag on its collar
for p in np.arange(19.5, 22.6, .5):
    for late, v in [(0, 1), (.16, .8)]:
        t = 1.05 * (p + late) - 4
        if 16.3 < t < 19.6:
            loud = curve([(16.3, 0), (17.0, 1), (18.4, 1), (19.15, 0), (20, 0)], np.array([t]))[0]; x = curve([(16.5, .9), (17.1, .05), (18.3, .03), (19.0, -.9), (20, -.9)], np.array([t]))[0]; n = int(.16 * SR); u = np.arange(n) / SR; g = np.random.default_rng(int(t * 999)); s = g.normal(0, 1, n)
            put('foley', signal.sosfilt(signal.butter(2, [90, 520], 'bandpass', fs=SR, output='sos'), s) * np.exp(-u / .022) * (1 - np.exp(-u / .002)) + .22 * signal.sosfilt(signal.butter(2, [1800, 5200], 'bandpass', fs=SR, output='sos'), s) * np.exp(-u / .035) * (1 - np.exp(-u / .008)), t, .30 * v * loud, x)
            if late == 0:
                n = int(.35 * SR); u = np.arange(n) / SR; put('foley', sum(a * np.sin(2 * np.pi * f * u + q) * np.exp(-u / d) for f, a, d, q in [(3920, 1, .05, 0), (5210, .8, .07, 1), (6740, .6, .045, 2), (8830, .35, .03, 3)]) * (1 - np.exp(-u / .0008)), t + .05 + g.uniform(0, .03), .012 * loud * g.uniform(.6, 1.1), x + .05)
# crickets in the dunes
for start, f, pan, gap in [(19.35, 4320, .55, .62), (19.6, 4710, -.6, .71)]:
    t = start
    while t < 21.9:
        loud = curve([(19.3, 0), (20.2, 1), (21.1, .9), (21.9, 0), (22, 0)], np.array([t]))[0]
        for k in range(4): n = int(.022 * SR); u = np.arange(n) / SR; put('foley', np.sin(2 * np.pi * f * u) * np.sin(np.pi * u / .022) ** 2, t + .034 * k, .012 * loud, pan)
        t += gap
# pulling back
put('rush', breeze(lambda t: curve([(20.9, 260), (22.2, 1500), (23.2, 900), (24.0, 420), (24.6, 300)], t), .75, lambda t: .040 * curve([(20.9, 0), (21.9, .8), (22.5, 1), (23.5, .42), (24.0, .55), (24.15, .25), (24.6, 0)], t), 20.9, 24.6, 51), 20.9)
for t, v, p in [(22.125, .5, .35), (22.5, .5, .2), (22.875, .5, .05), (23.25, .5, -.1), (23.625, .55, -.25)]: drop(t - .01, 820, v, p, .05, 1.2)
# the screens bob up like corks, and go down like stones
bloop(27.02, .5, 120, 235, .1, .2); splash(27.05, .8, .1, 1.3, 22, 3); bloop(27.40, .4, 170, 330, .6, .14); splash(27.42, .6, .6, 1.0, 16, 4)
for t, v, f, p in [(31.72, .42, 250, -.55), (31.86, .5, 190, .1), (32.02, .36, 300, .6)]: bloop(t, v, f, f * .5, p, .17); splash(t - .02, .7 * v, p, 1.1, 10, 5)
# ---------- the day runs: a whirr of air under the music ----------
put('rush', breeze(lambda t: curve([(27.5, 500), (29.6, 2100), (31.2, 800), (31.8, 500)], t), .6, lambda t: .016 * curve([(27.5, 0), (28.4, .7), (29.6, 1), (30.8, .6), (31.6, 0), (31.8, 0)], t), 27.5, 31.8, 52), 27.5)

# ---------- the room ----------
def room(seconds, dull, seed, early=.35):
    g = np.random.default_rng(seed); n = int(seconds * 1.3 * SR); u = np.arange(n) / SR; out = []
    for c in (0, 1):
        x = g.normal(0, 1, n) * np.exp(-6.9 * u / seconds); hi = signal.sosfilt(signal.butter(1, dull, 'lowpass', fs=SR, output='sos'), x); mix = np.clip(u / .5, 0, 1); y = x * (1 - mix) * .5 + hi * (.5 + .5 * mix); y *= np.clip((u - .012) / .03, 0, 1)
        for k in range(9): i = int((.011 + .009 * k + g.uniform(0, .006)) * SR); y[i] += early * 9 * (.8 ** k) * g.choice([-1, 1])
        out.append(y)
    h = np.stack(out, 1); h = signal.sosfilt(signal.butter(2, 180, 'highpass', fs=SR, output='sos'), h, 0); return h / np.sqrt((h ** 2).sum(0)).mean()
HALL = room(2.6, 3200, 61)
def wet(y, send): z = np.stack([signal.fftconvolve(y[:, c], HALL[:, c])[:N] for c in (0, 1)], 1); return y + send * z
lp = lambda y, f, o=1: signal.sosfilt(signal.butter(o, f, 'lowpass', fs=SR, output='sos'), y, 0); hp = lambda y, f, o=2: signal.sosfilt(signal.butter(o, f, 'highpass', fs=SR, output='sos'), y, 0)
done = {'piano': wet(lp(hp(stems['piano'], 45), 7000), .34), 'pluck': wet(stems['pluck'], .30), 'pad': wet(hp(stems['pad'], 90), .35), 'bass': stems['bass'], 'drum': wet(stems['drum'], .05), 'bell': wet(stems['bell'], .55), 'air': wet(stems['air'], .1), 'sea': stems['sea'], 'wave': wet(stems['wave'], .05), 'foley': wet(stems['foley'], .12), 'rush': stems['rush']}
# Good for nothing: the music stops dead, and the room with it. Then it opens up again.
hush = curve([(0, 1), (11.42, 1), (11.75, .55), (12.3, .5), (13.3, 1), (36, 1)])[:, None]; done['pad'] *= curve([(0, 1), (11.25, 1), (11.5, .1), (13.1, .1), (13.4, 1), (36, 1)])[:, None]; done['pluck'] *= 1.0
LEVEL = {'piano': 1.5, 'pluck': 0, 'pad': -1, 'bass': -4.5, 'drum': -5, 'bell': -1, 'air': 9, 'sea': 17, 'wave': 12.5, 'foley': 0, 'rush': 9}
for a in sys.argv[3:]: k, v = a.split('='); LEVEL[k] += float(v)
mix = sum(done[k] * db(LEVEL[k]) for k in done); end = curve([(0, 1), (35.35, 1), (35.98, 0), (36, 0)])[:, None]; mix *= end
def save(y, f): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-c:a', 'pcm_f32le', f], input=y.astype(np.float32).tobytes(), check=True)
# ---------- finish: to -15 LUFS, with the peaks held under -1.5 dB ----------
def loud(y): save(y, OUT + '/tmp.wav'); r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', OUT + '/tmp.wav', '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr; s = r[r.rindex('Summary'):]; g = lambda k: float(s.split(k)[1].split()[0]); return g('I:'), g('Peak:'), g('LRA:')
def hold(y, top): over = signal.resample_poly(y, 4, 1, axis=0); pk = np.abs(over).max(1).reshape(-1, 4).max(1); need = np.minimum(1, top / np.maximum(pk, 1e-9)); w = int(.006 * SR) | 1; g = ndimage.minimum_filter1d(need, w); rel = int(.09 * SR) | 1; g = np.minimum(g, ndimage.uniform_filter1d(ndimage.minimum_filter1d(need, rel), rel)); return y * ndimage.uniform_filter1d(g, w)[:, None], g.min()
gain = db(-15 - loud(mix)[0])
for _ in range(4): y, least = hold(mix * gain, db(-1.6)); I, peak, LRA = loud(y); gain *= db(-15 - I)
save(y, OUT + '/mix.wav'); os.remove(OUT + '/tmp.wav'); print(f'mix: {I:.1f} LUFS, true peak {peak:.1f} dB, range {LRA:.1f}, most held back {20*np.log10(least):.1f} dB, gain {20*np.log10(gain):.1f} dB')
for k in done: save(done[k] * db(LEVEL[k]) * gain * end, f'{OUT}/{k}.wav')
np.save(OUT + '/played.npy', np.array(played)); np.save(OUT + '/levels.npy', np.array([[20 * np.log10(np.sqrt((done[k][i:i + SR // 4] ** 2).mean()) * db(LEVEL[k]) * gain + 1e-9) for i in range(0, N, SR // 4)] for k in done])); print(' '.join(done))
