"""Sable's boots: light fight boots, a wrestling boot crossed with a soft combat boot. Black and petrol leather over a thin rubber sole, laced in front.
Makes the pieces `boots` (material leather_boots, both feet) and `soles` (material leather_soles: rubber, which has no grain of leather. It lies in the pictures of the boots) and cover_boots.npy, the faces of the body the boots hide.
The first half of the file (shapes, flat patterns, painting, occlusion) is used by guards.py too."""

import hashlib, inspect, os, sys
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, distance_transform_edt, map_coordinates
from scipy.spatial import cKDTree
import common as C
from common import F32, smooth, noise, cells, hexa, linear
from pack import fine

unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-20)
lin = lambda s: linear(hexa(s))


def mix(a, b, t):
    """from a to b by t, for colours (3 numbers) and plain pictures"""
    c = np.shape(a)[-1:] == (3,) or np.shape(b)[-1:] == (3,)
    return a + (b - a) * (t[..., None] if c and np.ndim(t) else t)


# ---- flat patterns
def flatten(v, f, uv, rounds=30):
    """lays a patch flat in metres with as little stretch as possible (as rigid as possible, Liu et al. 2008), beginning with uv"""
    import scipy.sparse as sp
    from scipy.sparse.linalg import factorized

    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    l = np.linalg.norm(b - a, axis=1)
    x = unit(b - a)
    y = unit((c - a) - x * ((c - a) * x).sum(1, keepdims=True))
    z = np.zeros(len(f))
    X = np.stack([np.stack([z, z], 1), np.stack([l, z], 1), np.stack([((c - a) * x).sum(1), ((c - a) * y).sum(1)], 1)], 1)
    e = X[:, [1, 2, 0]] - X[:, [2, 0, 1]]
    area = np.abs(X[:, 1, 0] * X[:, 2, 1]) + 1e-12
    cot = np.stack([-(e[:, (i + 1) % 3] * e[:, (i + 2) % 3]).sum(1) / area for i in range(3)], 1)
    cot = np.clip(cot, 0.02, 20)
    n = len(v)
    i, j = np.concatenate([f[:, [1, 2, 0]].ravel(), f[:, [2, 0, 1]].ravel()]), np.concatenate([f[:, [2, 0, 1]].ravel(), f[:, [1, 2, 0]].ravel()])
    w = np.concatenate([cot.ravel(), cot.ravel()])
    A = sp.csr_matrix((w, (i, j)), (n, n))
    L = sp.diags(np.asarray(A.sum(1)).ravel()) - A + sp.identity(n) * 1e-7
    solve = factorized(L.tocsc())
    u = np.asarray(uv, float).copy()
    g1, g2 = u[f[:, 1]] - u[f[:, 0]], u[f[:, 2]] - u[f[:, 0]]
    s = np.sign((g1[:, 0] * g2[:, 1] - g1[:, 1] * g2[:, 0]).sum())
    X = X * [1, s]
    e = X[:, [1, 2, 0]] - X[:, [2, 0, 1]]
    for _ in range(rounds):
        d = u[f][:, [1, 2, 0]] - u[f][:, [2, 0, 1]]
        S = np.einsum('mi,mia,mib->mab', cot, d, e)
        U, _, V = np.linalg.svd(S)
        D = np.ones((len(f), 2))
        D[:, 1] = np.sign(np.linalg.det(U @ V))
        R = (U * D[:, None]) @ V
        g = np.einsum('mab,mib->mia', R, e) * cot[..., None]
        r = np.zeros((n, 2))
        for k in range(3):
            np.add.at(r, f[:, (k + 1) % 3], g[:, k])
            np.add.at(r, f[:, (k + 2) % 3], -g[:, k])
        u = np.stack([solve(r[:, 0] + u[:, 0] * 1e-7), solve(r[:, 1] + u[:, 1] * 1e-7)], 1)
    return u


def arrange(parts, size, cell=4):
    """puts the flat patterns (metres, key 'm') of all parts into one square picture without overlaps; every part gets 'uv' and all share one scale. zoom: more or less texels for a part"""
    import cv2

    n = size // cell
    flat = []
    for p in parts:  # turn each pattern so that its box is smallest
        m = np.asarray(p['m'], float) * p.get('zoom', 1.0)
        h = cv2.convexHull(m.astype(F32) * 1000)[:, 0]
        e = np.diff(np.concatenate([h, h[:1]]), axis=0)
        a = np.arctan2(e[:, 1], e[:, 0])
        box = [np.ptp(h[:, 0] * np.cos(q) + h[:, 1] * np.sin(q)) * np.ptp(-h[:, 0] * np.sin(q) + h[:, 1] * np.cos(q)) for q in a]
        q = a[int(np.argmin(box))]
        m = np.stack([m[:, 0] * np.cos(q) + m[:, 1] * np.sin(q), -m[:, 0] * np.sin(q) + m[:, 1] * np.cos(q)], 1)
        if np.ptp(m[:, 0]) < np.ptp(m[:, 1]):
            m = np.stack([m[:, 1], -m[:, 0]], 1)
        flat.append(m - m.min(0))
    order = sorted(range(len(parts)), key=lambda i: -np.prod(flat[i].max(0)) ** 0.5 - flat[i].max())

    def lay(px):
        full, at = np.zeros((n, n), F32), {}
        for i in order:
            best = None
            for turned in range(4 if len(flat[i]) > 60 else 2):
                m = flat[i] * (-1 if turned > 1 else 1)
                m = m - m.min(0)
                m = m if turned % 2 == 0 else np.stack([m[:, 1].max() - m[:, 1], m[:, 0]], 1)
                q = m * px / cell + 1.5
                w, h = np.ceil(q.max(0) + 1.5).astype(int)
                if w > n or h > n:
                    continue
                k = np.zeros((h, w), np.uint8)
                t = np.round(q[parts[i]['f']] * 16).astype(np.int32)
                for tri in t:
                    cv2.fillConvexPoly(k, tri, 1, cv2.LINE_8, 4)
                k = cv2.dilate(k, np.ones((3, 3), np.uint8)).astype(F32)
                free = np.argwhere(cv2.matchTemplate(full, k, cv2.TM_CCORR) < 0.5)
                if not len(free):
                    continue
                y, x = free[np.argmin((free[:, 0] + h) * 3 + free[:, 1] * 0.4)]
                c = (y + h) * 3 + x * 0.4
                if best is None or c < best[0]:
                    best = c, y, x, k, q
            if best is None:
                return None
            _, y, x, k, q = best
            full[y : y + k.shape[0], x : x + k.shape[1]] += k
            at[i] = (q + [x, y]) / n
        return at

    def area(m, f):
        a, b = m[f[:, 1]] - m[f[:, 0]], m[f[:, 2]] - m[f[:, 0]]
        return np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2

    need = sum(area(m, p['f']) for m, p in zip(flat, parts))
    px = size / need**0.5 * 0.93
    at = None
    while at is None:
        px *= 0.965
        at = lay(px)
    for i, p in enumerate(parts):
        p['uv'] = at[i]
    print('texel', round(1000 / px, 3), 'mm, filled', round(need * px**2 / size**2, 2))
    return px


