# Makes the smoke of the game: small fluid simulations, drawn as a flip-book that carries its own light from six sides.
#   python3 src/fx/textures/smoke.py [out=public/fx] [only=burst,roll,wisp] [keep=raw.npy] [cells=96]      needs numpy, scipy, numba, pillow. Six minutes on four cores; cells=96 is a quick look
# The book is 4096 x 2048. Upper three rows: burst, 8 x 3 pictures of 512 (a hot blast along +x). Below: 16 pictures of 256 roll (dust running along a floor), 16 of wisp (thin torn smoke).
# The files hold grey pictures next to each other, so that lossy packing cannot mix them, stored as square roots:
#   smoke.webp        how solid the smoke is | heat
#   smoke-light.webp  how much light of each side reaches the eye, as a share of how solid it is, at half size: from the right, left, top | front, back, below
#   small.webp, small-light.webp  the same at half size for touch devices
import sys, os, time
import numpy as np
from numba import njit, prange
from scipy import fft, ndimage
from PIL import Image

arg = dict(a.split('=') for a in sys.argv[1:])
OUT, ONLY = arg.get('out', 'public/fx'), arg.get('only', 'burst,roll,wisp').split(',')
N = 96                          # cells of the simulation along one side, set for each part below
BIG, PIC, W, H = 512, 256, 4096, 2048
ROLL, GROW, CRISP, EDGE = 60, 8, 2.2, 1.6


@njit(parallel=True, fastmath=True, cache=True)
def carry(F, V, h, out, lo, hi):
    # every value moves along the flow: look up where it came from. lo and hi keep the corners of that place, to stop overshoot
    X, Y, Z, C = F.shape
    for i in prange(X):
        for j in range(Y):
            for k in range(Z):
                a, b, c = V[i, j, k, 0], V[i, j, k, 1], V[i, j, k, 2]
                x, y, z = i - h * a, j - h * b, k - h * c
                x0, y0, z0 = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
                u, v, w = x - x0, y - y0, z - z0
                x0 %= X; y0 %= Y; z0 %= Z
                x1, y1, z1 = (x0 + 1) % X, (y0 + 1) % Y, (z0 + 1) % Z
                for q in range(C):
                    p000, p100, p010, p110 = F[x0, y0, z0, q], F[x1, y0, z0, q], F[x0, y1, z0, q], F[x1, y1, z0, q]
                    p001, p101, p011, p111 = F[x0, y0, z1, q], F[x1, y0, z1, q], F[x0, y1, z1, q], F[x1, y1, z1, q]
                    out[i, j, k, q] = ((p000 * (1 - u) + p100 * u) * (1 - v) + (p010 * (1 - u) + p110 * u) * v) * (1 - w) + ((p001 * (1 - u) + p101 * u) * (1 - v) + (p011 * (1 - u) + p111 * u) * v) * w
                    lo[i, j, k, q] = min(p000, p100, p010, p110, p001, p101, p011, p111)
                    hi[i, j, k, q] = max(p000, p100, p010, p110, p001, p101, p011, p111)


@njit(parallel=True, fastmath=True, cache=True)
def sharpen(F, one, back, lo, hi):
    X, Y, Z, C = F.shape
    for i in prange(X):
        for j in range(Y):
            for k in range(Z):
                for q in range(C):
                    v = one[i, j, k, q] + .5 * (F[i, j, k, q] - back[i, j, k, q])
                    F[i, j, k, q] = min(max(v, lo[i, j, k, q]), hi[i, j, k, q])


