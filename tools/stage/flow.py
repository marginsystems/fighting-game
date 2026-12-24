"""Moving air for fire.py and dust.py: a box of air on a grid, worked out step by step, and the flip-book that comes out of it. Needs numpy, scipy and numba."""
import numpy as np
from numba import njit, prange
from scipy import fft, ndimage


@njit(parallel=True, fastmath=True, cache=True)
def carry(F, V, h, out, lo, hi, wall, fall):
    """Every value comes from where the flow brought it from. lo, hi: the smallest and largest of the eight corners there. wall: the box has a floor and a roof. fall: cells per second that it sinks through the air."""
    X, Y, Z, C = F.shape
    for i in prange(X):
        for j in range(Y):
            for k in range(Z):
                x, y, z = i - h * V[i, j, k, 0], j - h * (V[i, j, k, 1] - fall), k - h * V[i, j, k, 2]
                if wall: y = min(max(y, 0.), Y - 1.001)
                x0, y0, z0 = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); u, v, w = x - x0, y - y0, z - z0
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


class Flow:
    """size: metres (x, y, z). F: speed in cells per second (x, y, z), then the things the air carries. The box goes on at its sides. low: metres of it below y = 0. wall: with a floor and a roof, else it goes on there as well."""
    def __init__(self, size, cell, carried, low=.12, wall=False):
        self.dx = dx = cell; self.low, self.wall = low, wall; self.shape = shape = tuple(int(fft.next_fast_len(int(round(s / dx)), real=True)) for s in size); X, Y, Z = shape
        self.F = np.zeros(shape + (3 + carried,), np.float32); self.one, self.back, self.lo, self.hi, self.lo2, self.hi2 = (np.zeros_like(self.F) for _ in range(6)); self.W = np.zeros(shape + (4,), np.float32)
        k = [(np.fft.fftfreq(X) * 2 * np.pi).astype(np.float32), ((np.arange(Y) / Y if wall else np.fft.fftfreq(Y) * 2) * np.pi).astype(np.float32), (np.fft.rfftfreq(Z) * 2 * np.pi).astype(np.float32)]; self.k = [k[0][:, None, None], k[1][None, :, None], k[2][None, None, :]]; self.k2 = self.k[0] ** 2 + self.k[1] ** 2 + self.k[2] ** 2; self.k2[0, 0, 0] = 1
        x, y, z = [((np.arange(n) + .5) * dx).astype(np.float32) for n in shape]; self.x = (x - x[-1] / 2)[:, None, None]; self.y = (y - low)[None, :, None]; self.z = (z - z[-1] / 2)[None, None, :]

    def whirl(self, p): whirl(self.F, self.W, np.float32(p))

    def press(self, more=None):
        """Air cannot be squeezed: takes out what flows together or apart. more: how much air comes into being, per second."""
        F, k = self.F, self.k
        if self.wall:      # waves that stand between floor and roof: nothing flows through them
            there = lambda a, t: fft.rfftn(t(a, type=2, axis=1, workers=4), axes=(0, 2), workers=4); home = lambda a, t: t(fft.irfftn(a, s=(self.shape[0], self.shape[2]), axes=(0, 2), workers=4), type=2, axis=1, workers=4)
            u, w, s = there(F[..., 0], fft.dct), there(F[..., 2], fft.dct), there(F[..., 1], fft.dst); v = np.zeros_like(s); v[:, 1:] = s[:, :-1]; d = 1j * k[0] * u + k[1] * v + 1j * k[2] * w
            if more is not None: d -= there(more, fft.dct)
            d /= self.k2; s[:, :-1] = (v - k[1] * d)[:, 1:]; F[..., 0] = home(u + 1j * k[0] * d, fft.idct); F[..., 2] = home(w + 1j * k[2] * d, fft.idct); F[..., 1] = home(s, fft.idst); return
        V = [fft.rfftn(F[..., i], workers=4) for i in range(3)]; d = sum(a * b for a, b in zip(k, V))
        if more is not None: d = d + 1j * fft.rfftn(more, workers=4)
        d /= self.k2
        for i in range(3): F[..., i] = fft.irfftn(V[i] - k[i] * d, s=self.shape, workers=4)

    def move(self, h, fall=0.):
        """Carries everything along for h seconds. fall: metres per second that the carried things sink through the air. Returns the speeds it was carried with."""
        v = self.F[..., :3].copy()
        for part, sink in ([(slice(0, None), 0.)] if not fall else [(slice(0, 3), 0.), (slice(3, None), fall / self.dx)]):
            F, one, back, lo, hi, l2, h2 = (np.ascontiguousarray(a[..., part]) for a in (self.F, self.one, self.back, self.lo, self.hi, self.lo2, self.hi2)); carry(F, v, h, one, lo, hi, self.wall, sink); carry(one, v, -h, back, l2, h2, self.wall, sink); sharpen(F, one, back, lo, hi)
            if fall: self.F[..., part] = F
        return v

    def noise(self, g, size, slow, more=()):
        """Soft noise over the floor of the box that changes with time: (x, 256 moments, z, ...). size: metres (x, z), slow: moments"""
        X, _, Z = self.shape; a = ndimage.gaussian_filter(g.standard_normal((X, 256, Z, *more)).astype(np.float32), (size[0] / self.dx, slow, size[1] / self.dx) + (0,) * len(more), mode='wrap'); return a / a.std()

    def window(self, view, pic, low):
        """Cuts a picture of pic points out of a map (x, y). view: metres, low: metres of it below y = 0."""
        X = self.shape[0]; dx = self.dx; (w, ph), (pw, pt) = view, pic; ax = (np.arange(pw) + .5) / pw * w - w / 2; ay = (np.arange(pt) + .5) / pt * ph - low; at = np.stack(np.meshgrid((ax + (X - 1) * dx / 2) / dx, (ay + self.low) / dx - .5, indexing='ij'))
        return lambda m, b: ndimage.map_coordinates(ndimage.gaussian_filter(m, b), at, order=1).T[::-1]


def sheet(pics, cols, wide):
    """All pictures of a film side by side, cols in a row."""
    h, w = pics.shape[1:3]; n = -(-len(pics) // cols); s = np.empty((n * h, wide) + pics.shape[3:], np.float32); s[:] = pics[0, 0, 0]
    for i, p in enumerate(pics): s[i // cols * h:(i // cols + 1) * h, i % cols * w:(i % cols + 1) * w] = p
    return s


def small(moves, k=4):
    """The movement between two pictures at a k-th of the size, 0..1 around .5, and the largest one."""
    m = moves.reshape(len(moves), moves.shape[1] // k, k, moves.shape[2] // k, k, 2).mean((2, 4)); top = float(np.abs(m).max()); return m / top * .5 + .5, top
