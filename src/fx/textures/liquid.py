# Makes the liquid of the game: a sheet that a blow tears off opens at its weak spots, runs together into threads and breaks into drops.
#   python3 src/fx/textures/liquid.py [out=public/fx] [look=look.png] [only=0,3] [at=0,3,6,11]      needs numpy, scipy, numba, pillow. A minute on four cores; look writes a picture in the light of the hall instead
# Every bit of the liquid keeps the speed it left with, apart from the pull of its own skin. So the pictures show speeds, not places: the game makes them larger with time and what they show stays sharp. +x is the way of the blow.
# The book is 2048 x 2048 in one grey: 8 x 8 pictures of 256, five splashes of twelve pages. .5 is the edge of the liquid, above it how high it stands, below it how far away it is.
import os
os.environ.setdefault('NUMBA_NUM_THREADS', '1')
import sys, time
from multiprocessing import Pool
import numpy as np
from numba import njit
from scipy import ndimage
from PIL import Image

arg = dict(a.split('=') for a in sys.argv[1:])
PAGES, CELL, FINE, STEPS = 12, 256, 3, 16
G = CELL * FINE
X0, SPAN = -.12, 1.16                                   # the piece of all speeds that a picture shows, 1 is the fastest
Y0, S = -SPAN / 2, G / SPAN
# how far the tongues spread, how many, how much skin there is between them, how many drops fly by themselves
HOLES, GAP = 48, .074                                  # weak spots of one skin, and how far they stand apart
KINDS = [(.42, 11, .62, 700), (.34, 9, .70, 600), (.52, 13, .55, 800), (.38, 15, .42, 900), (.13, 8, .60, 500)]


@njit(fastmath=True, cache=True)
def lay(P, W):
    F = np.zeros((G, G), np.float32)
    for i in range(P.shape[0]):
        x, y = P[i, 0] - .5, P[i, 1] - .5; a, b = int(x), int(y)
        if a < 1 or b < 1 or a > G - 3 or b > G - 3: continue
        u, v = x - a, y - b; w = W[i]; F[b, a] += w * (1 - u) * (1 - v); F[b, a + 1] += w * u * (1 - v); F[b + 1, a] += w * (1 - u) * v; F[b + 1, a + 1] += w * u * v
    return F


@njit(fastmath=True, cache=True)
def climb(P, C, top):
    for i in range(P.shape[0]):
        x, y = P[i, 0] - .5, P[i, 1] - .5; a, b = int(x), int(y)
        if a < 2 or b < 2 or a > G - 4 or b > G - 4: continue
        u, v = x - a, y - b; gx = (C[b, a + 1] - C[b, a]) * (1 - v) + (C[b + 1, a + 1] - C[b + 1, a]) * v; gy = (C[b + 1, a] - C[b, a]) * (1 - u) + (C[b + 1, a + 1] - C[b, a + 1]) * u
        m = min(1., top / (np.sqrt(gx * gx + gy * gy) + 1e-9)); P[i, 0] += gx * m; P[i, 1] += gy * m


@njit(fastmath=True, cache=True)
def tear(P, H, R):
    # holes open in the skin and push what was there into their rims. H: middle, how long, which way, three numbers that make it uneven. Where two of them meet, the wall between them runs to its ends and makes a knot
    for i in range(P.shape[0]):
        x, y = P[i, 0], P[i, 1]
        for again in range(3):
            still = True
            for k in range(H.shape[0]):
                r = R[k]
                if r <= 0: continue
                dx, dy = x - H[k, 0], y - H[k, 1]
                if abs(dx) > r * 2.2 or abs(dy) > r * 2.2: continue
                u, v = (dx * H[k, 3] + dy * H[k, 4]) / H[k, 2], (dy * H[k, 3] - dx * H[k, 4]) * H[k, 2] ** .5; d = np.sqrt(u * u + v * v) + 1e-6
                if d > r * 1.5: continue
                a = np.arctan2(v, u); q = r * (1 + .22 * np.sin(2 * a + H[k, 5]) + .16 * np.sin(3 * a + H[k, 6]) + .09 * np.sin(5 * a + H[k, 7]))
                if d < q: m = q / d - 1; x += dx * m; y += dy * m; still = False
            if still: break
        P[i, 0], P[i, 1] = x, y


@njit(fastmath=True, cache=True)
def drops(P, R, taken):
    # loose drops, but none on the sheet itself
    M = np.zeros((G, G), np.bool_)
    for i in range(P.shape[0]):
        x, y, r = P[i, 0], P[i, 1], R[i]; a = int(r + 2); cx, cy = int(x), int(y)
        if cx < a or cy < a or cx >= G - a - 1 or cy >= G - a - 1 or taken[cy - a:cy + a + 1, cx - a:cx + a + 1].any(): continue
        for v in range(cy - a, cy + a + 1):
            for u in range(cx - a, cx + a + 1):
                if (u + .5 - x) ** 2 + (v + .5 - y) ** 2 < r * r: M[v, u] = True
    return M


