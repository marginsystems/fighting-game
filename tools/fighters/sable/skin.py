"""Sable's skin below the neck ring: neck, shoulders, arms, fingers, upper back and midriff on the pack's body.
The pack's mesh, UVs and weights stay; the muscles are sculpted on top (relief), the fine skin goes into the maps. Islands of the pack's UVs are only moved closer together."""
import sys
import numpy as np
from numba import njit, prange
from pack import *
from tone import skin, field

W, H = (2048, 1024) if '--fast' in sys.argv else (4096, 2048)
AXIS = (1.418, -.0575)                                  # height and depth of the middle of the stretched arm
# muscles of the arm: name, height in mm, places as (distance from the middle of the body, angle around the arm, half width). Angle 0 = front, 90 = up, 180 = back, 270 = down
ARM = [('deltoid front', 2.8, [(.122, 55, .013), (.165, 30, .024), (.215, 46, .020), (.262, 76, .009)]), ('deltoid middle', 3.0, [(.138, 88, .013), (.180, 84, .025), (.225, 85, .021), (.268, 86, .009)]), ('deltoid back', 2.8, [(.128, 128, .013), (.170, 141, .024), (.215, 124, .020), (.262, 97, .009)]),
       ('biceps', 3.6, [(.200, 14, .012), (.245, 12, .023), (.295, 8, .026), (.345, 4, .020), (.380, 0, .008)]), ('brachialis', 1.9, [(.285, 72, .010), (.325, 64, .014), (.366, 50, .010)]),
       ('triceps outer', 3.2, [(.200, 142, .012), (.245, 139, .021), (.290, 142, .019), (.332, 155, .009)]), ('triceps long', 3.0, [(.182, 216, .014), (.235, 208, .025), (.290, 204, .022), (.338, 194, .009)]), ('triceps inner', 1.8, [(.300, 252, .010), (.340, 240, .015), (.374, 226, .008)]), ('under the arm', 1.3, [(.190, 300, .012), (.240, 304, .012), (.300, 300, .008)]),
       ('brachioradialis', 3.2, [(.346, 62, .010), (.395, 55, .020), (.440, 42, .020), (.500, 25, .013), (.560, 12, .007)]), ('wrist extensor', 2.4, [(.376, 88, .009), (.425, 80, .015), (.480, 68, .013), (.550, 55, .007)]), ('finger extensor', 2.2, [(.396, 115, .008), (.445, 108, .014), (.510, 102, .012), (.585, 98, .006)]), ('ulnar extensor', 1.8, [(.402, 146, .008), (.455, 140, .012), (.530, 138, .009), (.600, 135, .005)]),
       ('ulnar flexor', 2.0, [(.394, 228, .010), (.445, 222, .017), (.520, 220, .012), (.600, 225, .006)]), ('flexors', 2.2, [(.396, 285, .010), (.445, 275, .019), (.510, 280, .014), (.590, 300, .006)]), ('pronator', 1.6, [(.386, 302, .008), (.415, 325, .011), (.455, 350, .008)]),
       ('elbow', .8, [(.386, 180, .012), (.400, 180, .011)]), ('inner elbow bone', .6, [(.380, 262, .010), (.386, 262, .010)])]
# muscles of the trunk: name, mm, side (1 seen from the front, -1 from the back), places as (distance from the middle, height, half width)
TRUNK = [('belly 1', 1.2, 1, [(.026, .985, .020), (.030, 1.050, .025), (.031, 1.094, .026)]), ('belly 2', 1.35, 1, [(.031, 1.129, .026), (.032, 1.150, .027)]), ('belly 3', 1.3, 1, [(.033, 1.178, .026), (.034, 1.197, .027)]), ('belly 4', 1.0, 1, [(.034, 1.224, .026), (.036, 1.240, .026)]),
         ('oblique', 2.4, 1, [(.104, 1.270, .018), (.096, 1.215, .023), (.090, 1.160, .026), (.084, 1.105, .025), (.076, 1.040, .016)]), ('rib slip 1', .5, 1, [(.108, 1.205, .009), (.090, 1.188, .008)]), ('rib slip 2', .5, 1, [(.112, 1.232, .009), (.095, 1.212, .008)]), ('rib slip 3', .5, 1, [(.106, 1.178, .009), (.088, 1.162, .008)]),
         ('back column', 3.0, -1, [(.022, .960, .014), (.027, 1.040, .020), (.031, 1.120, .023), (.032, 1.200, .023), (.030, 1.300, .020), (.026, 1.400, .012)]), ('lat', 1.8, -1, [(.118, 1.300, .026), (.100, 1.235, .028), (.074, 1.170, .024), (.052, 1.115, .014)]), ('flank', 1.4, -1, [(.095, 1.150, .020), (.092, 1.095, .022)]),
         ('infraspinatus', 2.4, -1, [(.066, 1.368, .020), (.105, 1.386, .021), (.140, 1.402, .012)]), ('teres', 2.3, -1, [(.090, 1.325, .014), (.120, 1.352, .017), (.146, 1.378, .011)]), ('trapezius', 1.7, -1, [(.022, 1.500, .014), (.045, 1.458, .020), (.085, 1.440, .017), (.122, 1.436, .010)]), ('trapezius low', 1.3, -1, [(.050, 1.420, .020), (.030, 1.375, .020), (.014, 1.310, .012)])]
