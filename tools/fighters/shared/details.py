"""Makes the shared detail pictures in public/fighters/shared: skin pores, skin lines, sweat, cloth, leather, steel, grunge, hair strands.

    python tools/fighters/shared/details.py [name ...]       needs numpy, scipy, pillow

Every picture tiles. Red and green are the tangent space normal (y up, .5 = flat), blue is a height or a cavity, except for
grunge and strands, which are three grey pictures each. Skin and steel are stored at TWICE their real steepness, because weak normals drown
in the noise of the file: use them at .5 for life, more for drama. All of it is computed here, only the leather starts from a scan:
"Brown Leather" by Rob Tuytel, polyhaven.com/a/brown_leather, CC0, fetched once into .cache.
"""
import io, os, sys, time, urllib.request
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import Delaunay, cKDTree
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../../public/fighters/shared'); CACHE = os.path.join(HERE, '../../../.cache/scans')
F = np.float32


# ---------------------------------------------------------------- small helpers
def blur(a, s): return nd.gaussian_filter(a, s, mode='wrap')
def unit(a): return ((a - a.mean()) / (a.std() + 1e-9)).astype(F)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def band(n, lo, hi, seed, slope=0., stretch=1., angle=0.):
    """Tiling noise whose waves are lo to hi pixels long. slope: how much stronger the long waves are. stretch: longer along `angle`."""
    f = np.fft.fftfreq(n); fx, fy = np.meshgrid(f, f)
    if stretch != 1:
        c, s = np.cos(angle), np.sin(angle); fx, fy = (fx * c + fy * s) * stretch ** .5, (-fx * s + fy * c) / stretch ** .5
    r = np.hypot(fx, fy); r[0, 0] = 1
    k = step(np.log(.6 / hi), np.log(1.3 / hi), np.log(r)) * (1 - step(np.log(.8 / lo), np.log(1.5 / lo), np.log(r))) * r ** -slope
    k[0, 0] = 0
    w = np.random.default_rng(seed).normal(size=(n, n))
    return unit(np.fft.ifft2(np.fft.fft2(w) * k).real)


def even(a):
    """The same picture with every grey equally common, 0..1."""
    o = np.empty(a.size, F); o[np.argsort(a, axis=None)] = np.linspace(0, 1, a.size, dtype=F); return o.reshape(a.shape)


def calm(a, small, wide, k=1.):
    """Evens out how strong the detail finer than `small` is from place to place (seen over `wide`), so that no patch gives the tile away."""
    low = blur(a, small) if small else 0; d = a - low; e = np.sqrt(blur(d * d, wide)); return low + d * np.clip(e.mean() / (e + 1e-9), .5, 2) ** k


def at(a, x, y):
    n = a.shape[0]; return a[(np.asarray(y) % n).astype(int) % n, (np.asarray(x) % n).astype(int) % n]


def scatter(n, near, seed, tries=60000):
    """Points on a tile that keep a distance `near` (a number or a picture of numbers) from each other."""
    g = np.random.default_rng(seed); p = g.random((tries, 2)) * n
    r = np.full(tries, near, F) if np.isscalar(near) else at(near, p[:, 0], p[:, 1])
    cell = max(2., float(r.max())); m = max(1, int(n // cell)); size = n / m; grid = {}; keep = []
    for i in range(tries):
        x, y = p[i]; cx, cy = int(x / size) % m, int(y / size) % m; ok = True
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for j in grid.get(((cx + a) % m, (cy + b) % m), ()):
                    dx = abs(p[j, 0] - x); dy = abs(p[j, 1] - y); dx = min(dx, n - dx); dy = min(dy, n - dy)
                    if dx * dx + dy * dy < r[i] * r[i]: ok = False; break
                if not ok: break
            if not ok: break
        if ok: grid.setdefault((cx, cy), []).append(i); keep.append(i)
    return p[keep]


def net(p, n, margin=140):
    """The lines that join neighbours (Delaunay), each one once. Returns start and end of every line, not wrapped."""
    q = [p + [a * n, b * n] for a in (-1, 0, 1) for b in (-1, 0, 1)]; q = np.concatenate(q)
    q = q[(q > -margin).all(1) & (q < n + margin).all(1)]
    t = Delaunay(q).simplices; e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); e = np.unique(e, axis=0)
    a, b = q[e[:, 0]], q[e[:, 1]]; m = (a + b) / 2; k = (m >= 0).all(1) & (m < n).all(1)
    return a[k], b[k]


class Sheet:
    """A picture that wraps at its edges and on which small things are drawn."""
    def __init__(self, n, fill=0., warp=None):
        self.n = n; self.a = np.full((n, n), fill, F); self.warp = warp
    def patch(self, x0, y0, x1, y1):
        ix = np.arange(int(np.floor(x0)), int(np.ceil(x1)) + 1); iy = np.arange(int(np.floor(y0)), int(np.ceil(y1)) + 1)
        k = np.ix_(iy % self.n, ix % self.n); X, Y = np.meshgrid(ix.astype(F), iy.astype(F))
        if self.warp is not None: X = X + self.warp[0][k]; Y = Y + self.warp[1][k]
        return k, X, Y
    def low(self, k, v): self.a[k] = np.minimum(self.a[k], v)
    def high(self, k, v): self.a[k] = np.maximum(self.a[k], v)
    def add(self, k, v): self.a[k] += v
    def line(self, a, b, w0, w1, depth, pad=3., how='low', fade=0.):
        """A soft groove (or ridge) from a to b, w0 wide at the start and w1 at the end."""
        r = max(w0, w1) * pad + (3 if self.warp is not None else 0)
        k, X, Y = self.patch(min(a[0], b[0]) - r, min(a[1], b[1]) - r, max(a[0], b[0]) + r, max(a[1], b[1]) + r)
        d = b - a; l2 = d @ d + 1e-6; t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1]) / l2, 0, 1)
        q = (X - a[0] - d[0] * t) ** 2 + (Y - a[1] - d[1] * t) ** 2; w = w0 + (w1 - w0) * t
        v = depth * np.exp(-q / (w * w)); v = v * (1 - fade * (2 * t - 1) ** 2) if fade else v
        getattr(self, how)(k, v)
    def path(self, pts, widths, depths, how='low', pad=3.):
        for i in range(len(pts) - 1): self.line(pts[i], pts[i + 1], widths[i], widths[i + 1], depths[i], pad, how)


