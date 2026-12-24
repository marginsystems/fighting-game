"""Works out the flames of the stage: a small fluid simulation of burning gas, drawn as a flip-book that runs in a loop.
  python3 tools/stage/fire.py [out=public/stage/tex/fire.webp] [only=wide,tongue] [cells=1.0] [look=folder]     needs numpy, scipy, numba, pillow. Ten minutes on four cores; cells=.5 is a quick look
Two fires: wide (a bed of burning gas, 1.1 m across, in a picture of 1.5 m) and tongue (one flame over a vent). The numbers of the book stand in src/stage/fire.json, which this program writes and src/stage/fire.js reads.
The picture is grey: how bright the fire is, stored as a square root. Under the pictures of a fire stand small ones that say how far the fire moves until the next picture, to the right and up, so that slow motion stays smooth."""
import json, os, sys, time
import numpy as np
from numba import njit, prange
from scipy import fft, ndimage
from PIL import Image

ARG = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCALE = float(ARG.get('cells', 1)); FPS, FRAMES, BLEND, SUB = 24, int(ARG.get('frames', 54)), 14, 5
# size in metres (x, y, z), cell in metres, seconds before the first picture, half width and depth of the vent, speed of the gas, seconds that it burns, how much the air moves it, small whirls, picture in metres and pixels, pictures in a row (fire, movement)
FIRES = {
    'wide':   dict(size=(2.10, 2.30, .72), cell=.0094, warm=1.8, vent=(.56, .13), gas=.50, burn=.56, gust=.10, swirl=6., view=(1.50, 1.50), pic=(208, 208), cols=(9, 19), seed=5),
    'tongue': dict(size=(.72, 1.44, .48), cell=.0060, warm=1.4, vent=(.045, .045), gas=.75, burn=.40, gust=.035, swirl=.8, view=(.44, .806), pic=(96, 176), cols=(21, 42), seed=11),
}
LIFT, COOL, WIDTH, LOW = 11.5, 1.5, 2048, .035      # LOW: metres of picture under the vent