@njit(fastmath=True, cache=True)
def dome(mask, times):
    # a skin over the outline that is blown up a little: round over a drop, a round back on a thread
    u = np.zeros((G, G), np.float32)
    for n in range(times):
        for c in range(2):
            for y in range(1, G - 1):
                for x in range(1 + (y + c) % 2, G - 1, 2):
                    if mask[y, x]: u[y, x] += 1.7 * (.25 * (u[y - 1, x] + u[y + 1, x] + u[y, x - 1] + u[y, x + 1] + 1.) - u[y, x])
    return u


def noise(rng, x, y, fx, fy):
    g = np.pad(rng.random((64, 64)), ((0, 1), (0, 1)), 'wrap'); a, b = (x * fx) % 64, (y * fy) % 64; i, j = a.astype(int), b.astype(int); u, v = a - i, b - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    return (g[i, j] * (1 - u) + g[i + 1, j] * u) * (1 - v) + (g[i, j + 1] * (1 - u) + g[i + 1, j + 1] * u) * v


def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def throw(rng, spread, tongues, skin):
    # how much liquid leaves with which speed: tongues of uneven length, a thin skin with weak spots between them
    K = tongues; big = rng.random(K) < .16; ang = np.sort(rng.normal(0, spread * .72, K)) + np.linspace(-spread, spread, K); far = (.28 + .72 * rng.random(K) ** 1.4) * np.exp(-(ang / 1.0) ** 2); far *= .95 / far.max(); wide = np.where(big, .020 + .026 * rng.random(K), .007 + .018 * rng.random(K) ** 1.5) * (.45 + spread * 1.3); rich = np.where(big, .75 + .35 * rng.random(K), .5 + .5 * rng.random(K))
    x = (np.arange(G) + .5) / S + X0; X, Y = np.meshgrid(x, x - X0 + Y0); r = np.hypot(X, Y) + 1e-6; a = np.arctan2(Y, X); a = a + ((noise(rng, r + 7, a + 9, 3, 2) - .5) * .42 + (noise(rng, r + 3, a + 5, 8, 4) - .5) * .18) * np.clip(r * 3, .2, 1); T = np.zeros_like(X)
    for k in range(K):
        s = np.minimum(r / far[k], 3.); w = wide[k] * (1.15 - .80 * np.clip(s, 0, 1) ** .8) + .008 / r; tip = 1 + .9 * np.exp(-((s - .96) / .030) ** 2); T = np.maximum(T, np.exp(-((a - ang[k]) / w) ** 2) / (1 + np.exp((s - 1) * 90)) * tip * rich[k])
    T *= np.clip(-.05 + 1.9 * noise(rng, r + 11, a + 13, 17, 7), .10, 1.5)
    ends = skin + .30 * (noise(rng, a + 20, r, 3.5, 1) - .5) * 2 + .34 * (noise(rng, a + 60, r, 15, 1) - .5) * noise(rng, a + 70, r, 5, 1); weak = noise(rng, a + 30, r + 2, 7, 4.0) * .55 + noise(rng, a + 40, r + 4, 17, 9) * .45; film = .42 * smooth(1.04, .92, r / np.maximum(ends, .05)) * smooth(spread * 2.4, spread * 1.7, np.abs(a)) * (.20 + .35 * weak + 1.6 * smooth(.25, .85, noise(rng, a + 50, r + 8, 5, 4.5))) * (.62 + .76 * noise(rng, a + 80, r + 6, 43, 27))          # the last factor: even skin would break along tidy lines
    # weak spots: none close to another, the outer ones open first, where the skin is thinnest
    H = []; thin = film * (T < .5); py, px = np.nonzero(thin > .08)
    for i in rng.permutation(len(px))[:6000]:
        cx, cy = px[i] + .5, py[i] + .5; q = r[py[i], px[i]]
        if all((cx - h[0]) ** 2 + (cy - h[1]) ** 2 > (GAP * S * (.55 + .9 * rng.random())) ** 2 for h in H): b = np.arctan2(Y[py[i], px[i]], X[py[i], px[i]]); H.append([cx, cy, 1 + .7 * rng.random(), np.cos(b), np.sin(b), *(rng.random(3) * 6.28), .75 + 2.6 * rng.random() ** 1.4 * (1.25 - q), (.034 + .125 * rng.random() ** 1.8) * S])
        if len(H) >= HOLES: break
    return (np.maximum(T, film) * smooth(.012, .05, r)).astype(np.float32), ang, far, np.array(H)


