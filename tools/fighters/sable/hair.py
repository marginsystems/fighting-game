"""Sable's hair: the left side is shaved, the rest is combed back from a clean parting, tied with a cord and braided into one long heavy braid.
A flow field runs over the scalp from the hairline to the root of the braid. Everything (a dark ground, the layers of strand cards, single loose hairs) follows it.
Places on the skull are written in centimetres of the ICT head (to her right, up, forward) and are laid onto the finished `head` piece, wherever that is and however large.
This script works with x = forward, y = up, z = to her right. What it reads is turned into that by `inner`, what it saves is turned back by `pack.turn`.
Run it again after every change of the head: `python3 hair.py` (15 seconds), or with `fast` when the pictures can stay as they are."""
import sys
import numpy as np
from common import *
from pack import fine, turn
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter, map_coordinates, minimum_filter
from scipy.spatial.transform import Rotation

Q, T = 720, 64                       # the flow grid: places along the hairline, steps along a hair
unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-20)
mix = lambda a, b, t: a + (b - a) * t
inner = lambda v: np.stack([v[..., 2], v[..., 1], -v[..., 0]], -1)


# ---- the skull
# places on her finished skin (to her right, up, forward), by which the script finds the head again
MARKS = [(0.18, 0.59, 12.97), (-0.04, 9.65, -7.88), (-5.93, -1.93, -0.44), (2.44, 12.71, 5.79), (6.28, 0.88, 1.11), (-7.44, 9.19, 1.06), (0.95, -7.19, 5.63), (0.62, 0.25, -6.73), (7.12, 9.76, -1.93), (-3.87, 7.35, 9.07), (5.49,
         5.19, 8.36), (-1.46, 14.28, -1.36), (-6.19, 4.48, -5.25), (-5.84, -0.17, 7.43), (4.57, -1.83, 8.15), (4.88, 5.34, -6.60), (-2.25, -4.43, 10.20), (-3.66, 12.59, 4.64), (-4.58, -5.33, 4.33), (-5.48, 10.81, -4.27), (6.82,
         8.82, 4.01), (-6.84, 4.73, 4.74), (1.57, 8.91, 9.76), (3.18, 12.61, -4.47), (4.50, -1.97, -3.20), (4.06, 13.43, 0.81), (-4.16, -0.26, -5.00), (-1.90, 4.96, -8.25), (-1.65, 2.97, 9.04), (5.27, -4.51, 4.24), (7.77, 5.32,
         -0.31), (6.83, 1.57, 5.91), (2.10, -5.67, 9.79), (2.57, 2.02, 9.32), (-7.77, 5.51, -1.11), (-6.00, 8.88, 5.68)]


class Skull:
    def __init__(self):
        import trimesh
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        d = load('head'); self.v, self.f = v, f = inner(d['v'].astype(float)), d['f']; self.ray = RayMeshIntersector(trimesh.Trimesh(v, f, process=False)); top = v[:, 1].max(); mid = np.array([np.median(v[v[:, 1] > top - .012][:, 0]), top - .062, 0])
        def far(d): p, _, _ = self.ray.intersects_location(mid[None], np.array(d, float)[None], multiple_hits=True); q = np.linalg.norm(p - mid, axis=1); return p[q < .14][q[q < .14].argmax()]
        a = np.array(MARKS)[:, ::-1]; lo, hi = far([-1, 0, 0])[0], far([1, 0, 0])[0]; k = (hi - lo) / 19.3; self.M, self.o = self.lay(a, v, f, np.eye(3) * k, np.array([(lo + hi) / 2 - k, top - k * 14.5, 0])); self.c = self.at([0, 5.5, .5])
        k = np.cbrt(np.linalg.det(self.M)); print('skull: 1 cm is', k.round(5), 'm, origin', self.o.round(4), 'turned by', np.degrees(np.arccos(np.clip((np.trace(self.M / k) - 1) / 2, -1, 1))).round(2), 'degrees, off by', (self.off * 1000).round(2), 'mm')

    def lay(self, a, v, f, M, o):
        """lays the marks onto the skin: one size, one turn, one place"""
        from scipy.spatial import cKDTree
        from scipy.spatial.transform import Rotation
        rng = np.random.default_rng(1); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); w = np.linalg.norm(g, axis=1); i = rng.choice(len(f), 300000, p=w / w.sum()); r = np.sort(rng.random((len(i), 2)), 1); q = v[f[i, 0]] * r[:, :1] + v[f[i, 1]] * (r[:, 1:] - r[:, :1]) + v[f[i, 2]] * (1 - r[:, 1:]); n = unit(g[i]); tree = cKDTree(q)
        for _ in range(80):
            p = a @ M.T + o; _, j = tree.query(p); m = n[j]; c = p.mean(0); x = p - c; y = np.linalg.lstsq(np.concatenate([np.cross(x, m), m, (x * m).sum(1)[:, None]], 1), ((q[j] - p) * m).sum(1), rcond=None)[0]; R = Rotation.from_rotvec(y[:3]).as_matrix() * (1 + y[6]); M, o = R @ M, R @ (o - c) + c + y[3:6]
        self.off = np.abs(((q[j] - p) * m).sum(1)).max(); return M, o

    def at(self, p): return np.asarray(p, float)[..., ::-1] @ self.M.T + self.o
    def dir(self, p): return unit(self.at(p) - self.c)

    def radius(self, d):
        """how far the skin is from the middle of the skull along the directions d (the first skin met from inside, so that ears do not count)"""
        s = d.shape[:-1]; d = d.reshape(-1, 3); r = np.full(len(d), np.nan)
        p, i, _ = self.ray.intersects_location(np.tile(self.c, (len(d), 1)), d, multiple_hits=True); q = np.linalg.norm(p - self.c, axis=1); ok = q > .045
        order = np.argsort(-q[ok]); r[i[ok][order]] = q[ok][order]; r[np.isnan(r)] = np.nanmedian(r); return r.reshape(s)


# ---- hairline and parting, once around: to her right, up, forward
LINE = [(-3.0, 11.3, 8.75), (-1.81, 10.58, 8.64), (-.34, 10.51, 9.01), (1.50, 10.48, 8.83), (3.10, 10.23, 8.39), (4.47, 9.64, 7.80), (5.49, 8.77, 7.13), (6.19, 7.75, 6.34), (6.66, 6.67, 5.51), (6.92, 5.67, 4.86), (7.1, 4.9, 4.6), (7.2, 4.2, 3.6), (7.3, 3.6, 2.9), (7.3, 3.3, 2.1),
        (7.3, 3.45, 1.2), (7.3, 3.7, .4), (7.25, 3.7, -.5), (7.15, 3.15, -1.45), (7.1, 1.9, -2.0), (6.9, .3, -2.4), (6.5, -1.5, -3.0), (5.6, -3.4, -4.6), (4.2, -4.8, -5.8), (2.2, -5.6, -6.5), (0, -5.9, -6.7), (-2.0, -5.4, -6.6), (-3.2, -4, -6.4),
        (-3.6, -2, -6.7), (-3.7, 0, -7.2), (-3.7, 2.5, -7.8), (-3.7, 5, -8.1), (-3.65, 7.5, -7.8), (-3.6, 10, -6.6), (-3.55, 12.2, -4.4), (-3.5, 13.5, -1.8), (-3.5, 13.9, .8), (-3.5, 13.5, 3.6), (-3.5, 12.45, 6.1), (-3.42, 11.85, 7.55)]
KNOT = (0, 1.9, -8.3)                # where the braid begins


