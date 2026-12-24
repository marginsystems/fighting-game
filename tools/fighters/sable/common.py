"""Shared by every script that builds Sable: places, mesh helpers, texture baking and a small viewer.
Space: the pack's own (see pack.py): metres, y up, she looks along +z, her right side is at -x, arms straight out."""
import os, re, sys
import numpy as np
from numba import njit, prange

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
CACHE = os.environ.get('SABLE_CACHE', os.path.join(ROOT, '.cache/sable'))
PIECES, TEX, PICS = (os.path.join(CACHE, d) for d in ('pieces', 'tex', 'pics'))
for d in (PIECES, TEX, PICS): os.makedirs(d, exist_ok=True)
F32 = np.float32


# ---- meshes
def fans(ls, lt, li):
    """triangles of polygons, and the loop index of every triangle corner"""
    f, c = [], []
    for k in np.unique(lt):
        s = ls[lt == k]
        for j in range(1, k - 1): c.append(np.stack([s, s + j, s + j + 1], 1))
    c = np.concatenate(c)
    return li[c], c


def normals(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    fn = np.cross(b - a, c - a).astype(np.float64)
    n = np.zeros((len(v), 3))
    for i in range(3): 
        for k in range(3): n[:, k] += np.bincount(f[:, i], fn[:, k], len(v))
    return (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-20)).astype(F32)


def round_normals(v, f):
    """normals that do not see the borders of the UVs: points at the same place share one"""
    _, first, weld = np.unique(np.round(np.asarray(v, float) * 1e6).astype(np.int64), axis=0, return_index=True, return_inverse=True); weld = weld.reshape(-1); return normals(np.asarray(v)[first], weld[f])[weld]


def split(v, f, uvl, extra=()):
    """one vertex per place and uv. v (n,3), f (m,3) places, uvl (m,3,2) uv per corner. Returns v, f, uv, origin index and the extras"""
    key = np.concatenate([f.reshape(-1, 1).astype(np.int64), np.round(uvl.reshape(-1, 2) * 65536).astype(np.int64)], 1)
    u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    src = u[:, 0]
    return v[src], inv.reshape(-1, 3).astype(np.int32), uvl.reshape(-1, 2)[first].astype(F32), src, [e[src] for e in extra]


def grid_faces(rows, cols, close=False):
    """two triangles per cell of a grid of rows x cols vertices"""
    r, c = np.meshgrid(np.arange(rows - 1), np.arange(cols if close else cols - 1), indexing='ij')
    r, c = r.ravel(), c.ravel(); d = (c + 1) % cols
    a, b, e, g = r * cols + c, r * cols + d, (r + 1) * cols + c, (r + 1) * cols + d
    return np.concatenate([np.stack([a, e, b], 1), np.stack([b, e, g], 1)]).astype(np.int32)


def save(name, **k):
    """A piece: v, f, uv (0,0 is the top left of the texture), mat, jn (bone names) and w (n, bones), optional n, morphs, bones"""
    np.savez(os.path.join(PIECES, name + '.npz'), **k); print('piece', name, {a: getattr(b, 'shape', b if isinstance(b, str) else len(b) if hasattr(b, '__len__') else b) for a, b in k.items()})


def load(name): return np.load(os.path.join(PIECES, name + '.npz'), allow_pickle=True)


# ---- texture space. Pixel (x, y) = (u * W, v * H)
@njit(cache=True)
def _raster(p, f, a, W, H, out, mask, pad):
    for t in range(f.shape[0]):
        x0, y0 = p[f[t, 0], 0] * W - .5, p[f[t, 0], 1] * H - .5
        x1, y1 = p[f[t, 1], 0] * W - .5, p[f[t, 1], 1] * H - .5
        x2, y2 = p[f[t, 2], 0] * W - .5, p[f[t, 2], 1] * H - .5
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12: continue
        xa, xb = int(np.floor(min(x0, x1, x2) - pad)), int(np.ceil(max(x0, x1, x2) + pad))
        ya, yb = int(np.floor(min(y0, y1, y2) - pad)), int(np.ceil(max(y0, y1, y2) + pad))
        e = pad / max(abs(den) ** .5, 1.)
        for y in range(max(ya, 0), min(yb, H - 1) + 1):
            for x in range(max(xa, 0), min(xb, W - 1) + 1):
                b0 = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / den
                b1 = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / den
                b2 = 1 - b0 - b1
                inside = b0 >= -1e-6 and b1 >= -1e-6 and b2 >= -1e-6
                if inside or (mask[y, x] == 0 and b0 >= -e and b1 >= -e and b2 >= -e):
                    for k in range(a.shape[1]): out[y, x, k] = b0 * a[f[t, 0], k] + b1 * a[f[t, 1], k] + b2 * a[f[t, 2], k]
                    mask[y, x] = 2 if inside else 1


