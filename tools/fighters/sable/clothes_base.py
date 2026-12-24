"""Helpers for fitted clothes on the pack body: cloth drawn tight over the body, panels cut out of it like a sewing pattern and laid flat, edges with thickness, rings round limbs, bands, and packing into one texture. All with the pack's own weights."""
import os
import numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import splu
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, map_coordinates
import common as C
from common import F32
import pack

unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-20)
TAU = 2 * np.pi


def cots(v, f):
    out = []
    for k in range(3): a, b = v[f[:, (k + 1) % 3]] - v[f[:, k]], v[f[:, (k + 2) % 3]] - v[f[:, k]]; out.append((a * b).sum(1) / np.maximum(np.linalg.norm(np.cross(a, b), axis=1), 1e-12))
    return np.stack(out, 1)                                                          # angle at corner k belongs to the edge opposite to it


class Body:
    """The pack body, refined once and twice. lv[1], lv[2] = dict(v, f, n, w, uv per corner, quads, c, cn): v is skin with its muscles, c is where tight cloth lies"""
    def __init__(self):
        self.lv = {}
        from skin import relief                                                     # the muscles that are sculpted onto her skin: cloth lies on them, not in them
        for k in (1, 2): b = pack.fine(k); self.lv[k] = dict(v=b['v'] + b['n'] * np.maximum(relief(b['v']), 0)[:, None], f=b['tri'].astype(np.int64), fuv=b['tuv'], w=b['w'].astype(float), n=b['n'], quads=b['quads'])
        self.jn, self.parent = list(b['names']), b['up']; self.bind = b['rest']; self.at = {n: m[:3, 3] for n, m in b['rest'].items()}; self.tighten(); self.v, self.f, self.n, self.w = (self.lv[2][k] for k in 'vfnw'); self.top = np.argmax(self.w, 1); self._ray = {}

    def tighten(self):
        """Cloth under tension: it bridges the hollows between the big shapes and presses soft places into one calm athletic form"""
        import trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector
        l = self.lv[1]; v, f = l['v'], l['f']; s = C.smooth; x, y, z = v.T; ax = np.abs(x); R = RayMeshIntersector(trimesh.Trimesh(self.lv[2]['v'], self.lv[2]['f'], process=False)); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.unique(np.sort(e, 1), axis=0); A = sp.csr_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(v),) * 2); A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
        X, Y = np.linspace(-.17, .17, 69), np.linspace(.74, 1.12, 77); gx, gy = np.meshgrid(X, Y); o = np.stack([gx.ravel(), gy.ravel(), 0 * gx.ravel() - .4], 1); zb = (-.4 + hits(R, o, np.tile([[0, 0, 1.]], (len(o), 1)), False, .5)).reshape(gx.shape); seat = np.nan_to_num(zb, nan=0.)
        from scipy.ndimage import grey_closing
        h = -gaussian_filter(seat, .7); h = np.maximum(h, gaussian_filter(grey_closing(np.pad(h, ((20, 20), (0, 0)), mode='edge'), (1, 31))[20:-20], (2, 2))); h = np.maximum(h, gaussian_filter(grey_closing(h, (23, 1)), (3, 2))); hull = gaussian_filter(-h, (2.5, 2.5), mode='nearest') + .0065 * (1 - s(.0, .055, np.abs(gx))) * s(.84, .90, gy); at = lambda q, G: map_coordinates(G, [(q[:, 1] - Y[0]) / (Y[1] - Y[0]), (q[:, 0] - X[0]) / (X[1] - X[0])], order=1, mode='nearest')
        front = lambda y_: np.interp(y_, [1.17, 1.20, 1.23, 1.26, 1.29, 1.32, 1.35, 1.38, 1.41], [.100, .107, .112, .117, .1205, .1195, .111, .094, .062]); wide = lambda y_: np.interp(y_, [1.17, 1.20, 1.26, 1.32, 1.38], [.126, .130, .141, .150, .156])
        mc = s(1.185, 1.225, y) * (1 - s(1.365, 1.42, y)) * (1 - s(.108, .150, ax)) * s(.0, .03, z); mb = s(.815, .86, y) * (1 - s(1.0, 1.06, y)) * (1 - s(.075, .125, ax)) * (1 - s(-.045, -.02, z)); mb = np.maximum(mb, s(.79, .83, y) * (1 - s(1.0, 1.06, y)) * s(.03, .06, ax) * (1 - s(.09, .14, ax)) * (1 - s(-.075, -.045, z))); ml = s(.80, .84, y) * (1 - s(.95, 1.0, y)) * s(.0, .03, z) * (1 - s(.06, .11, ax)); ms = s(1.18, 1.22, y) * (1 - s(1.38, 1.43, y)) * (1 - s(-.06, -.02, z)) * (1 - s(.06, .10, ax)); c = v.copy()
        for k in range(60):
            m = np.clip(mc + mb + ml * .7 + ms * .7, 0, 1)[:, None]; c += ((A @ c) - c) * m * .5
            q = front(c[:, 1]) * np.maximum(1 - np.minimum(np.abs(c[:, 0]) / wide(c[:, 1]), 1) ** 2.7, 0) ** (1 / 2.7); c[:, 2] += (q - c[:, 2]) * mc * .8; c[:, 2] += (at(c, hull) + .0022 - c[:, 2]) * mb * .8
            back = v + l['n'] * ((c - v) * l['n']).sum(1, keepdims=True).clip(-.001); c += (back - c) * (np.maximum(ml, ms) * (1 - np.maximum(mb, mc)))[:, None] * .5
        soft = np.maximum(s(1.17, 1.22, y) * (1 - s(1.39, 1.45, y)) * s(-.04, .02, z) * (1 - s(.15, .18, ax)), .8 * s(.80, .85, y) * (1 - s(1.02, 1.08, y)) * (1 - s(-.05, -.02, z)))
        for _ in range(26): c += ((A @ c) - c) * (soft * .5)[:, None]
        flat = s(1.225, 1.262, y) * (1 - s(1.352, 1.39, y)) * s(.075, .105, ax) * (1 - s(.155, .175, ax)) * s(-.03, .01, z)
        for _ in range(60): c += ((A @ c) - c) * (flat * .5)[:, None]
        give = .0004 + .040 * s(1.232, 1.262, y) * (1 - s(1.355, 1.395, y)) * (1 - s(.142, .166, ax)) * s(-.02, .015, z) + .02 * s(.83, .86, y) * (1 - s(1.0, 1.03, y)) * (1 - s(-.06, -.03, z))
        for k in range(8):                                                          # outside the pressed places cloth never goes under the skin
            c += ((A @ c) - c) * .25 * np.clip(soft + .2, 0, 1)[:, None]; d = ((c - v) * l['n']).sum(1); c += l['n'] * np.maximum(-give - d, 0)[:, None]
        l['c'] = c; u = self.lv[2]; d, i = cKDTree(v).query(u['v'], k=6); a = np.exp(-(d / .006) ** 2) + 1e-9; a /= a.sum(1, keepdims=True); u['c'] = u['v'] + ((c - v)[i] * a[..., None]).sum(1)
        for q in self.lv.values(): q['cn'] = C.normals(q['c'], q['f']).astype(float)

    def part(self, *bones, cloth=True):
        """a ray target made only of the faces that belong to these joints"""
        key = bones + (cloth,)
        if key not in self._ray:
            import trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector
            f = self.f
            if bones: f = f[np.isin(self.top, [self.jn.index(b) for b in bones])[f].any(1)]
            self._ray[key] = RayMeshIntersector(trimesh.Trimesh(self.lv[2]['c' if cloth else 'v'], f, process=False))
        return self._ray[key]

    def reach(self, o, d, bones=(), far=True, limit=.5): return hits(self.part(*bones), o, d, far, limit)

    def weights(self, v, k=8, spread=.01, only=None, ban=None):
        if not hasattr(self, 'tree'): self.tree = cKDTree(self.lv[2]['c'])
        d, i = self.tree.query(v, k=k, workers=2); a = np.exp(-((d - d[:, :1]) / spread) ** 2)[..., None]; w = (self.w[i] * a).sum(1)
        if only is not None: w[:, [n not in only for n in self.jn]] = 0
        if ban is not None: w[:, [n in ban for n in self.jn]] = 0
        s = w.sum(1, keepdims=True); bad = s[:, 0] < 1e-6; w = w / np.maximum(s, 1e-9)
        if bad.any() and not bad.all(): j = cKDTree(v[~bad]).query(v[bad])[1]; w[bad] = w[~bad][j]
        return w

    def skin_weights(self, v, k=16):
        """the exact weights of the skin right below each place, so that a thin layer keeps its distance even in a sharply bent elbow"""
        b = self.lv[1]
        if not hasattr(self, 'tri'): q = b['quads']; self.tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); self.mid = cKDTree(b['v'][self.tri].mean(1))
        i = self.mid.query(v, k=k, workers=2)[1]; t = self.tri[i]; A, B, D = (b['v'][t[..., j]] for j in range(3)); ab, ad, ap = B - A, D - A, v[:, None] - A; dot = lambda x, y: (x * y).sum(-1); d00, d01, d11, d20, d21 = dot(ab, ab), dot(ab, ad), dot(ad, ad), dot(ap, ab), dot(ap, ad); m = np.maximum(d00 * d11 - d01 * d01, 1e-18); y, z = (d11 * d20 - d01 * d21) / m, (d00 * d21 - d01 * d20) / m; c = np.clip(np.stack([1 - y - z, y, z], -1), 0, None); c /= c.sum(-1, keepdims=True); p = (np.stack([A, B, D], -2) * c[..., None]).sum(-2); j = np.linalg.norm(p - v[:, None], axis=-1).argmin(1); r = np.arange(len(v)); return (b['w'][t[r, j]] * c[r, j][..., None]).sum(1)

    def cover(self, name, s, edge, margin=.015, deep=9.):
        """writes which skin faces lie completely under a piece. s: > 0 under the piece, for every place of lv[1]; edge: places on its border. Skin nearer to it than `margin` stays, unless it lies deeper than `deep` under the piece"""
        d = cKDTree(edge).query(self.lv[1]['v'])[0]; ok = (s > 0) & ((d > margin) | (s > deep)); q = np.nonzero(ok[self.lv[1]['quads']].all(1))[0]; np.save(os.path.join(C.CACHE, f'cover_{name}.npy'), q); print('cover', name, len(q)); return q