NECK = [('neck muscle', 1.9, [(.0445, 1.552, -.030, .010), (.040, 1.520, -.012, .012), (.028, 1.482, .000, .010), (.013, 1.446, .024, .006)])]
GROOVES = [(.9, 1, [(0, 1.250, .006), (0, 1.130, .005)]), (1.0, -1, [(0, 1.440, .007), (0, 1.050, .007)])]      # middle of belly and back
FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb']


@njit(parallel=True, cache=True)
def _tubes(P, a, b, ra, rb, h, g, who, count, k, out):
    for i in prange(P.shape[0]):
        best = np.zeros(count) - 9.
        for s in range(len(h)):
            dx, dy, dz = b[s, 0] - a[s, 0], b[s, 1] - a[s, 1], b[s, 2] - a[s, 2]; px, py, pz = P[i, 0] - a[s, 0], P[i, 1] - a[s, 1], P[i, 2] - a[s, 2]
            t = min(1., max(0., (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12))); r = ra[s] + (rb[s] - ra[s]) * t
            d = ((px - t * dx) ** 2 + (py - t * dy) ** 2 + (pz - t * dz) ** 2) / (r * r) * .62; q = (h[s] + (g[s] - h[s]) * t) * (1 - d) ** 1.15 if d < 1 else -9.
            if q > best[who[s]]: best[who[s]] = q
        e = 1.                                                       # the skin between them is the zero level
        for m in range(count):
            if best[m] > 0: e += np.exp(min(best[m] / k, 60.)) - 1
        out[i] = k * np.log(e)


def surface(b):
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    t = trimesh.Trimesh(b['v'], b['tri'], process=False); return t, RayMeshIntersector(t)


def paths(b):
    """every muscle as pieces of tube that lie on the skin of the right side (x mirrored to the positive side)"""
    from scipy.spatial import cKDTree
    _, R = surface(b); near = cKDTree(b['v']); seg = []
    def hit(o, d): _, _, p = R.intersects_id(np.array([o]), np.array([d]), multiple_hits=False, return_locations=True); return p[0]
    def add(h, pts):
        way = np.concatenate([[0], np.cumsum([np.linalg.norm(q[0] - p[0]) for p, q in zip(pts, pts[1:])])]); up = [h * .00155 * max(0., np.sin(np.pi * x)) ** .75 if len(pts) > 2 else h * .00155 for x in way / way[-1]]      # swells in the middle, runs out at the ends
        for (p, r), (q, s), a, b in zip(pts, pts[1:], up, up[1:]): seg.append((p, q, r, s, a, b, add.n))
        add.n += 1
    add.n = 0
    for _, h, pts in ARM: add(h, [(hit([x, AXIS[0] + .16 * np.sin(np.radians(a)), AXIS[1] + .16 * np.cos(np.radians(a))], [0, -np.sin(np.radians(a)), -np.cos(np.radians(a))]), r) for x, a, r in pts])
    for _, h, side, pts in TRUNK: add(h, [(hit([x, y, .4 * side], [0, 0, -side]), r) for x, y, r in pts])
    for _, h, pts in NECK: add(h, [(b['v'][near.query([x, y, z])[1]], r) for x, y, z, r in pts])
    grooves = [(h * .001, np.array([hit([x, y, .4 * side], [0, 0, -side]) for x, y, _ in pts]), pts[0][2]) for h, side, pts in GROOVES]; return seg, add.n, grooves