@njit(parallel=True, fastmath=True, cache=True)
def carry(F, V, h, out, lo, hi):
    """Every value comes from where the flow brought it from. lo, hi: the smallest and largest of the eight corners there."""
    X, Y, Z, C = F.shape
    for i in prange(X):
        for j in range(Y):
            for k in range(Z):
                x, y, z = i - h * V[i, j, k, 0], j - h * V[i, j, k, 1], k - h * V[i, j, k, 2]; x0, y0, z0 = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); u, v, w = x - x0, y - y0, z - z0
                x0 %= X; y0 %= Y; z0 %= Z; x1, y1, z1 = (x0 + 1) % X, (y0 + 1) % Y, (z0 + 1) % Z
                for q in range(C):
                    a, b, c, d = F[x0, y0, z0, q], F[x1, y0, z0, q], F[x0, y1, z0, q], F[x1, y1, z0, q]; e, f, g, l = F[x0, y0, z1, q], F[x1, y0, z1, q], F[x0, y1, z1, q], F[x1, y1, z1, q]
                    out[i, j, k, q] = ((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v) * (1 - w) + ((e * (1 - u) + f * u) * (1 - v) + (g * (1 - u) + l * u) * v) * w
                    lo[i, j, k, q] = min(a, b, c, d, e, f, g, l); hi[i, j, k, q] = max(a, b, c, d, e, f, g, l)


@njit(parallel=True, fastmath=True, cache=True)
def sharpen(F, one, back, lo, hi):
    X, Y, Z, C = F.shape
    for i in prange(X):
        for j in range(Y):
            for k in range(Z):
                for q in range(C): F[i, j, k, q] = min(max(one[i, j, k, q] + .5 * (F[i, j, k, q] - back[i, j, k, q]), lo[i, j, k, q]), hi[i, j, k, q])


@njit(parallel=True, fastmath=True, cache=True)
def whirl(F, W, p):
    """Gives small whirls back what the grid eats."""
    X, Y, Z = W.shape[:3]
    for i in prange(X):
        a, b = (i + 1) % X, (i - 1) % X
        for j in range(Y):
            c, d = (j + 1) % Y, (j - 1) % Y
            for k in range(Z):
                e, f = (k + 1) % Z, (k - 1) % Z; x = .5 * ((F[i, c, k, 2] - F[i, d, k, 2]) - (F[i, j, e, 1] - F[i, j, f, 1])); y = .5 * ((F[i, j, e, 0] - F[i, j, f, 0]) - (F[a, j, k, 2] - F[b, j, k, 2])); z = .5 * ((F[a, j, k, 1] - F[b, j, k, 1]) - (F[i, c, k, 0] - F[i, d, k, 0]))
                W[i, j, k, 0] = x; W[i, j, k, 1] = y; W[i, j, k, 2] = z; W[i, j, k, 3] = np.sqrt(x * x + y * y + z * z)
    for i in prange(X):
        a, b = (i + 1) % X, (i - 1) % X
        for j in range(Y):
            c, d = (j + 1) % Y, (j - 1) % Y
            for k in range(Z):
                e, f = (k + 1) % Z, (k - 1) % Z; x = W[a, j, k, 3] - W[b, j, k, 3]; y = W[i, c, k, 3] - W[i, d, k, 3]; z = W[i, j, e, 3] - W[i, j, f, 3]; l = 1. / (np.sqrt(x * x + y * y + z * z) + 1e-5); x *= l; y *= l; z *= l
                F[i, j, k, 0] += p * (y * W[i, j, k, 2] - z * W[i, j, k, 1]); F[i, j, k, 1] += p * (z * W[i, j, k, 0] - x * W[i, j, k, 2]); F[i, j, k, 2] += p * (x * W[i, j, k, 1] - y * W[i, j, k, 0])


def run(name, o):
    """Burns one fire and returns its pictures and how far they move."""
    dx = o['cell'] / SCALE; shape = tuple(int(fft.next_fast_len(int(round(s / dx)), real=True)) for s in o['size']); X, Y, Z = shape; g = np.random.default_rng(o['seed']); t0 = time.time()
    F = np.zeros(shape + (5,), np.float32); one, back, lo, hi = (np.zeros_like(F) for _ in range(4)); spare = np.zeros_like(F), np.zeros_like(F); W = np.zeros(shape + (4,), np.float32)      # F: speed x, y, z in cells per second, gas that still burns (1 at the vent, 0 burnt out), heat
    k = [(np.fft.fftfreq(n) * 2 * np.pi).astype(np.float32) for n in (X, Y)] + [(np.fft.rfftfreq(Z) * 2 * np.pi).astype(np.float32)]; k = [k[0][:, None, None], k[1][None, :, None], k[2][None, None, :]]; k2 = k[0] ** 2 + k[1] ** 2 + k[2] ** 2; k2[0, 0, 0] = 1
    x, y, z = [((np.arange(n) + .5) * dx).astype(np.float32) for n in shape]; x = (x - x[-1] / 2)[:, None, None]; y = (y - .12)[None, :, None]; z = (z - z[-1] / 2)[None, None, :]; vx, vz = o['vent']
    wild = ndimage.gaussian_filter(g.standard_normal((X, 256, Z)).astype(np.float32), (.035 / dx, 5, .035 / dx), mode='wrap'); wild /= wild.std(); beds = ndimage.gaussian_filter(g.standard_normal((X, 256, Z)).astype(np.float32), (.10 / dx, 9, .2 / dx), mode='wrap'); beds /= beds.std(); gust = ndimage.gaussian_filter(g.standard_normal((X, 256, Z, 2)).astype(np.float32), (.09 / dx, 7, .09 / dx, 0), mode='wrap'); gust /= gust.std()
    edge = np.clip((1 - np.maximum(np.abs(x) / vx, np.abs(z) / vz)) * 5, 0, 1) if vx > .2 else np.clip((1 - np.hypot(x / vx, z / vz)) * 3, 0, 1); bed = edge * np.exp(-(y / .022) ** 2); roof = np.clip((y - (o['size'][1] - .42)) / .22, 0, 1); floor = np.clip((-.03 - y) / .03, 0, 1); calm = np.exp(-(roof + floor) * 40 / (FPS * SUB)).astype(np.float32)
    h = 1 / (FPS * SUB); warm = int(o['warm'] * FPS * SUB); total = warm + (FRAMES + BLEND) * SUB; pics, moves = [], []; w, ph = o['view']; pw, pt = o['pic']
    for n in range(total):
        t = n * h * 34 % 256; a = int(t); f = t - a; noise = (wild[:, a] * (1 - f) + wild[:, (a + 1) % 256] * f)[:, None, :]; patch = (beds[:, a] * (1 - f) + beds[:, (a + 1) % 256] * f)[:, None, :]; wind = (gust[:, a] * (1 - f) + gust[:, (a + 1) % 256] * f)[:, None, :, :]
        s = np.clip(bed * (.85 + .60 * noise + .45 * patch), 0, 1); F[..., 3] = np.maximum(F[..., 3], s); F[..., 4] = np.maximum(F[..., 4], s * .55); F[..., 1] += s * np.maximum(o['gas'] / dx - F[..., 1], 0) * .5; F[..., 0] += s * wind[..., 0] * o['gust'] / dx; F[..., 2] += s * wind[..., 1] * o['gust'] * .6 / dx
        # burning: gas is used up, faster where it is already mixed with air; it heats, and heat fades faster the hotter it is
        q = F[..., 3]; rate = h / o['burn'] * (.55 + 1.5 * (1 - q)); burnt = np.minimum(q, rate); q -= burnt; T = F[..., 4]; T += burnt * 2.6 * (T < 1.15); T -= h * COOL * T * (.35 + T ** 2); np.clip(T, 0, 1.3, out=T)
        whirl(F, W, np.float32(h * o['swirl'])); F[..., 1] += h * LIFT / dx * T; F[..., :3] *= calm[..., None]
        V = [fft.rfftn(F[..., i], workers=4) for i in range(3)]; d = sum(a_ * b_ for a_, b_ in zip(k, V)) + 1j * fft.rfftn(burnt * 1.1 / h, workers=4); d /= k2
        for i in range(3): F[..., i] = fft.irfftn(V[i] - k[i] * d, s=shape, workers=4)
        F[..., 1] -= F[..., 1][:, -3:, :].mean() * .5
        v = F[..., :3].copy(); carry(F, v, h, one, lo, hi); carry(one, v, -h, back, spare[0], spare[1]); sharpen(F, one, back, lo, hi); F[..., 3:] *= (1 - roof)[..., None]
        if n >= warm and (n - warm) % SUB == 0:
            q, T = F[..., 3], F[..., 4]; soot = np.clip(q / .10, 0, 1) * np.clip((1.02 - q) / .22, 0, 1); glow = np.clip(q / .06, 0, 1) * (.12 + np.exp(-q / .16)) * np.clip(T, 0, 1.25) ** 3 * np.clip((1.02 - q) / .3, 0, 1)      # gas shines where it is nearly burnt out: thin skins with a darker inside
            thick = soot * dx * 3.5; part = np.exp(-(np.flip(np.cumsum(np.flip(thick, 2), 2), 2) - thick * .5)) * glow * dx; img = part.sum(2); ax = (np.arange(pw) + .5) / pw * w - w / 2; ay = (np.arange(pt) + .5) / pt * ph - LOW
            ix = (ax + (X - 1) * dx / 2) / dx; iy = (ay + .12) / dx - .5; at = np.stack(np.meshgrid(ix, iy, indexing='ij')); cut = lambda m, b: ndimage.map_coordinates(ndimage.gaussian_filter(m, b), at, order=1).T[::-1]
            pics.append(cut(img, w / pw / dx * .40)); q = .03 / dx; m = [cut((part * v[..., i]).sum(2), q) / (cut(img, q) + img.max() * 1e-4) * dx / FPS for i in (0, 1)]; moves.append(np.stack([m[0] / w, m[1] / ph], -1))
        if n % 60 == 0: print(f'  {name} {n}/{total} {shape} {time.time() - t0:.0f} s, fastest {np.abs(F[..., 1]).max() * dx:.1f} m/s, tallest {(np.nonzero((F[..., 3] > .1).any((0, 2)))[0].max(initial=0)) * dx - .12:.2f} m', flush=True)
    pics, moves = np.array(pics), np.array(moves)
    for i in range(BLEND): f = (i + .5) / BLEND; f = f * f * (3 - 2 * f); pics[i] = pics[i] * f + pics[FRAMES + i] * (1 - f); moves[i] = moves[i] * f + moves[FRAMES + i] * (1 - f)      # the end runs over into the start
    return pics[:FRAMES], moves[:FRAMES]


def look(name, pics, folder):
    """A sheet of the loop in the colours of the game, to judge it by eye."""
    os.makedirs(folder, exist_ok=True); p = np.clip(pics, 0, 1) ** .5; t = p * 1.05; r = 4.6 * t ** 2.4; c = np.stack([r, np.minimum(2.2 * t ** 3.6 + 1.35 * t ** 9, r * .96), np.minimum(.3 * t ** 5 + 1.75 * t ** 10, r * .9)], -1) + .012; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = (np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
    n = 8; rows = [np.hstack(c[i:i + n]) for i in range(0, len(c) - n + 1, n)]; Image.fromarray(np.vstack(rows)).save(os.path.join(folder, name + '.png'))


if __name__ == '__main__':
    done, out = {}, ARG.get('out', os.path.join(ROOT, 'public', 'stage', 'tex', 'fire.webp'))
    for name in ARG.get('only', 'wide,tongue').split(','):
        pics, moves = run(name, FIRES[name]); pics = np.clip(pics / (np.quantile(pics.max((1, 2)), .5) * .9), 0, 1); step = np.abs(np.diff(np.concatenate([pics, pics[:1]]), axis=0)).mean((1, 2)); print(f'{name}: mean {pics.mean():.3f}, steps between pictures {step[:-1].min():.4f} to {step[:-1].max():.4f}, last to first {step[-1]:.4f}, largest move {np.abs(moves).max((0, 1, 2)).round(3)}'); done[name] = pics, moves
        if 'look' in ARG: look(name, pics, ARG['look'])
    if len(done) < len(FIRES): sys.exit()
    # all pictures of a fire, then its small pictures of the movement (right | up)
    rows, book, y = [], {'about': 'Written by tools/stage/fire.py. Places in the flip-book public/stage/tex/fire.webp in pixels: at, pic and cols of the pictures, then of the pictures of the movement. view: size in metres. low: metres of picture under the vent. move: the largest movement, as a share of the picture', 'fps': FPS, 'frames': FRAMES, 'size': [WIDTH, 0], 'low': LOW}, 0
    def sheet(pics, cols):
        h, w = pics.shape[1:]; n = -(-len(pics) // cols); s = np.full((n * h, WIDTH), pics[0, 0, 0], np.float32)
        for i, p in enumerate(pics): s[i // cols * h:(i // cols + 1) * h, i % cols * w:(i % cols + 1) * w] = p
        return s
    for name, (pics, moves) in done.items():
        o = FIRES[name]; k = 4; m = moves.reshape(len(moves), moves.shape[1] // k, k, moves.shape[2] // k, k, 2).mean((2, 4)); top = float(np.abs(m).max()); m = np.concatenate([m[..., 0], m[..., 1]], 2) / top * .5 + .5; a, b = sheet(pics ** .5, o['cols'][0]), sheet(m, o['cols'][1])
        book[name] = {'at': y, 'pic': list(o['pic']), 'cols': o['cols'][0], 'view': list(o['view']), 'moveAt': y + len(a), 'movePic': [o['pic'][0] // k, o['pic'][1] // k], 'moveCols': o['cols'][1], 'move': round(top, 4)}; rows += [a, b]; y += len(a) + len(b)
    book['size'][1] = y; img = Image.fromarray((np.vstack(rows) * 255 + .5).astype(np.uint8)); img.convert('RGB').save(out, quality=int(ARG.get('quality', 84)), method=6); json.dump(book, open(os.path.join(ROOT, 'src', 'stage', 'fire.json'), 'w'), indent=1); print(out, img.size, os.path.getsize(out))