class Flow:
    """S[q, t]: directions from the middle of the skull. t = 0 at the hairline, 1 at the braid"""
    def __init__(self, k):
        self.k = k; p = k.dir(LINE); b = self.b = k.dir(KNOT); n = len(p); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(p, -1, 0) - p, axis=1))])
        cs = CubicSpline(s, np.concatenate([p, p[:1]]), bc_type='periodic'); fine = np.linspace(0, s[-1], 6001)[:-1]; line = unit(cs(fine))
        w = np.interp(fine, s, [*[1 if i < 26 and i != 0 else .25 for i in range(n)], .25]); rng = np.random.default_rng(3)       # the hairline is not drawn with a ruler
        wob = sum(a * np.sin(2 * np.pi * (f * fine / s[-1] + rng.random())) for f, a in ((11, .011), (17, .010), (29, .009), (41, .007), (67, .007), (113, .007), (181, .006))) * w
        side = unit(np.cross(line, np.roll(line, -1, 0) - np.roll(line, 1, 0))); line = unit(line + side * wob[:, None])
        go = self.field(line); tan = unit(np.roll(line, -1, 0) - np.roll(line, 1, 0)); flux = np.abs((np.cross(line, tan) * go).sum(1)) + .13 + .5 * np.interp(fine, s, [*[1 if 12 < i < 18 else 0 for i in range(n)], 0]); cum = np.concatenate([[0], np.cumsum(flux)])
        pick = np.interp(np.arange(Q) / Q * cum[-1], cum, np.arange(len(line) + 1)); i = pick.astype(int) % len(line); g = (pick - pick.astype(int))[:, None]; d = unit(line[i] * (1 - g) + line[(i + 1) % len(line)] * g)
        self.where = np.interp(pick / len(line) * s[-1], s, np.arange(n + 1))                  # which point of LINE a hair starts at
        path = [d]; stop = np.radians(11.5); live = np.arccos(np.clip(d @ b, -1, 1)) > stop
        for _ in range(420):
            h = np.radians(.55); a = self.field(d); m = self.field(unit(d + a * h / 2)); e = unit(d + m * h); d = np.where(live[:, None], e, d); path.append(d); live = live & (np.arccos(np.clip(d @ b, -1, 1)) > stop)
            if not live.any(): break
        path = np.stack(path, 1); r = k.radius(path); P = path * r[..., None]; L = np.concatenate([np.zeros((Q, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1), 1)], 1)
        self.len = L[:, -1]; self.S = np.empty((Q, T, 3)); self.s = np.linspace(0, 1, T)[None] * self.len[:, None]
        for q in range(Q):
            for c in range(3): self.S[q, :, c] = np.interp(self.s[q], L[q], path[q, :, c])
        self.S = unit(self.S); self.R = gaussian_filter(k.radius(self.S), (1.5, 1), mode=('wrap', 'nearest'))
        up = unit(np.array([0, 1., 0]) - b * b[1]); right = np.cross(up, b); e = self.S[:, -1]; self.az = np.arctan2(e @ right, e @ up)   # side from which a hair reaches the braid: 0 above, pi/2 her right
        print('flow', 'lengths', np.round(np.percentile(self.len, [0, 25, 50, 75, 100]) * 100, 1), 'cm')

    def field(self, d):
        b = self.b; ang = np.degrees(np.arccos(np.clip(d @ b, -1, 1)))[:, None]; tob = unit(b - d * (d @ b)[:, None]); back = np.array([-1., -.12, 0]); back = unit(back - d * (d @ back)[:, None])
        a = .16 + .84 * smooth(112, 48, ang); lat = (d[:, 2:3] * 10.6 + 3.5); push = np.array([0, 0, 1.]); push = push - d * d[:, 2:3]
        ear = self.k.dir((7.4, 1.3, -.5)); near = np.degrees(np.arccos(np.clip(d @ ear, -1, 1)))[:, None]; away = unit(d - ear * (d @ ear)[:, None])
        return unit(tob * a + back * (1 - a) + push * 1.30 * np.exp(-np.maximum(lat, 0) / 1.5) * smooth(35, 60, ang) + away * 1.5 * smooth(31, 17, near))

    def sample(self, A, q, t):
        """A[Q, T, ...] at broken places. q runs round"""
        q = np.asarray(q, float) % 1 * Q; t = np.clip(np.asarray(t, float), 0, 1) * (T - 1); i = q.astype(int) % Q; j = np.minimum(t.astype(int), T - 2); u = (q - np.floor(q)); v = t - j
        if A.ndim > 2: u, v = u[..., None], v[..., None]
        return (A[i, j] * (1 - u) + A[(i + 1) % Q, j] * u) * (1 - v) + (A[i, j + 1] * (1 - u) + A[(i + 1) % Q, j + 1] * u) * v


# ---- the braid hangs free behind the back
class Rope:
    """the middle line of the braid: from the back of the head over the shoulder blades, then straight down, always with air between it and her back"""
    TAIL, END, AIR, HALF = .075, 1.055, .015, .0225                          # loose end, height of the tip, air at the shoulder blades, half its depth at the top
    def __init__(self, k, flow):
        b = fine(1); v = inner(b['v']); m = (np.abs(v[:, 2]) < .036) & (v[:, 1] > .95) & (v[:, 1] < 1.60); y = np.linspace(.95, 1.60, 131); back = np.array([v[m & (np.abs(v[:, 1] - h) < .012)][:, 0].min() for h in y]); hang = np.minimum.accumulate(back[::-1])[::-1]       # as far out as the furthest place above
        out = lambda h: np.interp(h, y, hang) - self.AIR - self.HALF * mix(.75, 1, smooth(1.0, 1.5, h)); root = k.c + flow.b * (k.radius(flow.b[None])[0] + .016); taut = lambda h: np.interp(h, [1.40, root[1]], [out(1.40), root[0] - .010]); p = np.array([root, *[[min(out(h), taut(h)) if h > 1.40 else out(h), h, 0] for h in (root[1] - .060, root[1] - .135, 1.40, 1.32, 1.22, 1.12, 1.0)]])        # taut between head and shoulder blades, then free
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); c = CubicSpline(s, p); x = np.linspace(0, s[-1], 4000); q = c(x); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); self.L, self.y = L, q; self.LONG = np.interp(-self.END, -q[:, 1], L) - self.TAIL
        n = 8; self.joint = np.linspace(0, self.LONG + self.TAIL, n + 1); self.names = [f'sim_braid_{i}_0' for i in range(n)]; self.up = ['Head'] + self.names[:-1]; self.m = np.tile(np.eye(4), (n, 1, 1))
        for i in range(n):                                                   # for the pack's space: -y runs down the braid, z to her front
            a, b = turn(self.at(self.joint[i:i + 2])); Y = unit(a - b); Z = np.array([0, 0, 1.]); Z = unit(Z - Y * (Z @ Y)); self.m[i, :3, 0] = np.cross(Y, Z); self.m[i, :3, 1] = Y; self.m[i, :3, 2] = Z; self.m[i, :3, 3] = a
        gap = (np.interp(np.linspace(1.08, 1.5, 60), q[::-1, 1], q[::-1, 0]) + self.HALF - np.interp(np.linspace(1.08, 1.5, 60), y, back)) * -100; print('braid', (self.LONG * 100).round(1), 'cm and a loose end of', self.TAIL * 100, 'cm, air to her back', gap.min().round(1), 'to', gap.max().round(1), 'cm')
    def at(self, s): return np.stack([np.interp(s, self.L, self.y[:, i]) for i in range(3)], -1) + np.where(np.asarray(s)[..., None] < 0, 1, 0) * np.asarray(s)[..., None] * unit(self.y[1] - self.y[0])
    def frame(self, s):
        a = unit(self.at(np.asarray(s) + .002) - self.at(np.asarray(s) - .002)); z = np.broadcast_to(np.array([0, 0, 1.]), a.shape); out = unit(np.cross(a, z)); out = np.where((out[..., :1] > 0), -out, out); return a, out, z   # along, away from the back, to her right
    def weights(self, s):
        """head and the eight bones at length s"""
        s = np.asarray(s, float).ravel(); mid = (self.joint[1:] + self.joint[:-1]) / 2; w = np.zeros((len(s), 9)); i = np.clip(np.searchsorted(mid, s) - 1, -1, 7)
        for j in range(len(s)):
            k = i[j]
            if k < 0: w[j, 1] = 1
            elif k >= 7: w[j, 8] = 1
            else: t = (s[j] - mid[k]) / (mid[k + 1] - mid[k]); t = t * t * (3 - 2 * t); w[j, 1 + k] = 1 - t; w[j, 2 + k] = t
        h = 1 - smooth(-.005, .045, s); w *= (1 - h)[:, None]; w[:, 0] += h; return w

    def bend(self, root, angle, axis=None, rng=None):
        """the braid as far round as the game lets it go: the first link turned by root, every other one by angle against the link above it. Round one axis, one way and the other in turn, or with rng each link its own way.
        The bones follow as in the game (Sim.write): each turns with the one above it, then by the shortest way to its own link. What it returns moves places, their normals and their weights there, in the pack's space"""
        p = self.m[:, :3, 3]; n = len(p); d = unit(np.diff(p, axis=0)); axis = None if rng else self.m[0, :3, :3] @ np.array(axis, float); T, q, now = [], [p[0]], d[0]
        for k in range(n):
            if k < n - 1: a = rng.normal(0, 1, 3) if rng else axis; side = unit(a - now * (a @ now)); now = Rotation.from_rotvec(side * (angle * (-1) ** k if k else root)).apply(now)          # the last bone has no link of its own
            up = T[-1] if k else np.eye(3); e = up @ d[min(k, n - 2)]; c = np.cross(e, now); T.append(Rotation.from_quat([*c, 1 + e @ now]).as_matrix() @ up)
            if k: q.append(q[-1] + T[k - 1] @ (p[k] - p[k - 1]))
        return lambda v, n_, w: (w[:, :1] * v + sum(w[:, k + 1:k + 2] * (q[k] + (v - p[k]) @ T[k].T) for k in range(n)), unit(w[:, :1] * n_ + sum(w[:, k + 1:k + 2] * (n_ @ T[k].T) for k in range(n))))