@njit(parallel=True, fastmath=True, cache=True)
def curl(F, W):
    X, Y, Z = W.shape[:3]
    for i in prange(X):
        a, b = (i + 1) % X, (i - 1) % X
        for j in range(Y):
            c, d = (j + 1) % Y, (j - 1) % Y
            for k in range(Z):
                e, f = (k + 1) % Z, (k - 1) % Z
                x = .5 * ((F[i, c, k, 2] - F[i, d, k, 2]) - (F[i, j, e, 1] - F[i, j, f, 1])); y = .5 * ((F[i, j, e, 0] - F[i, j, f, 0]) - (F[a, j, k, 2] - F[b, j, k, 2])); z = .5 * ((F[a, j, k, 1] - F[b, j, k, 1]) - (F[i, c, k, 0] - F[i, d, k, 0]))
                W[i, j, k, 0] = x; W[i, j, k, 1] = y; W[i, j, k, 2] = z; W[i, j, k, 3] = np.sqrt(x * x + y * y + z * z)


@njit(parallel=True, fastmath=True, cache=True)
def push_whirls(F, W, p):
    X, Y, Z = W.shape[:3]
    for i in prange(X):
        a, b = (i + 1) % X, (i - 1) % X
        for j in range(Y):
            c, d = (j + 1) % Y, (j - 1) % Y
            for k in range(Z):
                e, f = (k + 1) % Z, (k - 1) % Z; x = .5 * (W[a, j, k, 3] - W[b, j, k, 3]); y = .5 * (W[i, c, k, 3] - W[i, d, k, 3]); z = .5 * (W[i, j, e, 3] - W[i, j, f, 3]); l = 1. / (np.sqrt(x * x + y * y + z * z) + 1e-5); x *= l; y *= l; z *= l
                F[i, j, k, 0] += p * (y * W[i, j, k, 2] - z * W[i, j, k, 1]); F[i, j, k, 1] += p * (z * W[i, j, k, 0] - x * W[i, j, k, 2]); F[i, j, k, 2] += p * (x * W[i, j, k, 1] - y * W[i, j, k, 0])


class Flow:
    def __init__(s, shape, seed):
        s.shape = shape; s.F = np.zeros(shape + (5,), np.float32); s.tmp = [np.zeros_like(s.F) for _ in range(4)]; s.spare = [np.zeros_like(s.F) for _ in range(2)]; s.rng = np.random.default_rng(seed)
        k = [np.fft.fftfreq(n) * 2 * np.pi for n in shape[:2]] + [np.fft.rfftfreq(shape[2]) * 2 * np.pi]
        s.k = [k[0][:, None, None].astype(np.float32), k[1][None, :, None].astype(np.float32), k[2][None, None, :].astype(np.float32)]
        s.k2 = s.k[0] ** 2 + s.k[1] ** 2 + s.k[2] ** 2; s.k2[0, 0, 0] = 1

    def noise(s, scale, power=1.):       # three smooth random fields, `scale` cells wide
        g = [s.rng.standard_normal(s.shape).astype(np.float32) for _ in range(3)]; out = []
        for a in g:
            h = fft.rfftn(a, workers=4) * np.exp(-s.k2 * (scale / 2.4) ** 2); r = fft.irfftn(h, s=s.shape, workers=4); out.append((r / r.std() * power).astype(np.float32))
        return out

    def settle(s, grow=None):            # no air is made or lost, except where `grow` says that gas expands
        V = [fft.rfftn(s.F[..., i], workers=4) for i in range(3)]; d = sum(k * v for k, v in zip(s.k, V))
        if grow is not None: d = d + 1j * fft.rfftn(grow, workers=4)
        d /= s.k2
        for i in range(3): s.F[..., i] = fft.irfftn(V[i] - s.k[i] * d, s=s.shape, workers=4)

    def swirl(s, power, h):              # give small whirls back what the grid eats
        if not hasattr(s, 'W'): s.W = np.zeros(s.shape + (4,), np.float32)
        curl(s.F, s.W); push_whirls(s.F, s.W, np.float32(h * power))

    def step(s, h, swirl=0., lift=0., drag=0., grow=None):
        F = s.F; s.swirl(swirl, h); F[..., 1] += h * lift * F[..., 4]
        if drag: F[..., :3] *= np.exp(-drag * h)
        s.settle(grow); one, back, lo, hi = s.tmp; V = F[..., :3].copy(); carry(F, V, h, one, lo, hi); carry(one, V, -h, back, s.spare[0], s.spare[1]); sharpen(F, one, back, lo, hi)


