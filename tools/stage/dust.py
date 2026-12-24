"""Works out two clouds of the stage with a small fluid simulation, drawn as a flip-book.
  python3 tools/stage/dust.py [out=public/stage/tex/dust.webp] [only=fall|steam] [cells=1.0] [look=folder] [kept=folder]     needs numpy, scipy, numba, pillow. A quarter of an hour on four cores; cells=.5 is a quick look
fall: dust from a beam after a slam. Grains fall by themselves, pull the air along and leave fine dust behind, which rolls up, spreads on the floor and thins out. Plays once.
steam: leaves a hot grate in gusts, rises, curls and is gone where it has mixed with dry air. Runs in a loop.
Every picture holds how thick the cloud is (as a square root), at half size how much light gets in from the side and from above, at quarter size how far it moves until the next picture. The numbers of the book stand in src/stage/dust.json, which this program writes and src/stage/air.js reads.
look= keeps the finished clouds, kept= writes the book from them again without working them out."""
import json, os, sys, time
import numpy as np
from numba import njit
from scipy import ndimage
from PIL import Image
from flow import Flow, sheet, small

ARG = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCALE = float(ARG.get('cells', 1)); of = lambda n, v: float(ARG.get(n, v))
# size and view in metres, cell in metres, fps: pictures per second, sub: steps per picture, see: how thick it looks, dark: how much of the light it swallows within deep metres, fine: the small curls
FALL = dict(size=(2.1, 4.3, .9), cell=.0110, frames=38, skip=3, top=.40, fps=12, sub=int(of('sub', 14)), beam=4.02, grains=300000, lumps=150, dry=of('dry', .4), drag=of('drag', .85), wild=of('wild', 3.5), shed=of('shed', 1.4), heavy=of('heavy', 8), sink=of('sink', .4), swirl=of('swirl', 4), view=(1.7, 3.5), pic=(208, 428), see=of('see', 5.), dark=of('dark', 3), deep=.45, fine=.10, seed=int(of('seed', 4)))
STEAM = dict(size=(2.0, 1.5, .5), cell=.0090, warm=2.0, frames=40, top=.5, blend=12, fps=14, sub=7, vent=(.62, .05), jet=of('jet', .9), gust=of('gust', .10), lift=of('lift', 3.0), dry=of('dry', .42), swirl=of('swirl', 2.2), view=(1.6, .975), pic=(256, 156), see=of('see', 4.), dark=of('dark', 2), deep=.25, fine=.06, seed=int(of('seed', 7)))
# x of the middle, half width, half depth, how much, first and last moment
SPOTS = [(-.36, .11, .05, .80, .00, .32), (-.04, .04, .03, .20, .26, .85), (.24, .15, .06, 1.1, .05, .44), (.56, .04, .03, .18, .30, .95)]


