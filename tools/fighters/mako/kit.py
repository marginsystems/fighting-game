"""Small tools shared by all steps that build Mako: drawing triangles into pictures, noise, smoothing, clay previews."""
import json, os, time
import numpy as np
import numba as nb

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../..'))
CACHE = os.environ.get('MAKO_CACHE', os.path.join(REPO, '.cache/mako'))
F = np.float32
os.makedirs(CACHE, exist_ok=True)
T0 = time.time()


# short names for the pack's joints, as our steps use them (R is his right)
SHORT = {'root': 'pelvis', 'waist': 'spine_02', 'chest': 'spine_03', 'neck': 'neck_01', 'head': 'Head', **{a + S: f'{b}_{s}' for S, s in (('R', 'r'), ('L', 'l')) for a, b in (
    ('arm', 'upperarm'), ('fore', 'lowerarm'), ('hand', 'hand'), ('thigh', 'thigh'), ('shin', 'calf'), ('foot', 'foot'), ('toe', 'ball'), ('toetip', 'ball_leaf'), *[(f'{f}{j}', f'{f}_0{j}' + ('_leaf' if j == 4 else '')) for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for j in (1, 2, 3, 4)])}}
PARTS = {'root': ['root', 'pelvis'], 'waist': ['spine_01', 'spine_02'], 'chest': ['spine_03', 'clavicle_l', 'clavicle_r']}       # joints that count as one for our steps


def joints():
    """The 65 joints as [{name, parent}] and the index of every joint, by its own and by its short name."""
    b = json.load(open(os.path.join(CACHE, 'bones.json'))); ix = {x['name']: i for i, x in enumerate(b)}; ix.update({k: ix[v] for k, v in SHORT.items() if k not in ('root',)}); return b, ix
def share(w, *names):
    """How much of each point belongs to these joints (short or own names)."""
    _, ix = joints(); i = sorted({ix[x] if x in ix else 0 for n in names for x in PARTS.get(n, [n])}); return w[:, i].sum(1)


def say(*a): print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)
def unit(v, axis=-1): return v / np.maximum(np.linalg.norm(v, axis=axis, keepdims=True), 1e-9)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def tris(quads): q = np.asarray(quads); t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
def save(name, **k): np.savez(os.path.join(CACHE, name + '.npz'), **k)
def load(name): return dict(np.load(os.path.join(CACHE, name + '.npz'), allow_pickle=True))


def finer(v, q, vt, t, w):
    """Twice as fine (Catmull-Clark). A square whose last two corners are the same is a triangle. Places are smoothed, layout and weights stay straight, so the old points keep their own weights."""
    n, m = len(v), len(q); three = q[:, 2] == q[:, 3]; size = np.where(three, 3, 4); k = [np.where(three & (i == 3), 2, i) for i in range(4)]; row = np.arange(m)
    mean = lambda a, f: (a[f[:, 0]] + a[f[:, 1]] + a[f[:, 2]] + a[f[:, 3]] * ~three[:, None]) / size[:, None]; C = mean(v, q)
    fa, ia = np.nonzero(np.arange(4)[None] < size[:, None]); ib = (ia + 1) % size[fa]                                       # every side of every face
    def sides(f): a, b = f[fa, ia], f[fa, ib]; u, inv = np.unique(np.stack([np.minimum(a, b), np.maximum(a, b)], 1), axis=0, return_inverse=True); return u, inv.reshape(-1)
    e, inv = sides(q); two = np.bincount(inv); mid = v[e].mean(1); add = lambda i, x, size_: np.stack([np.bincount(i, x[:, j], size_) for j in range(x.shape[1])], 1); E = np.where((two == 2)[:, None], (v[e].sum(1) + add(inv, C[fa], len(e))) / 4, mid)
    val = np.bincount(q[fa, ia], minlength=n); Fm = add(q[fa, ia], C[fa], n) / np.maximum(val, 1)[:, None]; en = np.bincount(e.ravel(), minlength=n); Rm = add(e.ravel(), np.repeat(mid, 2, 0), n) / np.maximum(en, 1)[:, None]; g = np.maximum(en, 1)[:, None]; V = (Fm + 2 * Rm + (g - 3) * v) / g
    rim = two == 1; on = np.zeros(n, bool); on[e[rim].ravel()] = True; s = add(e[rim].ravel(), np.repeat(mid[rim], 2, 0), n); c = np.bincount(e[rim].ravel(), minlength=n); V = np.where(on[:, None], (s / np.maximum(c, 1)[:, None] + v) / 2, V); V = np.where(en[:, None] == 0, v, V)
    et, invt = sides(t); side = np.zeros((m, 4), int); sidet = side.copy(); side[fa, ia] = inv; sidet[fa, ia] = invt; before = (ia - 1) % size[fa]
    Q = np.stack([q[fa, ia], n + side[fa, ia], n + len(e) + fa, n + side[fa, before]], 1); T = np.stack([t[fa, ia], len(vt) + sidet[fa, ia], len(vt) + len(et) + fa, len(vt) + sidet[fa, before]], 1)
    return np.concatenate([V, E, C]), Q, np.concatenate([vt, vt[et].mean(1), mean(vt, t)]), T, np.concatenate([w, w[e].mean(1), mean(w, q)])