# ---- the last: the foot as a shoemaker sees it
class Form:
    """her right foot as signed distance in metres (outside positive) on a grid, bridged over toes and hollows"""

    def __init__(self, b, h=0.002):
        tag = os.path.join(C.CACHE, 'boots_form.npz')
        self.lo, self.h = np.array([-0.205, -0.034, -0.170]), h
        made_by = hashlib.md5(inspect.getsource(Form.__init__).encode()).hexdigest()  # a change of the shape makes it again
        if os.path.exists(tag):
            old = np.load(tag)
            if 'made_by' in old and str(old['made_by']) == made_by:
                self.sd = old['sd']
                return
        v, n = b()['v'], b()['n']
        m = (v[:, 0] < -1e-4) & (v[:, 1] < 0.32)
        v, n = v[m].copy(), n[m]
        size = np.ceil((np.array([-0.025, 0.270, 0.170]) - self.lo) / h).astype(int)
        k = smooth(-0.03, 0.06, v[:, 2]) * (v[:, 1] < 0.1)
        c = -0.111 - 0.013 * smooth(-0.02, 0.08, v[:, 2])
        v[:, 0] = c + (v[:, 0] - c) * (1 - 0.28 * k)
        v[:, 0] += 0.004 * k
        v[:, 2] = np.where(v[:, 2] > 0.06, 0.06 + (v[:, 2] - 0.06) * 0.92, v[:, 2])
        g = np.stack(np.meshgrid(*[np.arange(s) for s in size], indexing='ij'), -1) * h + self.lo
        d, i = cKDTree(v).query(g.reshape(-1, 3), workers=4)
        s = np.where(((g.reshape(-1, 3) - v[i]) * n[i]).sum(1) < 0, -1, 1)
        sd = (d * s).reshape(size)

        def close(a, r):
            inside = a < r
            return np.minimum(a, np.where(inside, r - distance_transform_edt(inside) * h, a))

        def blob(at, r, turn=0.0, p=2.0):
            t = np.radians(turn)
            q = g - np.array(at)
            q = np.stack([q[..., 0] * np.cos(t) - q[..., 2] * np.sin(t), q[..., 1], q[..., 0] * np.sin(t) + q[..., 2] * np.cos(t)], -1)
            a = (np.abs(q / r) ** p).sum(-1) ** (1 / p)
            e = np.linalg.norm(np.stack(np.gradient(a, h), -1), axis=-1)
            return (a - 1) / np.maximum(e, 1.0)

        def join(a, b, k):
            t = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
            return b + (a - b) * t - k * t * (1 - t)

        sd = close(sd, 0.024)
        sd = join(sd, blob((-0.1175, -0.002, 0.058), (0.0425, 0.0445, 0.0725), -6, 2.35), 0.010)
        sd = join(sd, blob((-0.111, 0.020, -0.086), (0.0310, 0.0400, 0.0400)), 0.014)
        # a footbed under it: the plan of the foot without its deep hollow at the arch
        low = (sd[:, g[0, :, 0, 1] < 0.030] < 0).any(1)
        r = int(0.045 / h)
        pad = np.pad(low, r)
        d2 = distance_transform_edt(~pad)
        shut = distance_transform_edt(d2 < r) > r
        low = (pad | shut)[r:-r, r:-r]
        flat = gaussian_filter((distance_transform_edt(~low) - distance_transform_edt(low)) * h, 2.5) + 0.0060
        y = g[..., 1]
        bed = np.maximum(flat[:, None], np.maximum(y - 0.010, -0.008 - y))
        sd = join(sd, bed, 0.016)
        self.sd = gaussian_filter(sd, 1.7).astype(F32)
        np.savez(tag, sd=self.sd, made_by=made_by)

    def __call__(self, p):
        return map_coordinates(self.sd, np.moveaxis((np.asarray(p) - self.lo) / self.h, -1, 0), order=1, mode='nearest')

    def hit(self, o, d, level=0.0, far=0.17, step=0.0015):
        """first place along the rays where the distance passes `level`"""
        r = np.arange(0, far, step)
        p = o[..., None, :] + d[..., None, :] * r[:, None]
        s = self(p) - level
        out = s > 0
        k = np.argmax(out, -1)
        k = np.where(out.any(-1), np.maximum(k, 1), len(r) - 1)
        a, b = np.take_along_axis(s, k[..., None] - 1, -1)[..., 0], np.take_along_axis(s, k[..., None], -1)[..., 0]
        return r[k - 1] + step * np.clip(a / np.where(np.abs(a - b) < 1e-9, 1e-9, a - b), 0, 1)


LEATHER, FEATHER = 0.0044, 0.0020  # leather and lining over the skin, height of the line where upper and sole meet
#            t   front (z, y)     back (z, y): each ring of the upper lies in the plane through these two places
KEYS = [
    (0, (0.136, 0.0030), (0.0760, 0.0020)),
    (1, (0.085, 0.046), (0.0760, 0.0020)),
    (2, (0.052, 0.052), (0.046, 0.0020)),
    (3, (0.020, 0.066), (0.006, 0.0020)),
    (4, (-0.008, 0.083), (-0.042, 0.0020)),
    (5, (-0.026, 0.099), (-0.090, 0.0020)),
    (6, (-0.036, 0.1135), (-0.1345, 0.0020)),
    (7, (-0.0415, 0.128), (-0.140, 0.040)),
    (8, (-0.044, 0.143), (-0.136, 0.078)),
    (9, (-0.045, 0.160), (-0.132, 0.118)),
    (10, (-0.045, 0.180), (-0.131, 0.160)),
    (11, (-0.045, 0.2085), (-0.133, 0.1995)),
]
CAP, OPEN, TOP = 1.0, 1.96, 11.0  # end of the toe cap, beginning of the lacing, upper edge


class Upper:
    """the smooth outer side of the upper: t runs from the toe over the instep to the collar, q from the outer seam (-1) over the front (0) to the inner seam (1)"""

    def __init__(self, form, per=28, cols=361, level=LEATHER):
        k = np.array([a for a, _, _ in KEYS], float)
        T = np.array([a for _, a, _ in KEYS])
        B = np.array([a for _, _, a in KEYS])
        self.t = np.linspace(0, TOP, int(TOP * per) + 1)
        from scipy.interpolate import PchipInterpolator as Pc

        A, Z = Pc(k, T)(self.t), Pc(k, B)(self.t)
        ang = np.unwrap(np.arctan2(A[:, 1] - Z[:, 1], A[:, 0] - Z[:, 0]))
        part = np.interp(self.t, [0, 1, 2, 4, 6], [0.03, 0.05, 0.25, 0.45, 0.5])
        mid = Z + (A - Z) * part[:, None]
        mid[:, 1] = np.maximum(mid[:, 1], FEATHER + 0.0008)
        cx = -0.111 - 0.009 * smooth(-0.03, 0.06, mid[:, 0])
        o = np.stack([cx, mid[:, 1], mid[:, 0]], 1)
        e = np.stack([0 * ang, np.sin(ang), np.cos(ang)], 1)
        th = np.linspace(-np.pi, np.pi, 721)
        d = e[:, None] * np.cos(th)[None, :, None] + np.array([1.0, 0, 0]) * np.sin(th)[None, :, None]
        r = form.hit(np.broadcast_to(o[:, None], d.shape), d, level)
        r = gaussian_filter1d(gaussian_filter1d(r, 3, axis=1, mode='wrap'), 2.0, axis=0, mode='nearest')
        P = o[:, None] + d * r[..., None]
        m = len(th) // 2
        G, arc = np.zeros((len(self.t), cols, 3)), np.zeros((len(self.t), cols))
        h = cols // 2
        for i in range(len(self.t)):
            for s in (-1, 1):
                L = P[i, m::s]
                low = np.nonzero((L[:, 1] < FEATHER) | ((self.t[i] < 1) & (L[:, 2] < KEYS[0][2][0])))[0]
                if len(low):
                    j = max(low[0], 1)
                    a, b = L[j - 1], L[j]
                    z0 = KEYS[0][2][0]
                    k_ = (a[1] - FEATHER) / max(a[1] - b[1], 1e-9) if b[1] < FEATHER else (a[2] - z0) / max(a[2] - b[2], 1e-9)
                    L = np.concatenate([L[:j], (a + (b - a) * np.clip(k_, 0, 1))[None]])
                l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))])
                g = np.linspace(0, l[-1], h + 1)
                G[i, h::s] = np.stack([np.interp(g, l, L[:, c]) for c in range(3)], 1)
                arc[i, h::s] = g * s
        self.G, self.arc, self.cols = G, arc, cols
        self.half = np.stack([-arc[:, 0], arc[:, -1]], 1)
        a, b = np.gradient(G, axis=0), np.gradient(G, axis=1)
        n = unit(np.cross(a, b))
        out = (n * (G - o[:, None])).sum(-1).mean()
        self.N = n * np.sign(out)
        for i in range(3):
            self.N[..., i] = gaussian_filter(self.N[..., i], 1.5)
        self.N = unit(self.N)
        c = G[:, h]
        self.run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])

    def q(self, t, c):
        """place across the ring for an arc of c metres from the front line"""
        i = np.asarray(t) / TOP * (len(self.t) - 1)
        a, b = (np.interp(i, np.arange(len(self.t)), self.half[:, k]) for k in (0, 1))
        return np.where(np.asarray(c) < 0, np.asarray(c) / a, np.asarray(c) / b)

    def __call__(self, t, q, out=0.0, grid=None):
        x = [np.asarray(t, float) / TOP * (len(self.t) - 1), (np.asarray(q, float) + 1) / 2 * (self.cols - 1)]
        x = np.stack(np.broadcast_arrays(*x))
        f = lambda g: np.stack([map_coordinates(g[..., k], x, order=1, mode='nearest') for k in range(3)], -1)
        n = unit(f(self.N))
        return f(self.G) + n * np.asarray(out)[..., None] if np.ndim(out) else f(self.G) + n * out, n

    def line(self, t):
        return np.interp(t, self.t, self.run)


# ---- the parts of one boot (her right one, the left is its mirror image with a picture of its own)
def gap(t):
    """half the width of the lacing"""
    return 0.0080 + 0.0030 * smooth(2.0, 9.0, np.asarray(t, float))


def patch(name, V, X, kind, m=None, flat=True, close=False, out=None, zoom=1.0):
    """a grid of places (rows, cols, 3) with four numbers each for the painter (rows, cols, 4) as a part. out: a direction field that points outside"""
    r, c = V.shape[:2]
    f = C.grid_faces(r, c)
    v = V.reshape(-1, 3)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    f = f[np.linalg.norm(fn, axis=1) > 1e-11]
    if out is not None:
        w = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        if (w * out.reshape(-1, 3)[f].mean(1)).sum() < 0:
            f = f[:, ::-1]
    m = (
        m.reshape(-1, 2)
        if m is not None
        else np.stack(
            [
                np.concatenate([np.zeros((r, 1)), np.cumsum(np.linalg.norm(np.diff(V, axis=1), axis=2), 1)], 1),
                np.broadcast_to(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(V, axis=0), axis=2).mean(1))])[:, None], (r, c)),
            ],
            -1,
        ).reshape(-1, 2)
    )
    return dict(name=name, v=v, f=f, m=flatten(v, f, m) if flat else m, x=X.reshape(-1, X.shape[-1]), kind=kind, zoom=zoom)