def book(kind):
    spread, tongues, skin, m = KINDS[kind]; rng = np.random.default_rng(1 + kind); D, ang, far, H = throw(rng, spread, tongues, skin); y, x = np.nonzero(D > .02); P = np.stack([x + .5, y + .5], 1).astype(np.float64); W = D[y, x]; pics = []; grow = np.geomspace(1, 6, PAGES)
    k = rng.integers(0, len(ang), m); near = rng.random(m) < .75; a = np.where(near, ang[k] + rng.normal(0, .07, m), rng.normal(0, .25 + spread * .7, m)); s = np.where(near, far[k] * (.35 + .75 * rng.random(m)), .2 + .85 * rng.random(m)); C = (np.stack([np.cos(a) * s, np.sin(a) * s], 1) - [X0, Y0]) * S; size = (.0017 + .0135 * rng.random(m) ** 6) * S
    for n in range(PAGES):
        cap = grow[n]; round_ = smooth(1.5, 7.5, n)          # round_: a skin is flat, a bit of it pulls itself together into a round drop. a picture gets larger, so the same drop takes less of it: that much more liquid lies on one dot
        for _ in range(STEPS if n else 3):
            tear(P, H, H[:, 9] * np.clip(1 - H[:, 8] / (grow[max(n - 1, 0)] + (grow[n] - grow[max(n - 1, 0)]) * (_ + 1) / STEPS), 0, 1)); F = lay(P, W); near, wide, far_ = (ndimage.gaussian_filter(F, q, truncate=3) for q in (1.3, 2.6, 4.5))
            climb(P, (smooth(0, .16, wide) * 3.2 + smooth(0, .30 * cap, far_) * 5 - np.maximum(near / cap - 1, 0) * 6).astype(np.float32), .8)          # the edges pull back and get thick, long threads gather in beads, and nothing gets thicker than liquid can
        F = lay(P, W); thick = ndimage.gaussian_filter(F, 6); F = ndimage.gaussian_filter(F, 1.2); sheet = F > (.10 + .07 * smooth(2, 7, n)) * cap ** .6; d = drops(C, np.maximum(size * cap ** -.35, .8), sheet); mask = sheet | d; high = 2 * np.sqrt(dome(mask, 160)) / FINE; high = 5.5 * np.tanh(high / 5.5) * np.where(d, 1, .10 + .90 * np.clip((np.minimum(F, .6 * cap) * .5 + thick * .72) / cap, 0, 1.4) * (1 - round_) + .90 * round_)
        v = np.where(mask, .5 + .5 * np.sqrt(high / (high + 6)), .5 - np.clip(ndimage.distance_transform_edt(~mask) / FINE / 7, 0, .5)); pics.append(v.reshape(CELL, FINE, CELL, FINE).mean((1, 3))[::-1].astype(np.float32))
    return pics


def shade(v):
    # a picture of it for the eye: one lamp from the left above, one from behind, one in front
    v = ndimage.zoom(v, 2, order=1); t = np.clip((np.clip(v - .5, 0, 1) * 2) ** 2, 0, .95); h = 12 * t / (1 - t); gy, gx = np.gradient(ndimage.gaussian_filter(h, .7)); n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); a = np.clip((v - .5) / .035 + .5, 0, 1)[..., None]
    thick = np.clip(h / 9, 0, 1)[..., None]; c = np.array([.20, .005, .004]) * (1 - thick) + np.array([.030, .0009, .0008]) * thick; lit = sh = 0
    for d, k in (((-.5, .7, .5), 1.6), ((.8, .35, -.35), 2.2), ((.1, .3, .9), .5)):
        d = np.array(d) / np.linalg.norm(d); e = d + [0, 0, 1]; e = e / np.linalg.norm(e); lit = lit + np.clip(n @ d * .6 + .4, 0, 1)[..., None] * k * .8; sh = sh + np.clip(n @ e, 0, 1)[..., None] ** 90 * k * .5
    return np.clip(.044 * (1 - a * (.65 + .32 * thick)) + (c * lit + sh) * a, 0, 1) ** (1 / 2.2)


if __name__ == '__main__':
    t = time.time(); only = [int(i) for i in arg.get('only', '0,1,2,3,4').split(',')]
    with Pool(4) as pool: rows = pool.map(book, only, 1)
    if 'look' in arg:
        at = [int(i) for i in arg.get('at', '0,3,6,11').split(',')]; Image.fromarray((np.concatenate([np.concatenate([shade(r[i]) for i in at], 1) for r in rows], 0) * 255).astype(np.uint8)).save(arg['look'])
    else:
        A = np.zeros((8 * CELL, 8 * CELL), np.float32)
        for k, r in zip(only, rows):
            for n, v in enumerate(r): i = k * PAGES + n; y, x = i // 8 * CELL, i % 8 * CELL; A[y:y + CELL, x:x + CELL] = v
        path = os.path.join(arg.get('out', 'public/fx'), 'liquid.webp'); Image.fromarray((A * 255 + .5).astype(np.uint8), 'L').convert('RGB').save(path, quality=82, method=5); print(path, os.path.getsize(path) // 1024, 'KB')
    print(round(time.time() - t), 'seconds')