def relief(P, b0=None, cache={}):
    """height of the sculpted muscles over the pack's skin at rest places P (..., 3), in metres"""
    if 'p' not in cache: cache['p'] = paths(b0 or fine(1))
    seg, count, grooves = cache['p']; q = np.asarray(P, float).reshape(-1, 3).copy(); q[:, 0] = np.abs(q[:, 0]); out = np.zeros(len(q)); a, b, ra, rb, h, g, who = (np.array(x) for x in zip(*seg)); _tubes(q, a, b, ra.astype(float), rb.astype(float), h.astype(float), g.astype(float), who, count, .00075, out)
    for depth, line_, r in grooves:
        for p, s in zip(line_, line_[1:]): d = s - p; t = np.clip((q - p) @ d / (d @ d), 0, 1)[:, None]; out -= depth * np.exp(-((q - p - t * d) ** 2).sum(1) / r ** 2)
    return out.reshape(np.asarray(P).shape[:-1])


# ---- which skin is there, and where it lies in the picture
def covered(b):
    """quads of fine(1) that clothes hide"""
    off = np.zeros(len(b['quads']), bool)
    for f in sorted(os.listdir(CACHE)):
        if f.startswith('cover_') and f.endswith('.npy'): off[np.load(os.path.join(CACHE, f))] = True
    return off


def tuck(v, n, f, deep=.004):
    """skin under the top goes up to `deep` metres inward, so that it cannot come through when both bend. The first row of points under a hem stays, so that the edge looks as painted.
    Wraps, gloves and leggings need no room"""
    import trimesh
    from scipy.spatial import cKDTree
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    g = load('top'); M = RayMeshIntersector(trimesh.Trimesh(g['v'], g['f'], process=False)); at, ray, _ = M.intersects_location(v - n * .002, n, multiple_hits=False); under = np.zeros(len(v), bool); under[ray[np.linalg.norm(at - v[ray], axis=1) < .014]] = True
    same = np.unique(np.round(v, 6), axis=0, return_inverse=True)[1].reshape(-1); seen = np.zeros(same.max() + 1, bool); seen[same[~under]] = True; q = same[f]; stay = np.zeros(len(seen), bool); stay[q[seen[q].any(1)]] = True; stay = stay[same]
    d = np.zeros(len(v)); d[~stay] = cKDTree(v[stay]).query(v[~stay])[0]; t = np.clip(d / .008, 0, 1); print('skin under the top:', int(under.sum()), 'of', len(v), 'points, tucked in', int((~stay).sum())); return v - n * (deep * t * t * (3 - 2 * t))[:, None]


def shown(b):
    """quads of fine(1) that belong to this piece"""
    v, q, w, names = b['v'], b['quads'], b['w'], b['names']; ring = neck_ring(b); mid = v[q].mean(1); legs = w[q].mean(1)[:, [names.index(k + s) for k in ('thigh_', 'calf_', 'foot_', 'ball_') for s in 'lr']].sum(1) > .5
    # above the neck ring: walk from the skull without crossing the ring
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    edge = {}; line_ = {(min(a, c), max(a, c)) for a, c in zip(ring['index'], np.roll(ring['index'], -1))}; pairs = []
    for i, f in enumerate(q):
        for k in range(4):
            e = (min(f[k], f[(k + 1) % 4]), max(f[k], f[(k + 1) % 4]))
            if e in line_: continue
            if e in edge: pairs.append((edge[e], i))
            else: edge[e] = i
    p = np.array(pairs); _, comp = connected_components(coo_matrix((np.ones(len(p)), (p[:, 0], p[:, 1])), (len(q), len(q))), False); head = comp == comp[np.argmax(mid[:, 1])]
    return ~head & ~legs & (mid[:, 1] > 1.060) & ~covered(b)