RINGS = [
    0,
    0.10,
    0.26,
    0.44,
    0.64,
    0.84,
    0.975,
    1.03,
    1.27,
    1.49,
    1.71,
    OPEN,
    OPEN + 0.06,
    2.35,
    2.8,
    3.25,
    3.7,
    4.15,
    4.6,
    5.0,
    5.35,
    5.68,
    5.95,
    6.15,
    6.35,
    6.9,
    7.4,
    7.9,
    8.4,
    9.0,
    9.8,
    10.55,
    10.70,
    10.85,
    TOP,
]
FOLD = {
    1.27: -0.0011,
    1.49: 0.0014,
    1.71: -0.0010,
    6.35: 0.0,
    6.9: -0.0005,
    7.4: 0.0008,
    7.9: -0.0006,
    8.4: 0.0006,
    10.55: -0.0002,
    10.70: 0.0020,
    10.85: 0.0030,
    TOP: 0.0018,
}  # real folds across the toes and round the ankle, the padded collar
ROWS = np.linspace(0.1040, 0.2660, 9)  # places of the eyelets along the front line
SIDE = 8  # faces from the lacing to the sole


def upper_parts(up):
    """the leather of the upper as one grid, cut into flat patterns: toe cap, outer side, inner side, tongue, collar lining"""
    t = np.array(RINGS)
    half = np.stack([np.interp(t, up.t, up.half[:, k]) for k in (0, 1)], 1)
    free = smooth(OPEN - 0.02, OPEN - 0.9, t)
    w = gap(t) * (1 - free) + half.min(1) * 0.30 * free
    e = 0.0012
    deep = np.where(t > OPEN + 0.01, 1.0, 0.0)
    mid = np.stack([-w, -w + e * (1 - free) + w * 0.35 * free, -w * 0.42, 0 * w, w * 0.42, w - e * (1 - free) - w * 0.35 * free, w], 1)
    k = np.arange(1, SIDE + 1) / SIDE
    k = k**1.04
    c = np.concatenate([(-w[:, None] - (half[:, :1] - w[:, None]) * k)[:, ::-1], mid, w[:, None] + (half[:, 1:] - w[:, None]) * k], 1)
    h = np.zeros_like(c)
    h[:, SIDE + 1 : SIDE + 6] = np.array([-0.0032, -0.0024, -0.0018, -0.0024, -0.0032]) * deep[:, None]
    h[:, [SIDE, SIDE + 6]] += 0.0005 * deep[:, None]
    h += np.where((t > 0.0) & (t < 1.0), 0.0017, 0)[:, None] * np.clip(np.minimum(1, (half.min(1)[:, None] - np.abs(c)) / 0.02), 0, 1)
    far = np.abs(c) / np.where(c < 0, half[:, :1], half[:, 1:])
    f_ = np.array([FOLD.get(a, 0.0) for a in RINGS])[:, None]
    h += f_ * np.where(t[:, None] < 3, smooth(0.92, 0.55, far), np.where(t[:, None] < 9, smooth(0.22, 0.5, far), (h > -0.001) * 1.0))
    V, N = up(t[:, None], up.q(t[:, None], c), h)
    V -= N * ((0.0022 * smooth(-0.105, -0.080, V[..., 2]) + 0.0003) * smooth(-0.0005, -0.0030, V[..., 1] - rand_top(V[..., 2])))[..., None]
    V -= N * (0.0012 * smooth(9.4, 10.4, t))[:, None, None]
    shut = np.linalg.norm(V[:, 0] - V[:, -1], axis=1) < 0.0020
    V[shut, 0] = V[shut, -1] = (V[shut, 0] + V[shut, -1]) / 2
    N[shut, 0] = N[shut, -1] = unit(N[shut, 0] + N[shut, -1])
    V[-1, SIDE + 1 : SIDE + 6, 1] += 0.011
    V[-1, SIDE + 2 : SIDE + 5, 1] += 0.002
    X = np.stack([np.broadcast_to(t[:, None], c.shape), c, np.where(c < 0, half[:, :1], half[:, 1:]), np.broadcast_to(up.line(t)[:, None], c.shape)], -1)
    a, b, o = SIDE, SIDE + 6, RINGS.index(OPEN)
    cap = RINGS.index(1.03)
    out = []
    out.append(patch('toe', V[: cap + 1], X[: cap + 1], 0, out=N[: cap + 1]))
    m = np.stack([c, np.broadcast_to(-up.line(t)[:, None], c.shape)], -1)
    # the outer side keeps the middle of the vamp in front of the lacing
    vamp = patch('outer', V[cap:, : a + 1], X[cap:, : a + 1], 0, m[cap:, : a + 1], False, out=N[cap:, : a + 1])
    front = patch('front', V[cap : o + 1, a : b + 1], X[cap : o + 1, a : b + 1], 0, m[cap : o + 1, a : b + 1], False, out=N[cap : o + 1, a : b + 1])
    out.append(weld([vamp, front], 'outer'))
    out.append(patch('inner', V[cap:, b:], X[cap:, b:], 0, m[cap:, b:], out=N[cap:, b:]))
    out.append(patch('tongue', V[o:, a : b + 1], X[o:, a : b + 1], 1, m[o:, a : b + 1], out=N[o:, a : b + 1]))
    # rounded upper edge and lining
    ring = lambda cols: np.stack(
        [
            V[-1, cols],
            V[-1, cols] - N[-1, cols] * 0.0016 + [0, 0.0016, 0],
            V[-1, cols] - N[-1, cols] * 0.0034 + [0, 0.0002, 0],
            V[-1, cols] - N[-1, cols] * 0.0036 - [0, 0.022, 0],
        ]
    )
    for nm, cols in (('collar1', np.r_[0 : a + 1]), ('collar2', np.r_[b : c.shape[1]])):
        L = ring(cols)
        x = np.broadcast_to(X[-1, cols], L.shape[:2] + (4,)).copy()
        x[..., 0] = TOP + np.arange(4)[:, None] * 0.1
        o_ = np.stack([N[-1, cols], np.broadcast_to([0, 1.0, 0], (len(cols), 3)), -N[-1, cols], -N[-1, cols]])
        out.append(patch(nm, L, x, 6, out=o_, zoom=0.7))
    # from the instep to the heel there is no fold: the normals of the fine surface are better than those of the few faces
    tree = cKDTree(V.reshape(-1, 3))
    for p in out:
        if p['kind'] in (0, 1):
            p['fine_n'] = N.reshape(-1, 3)[tree.query(p['v'])[1]]
            low = smooth(0.034, 0.020, p['v'][:, 1])  # it stands upright on the rubber, else its last faces show as dark triangles
            p['fine_n'][:, 1] = mix(p['fine_n'][:, 1], np.maximum(p['fine_n'][:, 1], 0.16), low)
            p['fine_n'] = unit(p['fine_n'])
            p['trust'] = smooth(2.35, 2.8, p['x'][:, 0]) * smooth(6.9, 6.35, p['x'][:, 0])
    return out


def weld(parts, name):
    """joins parts that share places into one flat pattern"""
    v = np.concatenate([p['v'] for p in parts])
    m = np.concatenate([p['m'] for p in parts])
    x = np.concatenate([p['x'] for p in parts])
    off = np.cumsum([0] + [len(p['v']) for p in parts])
    f = np.concatenate([p['f'] + o for p, o in zip(parts, off)])
    _, first, inv = np.unique(np.round(v, 6), axis=0, return_index=True, return_inverse=True)
    f = inv.reshape(-1)[f]
    return dict(name=name, v=v[first], f=f, x=x[first], m=flatten(v[first], f, m[first]), kind=parts[0]['kind'], zoom=1.0)


def rand_top(z):
    """height of the upper edge of the rubber: a bumper at the toe, a little higher at the heel"""
    return 0.0075 + 0.0085 * smooth(0.095, 0.130, z) + 0.0045 * smooth(-0.100, -0.135, z)


def outline(up, n=64):
    """the line where upper and sole meet, seen from above, from the back of the heel over the outer side to the toe and back: places, outward directions"""
    i = lambda t: int(round(t / TOP * (len(up.t) - 1)))
    a, b = i(6.0), i(1.0)
    p = np.concatenate([up.G[a:b:-1, 0], up.G[0, ::4], up.G[b:a, -1]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.concatenate([p, p[:1]]), axis=0), axis=1))])
    q = np.concatenate([p, p[:1]])
    g = np.linspace(0, d[-1], 721)[:-1]
    p = np.stack([np.interp(g, d, q[:, k]) for k in range(3)], 1)
    p = gaussian_filter1d(p, 9, axis=0, mode='wrap')
    back = np.argmin(p[:, 2] + np.abs(p[:, 0] + 0.111) * 0.02)
    p = np.roll(p, -back, 0)
    t = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    o = unit(np.stack([t[:, 2], 0 * t[:, 0], -t[:, 0]], 1))
    c = p.mean(0)
    if ((p - c) * o).sum() < 0:
        o = -o
    j = (np.arange(n) * 720 / n).astype(int)
    return p[j], o[j], np.linalg.norm(np.diff(np.concatenate([p, p[:1]]), axis=0), axis=1).sum()


