# Makes the smoke of the game: a small fluid simulation, drawn as a flip-book that carries its own light from six sides.
#   python3 src/fx/textures/smoke.py [cells=176] [out=public/fx] [only=burst,roll,wisp]      needs numpy, scipy, numba, pillow
# One book has 8 x 8 pictures: 0..31 burst (a hot blast along +x), 32..47 roll (dust running along a floor), 48..63 wisp (thin torn smoke).
# Channels, each a grey picture so that lossy packing cannot mix them, stored as square roots and already multiplied by how solid the smoke is:
#   smoke-a.webp: light from the right, left | top, how solid      smoke-b.webp: light from the front, back | bottom, heat
import sys, os, time
import numpy as np
from numba import njit, prange
from scipy import fft, ndimage
from PIL import Image

arg = dict(a.split('=') for a in sys.argv[1:])
N, OUT, ONLY = int(arg.get('cells', 176)), arg.get('out', 'public/fx'), arg.get('only', 'burst,roll,wisp').split(',')
PIC = 256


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
        F = s.F; d = lambda a, ax: (np.roll(a, -1, ax) - np.roll(a, 1, ax)) * .5
        w = [d(F[..., 2], 1) - d(F[..., 1], 2), d(F[..., 0], 2) - d(F[..., 2], 0), d(F[..., 1], 0) - d(F[..., 0], 1)]
        m = np.sqrt(w[0] ** 2 + w[1] ** 2 + w[2] ** 2); n = [d(m, a) for a in range(3)]; l = np.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) + 1e-5; n = [a / l for a in n]
        F[..., 0] += h * power * (n[1] * w[2] - n[2] * w[1]); F[..., 1] += h * power * (n[2] * w[0] - n[0] * w[2]); F[..., 2] += h * power * (n[0] * w[1] - n[1] * w[0])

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


def burst(count=32):
    f = Flow((N, N, N), 7); x, y, z = grid(f.shape); x = x + .17; F = f.F
    r = np.sqrt((x * .8) ** 2 + y ** 2 + z ** 2); a, b, c = f.noise(N * .06); d, e, g = f.noise(N * .025, .6); q, u, w0 = f.noise(N * .035); lump = 1 + .26 * a + .20 * d
    ball = np.clip((.070 * lump - r) / .018, 0, 1); F[..., 3] = ball * 1.35; F[..., 4] = ball * 1.35
    inv = 1 / np.maximum(r, .01); push = np.exp(-(r / .085) ** 2) * N
    F[..., 0] = (x * inv * 1.2 + 4.2 + 1.5 * a + .8 * d) * push; F[..., 1] = (y * inv * 2.0 + 1.7 * b + .9 * e) * push; F[..., 2] = (z * inv * 1.6 + 1.7 * c + .9 * g) * push
    lobe = np.clip(1 + .75 * q, .1, 3); out, t = [], 0.; when = [.98 * (i / (count - 1)) ** 1.75 for i in range(count)]
    for i, w in enumerate(when):
        while t < w - 1e-6:
            top = float(np.abs(F[..., :3]).max()); h = min(3.6 / max(top, 1e-3), .02, w - t)
            grow = (np.clip(F[..., 3], 0, 1) * lobe * 140 * np.exp(-t / .030)).astype(np.float32) if t < .14 else None
            if t < .20:                      # the gas is torn by its own whirls while it is fast
                k = h * 26 * N * np.exp(-t / .07) * np.clip(F[..., 3], 0, 1); F[..., 0] += k * d; F[..., 1] += k * e; F[..., 2] += k * g
            f.step(h, swirl=.55 * N / 128, lift=.42 * N, drag=1.5, grow=grow); t += h
            F[..., 3] *= np.exp(-h * 1.1); F[..., 3] = np.maximum(0, F[..., 3] - h * (.08 + 1.15 * max(0, t - .16))); F[..., 4] *= np.exp(-h * (11 + 24 * (1 - np.clip(F[..., 4], 0, 1))))
        far = np.sqrt((x - .17) ** 2 + y ** 2); fade = np.clip((.49 - far) / .07, 0, 1); out.append(draw(F[..., 3] * fade, F[..., 4] * fade, 40)); print('burst', i, round(t, 3), 'max', round(float(F[..., 3].max()), 2), flush=True)
    return out