def draw(rho, heat, thick, mirror=False):
    # light comes along the axes, so the shadow inside the smoke is a running sum. Several weaker passes stand in for light that bounces inside
    rho = np.maximum(rho, 0); s = thick / N
    if mirror: rho, heat = rho[:, rho.shape[1] // 2:], heat[:, heat.shape[1] // 2:]
    def shade(ax, flip):
        r = np.flip(rho, ax) if flip else rho; d = (np.cumsum(r, ax) - r * .5) * s; d = np.flip(d, ax) if flip else d
        return .58 * np.exp(-d * 1.0) + .28 * np.exp(-d * .36) + .14 * np.exp(-d * .1)
    view = (np.flip(np.cumsum(np.flip(rho, 2), 2), 2) - rho * .5) * s; T = np.exp(-view); part = T * (1 - np.exp(-rho * s))
    powder = 1 - .45 * np.exp(-ndimage.uniform_filter(rho, 5) * s * 9)
    lit = lambda ax, flip: (part * shade(ax, flip) * powder).sum(2)
    # +x is right, +y is up, +z looks at the camera. Light from the right enters at high x
    out = [lit(0, True), lit(0, False), lit(1, True), part.sum(2), lit(2, True), lit(2, False), lit(1, False), (T * heat ** 1.5 * s * 2.2).sum(2)]
    return [np.clip(a, 0, 1).T[::-1] for a in out]


def fit(a, w, h): return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), Image.BICUBIC))


def grid(shape): return np.meshgrid(*[(np.arange(n) + .5) / N - n / N / 2 for n in shape], indexing='ij', sparse=True)


def fingers(f, x, y, z, ways, rim):
    # gas that has just burst out: many thin cones of powder from one place, each with its own way, reach and thickness
    rho, reach = np.zeros(f.shape, np.float32), np.zeros(f.shape, np.float32); x, y, z = [np.broadcast_to(a, f.shape).astype(np.float32) for a in (x, y, z)]; r2 = x * x + y * y + z * z
    for d, l, w, k in ways:
        along = x * d[0] + y * d[1] + z * d[2]; u = along / l; near = np.sqrt(np.maximum(r2 - along * along, 0)); wide = w * (.35 + .9 * np.clip(u, 0, 1) ** .7); g = np.exp(-(near / wide) ** 2) * np.clip(u * 9, 0, 1) * np.clip((1.05 - u) / rim, 0, 1)
        rho = np.maximum(rho, k * g); reach = np.maximum(reach, g)
    return rho, reach


def streaks(x, y, z, fine, seed):
    # powder flies apart in threads: unevenness that depends on the way out from the blow and hardly on how far it is
    from scipy.ndimage import map_coordinates
    r = np.sqrt(x * x + y * y + z * z) + 1e-4; g = np.random.default_rng(seed); out = np.zeros(r.shape, np.float32)
    for k, a in ((1, .55), (2.1, .30), (4.3, .15)): out += a * map_coordinates(g.random((48, 48, 48)).astype(np.float32), [(q / r * fine * k + r * 5 * k + 24) for q in (x, y, z)], order=1, mode='grid-wrap')
    return np.clip((out - .28) / .44, 0, 1)


# ---- the blast: gas on the grid, and powder as millions of grains that the gas carries. The grains go into the picture one by one, so it is finer than the grid
OX = .17                        # the blow lies this far left of the middle
COUNT = 24
THICK, DARK, WHITE = 40, 80, 1.5


def window(i): return .30 + .62 * (i / (COUNT - 1)) ** .68      # early pictures are drawn closer, so that they use their whole place. src/fx/smoke.js has the same line