def sole_parts(up, form, n=64):
    p, o, length = outline(up, n)
    z = p[:, 2]
    top = rand_top(z)
    lift = 0.0070 * np.clip((z - 0.070) / 0.064, 0, 2) ** 2
    G = up.G.reshape(-1, 3)
    # the upper edge lies against the leather
    s = p.copy()
    s[:, 1] = top
    near = cKDTree(G)
    for _ in range(4):
        d, i = near.query(s)
        s[:, [0, 2]] = G[i][:, [0, 2]]
        s[:, 1] = top
    s[:, [0, 2]] = gaussian_filter1d(s[:, [0, 2]], 1.0, axis=0, mode='wrap')
    at = lambda q, off, y: np.stack([q[:, 0] + o[:, 0] * off, y * np.ones(n), q[:, 2] + o[:, 2] * off], 1)
    low = lambda k: p * (1 - k) + s * k
    rows = [
        at(s, -0.0042, top - 0.0014),
        at(s, 0.0012 + 0.0006 * smooth(0.09, 0.12, z), top + 0.0002),
        at(s, 0.0021 + 0.0006 * smooth(0.09, 0.12, z), top - 0.0014),
        at(low(0.3), 0.0022, -0.0012 + lift * 0.8),
        at(p, 0.0030, -0.0052 + lift),
        at(p, 0.0023, -0.0106 + lift),
        at(p, 0.0004, -0.0120 + lift),
    ]
    V = np.stack(rows)
    V = np.concatenate([V, V[:, :1]], 1)
    along = np.linspace(0, length, n + 1)
    X = np.zeros(V.shape[:2] + (4,))
    X[..., 0] = along
    X[..., 1] = V[..., 1]
    X[..., 2] = np.arange(len(rows))[:, None]
    X[..., 3] = V[..., 2]
    O = np.concatenate([o, o[:1]])[None] * np.ones((len(rows), 1, 1))
    O[0] += [0, 1, 0]
    O[-1] -= [0, 1, 0]
    h = n // 2
    m = np.stack(
        [
            np.broadcast_to(along, V.shape[:2]),
            np.broadcast_to(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(V, axis=0), axis=2).mean(1))])[:, None], V.shape[:2]),
        ],
        -1,
    )
    out = [patch('rand1', V[:, : h + 1], X[:, : h + 1], 2, m[:, : h + 1], out=O[:, : h + 1]), patch('rand2', V[:, h:], X[:, h:], 2, m[:, h:], out=O[:, h:])]
    e = V[-1, :-1]
    a, b = e[: h + 1], e[(-np.arange(h + 1)) % n]
    q = np.array([0, 0.33, 0.67, 1.0])[None, :, None]
    B = a[:, None] * (1 - q) + b[:, None] * q
    arch = np.exp(-(((B[..., 2] + 0.035) / 0.030) ** 2))
    B[:, 1:3, 1] += (0.0030 * arch)[:, 1:3]
    x = np.zeros(B.shape[:2] + (4,))
    x[..., 0], x[..., 1], x[..., 2] = B[..., 0], B[..., 2], np.minimum(q[..., 0], 1 - q[..., 0])
    out.append(patch('tread', B, x, 3, np.stack([B[..., 0], -B[..., 2]], -1), False, out=np.broadcast_to([0, -1.0, 0], B.shape)))
    return out


def lace_parts(up):
    t = np.interp(ROWS, up.run, up.t)
    hole = lambda i, s: s * (gap(t[i]) + 0.0062)
    prof = np.array([(-0.0026, -0.0002), (-0.0017, 0.0014), (0.0017, 0.0014), (0.0026, -0.0002), (0.0016, -0.0014)])
    prof = np.concatenate([[(-0.0016, -0.0014)], prof])
    out = []
    n = len(t)

    def strand(name, i, si, j, sj, over, k=6):
        """from eyelet i to eyelet j. over: height of the middle"""
        a = np.linspace(0, 1, k)
        T = np.interp(ROWS[i] + (ROWS[j] - ROWS[i]) * smooth(0, 1, a) if i != j else np.full(k, ROWS[i]), up.run, up.t)
        q = hole(i, si) * (1 - a) + hole(j, sj) * a
        h = np.interp(a, [0, 0.16, 0.5, 0.84, 1], [-0.0004, 0.0026, over, 0.0026, -0.0004])
        P, N = up(T, up.q(T, q), h)
        d = unit(np.gradient(P, axis=0))
        s = np.cross(d, N)
        w = np.interp(a, [0, 0.15, 0.85, 1], [0.62, 1, 1, 0.62])
        V = P[:, None] + s[:, None] * (prof[None, :, :1] * w[:, None, None]) + N[:, None] * prof[None, :, 1:]
        l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        X = np.zeros(V.shape[:2] + (4,))
        X[..., 0] = l[:, None]
        X[..., 1] = np.array([-1, -0.8, -0.45, 0.45, 0.8, 1])[None]
        X[..., 2] = a[:, None]
        X[..., 3] = len(out)
        out.append(
            patch(
                name,
                V,
                X,
                4,
                np.stack([np.broadcast_to(np.array([0, 0.0016, 0.0034, 0.0068, 0.0086, 0.0102])[None], V.shape[:2]), np.broadcast_to(l[:, None], V.shape[:2])], -1),
                False,
                out=V - P[:, None],
            )
        )

    strand('bar', 0, -1, 0, 1, 0.0018)
    for i in range(n - 1):
        s = 1 if i % 2 else -1
        strand(f'a{i}', i, -s, i + 1, s, 0.0012)
        strand(f'b{i}', i, s, i + 1, -s, 0.0040)
    for i in range(n):
        for s in (-1, 1):
            c, N = (x[0] for x in up(t[i : i + 1], up.q(t[i : i + 1], np.array([hole(i, s)]))))
            a = np.linspace(0, 2 * np.pi, 8)
            e = unit(np.cross(N, [0, 1, 0.3]))
            g = np.cross(N, e)
            pr = np.array([(0.0038, -0.0003), (0.0029, 0.0010), (0.0014, -0.0002)])
            V = c + (e * np.cos(a)[:, None] + g * np.sin(a)[:, None])[None] * pr[:, None, :1] + N * pr[:, None, 1:]
            X = np.zeros((3, 8, 4))
            X[..., 0] = pr[:, None, 0]
            X[..., 1] = a
            out.append(
                patch(
                    f'eye{i}{s}',
                    V,
                    X,
                    5,
                    np.stack([np.cos(a)[None] * pr[:, None, 0] * 1.15, np.sin(a)[None] * pr[:, None, 0] * 1.15], -1),
                    False,
                    out=np.broadcast_to(N, V.shape),
                    zoom=1.3,
                )
            )
    p, N = up(
        np.array([9.93, 10.0, 10.5, 10.72, 10.88, TOP, TOP, TOP, TOP]),
        np.ones(9),
        np.array([-0.0026, -0.0010, -0.0011, 0.0012, 0.0022, 0.0024, 0.0004, -0.0016, -0.0032]),
    )
    p[:, 1] += [0, 0, 0, 0, 0, 0.0070, 0.0125, 0.0070, -0.0040]
    l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    d = unit(np.gradient(p, axis=0))
    s = np.array([1.0, 0, 0])
    o = np.cross(s, d)
    o *= np.sign((o[0] * N[0]).sum())
    b = np.array([-1, -0.85, 0.85, 1, -1])
    h = np.array([-0.0004, 0.0010, 0.0010, -0.0004, -0.0004])
    V = p[:, None] + s * (b * 0.0062)[None, :, None] + o[:, None] * h[None, :, None]
    X = np.zeros(V.shape[:2] + (4,))
    X[..., 0] = l[:, None]
    X[..., 1] = b
    X[..., 2] = 0.5
    X[..., 3] = len(out)
    out.append(
        patch(
            'pull',
            V,
            X,
            4,
            np.stack([np.broadcast_to(np.array([0, 0.0012, 0.0117, 0.0129, 0.0253])[None], V.shape[:2]), np.broadcast_to(l[:, None], V.shape[:2])], -1),
            False,
            out=np.concatenate([np.repeat(o[:, None], 4, 1), -o[:, None]], 1),
        )
    )
    return out


def mirror(parts):
    flip = lambda p: {k: p[k] * [-1, 1, 1] for k in ('v', 'fine_n') if k in p}
    return [dict(p, f=p['f'][:, ::-1].copy(), m=p['m'] * [-1, 1], x=p['x'].copy(), foot=1, **flip(p)) for p in parts]


def shaded(parts):
    """normals that ignore the borders between the patterns, except where the material changes"""
    v = np.concatenate([p['v'] for p in parts])
    off = np.cumsum([0] + [len(p['v']) for p in parts])
    f = np.concatenate([p['f'] + o for p, o in zip(parts, off)])
    k = np.concatenate([np.full(len(p['v']), i if p['kind'] in (4, 5) else {0: 1, 1: 1, 6: 1}.get(p['kind'], 2) * -1) for i, p in enumerate(parts)])
    key, inv = np.unique(np.concatenate([np.round(v, 5), k[:, None]], 1), axis=0, return_inverse=True)
    n = C.normals(key[:, :3], inv.reshape(-1)[f])[inv.reshape(-1)]
    for i, p in enumerate(parts):
        s = np.s_[off[i] : off[i + 1]]
        if 'fine_n' in p:
            n[s] = unit(mix(n[s], p['fine_n'], p['trust']))
        p['n'] = n[s]
    return v, f, n