def layout(b, keep):
    """moves the kept islands of the pack's UVs together. returns a function: (uv of quads, their number in fine(1)) -> new uv"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    uv = b['uv'][keep]; _, pt = np.unique(np.round(uv.reshape(-1, 2) * 65536).astype(np.int64), axis=0, return_inverse=True); pt = pt.reshape(-1, 4); n = pt.max() + 1
    _, comp = connected_components(coo_matrix((np.ones(3 * len(pt)), (np.repeat(pt[:, 0], 3), pt[:, 1:].ravel())), (n, n)), False); comp = comp[pt[:, 0]]; box = [(c, uv[comp == c].reshape(-1, 2).min(0), uv[comp == c].reshape(-1, 2).max(0)) for c in np.unique(comp)]; box.sort(key=lambda x: -(x[2] - x[1])[1]); pad = 14 / W
    def fit(s):
        """skyline from the left: every box goes to the lowest free place"""
        sky = [(0., 0., 1.)]; out = {}                               # x, y, width in units of the width
        for c, lo, hi in box:
            w, h = (hi - lo) * s + pad; best = None
            for i in range(len(sky)):
                x = sky[i][0]; j, y, left = i, 0., w
                if x + w > 1: break
                while left > 1e-9 and j < len(sky): y = max(y, sky[j][1]); left -= sky[j][2]; j += 1
                if y + h <= H / W and (best is None or y < best[1]): best = (x, y)
            if best is None: return None
            x, y = best; out[c] = (x + pad / 2, y + pad / 2, lo); new = []
            for a, t, ww in sky:
                for p0, p1 in ((a, min(a + ww, x)), (max(a, x + w), a + ww)):
                    if p1 - p0 > 1e-9: new.append((p0, t, p1 - p0))
            new.append((x, y + h, w)); sky = sorted(new)
        return out
    s = next(s for s in np.arange(1.6, .3, -.02) if fit(s)); place = fit(s); move = np.zeros((len(b['quads']), 2)); k = np.nonzero(keep)[0]
    for c, _, _ in box: x, y, lo = place[c]; move[k[comp == c]] = (x - lo[0] * s, y - lo[1] * s)
    print('islands', len(box), 'scale', round(float(s), 2)); return lambda uv, own: (uv * s + move[own][:, None]) * np.array([1, W / H])


def border(b, keep):
    """places where the free skin ends (under clothes, at the neck ring)"""
    q = b['quads']; k, a = np.zeros(len(b['v']), int), np.zeros(len(b['v']), int); np.add.at(a, q.ravel(), 1); np.add.at(k, q[keep].ravel(), 1); return b['v'][(k > 0) & (k < a)]


def near(P, pts): from scipy.spatial import cKDTree; s = P.shape[:-1]; return cKDTree(pts).query(P.reshape(-1, 3), workers=4)[0].reshape(s).astype(F32)


@njit(parallel=True, cache=True)
def _close(P, a, b, r, out):
    for i in prange(P.shape[0]):
        m = 9.
        for s in range(len(r)):
            dx, dy, dz = b[s, 0] - a[s, 0], b[s, 1] - a[s, 1], b[s, 2] - a[s, 2]; px, py, pz = P[i, 0] - a[s, 0], P[i, 1] - a[s, 1], P[i, 2] - a[s, 2]
            t = min(1., max(0., (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-12))); d = ((px - t * dx) ** 2 + (py - t * dy) ** 2 + (pz - t * dz) ** 2) ** .5 / r[s]
            if d < m: m = d
        out[i] = m


# veins of the right arm: places as (distance from the middle, angle), half width in mm. The left arm gets its own by the wobble
VEINS = [(1.7, [(.150, 48), (.180, 40), (.215, 36), (.255, 40), (.300, 33), (.345, 30), (.384, 26), (.405, 34), (.440, 30), (.500, 20)]), (1.4, [(.235, 344), (.262, 356), (.295, 6), (.335, 14), (.384, 26)]), (1.5, [(.384, 26), (.392, 5), (.396, 342), (.375, 322), (.330, 318), (.280, 316)]),
         (1.3, [(.396, 342), (.420, 352), (.455, 345), (.500, 350)]), (1.2, [(.405, 34), (.425, 58), (.450, 74), (.490, 70)]), (1.0, [(.425, 58), (.420, 84), (.440, 104)]), (1.0, [(.300, 33), (.315, 52), (.340, 60)])]


def veins(P, b):
    """0..1 and 1 in the middle of a vein"""
    _, R = surface(b); a, e, r = [], [], []; q = P.copy()
    for k in range(3): q[..., k] += .0028 * noise(P, .021, 81 + k) + .0008 * noise(P, .007, 84 + k)      # nothing in a body is straight
    q[..., 0] = np.abs(q[..., 0])
    for w, pts in VEINS:
        c = []
        for x, t in pts: t = np.radians(t); d = np.array([0, -np.sin(t), -np.cos(t)]); c.append(R.intersects_id([[x, AXIS[0] - d[1] * .16, AXIS[1] - d[2] * .16]], [d], multiple_hits=False, return_locations=True)[2][0])
        for i in range(len(c) - 1): a.append(c[i]); e.append(c[i + 1]); r.append(w * .0015)
    for x, y, z, x2, y2, z2 in ((.050, 1.525, -.020, .044, 1.490, -.004), (.044, 1.490, -.004, .046, 1.452, .006)): a.append((x, y, z)); e.append((x2, y2, z2)); r.append(.0014)
    a, e = np.array(a, float), np.array(e, float)
    from scipy.spatial import cKDTree
    t = cKDTree(b['v']); m = a[:, 1] > 1.449; m &= np.abs(a[:, 0]) < .06; a[m], e[m] = b['v'][t.query(a[m])[1]], b['v'][t.query(e[m])[1]]
    out = np.zeros(q.shape[:-1]).ravel(); _close(q.reshape(-1, 3).astype(float), a, e, np.array(r), out); return np.exp(-out.reshape(P.shape[:-1]) ** 2).astype(F32)


def shade(v, f, n, pts, far=.09, rays=48, seed=1):
    """how open the places pts (with normals n) are among the triangles v, f: 0..1"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    R = RayMeshIntersector(trimesh.Trimesh(v, f, process=False)); rng = np.random.RandomState(seed); hit = np.zeros(len(pts)); a = np.where(np.abs(n[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]]); t = np.cross(n, a); t /= np.linalg.norm(t, axis=1, keepdims=True); u = np.cross(n, t)
    for k in range(rays):
        r, p = np.sqrt((k + rng.rand(len(pts))) / rays), rng.rand(len(pts)) * 6.2832; d = t * (r * np.cos(p))[:, None] + u * (r * np.sin(p))[:, None] + n * np.sqrt(np.maximum(1 - r * r, 0))[:, None]
        _, ray, loc = R.intersects_id(pts + n * 6e-4, d, multiple_hits=False, return_locations=True); l = np.linalg.norm(loc - pts[ray], axis=1); hit[ray] += np.clip(1 - l / far, 0, 1) ** .5
    return 1 - hit / rays


