# What the mix looks like: the loudness of each part along the clock, and a picture of its pitches. python3 -I look.py <stems folder> <out.png>
import sys, subprocess, numpy as np
from PIL import Image, ImageDraw
from scipy import signal
d, out = sys.argv[1:3]; SR = 48000
def read(f): r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout; return np.frombuffer(r, np.float32).reshape(-1, 2)
names = ['mix', 'piano', 'pluck', 'pad', 'bass', 'drum', 'bell', 'air', 'sea', 'wave', 'foley', 'rush']; W, H = 1800, 150; img = Image.new('RGB', (W, (H + 4) * len(names)), '#111'); dr = ImageDraw.Draw(img)
for i, k in enumerate(names):
    y = read(f'{d}/{k}.wav').mean(1); f, t, Z = signal.stft(y, SR, nperseg=4096, noverlap=3072); P = 20 * np.log10(np.abs(Z) + 1e-7); grid = np.geomspace(45, 14000, H)[::-1]; row = np.stack([P[np.searchsorted(f, g)] for g in grid]); row = np.clip((row + 88) / 62, 0, 1); a = (np.stack([row ** 1.5, row ** .9, row ** .6], 2) * 255).astype('uint8')
    img.paste(Image.fromarray(a).resize((W, H)), (0, i * (H + 4))); dr.text((6, i * (H + 4) + 4), k, fill='white')
    e = [20 * np.log10(np.sqrt((y[j:j + SR // 4] ** 2).mean()) + 1e-7) for j in range(0, len(y), SR // 4)]
    if k != 'mix': print(k.ljust(6), ' '.join(f'{v:4.0f}' if v > -70 else '   .' for v in e[::2]))
    else: print('time  ', ' '.join(f'{j/2:4.0f}' for j in range(len(e[::2])))); print('mix   ', ' '.join(f'{v:4.0f}' for v in e[::2]))
for s in range(0, 37, 3): x = int(s / 36 * W); dr.line([(x, 0), (x, img.height)], fill='#ffffff30'); dr.text((x + 3, img.height - 14), str(s), fill='white')
img.save(out)