@njit(fastmath=True, cache=True)
def grains(P, Q, slow, born, F, dx, t, h, push, shed, dry, low):
    """One step of all grains. P: place in cells, Q: speed in cells per second, slow: their steady speed through still air (m/s). They pull the air (F 0..2) along and lose fine dust into it (F 3), most of it early: dry is the time (s) after which a third is left."""
    X, Y, Z = F.shape[:3]; g = 9.8 / dx
    for n in range(len(P)):
        if t < born[n] or P[n, 1] < low: continue
        x, y, z = P[n]; i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); u, v, w = x - i, y - j, z - k; j = min(max(j, 0), Y - 2); a = 0.; b = 0.; c = 0.
        for q in range(8):
            I, J, K = (i + (q & 1)) % X, j + (q >> 1 & 1), (k + (q >> 2)) % Z; W = (u if q & 1 else 1 - u) * (v if q >> 1 & 1 else 1 - v) * (w if q >> 2 else 1 - w); a += W * F[I, J, K, 0]; b += W * F[I, J, K, 1]; c += W * F[I, J, K, 2]
        T = slow[n] / 9.8; e = 1 - np.exp(-h / T); A, B, C = a - Q[n, 0], b - g * T - Q[n, 1], c - Q[n, 2]; o = np.sqrt(A * A + (b - Q[n, 1]) ** 2 + C * C) * dx; Q[n, 0] += A * e; Q[n, 1] += B * e; Q[n, 2] += C * e
        # what it does to the air happens anywhere on the way of this step, else fast grains leave a saw-tooth behind
        x0, y0, z0 = P[n]; r = (n * .61803 + t * 90.6) % 1. * h; x, y, z = x0 + Q[n, 0] * r, y0 + Q[n, 1] * r, z0 + Q[n, 2] * r; i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); u, v, w = x - i, y - j, z - k; j = min(max(j, 0), Y - 2); v = min(max(v, 0.), 1.)
        f = push * slow[n] ** 2; fa, fb, fc = -A * e * f, -(b - Q[n, 1]) * e * f, -C * e * f; s = shed * o * h * np.exp(-(t - born[n]) / dry)
        for q in range(8):
            I, J, K = (i + (q & 1)) % X, j + (q >> 1 & 1), (k + (q >> 2)) % Z; W = (u if q & 1 else 1 - u) * (v if q >> 1 & 1 else 1 - v) * (w if q >> 2 else 1 - w); F[I, J, K, 0] += W * fa; F[I, J, K, 1] += W * fb; F[I, J, K, 2] += W * fc; F[I, J, K, 3] += W * s
        P[n, 0] = x0 + Q[n, 0] * h; P[n, 1] = y0 + Q[n, 1] * h; P[n, 2] = z0 + Q[n, 2] * h


def near(a, axis, n):
    """How much dust lies between every point and the light, along one axis, no farther than n points."""
    a = np.swapaxes(a, 0, axis); c = np.concatenate([np.zeros_like(a[:1]), np.cumsum(np.concatenate([a, a[:n]] if axis == 0 else [a, np.zeros_like(a[:n])]), 0)]); return np.swapaxes(c[n + 1:n + 1 + len(a)] - c[1:1 + len(a)], 0, axis)


def shine(t): return .62 * np.exp(-t) + .38 * np.exp(-.22 * t)      # light gets deeper into a cloud than one straight ray


class Camera:
    """Takes the pictures of a film from the front: how thick the cloud is, how much light from the right, from the left and from above gets through it to the eye, and how far it moves."""
    def __init__(self, A, o): self.A, self.o = A, o; self.cut = A.window(o['view'], o['pic'], 0.); self.n, self.fine = int(round(o['deep'] / A.dx)), int(round(o['fine'] / A.dx)); self.pics, self.lights, self.moves = [], [], []
    def shot(self, d, v):
        o, dx, cut, n = self.o, self.A.dx, self.cut, self.n; thick = d * dx * o['see']; part = np.exp(-(np.flip(np.cumsum(np.flip(thick, 2), 2), 2) - thick * .5)) * (1 - np.exp(-thick)); img = part.sum(2); q = o['view'][0] / o['pic'][0] / dx * .4; m = max(img.max(), .05) * 1e-3
        self.pics.append(cut(img, q)); light = lambda a, k: .45 * shine(near(a, k, n) * o['dark']) + .55 * shine(near(a, k, self.fine) * o['dark'] * 4); self.lights.append(np.stack([cut((part * l).sum(2), q) / (cut(img, q) + m) for l in (light(thick, 0), light(thick[::-1], 0)[::-1], light(thick, 1))], -1))      # the whole cloud throws a shadow, and every curl a small one
        q = .03 / dx; self.moves.append(np.stack([cut((part * v[..., i]).sum(2), q) / (cut(img, q) + m) * dx / o['fps'] / k for i, k in enumerate(o['view'])], -1))
    def film(self): return tuple(np.array(a, np.float32) for a in (self.pics, self.lights, self.moves))