def build(form=None):
    form = form or Form(lambda: fine(3))
    up = Upper(form)
    parts = [dict(p, foot=0) for p in upper_parts(up) + sole_parts(up, form) + lace_parts(up)]
    return up, form, parts


# ---- painting
class Look:
    """What the painter sees, all as pictures: places P, normals N, the four numbers X, kind, which part, metres per texel"""

    def __init__(self, parts, size, px):
        self.size, self.px = size, px
        H = (size, size)
        self.P, self.N, self.X = np.zeros(H + (3,), F32), np.zeros(H + (3,), F32), np.zeros(H + (4,), F32)
        self.kind, self.part, self.foot, self.mask = np.full(H, -1, np.int8), np.full(H, -1, np.int16), np.zeros(H, np.int8), np.zeros(H, bool)
        clash = 0
        for i, p in enumerate(parts):
            lo, hi = np.floor(p['uv'].min(0) * size - 4).astype(int), np.ceil(p['uv'].max(0) * size + 4).astype(int)
            lo = np.maximum(lo, 0)
            hi = np.minimum(hi, size)
            w, h = hi - lo
            a, m = C.raster((p['uv'] * size - lo) / [w, h], p['f'], np.concatenate([p['v'], p['n'], p['x']], 1), int(w), int(h), 2.5)
            s = np.s_[lo[1] : hi[1], lo[0] : hi[0]]
            new = m & ~self.mask[s]
            clash += int((m & self.mask[s]).sum())
            for k, (t, c) in enumerate(((self.P, a[..., :3]), (self.N, a[..., 3:6]), (self.X, a[..., 6:10]))):
                t[s][new] = c[new]
            self.kind[s][new] = p['kind']
            self.part[s][new] = i
            self.foot[s][new] = p.get('foot', 0)
            self.mask[s] |= m
        if clash > 4000:
            print('patterns lie over each other:', clash, 'texels')
        self.N = unit(self.N)
        self.t, self.c, self.L, self.run = (self.X[..., i] for i in range(4))

    def grad(self, g):
        """steepness of a picture g per metre, blind across borders"""
        w = self.part
        out = []
        for ax in (0, 1):
            d = np.diff(g, axis=ax)
            same = (np.diff(w, axis=ax) == 0) & (np.take(w, np.arange(1, w.shape[ax]), ax) >= 0)
            d = np.where(same, d, 0)
            pad = [(0, 0), (0, 0)]
            pad[ax] = (0, 1)
            a, na = np.pad(d, pad), np.pad(same, pad)
            pad[ax] = (1, 0)
            b, nb = np.pad(d, pad), np.pad(same, pad)
            out.append((a + b) / np.maximum(na.astype(F32) + nb, 1))
        return np.hypot(*out) * self.px

    def away(self, g):
        """signed distance in metres from the line g = 0, good near the line"""
        return np.clip(g / np.maximum(self.grad(g), 1e-3 * np.abs(g).max() + 1e-6), -0.05, 0.05).astype(F32)

    def soft(self, h, s):
        """h blurred by s texels inside the patterns"""
        w = gaussian_filter(self.mask.astype(F32), s)
        return gaussian_filter(np.where(self.mask, h, 0).astype(F32), s) / np.maximum(w, 1e-3)


def thread(d, along, at, step=0.0042, wide=0.00045, high=0.00035):
    """a row of stitches at the distance `at` inside a border: height and where the thread lies"""
    x = np.abs(d - at) / wide
    y = np.abs((along / step) % 1 - 0.5) * 2
    m = np.clip(1.25 - x, 0, 1) * np.clip((0.80 - y) * 5, 0, 1)
    hole = np.clip(1.4 - x, 0, 1) * np.clip((y - 0.80) * 6, 0, 1)
    return m**0.5 * high - hole * high * 1.6 - np.exp(-((x / 2.4) ** 2)) * high * 0.9, m


def scratches(k, seed, where, many, long=(0.006, 0.03), wide=1, bias=None, bundle=(1, 0.0)):
    """thin bent scratches drawn into the flat patterns: 0..1. where: how likely a texel is to be hit, bias: preferred angle to the horizontal in degrees and its spread, bundle: how many lie side by side over how many metres"""
    import cv2

    rng = np.random.default_rng(seed)
    out = np.zeros(k.mask.shape, F32)
    p = np.where(k.mask, np.clip(where, 0, None), 0)[::8, ::8]
    q = np.cumsum(p.ravel())
    S = k.size
    if q[-1] <= 0:
        return out
    for c in np.searchsorted(q, rng.random(many) * q[-1]):
        y, x = divmod(int(c), p.shape[1])
        y, x = min(y * 8, S - 1), min(x * 8, S - 1)
        l = rng.uniform(*long) * k.px
        a = np.radians(rng.uniform(0, 180))
        y2, x2 = min(max(y, 3), S - 4), min(max(x, 3), S - 4)
        a = np.arctan2(k.P[y2 + 3, x2, 1] - k.P[y2 - 3, x2, 1], k.P[y2, x2 + 3, 1] - k.P[y2, x2 - 3, 1]) + np.pi / 2 + np.radians(rng.normal(*bias)) if bias else a
        t = np.linspace(-0.5, 0.5, 14)
        bend = rng.normal(0, 0.10) * l
        n = np.stack([x + np.cos(a) * l * t - np.sin(a) * bend * t**2, y + np.sin(a) * l * t + np.cos(a) * bend * t**2], 1)
        lo = np.maximum(np.floor(n.min(0) - 4), 0).astype(int)
        hi = np.minimum(np.ceil(n.max(0) + 5), S).astype(int)
        if (hi - lo < 2).any():
            continue
        im = np.zeros((hi[1] - lo[1], hi[0] - lo[0]), np.uint8)
        g = np.round((n - lo) * 16).astype(np.int32)
        f = rng.uniform(0.35, 1)
        for u in range(13):
            cv2.line(im, tuple(int(e) for e in g[u]), tuple(int(e) for e in g[u + 1]), int(255 * f * (1 - (2 * abs(t[u] + 0.038)) ** 4 * 0.85)), wide, cv2.LINE_AA, 4)
        s = np.s_[lo[1] : hi[1], lo[0] : hi[0]]
        out[s] = np.maximum(out[s], im / 255.0 * (k.part[s] == k.part[y, x]))
        for _ in range(bundle[0] - 1):
            off = rng.normal(0, bundle[1] * k.px / 2.5)
            sl = rng.normal(0, 0.22) * l
            m = n + np.array([-np.sin(a), np.cos(a)]) * off + np.array([np.cos(a), np.sin(a)]) * sl
            u0, u1 = sorted(rng.integers(0, 14, 2))
            f2 = f * rng.uniform(0.2, 1)
            if u1 - u0 < 2:
                continue
            lo2 = np.maximum(np.floor(m.min(0) - 4), 0).astype(int)
            hi2 = np.minimum(np.ceil(m.max(0) + 5), S).astype(int)
            if (hi2 - lo2 < 2).any():
                continue
            im = np.zeros((hi2[1] - lo2[1], hi2[0] - lo2[0]), np.uint8)
            cv2.polylines(im, [np.round((m[u0 : u1 + 1] - lo2) * 16).astype(np.int32)], False, int(255 * f2), wide, cv2.LINE_AA, 4)
            s = np.s_[lo2[1] : hi2[1], lo2[0] : hi2[0]]
            out[s] = np.maximum(out[s], im / 255.0 * (k.part[s] == k.part[y, x]))
    return out


def occlusion(look, target, step=4, rays=40, far=0.10, seed=1):
    """how much of the surroundings each texel sees, 0..1. target: (v, f) of everything around"""
    import trimesh, cv2
    from trimesh.ray.ray_pyembree import RayMeshIntersector

    R = RayMeshIntersector(trimesh.Trimesh(target[0], target[1], process=False))
    m = look.mask[::step, ::step]
    ys, xs = np.nonzero(m)
    p, n = look.P[::step, ::step][ys, xs].astype(float), look.N[::step, ::step][ys, xs].astype(float)
    rng = np.random.default_rng(seed)
    tot = np.zeros(len(p))
    for _ in range(rays):
        d = unit(n * 1.02 + unit(rng.normal(size=p.shape)))
        tri, ray, loc = R.intersects_id(p + n * 0.0010, d, multiple_hits=False, return_locations=True)
        if len(ray):
            tot[ray] += np.clip(1 - np.linalg.norm(loc - p[ray], axis=1) / far, 0, 1) ** 0.7
    a = np.ones(m.shape, F32)
    a[ys, xs] = 1 - tot / rays
    a = C.bleed(a, m)
    w = gaussian_filter(m.astype(F32), 0.8)
    a = np.where(m, gaussian_filter(a * m, 0.8) / np.maximum(w, 1e-3), a)
    a = C.bleed(a, m)
    return np.clip(cv2.resize(a.astype(F32), look.mask.shape[::-1], interpolation=cv2.INTER_LINEAR), 0, 1)


def leather(k, scan, seed, scale=1.0):
    """colour (1 is the mean), slope and roughness of the scanned leather, laid over the flat patterns, and larger patches so that nothing looks even"""
    S = k.size
    g = np.stack(np.meshgrid(np.arange(S), np.arange(S)), -1) / k.px
    a = scan.at(g, 1 / k.px, 0, scale)
    big = noise(k.P, 0.045, seed, 3)
    return np.clip(a[..., 0], 0.4, 1.8), a[..., 1:3], a[..., 3], big