# ---- collecting triangles
class Mesh:
    def __init__(self): self.v, self.n, self.uv, self.f, self.w, self.o = [], [], [], [], [], 0
    def add(self, v, n, uv, f, w=None):
        v = np.asarray(v, float).reshape(-1, 3); k = len(v)
        if w is None: w = np.zeros((k, 9)); w[:, 0] = 1
        self.v.append(v); self.n.append(unit(np.asarray(n, float).reshape(-1, 3))); self.uv.append(np.asarray(uv, float).reshape(-1, 2)); self.f.append(np.asarray(f) + self.o); self.w.append(w); self.o += k
    def strip(self, P, N, uv, w=None): r, c = P.shape[:2]; self.add(P, N, uv, grid_faces(r, c), w)
    def tris(self): return sum(len(f) for f in self.f)
    def save(self, name, mat, rope):
        v, n, uv, f, w = np.concatenate(self.v), np.concatenate(self.n), np.concatenate(self.uv), np.concatenate(self.f), np.concatenate(self.w)
        if mat.startswith('hair'): assert uv[:, 1].min() > -1e-6 and uv[:, 1].max() < 1 + 1e-6, 'a strand that runs out of its picture'; uv[:, 1] = inside(uv[:, 1])
        g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); bad = (g * n[f].mean(1)).sum(1) < 0; f[bad] = f[bad][:, ::-1]; f = f[np.linalg.norm(g, axis=1) > 1e-12]      # faces look the way their normals do
        used = np.unique(f); at = np.zeros(len(v), int); at[used] = np.arange(len(used)); v, n, uv, w, f = v[used], n[used], uv[used], w[used], at[f]; t, sign = tangents(v, f, uv, n); save(name, v=turn(v).astype(F32), f=f.astype(np.int32), n=turn(n).astype(F32), uv=uv.astype(F32), tan=np.concatenate([turn(t), -sign[:, None]], 1).astype(F32), mat=mat, jn=np.array(['Head'] + rope.names), w=w.astype(F32), bn=np.array(rope.names), bp=np.array(rope.up), bm=rope.m)


# ---- the drawn strands. One picture, strips side by side: (from px, to px, kind)
A = 2048
STRIPS = {'dense': [(0, 300), (304, 604), (608, 908)], 'mid': [(912, 1092), (1096, 1276), (1280, 1460)], 'thin': [(1464, 1584), (1588, 1708)], 'baby': [(1712, 1800), (1804, 1892), (1896, 1988)], 'line': [(1994, 2000), (2004, 2010)]}
SHORT = 1008                         # the short hairs end at this line
EDGE = .012                          # nothing uses the first and the last bit of a picture along the strands: there the game holds its own fine strand pattern still, and it can fall apart into black and white dots
LOBES = .90                          # so much of the braid's picture belongs to its three lobes, then comes a dark strip for its core and a light one for its loose end


def inside(v): return EDGE + (1 - 2 * EDGE) * np.asarray(v, float)


def outside(H): return (((np.arange(H) + .5) / H - EDGE) / (1 - 2 * EDGE))          # the other way: for every row of a picture the place along the strand, 0 to 1


@njit(cache=True)
def _draw(W, H, x0, x1, xc, pull, wave, freq, phase, va, vb, hw, lum, dep, tip, root, wrap, col, lay, nx, slope, cov, start=.25, bend=None):
    """paints strands from the deepest to the highest. All sizes in pixels, H rows from root to tip"""
    for i in range(len(x0)):
        last = 0.
        for y in range(H):
            v = (y + .5) / H
            if v < va[i] or v > vb[i]: continue
            p = v * pull[i]; x = x0[i] + (x1[i] - x0[i]) * v; x = x + (xc[i] - x) * p
            if bend is not None: x += bend[i] * np.exp(-v / .040)
            for k in range(freq.shape[1]): x += wave[i, k] * np.sin(6.2831853 * (freq[i, k] * v + phase[i, k]))
            r = hw[i] * min(1., (v - va[i]) / root[i] + start) * min(1., ((vb[i] - v) / tip[i]) ** .8 + .04); sl = x - last if last != 0 else 0.; last = x
            for q in range(int(np.ceil(x - r)), int(np.floor(x + r)) + 1):
                z = q
                if wrap: z = q % W
                elif q < 0 or q >= W: continue
                col[y, z] = lum[i]; lay[y, z] = dep[i]; nx[y, z] = (q - x) / max(r, .5); slope[y, z] = sl; cov[y, z] = max(cov[y, z], min(1., (r + .5 - abs(q - x)) / min(max(.4 * r, 1.), 12.)))


def strands(W, H, n, rng, SS=4, width=(.7, 1.5), clumps=6, pull=(.0, .55), edge=1.4, wave=5., tips=(.80, 1.02), roots=.05, wrap=False, wander=.0, tip=(.10, .35), root=.02, locks=(), spread=.42, lean_=.055, often=5):
    """draws one strip. Returns lum, height, nx, slope and alpha, H x W.
    locks: groups of (how many, width in px, where they begin, length of the pointed root, where they end, length of the pointed tip, wave in px, how far aside the root begins in px). They alone make the outline: the game shows what is more than half opaque,
    so the outline is hard, wide enough to survive from afar, and gets thinner by fewer and narrower locks, never by fading"""
    w = W * SS; t = np.sort(rng.random(n)); c = rng.random(clumps) * .84 + .08; x0 = rng.random(n)
    if not wrap: x0 = .5 + (x0 - .5) * (1 - .26 * rng.random(n) ** 2); q = rng.random(n); x0 = np.where(q < .5, x0, .5 + np.sign(x0 - .5) * np.abs(x0 - .5) ** edge * .5 ** (1 - edge))
    x1 = x0 + rng.normal(0, .5, n) * wander; near = c[np.abs(x0[:, None] - c[None]).argmin(1)]
    if wrap: freq = rng.integers(1, 5, (n, 3)).astype(float); x1 = x0.copy(); near = x0.copy()
    else: freq = rng.random((n, 3)) * np.array([1.2, 3., 7.]) + .2
    amp = rng.normal(0, 1, (n, 3)) * np.array([1., .45, .16]) * wave * SS; lum = np.exp(rng.normal(0, spread, n)) * (.55 + .6 * t)
    col, lay, nx, sl = np.zeros((H, w), F32), np.full((H, w), -1, F32), np.zeros((H, w), F32), np.zeros((H, w), F32)
    va = np.where(rng.random(n) < .72, rng.random(n) ** 2 * roots, rng.random(n) * roots * 5) if not wrap else np.full(n, -1.); vb = rng.uniform(*tips, n) if not wrap else np.full(n, 2.)
    _draw(w, H, x0 * w, x1 * w, near * w, rng.uniform(*pull, n) if not wrap else np.zeros(n), amp, freq, rng.random((n, 3)), va, vb, rng.uniform(*width, n) * SS / 2 * (1.25 - .35 * t), lum.astype(F32), t.astype(F32), rng.uniform(*tip, n), np.full(n, root), wrap, col, lay, nx, sl, np.zeros((H, w), F32))
    a = (lay >= 0).astype(F32); hgt = np.where(lay >= 0, lay + .10 * np.sqrt(np.maximum(1 - nx ** 2, 0)), -.12 if not wrap else -.05)
    if locks:
        many = [g[0] for g in locks]; k = sum(many); of = np.repeat(np.arange(len(locks)), many); get = lambda j: np.concatenate([rng.uniform(*g[j], g[0]) for g in locks]); dep = rng.permutation(k) + 1.; dep = np.argsort(np.argsort(dep + of * k * .35)) + 1.; o = np.argsort(dep); wide = get(1) * SS / 2
        x0 = np.concatenate([(np.arange(g[0]) + rng.uniform(.1, .9, g[0])) / g[0] for g in locks]); x0 = .5 + (x0 - .5) * (1 - np.minimum(wide * 1.6 / w, .7)); bw = np.concatenate([np.full(g[0], g[6]) for g in locks])[:, None] * SS * rng.normal(0, 1, (k, 3)) * np.array([1., .45, .16]); bf = rng.integers(1, often, (k, 3)).astype(float) if wrap else rng.random((k, 3)) * np.array([1.2, 3., 7.]) + .2; light = np.exp(rng.normal(0, .22, k)) * mix(.62, 1.12, dep / k)
        bc, bl, bx, bs, bv = np.zeros((H, w), F32), np.full((H, w), -1, F32), np.zeros((H, w), F32), np.zeros((H, w), F32), np.zeros((H, w), F32); _draw(w, H, (x0 * w)[o], ((x0 + rng.normal(0, .5, k) * wander) * w)[o], (x0 * w)[o], np.zeros(k), bw[o], bf[o], rng.random((k, 3))[o], np.full(k, -1.) if wrap else get(2)[o], np.full(k, 2.) if wrap else get(4)[o], wide[o], light.astype(F32)[o], (dep / k).astype(F32)[o], np.full(k, .1) if wrap else get(5)[o], np.full(k, .1) if wrap else get(3)[o], wrap, bc, bl, bx, bs, bv, .10, (rng.normal(0, 1, k) * np.repeat([g[7] if len(g) > 7 else 0. for g in locks], many) * SS)[o])
        j = np.clip(np.rint(bl * k).astype(int) - 1, 0, k - 1); v = (np.arange(H) + .5)[:, None] / H; lean = rng.normal(0, lean_, k)[j] + .048 * np.sin(6.2832 * (np.rint(rng.uniform(1.5, 4.5, k))[j] * v + rng.random(k)[j]))       # every lock leans its own way, so the shine breaks up
        if wrap: bc = np.where(bl >= 0, bc, .50); bl = np.maximum(bl, 0)            # where no lock lies the strands under them show, never a hole
        col = np.where(lay >= 0, col, .40) * bc; hgt = .40 * np.clip(hgt, 0, 1.1) + .62 * bl + .16 * np.sqrt(np.maximum(1 - bx ** 2, 0)); nx = np.clip(nx * .70 + bx * .60, -1, 1); sl = sl + bs * .5 + (lean * SS).astype(F32); a = np.maximum(bv, wrap)
    down = lambda x: x.reshape(H, W, SS).mean(2); A_ = down(a); g = lambda x: down(x * a) / np.maximum(A_, 1e-4)
    return g(col), g(hgt), g(nx), g(sl) / SS, A_