@njit(parallel=True, fastmath=True, cache=True)
def fly(P, V, tau, U, h, N):             # each grain follows the gas around it, the heavy ones late
    for i in prange(P.shape[0]):
        x, y, z = P[i, 0], P[i, 1], P[i, 2]
        if x < 1 or y < 1 or z < 1 or x > N - 3 or y > N - 3 or z > N - 3: continue
        a, b, c = int(x), int(y), int(z); u, v, w = x - a, y - b, z - c; k = 1 - np.exp(-h / tau[i])
        for q in range(3):
            g = ((U[a, b, c, q] * (1 - u) + U[a + 1, b, c, q] * u) * (1 - v) + (U[a, b + 1, c, q] * (1 - u) + U[a + 1, b + 1, c, q] * u) * v) * (1 - w) + ((U[a, b, c + 1, q] * (1 - u) + U[a + 1, b, c + 1, q] * u) * (1 - v) + (U[a, b + 1, c + 1, q] * (1 - u) + U[a + 1, b + 1, c + 1, q] * u) * v) * w
            V[i, q] += (g - V[i, q]) * k; P[i, q] += V[i, q] * h


@njit(parallel=True, fastmath=True, cache=True)
def jets(D, N, ox, rim):                 # the gas as it starts: many thin cones from one place, each with its own way, reach and thickness
    rho = np.zeros((N, N, N), np.float32); reach = np.zeros((N, N, N), np.float32)
    for i in prange(N):
        x = (i + .5) / N - .5 + ox
        for j in range(N):
            y = (j + .5) / N - .5
            for k in range(N):
                z = (k + .5) / N - .5; r2 = x * x + y * y + z * z
                if r2 > .09: continue
                for q in range(D.shape[0]):
                    a = x * D[q, 0] + y * D[q, 1] + z * D[q, 2]; u = a / D[q, 3]
                    if u <= 0 or u >= 1.05: continue
                    w = D[q, 4] * (.35 + .9 * min(u, 1.) ** .7); n2 = max(r2 - a * a, 0.) / (w * w)
                    if n2 > 9: continue
                    g = np.exp(-n2) * min(u * 9, 1.) * min(max((1.05 - u) / rim, 0.), 1.)
                    if D[q, 5] * g > rho[i, j, k]: rho[i, j, k] = D[q, 5] * g
                    if g > reach[i, j, k]: reach[i, j, k] = g
    return rho, reach


@njit(fastmath=True, cache=True)
def lay(P, M, out, N):                   # the grains on the grid, coarse: only for the shadow they throw
    for i in range(P.shape[0]):
        a, b, c = int(P[i, 0] + .5), int(P[i, 1] + .5), int(P[i, 2] + .5)
        if a >= 0 and b >= 0 and c >= 0 and a < N and b < N and c < N: out[a, b, c] += M[i]


@njit(fastmath=True, cache=True)
def paint(P, M, hot, T, L, out, N, pic, ox, win):      # the grains in the picture, fine: mass, six lights, heat
    for i in range(P.shape[0]):
        x = ((P[i, 0] / N - .5 + ox) / win + .5 - ox) * pic - .5; y = ((P[i, 1] / N - .5) / win + .5) * pic - .5
        if x < 0 or y < 0 or x >= pic - 1 or y >= pic - 1: continue
        a, b, c = int(P[i, 0]), int(P[i, 1]), int(P[i, 2])
        if a < 0 or b < 0 or c < 0 or a >= N or b >= N or c >= N: continue
        m = M[i] * T[a, b, c]; j, k = int(x), int(y); u, v = x - j, y - k
        for dj in (0, 1):
            for dk in (0, 1):
                w = m * (u if dj else 1 - u) * (v if dk else 1 - v); out[0, j + dj, k + dk] += w; out[7, j + dj, k + dk] += w * hot[i]
                for q in range(6): out[1 + q, j + dj, k + dk] += w * L[q, a, b, c]