def scars(P, right, B):
    """thin old cuts of a knife fighter on both arms, 0..1"""
    out = np.zeros(P.shape[:-1], F32); rng = np.random.RandomState(12)
    for S in 'rl':
        half = right if S == 'r' else ~right; Q = P[half]
        for bone, count, y0, y1, spread in (('upperarm_', 4, .06, .22, .05), ('lowerarm_', 3, .02, .06, .05)):
            M = B[bone + S]
            for _ in range(count):
                a = rng.uniform(0, 6.28); c = np.array([np.cos(a) * spread, rng.uniform(y0, y1), np.sin(a) * spread]); d = rng.normal(0, 1, 3) * rng.uniform(.004, .015); w = M[:3, :3] @ d; p = M[:3, :3] @ c + M[:3, 3]; i = np.nonzero(np.abs(Q - p).max(-1) < .05)[0]
                if not len(i): continue
                s0 = Q[i][np.argmin(np.linalg.norm(Q[i] - p, axis=1))]; t = np.clip(((Q[i] - s0) @ w) / (w @ w), 0, 1); q = Q[i] - s0 - t[:, None] * w + .0012 * np.stack([noise(Q[i], .012, 5 + k) for k in range(3)], -1); e = np.zeros(half.sum(), F32); e[i] = np.exp(-(q ** 2).sum(-1) / rng.uniform(.0005, .0010) ** 2) * smooth(0, .15, t) * smooth(1, .85, t); out[half] = np.maximum(out[half], e)
    return out