def tread(k, seed=3):
    """The rubber under her feet. She turns on the ball and lands on the outer edge of the heel: there the pattern is ground down and smooth. Dust and grease sit in the grooves, turning marks and cuts run over it, chips of steel and small stones are stuck in it.
    The arch never touches the ground and carries her sign and the size. Returns where the soles are, and there the height in metres, colour, roughness, metal and shade"""
    m = k.kind == 3
    p = k.P[m]
    z = p[:, 2]
    left = k.foot[m] == 1
    rim = distance_transform_edt(np.pad(m, 1))[1:-1, 1:-1][m] / k.px  # how far from the edge of the sole
    u = p[:, 0] - np.where(left, 0.1155, -0.1155)  # as somebody reads it who looks at the sole
    x = np.where(left, -u, u)  # toward the other foot
    big, mid, small, tiny = noise(p, 0.045, seed + 31, 3), noise(p, 0.016, seed + 32, 3), noise(p, 0.0045, seed + 33, 3), noise(p, 0.0011, seed + 34, 2)
    spot = lambda x0, z0, a, b: np.exp(-(((x - x0) / a) ** 2) - ((z - z0) / b) ** 2)
    wave = lambda a: np.abs(a % 1 - 0.5) * 2
    groove = lambda d, w: smooth(w * 0.5, w * 0.5 + 0.0006, np.abs(d))
    # ground down: ball, big toe, outer edge of the heel. She stands with the right foot behind and turns on it
    ball = spot(0.004, 0.054, 0.038, 0.034)
    worn = np.max([ball, 0.90 * spot(0.012, 0.110, 0.028, 0.020), 0.95 * spot(-0.024, -0.108, 0.028, 0.026), 0.55 * spot(-0.040, 0.050, 0.014, 0.050)], 0)
    worn = np.clip(worn * np.where(left, 1.10, 1.35) + mid * 0.24 + small * 0.12 - 0.14, 0, 1)
    # the pattern: zigzag, a turning circle under the ball, a smooth rim, two lines where the sole bends, ribs in the arch. 1 is rubber, 0 is groove
    r = np.hypot(x, z - 0.052)
    lines = np.where(r < 0.0245, wave(r / 0.0050), wave((z + 0.0076 * wave(x / 0.0180)) / 0.0066))
    sharp, soft = smooth(0.30, 0.52, lines), 0.55 + 0.45 * smooth(0.0, 0.75, lines)
    tr = mix(sharp, soft, worn)
    bend = lambda z0: z - z0 + 2.6 * x * x
    tr = tr * groove(r - 0.0250, 0.0014) * groove(bend(0.0915), 0.0016) * groove(bend(0.0140), 0.0016)
    arch = smooth(-0.0585, -0.0580, z) * smooth(0.0065, 0.0060, bend(0.0))
    tr = mix(tr, 0.62 * smooth(0.25, 0.60, wave(x / 0.0046)), arch) * groove(z + 0.0590, 0.0016)
    tr = mix(np.where(rim < 0.0062, 1.0, tr), 0, 1 - groove(rim - 0.0066, 0.0014))
    # a plate in the arch: her sign and the size
    pu, pv = u - np.where(left, 0.0125, -0.0125), z + 0.0265
    q = np.stack([np.abs(pu) - 0.0125, np.abs(pv) - 0.0165], 1)
    plate = 0.0055 - np.hypot(*np.maximum(q, 0).T) - np.minimum(q.max(1), 0)
    ink = lambda d: np.clip(d * k.px + 0.5, 0, 1)

    def stroke(a, b, w):
        a, b = np.array(a), np.array(b)
        s = np.stack([pu, pv], 1) - a
        t = np.clip(s @ (b - a) / ((b - a) ** 2).sum(), 0, 1)[:, None]
        return ink(w / 2 - np.linalg.norm(s - t * (b - a), axis=1))

    at = lambda a, b: (-0.0066 + a * 0.0074, -0.0172 + b * 0.0082)
    four = np.max([stroke(at(0.50, 1), at(0, 0.32), 0.0013), stroke(at(0, 0.32), at(0.78, 0.32), 0.0013), stroke(at(0.56, 0.62), at(0.56, 0), 0.0013)], 0)
    zero = ink(0.00065 - np.abs(np.hypot((pu - 0.0040) / 0.76, pv + 0.0131) - 0.0035) * 0.86)
    sign = np.zeros(len(p))
    for a, long in ((-0.42, 0.0165), (0, 0.0205), (0.42, 0.0165)):  # three slim blades, spread out from one point above
        along, across = pu * np.sin(a) + (0.0172 - pv) * np.cos(a), np.abs(pu * np.cos(a) - (0.0172 - pv) * np.sin(a))
        t = (along - 0.0046) / (long - 0.0046)
        sign = np.maximum(sign, ink(0.0019 * np.minimum(t / 0.30, (1 - t) / 0.70) - across))
    raised = np.max([sign, four, zero, ink(0.0006 - np.abs(plate - 0.0008))], 0)
    on = ink(plate)
    tr = mix(tr, 0.10 + 0.42 * raised, on)
    # marks: turning marks round the ball, straight scratches, cuts, bites out of the rubber
    turn = np.abs(np.arctan2(x, z - 0.052))
    arcs = smooth(0.20, 0.62, noise(np.stack([r, turn * 0.0010, 0 * r + left], 1), 0.0007, seed + 41, 2)) * np.clip(ball * 1.5 + spot(0.012, 0.110, 0.028, 0.020), 0, 1)
    where = np.zeros(m.shape, F32)
    where[m] = (0.04 + worn) * (1 - on) * (1 - 0.9 * arch)
    thin = scratches(k, seed + 42, where, 900, (0.003, 0.016))[m]
    cut = scratches(k, seed + 43, where, 26, (0.006, 0.018), 2)[m]
    bite = smooth(0.50, 0.66, noise(p, 0.0042, seed + 44, 2) + 0.10 * worn) * (1 - arch) * smooth(0.004, 0.008, rim)
    H = 0.0021 * tr * (1 - 0.55 * worn * (1 - arch)) - bite * tr * 0.0007 - cut * 0.0006 - thin * 0.00009 - arcs * 0.00007 + tiny * 0.00004 * (1 - 0.6 * worn) + small * 0.00005
    # colour: black rubber, grey where it is ground down, a film of dust, and in the grooves dry dust or black grease
    grease = smooth(-0.35, 0.25, noise(p, 0.026, seed + 45, 3))
    col = lin('212122') * (1 + mid * 0.22 + small * 0.16)[:, None]
    col = mix(col, lin('8f8b82'), sign * on * np.clip(0.70 + small * 0.6, 0, 0.9))
    col = mix(col, lin('6f6b64'), worn * smooth(0.45, 0.8, tr) * np.clip(0.70 + small * 0.6 + tiny * 0.3, 0, 1))
    film = np.clip(0.26 + big * 0.55 + mid * 0.40 + small * 0.25, 0, 1) * (1 - 0.65 * worn)
    col = mix(col, lin('756c60'), film * 0.38)
    pack = np.clip((1 - tr) * (0.95 + mid * 0.5) - 0.12, 0, 1)
    col = mix(col, mix(lin('82776a') * np.ones((len(p), 1)), lin('0d0c0b'), grease), pack * 0.85 * (1 - 0.5 * on))
    col = mix(col, lin('5d3b26'), smooth(0.10, 0.55, noise(p, 0.026, seed + 46, 3)) * (0.18 + 0.30 * pack))
    col = mix(col, lin('8a857b'), np.clip(arcs * 0.40 + thin * 0.24, 0, 0.6))
    col = mix(col, lin('121212'), np.clip(bite * tr * 0.75 + cut * 0.8, 0, 0.9))
    oil = smooth(0.30, 0.48, noise(p, 0.036, seed + 47, 2)) * (1 - 0.7 * on)
    col = col * (1 - 0.50 * oil)[:, None]
    rough = 0.70 + film * 0.20 + pack * 0.16 * (1 - grease) - pack * grease * 0.22 - worn * 0.20 + arcs * 0.08 + small * 0.05 - oil * 0.26
    # what got stuck in the grooves: chips of steel, small stones
    g = cells(p, 0.0115, seed + 48)
    grain = smooth(1.0, 0.72, g[:, 0] * 0.0115 / (0.0006 + 0.0010 * (g[:, 2] * 7.3 % 1))) * (g[:, 2] < 0.62) * smooth(0.55, 0.25, tr) * (1 - on)
    steel = grain * (g[:, 2] < 0.24)
    H = H + grain * 0.0007
    col = mix(col, np.where((g[:, 2] < 0.24)[:, None], lin('b4b0a8'), lin('8f8778') * (0.7 + 0.6 * (g[:, 2] * 3.1 % 1))[:, None]), grain * 0.92)
    rough = mix(rough, np.where(g[:, 2] < 0.24, 0.32, 0.80), grain)
    shade = (0.40 + 0.60 * np.clip(tr * 1.15, 0, 1)) * (1 - 0.35 * cut)
    return m, H, col, rough, steel, mix(shade, 1, grain * 0.6)