def hits(R, o, d, far=True, limit=.5):
    """distance from points o along d to a mesh (the last hit when far, for rays that start inside)"""
    o, d = np.asarray(o, float).reshape(-1, 3), unit(np.asarray(d, float)).reshape(-1, 3); out = np.full(len(o), np.nan)
    tri, ray, loc = R.intersects_id(o, d, multiple_hits=True, max_hits=8, return_locations=True) if far else R.intersects_id(o, d, multiple_hits=False, return_locations=True)
    if len(ray):
        t = np.linalg.norm(loc - o[ray], axis=1); ok = t < limit; t, ray = t[ok], ray[ok]
        if far: out[:] = -1; np.maximum.at(out, ray, t); out[out < 0] = np.nan
        else: out[ray] = t
    return out


def fill(a, wrap=True):
    """closes holes (nan) of a grid by its neighbours round the ring, then along it"""
    a = a.copy()
    for _ in range(2):
        for r in range(a.shape[0]):
            q = np.isnan(a[r])
            if q.any() and not q.all(): x = np.arange(a.shape[1]); p = x[~q]; a[r, q] = np.interp(x[q], np.concatenate([p - a.shape[1], p, p + a.shape[1]]) if wrap else p, np.tile(a[r, ~q], 3 if wrap else 1))
        a = a.T
        for r in range(a.shape[0]):
            q = np.isnan(a[r])
            if q.any() and not q.all(): x = np.arange(a.shape[1]); a[r, q] = np.interp(x[q], x[~q], a[r, ~q])
        a = a.T
    return a