def normals(v, tri):
    n = np.zeros((len(v), 3)); a, b, c = v[tri[:, 0]], v[tri[:, 1]], v[tri[:, 2]]
    fn = np.cross(b - a, c - a)
    for k in range(3):
        for d in range(3): n[:, d] += np.bincount(tri[:, k], fn[:, d], len(v))
    return unit(n).astype(F)


@nb.njit(parallel=True, fastmath=True, cache=True)
def _raster(px, py, pz, tri, w, h, depth, ids, bu, bv, cull):
    bands = 16
    for band in nb.prange(bands):
        lo, hi = h * band // bands, h * (band + 1) // bands
        for t in range(len(tri)):
            a, b, c = tri[t, 0], tri[t, 1], tri[t, 2]
            x0, y0, x1, y1, x2, y2 = px[a], py[a], px[b], py[b], px[c], py[c]
            ylo, yhi = min(y0, y1, y2), max(y0, y1, y2)
            if yhi < lo or ylo > hi: continue
            area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
            if area == 0 or (cull and area > 0): continue
            ya, yb = max(int(np.ceil(ylo - .5)), lo), min(int(np.floor(yhi - .5)), hi - 1)
            xa, xb = max(int(np.ceil(min(x0, x1, x2) - .5)), 0), min(int(np.floor(max(x0, x1, x2) - .5)), w - 1)
            k = 1. / area
            for y in range(ya, yb + 1):
                fy = y + .5
                for x in range(xa, xb + 1):
                    fx = x + .5
                    w0 = ((x1 - fx) * (y2 - fy) - (x2 - fx) * (y1 - fy)) * k
                    w1 = ((x2 - fx) * (y0 - fy) - (x0 - fx) * (y2 - fy)) * k
                    w2 = 1. - w0 - w1
                    if w0 >= -1e-6 and w1 >= -1e-6 and w2 >= -1e-6:
                        z = w0 * pz[a] + w1 * pz[b] + w2 * pz[c]
                        if z < depth[y, x]: depth[y, x] = z; ids[y, x] = t; bu[y, x] = w0; bv[y, x] = w1


def raster(px, py, pz, tri, w, h, cull=False):
    """Which triangle covers each picture point, and where in it. Returns depth, id (-1 = none), two weights."""
    depth = np.full((h, w), np.inf, F); ids = np.full((h, w), -1, np.int32); bu = np.zeros((h, w), F); bv = np.zeros((h, w), F)
    _raster(np.asarray(px, np.float64), np.asarray(py, np.float64), np.asarray(pz, np.float64), np.asarray(tri, np.int64), w, h, depth, ids, bu, bv, cull)
    return depth, ids, bu, bv


def pick(a, tri, ids, bu, bv, mask):
    """Values given at the corners, read at the drawn points."""
    t = tri[ids[mask]]; u, v = bu[mask][:, None], bv[mask][:, None]
    a = a if a.ndim > 1 else a[:, None]
    return a[t[:, 0]] * u + a[t[:, 1]] * v + a[t[:, 2]] * (1 - u - v)


# ---- noise on points in space
@nb.njit(fastmath=True, cache=True)
def _h(x, y, z, s):
    n = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791) ^ (s * 2654435)
    n = (n ^ (n >> 13)) * 1274126177 & 0x7fffffff
    return n ^ (n >> 16)


@nb.njit(parallel=True, fastmath=True, cache=True)
def _perlin(p, freq, octaves, gain, seed):
    out = np.zeros(len(p), np.float32)
    for i in nb.prange(len(p)):
        amp, f, total = 1., freq, 0.
        for o in range(octaves):
            x, y, z = p[i, 0] * f, p[i, 1] * f, p[i, 2] * f
            xi, yi, zi = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); fx, fy, fz = x - xi, y - yi, z - zi
            u, v, w = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10), fz * fz * fz * (fz * (fz * 6 - 15) + 10)
            s = 0.
            for a in range(2):
                for b in range(2):
                    for c in range(2):
                        k = _h(xi + a, yi + b, zi + c, seed + o) % 12; gx, gy, gz = fx - a, fy - b, fz - c
                        if k < 4: g = (gx if k & 1 else -gx) + (gy if k & 2 else -gy)
                        elif k < 8: g = (gx if k & 1 else -gx) + (gz if k & 2 else -gz)
                        else: g = (gy if k & 1 else -gy) + (gz if k & 2 else -gz)
                        s += g * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
            total += s * amp; amp *= gain; f *= 2.03
        out[i] = total
    return out