def draw_blast(gas, heat, P, M, hot, win):
    gas = np.maximum(gas, 0); s, k = THICK / N, DARK / N; coarse = np.zeros((N, N, N), np.float32); lay(P, M, coarse, N); both = gas + ndimage.uniform_filter(coarse, 3)
    c = (np.arange(BIG) + .5) / BIG; at = np.meshgrid(((c - .5 + OX) * win + .5 - OX) * N - .5, ((c - .5) * win + .5) * N - .5, indexing='ij'); crop = lambda a: ndimage.map_coordinates(a, at, order=3, mode='nearest', prefilter=True)
    def shade(ax, flip):
        r = np.flip(both, ax) if flip else both; d = (np.cumsum(r, ax) - r * .5) * k; d = np.flip(d, ax) if flip else d
        return (.62 * np.exp(-d * 1.0) + .26 * np.exp(-d * .34) + .12 * np.exp(-d * .09)).astype(np.float32)
    L = np.stack([shade(0, True), shade(0, False), shade(1, True), shade(2, True), shade(2, False), shade(1, False)]); view = (np.flip(np.cumsum(np.flip(gas, 2), 2), 2) - gas * .5) * s; T = np.exp(-view).astype(np.float32); part = T * (1 - np.exp(-gas * s)); soft = 1 - .45 * np.exp(-ndimage.uniform_filter(gas, 5) * s * 9)
    solid, lights, fire = crop(part.sum(2)), [crop((part * l * soft).sum(2)) for l in L], crop((part * np.clip(heat, 0, 1.5) ** 1.5).sum(2)) / WHITE      # fire is the light of the surface one sees, so it has the shape of the billows
    D = np.zeros((8, BIG, BIG), np.float32); paint(P, M, hot, T, L, D, N, BIG, OX, win); a = 1 - np.exp(-D[0] * s * (BIG / N) ** 2 * win ** 2); r = a / np.maximum(D[0], 1e-9)
    b = np.clip(np.minimum(c, 1 - c) / .07, 0, 1); b = b * b * (3 - 2 * b); b = (b[:, None] * b[None, :]).astype(np.float32); a, r, solid, fire = a * b, r * b, solid * b, fire * b; keep = 1 - .6 * a
    right, left, top, front, back, low = [np.maximum(g * b, 0) * keep + D[1 + q] * r for q, g in enumerate(lights)]
    out = (right, left, top, 1 - (1 - np.clip(solid, 0, 1)) * (1 - a), front, back, low, np.maximum(fire, 0) * (1 - .8 * a) + D[7] * r * .35 / WHITE)
    return [np.clip(q, 0, 1).T[::-1].astype(np.float32) for q in out]