class Limb:
    """Rings round a straight piece of the body: place(s, angle, out). s in metres from a towards b, angle 0 points to `front`"""
    def __init__(self, body, a, b, bones, front=(0, 0, 1), rows=96, cols=128, pad=.0, smooth=(1.2, 1.5), limit=.2):
        self.a, self.b = np.array(a, float), np.array(b, float); self.len = np.linalg.norm(self.b - self.a); self.d = (self.b - self.a) / self.len; self.x = unit(np.array(front, float) - self.d * (np.array(front) @ self.d)); self.z = np.cross(self.x, self.d); self.pad = pad; self.rows, self.cols = rows, cols
        s = np.linspace(-pad, self.len + pad, rows); t = np.arange(cols) / cols * TAU; S, T = np.meshgrid(s, t, indexing='ij'); o = self.a + S[..., None] * self.d; dirs = self.x * np.cos(T)[..., None] + self.z * np.sin(T)[..., None]; r = fill(body.reach(o, dirs, bones, True, limit).reshape(rows, cols)); self.r = gaussian_filter(r, smooth, mode=('nearest', 'wrap'))

    def radius(self, s, t):
        y = (np.asarray(s) + self.pad) / (self.len + 2 * self.pad) * (self.rows - 1); x = (np.asarray(t) / TAU % 1) * self.cols; y, x = np.broadcast_arrays(y, x); return map_coordinates(np.pad(self.r, ((0, 0), (0, 1)), mode='wrap'), [y.ravel(), x.ravel()], order=1, mode='nearest').reshape(y.shape)

    def place(self, s, t, out=0.):
        s, t = np.broadcast_arrays(np.asarray(s, float), np.asarray(t, float)); r = self.radius(np.clip(s, -self.pad, self.len + self.pad), t) + out; return self.a + s[..., None] * self.d + (self.x * np.cos(t)[..., None] + self.z * np.sin(t)[..., None]) * r[..., None]

    def out(self, p): q = p - self.a; return unit(q - self.d * (q @ self.d)[..., None])

    