def noise(p, size, octaves=4, gain=.5, seed=0):
    """Soft noise, about -1..1. size: how big the largest blobs are, in metres."""
    return _perlin(np.ascontiguousarray(p, np.float64), 1. / size, octaves, gain, seed)


@nb.njit(parallel=True, fastmath=True, cache=True)
def _cells(p, freq, seed):
    out = np.zeros((len(p), 3), np.float32)
    for i in nb.prange(len(p)):
        x, y, z = p[i, 0] * freq, p[i, 1] * freq, p[i, 2] * freq
        xi, yi, zi = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); d1, d2, who = 9., 9., 0
        for a in range(-1, 2):
            for b in range(-1, 2):
                for c in range(-1, 2):
                    h = _h(xi + a, yi + b, zi + c, seed); q0 = xi + a + (h & 1023) / 1023.; q1 = yi + b + ((h >> 10) & 1023) / 1023.; q2 = zi + c + ((h >> 20) & 1023) / 1023.
                    d = (q0 - x) ** 2 + (q1 - y) ** 2 + (q2 - z) ** 2
                    if d < d1: d2 = d1; d1 = d; who = h
                    elif d < d2: d2 = d
        out[i, 0] = np.sqrt(d1); out[i, 1] = np.sqrt(d2); out[i, 2] = (_h(who & 65535, who >> 16, 7, 3) & 65535) / 65535.
    return out


def cells(p, size, seed=0):
    """Distance to the nearest and second nearest scattered point (in cells) and a number of that point's own."""
    return _cells(np.ascontiguousarray(p, np.float64), 1. / size, seed)


# ---- looking at things without a browser
def view(yaw=0, pitch=0, roll=0):
    """Rows: right, up, toward the eye. yaw 0 looks at the front of the fighter (he looks along +x)."""
    a, b = np.radians(yaw), np.radians(pitch)
    toward = np.array([np.cos(a) * np.cos(b), np.sin(b), np.sin(a) * np.cos(b)]); right = np.array([np.sin(a), 0, -np.cos(a)])
    return np.stack([right, np.cross(toward, right), toward])


@nb.njit(parallel=True, fastmath=True, cache=True)
def _ssao(z, ids, scale, out, rad):
    h, w = z.shape
    for y in nb.prange(h):
        for x in range(w):
            if ids[y, x] < 0: continue
            s, n = 0., 0
            for k in range(20):
                a = k * 2.399963 + ((x * 7 + y * 13) % 11) * .57; r = rad * np.sqrt((k + .5) / 20.)
                i, j = int(y + r * np.sin(a)), int(x + r * np.cos(a)); n += 1
                if 0 <= i < h and 0 <= j < w and ids[i, j] >= 0:
                    d = (z[y, x] - z[i, j]) * scale / r
                    if d > .05: s += min(d, 1.5) / 1.5 / (1. + max(0., d - 3.))
            out[y, x] = 1. - s / n