def fingers(P, N, g, right, B, h, red, crease):
    """folds over the joints, soft tips, nails. Changes h, red, crease and returns how much of a place is nail, and its free edge"""
    nail, edge = np.zeros_like(h), np.zeros_like(h); warp = noise(P, .006, 5) * .0007 + noise(P, .0022, 6) * .00025
    SPOT = {'index': (.0020, .0202, .0056, .0060), 'middle': (.0022, .0338, .0057, .0060), 'ring': (-.0004, .0309, .0057, .0060), 'pinky': (-.0020, .0280, .0050, .0050), 'thumb': (.0002, .0286, .0062, .0060)}
    for S in 'rl':
        half, sg = (right if S == 'r' else ~right), (1. if S == 'r' else -1.)
        for k, fn in enumerate(FINGERS):
            m = half & (g[..., k] > .3)
            for j, lines, deep in ((2, (-.0055, -.0034, -.0014, .0006, .0027, .0049), .00026), (3, (-.0026, -.0009, .0009, .0027), .00020)):
                if fn == 'thumb': lines, deep = lines[1:-1] if j == 3 else (), deep
                M = B[f'{fn}_0{j}_{S}']; q = (P[m] - M[:3, 3]) @ M[:3, :3]; up = -(N[m] @ M[:3, 2]); back = smooth(-.05, .45, up); y = q[:, 1] + warp[m]; bend = q[:, 0] ** 2 * 22
                for i, c in enumerate(lines): e = np.exp(-((y - c - bend * np.sign(c)) / .00036) ** 2) * back * (1 - .3 * abs(i - len(lines) / 2 + .5) / len(lines)) * (.55 + .45 * noise(P[m], .004, 90 + i).clip(-1, 1)); h[m] -= e * deep; crease[m] += e * .45
                lump = np.exp(-(y / .0070) ** 2) * back; red[m] += lump * (.75 if j == 2 else .45); h[m] += lump * .00030
            M = B[f'{fn}_03_{S}']; q = (P[m] - M[:3, 3]) @ M[:3, :3]; up = -(N[m] @ M[:3, 2]); cx, cy, a, l = SPOT[fn]; u, t = (q[:, 0] - cx * sg) / a, (q[:, 1] - cy) / l; d = (np.abs(u) ** 3.2 + np.abs(t) ** np.where(t < 0, 2.4, 5)) ** (1 / 3); on = up > -.15
            n_ = smooth(1.03, .95, d) * on; fold = np.exp(-((d - 1.06) / .07) ** 2) * on; nail[m] = np.maximum(nail[m], n_); edge[m] = np.maximum(edge[m], n_ * smooth(.80, .90, t)); h[m] += n_ * .00016 - fold * .00030 * smooth(1.0, .6, t); crease[m] += fold * .5 * smooth(1.0, .6, t); red[m] += .55 * smooth(-.012, .012, q[:, 1]) + .35 * np.exp(-((d - 1.25) / .25) ** 2) * on
    return nail, edge