DARK, WARM, ROOT = linear(hexa('191310')), linear(hexa('3a261b')), linear(hexa('46332a'))       # the hair, its warm tips, and its roots, where hair and skin mix below the size of a pixel


def paint(lum, hgt, nx, sl, alpha, rng, clump=1.0, mode='nearest', warm=0., fine_=.62):
    """colour (linear), occlusion, roughness, normal of a strip"""
    b = gaussian_filter(np.where(alpha > .02, hgt, 0), (6, 3.0), mode=mode); wide = gaussian_filter(np.where(alpha > .02, hgt, 0), (40, 13), mode=mode)
    ao = np.clip(1 - np.maximum(b - hgt, 0) * 1.2 - np.maximum(wide - hgt, 0) * .6, .16, 1) * (.55 + .45 * smooth(0, .75, hgt))
    ao = ao * np.clip(.26 + .66 * lum, .22, 1) * (.60 + .40 * np.sqrt(np.maximum(1 - nx * nx, 0)))        # every strand lies at its own depth: that breaks the shine into fine lines, or a whole lock shines like one stroke of paint
    tone = gaussian_filter(rng.normal(0, 1, lum.shape), (160, 5), mode='wrap'); tone = tone / tone.std() * .5; k = np.clip(lum * (1 + .22 * tone), 0, 3)
    c = DARK * np.clip(k, .25, 2.2)[..., None] * .9 + (WARM - DARK) * np.clip(k - .85, 0, 1.2)[..., None] ** 1.3 * .55 + (WARM - DARK) * (warm * smooth(.55, 1., np.linspace(0, 1, len(lum))))[:, None, None]; c = c * (.45 + .55 * ao[..., None])
    gx = np.gradient(gaussian_filter(np.where(alpha > .02, hgt, 0), (14, 4.5), mode=mode), axis=1) * clump * 4
    x = np.clip(nx * fine_ - gx, -.88, .88); y = np.clip(sl * .9, -.35, .35); z = np.sqrt(np.maximum(1 - x * x - y * y, .05)); n = unit(np.stack([x, y, z], -1))
    r = np.clip(.54 + .24 * (1 - ao) + .05 * tone + .05 * (1 - np.clip(lum, 0, 1.4)), .40, .84); return c, ao, r, n


def atlas():
    rng = np.random.default_rng(11); col, al, nor, orm = np.zeros((A, A, 3)), np.zeros((A, A)), np.zeros((A, A, 3)), np.zeros((A, A, 3)); nor[..., 2] = 1; orm[..., 0] = 1; orm[..., 1] = .5
    kinds = dict(dense=dict(n=400, width=(1.3, 3.4), clumps=9, pull=(0, .5), wave=3.0, roots=.0, edge=1.0, tips=(1.03, 1.05), locks=[(44, (9, 30), (.032, .100), (.040, .075), (.88, 1.10), (.05, .16), 3., 9.), (125, (2.8, 5.2), (-.004, .080), (.012, .028), (.16, .60), (.05, .20), 6., 22.)]),
                 mid=dict(n=190, width=(1.0, 2.3), clumps=5, pull=(.1, .75), wave=4.5, roots=.0, edge=1.25, tips=(1.03, 1.05), locks=[(10, (12, 30), (.0, .06), (.03, .08), (.72, 1.02), (.15, .40), 5.), (12, (4, 7), (.0, .05), (.02, .04), (.45, 1.0), (.15, .4), 8.)]),
                 thin=dict(n=70, width=(.9, 2.0), clumps=3, pull=(.1, .85), wave=6.5, roots=.0, edge=1.2, wander=.12, tips=(1.03, 1.05), locks=[(3, (10, 17), (.0, .05), (.06, .12), (.82, 1.02), (.45, .75), 7.), (4, (4, 6.5), (.0, .08), (.04, .08), (.6, 1.0), (.3, .6), 9.)]),
                 baby=dict(n=60, width=(.8, 1.4), clumps=3, pull=(0, .4), wave=6., roots=.0, wander=.40, tips=(1.03, 1.05), locks=[(11, (2.7, 4.6), (.0, .30), (.10, .25), (.50, 1.0), (.4, .8), 6.)]))
    for kind, spans in STRIPS.items():
        for lock, (a, b) in enumerate(spans):
            W, H = b - a, SHORT if kind == 'baby' else A
            if kind == 'line':
                x = (np.arange(W) + .5) / W * 2 - 1; lum = (.9, 1.5)[lock]; v = np.arange(H) / H; c = mix(ROOT * (.50 + .20 * lum), DARK * lum + (WARM - DARK) * max(0, lum - .9) * .7, smooth(.08, .42, v)[:, None, None]); al[:, a - 2:b + 2] = 1; col[:, a - 2:b + 2] = c[:, :1]; nor[:, a:b] = unit(np.stack([np.broadcast_to(x * .7, (H, W)), np.zeros((H, W)), np.ones((H, W))], -1)); orm[:, a - 2:b + 2] = [.70, .80, 0]; continue
            L, h, nx, sl, aa = strands(W, H, rng=rng, **kinds[kind]); L = L * (1.0, .84, 1.18)[lock]; c, ao, r, n = paint(L, h, nx, sl, aa, rng, warm=.40); m = aa > .02
            k = smooth(*((.62, .02) if kind == 'baby' else (.062, .004)), (np.arange(H) + .5) / H)[:, None] * (.25 if kind in ('mid', 'thin') else 1); c = mix(c, ROOT * np.clip(L, .5, 1.5)[..., None], .50 * k[..., None]); ao = mix(ao, 1, .75 * k)
            c = bleed(c, m); n = bleed(n, m); col[:H, a:b] = c; al[:H, a:b] = np.clip(aa * 1.18, 0, 1); nor[:H, a:b] = n; orm[:H, a:b, 0] = bleed(ao, m); orm[:H, a:b, 1] = bleed(r, m)
    y = np.clip(outside(A) * A - .5, 0, A - 1); i = np.minimum(y.astype(int), A - 2); g = (y - i)[:, None, None]; col, nor, orm, al = (x[i] * (1 - g) + x[i + 1] * g for x in (col, nor, orm, al[..., None])); nor = unit(nor); al = al[..., 0]
    rgba = np.concatenate([srgb(col), al[..., None]], -1); write('hair_cards_color.png', rgba); write('hair_cards_normal.png', nor * .5 + .5); write('hair_cards_orm.png', orm)


def tile(name, W, H, n, rng, shade=None, width=(1.2, 2.6), clump=3.0, wave=7., locks=(), spread=.42, calm=0., **more):
    """an opaque picture of dense strands that repeats to both sides. It runs along the whole piece once and is about five times as fine across the strands as along them. calm: how much closer light and dark strands, high and deep ones come to each other"""
    L, h, nx, sl, aa = strands(W, H, n, rng, wrap=True, width=width, wave=wave, locks=locks, spread=spread, **more); L, h = (x + (x.mean() - x) * calm for x in (L, h)); c, ao, r, n_ = paint(L, h, nx, sl * .2, aa, rng, clump=clump, mode='wrap', fine_=.42); c = np.where(aa[..., None] > .3, c, DARK * .25)
    if shade is not None: c = c * (.20 + 1.05 * shade[..., None]); ao = ao * (.25 + .75 * shade); r = np.clip(r + .12 * (1 - shade), 0, 1)
    write(name + '_color.png', srgb(c)); write(name + '_normal.png', n_ * .5 + .5); write(name + '_orm.png', np.stack([ao, r, np.zeros_like(ao)], -1))