def fall(o):
    A = Flow(o['size'], o['cell'] / SCALE, 1, low=0., wall=True); F, dx, (X, Y, Z) = A.F, A.dx, A.shape; g = np.random.default_rng(o['seed']); t0 = time.time(); h = 1 / (o['fps'] * o['sub']); eye = Camera(A, o); wear = np.ones(Y, np.float32); wear[:2] = .90; wear[2:4] = .97
    # the grains lie on the beam in patches. Small lumps leave together
    N = int(o['grains'] * SCALE ** 2); M = o['lumps']; much = np.array([s[3] for s in SPOTS]); at = g.choice(len(SPOTS), M, p=much / much.sum()); spot = np.array(SPOTS)[at]; size = g.pareto(1.6, M) + .25; lump = g.choice(M, N, p=size / size.sum()); L = g.standard_normal((M, 4)); wide = .018 + .030 * np.sqrt(size / size.max())
    mx = spot[:, 0] + spot[:, 1] * g.uniform(-1, 1, M); mz = spot[:, 2] * g.uniform(-1, 1, M); when = spot[:, 4] + (spot[:, 5] - spot[:, 4]) * g.uniform(size=M) ** 1.4; fast = np.exp(g.normal(np.log(2.1), .32, M)); e = g.standard_normal((N, 5))
    px = mx[lump] + wide[lump] * e[:, 0]; pz = mz[lump] + wide[lump] * e[:, 1]; born = when[lump] + .05 * np.abs(e[:, 2]); slow = np.clip(fast[lump] * np.exp(.28 * e[:, 3]), .5, 5.5)
    P = np.stack([(px + X * dx / 2) / dx - .5, (o['beam'] + .06 * g.uniform(size=N)) / dx - .5, (pz + Z * dx / 2) / dx - .5], 1).astype(np.float64); Q = np.stack([.14 * L[lump, 2] + .05 * e[:, 4], -.3 * g.uniform(size=N), .08 * L[lump, 3] + .04 * g.standard_normal(N)], 1).astype(np.float64) / dx
    # small gusts that stand in the room and shake what falls through them
    stir = np.stack([ndimage.gaussian_filter(g.standard_normal(A.shape).astype(np.float32), .035 / dx, mode='wrap') for _ in range(3)], -1); stir *= o['wild'] * h / dx / stir.std()
    push, shed = o['drag'] * .0234 / dx ** 3 / N, o['shed'] * .0675 / dx ** 3 / N      # the same dust however many grains and cells there are
    for n in range(o['frames'] * o['sub']):
        t = n * h; grains(P, Q, slow, born, F, dx, t, h, push, shed, o['dry'], .5); d = F[..., 3]; A.whirl(h * o['swirl']); F[..., :3] += stir * np.minimum(d * 2, 1)[..., None]; F[..., 1] -= h * o['heavy'] / dx * d; F[..., 0] *= wear[None, :, None]; F[..., 2] *= wear[None, :, None]; A.press(); v = A.move(h, o['sink'])
        if (n + 1) % o['sub'] == 0: eye.shot(F[..., 3], v)
        if n % 40 == 0: print(f'  {n}/{o["frames"] * o["sub"]} {A.shape} {time.time() - t0:.0f} s, air {-F[..., 1].min() * dx:.1f} m/s, grains {-np.quantile(Q[:, 1], .1) * dx:.1f} m/s, lowest {(np.nonzero((F[..., 3] > .05).any((0, 2)))[0].min(initial=9999)) * dx:.2f} m, thickest {F[..., 3].max():.2f}, on the floor {(P[:, 1] < 1).mean():.2f}', flush=True)
    return eye.film()