def paint(k, up, scan, seed=3):
    """height (metres), colour (linear), roughness, metal and a mask of dark corners"""
    P, t, c, L, run, S = k.P, k.t, k.c, k.L, k.run, k.size
    y, z = P[..., 1], P[..., 2]
    ac = np.abs(c)
    w = gap(t)
    hide = np.isin(k.kind, (0, 1, 6))
    shell = k.kind == 0
    tone, slope, dull, big = leather(k, scan, seed)
    H, cav = np.zeros((S, S), F32), np.ones((S, S), F32)
    fine_, mid = noise(P, 0.0045, seed + 1, 3), noise(P, 0.016, seed + 2, 3)
    side = smooth(0.010, -0.010, c)
    black, petrol, raw, pale, dust = lin('19191b'), lin('0a343b'), lin('40382f'), lin('6b6054'), lin('4c453c')
    col = np.ones((S, S, 3), F32) * black
    wear = np.zeros((S, S), F32)
    sewn = np.zeros((S, S), F32)
    far = np.full((S, S), -0.05, F32)
    line = lambda g, ok: np.where(ok, k.away(np.where(shell, g, 0)), far)
    cap = line(CAP + 0.012 - t, shell)
    start = up.line(OPEN) - 0.0115
    eye = np.where(shell, np.minimum(w + 0.0170 - ac, run - start), far)
    front = w + 0.0170 - np.hypot(np.maximum(start + w + 0.017 - run, 0), ac)
    eye = np.where(run < start + w + 0.017, np.where(shell, front, far), eye)
    heel = line(np.interp(-z, [0.048, 0.058, 0.075, 0.095, 0.115, 0.140], [0.000, 0.024, 0.048, 0.066, 0.078, 0.084]) - y, shell & (z < -0.040))
    strip = np.where(shell & (t > 6.3), 0.0085 - (L - ac), far)
    pet = line(np.interp(z, [-0.125, -0.095, -0.06, -0.02, 0.02, 0.05, 0.078], [0.118, 0.112, 0.098, 0.076, 0.050, 0.027, 0.000]) - y, shell & (z < 0.09))
    band = line(t - 10.50, shell & (t > 8))

    def lay(d, thick, along, colour=None, rows=(0.0024, 0.0052), step=0.0040):
        """an overlay with a rounded, worn edge and rows of stitches"""
        nonlocal H, col, wear, cav, sewn
        on = smooth(-0.0005, 0.0006, d)
        col = mix(col, colour, on) if colour is not None else col
        H = H + thick * on + thick * 0.22 * np.exp(-(((d - 0.0011) / 0.0009) ** 2))
        cav = cav * (1 - 0.60 * np.exp(-(((d + 0.0007) / 0.0008) ** 2)))
        wear = wear * (1 - 0.7 * on) + np.exp(-(((d - 0.0006) / 0.0008) ** 2)) * smooth(-0.15, 0.55, mid + fine_ * 0.5)
        for r in rows:
            h, m = thread(d, along, r, step)
            H = H + h
            sewn = np.maximum(sewn * (1 - on), m)
            cav = cav * (1 - 0.30 * np.exp(-(((d - r) / 0.0009) ** 2)))

    lay(pet, 0.0011, z * 1.12, petrol)
    lay(heel, 0.0014, y - z, black)
    lay(strip, 0.0010, y, black, (0.0022,))
    lay(eye, 0.0012, np.where(run < start + 0.012, ac, run), black)
    lay(cap, 0.0012, c, black * 1.05)
    sewn *= smooth(0.004, 0.011, L - ac)
    lay(band, 0.0008, c, black, (0.0024,))
    # creases: across the toes, over the instep, behind the ankle
    s = run + noise(P, 0.017, seed + 5, 2) * 0.0045
    bend = np.zeros((S, S), F32)
    for a, deep, wide, reach in (
        (0.0672, 0.0009, 0.0010, 0.040),
        (0.0705, 0.0018, 0.0013, 0.050),
        (0.0745, 0.0008, 0.0009, 0.034),
        (0.0838, 0.0017, 0.0013, 0.050),
        (0.0875, 0.0009, 0.0010, 0.038),
        (0.1520, 0.0011, 0.0015, 0.055),
        (0.1660, 0.0016, 0.0018, 0.060),
        (0.1790, 0.0018, 0.0018, 0.066),
        (0.1900, 0.0016, 0.0017, 0.070),
        (0.2010, 0.0012, 0.0015, 0.064),
    ):
        fall = np.exp(-((ac / reach) ** 4)) * smooth(0.006, 0.016, ac - w * (run > 0.09)) if a > 0.09 else np.exp(-((ac / reach) ** 4))
        x = (s - a) / wide
        bend += (-np.exp(-(x**2)) * deep + (np.exp(-(((x - 2.1) / 1.3) ** 2)) + np.exp(-(((x + 2.1) / 1.3) ** 2))) * deep * 0.55) * fall
    ribs = smooth(7.2, 7.7, t) * smooth(10.3, 9.8, t) * smooth(0.030, 0.045, ac) * shell
    q = (t - 7.3) / 0.46
    bend += ribs * 0.0013 * (np.abs(np.sin(np.pi * q)) ** 0.7 - 0.6)
    cav *= 1 - ribs * 0.45 * np.exp(-(((q - np.round(q)) / 0.09) ** 2))
    soft = np.clip(1 - 0.75 * smooth(0, 0.002, cap) - 0.7 * smooth(0, 0.002, heel), 0.1, 1) * shell
    H += bend * soft
    cav *= 1 - np.clip(-bend * soft / 0.0014, 0, 1) * 0.45
    fold = noise(np.stack([s * 9, c * 2.2, z * 2.2], -1), 0.05, seed + 7, 3)
    H += (fold * 0.00030 + big * 0.00035 + mid * 0.00012) * hide
    # the tongue: padded in ridges between the laces
    tongue = k.kind == 1
    H += tongue * 0.0005 * np.cos(run / 0.0085 * 2 * np.pi)
    col = np.where((tongue & (ac < w - 0.0014))[..., None], black * 0.85, col)
    # wear
    toe = smooth(0.095, 0.130, z) * smooth(0.050, 0.020, y)
    out = (side * 0.8 + 0.35) * smooth(0.09, 0.03, y)
    streak = noise(np.stack([P[..., 0] * 2 + P[..., 1] * 6, P[..., 1] * 4, P[..., 2] * 2.2], -1), 0.014, seed + 9, 4) * 0.75 + fine_ * 0.30
    rub = smooth(0.30, 0.72, streak * 0.80 + toe * 0.50 + out * 0.16 + big * 0.25 - 0.14) * shell
    high = np.clip(H / 0.0016 - 0.75, 0, 1) * smooth(-0.1, 0.5, fine_ + mid)
    wear = np.clip(wear * 0.9 + rub * (0.35 + 0.65 * toe) + high * 0.45, 0, 1) * hide
    col = col * np.clip(1 + (tone - 1) * 0.62 + big * 0.16 + mid * 0.10, 0.35, 2.2)[..., None]
    col = mix(col, raw * np.clip(tone, 0.6, 1.5)[..., None], wear * 0.62)
    col = mix(col, pale * np.clip(tone, 0.6, 1.5)[..., None], np.clip(wear * 1.6 - 0.95, 0, 1) * 0.55)
    col = mix(col, np.where((pet > 0)[..., None] & (eye < 0)[..., None] & (heel < 0)[..., None], lin('2c6a72'), lin('4a4a49')), sewn * 0.8)
    rough = np.clip(
        0.60
        + dull * 0.32
        + wear * 0.16
        + smooth(0, 0.002, pet) * smooth(0.001, -0.001, np.maximum(eye, heel)) * 0.08
        - (1 - wear) * 0.08 * smooth(0, 0.5, big)
        + fine_ * 0.04,
        0.30,
        0.95,
    )
    dirt = (
        np.clip(smooth(0.045, 0.002, y) * 0.80 + (1 - cav) * 0.60 + smooth(0, 0.003, pet) * 0.30, 0, 1) * smooth(-0.9, 0.8, mid * 0.5 + big * 0.8 + fine_ * 0.35) * hide
    )
    col = mix(col, dust, dirt * 0.34)
    rough = mix(rough, 0.92, dirt * 0.8)
    hit = shell * (toe * 2.5 + smooth(0.08, 0.02, y) * 0.8 + 0.12)
    nick = np.maximum(scratches(k, seed + 21, hit, 260, (0.003, 0.011), 1, (0, 38)), scratches(k, seed + 22, hit, 46, (0.006, 0.018), 1, (0, 30), (24, 0.0060)) * 0.9)
    col = mix(col, pale * 1.1, nick * 0.36 * shell)
    H = H - nick * 0.00012 * shell
    rough = mix(rough, 0.7, nick * 0.5 * shell)
    # rubber: a split line, ribs at the toe, notches along the lower edge
    rub_ = k.kind == 2
    a, hy, rz = k.X[..., 0], k.X[..., 1], k.X[..., 3]
    rise = 0.0070 * np.clip((rz - 0.070) / 0.064, 0, 2) ** 2
    e = hy - rise
    g = lambda x, s_: np.exp(-((x / s_) ** 2))
    toe2 = smooth(0.085, 0.10, rz)
    r = -0.0011 * g(e + 0.0036, 0.0007) - 0.0007 * g(e - rand_top(rz) + rise + 0.0035, 0.0006) * (1 - toe2)
    lug = np.abs((a / 0.0125) % 1 - 0.5) * 2
    r = r - 0.0016 * smooth(0.72, 0.84, lug) * smooth(-0.0046, -0.0054, e)
    r = r - 0.0008 * smooth(0.55, 0.8, np.abs((a / 0.0052) % 1 - 0.5) * 2) * toe2 * smooth(-0.0022, -0.0012, e) * smooth(0.0012, 0.0026, rand_top(rz) - hy)
    grit = noise(P, 0.0016, seed + 11, 2)
    H = np.where(rub_, r + grit * 0.00006 + mid * 0.0002, H)
    cav = np.where(rub_, 1 + np.clip(r / 0.0014, -1, 0) * 0.55, cav)
    scuff = smooth(0.15, 0.6, streak + 0.35 * toe2 + fine_ * 0.3)
    rubber = lin('2b2a28') * (1 + mid * 0.25 + fine_ * 0.12)[..., None]
    rubber = mix(rubber, lin('5a554c'), scuff * 0.60)
    rubber = mix(rubber, dust, np.clip(0.30 + (1 - cav) * 1.0 + mid * 0.6 + big * 0.4, 0, 1) * 0.62)
    rubber = mix(rubber, lin('1d1a17'), np.clip((1 - cav) * 1.3 - 0.25, 0, 1) * 0.5)
    col = np.where(rub_[..., None], rubber, col)
    rough = np.where(rub_, 0.82 + scuff * 0.08, rough)
    # the sole
    sole, *q = tread(k, seed)
    for a, b in zip((H, col, rough, cav), (q[0], q[1], q[2], q[4])):
        a[sole] = b
    # laces: flat braid
    lace = k.kind == 4
    l, b = k.X[..., 0], k.X[..., 1]
    br = np.sin(2 * np.pi * (l / 0.0021 + np.abs(b) * 0.9)) * 0.5 + 0.5
    pick = np.sin(2 * np.pi * b * 3.2) * 0.5 + 0.5
    H = np.where(lace, br * 0.00016 + pick * 0.00006, H)
    pull = lace & np.isin(k.part, [i for i, q in enumerate(k.names) if q == 'pull'])
    across = b * 0.0062
    dx, dy = np.abs(across) - 0.0042, np.abs(l - 0.0150) - 0.0095
    box, box_on = thread(np.where(pull, -np.maximum(dx, dy), -1), np.where(dx > dy, l, across), 0.0, 0.0034)
    H = H + box
    col = np.where(
        lace[..., None],
        mix(lin('2b2d2e'), lin('62676a'), br * 0.55 + pick * 0.15) * (np.where(pull, 0.55, 1) * (1 + mid * 0.35))[..., None],
        col,
    )
    col = np.where(lace[..., None], mix(col, dust, np.clip(mid * 0.6 + 0.1, 0, 0.5)), col)
    col = mix(col, lin('7d7462'), box_on * 0.85)
    rough = np.where(lace, 0.86, rough)
    cav = np.where(lace, (0.72 + 0.28 * br) * (1 - 0.35 * smooth(0.35, 0.5, np.abs(k.X[..., 2] - 0.5))), cav)
    # eyelets, and a dark ring of polish and dirt round each
    eyelet = k.kind == 5
    rr = k.X[..., 0]
    n2 = noise(P, 0.003, seed + 13, 2)
    steel = lin('9aa0a4') * (1 + n2 * 0.35)[..., None]
    steel = mix(steel, lin('3a332b'), smooth(0.0022, 0.0015, rr) * 0.9 + smooth(0.0033, 0.0038, rr) * 0.5)
    col = np.where(eyelet[..., None], steel, col)
    rough = np.where(eyelet, np.clip(0.36 + n2 * 0.2, 0.2, 0.7), rough)
    metal = np.where(eyelet, 1.0 - smooth(0.0021, 0.0015, rr) * 0.8, 0.0)
    metal[sole] = q[3]
    cav = np.where(eyelet, smooth(0.0010, 0.0024, rr) * 0.8 + 0.2, cav)
    return (
        H.astype(F32),
        np.clip(col, 0.002, 0.9).astype(F32),
        np.clip(rough, 0.08, 1).astype(F32),
        metal.astype(F32),
        np.clip(cav, 0, 1).astype(F32),
        slope * np.where(hide, 0.34 - 0.14 * wear, 0)[..., None],
    )