def twist(p): return .045 * np.sin(.9 * p) + .025 * np.sin(2.3 * p)          # the strands do not run straight along a lobe: they lie across it a little, now to one side, now to the other. In turns of the picture


def braid_picture(h, rng):
    """long calm strands, and the shadow where one lobe dives under the next, turn for turn where the shape has it"""
    W, H = 1024, 2048; v = outside(H)[:, None]; low, high = h.way; one = gaussian_filter(np.tile(h.shade, (3, 3)), .8)[48:97, 32:65]
    p = low + v / LOBES * (high - low); shade = map_coordinates(one, np.broadcast_arrays(p / (2 * np.pi) % 1 * 48, (np.arange(W)[None] / W - twist(p)) % 1 * 32), order=1); shade = np.where(v < LOBES + .004, smooth(.04, .80, shade), v > .935)
    al = ((0, 1),) * 4; tile('hair_braid', W, H, 1500, rng, shade=shade, width=(1.4, 3.6), clump=2.2, wave=20., spread=.34, calm=.25, lean_=.8, often=22, locks=[(18, (50, 96), *al, 10.), (64, (14, 32), *al, 12.), (240, (4, 10), *al, 12.)])


# ---- the pieces
class Hair:
    def __init__(self):
        self.k = Skull(); self.fl = Flow(self.k); self.r = Rope(self.k, self.fl); self.rng = np.random.default_rng(5); fl, rng = self.fl, self.rng
        n = lambda a, b: (lambda x: x / x.std())(gaussian_filter(rng.normal(0, 1, (Q, T)), (a, b), mode=('wrap', 'nearest')))
        self.ridge = n(4, 16) * .55 + n(10, 20) * .75; s, L = fl.s, fl.len[:, None]; top = smooth(.1, .8, fl.S[..., 1])
        self.lift = mix(.0040, .0070, top) + .0040 * smooth(.055, 0, L - s) + .0019 * self.ridge; self.calm = gaussian_filter(self.lift, (10, 1), mode=('wrap', 'nearest'))
        self.low = gaussian_filter(minimum_filter(self.calm, (45, 7), mode=('wrap', 'nearest')), (7.5, 2), mode=('wrap', 'nearest'))      # a wide card must not cut through the narrow ones above it
        from scipy.spatial import cKDTree
        rim = cKDTree(fl.S[:, 0]).query(fl.S.reshape(-1, 3))[0].reshape(Q, T) * .1; self.grow = 1 - np.exp(-(np.minimum(s, rim * 1.5) / .023) ** 1.3)       # flat at the hairline and the parting, full two or three centimetres behind them
        self.span = np.linalg.norm((np.roll(fl.S, -2, 0) - np.roll(fl.S, 2, 0)) * fl.R[..., None], axis=-1) * Q / 4        # metres for one turn of q
        self.near = smooth(np.minimum(.046, L * .85), .0, L - s)
        self.knot = self.r.frame(.016); self.soft = None; P = self.point(np.arange(Q)[:, None] / Q, np.linspace(0, 1, T)[None], 1., .001)[0]        # normals of the outer shape
        a, b = np.roll(P, -2, 0) - np.roll(P, 2, 0), np.gradient(P, axis=1); n = np.cross(a, b); n = n * np.sign((n * fl.S).sum(-1, keepdims=True)); n = np.where(np.linalg.norm(a, axis=-1, keepdims=True) < 4e-4, fl.S * 1e-9, n); n = gaussian_filter(n / 1e-5, (3, 1.2, 0), mode=('wrap', 'nearest', 'nearest')); self.soft = unit(unit(n) + fl.S * .25); self.rows = self.bends(24)

    def ring(self, q, u, rad):
        """places on the sleeve of hair that runs under the cord at the start of the braid; u metres along the braid, 0 in the middle of the cord"""
        i = np.asarray(q, float) % 1 * Q; i0 = i.astype(int) % Q; g = i - np.floor(i); a, b = self.fl.az[i0], self.fl.az[(i0 + 1) % Q]; az = a + ((b - a + np.pi) % (2 * np.pi) - np.pi) * g
        al, out, z = self.knot; c = self.r.at(.017 + u); al2, out2, z2 = self.r.frame(.017 + u); n = out2 * np.cos(az)[..., None] * .92 + z2 * np.sin(az)[..., None]; return c + n * np.asarray(rad)[..., None], unit(n)

    def point(self, q, t, off=1., extra=0., lift=None):
        """a place in the hair: off scales the volume, extra metres on top, which are there sooner behind the hairline than the volume, so that the layers have air between them. t beyond 1 runs on along the braid, one unit = 4 cm. Returns place and soft normal"""
        q, t, off, extra = np.broadcast_arrays(np.asarray(q, float), np.asarray(t, float), np.asarray(off, float), np.asarray(extra, float)); f = self.fl
        d = unit(f.sample(f.S, q, t)); R = f.sample(f.R, q, t); early = t < 0       # before the hairline: on over the bare skin
        if early.any(): a = d[early]; b = unit(a - unit(f.sample(f.S, q[early], np.full(early.sum(), 1.5 / (T - 1))))); d[early] = unit(a + b * (-t * f.len[(q % 1 * Q).astype(int) % Q])[early][:, None] / .098); R = R.copy(); R[early] = self.k.radius(d[early])
        r = R + .0004 + .0003 * smooth(.012, 0, t * f.len[(q % 1 * Q).astype(int) % Q]) + (f.sample(self.lift if lift is None else lift, q, t) * off) * f.sample(self.grow, q, t) + extra * f.sample(self.grow, q, t) ** .35; P = self.k.c + d * r[..., None]; w = f.sample(self.near, q, t); e = d if self.soft is None else unit(f.sample(self.soft, q, t))
        u = np.where(t > 1, (t - 1) * .04, (t - 1) * .5 * f.len[(q % 1 * Q).astype(int) % Q]); rad = .0136 + .0035 * off + extra * (1 - .75 * smooth(-.016, -.004, u)) + .0045 * smooth(0, -.032, u); G, n = self.ring(q, u, rad); w = (w * (t <= 1) + (t > 1))[..., None]; return P * (1 - w) + G * w, unit(e * (1 - w) + n * w)

    def hold(self, q, t):
        """the last centimetres before the cord already swing with the braid, like the cord itself"""
        q, t = np.broadcast_arrays(q, t); return self.r.weights(.017 + np.where(t > 1, (t - 1) * .04, (t - 1) * .5 * self.fl.len[(q % 1 * Q).astype(int) % Q]))

    def bends(self, n):
        """the rows of all cards, for every place along the hairline: closest where a hair bends most, and above all where it turns to one side: the game knows only one way per triangle, and the shine jumps where the way does. The same for every layer, so that no layer cuts through another"""
        P, N = self.point(np.arange(Q)[:, None] / Q, np.linspace(0, 1, T)[None], .78, .0005); way = unit(np.gradient(P, axis=1)); d = np.gradient(way, axis=1); c = np.hypot((d * N).sum(-1), 2.5 * (d * np.cross(N, way)).sum(-1)); c = gaussian_filter(np.sqrt(c), (40, 1.2), mode=('wrap', 'nearest')); c += .30 * c.mean(1, keepdims=True)
        c = np.concatenate([np.zeros((Q, 1)), np.cumsum((c[:, 1:] + c[:, :-1]) / 2, 1)], 1); c /= c[:, -1:]; return np.stack([np.append(np.interp(np.linspace(0, 1, n), c[q], np.linspace(0, 1, T)), 1.2) for q in range(Q)])

    def card(self, m, q, half, t0, t1, strip, off=1., extra=0., cols=2, sway=0., tilt=.0006, few=False, vmax=1., lift=None, arch=0., lean=0., rise=False):
        """one strand card along the flow. half: half width in units of q. tilt: one long edge lies higher, so that cards overlap like shingles. arch: height of the middle over both edges. lean: how far its shine moves along the strand. rise: it begins right on top of the coat, whose cards lie up to 1.4 mm high (from below them it would come out along a straight cut), and leaves it slowly, with the light of the coat, or its pointed start shows as a pale tooth"""
        t = self.rows[int(q % 1 * Q) % Q]; t = t[:-1][::2] if few else t; t = np.concatenate([[t0], t[(t > t0 + .012) & (t < t1 - .02)], [t1]]); x = (t - t0) / (t1 - t0); rows = len(t); e = np.linspace(-1, 1, cols); rng = self.rng; L = self.fl.len[int(q % 1 * Q) % Q]; s = np.where(t < 1, t * L, L + (t - 1) * .04); s = s - s[0]; g = min(.030, .62 * s[-1]); f1, f2, p1, p2 = rng.uniform(1.5, 4.5), rng.uniform(2, 5), *rng.uniform(0, 6.28, 2)
        qq = (q + sway * half * np.sin(x * f1 + p1))[:, None] + e[None] * half * (1 + .15 * np.sin(x * f2 + p2))[:, None]; tt = np.repeat(t[:, None], cols, 1); low = ((self.fl.sample(self.calm, qq, tt) - self.fl.sample(lift, qq, tt)) * off + max(.0015 - extra, 0)) * (1 - smooth(0, .35, x))[:, None] if rise else 0.; P, N = self.point(qq, tt, off, low + np.full((rows, 1), extra) + tilt * (e[None] * .5 + .5) + arch * (1 - e[None] ** 2) * np.minimum(.4 + x * 4, 1)[:, None], lift)
        side = unit(P[:, -1:] - P[:, :1]); own = smooth(.02, .30, x)[:, None, None] if rise else 1.; mid = P.mean(1)
        s = s[:, None] + ((P - mid[:, None]) * unit(np.gradient(mid, axis=0))[:, None]).sum(-1) * smooth(0, .10, s)[:, None]; v = np.interp(s, [0, g, s[-1].max()], [0, g / .24, 1] if vmax == 1 else [0, g / s[-1].max(), 1])      # the rows run along the hairline, not square to the strands. The game reads from the picture which way a strand runs, so the picture has to lie square to it
        N = unit(N + own * (unit(np.gradient(P, axis=0)) * (rng.normal(0, 1) * lean) + side * e[None, :, None] * (.04 + arch * 90))); a, b = strip; f = rng.random() < .5; wide = np.linalg.norm(P[:, -1] - P[:, 0], axis=1); uu = (a + b) / 2 + e[None] * (wide / wide.max())[:, None] * (b - a) / 2 * (1 if f else -1); m.strip(P, N, np.stack([uu / A, v * vmax], -1), self.hold(qq, tt) if t1 > .8 else None)

    def cap(self):
        """opaque ground: no skin shows between the cards"""
        m = Mesh(); n = 30; L = self.fl.len; q = np.arange(n + 1) / n; i = (q * Q).astype(int) % Q; P, N, UV, H = [], [], [], []; w = np.arange(n + 1) * .45 / n / .064
        for j, x in enumerate(self.bends(15)[i][:, 1:].T):
            t = np.maximum(x, np.minimum((.0175 + .0035 * np.sin(np.arange(n + 1) * 2.4)) / L[i], .5) * (1 + .02 * j)); p, k = self.point(q, t, .62 if j else .10, np.where(t > 1, -.0050, -.0008), self.low); P.append(p); N.append(k); UV.append(np.stack([w, t * L[i] / (1.2 * L.max())], -1)); H.append(self.hold(q, t))
        m.strip(np.stack(P), np.stack(N), np.stack(UV), np.concatenate(H)); return m

    def cards(self):
        m, rng, fl, pick = Mesh(), self.rng, self.fl, lambda k: STRIPS[k][self.rng.integers(len(STRIPS[k]))]; L = self.fl.len; at = lambda q: int(q % 1 * Q) % Q; few = lambda q: L[at(q)] < .075; flat = lambda q: 1 - .6 * smooth(24, 27, fl.where[at(q)]) * smooth(41, 38, fl.where[at(q)])       # along the parting everything lies closest: seen from her right it is the outline of her head, and the light shines in under a strand that stands off
        for sub, n in ((0, 30), (1, 54)):                                         # a short coat that starts the hairline, a long closed one over it. The cards of a coat lie like shingles, all with the same long edge on the next one: none cuts through another
            for i in range(n):
                q = (i + rng.uniform(-.14, .14)) / n
                if not sub and 10 < fl.where[at(q)] < 18.5: continue             # the wide cards of the ground do not fit the tight curve round the ear
                self.card(m, q, .80 / n, (rng.uniform(-.0035, .0040) + .0075 * (not sub) + .0035 * np.exp(-((fl.where[at(q)] - 5.5) / 2.) ** 2)) / L[at(q)], 1.2 if sub or few(q) else rng.uniform(.26, .44), pick('dense'), off=.78, extra=.0006 if sub else .0001, cols=3 if sub else 2, sway=.05, tilt=(.0006 if sub else .0003) * flat(q), arch=.0002 * sub * flat(q), few=few(q) or not sub, lift=self.calm if sub else self.low)
        for i in range(14):                                                      # locks of their own from the hairline to the cord, round across, their edges sink into the coat
            q = (i + rng.uniform(-.3, .3)) / 14; self.card(m, q, rng.uniform(.0085, .0135), rng.uniform(.009, .022) / L[at(q)], 1.2, pick('mid'), off=.78, extra=.0007 + .0007 * flat(q), cols=3, sway=.4, tilt=.0001, arch=rng.uniform(.0002, .0005) * flat(q), few=few(q), lift=self.calm, lean=.03, rise=True)
        for i in range(10):                                                      # thin strands that left the comb
            q = (i + rng.random()) / 10; self.card(m, q, rng.uniform(.0040, .0075), rng.uniform(.008, .020) / L[at(q)], 1.2, pick('thin'), off=.78, extra=.0007 + rng.uniform(.0007, .0010) * flat(q), sway=1.4, tilt=.0002, few=few(q), lift=self.calm, lean=.03, rise=True)
        self.baby(m); return m

    def skin(self, d): d = unit(d); return self.k.c + d * self.k.radius(d)[..., None]

    def baby(self, m):
        """fine short tufts that break the line on the brow, the temple, the neck and the parting"""
        rng, W, fl = self.rng, self.fl.where, self.fl
        for lo, hi, n, far, long, high in ((0, 12.6, 44, .0070, .038, .0022), (18, 26, 16, .0050, .030, .0022), (26, 39, 26, .0030, .032, .0009)):
            on = np.nonzero((W >= lo) & (W < hi))[0]
            for i in range(n): q = on[int((i + rng.random()) / n * len(on))] / Q; l = fl.len[int(q * Q)]; self.card(m, q, rng.uniform(.0060, .0105), -far * rng.random() / l, min(rng.uniform(.45, 1) * long / l, .9), STRIPS['baby'][i % 3], off=.80, extra=rng.uniform(.0006, high), sway=.9, tilt=.0002, few=True, vmax=SHORT / A - .004, lean=.10)

    def fringe(self, m):
        """single fine hairs that grow out of the bare skin before the line and are combed back into the rest. None stands off: against a bright background a hair finer than a pixel breaks up into dots"""
        rng, W, fl = self.rng, self.fl.where, self.fl; lie = gaussian_filter(rng.normal(0, 1, Q), 5, mode='wrap'); lie /= lie.std()
        for lo, hi, n, before, (short, long), turn_, arc in ((0, 4.6, 58, .0080, (.013, .034), .24, .0009), (4.6, 12.6, 40, .0060, (.010, .028), .36, .0009), (12.6, 18, 12, .0022, (.008, .018), .25, .0005), (18, 26, 26, .0055, (.010, .024), .34, .0008), (26, 39, 30, .0030, (.014, .032), .22, .0009)):
            on = np.nonzero((W >= lo) & (W < hi))[0]
            for i in range(n):
                j = on[int((i + rng.random()) / n * len(on))]; l = fl.len[j]; run = rng.uniform(short, long); x = np.linspace(0, 1, 4 if run > .019 else 3); a = -before * rng.random() ** 2 if rng.random() < .75 else rng.uniform(0, .007); t = (a + x * run) / l; k = np.clip(np.rint(t * (T - 1)).astype(int), 0, T - 1)
                q = j / Q + ((lie[j] + rng.normal(0, .45)) * turn_ * x + rng.normal(0, .10) * x ** 2) * run / np.maximum(self.span[j, k], .15); P, N = self.point(q, t, .80, .0016 * np.sin(np.pi * x * .8)); self.wire(m, P + N * (arc * rng.uniform(.3, 1.2) * np.sin(np.pi * x * .85))[:, None], N, rng.uniform(.00009, .00015), thin=.25)

    def wire(self, m, c, o, width, w=None, thin=1., rng=None):
        """one single hair as a real thin strip. thin: share of the width at its root"""
        n = len(c); x = np.linspace(0, 1, n); tan = unit(np.gradient(c, axis=0)); s = unit(np.cross(tan, o)) * (width * (1 - .8 * x ** 3) * mix(thin, 1, smooth(0, .4, x)))[:, None]; a, b = STRIPS['line'][(rng or self.rng).integers(2)]; v = .1 + .55 * x      # hardly any way along the picture: it stays sharp and solid from afar
        m.strip(np.stack([c - s, c + s], 1), np.repeat(o[:, None], 2, 1), np.stack([np.stack([np.full(n, (a + .5) / A), v], -1), np.stack([np.full(n, (b - .5) / A), v], -1)], 1), None if w is None else np.repeat(w, 2, 0))

    # ---- the braid
    PERIOD = .083
    def size(self, s): return mix(1.32, .74, np.clip(s / self.r.LONG, 0, 1)) * (1 - .06 * smooth(.02, -.02, s))
    def middle(self, s, k):
        """the middle line of lobe k of the braid at the lengths s, how far it has turned, its size and which way is out"""
        g = np.linspace(-.02, self.r.LONG + .02, 3000); ph = np.concatenate([[0], np.cumsum(2 * np.pi / (self.PERIOD * self.size(g[1:])) * np.diff(g))]); z = self.size(s); o = (.16 + .84 * smooth(.012, .050, s)) * (1 - .80 * smooth(-.062, -.029, s - self.r.LONG)); p = np.interp(s, g, ph) + 2 * np.pi * k / 3; a, out, side = self.r.frame(s)
        return self.r.at(s) + side * (.0118 * z * o * (np.sin(p) + .07 * np.sin(3 * p)))[..., None] - out * (.0064 * z * o * np.sin(2 * p))[..., None], p, z, out

    def lobes(self, s, k, beta, grow=0.):
        """places on lobe k of the braid at lengths s and angles beta round the lobe"""
        s, beta = np.broadcast_arrays(np.asarray(s, float), np.asarray(beta, float))
        c, p, z, out = self.middle(s, k); t = unit(self.middle(s + .0012, k)[0] - self.middle(s - .0012, k)[0]); u1 = unit(np.cross(t, out)); u2 = np.cross(u1, t); fat = (.66 + .34 * smooth(.020, .046, s)) * (1 - .42 * smooth(-.058, -.029, s - self.r.LONG))
        wob = (1 + .035 * np.sin(3 * beta + 1.7 * p) + .030 * np.sin(5 * beta - .9 * p + k) + .02 * np.sin(8 * beta + 2.3 * p)) * (1 - .10 * np.cos(2 * p) - .07 * np.cos(4 * p)) * (1 + .070 * np.sin(.41 * p + 2.1 * k) + .045 * np.sin(.83 * p + 4 * k))        # fullest where it lies on top, thin where it goes under, and no lobe like the other
        r1, r2 = .0132 * z * fat * wob, .0100 * z * fat * wob; cb, sb = np.cos(beta), np.sin(beta); e = (np.abs(cb) ** 2.4 + np.abs(sb) ** 2.4) ** (-1 / 2.4)          # pressed flat a little, as hair is that lies on hair
        n = unit(u1 * (np.sign(cb) * np.abs(cb * e) ** 1.4 / r1)[..., None] + u2 * (np.sign(sb) * np.abs(sb * e) ** 1.4 / r2)[..., None]); return c + u1 * (r1 * e * cb)[..., None] + u2 * (r2 * e * sb)[..., None] + n * grow, n, p

    def normals(self, s, k, beta, like):
        """which way the surface of a lobe looks, with every swelling along it"""
        ds, db = 6e-4, 2e-2; n = unit(np.cross(self.lobes(s + ds, k, beta)[0] - self.lobes(s - ds, k, beta)[0], self.lobes(s, k, beta + db)[0] - self.lobes(s, k, beta - db)[0])); return n * np.sign((n * like).sum(-1, keepdims=True))

    def rings(self, k, n):
        """where the rings of lobe k lie: close together where it bends to the side, because the game knows one way of the strands per triangle and the shine jumps where that turns by much. Bends to and from the viewer count less, there the normals make up for it. A few more rings near the head, where close-ups see them"""
        g = np.linspace(.014, self.r.LONG - .008, 4000); c, _, z, out = self.middle(g, k); t = unit(np.gradient(c, axis=0)); o = unit(out - t * (out * t).sum(1, keepdims=True)); d = np.gradient(t, g, axis=0); up = (d * o).sum(1); aside = np.linalg.norm(d - o * up[:, None], axis=1)
        d = np.cumsum(gaussian_filter(aside + .30 * np.abs(up) + 22 / z, 12, mode='nearest') * mix(1.40, .84, smooth(.09, .24, g))); return np.interp(np.linspace(d[0], d[-1], n), d, g)

    def braid(self):
        """three lobes that go over and under each other. Faces that nobody ever sees are left out: another lobe hides them while the braid hangs, and also while it bends as far as the game lets it, at the root and at every joint. Without the second rule holes opened between the lobes wherever it bent"""
        import trimesh
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        E = self.r.LONG; rows, sides = 155, 8; b = np.linspace(0, 2 * np.pi, sides + 1); m = Mesh(); fine = []                       # the game rounds the sides when it loads her
        s2, b2 = np.linspace(-.006, E - .008, 420), np.linspace(0, 2 * np.pi, 25); S2, B2 = np.meshgrid(s2, b2, indexing='ij'); off = 0; FF = grid_faces(420, 25)
        for k in range(3): fine.append(self.lobes(S2, k, B2)[0].reshape(-1, 3))
        fine, FF, FW = np.concatenate(fine), np.concatenate([FF + i * 420 * 25 for i in range(3)]), np.tile(self.r.weights(S2), (3, 1)); ray = RayMeshIntersector(trimesh.Trimesh(fine, FF, process=False)); rng = np.random.default_rng(2); dirs = unit(rng.normal(0, 1, (96, 3)))
        poses = [self.r.bend(r, d, a) for a in ([1, 0, 0], [0, 0, 1], [.7071, 0, .7071], [.7071, 0, -.7071]) for r in (1.4, -1.4) for d in (.73, -.73)] + [self.r.bend(1.4, .73, rng=np.random.default_rng(i)) for i in range(24)]          # ROPE in the loader lets it turn that far
        bent = [(b_, RayMeshIntersector(trimesh.Trimesh(b_(turn(fine), turn(fine), FW)[0], FF, process=False))) for b_ in poses]
        def shown(P, N, W):
            """does a place see the sky, hanging or bent? Three of 96 ways are enough"""
            best = np.zeros(len(P)); d = np.tile(dirs, (len(P), 1))
            for move, hit in [(None, None)] + bent:
                p, n = (P, N) if move is None else move(turn(P), turn(N), W); m = np.repeat(n, 96, 0); best = np.maximum(best, (~(hit or ray).intersects_any(np.repeat(p, 96, 0) + m * .0004, np.where((d * m).sum(1, keepdims=True) < 0, -d, d))).reshape(-1, 96).mean(1))
            return best > .03
        def open_(P, N, far=.022):
            """how much of the sky a place sees"""
            o = np.repeat(P + N * .0004, 96, 0); d = np.tile(dirs, (len(P), 1)); c = (d * np.repeat(N, 96, 0)).sum(1); d = np.where(c[:, None] < 0, -d, d); c = np.abs(c)
            loc, i, _ = ray.intersects_location(o, d, multiple_hits=False); dist = np.full(len(o), 9.); dist[i] = np.linalg.norm(loc - o[i], axis=1); return ((np.clip(dist / far, 0, 1) ** .7) * c).reshape(-1, 96).sum(1) / c.reshape(-1, 96).sum(1)
        s = [self.rings(k, rows) for k in range(3)]; low, high = self.lobes(s[0][0], 0, 0.)[2], self.lobes(s[2][-1], 2, 0.)[2]; self.way = float(low), float(high)          # the picture runs along the whole braid once
        for k in range(3):
            S, B = np.meshgrid(s[k], b, indexing='ij'); P, N, p = self.lobes(S, k, B); W = self.r.weights(S); f = grid_faces(rows, sides + 1); f = f[shown(P.reshape(-1, 3), N.reshape(-1, 3), W)[f].any(1) | (S.ravel()[f] < .028).any(1)]; uv = np.stack([B / (2 * np.pi) + twist(p), LOBES * (p - low) / (high - low)], -1); N = self.normals(S, k, B, N); m.add(P, N, uv, f, W)
        # light in the creases: the same for every turn of the braid, so one turn does for all
        pp = np.linspace(0, 2 * np.pi, 48, endpoint=False); sg = np.linspace(.15, .40, 3000); ph = self.lobes(sg, 0, 0.)[2]; start = np.ceil(ph[0] / (2 * np.pi)) * 2 * np.pi; ss = np.interp(start + pp, ph, sg); Sx, Bx = np.meshgrid(ss, np.linspace(0, 2 * np.pi, 32, endpoint=False), indexing='ij'); P, N, _ = self.lobes(Sx, 0, Bx); self.shade = open_(P.reshape(-1, 3), N.reshape(-1, 3), .016).reshape(48, 32); print('braid tris', m.tris())
        # a dark core, so that nothing shines through between the lobes, and the loose end
        x, b = np.linspace(.024, E - .012, 22), np.linspace(0, 2 * np.pi, 6); X, B = np.meshgrid(x, b, indexing='ij'); a, out, z = self.r.frame(X); n = out * np.cos(B)[..., None] + z * np.sin(B)[..., None]; m.add(self.r.at(X) + n * (.0066 * self.size(X))[..., None], n, np.stack([B / (2 * np.pi), LOBES + .010 + .015 * X / E], -1), grid_faces(22, 6), self.r.weights(X))
        x = np.linspace(0, 1, 8); b = np.linspace(0, 2 * np.pi, 9); X, B = np.meshgrid(x, b, indexing='ij'); s = E - .010 + X * .042; a, out, z = self.r.frame(s); r = .0082 * (1 + .55 * np.sin(np.pi * np.clip(X * 1.2, 0, 1)) ** .8) * (1 - X ** 2 * .90) * (1 + .10 * np.sin(3 * B + 4 * X)); n = out * np.cos(B)[..., None] + z * np.sin(B)[..., None]; m.add(self.r.at(s) + n * r[..., None], n, np.stack([B / (2 * np.pi), .945 + .055 * X], -1), grid_faces(8, 9), self.r.weights(s)); return m

    def strays(self, m):
        """the brush at the end of the braid. Nothing lies loose on the lobes: a single hair is thinner than a pixel there, and a card with a hard edge breaks up into dots at their outline"""
        rng, E = self.rng, self.r.LONG
        for i in range(34):                                                      # the brush at the end: hairs of uneven length that spread
            deep = i % 4 == 0; n = 6; x = np.linspace(0, 1, n); long = rng.uniform(.048, .078) if i % 5 else .083; s = E - .008 + x * long; th = i * 2.39996 + x * rng.normal(0, .35); a, out, z = self.r.frame(s); d = out * np.cos(th)[:, None] + z * np.sin(th)[:, None]
            r = (.0050 if deep else .0080) + (.0052 * np.sin(np.pi * np.clip(x * .8, 0, 1)) ** .8 + rng.uniform(-.0050, .0065) * x ** 1.8) * (.6 if deep else 1); c = self.r.at(s) + d * np.maximum(r, .0006)[:, None] + z * (rng.normal(0, .0025) * x ** 2)[:, None]; side = np.cross(a, d) * (rng.uniform(.0036, .0054) * (1 - .25 * x))[:, None]; e, b = STRIPS['mid' if i % 3 else 'thin'][rng.integers(2)]
            m.strip(np.stack([c - side, c + side], 1), np.repeat(unit(d)[:, None], 2, 1), np.stack([np.stack([np.full(n, e / A), .30 + .70 * x], -1), np.stack([np.full(n, b / A), .30 + .70 * x], -1)], 1), np.repeat(self.r.weights(s), 2, 0))

    def tie(self):
        """dark leather cord: four turns at the root of the braid, five at its end, above those a worn steel band"""
        m = Mesh()
        def tube(c, o, r, sides, u, v):                                      # only the outer half: nobody sees the inner one
            t = unit(np.gradient(c, axis=0)); o = unit(o - t * (o * t).sum(-1, keepdims=True)); z = np.cross(t, o); b = np.linspace(-1.9, 1.9, sides + 1); n = o[:, None] * np.cos(b)[None, :, None] + z[:, None] * np.sin(b)[None, :, None]; return c[:, None] + n * r, n, np.stack([np.repeat((u[0] + (u[1] - u[0]) * (b + 1.9) / 3.8)[None], len(c), 0), np.repeat(v[:, None], sides + 1, 1)], -1)
        E = self.r.LONG; n = 36; x = np.linspace(0, 1, n); s = E - .0230 + x * .0150; a, out, z = self.r.frame(s); th = x * 5 * 2 * np.pi; d = out * np.cos(th)[:, None] + z * np.sin(th)[:, None]; P, N, uv = tube(self.r.at(s) + d * (.0101 - .0008 * np.sin(np.pi * x))[:, None], d, .0019, 3, (.02, .46), x); m.strip(P, N, uv, np.repeat(self.r.weights(s), 4, 0))
        n = 42; x = np.linspace(0, 1, n); s = .0118 + x * .0150 + .0005 * np.sin(x * 17); a, out, z = self.r.frame(s); th = 1.1 + x * 4 * 2 * np.pi; d = out * np.cos(th)[:, None] * .92 + z * np.sin(th)[:, None]; P, N, uv = tube(self.r.at(s) + d * (.0186 + .0005 * np.sin(x * 23))[:, None], unit(d), .0022, 3, (.02, .46), x); m.strip(P, N, uv, np.repeat(self.r.weights(s), 4, 0))
        h, r = np.array([-.0056, -.0054, -.0044, -.0016, .0016, .0044, .0054, .0056]), np.array([.0112, .0131, .0138, .0134, .0134, .0138, .0131, .0112]); n = 21; b = np.linspace(0, 2 * np.pi, n); H, B = np.meshgrid(h, b, indexing='ij'); s = E - .0305 + H; a, out, z = self.r.frame(s); d = out * np.cos(B)[..., None] + z * np.sin(B)[..., None]; g = np.gradient(r) / np.maximum(np.gradient(h), 1e-5)
        m.strip(self.r.at(s) + d * r[:, None, None], unit(d - a * np.clip(g, -3, 3)[:, None, None]), np.stack([.54 + .42 * (H - h[0]) / (h[-1] - h[0]), B / (2 * np.pi)], -1), self.r.weights(s)); return m