def steam(o):
    """Steam from the slots of a hot grate, in a loop: it shoots out in gusts, rises, curls and is gone where it has mixed with dry air."""
    A = Flow(o['size'], o['cell'] / SCALE, 1, low=.10); F, dx = A.F, A.dx; g = np.random.default_rng(o['seed']); t0 = time.time(); h = 1 / (o['fps'] * o['sub']); eye = Camera(A, o); y, top = A.y, o['size'][1] - .10
    fine, beds, gust = A.noise(g, (.045, .045), 6), A.noise(g, (.11, .3), 11), A.noise(g, (.12, .12), 8, (2,)); slot = np.clip((1 - np.maximum(np.abs(A.x) / o['vent'][0], np.abs(A.z) / o['vent'][1])) * 4, 0, 1) * np.exp(-(y / .022) ** 2); roof = np.clip((y - (top - .40)) / .25, 0, 1); floor = np.clip((-.03 - y) / .03, 0, 1); calm = np.exp(-(roof + floor) * 40 * h).astype(np.float32); warm = int(o['warm'] / h)
    for n in range(warm + (o['frames'] + o['blend']) * o['sub']):
        u = n * h * 26 % 256; a = int(u); f = u - a; now = lambda m: m[:, a] * (1 - f) + m[:, (a + 1) % 256] * f; puff = np.clip(.30 + .55 * now(beds), 0, 1)[:, None, :]; wind = now(gust)[:, None, :, :]; s = np.clip(slot * puff * (.85 + .35 * now(fine)[:, None, :]), 0, 1)
        d = F[..., 3]; np.maximum(d, s, out=d); F[..., 1] += s * np.maximum(o['jet'] / dx - F[..., 1], 0) * .5; F[..., 0] += s * wind[..., 0] * o['gust'] / dx; F[..., 2] += s * wind[..., 1] * o['gust'] / dx; d -= h * o['dry'] * d / (d + .12); np.clip(d, 0, 1, out=d)
        A.whirl(h * o['swirl']); F[..., 1] += h * o['lift'] / dx * d; F[..., :3] *= calm[..., None]; A.press(); F[..., 1] -= F[..., 1][:, -3:, :].mean() * .5; v = A.move(h); F[..., 3:] *= (1 - roof)[..., None]
        if n >= warm and (n - warm) % o['sub'] == 0: eye.shot(np.clip(F[..., 3] - .03, 0, 1), v)
        if n % 60 == 0: print(f'  steam {n} {A.shape} {time.time() - t0:.0f} s, fastest {F[..., 1].max() * dx:.1f} m/s, tallest {(np.nonzero((F[..., 3] > .06).any((0, 2)))[0].max(initial=0)) * dx - .10:.2f} m', flush=True)
    book = eye.film(); N, M = o['frames'], o['blend']
    for a in book:
        for i in range(M): f = (i + .5) / M; f = f * f * (3 - 2 * f); a[i] = a[i] * f + a[N + i] * (1 - f)      # the end runs over into the start
    return tuple(a[:N] for a in book)


def look(name, pics, lights, folder, n=11):
    """The film over a dark hall, lit from above and from the right behind it, to judge it by eye."""
    os.makedirs(folder, exist_ok=True); back = np.array([.030, .029, .028]); c = np.array([1., .97, .92]) * .22 * lights[..., 2:3] + np.array([1., .62, .32]) * .20 * lights[..., 0:1] + .035; p = pics[..., None] * .8
    c = back * (1 - p) + c * p; c = c * 2.2; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = (np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8); rows = [np.hstack(c[i:i + n]) for i in range(len(c) % n, len(c) - n + 1, n)]; Image.fromarray(np.vstack(rows)).save(os.path.join(folder, name + '.png'))


