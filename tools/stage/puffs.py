"""Paints six small clouds on one picture of 3 x 2, for the smoke at the pour and the mist on the floor.
  python3 tools/stage/puffs.py [out=public/stage/tex/puffs.webp]     needs numpy, pillow. A few seconds
Each cloud is worked out as a block of steam with light falling through it. red: light from the right, green: from the left, blue: from above, alpha: how thick. Four numbers, so the file keeps every one of them.
The rows count from below, the way the graphics card reads them: looked at as a picture, the file stands on its head."""
import os, sys
import numpy as np
from PIL import Image

ARG = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a); OUT = ARG.get('out', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'stage', 'tex', 'puffs.webp'))
S, D, C, R = 96, 34, 3, 2          # dots across, layers deep, clouds beside and below each other


def chance(seed):
    """The same dice as chance() in src/math.js."""
    s, M = seed, 0xffffffff
    while True:
        s = (s + 0x6d2b79f5) & M; t = ((s ^ s >> 15) * (1 | s)) & M; t = ((t + ((t ^ t >> 7) * (61 | t) & M)) & M) ^ t; yield (t ^ t >> 14) / 4294967296


dice = chance(97); box = np.array([next(dice) for _ in range(32 ** 3)], np.float32).reshape(32, 32, 32).astype(float)
fade = lambda t: t * t * t * (t * (t * 6 - 15) + 10)


def at(x, y, z):
    """Soft noise, 0 to 1."""
    X, Y, Z = (np.floor(a).astype(int) for a in (x, y, z)); u, v, w = fade(x - X), fade(y - Y), fade(z - Z); g = lambda k, j, i: box[Z + k & 31, Y + j & 31, X + i & 31]
    p, q, s, t = (g(k, j, 0) + (g(k, j, 1) - g(k, j, 0)) * u for k, j in ((0, 0), (0, 1), (1, 0), (1, 1))); m = p + (q - p) * v; return m + (s + (t - s) * v - m) * w


def through(den, axis, back):
    """How much light is left at every dot when it comes along an axis."""
    a = np.flip(den, axis) if back else den; t = np.cumprod(np.exp(-a.astype(float) * 9 / S), axis); t = np.roll(t, 1, axis); t[tuple(0 if i == axis else slice(None) for i in range(3))] = 1; return (np.flip(t, axis) if back else t).astype(np.float32)


out = np.zeros((S * R, S * C, 4), np.uint8); z, y, x = np.meshgrid(((np.arange(D) + .5) / D * 2 - 1) * .8, (np.arange(S) + .5) / S * 2 - 1, (np.arange(S) + .5) / S * 2 - 1, indexing='ij')
for k in range(C * R):
    ox, oy, sx, sy, lean = k * 5.3, k * 9.1, .92 + .16 * next(dice), .92 + .22 * next(dice), (next(dice) - .5) * .5; r = np.sqrt(((x - lean * y) * sx) ** 2 + (y * sy) ** 2 + (z * 1.15) ** 2)
    px = x + (at(x * 1.7 + ox, y * 1.7 + oy, z * 1.7) - .5) * .75 + ox; py = y + (at(x * 1.7 + ox + 11, y * 1.7 + oy, z * 1.7 + 7) - .5) * .75 + oy
    n = at(px * 2.3, py * 2.3, z * 2.3 + 3) * .52 + at(px * 4.9, py * 4.9, z * 4.9 + 8) * .27 + at(px * 10.3, py * 10.3, z * 10.3) * .14 + at(px * 20.6, py * 20.6, z * 20.6) * .07
    v = (1 - r) * 1.15 + (n - .5) * 2.7 - .27; den = np.where((v > 0) & (r <= 1), np.minimum(1, v * 1.6) * np.minimum(1, (1 - r) * 5), 0).astype(np.float32)
    light = [through(den, 2, True), through(den, 2, False), through(den, 1, True)]; t = np.ones((S, S)); sums = np.zeros((3, S, S))
    for i in range(D - 1, -1, -1):
        w = t * (1 - np.exp(-den[i].astype(float) * 7 / D)); t -= w
        for c in range(3): sums[c] += light[c][i] * w
    A = 1 - t; q = np.where(A > .002, 255 / np.maximum(A, 1e-9), 0); X, Y = k % C * S, k // C * S; out[Y:Y + S, X:X + S] = np.dstack([*(sums * q), A * 255]).astype(np.uint8)

# spread the light a little past the edge, so that soft edges do not turn dark
for _ in range(6):
    p = np.pad(out[..., :3].astype(int), ((1, 1), (1, 1), (0, 0))); full = (p.sum(-1) > 0)[..., None]; near = [(0, 1), (2, 1), (1, 0), (1, 2)]; cut = lambda a, i, j: a[i:a.shape[0] - 2 + i, j:a.shape[1] - 2 + j]
    n = sum(cut(full, i, j).astype(int) for i, j in near); new = sum(cut(p * full, i, j) for i, j in near) // np.maximum(n, 1); put = ~cut(full, 1, 1) & (n > 0); put[[0, -1]] = put[:, [0, -1]] = False; out[..., :3] = np.where(put, new, out[..., :3])
Image.fromarray(out, 'RGBA').save(OUT, 'WEBP', lossless=True, exact=True, quality=100, method=6); print(os.path.normpath(OUT), os.path.getsize(OUT), 'bytes')