def tie_picture():
    W, H = 512, 512; y, x = np.mgrid[0:H, 0:W].astype(F32); rng = np.random.default_rng(4); u, v = x / W, y / H; cord = u < .5; P = np.stack([u, v, np.zeros_like(u)], -1)
    th = np.sin((v * 120 + u * 2 * 6) * np.pi) * np.sin((v * 120 - u * 2 * 6) * np.pi); h = np.where(cord, .5 + .5 * th, 0) + .15 * noise(P, .006, 3, 3); c = np.where(cord[..., None], linear(hexa('2c2420')) * (.45 + .8 * np.clip(h, 0, 1)[..., None]), linear(hexa('8f949a')) * (1 + .18 * noise(P * [1, 9, 1], .02, 5, 4))[..., None])
    s = noise(P * [40, 1, 1], .03, 9, 3); gx, gy = np.gradient(gaussian_filter(np.where(cord, h * 2.4, s * .12), .8), axis=1), np.gradient(gaussian_filter(np.where(cord, h * 2.4, s * .12), .8), axis=0); n = unit(np.stack([-gx, gy, np.ones_like(gx)], -1)); dirt = np.clip(noise(P, .09, 6, 4) + .1, 0, 1)
    write('metal_ring_color.png', srgb(c * (1 - .55 * np.where(cord, 0, dirt))[..., None])); write('metal_ring_normal.png', n * .5 + .5); write('metal_ring_orm.png', np.stack([np.where(cord, .5 + .5 * np.clip(h, 0, 1), 1), np.where(cord, .82, .26 + .10 * np.abs(s) + .35 * dirt), np.where(cord, 0, 1.)], -1))