def clip(v, f, s, attrs=()):
    """keeps the side s > 0 of a mesh and cuts the triangles on the line. Returns v, f, attrs"""
    s = np.where(np.abs(s) < 1e-7, 1e-7, s); inside = s[f] > 0; k = inside.sum(1); keep = [f[k == 3]]; key = {}; ij, n = [], len(v)
    def mid(i, j):
        q = (i, j) if i < j else (j, i)
        if q not in key: key[q] = n + len(ij); ij.append(q)
        return key[q]
    out = []
    for t in f[(k == 1) | (k == 2)].tolist():
        for r in range(3):
            a, b, c = t[r], t[(r + 1) % 3], t[(r + 2) % 3]
            if s[a] > 0 and s[b] <= 0 and s[c] <= 0: out.append((a, mid(a, b), mid(a, c))); break
            if s[a] <= 0 and s[b] > 0 and s[c] > 0: p, q = mid(a, b), mid(a, c); out += [(p, b, c), (p, c, q)]; break
    F = np.concatenate(keep + [np.array(out, np.int64).reshape(-1, 3)]); X = [np.asarray(x, float) for x in (v,) + tuple(attrs)]
    if ij: i, j = np.array(ij).T; t = s[i] / (s[i] - s[j]); X = [np.concatenate([x, x[i] + (x[j] - x[i]) * t.reshape((-1,) + (1,) * (x.ndim - 1))]) for x in X]
    F = fuse(X[0], F); used, inv = np.unique(F, return_inverse=True); return X[0][used], inv.reshape(-1, 3), [x[used] for x in X[1:]]