def roll(count=16):
    f = Flow((N, N, N // 2), 21); x, y, z = grid(f.shape); x = x + .24; F = f.F; a, b, c = f.noise(N * .055); d, e, g = f.noise(N * .025, .6)
    r = np.sqrt((x * .62) ** 2 + (y * 1.5) ** 2 + (z * .66) ** 2); ball = np.clip((.105 * (1 + .30 * a + .24 * d) - r) / .025, 0, 1)
    F[..., 3] = ball * 1.2; push = np.exp(-(r / .115) ** 2) * N; up = np.sign(y) * np.clip(np.abs(y) / .04, 0, 1)
    F[..., 0] = (4.6 + 1.6 * a + .9 * d) * push; F[..., 1] = (up * (2.0 + 1.3 * b + .9 * e)) * push; F[..., 2] = (1.7 * c + .9 * g + z * 7) * push
    def even():                              # the lower half is the mirror of the upper: that is a floor
        for q in (0, 2, 3): F[..., q] = .5 * (F[..., q] + F[:, ::-1, :, q])
        F[..., 1] = .5 * (F[..., 1] - F[:, ::-1, :, 1])
    even(); d, g = .5 * (d + d[:, ::-1]), .5 * (g + g[:, ::-1]); e = np.abs(e) * up; lobe = np.clip(1 + .7 * .5 * (b + b[:, ::-1]), .1, 3); out, t = [], 0.
    for i, w in enumerate([.80 * ((i + .5) / count) ** 1.5 for i in range(count)]):
        while t < w - 1e-6:
            top = float(np.abs(F[..., :3]).max()); h = min(3.6 / max(top, 1e-3), .02, w - t)
            grow = (np.clip(F[..., 3], 0, 1) * lobe * 52 * np.exp(-t / .045)).astype(np.float32) if t < .2 else None
            if t < .26: k = h * 24 * N * np.exp(-t / .10) * np.clip(F[..., 3], 0, 1); F[..., 0] += k * d; F[..., 1] += k * e; F[..., 2] += k * g
            f.step(h, swirl=.50 * N / 128, drag=1.8, grow=grow); even(); t += h; F[..., 3] *= np.exp(-h * .9); F[..., 3] = np.maximum(0, F[..., 3] - h * (.06 + .8 * max(0, t - .28)))
        fade = np.clip((.49 - np.abs(x - .24)) / .06, 0, 1) * np.clip((.49 - np.abs(y)) / .08, 0, 1); out.append(draw(F[..., 3] * fade, F[..., 4] * 0, 38, mirror=True)); print('roll', i, round(t, 3), 'max', round(float(F[..., 3].max()), 2), flush=True)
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


BOOK = {'burst': (burst, 0), 'roll': (roll, 32), 'wisp': (wisp, 48)}
if __name__ == '__main__':
    t0 = time.time(); os.makedirs(OUT, exist_ok=True); side = 8 * PIC; keep = os.path.join(OUT, '.smoke.npy')
    book = np.load(keep) if os.path.exists(keep) and len(ONLY) < 3 else np.zeros((8, side, side), np.float32)
    for name in ONLY:
        make, first = BOOK[name]
        for i, pic in enumerate(make()):
            n = first + i; y, x = (n // 8) * PIC, (n % 8) * PIC
            for c, a in enumerate(pic):
                if name == 'roll': p = np.zeros((PIC, PIC), np.float32); p[PIC // 2:] = fit(a, PIC, PIC // 2)
                else: p = fit(a, PIC, PIC)
                edge = np.minimum(np.arange(PIC), np.arange(PIC)[::-1]); m = np.clip(edge / 7, 0, 1); my = m.copy()
                if name == 'roll': my[PIC // 2:] = 1
                book[c, y:y + PIC, x:x + PIC] = np.clip(p, 0, 1) * m[None, :] * my[:, None]
    if len(ONLY) < 3 or arg.get('keep'): np.save(keep, book)
    for name, ch in (('a', (0, 1, 2, 3)), ('b', (4, 5, 6, 7))):
        pic = np.zeros((side * 2, side * 2), np.uint8)
        for q, c in enumerate(ch): pic[(q // 2) * side:(q // 2 + 1) * side, (q % 2) * side:(q % 2 + 1) * side] = (np.sqrt(book[c]) * 255 + .5).astype(np.uint8)
        path = os.path.join(OUT, f'smoke-{name}.webp'); Image.fromarray(pic, 'L').convert('RGB').save(path, quality=82, method=4); print(path, os.path.getsize(path) // 1024, 'KB')
    print('done in', round(time.time() - t0), 's')