def pages(film, wide):
    """Everything about one film as grey pictures: how thick (as a square root), light (from the side | from above) and movement (right | up)."""
    pics, lights, moves = film; h, w = pics.shape[1:]; k = 2; L = lights[:, :h // k * k, :w // k * k].reshape(len(pics), h // k, k, w // k, k, 3); W = pics[:, :h // k * k, :w // k * k].reshape(len(pics), h // k, k, w // k, k, 1) + 1e-4; L = (L * W).sum((2, 4)) / W.sum((2, 4)); m, top = small(moves, 4)
    side, up = np.clip((L[..., 0] - L[..., 1]) * .5 + .5, 0, 1), np.clip(L[..., 2], 0, 1); two = lambda a, b: np.stack([a, b], 1).reshape(-1, *a.shape[1:]); even = lambda n: wide // n // 2 * 2
    return [(np.clip(pics, 0, 1) ** .5, wide // w), (two(side, up), even(w // k)), (two(m[..., 0], m[..., 1]), even(m.shape[2]))], top


if __name__ == '__main__':
    films, FILMS, WIDTH = {}, {'fall': (fall, FALL), 'steam': (steam, STEAM)}, 2048
    for name in ARG.get('only', 'fall,steam').split(','):
        work, o = FILMS[name]; kept = os.path.join(ARG.get('kept', ''), name + '.npz')
        if 'kept' in ARG and os.path.exists(kept): a = np.load(kept); pics, lights, moves = (a[k].astype(np.float32) for k in ('pics', 'lights', 'moves'))      # worked out before
        else: pics, lights, moves = work(o)
        print(f'{name}: thickest {pics.max():.2f}, mean {pics.mean():.3f}, light {lights.mean((0, 1, 2))}, largest movement {np.abs(moves).max():.3f}')
        if 'look' in ARG: look(name, pics, lights, ARG['look'], {'fall': 11, 'steam': 8}[name]); np.savez_compressed(os.path.join(ARG['look'], name + '.npz'), pics=pics.astype(np.float16), lights=lights.astype(np.float16), moves=moves)
        cut = slice(o.get('skip', 0), None); films[name] = tuple(a[cut] / (float(o.get('top', 1)) if i == 0 else 1) for i, a in enumerate((pics, lights, moves)))
    if len(films) < len(FILMS): sys.exit()
    # the light from left and right together follows the light from above: mid = base[0] + base[1] * above
    W = np.concatenate([f[0].ravel() for f in films.values()]); X = np.concatenate([f[1][..., 2].ravel() for f in films.values()]); Y = np.concatenate([(f[1][..., 0] + f[1][..., 1]).ravel() / 2 for f in films.values()]); mx, my = np.average(X, weights=W), np.average(Y, weights=W); b1 = np.average((X - mx) * (Y - my), weights=W) / np.average((X - mx) ** 2, weights=W); b0 = my - b1 * mx; print(f'light from the sides: {b0:.3f} + {b1:.3f} above, wrong by {np.sqrt(np.average((b0 + b1 * X - Y) ** 2, weights=W)):.3f}')
    rows, y, book = [], 0, {'about': 'Written by tools/stage/dust.py. Places in the flip-book public/stage/tex/dust.webp in pixels. pic, light, move: width and height of a picture, first row, pictures in a row. light holds two pictures for each moment (from the side: right minus left around .5, from above), move as well (right, up). view: metres wide and high, largest movement, number of pictures. fps: pictures per second. base: the light from left and right together, from the light from above', 'size': [WIDTH, 0], 'base': [round(float(b0), 3), round(float(b1), 3)]}
    for name, film in films.items():
        o = FILMS[name][1]; part, top = pages(film, WIDTH); book[name] = {'view': [*o['view'], round(top, 4), len(film[0])], 'fps': o['fps']}
        for key, (p, cols) in zip(('pic', 'light', 'move'), part): a = sheet(p, cols, WIDTH); book[name][key] = [p.shape[2], p.shape[1], y, cols]; rows.append(a); y += len(a)
    book['size'][1] = y; out = ARG.get('out', os.path.join(ROOT, 'public', 'stage', 'tex', 'dust.webp')); img = Image.fromarray((np.vstack(rows) * 255 + .5).astype(np.uint8)); img.convert('RGB').save(out, quality=int(ARG.get('quality', 82)), method=6); json.dump(book, open(os.path.join(ROOT, 'src', 'stage', 'dust.json'), 'w'), indent=1); print(f'{out} {img.size} {os.path.getsize(out)} bytes')