def paint(b, keep, move, rim, low):
    """all four pictures. low: the game mesh (v, f, uv, n). Works on the list of pixels that show skin"""
    import cv2
    b3 = fine(3); own = b3['own']; on = keep[own]; q = b3['quads'][on]; t, tu = tris(q, move(b3['uv'][on], own[on])); names, B = b['names'], b['rest']; w = b3['w']; ix = lambda *k: [names.index(a + '_' + s) for a in k for s in 'lr']
    grp = np.stack([w[:, ix('upperarm')].sum(1), w[:, ix('lowerarm')].sum(1), w[:, ix('hand')].sum(1)] + [w[:, ix(*[f'{x}_0{j}' for j in (1, 2, 3)], f'{x}_04_leaf')].sum(1) for x in FINGERS], 1)
    _, old = tris(q, b3['uv'][on]); v, f, u, src, (n, g) = split(b3['v'], t, tu, (b3['n'], grp)); first = np.zeros((len(v), 2)); first[f.reshape(-1)] = old.reshape(-1, 2)      # the pack's own uv, for its normal map
    T, sg = tangents(v, f, u, n); print('fine', len(f), 'triangles'); a, mask = raster(u, f, np.concatenate([v, n, T, sg[:, None], g, first], 1), W, H, 1.5); unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-9)
    def full(x): out = np.zeros((H, W) + x.shape[1:], F32); out[mask] = x; return out
    a = a[mask]; P, N, T, sg, g, U = a[:, :3], unit(a[:, 3:6]), a[:, 6:9], np.sign(a[:, 9:10]), a[:, 10:18], a[:, 18:]; right = P[:, 0] < 0; soft = smooth(0, .025, near(P, rim)); hand = np.clip(g[:, 2:].sum(-1), 0, 1); tip = np.clip(g[:, 3:].sum(-1), 0, 1); arm, fore = g[:, 0], g[:, 1]
    h, red, crease = (np.zeros(len(P), F32) for _ in range(3)); nail, edge = fingers(P, N, g[:, 3:], right, B, h, red, crease); palm = smooth(.0, .5, -N[:, 1]) * hand
    # the pack's own normal map: hands, collar bones, navel. It runs out at the borders of the UVs, where its two sides differ
    nm = cv2.GaussianBlur(cv2.resize(read(os.path.join(os.path.dirname(FILE), 'T_Superhero_Female_Normal.png'))[..., :3].astype(F32), (4096, 4096), interpolation=cv2.INTER_CUBIC), (0, 0), 1.6); k = nm[(U[:, 1] * 4096).astype(int).clip(0, 4095), (U[:, 0] * 4096).astype(int).clip(0, 4095)] * 2 - 1
    twice = np.bincount(src, minlength=len(b3['v'])) > 1; amount = ((.35 + .65 * hand) * (1 - nail) * (1 - .8 * arm) * smooth(0, 1, near(P, b3['v'][twice]) / (.028 - .025 * hand)))[:, None]; T = unit(T - N * (T * N).sum(-1, keepdims=True)); Q = np.cross(N, T) * sg; N1 = unit(T * k[:, :1] * amount - Q * k[:, 1:2] * amount + N * np.maximum(k[:, 2:3], .2))
    base = field(P); vein = veins(P, b) * (1 - hand); h += relief(P).astype(F32) * soft + vein * .00050 * (.5 + .5 * noise(P, .03, 88)).clip(.2, 1) + base['h'] * (1 - nail) + noise(P, .022, 13, 2) * .00016 * (1 - hand)
    long = P * np.array([.22, 1, 1], F32); h += noise(long, .0032, 14, 2) * .00005 * arm; scar = scars(P, right, B); h += scar * .00012 - nail * noise(P * np.array([.1, 1, 1], F32), .0008, 4) * .000012; h2 = full(h)
    v1, f1, u1, n1 = low; write('skin_body_normal.png', normal_map(v1, f1, u1, n1, bump(full(P), full(N1), h2, mask), mask))
    # ---- how much light reaches the skin, clothes included
    bv, bf = [shape(b, rim)], [b['tri']]; c = len(bv[0])
    for name in ('top', 'leggings', 'wraps', 'gloves', 'head'):
        if os.path.exists(os.path.join(PIECES, name + '.npz')):
            z = load(name)
            if {'Head', 'spine_03', 'hand_r', 'lowerarm_r', 'pelvis'} & set(z['jn']): bv.append(z['v']); bf.append(z['f'] + c); c += len(z['v'])
    ao = shade(np.concatenate(bv).astype(float), np.concatenate(bf), n1.astype(float), v1.astype(float), .08, 64); o, _ = raster(u1, f1, ao, W, H, 1.5); o = np.clip(o[mask][:, 0], 0, 1) ** .9; deep = (h2 - cv2.GaussianBlur(h2, (0, 0), 14 * W / 4096))[mask]; o = o * (1 - .45 * np.clip(crease, 0, 1)) * (1 - .35 * smooth(0, .0006, -deep))
    # ---- colour
    sun = smooth(-.3, .9, N[:, 1] * .6 + N[:, 2] * .2 + .25); mel = base['melanin'] + .10 * (sun - .5) * (1 - hand) * soft - .14 * palm - .04 * vein + .06 * red.clip(0, 1); blood = base['blood'] + .17 * np.clip(red, 0, 1.4) + .10 * hand + .10 * palm + .14 * np.clip(crease, 0, 1) - .06 * vein
    for S in 'rl': q = P - B['lowerarm_' + S][:3, 3].astype(F32); e = np.exp(-(q[:, 0] / .034) ** 2 - (q[:, 1] / .028) ** 2) * smooth(-.006, -.034, q[:, 2]) * (.8 + .4 * noise(P, .008, 97)); mel += e * .13; blood += e * .17                      # rough elbows
    blood += np.exp(-(((np.abs(P[:, 0]) - .175) / .05) ** 2)) * smooth(.2, .9, N[:, 1]) * .10 - scar * .10; mel -= scar * .22; big = noise(P, .085, 31, 3); col = skin(mel, blood, base['yellow']) * (1 - vein[:, None] * np.array([.12, .045, -.005], F32))
    down = smooth(.55, .85, noise(P * np.array([.16, 1, 1], F32), .0010, 51)); col *= (1 - .10 * down * (fore + .25 * arm) * (1 - hand))[:, None]                       # fine hair on the forearm
    dirt = smooth(.10, .85, noise(P, .045, 61, 4) + .40 * hand + .5 * np.clip(crease, 0, 1) + .25 * fore - .35); col = col * (1 - .20 * dirt[:, None]) + np.array([.045, .036, .028], F32) * .18 * dirt[:, None]
    pink = np.array([.52, .285, .215], F32) * (1 + .10 * noise(P, .004, 7)[:, None]); col = col * (1 - nail[:, None]) + (pink * (1 - edge[:, None]) + np.array([.50, .44, .36], F32) * edge[:, None]) * nail[:, None]; col *= (1 - .35 * np.exp(-((edge - .5) / .22) ** 2) * nail)[:, None]
    rough = base['rough'] - .05 * red.clip(0, 1) + .10 * palm + .10 * dirt; rough = rough * (1 - nail) + .32 * nail - scar * .08; put = lambda name, x: write(name, bleed(full(x.astype(F32)), mask, 40))
    put('skin_body_color.png', srgb(col)); put('skin_body_orm.png', np.stack([o, np.clip(rough, .2, 1), np.zeros_like(o)], -1))
    put('skin_body_mask.png', np.stack([np.clip(.16 + .60 * tip + .10 * hand, 0, 1), np.clip(.45 + .35 * noise(P, .03, 71, 2) + .20 * arm - .2 * hand + .3 * smooth(.02, 0, np.abs(P[:, 0])), 0, 1), vein], -1))