def fuse(v, f, near=2e-5):
    """Points on hardly any distance along an edge become one, faces without height go away. A cut through a point would leave such splinters"""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = e[np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1) < near]
    if len(e): _, lab = connected_components(sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v),) * 2), False); first = np.full(lab.max() + 1, len(v)); np.minimum.at(first, lab, np.arange(len(v))); f = first[lab][f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]; a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; long = np.maximum.reduce([np.linalg.norm(x, axis=1) for x in (b - a, c - b, a - c)]); return f[np.linalg.norm(np.cross(b - a, c - a), axis=1) > long * 5e-6]


def rims(f):
    """border lines of a mesh, as lists of points in the direction of the faces"""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); n = int(f.max()) + 1; k, r = e[:, 0] * n + e[:, 1], e[:, 1] * n + e[:, 0]; e = e[~np.isin(k, r)]; nxt = {}
    for a, b in e.tolist(): nxt.setdefault(a, []).append(b)
    out = []
    while nxt:
        a = next(iter(nxt)); line = [a]
        while a in nxt:
            b = nxt[a].pop()
            if not nxt[a]: del nxt[a]
            a = b; line.append(a)
        out.append(np.array(line))
    return out


def outline(points, close=True, step=.004):
    """smooth curve through a few points, evenly divided (any number of dimensions)"""
    from scipy.interpolate import CubicSpline
    p = np.array(points, float); p = np.concatenate([p, p[:1]]) if close else p; t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) ** .5)]); c = CubicSpline(t, p, bc_type='periodic' if close else 'natural'); q = c(np.linspace(0, t[-1], 2000)); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); n = max(int(l[-1] / step), 8); g = np.linspace(0, l[-1], n + 1); g = g[:-1] if close else g; return np.stack([np.interp(g, l, q[:, k]) for k in range(p.shape[1])], 1)


def inside(poly, p):
    """signed distance to a closed flat outline, > 0 inside"""
    a, b = poly, np.roll(poly, -1, 0); best = np.full(len(p), 9.); odd = np.zeros(len(p), bool)
    for i in range(len(a)):
        e = b[i] - a[i]; w = p - a[i]; t = np.clip((w @ e) / max(e @ e, 1e-12), 0, 1); best = np.minimum(best, np.hypot(*(w - t[:, None] * e).T)); c = (a[i, 1] > p[:, 1]) != (b[i, 1] > p[:, 1])
        with np.errstate(divide='ignore', invalid='ignore'): odd ^= c & (p[:, 0] < a[i, 0] + (p[:, 1] - a[i, 1]) * e[0] / e[1])
    return np.where(odd, best, -best)


def flatten(v, f, uv0, steps=16):
    """Lays a panel flat with as little stretch as possible. uv0: rough start, right way round (u to the right, v down, seen from outside). Metres"""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; e = b - a; l = np.linalg.norm(e, axis=1); x = e / np.maximum(l, 1e-12)[:, None]; n = unit(np.cross(e, c - a)); y = -np.cross(n, x); P = np.zeros((len(f), 3, 2)); P[:, 1, 0] = l; P[:, 2, 0] = ((c - a) * x).sum(1); P[:, 2, 1] = ((c - a) * y).sum(1); ct = np.clip(cots(v, f), .02, 20); N = len(v); I, J, V = [], [], []
    for k in range(3): i, j = f[:, (k + 1) % 3], f[:, (k + 2) % 3]; w = ct[:, k] / 2; I += [i, j, i, j]; J += [j, i, i, j]; V += [-w, -w, w, w]
    L = sp.csc_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (N, N)) + sp.eye(N) * 1e-9; F = splu(L.tocsc()); u = uv0.astype(float).copy(); u -= u.mean(0)
    for _ in range(steps):
        S = np.zeros((len(f), 2, 2)); E = []
        for k in range(3): i, j = (k + 1) % 3, (k + 2) % 3; p, q = P[:, i] - P[:, j], u[f[:, i]] - u[f[:, j]]; S += ct[:, k, None, None] * p[:, :, None] * q[:, None, :]; E.append((i, j, p))
        t = np.arctan2(S[:, 0, 1] - S[:, 1, 0], S[:, 0, 0] + S[:, 1, 1]); co, si = np.cos(t), np.sin(t); r = np.zeros((N, 2))
        for k, (i, j, p) in enumerate(E): g = np.stack([co * p[:, 0] - si * p[:, 1], si * p[:, 0] + co * p[:, 1]], 1) * (ct[:, k] / 2)[:, None]; np.add.at(r, f[:, i], g); np.add.at(r, f[:, j], -g)
        u = F.solve(r); u -= u.mean(0)
    return u