def raster(uv, f, attr, W, H=None, pad=1.0):
    """vertex data into texture space: (H, W, k) and a mask"""
    H = H or W; attr = np.asarray(attr, F32); attr = attr[:, None] if attr.ndim == 1 else attr
    out, mask = np.zeros((H, W, attr.shape[1]), F32), np.zeros((H, W), np.uint8)
    _raster(np.asarray(uv, np.float64), np.asarray(f, np.int64), attr, W, H, out, mask, pad)
    return out, mask > 0


def bleed(img, mask, far=1e9):
    """fills the space outside the islands with the nearest inside pixel"""
    from scipy.ndimage import distance_transform_edt
    d, (iy, ix) = distance_transform_edt(~mask, return_indices=True)
    out = img[iy, ix]
    if far < 1e8: out[d > far] = 0
    return out


def tangents(v, f, uv, n):
    """direction of growing u at every vertex, square to the normal, and the sign of the frame (v grows downwards)"""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; ua, ub, uc = uv[f[:, 0]], uv[f[:, 1]], uv[f[:, 2]]
    e1, e2, d1, d2 = b - a, c - a, ub - ua, uc - ua
    r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; s = np.sign(r) / np.maximum(np.abs(r), 1e-14)
    t = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * s[:, None]; q = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) * s[:, None]
    area = np.linalg.norm(np.cross(e1, e2), axis=1, keepdims=True)
    t = t / np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-20) * area; q = q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-20) * area
    T, Q = np.zeros((len(v), 3)), np.zeros((len(v), 3))
    for i in range(3):
        for k in range(3): T[:, k] += np.bincount(f[:, i], t[:, k], len(v)); Q[:, k] += np.bincount(f[:, i], q[:, k], len(v))
    T = T - n * (T * n).sum(1, keepdims=True); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-20)
    sign = np.where((np.cross(n, T) * Q).sum(1) < 0, -1., 1.)
    return T.astype(F32), sign.astype(F32)


def normal_map(v, f, uv, n, high, mask=None):
    """high: (H, W, 3) wanted normals in space. Returns the tangent space map as glTF wants it (x right, y up in the picture) in 0..1"""
    H, W = high.shape[:2]; T, s = tangents(v, f, uv, n)
    a, m = raster(uv, f, np.concatenate([n, T, s[:, None]], 1), W, H)
    unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-20)
    N = unit(a[..., :3]); t = a[..., 3:6]; t = unit(t - N * (t * N).sum(-1, keepdims=True)); b = np.cross(N, t) * np.sign(a[..., 6:7])     # b points down the picture
    h = unit(high); out = np.stack([(h * t).sum(-1), -(h * b).sum(-1), (h * N).sum(-1)], -1)
    out[..., 2] = np.maximum(out[..., 2], .05); out = unit(out); m = m if mask is None else m & mask
    out = bleed(out.astype(F32), m, 24); out[(out == 0).all(-1)] = (0, 0, 1)
    return out * .5 + .5


def bump(P, N, h, mask=None):
    """Raises a surface by the picture h (metres) along its normals and returns the new normals. P, N: (H, W, 3) places and normals"""
    dx = lambda a: np.gradient(a, axis=1).astype(F32)
    dy = lambda a: np.gradient(a, axis=0).astype(F32)
    if mask is not None: P = bleed(P, mask); N = bleed(N, mask); h = bleed(h, mask)
    Px, Py, hx, hy = dx(P), dy(P), dx(h)[..., None], dy(h)[..., None]
    det = (N * np.cross(Px, Py)).sum(-1, keepdims=True); det = np.where(np.abs(det) < 1e-16, 1e-16, det)
    g = (hx * np.cross(Py, N) + hy * np.cross(N, Px)) / det
    out = N - np.clip(g, -4, 4); return out / np.maximum(np.linalg.norm(out, axis=-1, keepdims=True), 1e-9)