def bake(name, mat, parts, size, painter, around, jn, w, rays=40, far=0.10, apart=None):
    """flat patterns to one picture, painting, occlusion, and everything saved. painter(look) gives what paint() gives. around: (v, f) of what else throws shade. w: function(part) -> weights
    apart: (piece, material, kinds) for patterns that lie in the same picture but become a piece of their own"""
    import time

    T = time.time()
    px = arrange(parts, size)
    v, f, n = shaded(parts)
    uv = np.concatenate([p['uv'] for p in parts])
    k = Look(parts, size, px)
    k.names = [p['name'] for p in parts]
    print('laid out', round(time.time() - T, 1))
    H, col, rough, metal, cav, slope = painter(k)
    print('painted', round(time.time() - T, 1))
    m = k.mask
    N = C.bump(k.P, k.N, H, m)
    nm = C.normal_map(v, f, uv, n, N, m) * 2 - 1
    nm[..., 0] -= slope[..., 0]
    nm[..., 1] += slope[..., 1]
    nm[..., 2] = np.maximum(nm[..., 2], 0.05)
    nm = C.bleed(unit(nm).astype(F32), m, 24)
    nm[(nm == 0).all(-1)] = (0, 0, 1)
    print('normals', round(time.time() - T, 1))
    V, F = np.concatenate([v] + [a for a, _ in around]), np.concatenate([f] + [b + o for (_, b), o in zip(around, np.cumsum([len(v)] + [len(a) for a, _ in around]))])
    ao = occlusion(k, (V, F), 4, rays, far) * cav
    pad = lambda x: C.bleed(x.astype(F32), m, 24)
    C.write(mat + '_color.png', C.srgb(pad(col)))
    C.write(mat + '_normal.png', nm * 0.5 + 0.5)
    C.write(mat + '_orm.png', np.stack([pad(ao), pad(rough), pad(metal)], -1))
    own = apart[2] if apart else ()
    for piece, stuff, q in ((name, mat, [p for p in parts if p['kind'] not in own]), *([(apart[0], apart[1], [p for p in parts if p['kind'] in own])] if apart else [])):
        off = np.cumsum([0] + [len(p['v']) for p in q])
        C.save(
            piece,
            v=np.concatenate([p['v'] for p in q]).astype(F32),
            f=np.concatenate([p['f'] + o for p, o in zip(q, off)]).astype(np.int32),
            n=np.concatenate([p['n'] for p in q]).astype(F32),
            uv=np.concatenate([p['uv'] for p in q]).astype(F32),
            mat=stuff,
            jn=np.array(jn),
            w=np.concatenate([w(p) for p in q]).astype(F32),
            part=np.concatenate([np.full(len(p['v']), i) for i, p in enumerate(q)]),
            parts=np.array([p['name'] for p in q]),
        )
    print(name, 'triangles', len(f), 'seconds', round(time.time() - T, 1))
    return k


JOINTS = ['calf_r', 'foot_r', 'ball_r', 'calf_l', 'foot_l', 'ball_l']


def weights(p):
    """the ring of a place says how much it goes with the shin, the heel stays on the sole; the toes bend at the ball"""
    v = p['v']
    t = p['x'][:, 0] if p['kind'] in (0, 1, 6) else p.get('ring', np.zeros(len(v)))
    calf = smooth(5.5, 8.5, t) * smooth(0.040, 0.118, v[:, 1])
    toe = smooth(0.046, 0.080, v[:, 2]) * (1 - calf)
    w = np.stack([calf, 1 - calf - toe, toe], 1)
    return np.concatenate([w, 0 * w] if p.get('foot', 0) == 0 else [0 * w, w], 1)


def ring_of(parts, up):
    """laces and eyelets move exactly like the leather under them"""
    tree = cKDTree(up.G.reshape(-1, 3))
    for p in parts:
        if p['kind'] in (4, 5):
            p['ring'] = up.t[tree.query(p['v'] * [-1 if p['foot'] else 1, 1, 1])[1] // up.cols]
    return parts


def legs(b, low=0.60):
    f = b['tri']
    return b['v'], f[(b['v'][f][:, :, 1] < low).any(1)]


def main(size=2048):
    from clothes_scans import Scan

    up, form, parts = build()
    parts = ring_of(parts + mirror(parts), up)
    b = fine(1)
    around = [legs(b, 0.45)]
    for g in ('guards', 'guards_metal'):
        if os.path.exists(os.path.join(C.PIECES, g + '.npz')):
            d = C.load(g)
            around.append((d['v'].astype(float), d['f']))
    k = bake('boots', 'leather_boots', parts, size, lambda k: paint(k, up, Scan('brown_leather')), around, JOINTS, weights, apart=('soles', 'leather_soles', (2, 3)))
    q = b['v'][b['quads']]
    ids = np.nonzero((q[..., 1] < 0.170).all(1))[0]
    np.save(os.path.join(C.CACHE, 'cover_boots.npy'), ids)
    print('hidden faces of the body', len(ids))
    return k


if __name__ == '__main__':
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 2048)