def clay(v, tri, path=None, yaw=0, pitch=0, at=None, tall=2.1, size=(700, 1000), normal=None, colour=None, key=(-.55, .75, .55), rough=.45, cull=False):
    """A quick picture: hard key light, cold rim, dark creases. colour: per corner, 0..1 linear."""
    w, h = size; R = view(yaw, pitch); at = np.array(at if at is not None else [0, .98, 0]); s = h / tall
    c = (v - at) @ R.T; n = normals(v, tri) if normal is None else normal
    px, py = c[:, 0] * s + w / 2, h / 2 - c[:, 1] * s
    z, ids, bu, bv = raster(px, py, -c[:, 2], tri, w, h, cull); m = ids >= 0
    N = unit(pick(n @ R.T, tri, ids, bu, bv, m)); N[N[:, 2] < 0] *= -1
    ao = np.ones((h, w), F); _ssao(np.where(m, z, 9e9).astype(F), ids, s, ao, max(8., .035 * s)); ao = ao[m]
    L, H = unit(np.array(key)), unit(np.array(key) + [0, 0, 1]); rim = unit(np.array([.85, .3, -.42]))
    base = pick(colour, tri, ids, bu, bv, m) if colour is not None else np.full((m.sum(), 3), .42)
    d = np.clip(N @ L, 0, 1) * 1.5; amb = (.10 + .12 * (N[:, 1] * .5 + .5)) * ao ** 1.6
    sp = np.clip(N @ H, 0, 1) ** (2 / rough ** 4) * .35 / rough ** 2 * .3; r = np.clip(N @ rim, 0, 1) ** 1.2 * .8
    out = np.full((h, w, 3), .035, F)
    out[m] = base * (d * ao ** .7 + amb)[:, None] * [1, .96, .9] + base * r[:, None] * [.6, .8, 1.] + (sp * ao)[:, None]
    img = (np.clip(out / (1 + out * .25), 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
    if path:
        from PIL import Image; os.makedirs(os.path.dirname(path) or '.', exist_ok=True); Image.fromarray(img).save(path, quality=90)
    return img


def sheet(images, path, cols=4):
    from PIL import Image
    h, w = max(i.shape[0] for i in images), max(i.shape[1] for i in images); rows = -(-len(images) // cols); out = np.zeros((h * rows, w * min(cols, len(images)), 3), np.uint8)
    for k, i in enumerate(images): r, c = divmod(k, cols); out[r * h:r * h + i.shape[0], c * w:c * w + i.shape[1]] = i
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True); Image.fromarray(out).save(path, quality=90)



# ---- baking. Pictures follow glTF: u to the right, v DOWN, green of a normal map points up in the picture.
@nb.njit(parallel=True, fastmath=True, cache=True)
def _slopes(h, P, ids, far):
    H, W = h.shape; gu, gv = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32)
    for line in nb.prange(H):
        y = np.int64(line)
        for x in range(W):
            if ids[y, x] < 0: continue
            for axis in range(2):
                s, n = 0., 0
                for d in (-1, 1):
                    i, j = (y, x + d) if axis == 0 else (y + d, x)
                    if 0 <= i < H and 0 <= j < W and ids[i, j] >= 0 and (P[i, j, 0] - P[y, x, 0]) ** 2 + (P[i, j, 1] - P[y, x, 1]) ** 2 + (P[i, j, 2] - P[y, x, 2]) ** 2 < far * far: s += (h[i, j] - h[y, x]) * d; n += 1
                if n:
                    if axis == 0: gu[y, x] = s / n * W
                    else: gv[y, x] = s / n * H
    return gu, gv


@nb.njit(parallel=True, cache=True)
def _grow(img, mask, out, om):
    H, W, C = img.shape
    for line in nb.prange(H):
        y = np.int64(line)
        for x in range(W):
            om[y, x] = mask[y, x]
            for c in range(C): out[y, x, c] = img[y, x, c]
            if mask[y, x]: continue
            n = 0; s = np.zeros(C)
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    a, b = y + i, x + j
                    if 0 <= a < H and 0 <= b < W and mask[a, b]:
                        n += 1
                        for c in range(C): s[c] += img[a, b, c]
            if n:
                om[y, x] = True
                for c in range(C): out[y, x, c] = s[c] / n


def grow(img, mask, steps=12):
    """Lets the edge colours of every island run outward, so that no seam shows."""
    img = np.asarray(img, F); img = img if img.ndim == 3 else img[..., None]; mask = mask.copy()
    for _ in range(steps): out, om = np.empty_like(img), np.empty_like(mask); _grow(img, mask, out, om); img, mask = out, om
    return img


class Sheet:
    """A mesh laid out as a picture. For every covered texel: P place, N direction, and the frame three.js uses for normal maps."""
    def __init__(s, v, tri, uv, n, w, h=None):
        h = h or w; s.w, s.h, s.tri = w, h, tri; _, s.ids, s.bu, s.bv = raster(uv[:, 0] * w, uv[:, 1] * h, np.zeros(len(uv)), tri, w, h); s.mask = s.ids >= 0
        s.P, s.N = s.read(v).astype(F), unit(s.read(n)).astype(F)
        a, b, c = tri.T; e1, e2, d1, d2 = v[b] - v[a], v[c] - v[a], uv[b] - uv[a], uv[c] - uv[a]; k = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; k = np.where(np.abs(k) < 1e-14, 1e-14, k)[:, None]
        s.Pu, s.Pv = ((e1 * d2[:, 1:] - e2 * d1[:, 1:]) / k).astype(F), ((e2 * d1[:, :1] - e1 * d2[:, :1]) / k).astype(F)
    def read(s, a): return pick(np.asarray(a), s.tri, s.ids, s.bu, s.bv, s.mask)
    def full(s, x, back=0.):
        x = np.asarray(x); out = np.full((s.h, s.w) + x.shape[1:], back, x.dtype if x.dtype != np.float64 else F); out[s.mask] = x; return out
    def bend(s, height, N=None):
        """The direction of the surface after it is raised by `height` (metres, one number per covered texel)."""
        N = s.N if N is None else N; gu, gv = _slopes(s.full(height.astype(F)), s.full(s.P), s.ids, .02); gu, gv = gu[s.mask][:, None], gv[s.mask][:, None]; t = s.ids[s.mask]
        Pu, Pv = s.Pu[t], s.Pv[t]; Pu = Pu - N * (Pu * N).sum(1, keepdims=True); Pv = Pv - N * (Pv * N).sum(1, keepdims=True)
        a, b, c = (Pu * Pu).sum(1, keepdims=True), (Pu * Pv).sum(1, keepdims=True), (Pv * Pv).sum(1, keepdims=True); k = np.maximum(a * c - b * b, 1e-12)
        return unit(N - (Pu * (c * gu - b * gv) + Pv * (a * gv - b * gu)) / k).astype(F)
    def normal(s, want):
        """A picture of the directions `want` as an 8-bit normal map."""
        t = s.ids[s.mask]; N, Pu, Pv = s.N, s.Pu[t], s.Pv[t]; sg = np.sign((np.cross(Pu, Pv) * N).sum(1, keepdims=True)); T, B = np.cross(Pv, N) * sg, -np.cross(N, Pu) * sg
        k = 1 / np.sqrt(np.maximum(np.maximum((T * T).sum(1), (B * B).sum(1)), 1e-20))[:, None]; T, B = T * k, B * k
        a, b, c = (T * T).sum(1), (T * B).sum(1), (B * B).sum(1); x, y, z = (want * T).sum(1), (want * B).sum(1), (want * N).sum(1); d = np.maximum(a * c - b * b, 1e-9)
        m = unit(np.stack([(c * x - b * y) / d, (a * y - b * x) / d, np.maximum(z, .05)], 1)); img = grow(s.full(m.astype(F)), s.mask); img[(img ** 2).sum(-1) < 1e-6] = [0, 0, 1]
        return np.clip(np.round(unit(img) * 127.5 + 127.5), 0, 255).astype(np.uint8)
    def colour(s, c, linear=True):
        """A picture of one value or colour per covered texel (0..1). linear: turn it into sRGB."""
        img = np.clip(grow(s.full(np.asarray(c, F)), s.mask), 0, 1); img = np.where(img < .0031308, img * 12.92, 1.055 * img ** (1 / 2.4) - .055) if linear else img
        return np.clip(np.round(img * 255), 0, 255).astype(np.uint8)


def linear(img): x = np.asarray(img, F) / 255; return np.where(x < .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4).astype(F)
def texture(name, img):
    """Keeps a finished picture for the packing step: <material>_colour, _normal, _orm (occlusion, roughness, metal) or _mask (thin flesh, sweat, veins)."""
    from PIL import Image; d = os.path.join(CACHE, 'tex'); os.makedirs(d, exist_ok=True); img = img[..., 0] if img.ndim == 3 and img.shape[2] == 1 else img; Image.fromarray(img).save(os.path.join(d, name + '.png'))


def sky(p, n, v, tri, rays=140, size=900, reach=None, bias=.004):
    """How much open sky every point sees (0 dark .. 1 open), with the mesh v, tri in the way. reach: ignore what is farther away than this."""
    i = np.arange(rays) + .5; ph = np.arccos(1 - 2 * i / rays); th = np.pi * (1 + 5 ** .5) * i; D = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1)
    c, r = (v.min(0) + v.max(0)) / 2, np.linalg.norm(np.ptp(v, 0)) / 2 + .01; s = size / 2 / r; got, all_ = np.zeros(len(p)), np.zeros(len(p)); q = p + n * bias
    for d in D:
        a = unit(np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0])); b = np.cross(d, a); vv = v - c; z, *_ = raster(vv @ a * s + size / 2, vv @ b * s + size / 2, -(vv @ d), tri, size, size)
        k = np.clip(n @ d, 0, 1); on = k > 0; o = q[on] - c; x, y = np.clip((o @ a * s + size / 2).astype(int), 0, size - 1), np.clip((o @ b * s + size / 2).astype(int), 0, size - 1); gap = -(o @ d) - z[y, x]
        hid = gap > bias * .7; hid = hid & (gap < reach) if reach else hid; got[on] += k[on] * ~hid; all_[on] += k[on]
    return got / np.maximum(all_, 1e-6)