def burst():
    f = Flow((N, N, N), 7); x, y, z = grid(f.shape); x = x + OX; F = f.F; g2, g3, gw = [np.random.default_rng(5 + i) for i in range(3)]; ways = []
    for i in range(460):
        v = gw.normal(size=3); v[0] += .75; v /= np.linalg.norm(v); p = .5 + .5 * v[0]; ways.append((*v, (.05 + .16 * gw.random() ** 1.7) * (.54 + .46 * p), (.0060 + .014 * gw.random() ** 3) * .7, .55 + .9 * gw.random()))
    a, b, c = [p + q * 2.2 for p, q in zip(f.noise(N * .030), f.noise(N * .015))]; d, e, _ = f.noise(N * .055); rho, reach = jets(np.array(ways, np.float32), N, OX, .8); r = np.sqrt(x ** 2 + y ** 2 + z ** 2)
    F[..., 3] = rho * np.clip(1 + .5 * a, .1, 2); F[..., 4] = np.clip(rho * 1.5 * np.exp(-(r / .13) ** 2), 0, 1.4); push = np.clip(reach, 0, 1) * N * 170.
    F[..., 0] = (x + .02) * push * (1 + .2 * d); F[..., 1] = y * push * (1 + .2 * e); F[..., 2] = z * push; lobe = np.clip(1 + .6 * e, .1, 3)
    # powder: threads that leave the blow together, thick and thin, fast and slow
    n, m, fast = int(600000 * (max(N, BIG / 3) / 96) ** 2), 700, 10.; v = g2.normal(size=(m, 3)); v[:, 0] += 1.; v /= np.linalg.norm(v, axis=1, keepdims=True); A = np.arccos(np.clip(v[:, 0], -1, 1)); B = np.arctan2(v[:, 2], v[:, 1]); pw = g2.random(m) ** 1.6; w = .010 + .05 * g2.random(m) ** 2.5; ks = g2.normal(size=(4, 3)) * 3.2; ph = g2.random(4) * 6.283
    which = g3.choice(m, n, p=(.25 + pw) / np.sum(.25 + pw)); aa = A[which] + g3.normal(size=n) * w[which]; bb = B[which] + g3.normal(size=n) * w[which] / np.maximum(np.sin(np.abs(aa)), .15); dirs = np.stack([np.cos(aa), np.sin(aa) * np.cos(bb), np.sin(aa) * np.sin(bb)], 1).astype(np.float32)
    sp = fast * (.30 + .70 * pw[which]) * (.55 + .45 * np.cos(aa * .5) ** 2) * g3.random(n) ** .75; sp = (sp * np.clip(.72 + .75 * sum(np.sin(dirs @ ks[q] + ph[q]) for q in range(4)) / 1.6, .12, 1.6)).astype(np.float32)
    P = (np.array([N / 2 - OX * N, N / 2, N / 2], np.float32) + dirs * (g3.random(n) ** .6 * .05 * N)[:, None] + g3.normal(size=(n, 3)) * .004 * N).astype(np.float32); V = (dirs * sp[:, None] * N).astype(np.float32); tau = (.012 + .055 * g3.random(n) ** 2.2).astype(np.float32); hot = np.exp(-(sp / fast / .55) ** 2).astype(np.float32); M = np.full(n, 9. * N ** 3 / n * .0016, np.float32) * (.5 + g3.random(n).astype(np.float32))
    out, t = [], 0.
    for i, stop in enumerate([.34 * ((i + .35) / (COUNT - .65)) ** 1.75 for i in range(COUNT)]):
        while t < stop - 1e-6:
            top = float(np.abs(F[..., :3]).max()); h = min(3.6 / max(top, 1e-3), .02, stop - t); grow = (np.clip(F[..., 3], 0, 1) * lobe * 34. * np.exp(-t / .040)).astype(np.float32) if t < .2 else None
            if t < .24: k = h * 45. * N * np.exp(-t / .06) * np.clip(F[..., 3], 0, 1); F[..., 0] += k * a; F[..., 1] += k * b; F[..., 2] += k * c
            f.step(h, swirl=.45 * N / 128, lift=.25 * N, drag=1.6, grow=grow); fly(P, V, tau, F[..., :3], h, N); t += h
            F[..., 3] *= np.exp(-h * 1.0); F[..., 3] = np.maximum(0, F[..., 3] - h * (.05 + 1.0 * max(0, t - .22))); F[..., 4] *= np.exp(-h * (2. + 6. * (1 - np.clip(F[..., 4], 0, 1))))
        fade = np.clip(np.minimum(np.minimum(x - OX + .5, .5 - (x - OX)), np.minimum(.5 - y, .5 + y)) / .06, 0, 1); edge = np.clip(np.minimum(np.minimum(P[:, 0] / N, 1 - P[:, 0] / N), np.minimum(P[:, 1] / N, 1 - P[:, 1] / N)) / .09 - .35, 0, 1).astype(np.float32)
        out.append(draw_blast(F[..., 3] * fade, F[..., 4] * fade, P, M * edge, hot * np.float32(np.exp(-t * 5.)), window(i))); print('burst', i, round(t, 3), flush=True)
    return out