# ---- noise in space, so that no seam shows
@njit(cache=True, inline='always')
def _h(i, j, k, s):
    n = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791) ^ (s * 2654435761)
    n &= 0xffffffff; n = ((n >> 16) ^ n) * 0x45d9f3b & 0xffffffff; n = ((n >> 16) ^ n) * 0x45d9f3b & 0xffffffff
    return ((n >> 16) ^ n) & 0xffffffff


@njit(parallel=True, cache=True)
def _noise(p, seed, out):
    for a in prange(p.shape[0]):
        x, y, z = p[a, 0], p[a, 1], p[a, 2]; i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); fx, fy, fz = x - i, y - j, z - k
        u, v, w = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10), fz * fz * fz * (fz * (fz * 6 - 15) + 10); t = 0.
        for c in range(8):
            di, dj, dk = c & 1, (c >> 1) & 1, (c >> 2) & 1; h = _h(i + di, j + dj, k + dk, seed)
            gx, gy, gz = (h & 1023) / 511.5 - 1, ((h >> 10) & 1023) / 511.5 - 1, ((h >> 20) & 1023) / 511.5 - 1
            t += (gx * (fx - di) + gy * (fy - dj) + gz * (fz - dk)) * (u if di else 1 - u) * (v if dj else 1 - v) * (w if dk else 1 - w)
        out[a] = t


def noise(P, scale, seed=0, octaves=1, gain=.5):
    """smooth noise around 0, about -1..1. scale: size of one bump in metres (or units of P)"""
    s = P.shape[:-1]; p = P.reshape(-1, 3).astype(F32); out, tmp, amp, tot = np.zeros(len(p), F32), np.zeros(len(p), F32), 1., 0.
    for o in range(octaves): _noise(p / scale * 2 ** o + 17.3 * o, seed + o * 101, tmp); out += tmp * amp; tot += amp; amp *= gain
    return (out / tot * 1.5).reshape(s)


@njit(parallel=True, cache=True)
def _cells(p, seed, out):
    for a in prange(p.shape[0]):
        x, y, z = p[a, 0], p[a, 1], p[a, 2]; i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); d1, d2, best = 9., 9., 0
        for di in range(-1, 2):
            for dj in range(-1, 2):
                for dk in range(-1, 2):
                    h = _h(i + di, j + dj, k + dk, seed); qx, qy, qz = i + di + (h & 1023) / 1023., j + dj + ((h >> 10) & 1023) / 1023., k + dk + ((h >> 20) & 1023) / 1023.
                    d = (qx - x) ** 2 + (qy - y) ** 2 + (qz - z) ** 2
                    if d < d1: d2 = d1; d1 = d; best = h
                    elif d < d2: d2 = d
        out[a, 0] = d1 ** .5; out[a, 1] = d2 ** .5; out[a, 2] = (_h(best & 0xffff, best >> 16, 7, seed) & 0xffff) / 65535.


def cells(P, scale, seed=0):
    """distance to the nearest and second nearest point of a random grid, and a random number per point"""
    s = P.shape[:-1]; p = (P.reshape(-1, 3) / scale).astype(F32); out = np.zeros((len(p), 3), F32); _cells(p, seed, out); return out.reshape(s + (3,))


def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# ---- pictures
def to8(x): return (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)
def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
def linear(x): return np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
def hexa(s): return np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], F32)


def write(name, img, quality=None):
    from PIL import Image
    p = os.path.join(TEX, name); Image.fromarray(img if img.dtype == np.uint8 else to8(img)).save(p); return p


def read(path):
    from PIL import Image
    return np.asarray(Image.open(path).convert('RGB'), F32) / 255