def shape(b, rim): return b['v'] + b['n'] * (relief(b['v']) * smooth(0, .025, near(b['v'], rim)))[:, None]


def tris(q, uv): t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); return t, np.concatenate([uv[:, [0, 1, 2]], uv[:, [0, 2, 3]]])


if __name__ == '__main__':
    b = fine(1); keep = shown(b); move = layout(b, keep); rim = border(b, keep); v1 = shape(b, rim); n1 = normals(v1, b['tri']); r = neck_ring(b); n1[r['index']] = r['n']
    if '--look' in sys.argv:
        b3 = fine(3); v3 = b3['v'] + b3['n'] * relief(b3['v'])[:, None]; f3 = b3['tri']; c = np.array([.42, .28, .2]); m = v3[f3].mean(1)
        def shot(name, center, zoom, views, size): p = np.linalg.norm(m - np.array(center), axis=1) < zoom * 2.6; view([(v3, f3[p], c)], name, views=views, size=size, zoom=zoom, center=np.array(center))
        shot('sk_arm.png', (-.33, 1.41, -.05), .20, ((0, 0), (0, 89), (180, 0), (0, -89)), (900, 460)); shot('sk_belly.png', (0, 1.17, 0), .19, ((0, 0), (50, 0), (180, 0)), (700, 700)); shot('sk_back.png', (0, 1.38, 0), .21, ((0, 10), (180, 0), (140, 15)), (800, 640))
    t, tu = tris(b['quads'][keep], move(b['uv'][keep], np.nonzero(keep)[0])); v, f, u, src, (n, w) = split(v1, t, tu, (n1, b['w'])); print('skin', len(f), 'triangles'); vt = tuck(v, n, f).astype(F32); nt = normals(vt, f); ring = np.isin(src, r['index']); nt[ring] = n[ring]; save('skin', v=vt, f=f, n=nt, uv=u, mat='skin_body', jn=np.array(b['names']), w=w)
    if '--mesh' not in sys.argv: paint(b, keep, move, rim, (v, f, u, n))
    M = {'color': read(os.path.join(TEX, 'skin_body_color.png'))[..., :3], 'normal': read(os.path.join(TEX, 'skin_body_normal.png'))[..., :3]}; mid = v[f].mean(1)
    def shot(name, center, zoom, views, size): p = np.linalg.norm(mid - np.array(center), axis=1) < zoom * 2.6; view([(v, f[p], None, u, M)], name, views=views, size=size, zoom=zoom, center=np.array(center))
    shot('skin_arm.png', (-.30, 1.41, -.05), .19, ((0, 0), (0, 80), (180, 0)), (900, 520)); shot('skin_hand.png', (-.73, 1.41, -.03), .10, ((0, 65), (0, -60)), (900, 800)); shot('skin_trunk.png', (0, 1.30, 0), .25, ((20, 5), (180, 0)), (900, 900))