def roll(count=16):
    f = Flow((N, N, N // 2), 21); x, y, z = grid(f.shape); x = x + .30; F = f.F; g = f.rng; ways = []
    for i in range(120):
        a = abs(g.normal()) * .70; b = g.random() * 6.283; s = np.sin(b) * .6; ways.append(((np.cos(a), abs(np.sin(a) * np.cos(b)) + .10 + .25 * g.random(), np.sin(a) * s), .05 + .20 * g.random() ** 1.7, .0055 + .012 * g.random() ** 3, .5 + .9 * g.random()))
    a, b, c = [p + q * CRISP * .6 for p, q in zip(f.noise(N * .035), f.noise(N * .017))]; d, e, w0 = f.noise(N * .06); rho, reach = fingers(f, x, np.abs(y), z, ways, .6); thread = streaks(*[np.broadcast_to(q, f.shape) for q in (x, np.abs(y), z)], 7, 9); up = np.sign(y) * np.clip(np.abs(y) / .03, 0, 1)
    F[..., 3] = rho * np.clip(1 + .5 * a, .1, 2) * 1.5; push = np.clip(reach, 0, 1) * N * ROLL
    F[..., 0] = (x + .03) * push * (1 + .25 * d); F[..., 1] = y * push * (1 + .2 * e); F[..., 2] = z * push
    def even():                              # the lower half is the mirror of the upper: that is a floor
        for q in (0, 2, 3): F[..., q] = .5 * (F[..., q] + F[:, ::-1, :, q])
        F[..., 1] = .5 * (F[..., 1] - F[:, ::-1, :, 1])
    even(); a, c = .5 * (a + a[:, ::-1]), .5 * (c + c[:, ::-1]); b = np.abs(b) * up; lobe = np.clip(1 + .4 * (e + e[:, ::-1]), .1, 3); out, t = [], 0.
    for i, w in enumerate([.80 * ((i + .5) / count) ** 1.5 for i in range(count)]):
        while t < w - 1e-6:
            top = float(np.abs(F[..., :3]).max()); h = min(3.6 / max(top, 1e-3), .02, w - t)
            grow = (np.clip(F[..., 3], 0, 1) * lobe * GROW * 3 * np.exp(-t / .045)).astype(np.float32) if t < .2 else None
            if t < .26: k = h * 15 * N * np.exp(-t / .10) * np.clip(F[..., 3], 0, 1); F[..., 0] += k * a; F[..., 1] += k * b; F[..., 2] += k * c
            f.step(h, swirl=.45 * N / 128, drag=1.8, grow=grow); even(); t += h; F[..., 3] *= np.exp(-h * .9); F[..., 3] = np.maximum(0, F[..., 3] - h * (.05 + .8 * max(0, t - .28)))
        fade = np.clip((.49 - np.abs(x - .30)) / .06, 0, 1) * np.clip((.49 - np.abs(y)) / .08, 0, 1) * np.clip(1.25 - (EDGE * .8 * (1 - .45 * i / count)) * thread, 0, 1.2); out.append(draw(F[..., 3] * fade, F[..., 4] * 0, 42, mirror=True)); print('roll', i, round(t, 3), 'max', round(float(F[..., 3].max()), 2), flush=True)
    return out


def wisp(count=16):
    f = Flow((N, N, N // 2), 33); x, y, z = grid(f.shape); F = f.F; a, b, c = f.noise(N * .16, 1.); d, e, g = f.noise(N * .05, .5); h1, _, _ = f.noise(N * .09)
    r = np.sqrt((x * .9) ** 2 + (y * 1.1) ** 2 + (z * 1.4) ** 2); F[..., 3] = np.clip(1 - (r / .30) ** 2, 0, 1) * np.clip(.35 + 1.0 * h1, 0, 1.4)
    F[..., 0] = (a + d) * N * .62; F[..., 1] = (b + e) * N * .62; F[..., 2] = (c + g) * N * .5; f.settle(); out, t = [], 0.
    for i, w in enumerate([.10 + .62 * (i / count) for i in range(count)]):
        while t < w - 1e-6:
            top = float(np.abs(F[..., :3]).max()); h = min(3.6 / max(top, 1e-3), .02, w - t)
            f.step(h, swirl=.22 * N / 128, drag=.8); t += h; F[..., 3] *= np.exp(-h * .5); F[..., 3] = np.maximum(0, F[..., 3] - h * (.10 + .75 * max(0, t - .3)))
        fade = np.clip((.47 - np.sqrt((x * 1.) ** 2 + (y * 1.) ** 2)) / .10, 0, 1); out.append(draw(F[..., 3] * fade, F[..., 4] * 0, 24)); print('wisp', i, round(t, 3), 'max', round(float(F[..., 3].max()), 2), flush=True)
    return out


def share(a, solid, half):               # light as a share of how solid the smoke is. Where there is hardly any smoke the light of its neighbours goes on, so that nothing jumps at an edge
    num, den, best, have = a * solid, solid * solid, np.zeros_like(a), np.zeros_like(a)
    for r in (0, 2, 6, 18):
        n, d = (num, den) if r == 0 else [ndimage.gaussian_filter(q, r / half + .5) for q in (num, den)]; ok = np.clip(d / 3e-4, 0, 1) * (1 - have); best += ok * n / np.maximum(d, 1e-9); have += ok
    return np.clip(best + (1 - have) * .4, 0, 1)


def save(rows, name, quality):
    path = os.path.join(OUT, name); a = np.concatenate([np.concatenate(r, 1) for r in rows], 0); Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255 + .5).astype(np.uint8), 'L').convert('RGB').save(path, quality=quality, method=4); print(path, a.shape[::-1], os.path.getsize(path) // 1024, 'KB')


PARTS = {'burst': (burst, 256), 'roll': (roll, 176), 'wisp': (wisp, 176)}
if __name__ == '__main__':
    t0 = time.time(); os.makedirs(OUT, exist_ok=True); keep = arg.get('keep'); book = np.load(keep).astype(np.float32) if keep and os.path.exists(keep) else np.zeros((8, H, W), np.float32)
    for name in ONLY:
        make, cells = PARTS[name]; N = int(arg.get('cells', cells))
        for i, pic in enumerate(make()):
            for c, a in enumerate(pic):
                if name == 'burst': y, x = (i // 8) * BIG, (i % 8) * BIG; book[c, y:y + BIG, x:x + BIG] = a; continue
                if name == 'roll': p = np.zeros((PIC, PIC), np.float32); p[PIC // 2:] = fit(a, PIC, PIC // 2)
                else: p = fit(a, PIC, PIC)
                edge = np.minimum(np.arange(PIC), np.arange(PIC)[::-1]); m = np.clip(edge / 7, 0, 1); my = m.copy()
                if name == 'roll': my[PIC // 2:] = 1
                y, x = H - 2 * PIC + (PIC if name == 'wisp' else 0), i * PIC; book[c, y:y + PIC, x:x + PIC] = np.clip(p, 0, 1) * m[None, :] * my[:, None]
    if keep: np.save(keep, book.astype(np.float16))
    for name, half in (('smoke', 1), ('small', 2)):
        b = book if half == 1 else book.reshape(8, H // 2, 2, W // 2, 2).mean((2, 4)); save([[b[3]], [b[7]]], name + '.webp', 72)
        c = b.reshape(8, H // half // 2, 2, W // half // 2, 2).mean((2, 4)); L = [share(c[q], c[3], half) for q in (0, 1, 2, 4, 5, 6)]; save([L[:3], L[3:]], name + '-light.webp', 70)
    print('done in', round(time.time() - t0), 's')