def stretch(v, f, u):
    """longest and shortest side of a laid out circle, middle values over the panel (1, 1 is perfect)"""
    a, b, c = (v[f[:, k]] for k in range(3)); e = b - a; l = np.linalg.norm(e, axis=1); x = e / l[:, None]; n = unit(np.cross(e, c - a)); y = -np.cross(n, x); X = np.stack([np.stack([l, 0 * l], 1), np.stack([((c - a) * x).sum(1), ((c - a) * y).sum(1)], 1)], 1); U = np.stack([u[f[:, 1]] - u[f[:, 0]], u[f[:, 2]] - u[f[:, 0]]], 1); s = np.linalg.svd(np.linalg.solve(X + np.eye(2) * 1e-12, U), compute_uv=False); return np.percentile(s[:, 0], [50, 98]).round(2), np.percentile(s[:, 1], [2, 50]).round(2), (np.linalg.det(np.linalg.solve(X + np.eye(2) * 1e-12, U)) < 0).sum()


def even(line, step, close):
    """a line of points at even distances"""
    p = np.concatenate([line, line[:1]]) if close and np.linalg.norm(line[0] - line[-1]) > 1e-9 else line; l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); n = max(int(round(l[-1] / step)), 4); q = np.linspace(0, l[-1], n + 1)[:n if close else n + 1]; return np.stack([np.interp(q, l, p[:, k]) for k in range(p.shape[1])], 1), q