def view(parts, name, views=((0, 0), (40, 0), (90, 0), (180, 0)), size=(420, 900), zoom=None, center=None, key=(-.55, .65, .7), background=.10):
    """Software picture of [(v, f, colour or None, uv, maps)]. yaw 0 looks at her face (from +z), 90 at her right side (from -x). maps: {'color', 'normal'} pictures 0..1 (srgb, tangent)"""
    import embreex, trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    from PIL import Image
    parts = [tuple(p) + (None,) * (5 - len(p)) for p in parts]; off, V, F, I = 0, [], [], []
    for i, p in enumerate(parts): V.append(p[0]); F.append(p[1] + off); I.append(np.full(len(p[1]), i)); off += len(p[0])
    V, F, I = np.concatenate(V).astype(np.float64), np.concatenate(F), np.concatenate(I)
    N = np.concatenate([round_normals(p[0], p[1]) for p in parts]); R = RayMeshIntersector(trimesh.Trimesh(V, F, process=False)); W, H = size
    c = (V.min(0) + V.max(0)) / 2 if center is None else np.array(center, float); s = np.ptp(V, 0).max() * .52 if zoom is None else zoom; ims = []
    TT = np.concatenate([np.concatenate([a, b[:, None]], 1) if p[4] and 'normal' in p[4] else np.zeros((len(p[0]), 4)) for p in parts for a, b in [tangents(p[0], p[1], p[3], round_normals(p[0], p[1])) if p[4] and 'normal' in p[4] else (None, None)]])
    UV = np.concatenate([p[3] if p[3] is not None else np.zeros((len(p[0]), 2)) for p in parts])
    unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-20)
    for yaw, pitch in views:
        y, p = np.radians(yaw), np.radians(pitch); f = np.array([-np.sin(y) * np.cos(p), np.sin(p), np.cos(y) * np.cos(p)]); r = np.array([np.cos(y), 0, np.sin(y)]); u = np.cross(f, r)
        a, b = np.meshgrid((np.arange(W) + .5) / W * 2 - 1, 1 - (np.arange(H) + .5) / H * 2); o = c + r * a.ravel()[:, None] * s * W / H + u * b.ravel()[:, None] * s + f * 3
        tri, ray, loc = R.intersects_id(o, np.tile(-f, (len(o), 1)), multiple_hits=False, return_locations=True); im = np.zeros((W * H, 3)) + background
        if len(tri):
            fv = F[tri]; bar = trimesh.triangles.points_to_barycentric(V[fv], loc)[..., None]; n = unit((N[fv] * bar).sum(1)); base = np.full((len(tri), 3), .5); who = I[tri]; uv = (UV[fv] * bar).sum(1); T = (TT[fv] * bar).sum(1)
            for i, q in enumerate(parts):
                m = who == i
                if not m.any(): continue
                if q[2] is not None: base[m] = (q[2][fv[m] - sum(len(z[0]) for z in parts[:i])] * bar[m]).sum(1) if np.ndim(q[2]) == 2 else np.array(q[2])
                if q[4]:
                    if 'color' in q[4]: t = q[4]['color']; base[m] = linear(t[np.clip((uv[m, 1] * t.shape[0]).astype(int), 0, t.shape[0] - 1), np.clip((uv[m, 0] * t.shape[1]).astype(int), 0, t.shape[1] - 1)])
                    if 'normal' in q[4]:
                        t = q[4]['normal']; k = t[np.clip((uv[m, 1] * t.shape[0]).astype(int), 0, t.shape[0] - 1), np.clip((uv[m, 0] * t.shape[1]).astype(int), 0, t.shape[1] - 1)] * 2 - 1
                        tt = unit(T[m, :3] - n[m] * (T[m, :3] * n[m]).sum(-1, keepdims=True)); bb = np.cross(n[m], tt) * np.sign(T[m, 3:4]); n[m] = unit(tt * k[:, :1] - bb * k[:, 1:2] + n[m] * k[:, 2:])
            L = unit(r * key[0] + u * key[1] + f * key[2]); L2 = unit(r * .95 + u * .25 - f * .35); sh = np.ones(len(tri))
            hit = R.intersects_any(loc + n * 1.5e-4 + L * 1e-3, np.tile(L, (len(loc), 1))); sh[hit] = 0
            k = np.clip(n @ L, 0, 1) * sh * 2.0 + .10 + .16 * np.clip(n @ u * .5 + .5, 0, 1); rim = np.clip(n @ L2, 0, 1) * 1.1
            h = unit(L + f); sp = np.clip(n @ h, 0, 1) ** 40 * .30 * sh + np.clip(n @ unit(L2 + f), 0, 1) ** 20 * .25
            im[ray] = base * (k[:, None] * np.array([1.05, .98, .9]) + rim[:, None] * np.array([.55, .75, 1.])) + sp[:, None] * .5
        ims.append(im.reshape(H, W, 3))
    p = os.path.join(PICS, name); Image.fromarray(to8(np.clip(np.concatenate(ims, 1), 0, 1) ** (1 / 2.2))).save(p); print('picture', p); return p