def normal(h, gain):
    """h: height in pixels. gain: how much steeper than life."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * gain; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * gain
    l = np.sqrt(gx * gx + gy * gy + 1); return -gx / l, gy / l


def half(a): n = a.shape[0] // 2; return a.reshape(n, 2, n, 2, -1).mean((1, 3))


def save(name, r, g, b, signed=True, limit=400):
    """Big pictures are lossy. WebP keeps colour at half resolution and so mixes up red and green, which are two directions here;
    what is lost is added to the picture before it is packed once more, until the half size (what a close-up shows) is right."""
    if signed: r, g = r - r.mean(), g - g.mean()                                                             # from afar a tile has to fade to flat, not lean to one side
    f = (lambda a: 127.5 + 127.5 * np.clip(a, -1, 1)) if signed else (lambda a: 255 * np.clip(a, 0, 1))
    a = np.stack([f(r), f(g), 255 * np.clip(b, 0, 1)], -1).astype(F); path = os.path.normpath(os.path.join(OUT, name + '.webp')); show = lambda x: Image.fromarray(np.clip(np.round(x), 0, 255).astype(np.uint8))
    def pack(x, **o): f = io.BytesIO(); show(x).save(f, 'WEBP', **o); return f, np.asarray(Image.open(f).convert('RGB')).astype(F)
    if len(a) > 512:
        x = a.copy(); kind = 'q95'; rim = np.zeros((len(a), len(a), 1), F); rim[[0, -1]] = 1; rim[:, [0, -1]] = 1
        for k in range(11): x = np.clip(x + (a - pack(x, quality=95, method=4)[1]) * (.8 if k < 3 else rim), a - 90, a + 90)      # the last rounds mend only the outermost pixels, where two tiles meet
        buf, d = pack(x, quality=95, method=6)
    else:
        for q in (1, 2, 3, 4, 5, 6):
            buf, d = pack(np.round((a - 128) / q) * q + 128, lossless=True, quality=100, method=6); kind = f'lossless, step {q}'
            if buf.tell() < limit * 1024: break
    open(path, 'wb').write(buf.getvalue()); size = np.hypot(r, g).mean() if signed else .5; e = np.abs(half(a) - half(d)).mean((0, 1)) / (127 if signed else 255) / size
    print(f'{name:14s} {len(a):5d}  {buf.tell() / 1024:5.0f} KB  {kind}, error at half size {e[0]:.2f} {e[1]:.2f}' + (f'   mean |n| {size:.3f}  99% {np.percentile(np.hypot(r, g), 99):.2f}' if signed else ''), flush=True)


def scan(url):
    """A scanned picture as numbers from 0 to 1, fetched once."""
    path = os.path.join(CACHE, url.split('/')[-1])
    if not os.path.exists(path):
        os.makedirs(CACHE, exist_ok=True)
        with urllib.request.urlopen(url, timeout=60) as r: data = r.read()
        open(path + '.part', 'wb').write(data); os.replace(path + '.part', path)          # a broken download never counts as fetched
    a = np.asarray(Image.open(path)).astype(F); return a / (65535 if a.max() > 255 else 255)


def seamless(a, n, over):
    """Cuts an n by n tile out of a bigger picture (n + over). The edges are joined along the line where both sides differ least."""
    def join(a):                                                                  # along x: the strip after n is laid over the start
        A, B = a[:, :over], a[:, n:n + over]; e = ((A - B) ** 2).sum(-1); c = e.copy(); H = len(c)
        for y in range(1, H): p = np.pad(c[y - 1], 1, constant_values=1e9); c[y] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
        x = int(np.argmin(c[-1])); path = [x]
        for y in range(H - 2, -1, -1): lo = max(0, x - 1); x = lo + int(np.argmin(c[y, lo:x + 2])); path.append(x)
        path = np.array(path[::-1])[:, None]; m = step(-9, 9, np.arange(over)[None] - path)[..., None]          # right of the line: the start itself
        out = a[:, :n].copy(); out[:, :over] = B * (1 - m) + A * m; return out
    return join(join(a[:n + over, :n + over]).transpose(1, 0, 2)).transpose(1, 0, 2)


# ---------------------------------------------------------------- skin
def skin_face(n=1024):
    """5 cm of cheek and brow, .049 mm a pixel. Pores sit where fine lines meet; between them lie small soft plateaus."""
    g = np.random.default_rng(3); px = 50 / n
    warp = (band(n, 26, 80, 11) * 2.0 + band(n, 7, 16, 12) * .55, band(n, 26, 80, 13) * 2.0 + band(n, 7, 16, 14) * .55)
    area = band(n, 50, 230, 15, .2) * .62                                                                 # where pores crowd: often and a little, or the tile shows
    way = 1.30 + .45 * band(n, 200, 800, 23, 1.)                                                           # which way they are stretched
    p = scatter(n, np.clip(12.4 - 2.4 * area, 8.2, 18), 17); big = at(area, p[:, 0], p[:, 1]); turn = at(way, p[:, 0], p[:, 1])
    # the net of lines between pores: every plateau has its own rim, a few rims are deep
    def grooves(p, w, depth, power, floor):
        s = Sheet(n, 0., warp); a, b = net(p, n); l = np.hypot(*(b - a).T); m = (a + b) / 2; quiet = at(band(n, 40, 160, 18), m[:, 0], m[:, 1]); mean = np.median(l)
        for i in range(len(a)):
            d = (floor + (1 - floor) * g.random() ** power) * np.clip(1 - .22 * quiet[i], .4, 1.5) * np.clip(1.5 - .6 * l[i] / mean, .15, 1)
            if d > .07: s.line(a[i], b[i], w * g.uniform(.8, 1.35), w * g.uniform(.8, 1.35), -depth * d / px, 2.6)
        return s.a
    lines, fine = grooves(p, 1.75, .030, 1.5, .16), grooves(scatter(n, 6.6, 19, 50000), 1.15, .0125, 1.6, .1)
    # pores: a soft funnel with a dark core
    s, core = Sheet(n, 0., (warp[0] * .5, warp[1] * .5)), Sheet(n)
    for i, (x, y) in enumerate(p):
        if g.random() > .72 + .12 * big[i]: continue
        r = np.clip(np.exp(g.normal(np.log(.102), .37)) * (1 + .18 * big[i]), .045, .185) / px; long = 1 + g.random() ** 1.5 * .8; ang = turn[i] + g.normal() * .3; c, z = np.cos(ang), np.sin(ang); R = r * long * 3.4 + 2
        k, X, Y = s.patch(x - R, y - R, x + R, y + R); u, v = (X - x) * c + (Y - y) * z, -(X - x) * z + (Y - y) * c; v = v + u * u * .02 * g.normal(); t = np.hypot(u / long, v) / r
        deep = (.012 + .24 * r * px) * g.uniform(.55, 1.2) / px; pit = np.exp(-(t * .98) ** 2.2)
        s.add(k, -deep * (.62 * pit + .40 * np.exp(-(t / 2.1) ** 2)) + deep * .07 * np.exp(-((t - 2.3) / .7) ** 2)); core.high(k, pit * np.clip(deep * px / .050, .12, 1))
    bumps = band(n, 5, 12, 20) * .0040 / px + band(n, 13, 40, 21) * .0125 / px + band(n, 60, 200, 22, .2) * .007 / px
    h = lines * .55 + blur(lines, 3.0) * 1.0 + fine * .75 + blur(fine, 2.) * .7 + s.a + bumps; h = blur(h, .70); x, y = normal(h, 2.7)
    groove = np.clip(-(lines + fine * .8) * px / .045, 0, 1); low = np.clip((blur(h, 9) - h) * px / .060, 0, 1)
    c = np.clip(.74 * core.a ** .9 + .24 * groove + .40 * low, 0, 1); c = np.clip(c * np.clip(c.mean() / blur(c, 40), .6, 1.12), 0, .84); save('skin_face', x, y, 1 - c)


def furrows(n, a, b, seed, wave, w, depth, gone):
    """Long furrows side by side that run across the tile (a and b: how often they cross its edges), of changing depth and spacing."""
    y, x = np.mgrid[0:n, 0:n].astype(F); f = (a * x + b * y) / n + wave; gx = (np.roll(f, -1, 1) - np.roll(f, 1, 1)); gy = (np.roll(f, -1, 0) - np.roll(f, 1, 0)); gx[:, [0, -1]] = gx[:, [1, -2]]; gy[[0, -1]] = gy[[1, -2]]
    slope = np.hypot(gx, gy) * .5 + 1e-4; d = np.abs(f - np.round(f)) / slope; run = np.arctan2(a, -b); amp = band(n, 9, 60, seed, .3, 7, run); amp = np.clip(.62 + .42 * amp - gone, 0, 1.6)
    return -depth * amp * np.exp(-(d / w) ** 1.7)


def skin_body(n=1024):
    """8 cm of shoulder, .078 mm a pixel: furrows that cross in two directions, finer ones between them, and a few hair pits."""
    g = np.random.default_rng(5); px = 80 / n; slow = [band(n, 90, 420, 30 + i, .7) for i in range(4)]; quick = [band(n, 12, 40, 34 + i) for i in range(4)]; tiny = band(n, 5, 11, 38); tight = np.clip(1 + .10 * band(n, 130, 500, 37, .5), .7, 1.4)
    A = furrows(n, 79, 45, 201, slow[0] * .85 + quick[0] * .20 + tiny * .05, 1.75, .040 / px, 0); B = furrows(n, -58, 71, 202, slow[1] * .85 + quick[1] * .20 + tiny * .05, 1.65, .036 / px, .06); C = furrows(n, 21, 108, 203, slow[2] * 1.0 + quick[2] * .24, 1.4, .024 / px, .30)
    main = np.minimum(np.minimum(A, B), C) * .75 + (A + B + C) * .25; D = furrows(n, 158, -34, 204, slow[3] * 1.2 + quick[3] * .30, 1.05, .013 / px, .18); E = furrows(n, 62, 150, 205, slow[0] * 1.2 + quick[1] * .30, 1.05, .013 / px, .18); small = np.minimum(D, E)
    warp = (quick[0] * 1.2 + tiny * .4, quick[1] * 1.2 + tiny * .4); s = Sheet(n, 0., warp); a, b = net(scatter(n, 8.6, 39, 40000), n)
    for i in range(len(a)):
        d = g.random() ** 1.8
        if d > .1: s.line(a[i], b[i], 1.1, 1.1, -.015 * d / px, 2.6)
    small = np.minimum(small, s.a); main, small = main * tight, small * tight
    s = Sheet(n); hair = scatter(n, np.clip(33 + 9 * band(n, 120, 400, 40), 19, 60), 41, 9000)
    for x, y in hair:
        k = .30 + .70 * g.random(); r = (.25 + .13 * g.random()) / px; R = r * 3; K, X, Y = s.patch(x - R, y - R, x + R, y + R); ang = g.normal() * .5 + 1.2; u, v = (X - x) * np.cos(ang) + (Y - y) * np.sin(ang), -(X - x) * np.sin(ang) + (Y - y) * np.cos(ang)
        s.add(K, (.026 * k * np.exp(-((u / 1.25) ** 2 + v ** 2) / (r * r)) - .055 * k * np.exp(-(((u - r * .3) / 1.4) ** 2 + v ** 2) / (r * r * .13))) / px)
    bumps = band(n, 4.5, 10, 42) * .0035 / px + band(n, 14, 44, 43) * .010 / px + band(n, 70, 220, 44, .2) * .007 / px
    h = main * .62 + blur(main, 3.) * 1.05 + small * .8 + blur(small, 1.8) * .6 + s.a + bumps; h = calm(blur(h, .65), 9, 34, .85); x, y = normal(h, 3.0)
    groove = np.clip(-(main + small * .8) * px / .060, 0, 1); pit = np.clip(-s.a * px / .030, 0, 1); low = np.clip((blur(h, 8) - h) * px / .065, 0, 1)
    c = .40 * groove + .70 * pit + .45 * low; save('skin_body', x, y, 1 - np.clip(c * np.clip(c.mean() / blur(c, 34), .6, 1.5), 0, .9))


# ---------------------------------------------------------------- sweat
def sweat(n=1024):
    """12 cm, .117 mm a pixel. Clear domes and runs. Blue says at what amount of sweat a drop appears."""
    g = np.random.default_rng(7); px = 120 / n; H, B = Sheet(n, 0., (band(n, 22, 60, 51) * .8, band(n, 22, 60, 52) * .8)), Sheet(n)
    def cap(k, t, r, angle, level):                                                                          # a slice of a ball. t: 0 middle, 1 rim
        ball = r / np.sin(angle); H.high(k, np.sqrt(np.maximum(ball * ball - (np.minimum(t, 1) * r) ** 2, 0)) - ball * np.cos(angle)); B.high(k, level * (1 - step(.58, 1.08, t)))
    def dome(cx, cy, rx, ry, ang, threshold, angle, egg=0.):
        R = max(rx, ry) * 1.2 + 4; k, X, Y = H.patch(cx - R, cy - R, cx + R, cy + R); c, z = np.cos(ang), np.sin(ang); u, v = ((X - cx) * c + (Y - cy) * z) / rx, (-(X - cx) * z + (Y - cy) * c) / ry
        cap(k, np.hypot(u * (1 - egg * v), v), (rx * ry) ** .5, angle, 1 - threshold * .9)
    free = []
    def room(x, y, r, gap=1.):
        for a, b, c in free:
            dx = abs(a - x); dy = abs(b - y); dx = min(dx, n - dx); dy = min(dy, n - dy)
            if dx * dx + dy * dy < (c + r * gap) ** 2: return False
        return True
    # long runs first: a heavy head at the bottom, a thin tail above it that breaks into beads
    runs = 17; order = g.permutation(runs); soft = lambda k, s: unit(nd.gaussian_filter1d(g.normal(size=k), s, mode='nearest'))
    for i in range(runs):
        x = (i + .5 + g.uniform(-.30, .30)) * n / runs; y = g.random() * n; k = int(g.uniform(.30, .88) * n / 4); w = g.uniform(.62, 1.2) / px; t0 = .28 + .68 * order[i] / runs
        side = soft(k + 1, 22) * 3.6 + soft(k + 1, 7) * .55; fat = soft(k + 1, 9); thin = soft(k + 1, 4)
        for j in range(k):
            u = j / k; r = w * (.34 + .20 * u ** 1.5 + .34 * step(.86, .985, u)) * (1 + .13 * fat[j]); r *= 1 - (1 - step(.10, .42, u)) * step(-.2, .5, thin[j])
            if r < .8: continue
            a = (x + side[j], y + j * 4.); R = r * 1.3 + 4; K, X, Y = H.patch(a[0] - R, a[1] - R, a[0] + R, a[1] + R + 4); q = np.clip((Y - a[1]) / 4., 0, 1); t = np.hypot(X - a[0] - (side[j + 1] - side[j]) * q, Y - a[1] - 4 * q) / r
            cap(K, t, r, .95, 1 - (t0 + (1 - u) * .05) * .9)
            if j % 6 == 0: free.append((a[0] % n, a[1] % n, r + 2))
        dome(x + side[k], y + k * 4. - w * .1, w * .98, w * 1.36, 0, t0, 1.08, .16); free.append(((x + side[k]) % n, (y + k * 4.) % n, w * 1.5))
    # middle beads, some of them run into each other
    for _ in range(330):
        r = np.exp(g.normal(np.log(.90), .26)) / px; x, y = g.random(2) * n
        if not room(x, y, r): continue
        t = g.random() ** .8; dome(x, y, r * g.uniform(.90, 1.08), r * g.uniform(.95, 1.25), g.normal() * .3, t, g.uniform(.80, 1.08), g.uniform(0, .18)); free.append((x, y, r))
        for _ in range(g.integers(1, 4) if g.random() < .30 else 0):
            a = g.random() * 6.28; q = r * g.uniform(.35, .85); X, Y = x + np.cos(a) * (r + q * .25), y + np.sin(a) * (r + q * .25); dome(X, Y, q, q * g.uniform(.95, 1.2), 0, min(1, t + .06), .92); free.append((X % n, Y % n, q))
    # a mist of tiny ones, thicker in some places
    thick = band(n, 90, 340, 53, .4); mist = scatter(n, np.clip(9.5 - 2.2 * thick, 5.4, 18), 54, 50000); tree = cKDTree(np.mod(np.array([[a, b] for a, b, _ in free]), n), boxsize=n); size = np.array([c for *_, c in free])
    for x, y in mist:
        d, j = tree.query([x % n, y % n], 4); r = np.clip(np.exp(g.normal(np.log(.31), .34)), .18, .62) / px
        if not (d < size[j] + r * .8).any(): dome(x, y, r, r * g.uniform(.95, 1.15), 0, g.random() ** .62, g.uniform(.75, 1.05))
    h = blur(H.a, .6); x, y = normal(h, 1.); save('sweat', x, y, blur(B.a, .5))


# ---------------------------------------------------------------- cloth
def weave(n, yarns, over, seed, twill, uneven, slubs, twist, fibre):
    """Two sets of yarns that go over and under each other. over(i, j) says whether the upright yarn i lies on top at row j."""
    w = n / yarns; y, x = np.mgrid[0:n, 0:n].astype(F); r = np.random.default_rng(seed)
    x = x + band(n, 30, 120, seed + 1) * w * .10 * uneven + band(n, 8, 20, seed + 2) * w * .035; y = y + band(n, 30, 120, seed + 3) * w * .10 * uneven + band(n, 8, 20, seed + 4) * w * .035
    def yarn(a, b, side):                    # a: across the yarn, b: along it
        i = np.floor(a / w).astype(int); u = a / w - i - .5; wide = 1 + uneven * .20 * (r.normal(size=yarns))[i % yarns]
        s = band(n, 40, 160, seed + 5 + side, .3) if side else band(n, 40, 160, seed + 8, .3); fat = np.clip(wide * (1 + slubs * .20 * s), .62, 1.45); u = u / (.56 * fat)
        c = np.sqrt(np.clip(1 - u * u, 0, 1)); st = r.random(yarns)[i % yarns]
        ply = .5 + .5 * np.cos((b / w * twist + u * 1.25 + st * 7) * 6.2832); return i, c, u, fat, ply
    I, cw, uw, fw, pw = yarn(x, y, 0); J, cf, uf, ff, pf = yarn(y, x, 1)
    # the height of the middle of each yarn along its way: smooth between over (1) and under (0)
    def way(i, along, flip):
        t = along / w - .5; j = np.floor(t).astype(int); q = t - j; q = step(.12, .88, q); a, b = over(i, j), over(i, j + 1)
        v = a * (1 - q) + b * q; return 1 - v if flip else v
    hw = way(I, y, False); t = x / w - .5; i0 = np.floor(t).astype(int); q = step(.12, .88, t - i0); hf = 1 - (over(i0, J) * (1 - q) + over(i0 + 1, J) * q)
    fw_, ff_ = band(n, 2.4, 6, seed + 10, 0, 9, np.pi / 2 + .22), band(n, 2.4, 6, seed + 11, 0, 9, .22)
    H1 = np.where(cw > 0, hw * .78 + cw * .62 * fw + (pw * .10 + fw_ * fibre) * cw, -1); H2 = np.where(cf > 0, hf * .78 + cf * .62 * ff + (pf * .10 + ff_ * fibre) * cf, -1)
    return np.maximum(np.maximum(H1, H2), 0) * w * .36, w


def fluff(h, n, seed, count, length, lift):
    """Loose fibres lying on the cloth."""
    r = np.random.default_rng(seed); s = Sheet(n, 0.)
    for _ in range(count):
        p = r.random(2) * n; a = r.random() * 6.28; bend = r.normal() * .10; pts = [p]
        for _ in range(int(length * r.uniform(.4, 1.6))): a += bend + r.normal() * .10; pts.append(pts[-1] + 5 * np.array([np.cos(a), np.sin(a)]))
        s.path(np.array(pts), [.85] * len(pts), [lift * r.uniform(.4, 1)] * len(pts), 'high', 2.4)
    return h + s.a


def cloth_canvas(n=1024):
    """Warp faced twill: every upright yarn floats over three and dives under one, one step later than its neighbour."""
    N = 72; w = n / N; r = np.random.default_rng(60); y, x = np.mgrid[0:n, 0:n].astype(F)
    x = x + band(n, 60, 300, 61, .4) * w * .13 + band(n, 12, 30, 62) * w * .03; y = y + band(n, 60, 300, 63, .4) * w * .13 + band(n, 12, 30, 64) * w * .03
    def yarn(a, b, k):
        i = np.floor(a / w).astype(int); u = a / w - i - .5; fat = np.clip(1 + .085 * r.normal(size=N)[i % N] + .075 * band(n, 40, 200, 65 + k, .3, 5, np.pi / 2 * (1 - k)), .80, 1.22); u = u / (.555 * fat); return i, u, np.sqrt(np.clip(1 - u * u, 0, 1)), fat, r.random(N)[i % N]
    I, uw, cw, fw, sw = yarn(x, y, 0); J, uf, cf, ff, sf = yarn(y, x, 1); p, q = (y / w + I) % 4, (x / w + J) % 4; bow = lambda p, mid, half: np.sqrt(np.clip(1 - ((p - mid) / half) ** 2, 0, 1))
    up = bow(p, 2.5, 1.98 + .12 * sw); down = np.maximum(bow(q, .5, 1.02), bow(q, 4.5, 1.02))
    twist = lambda along, u, s: .5 + .5 * np.cos((along / w * .95 + u * .85 + s * 9) * 6.2832); a, b = band(n, 2.2, 6, 66, 0, 10, np.pi / 2 + .30), band(n, 2.2, 6, 67, 0, 10, .30)
    A = np.where(up * cw > 0, .16 + up * .66 + cw * .72 * fw + cw * (.15 * twist(y, uw, sw) + .055 * a), 0); B = np.where(down * cf > 0, .12 + down * .52 + cf * .62 * ff + cf * (.13 * twist(x, uf, sf) + .055 * b), 0)
    deep = .46 + .05 * band(n, 3, 9, 68); h = np.maximum(np.maximum(A, B), deep) * w * .44; h = fluff(h, n, 71, 380, 9, w * .085); worn = step(.3, 1.8, band(n, 120, 500, 72, .5)); top = np.percentile(h, 74); h = h - worn * .5 * np.maximum(h - top, 0)
    h = blur(h, .72); x, y = normal(h, .80); lo, hi = np.percentile(h, [1.5, 99.7]); save('cloth_canvas', x, y, np.clip((h - lo) / (hi - lo), 0, 1))


def cloth_plain(n=512):
    N = 48; over = lambda i, j: ((i + j) % 2).astype(F); h, w = weave(n, N, over, 80, False, .75, .8, .8, .06); h = fluff(h, n, 91, 80, 8, w * .10)
    h = blur(h, .62); x, y = normal(h, .92); h = calm(h - blur(h, 9), 0, 20, .8); lo, hi = np.percentile(h, [1, 99.7]); save('cloth_plain', x, y, np.clip((h - lo) / (hi - lo), 0, 1))


def cloth_knit(n=512):
    """Columns of small v shaped stitches."""
    W, C = 16, 22; w, c = n / W, n / C; y, x = np.mgrid[0:n, 0:n].astype(F); x = x + band(n, 40, 160, 95) * w * .035; y = y + band(n, 40, 160, 96) * w * .035; h = np.zeros((n, n), F); r = np.random.default_rng(97)
    hair = band(n, 2.4, 6, 98)
    i = np.floor(x / w); u = x / w - i - .5
    for side in (-1, 1):
        for d in (-1, 0, 1):
            v = y / c; j = np.floor(v) + d; t = (v - j + .55) / 2.1; ok = (t > 0) & (t < 1)                                    # t runs down one leg of the stitch
            mid = side * (.285 - .215 * step(.12, .95, t) + .03 * np.sin(t * 6.28)); q = (u - mid) / .215; rnd = np.sqrt(np.clip(1 - q * q, 0, 1)); st = at_grid(r, W, C, i, j)
            z = rnd * (.62 + .06 * st) * (np.maximum(np.sin(np.clip(t, 0, 1) * np.pi), 0) ** .55) + (1 - t) * .34 + rnd * (.05 * np.cos((t * 5.5 + q * .8 * side) * 6.2832) + .022 * hair); h = np.where(ok & (np.abs(q) < 1), np.maximum(h, z), h)
    h = blur(h * w * .40, .8); X, Y = normal(h, .85); lo, hi = np.percentile(h, [1, 99.5]); save('cloth_knit', X, Y, np.clip((h - lo) / (hi - lo), 0, 1))


_g = {}
def at_grid(r, W, C, i, j):
    k = (W, C); _g.setdefault(k, r.normal(size=(C, W))); return _g[k][(j.astype(int)) % C, (i.astype(int)) % W]


# ---------------------------------------------------------------- leather, steel
def cells(n, p, warp, seed):
    """Distance to the nearest and second nearest point, and a random number for each cell."""
    y, x = np.mgrid[0:n, 0:n].astype(F); q = np.stack([(x + warp[0]) % n, (y + warp[1]) % n], -1).reshape(-1, 2); d, i = cKDTree(p % n, boxsize=n).query(q, 2, workers=4)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), np.random.default_rng(seed).random(len(p))[i[:, 0]].reshape(n, n)


def scratches(s, g, count, length, width, depth, bend=.02, angle=None):
    n = s.n
    for _ in range(count):
        a = g.random() * np.pi if angle is None else angle + g.normal() * .3; l = length * np.exp(g.normal() * .7); k = max(2, int(l / 14)); p = g.random(2) * n; pts = [p]; b = g.normal() * bend
        for _ in range(k): a += b + g.normal() * bend * .5; pts.append(pts[-1] + l / k * np.array([np.cos(a), np.sin(a)]))
        t = np.linspace(0, 1, k + 1); w = width * g.uniform(.7, 1.4); d = depth * g.random() ** 1.6
        s.path(np.array(pts), [w] * (k + 1), list(-d * np.clip(np.sin(np.pi * np.clip(t, .04, .96)), .0, 1) ** .6 * (1 + .5 * g.normal(size=k + 1)).clip(.2, 1.6)), 'low', 2.6)


def leather(n=1024):
    """10 cm: a scan of old chair leather, rubbed flat in places and scratched."""
    B = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/brown_leather/brown_leather_'; g = np.random.default_rng(9); N, over = 2 * n, 320
    a, d = scan(B + 'nor_gl_4k.jpg')[:, :, :2] * 2 - 1, scan(B + 'disp_4k.jpg'); d = d[..., 0] if d.ndim == 3 else d
    t = np.concatenate([a, unit(d - blur(d, 60))[..., None] * .25], -1)[700:, 500:]; t = seamless(t, N, over); t = nd.gaussian_filter(t, (.8, .8, 0), mode='wrap').reshape(n, 2, n, 2, 3).mean((1, 3)); x, y, h = t[..., 0] - blur(t[..., 0], 45), t[..., 1] - blur(t[..., 1], 45), unit(t[..., 2])
    x, y = x * 1.5, y * 1.5; rub = step(.35, 2.3, .8 * band(n, 90, 420, 109, .4) + .45 * band(n, 12, 50, 110) + .65 * h); soft = lambda a, k: a + (blur(a, 1.6) * .75 - a) * k; x, y = soft(x, rub * .75), soft(y, rub * .75); h = h + rub * (.55 - h) * .45
    s = Sheet(n); scratches(s, g, 190, 105, 1.0, 1.5, .03); scratches(s, g, 22, 170, 1.5, 1.7, .035); q = scatter(n, 95, 112, 400)
    for X0, Y0 in q:                                                                                       # knocks: short bundles of scratches
        if g.random() < .35:
            a = g.random() * 3.14
            for _ in range(g.integers(4, 11)): p = np.array([X0, Y0]) + g.normal(size=2) * 11; l = g.uniform(10, 34); v = np.array([np.cos(a + g.normal() * .16), np.sin(a + g.normal() * .16)]) * l; s.line(p, p + v, 1.0, .7, -g.uniform(.4, 1.6), 2.6)
    fine = band(n, 3.4, 8, 113) * .07 * (1 - .5 * rub); X, Y = normal(blur(s.a, .7) + fine, .85); x, y = x + X, y + Y; l = np.maximum(1, np.hypot(x, y) / .93); save('leather', x / l, y / l, np.clip(.56 + .19 * h - .22 * np.clip(-s.a, 0, 1.4) , 0, 1))


def metal(n=1024):
    """8 cm of worn steel. Blue: polish."""
    g = np.random.default_rng(12); s = Sheet(n); scratches(s, g, 2300, 95, .80, .46, .012); fine = s.a; s = Sheet(n); scratches(s, g, 75, 210, 1.2, 1.5, .012); deep = s.a; s = Sheet(n, 0., (band(n, 18, 60, 118) * 3.4, band(n, 18, 60, 119) * 3.4))
    for x, y in scatter(n, 52, 120, 900):                                                                     # dents
        k = g.random(); r = 5 + 22 * g.random() ** 2.2; R = r * 2.6 + 8; K, X, Y = s.patch(x - R, y - R, x + R, y + R); a = g.random() * 3.14; u, v = (X - x) * np.cos(a) + (Y - y) * np.sin(a), -(X - x) * np.sin(a) + (Y - y) * np.cos(a); t = np.hypot(u / (1.2 + k * 1.4), v) / r; s.add(K, r * .026 * g.uniform(.3, 1) * (-np.exp(-t ** 2.4) + .12 * np.exp(-((t - 1.35) / .35) ** 2)))
    rust = step(.4, 1.9, band(n, 90, 380, 122, .4) + .4 * band(n, 14, 60, 128, .3)); pits = np.minimum(band(n, 3.6, 16, 121, .5) + 2.25 - 1.35 * rust, 0) * .34; h = fine + deep + s.a + pits + band(n, 70, 300, 123, .2) * .16 + band(n, 3.4, 9, 129) * .10 * rust
    h = blur(h, .6); x, y = normal(h, 2.5); dirt = step(-.5, 1.6, band(n, 90, 420, 124, .6) + .40 * band(n, 10, 50, 125, .4) + .8 * rust); wear = np.clip(-(fine + deep) * 1.3, 0, 1)
    save('metal', x, y, np.clip(.80 - .44 * dirt + .24 * wear + .07 * band(n, 20, 80, 126, .3) + 1.5 * pits + .035 * band(n, 3, 8, 127) + .15 * s.a, 0, 1))


# ---------------------------------------------------------------- grunge, strands
def grunge(n=1024):
    g = np.random.default_rng(14); soft = even(band(n, 5, 700, 130, 1.3)); s = Sheet(n, 0., (band(n, 26, 90, 131) * 1.7 + band(n, 7, 18, 132) * .35, band(n, 26, 90, 133) * 1.7 + band(n, 7, 18, 134) * .35))
    def blot(x, y, r, tall=1., ang=0., lift=1., tail=0.):                                                      # tail: thinner toward where it came from
        R = r * max(tall, 1) * 1.7 + 4; k, X, Y = s.patch(x - R, y - R, x + R, y + R); u, v = (X - x) * np.cos(ang) + (Y - y) * np.sin(ang), -(X - x) * np.sin(ang) + (Y - y) * np.cos(ang); u = u / tall
        t = np.hypot(u, v / np.clip(1 + tail * u / r, .25, 2)) / r; s.high(k, lift * np.clip(1.25 - t * .85, 0, 1) ** 1.15)
    for _ in range(13):                                                                                     # one blow throws drops along one way
        x, y = g.random(2) * n; way = g.random() * 6.28; power = g.uniform(.5, 1.25); lift = g.uniform(.62, 1); r0 = g.uniform(11, 30) * power; blot(x, y, r0, g.uniform(1.1, 1.7), way, lift)
        for _ in range(int(9 * power)): a = g.random() * 6.28; d = r0 * g.uniform(.45, 1.15); q = r0 * g.uniform(.18, .62); blot(x + np.cos(a) * d, y + np.sin(a) * d, q, g.uniform(1, 1.35), g.random() * 3, lift * g.uniform(.8, 1))
        for _ in range(int(150 * power)):
            a = way + g.normal() * .40; d = r0 * 1.2 + abs(g.normal()) * 150 * power + g.random() * 40; r = np.exp(g.normal(np.log(3.3), .60)) * (1 - min(d, 420) / 640); blot(x + np.cos(a) * d, y + np.sin(a) * d, max(1.3, r), 1 + g.random() ** 1.6 * 4.6, a, g.uniform(.40, 1), g.uniform(.2, .7))
    for x, y in scatter(n, 21, 135, 2500): blot(x, y, np.clip(np.exp(g.normal(np.log(2.0), .5)), 1.1, 8), 1 + g.random() * .4, g.random() * 3, g.uniform(.2, .8))
    spat = np.clip(blur(s.a, .8), 0, 1)
    crack = np.zeros((n, n), F)
    for near, w, k, seed, tries in ((88, 3.2, 1., 140, 3000), (36, 2.0, .78, 150, 12000), (15, 1.3, .50, 160, 40000)):                 # big cracks, then finer ones that branch off and end
        warp = [band(n, near * .8, near * 2.4, seed + i) * near * .055 + band(n, max(6, near * .14), max(14, near * .4), seed + 2 + i) * min(1.2, near * .035) for i in (0, 1)]; p = scatter(n, near, seed + 5, tries); a, b, r = cells(n, p, warp, seed + 6); wide = w * (.45 + 1.1 * even(band(n, near * .8, near * 3, seed + 7)))
        line = np.exp(-((b - a) / (wide * 1.5)) ** 1.05); some = 1 if k == 1 else step(.30, .85, even(band(n, near * 1.0, near * 4, seed + 8))); crack = np.maximum(crack, line * k * some)
    save('grunge', soft, spat, np.clip(blur(crack, .5), 0, 1), signed=False)


def strands(n=512, count=92):
    """Hair: strands run up the picture from the root (bottom row, v = 0), where they lie close, to the tips (top row), where they are thin and apart.
    A last layer lies under everything and does not count as hair in blue: grey and shape go on in the gaps, so nothing smears at an edge."""
    g = np.random.default_rng(16); v = np.arange(n) / n; xs = np.arange(n) + .5; prof, grey, cover = np.zeros((n, n), F), np.full((n, n), .5, F), np.zeros((n, n), F); clump = even(np.tile(band(n, 60, 260, 170, .2)[:1], (n, 1)))[0]
    for layer in (0, 1, 2):
        w = np.exp(g.normal(0, .36, count)); edge = np.concatenate([[0], np.cumsum(w)]) / w.sum() * n + g.random() * n; tone = g.random(count); under = layer == 2
        for i in range(count):
            sway = nd.gaussian_filter1d(g.normal(size=n), 80, mode='nearest'); sway = (sway - sway[0]) * 34; slow = unit(nd.gaussian_filter1d(g.normal(size=n), 60, mode='nearest')); c = (edge[i] + edge[i + 1]) / 2; half = (edge[i + 1] - edge[i]) / 2; end = 9 if under else (.70 + .46 * g.random() ** .7 - .10 * clump[int(c) % n]) - layer * .10
            for y in range(n):
                t = v[y]; thin = 1 if under else (1 - .50 * step(.15, 1.0, t)) * (1 - .55 * step(end - .22, end, t)); h = max(.75, half * 1.34 * thin); d = np.abs((xs - c - sway[y] * t * .5 + n / 2) % n - n / 2); q = d / h; k = np.where(q < 1)[0]
                if not len(k): continue
                alive = 1 - step(end - .05, end + .02, t); z = np.sqrt(1 - q[k] ** 2); lift = z * (.70 + .30 * tone[i]) * (1 - .30 * layer); better = lift * alive > prof[y, k]; j = k[better]; prof[y, j] = lift[better] * alive; grey[y, j] = np.clip(tone[i] * .92 + .04 + slow[y] * .07, 0, 1)
                if not under: cover[y, k] = np.maximum(cover[y, k], step(0, .55, z) * alive)
    gap = np.clip(np.maximum(cover, (1 - step(.05, .45, v))[:, None]), 0, 1); save('strands', blur1(grey)[::-1], blur1(prof)[::-1], blur1(gap)[::-1], signed=False)


def blur1(a): return nd.gaussian_filter(a, (.6, .5), mode=('nearest', 'wrap'))


ALL = dict(skin_face=skin_face, skin_body=skin_body, sweat=sweat, cloth_canvas=cloth_canvas, cloth_knit=cloth_knit, cloth_plain=cloth_plain, leather=leather, metal=metal, grunge=grunge, strands=strands)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or ALL:
        t = time.time(); ALL[name](); print(f'   {time.time() - t:.1f} s', flush=True)