def main(pictures=True):
    h = Hair(); cap = h.cap(); br = h.braid(); m = h.cards(); count = [m.tris()]
    for part in (h.fringe, h.strays): part(m); count.append(m.tris())
    tie = h.tie(); print('cards: combed %d, fringe %d, strays %d' % (count[0], *np.diff(count)))
    cap.save('hair_cap', 'hair_cap', h.r); br.save('hair_braid', 'hair_braid', h.r); m.save('hair', 'hair_cards', h.r); tie.save('hair_ring', 'metal_ring', h.r); np.savez(os.path.join(CACHE, 'hairline.npz'), line=turn(h.k.c + h.fl.S[:, 0] * h.fl.R[:, :1]).astype(F32), covered=turn(h.k.c + h.fl.S[::4, ::2] * h.fl.R[::4, ::2, None]).astype(F32))      # for the picture of the skin
    print('triangles: cap', cap.tris(), 'braid', br.tris(), 'cards', m.tris(), 'tie', tie.tris(), 'all', cap.tris() + br.tris() + m.tris() + tie.tris())
    if pictures:
        rng = np.random.default_rng(21); atlas(); tile('hair_cap', 1024, 1024, 2300, rng); braid_picture(h, rng); tie_picture()


if __name__ == '__main__': main('fast' not in sys.argv)