def band(line, out, profile, close=False, start=0.):
    """Pulls an outline (across, outwards) along a line that lies on a surface with normals `out`. Returns v, f, uv metres, laid out as one strip, and for each point its place within the outline (0, 1, 2 ...)"""
    L = np.concatenate([line, line[:1]]) if close else line; O = np.concatenate([out, out[:1]]) if close else out; t = unit(np.roll(line, -1, 0) - np.roll(line, 1, 0)) if close else unit(np.gradient(line, axis=0)); t = np.concatenate([t, t[:1]]) if close else t; O = unit(O - t * (O * t).sum(1, keepdims=True)); s = np.cross(O, t); p = np.array(profile, float); P = np.broadcast_to(p, (len(L),) + p.shape[-2:]) if p.ndim == 2 else p; v = L[:, None] + s[:, None] * P[..., :1] + O[:, None] * P[..., 1:]
    l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]) + start; a = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[len(P) // 2], axis=0), axis=1))]); k = P.shape[1]; f = C.grid_faces(len(L), k); vv = v.reshape(-1, 3); nn = C.normals(vv, f); mid = np.arange(len(L)) * k + k // 2; flip = (nn[mid] * O).sum(1).mean() < 0; f = f[:, ::-1] if flip else f; return vv, f, np.stack(np.broadcast_arrays(l[:, None], a[None]), -1).reshape(-1, 2), np.tile(np.arange(k), len(L))


class Sheet:
    """All patches of one garment with their cloth coordinates in metres, packed into one square texture"""
    def __init__(self, mat, size): self.mat, self.size, self.p = mat, size, []
    def add(self, name, v, f, uvm, zoom=1., **k): self.p.append(dict(name=name, v=np.asarray(v, float), f=np.asarray(f), uvm=np.asarray(uvm, float), zoom=zoom, **k)); return self.p[-1]

    def pack(self, gap=6):
        """finds the largest scale at which all patches fit"""
        B = []
        for p in self.p: lo, hi = p['uvm'].min(0), p['uvm'].max(0); p['lo'] = lo; B.append((hi - lo) * p['zoom'])
        S = self.size - gap; order = [sorted(range(len(B)), key=k) for k in (lambda i: -max(B[i]), lambda i: -B[i][1], lambda i: -B[i][0], lambda i: -B[i][0] * B[i][1])]
        def lay(px, o):
            free = [(0, 0, S, S)]; at = {}                                             # free rectangles, best short side fit
            for i in o:
                w, h = int(np.ceil(B[i][0] * px)) + gap, int(np.ceil(B[i][1] * px)) + gap; best = None
                for (x, y, a, b) in free:
                    if w <= a and h <= b: s = (min(a - w, b - h), max(a - w, b - h), x, y); best = s if best is None or s < best else best
                if best is None: return None
                x, y = best[2:]; at[i] = (x, y); new = []
                for (X, Y, a, b) in free:
                    if x >= X + a or x + w <= X or y >= Y + b or y + h <= Y: new.append((X, Y, a, b)); continue
                    if x > X: new.append((X, Y, x - X, b))
                    if x + w < X + a: new.append((x + w, Y, X + a - x - w, b))
                    if y > Y: new.append((X, Y, a, y - Y))
                    if y + h < Y + b: new.append((X, y + h, a, Y + b - y - h))
                new = sorted(set(new), key=lambda r: -r[2] * r[3]); free = []
                for r in new:
                    if not any(r[0] >= q[0] and r[1] >= q[1] and r[0] + r[2] <= q[0] + q[2] and r[1] + r[3] <= q[1] + q[3] for q in free): free.append(r)
            return at
        best = (0, None)
        for o in order:
            a, b = 1., self.size / max(max(w, h) for w, h in B)
            for _ in range(18): m = (a + b) / 2; a, b = (m, b) if lay(m, o) is not None else (a, m)
            if a > best[0]: best = (a, o)
        self.px = best[0]; at = lay(*best)
        for i, p in enumerate(self.p): p['at'] = np.array(at[i], float) + gap; p['uv'] = ((p['uvm'] - p['lo']) * p['zoom'] * self.px + p['at']) / self.size
        print(self.mat, 'texel', round(1000 / self.px, 2), 'mm'); return self


    def nest(self, cells=320, tries=1500, seed=1):
        """Finds a larger scale than pack() for patches that are no boxes: they lie by their true outline, upright or upside down, so that every thread keeps its direction. Tries many orders and goes on from the best one"""
        from PIL import Image, ImageDraw
        from scipy.fft import rfft2, irfft2, next_fast_len
        from scipy.ndimage import binary_dilation
        rng = np.random.default_rng(seed); Q = [(p['uvm'] - p['uvm'].min(0)) * p['zoom'] for p in self.p]; B = [q.max(0) for q in Q]; n, cell = len(Q), self.size / cells; size = np.array([b.prod() for b in B]); turned = lambda i, k: B[i] - Q[i] if k else Q[i]; fast = next_fast_len(cells * 2)
        def shape(i, k, px):
            q = turned(i, k) * px / cell; w, h = np.ceil(q.max(0)).astype(int) + 1; im = Image.new('L', (int(w) * 4, int(h) * 4)); d = ImageDraw.Draw(im)
            for a, b, c in q[self.p[i]['f']] * 4: d.polygon([tuple(a), tuple(b), tuple(c)], fill=1, outline=1)
            m = np.pad(np.asarray(im).reshape(h, 4, w, 4).max((1, 3)), 1).astype(np.float32); return m, binary_dilation(m > 0, np.ones((3, 3)))
        def lay(M, order, turn, lean):
            """every patch goes where it lies closest to the corner without touching what lies there already. Between two patches one cell stays empty"""
            full = np.zeros((cells, cells), np.float32); at = {}
            for i in order:
                m, wide = M[i][turn[i]]; h, w = m.shape
                if h > cells or w > cells: return None
                y, x = np.nonzero(irfft2(rfft2(full, (fast, fast)) * np.conj(rfft2(m, (fast, fast))), (fast, fast))[:cells - h + 1, :cells - w + 1] < .5)
                if not len(y): return None
                k = np.argmin((y + h) * lean[0] + (x + w) * lean[1] + np.maximum(y + h, x + w) * lean[2]); y, x = y[k], x[k]; full[y:y + h, x:x + w] += wide; at[i] = (turn[i], x + 1, y + 1)
            return at
        self.pack(); px, good, at, M, big = self.px * .98, None, None, None, min(n, 10)
        for _ in range(tries):
            if M is None: M = [[shape(i, k, px * 1.01) for k in (0, 1)] for i in range(n)]
            if good and rng.random() < .6:
                o, turn, lean = list(good[0]), good[1].copy(), np.maximum(good[2] + rng.normal(0, .1, 3), .001); i, j = rng.integers(0, big, 2); o[i], o[j] = o[j], o[i]
                if rng.random() < .5: turn[o[rng.integers(0, big)]] ^= 1
            else: o = np.argsort(-size * np.exp(rng.normal(0, .5, n))).tolist(); turn = rng.integers(0, 2, n); lean = rng.random(3) ** 2 + .001
            r = lay(M, o, turn, lean)
            if r: px, at, good, M = px * 1.01, r, (o, turn, lean), None
        if at and px > self.px:
            self.px = px
            for i, p in enumerate(self.p): k, x, y = at[i]; p['uv'] = (turned(i, k) * px + np.array([x, y]) * cell) / self.size
        print(self.mat, 'texel', round(1000 / self.px, 2), 'mm, by outline'); return self


def smooth_mesh(v, f, times=10, amount=.5, keep=None):
    n = len(v); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.unique(np.sort(e, 1), axis=0); A = sp.csr_matrix((np.ones(2 * len(e)), (np.concatenate([e[:, 0], e[:, 1]]), np.concatenate([e[:, 1], e[:, 0]]))), (n, n)); d = np.maximum(np.asarray(A.sum(1)).ravel(), 1); A = sp.diags(1 / d) @ A; v = v.copy(); q = amount if keep is None else amount * (1 - np.asarray(keep, float))[:, None]
    for _ in range(times): v = v + (A @ v - v) * q
    return v


def occlusion(P, N, mask, target, step=4, rays=40, far=.12, seed=1):
    """soft shadow in folds and under edges: share of free sky per texture point, from rays"""
    import cv2, trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector
    H, W = mask.shape; R = RayMeshIntersector(trimesh.Trimesh(target[0], target[1], process=False)); ys, xs = np.nonzero(mask[::step, ::step]); p, n = P[::step, ::step][ys, xs], unit(N[::step, ::step][ys, xs]); rng = np.random.default_rng(seed); acc = np.zeros(len(p))
    for k in range(rays): z = unit(unit(rng.normal(size=(len(p), 3))) + n * 1.02); h = hits(R, p + n * .0012 + z * .0006, z, False, far); acc += np.where(np.isnan(h), 1, np.clip(h / far, 0, 1) ** .6)
    a = np.zeros((len(range(0, H, step)), len(range(0, W, step))), F32); m = np.zeros_like(a); a[ys, xs] = acc / rays; m[ys, xs] = 1; w = gaussian_filter(m, .9); a = np.where(w > 1e-3, gaussian_filter(a, .9) / np.maximum(w, 1e-3), 1).astype(F32); a = C.bleed(a, m > .5, 6); return np.clip(cv2.resize(a, (W, H), interpolation=cv2.INTER_CUBIC), 0, 1)
