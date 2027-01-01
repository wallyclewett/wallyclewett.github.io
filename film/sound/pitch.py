# Does every note the piano plays really sound at its own pitch? python3 -I pitch.py <stems>
import sys, subprocess, numpy as np
d = sys.argv[1]; SR = 48000; r = subprocess.run(['ffmpeg', '-v', 'error', '-i', d + '/piano.wav', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout; y = np.frombuffer(r, np.float32); bad = 0; P = np.load(d + '/played.npy')
for t, n, off in P:
    i = int((t + .03) * SR); x = y[i:i + int(.30 * SR)]; x = x * np.hanning(len(x)); F = np.abs(np.fft.rfft(x, 2 ** 18)); f = np.fft.rfftfreq(2 ** 18, 1 / SR); want = 440 * 2 ** ((n - 69) / 12); near = (f > want * 2 ** (-.7 / 12)) & (f < want * 2 ** (.7 / 12)); k = np.argmax(F * near); cents = 1200 * np.log2(f[k] / want); around = F[(f > want * .5) & (f < want * 2)].max()
    if abs(cents) > 22 or F[k] < .02 * around: bad += 1; print('look at', round(t, 3), int(n), round(cents), 'cents', round(20 * np.log10(F[k] / around)), 'dB')
print(len(P), 'notes,', bad, 'to look at')
