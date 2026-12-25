"""Sable's skin below the neck ring: neck, shoulders, arms, fingers, upper back and midriff on the pack's body.
The pack's mesh, UVs and weights stay; the muscles are sculpted on top (relief), the fine skin goes into the maps. Islands of the pack's UVs are only moved closer together."""
import sys
import numpy as np
from numba import njit, prange
import neck
from pack import *
from tone import skin, field, weather

W, H = (2048, 1024) if '--fast' in sys.argv else (4096, 2048)
AXIS = (1.418, -.0575)                                  # height and depth of the middle of the stretched arm
# muscles of the arm: name, height in mm, places as (distance from the middle of the body, angle around the arm, half width). Angle 0 = front, 90 = up, 180 = back, 270 = down
ARM = [('deltoid front', 3.2, [(.122, 55, .013), (.165, 30, .024), (.215, 46, .020), (.262, 76, .009)]), ('deltoid middle', 3.5, [(.138, 88, .013), (.180, 84, .025), (.225, 85, .021), (.268, 86, .009)]), ('deltoid back', 3.2, [(.128, 128, .013), (.170, 141, .024), (.215, 124, .020), (.262, 97, .009)]),
       ('biceps', 4.0, [(.200, 14, .012), (.245, 12, .023), (.295, 8, .026), (.345, 4, .020), (.380, 0, .008)]), ('brachialis', 1.9, [(.285, 72, .010), (.325, 64, .014), (.366, 50, .010)]),
       ('triceps outer', 3.8, [(.200, 142, .012), (.245, 139, .021), (.290, 142, .019), (.332, 155, .009)]), ('triceps long', 3.4, [(.182, 216, .014), (.235, 208, .025), (.290, 204, .022), (.338, 194, .009)]), ('triceps inner', 1.2, [(.285, 252, .011), (.335, 242, .017), (.378, 226, .010)]), ('under the arm', 1.3, [(.190, 300, .012), (.240, 304, .012), (.300, 300, .008)]),
       ('brachioradialis', 3.2, [(.346, 62, .010), (.395, 55, .020), (.440, 42, .020), (.500, 25, .013), (.560, 12, .007)]), ('wrist extensor', 2.4, [(.376, 88, .009), (.425, 80, .015), (.480, 68, .013), (.550, 55, .007)]), ('finger extensor', 2.2, [(.396, 115, .008), (.445, 108, .014), (.510, 102, .012), (.585, 98, .006)]), ('ulnar extensor', 1.8, [(.402, 146, .008), (.455, 140, .012), (.530, 138, .009), (.600, 135, .005)]),
       ('ulnar flexor', 2.0, [(.394, 228, .010), (.445, 222, .017), (.520, 220, .012), (.600, 225, .006)]), ('flexors', 2.2, [(.396, 285, .010), (.445, 275, .019), (.510, 280, .014), (.590, 300, .006)]), ('pronator', 1.0, [(.372, 298, .010), (.412, 325, .015), (.470, 352, .011)])]
# bones right under the skin of the arm: mm, distance from the middle, angle, how wide along the arm and around it
KNOBS = [(1.7, .392, 181, .0125, .0100), (1.0, .383, 262, .0090, .0080), (.7, .381, 92, .0080, .0075), (.9, .6235, 118, .0080, .0070)]
# the furrows between them: mm, half width, places as (distance from the middle, angle)
FURROWS = [('shoulder and biceps', 1.9, .0080, [(.140, 2), (.180, 6), (.215, 22), (.245, 46), (.272, 74)]), ('shoulder and triceps', 2.1, .0085, [(.145, 180), (.180, 173), (.215, 155), (.245, 128), (.272, 98)]), ('outside', 1.8, .0078, [(.262, 88), (.290, 104), (.325, 103), (.355, 95), (.382, 84)]),
           ('biceps and brachialis', .8, .0065, [(.275, 50), (.310, 40), (.345, 34), (.375, 30)]), ('triceps', 1.5, .0085, [(.205, 180), (.250, 178), (.290, 176), (.325, 176)]), ('tendon over the elbow', 1.0, .0130, [(.300, 178), (.335, 180), (.372, 182)]), ('inside', 1.4, .0085, [(.165, 322), (.220, 314), (.290, 302), (.350, 292), (.380, 300)]),
           ('shoulder front', .7, .0065, [(.130, 66), (.180, 58), (.225, 63), (.262, 78)]), ('shoulder back', .7, .0065, [(.130, 112), (.180, 116), (.225, 108), (.262, 94)])]
# muscles of the trunk: name, mm, side (1 seen from the front, -1 from the back), places as (distance from the middle, height, half width)
TRUNK = [('belly', 1.7, 1, [(.024, .960, .018), (.029, 1.040, .025), (.032, 1.120, .028), (.034, 1.200, .029), (.036, 1.290, .026)]),
         ('oblique', 2.4, 1, [(.104, 1.270, .018), (.096, 1.215, .023), (.090, 1.160, .026), (.084, 1.105, .025), (.076, 1.040, .016)]), ('rib slip 1', .5, 1, [(.108, 1.205, .009), (.090, 1.188, .008)]), ('rib slip 2', .5, 1, [(.112, 1.232, .009), (.095, 1.212, .008)]), ('rib slip 3', .5, 1, [(.106, 1.178, .009), (.088, 1.162, .008)]),
         ('back column', 3.0, -1, [(.022, .960, .014), (.027, 1.040, .020), (.031, 1.120, .023), (.032, 1.200, .023), (.030, 1.300, .020), (.026, 1.400, .012)]), ('lat', 1.8, -1, [(.118, 1.300, .026), (.100, 1.235, .028), (.074, 1.170, .024), (.052, 1.115, .014)]), ('flank', 1.1, -1, [(.104, 1.215, .014), (.098, 1.150, .021), (.092, 1.090, .023), (.080, 1.020, .015)]),
         ('infraspinatus', 1.9, -1, [(.066, 1.368, .020), (.105, 1.386, .021), (.140, 1.402, .012)]), ('teres', 1.7, -1, [(.090, 1.325, .014), (.120, 1.352, .017), (.146, 1.378, .011)]), ('trapezius', 1.7, -1, [(.022, 1.500, .014), (.045, 1.458, .020), (.085, 1.440, .017), (.122, 1.436, .010)]), ('trapezius low', 1.3, -1, [(.050, 1.420, .020), (.030, 1.375, .020), (.014, 1.310, .012)])]
GROOVES = [(.9, 1, [(0, 1.270, .006), (0, 1.060, .005)]), (1.0, -1, [(0, 1.440, .007), (0, 1.020, .007)]), (.45, 1, [(.003, 1.119, .0050), (.028, 1.124, .0062), (.056, 1.117, .0055)]), (.55, 1, [(.003, 1.178, .0050), (.029, 1.184, .0062), (.058, 1.176, .0055)])]      # middle of belly and back, and the tendons across the belly
FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb']
# finger nails in the frame of the last joint of the right hand: half width, length, middle across, end along the finger (metres). nails.py makes the plates, the skin gets the folds around them
NAIL = {'index': (.0046, .0104, .0010, .0256), 'middle': (.0050, .0115, .0021, .0388), 'ring': (.0048, .0109, .0004, .0361), 'pinky': (.0042, .0091, -.0008, .0323), 'thumb': (.0059, .0121, -.0006, .0338)}


@njit(cache=True)
def _nearest(x, y, z, C, s0, s1):
    """squared distance to a line of places C[s0:s1], the piece where it is nearest and how far along it"""
    best, at, way = 1e9, s0, 0.
    for s in range(s0, s1 - 1):
        dx, dy, dz = C[s + 1, 0] - C[s, 0], C[s + 1, 1] - C[s, 1], C[s + 1, 2] - C[s, 2]; px, py, pz = x - C[s, 0], y - C[s, 1], z - C[s, 2]
        t = min(1., max(0., (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-14))); d = (px - t * dx) ** 2 + (py - t * dy) ** 2 + (pz - t * dz) ** 2
        if d < best: best, at, way = d, s, t
    return best, at, way


@njit(parallel=True, cache=True)
def _flesh(P, C, R, H, start, mid, far, count, k, out):
    """the first `count` lines are muscles that grow together, the others furrows that are cut into them. R: half width, H: height along the line"""
    for i in prange(P.shape[0]):
        e, cut = 1., 0.                                              # the skin between the muscles is the zero level
        for m in range(len(start) - 1):
            if (P[i, 0] - mid[m, 0]) ** 2 + (P[i, 1] - mid[m, 1]) ** 2 + (P[i, 2] - mid[m, 2]) ** 2 > far[m] ** 2: continue
            d, s, t = _nearest(P[i, 0], P[i, 1], P[i, 2], C, start[m], start[m + 1]); r = R[s] + (R[s + 1] - R[s]) * t; h = H[s] + (H[s + 1] - H[s]) * t; d /= r * r
            if m >= count: cut += h * np.exp(-d)
            elif d < 1.9: e += np.exp(min(h * (1 - d / 1.9) ** 1.7 / k, 60.)) - 1          # round on top, and it leaves the skin beside it without an edge
        out[i] = k * np.log(e) - cut


def surface(b):
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    t = trimesh.Trimesh(b['v'], b['tri'], process=False); return t, RayMeshIntersector(t)


def flow(pts, n=130):
    """a line without corners through a few places (two numbers and the half width): the two numbers, the half width and the way along it, 0..1"""
    from scipy.interpolate import CubicSpline, PchipInterpolator
    p = np.array(pts, float); way = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]); way /= way[-1]; t = np.linspace(0, 1, n); return CubicSpline(way, p[:, :2], bc_type='natural')(t), PchipInterpolator(way, p[:, 2])(t), t


def round_arm(pts, n):
    """flow() for places on the arm (distance from the middle, angle, half width), the short way when it passes angle 0"""
    p = np.array(pts, float); p[:, 1] = np.unwrap(p[:, 1], period=360) * .0007; q, r, t = flow(p, n); return q / [1, .0007], r, t


def paths(b):
    """every muscle and every furrow as a line on the skin of the right side (x mirrored to the positive side): places, half widths, heights, where each line starts, how many are muscles"""
    _, R = surface(b); C, W, H = [], [], []
    def lie(o, d):
        """where rays from outside meet the skin, without the corners of its triangles"""
        _, ray, at = R.intersects_id(o, d, multiple_hits=False, return_locations=True); c = np.full((len(o), 3), np.nan); c[ray] = at; ok = ~np.isnan(c[:, 0]); t = np.arange(len(o)); k = np.hanning(61)[1:-1]
        return np.stack([np.convolve(np.pad(np.interp(t, t[ok], c[ok, j]), 29, 'reflect', reflect_type='odd'), k / k.sum(), 'valid') for j in range(3)], 1)
    def arm(pts): q, r, t = round_arm(pts, 130); e = np.radians(q[:, 1]); d = np.stack([0 * e, np.sin(e), np.cos(e)], 1); return lie(np.stack([q[:, 0], AXIS[0] + 0 * e, AXIS[1] + 0 * e], 1) + d * .16, -d), r, t
    def trunk(pts, side): q, r, t = flow(pts); return lie(np.stack([q[:, 0], q[:, 1], 0 * t + .4 * side], 1), np.tile([0., 0, -side], (len(t), 1))), r, t
    def add(c, r, h): C.append(c); W.append(r); H.append(h * .001)
    # a muscle swells in the middle and runs out into its tendons
    for (c, r, t), h in [(arm(pts), h) for _, h, pts in ARM] + [(trunk(pts, side), h) for _, h, side, pts in TRUNK]: u = np.sin(np.pi * t); add(c, r * (.62 + .38 * u ** .8), h * 1.62 * u ** 1.15)
    count = len(C)
    for _, h, r, pts in FURROWS: c, _, t = arm([(*q, 1) for q in pts]); add(c, 0 * t + r, h * np.sin(np.pi * t) ** 1.1)
    for h, side, pts in GROOVES: c, r, t = trunk(pts, side); add(c, r, h * np.sin(np.pi * t) ** .8)
    start = np.concatenate([[0], np.cumsum([len(c) for c in C])]); mid = np.array([c.mean(0) for c in C]); far = np.array([np.linalg.norm(c - m, axis=1).max() + 2.8 * r.max() for c, m, r in zip(C, mid, W)]); return np.concatenate(C), np.concatenate(W), np.concatenate(H), start, mid, far, count


def bundles(P):
    """the bones of elbow and wrist, and the coarse fibres of a trained muscle under thin skin, in metres: the shoulder is a fan that closes toward the middle of the upper arm, on the rest of the arm they run along it"""
    x, y, z = np.abs(P[..., 0]), P[..., 1] - AXIS[0], P[..., 2] - AXIS[1]; e = np.degrees(np.arctan2(y, z)) % 360; fan = (e - 86) / np.interp(x, (.120, .200, .268), (66, 52, 20)); on = smooth(1.05, .75, np.abs(fan)) * smooth(.128, .160, x) * smooth(.262, .225, x)
    out = .00030 * on * noise(np.stack([x * .16, fan * .030, 0 * x], -1), .0066, 141, 2)
    for h, at, a, long, wide in KNOBS: a = np.radians(a); r = np.hypot(y, z); out = out + h * .001 * np.exp(-((x - at) / long) ** 2 - (2 * r * np.sin(((np.radians(e) - a + np.pi) % (2 * np.pi) - np.pi) / 2) / wide) ** 2)
    return out + .00013 * smooth(.170, .260, x) * smooth(.600, .480, x) * (1 - on) * noise(np.stack([x * .22, y, z], -1), .0100, 142, 2)


def relief(P, soft=1., b0=None, cache={}):
    """height of the sculpted muscles over the pack's skin at rest places P (..., 3), in metres. soft: they run out where the free skin ends. Neck and collar bones do not, they go on under the top and on the head"""
    if 'p' not in cache: cache['p'] = paths(b0 or fine(1))
    q = np.asarray(P, float).reshape(-1, 3).copy(); q[:, 0] = np.abs(q[:, 0]); out = np.zeros(len(q)); _flesh(q, *cache['p'], .00055, out)
    return (out.reshape(np.asarray(P).shape[:-1]) + bundles(np.asarray(P))) * soft + neck.rise(P)


def slim(P, N, B):
    """her fingers are finer than the pack's: slender between the joints, so that the knuckles stand out, with a pad on the inner side of every bone. Height over the pack's skin in metres, below 0 it lies deeper.
    It begins behind the edge of the gloves"""
    out = np.zeros(len(P)); best = np.full(len(P), .0165)
    for S in 'rl':
        half = np.nonzero((P[:, 0] < -.60) if S == 'r' else (P[:, 0] > .60))[0]
        for fn in FINGERS:
            J = [B[f'{fn}_0{j}_{S}'] for j in (1, 2, 3)] + [B[f'{fn}_04_leaf_{S}']]; X = np.array([M[:3, 3] for M in J]); L = np.linalg.norm(X[1:] - X[:-1], axis=1); at = np.concatenate([[0], np.cumsum(L)]); Q = P[half]; d, s = np.full(len(Q), 9.), np.zeros(len(Q)); up, side = np.zeros(len(Q)), np.zeros(len(Q))
            for j in range(3):
                e = (X[j + 1] - X[j]) / L[j]; t = (Q - X[j]) @ e; t = np.clip(t, 0 if j else -.01, L[j] if j < 2 else L[j] + .012); r = np.linalg.norm(Q - X[j] - t[:, None] * e, axis=1); m = r < d; d[m], s[m] = r[m], (at[j] + t)[m]; up[m] = -(N[half[m]] @ J[j][:3, 2])
            m = d < best[half]; best[half[m]] = d[m]; s, up, i = s[m], up[m], half[m]; a, b, c = at[1:]; hem = a * (.86 if fn == 'thumb' else .80)
            if fn == 'thumb': knots = [(hem, 0), (a, -.20), (a + .45 * L[1], -1.0), (b - .004, -.55), (b, -.35), (b + .3 * L[2], -.9), (c, -.6), (c + .012, -.5)]
            else: knots = [(hem, 0), (a - .004, -.45), (a, -.35), (a + .005, -.55), (a + .50 * L[1], -1.55), (b - .005, -1.05), (b, -.80), (b + .30 * L[2], -1.30), (c, -.95), (c + .012, -.8)]
            f = np.interp(s, *zip(*knots)); f = f * (1 - .45 * smooth(.1, .8, -up) * (1 - np.exp(-((s - a) / .004) ** 2) - np.exp(-((s - b) / .0035) ** 2)).clip(0, 1)); f += .45 * np.exp(-((s - a) / .0055) ** 2) * smooth(.1, .8, up) + .25 * np.exp(-((s - b) / .0045) ** 2) * smooth(.1, .8, up); out[i] = f * smooth(hem, hem + .006, s) * .001
    return out.astype(F32)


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


def rows(b, keep, v, n, most=.25):
    """The pack bends a finger in one or two rows of faces, so the outline of a fist gets teeth. Every ring of faces across which a joint takes over more than `most` of the skin is cut in two; the new points lie on the curve
    between both ends and carry the middle of their weights. Returns places, normals, weights, faces, their uv and the number each one had"""
    q, u, w, B = b['quads'], b['uv'], b['w'], b['rest']; way = lambda c: [(c[k], c[(k + 1) % 4]) for k in range(4)]; edge, cut = {}, {}; mid = b['v'][q].mean(1)
    for i in np.nonzero(keep)[0]:
        for e in way(q[i]): edge.setdefault(tuple(sorted(e)), []).append(i)
    def ring(i, axis):
        """all faces round the finger that hang together over the edges which run along it, and those edges"""
        al = [abs((b['v'][y] - b['v'][x]) @ axis) / np.linalg.norm(b['v'][y] - b['v'][x]) for x, y in way(q[i])]; e = way(q[i])[0 if al[0] + al[2] > al[1] + al[3] else 1]; out, long = [i], []
        for _ in range(80):
            s = tuple(sorted(e)); long.append(s); on = [x for x in edge[s] if x != out[-1]]
            if not on: return out, None
            if on[0] == i: return out, long
            out.append(on[0]); r = way(q[on[0]]); e = r[([tuple(sorted(x)) for x in r].index(s) + 2) % 4]
        return out, None
    for S in 'rl':
        for fn in FINGERS:
            for j in (2, 3):
                M = B[f'{fn}_0{j}_{S}']; past = [b['names'].index(f'{fn}_{x}_{S}') for x in ('02', '03', '04_leaf')[j - 2:]]; p = (mid - M[:3, 3]) @ M[:3, :3]; seen = set()
                for i in np.nonzero(keep & (np.linalg.norm(p[:, [0, 2]], axis=1) < .013) & (np.abs(p[:, 1]) < .02))[0]:
                    if i in seen: continue
                    faces, long = ring(i, M[:3, 1]); seen.update(faces if long else [])
                    if long and np.abs(np.diff(w[np.array(long)][..., past].sum(-1), axis=1)).mean() > most:
                        for e in long: cut.setdefault(e, len(b['v']) + len(cut))
    a, c = np.array(list(cut)).T; d = v[c] - v[a]; bow = lambda i: n[i] * (d * n[i]).sum(1, keepdims=True) / 8; N = n[a] + n[c]; Q, U, own = [], [], []
    for i in np.nonzero(keep)[0]:
        m = [cut.get(tuple(sorted(e))) for e in way(q[i])]; on = [k for k in range(4) if m[k] is not None]
        if not on: Q.append(q[i]); U.append(u[i]); own.append(i); continue
        if on not in ([0, 2], [1, 3]): sys.exit(f'rows: face {i} would be cut on other than two facing edges, that leaves a crack')
        k = on[0]; c4, u4 = np.roll(q[i], -k), np.roll(u[i], -k, axis=0); g, h = (u4[0] + u4[1]) / 2, (u4[2] + u4[3]) / 2; Q += [[c4[0], m[k], m[k + 2], c4[3]], [m[k], c4[1], c4[2], m[k + 2]]]; U += [[u4[0], g, h, u4[3]], [g, u4[1], u4[2], h]]; own += [i, i]
    print('rows in the fingers:', len(cut) // 16, 'cut in two'); return np.concatenate([v, (v[a] + v[c]) / 2 - bow(a) + bow(c)]), np.concatenate([n, N / np.linalg.norm(N, axis=1, keepdims=True)]), np.concatenate([w, (w[a] + w[c]) / 2]), np.array(Q), np.array(U), np.array(own)


def dense(b, rim, v, n, w, q, u, own, most=.00035):
    """At neck and collar bones the pack's faces are a centimetre wide, muscles and bones would have corners there and frayed shadows. Every face that lies further than `most` beside the sculpted shape is split in four,
    its neighbours are closed. Returns places, normals, weights, triangles, their uv and the number each one had in fine(1)"""
    b2, b3 = fine(2), fine(3); c, o3 = b['quads'], b3['own']; mid = b['v'][c].mean(1); true, v2 = shape(b3, rim)[b3['quads']], shape(b2, rim); base = shape(b, rim)[c]; mix = lambda g, st: sum(g[:, None, k] * (np.where(i, st[..., :1], 1 - st[..., :1]) * np.where(j, st[..., 1:], 1 - st[..., 1:])) for k, (i, j) in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))))
    far = np.zeros(len(c)); np.maximum.at(far, o3, np.linalg.norm(true - mix(base[o3], inside(b['uv'][o3], b3['uv'])), axis=-1).max(1)); held = np.isin(c, neck.ring(b)['index']).any(1)         # the row at the head stays: both pieces meet at the same points
    far[held | (neck.zone(mid) < .5) | (np.bincount(own, minlength=len(c)) != 1)] = 0; pick = far > np.where(np.abs(mid[:, 0]) > .10, most * 1.4, most); place, new, half = {}, {}, {}
    for j in np.nonzero(pick[b2['own']])[0]:
        i = b2['own'][j]
        for k, (x, y) in zip(b2['quads'][j], np.round(inside(b['uv'][i][None], b2['uv'][j][None])[0] * 2).astype(int)): place[i, x, y] = int(k)
    side, name = (((0, 1), (1, 0)), ((1, 2), (2, 1)), ((2, 3), (1, 2)), ((3, 0), (0, 1))), lambda k: new.setdefault(k, len(v) + len(new)); T, U, O = [], [], []
    for i in np.nonzero(pick)[0]:
        for (a, e), g in side: half[tuple(sorted((int(c[i, a]), int(c[i, e]))))] = name(place[(i, *g)])
    for f, uv, i in zip(q, u, own):
        m = [half.get(tuple(sorted((int(f[k]), int(f[(k + 1) % 4]))))) for k in range(4)]; um = [(uv[k] + uv[(k + 1) % 4]) / 2 for k in range(4)]
        if pick[i]: p, up = name(place[i, 1, 1]), uv.mean(0); part = [([f[k], m[k], p, m[k - 1]], [uv[k], um[k], up, um[k - 1]]) for k in range(4)]
        else:
            line_ = [x for k in range(4) for x in ((f[k], uv[k]), (m[k], um[k])) if x[0] is not None]; at = next((k for k, x in enumerate(line_) if x[0] in half.values()), 0) if len(line_) > 4 else 0; line_ = line_[at:] + line_[:at]; part = [tuple(zip(*line_))]
        for a, e in part:
            for k in range(1, len(a) - 1): T.append((a[0], a[k], a[k + 1])); U.append((e[0], e[k], e[k + 1])); O.append(i)
    k = np.array(list(new)); print('neck and collar bones:', int(pick.sum()), 'faces split,', len(T) - 2 * len(q), 'triangles more'); return np.concatenate([v, v2[k]]), np.concatenate([n, normals(v2, b2['tri'])[k]]), np.concatenate([w, b2['w'][k]]), np.array(T), np.array(U), np.array(O)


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


def near(P, pts, which=False):
    from scipy.spatial import cKDTree
    d, i = cKDTree(pts).query(P.reshape(-1, 3), workers=4); return (d, i) if which else d.reshape(P.shape[:-1]).astype(F32)


@njit(parallel=True, cache=True)
def _cords(P, C, R, A, start, out):
    """1 in the middle of the nearest cord. R: half width, A: how strong it is there"""
    for i in prange(P.shape[0]):
        for m in range(len(start) - 1):
            d, s, t = _nearest(P[i, 0], P[i, 1], P[i, 2], C, start[m], start[m + 1]); r = R[s] + (R[s + 1] - R[s]) * t; out[i] = max(out[i], (A[s] + (A[s + 1] - A[s]) * t) * np.exp(-d / (r * r)))


# veins of the right arm: half width in mm, whether the two ends sink into the flesh (or meet another vein), places as (distance from the middle, angle). The left arm gets its own by the wobble
VEINS = [(1.7, 1, 0, [(.150, 48), (.180, 40), (.215, 36), (.255, 40), (.300, 33), (.345, 30), (.384, 26), (.405, 34), (.440, 30), (.500, 20)]), (1.4, 1, 0, [(.235, 344), (.262, 356), (.295, 6), (.335, 14), (.384, 26)]), (1.5, 0, 1, [(.384, 26), (.392, 5), (.396, 342), (.375, 322), (.330, 318), (.280, 316)]),
         (1.3, 0, 1, [(.396, 342), (.420, 352), (.455, 345), (.500, 350)]), (1.2, 0, 1, [(.405, 34), (.425, 58), (.450, 74), (.490, 70)]), (1.0, 0, 1, [(.425, 58), (.420, 84), (.440, 104)]), (1.0, 0, 1, [(.300, 33), (.315, 52), (.340, 60), (.362, 58)])]


def veins(P, b):
    """0..1 and 1 in the middle of a vein"""
    from scipy.spatial import cKDTree
    _, R = surface(b); C, W, A = [], [], []; q = P.copy()
    for k in range(3): q[..., k] += .0028 * noise(P, .021, 81 + k) + .0008 * noise(P, .007, 84 + k)      # nothing in a body is straight
    q[..., 0] = np.abs(q[..., 0])
    def add(c, w, one, two): t = np.linspace(0, 1, len(c)); k = (smooth(-.02, .30, t) if one else 1) * (smooth(1.02, .70, t) if two else 1) * np.ones(len(t)); C.append(c); W.append(w * (.6 + .4 * k)); A.append(k)          # an end that sinks in gets thinner and fades
    for w, one, two, pts in VEINS:
        c, _, _ = round_arm([(x, a, 1) for x, a in pts], 60); a = np.radians(c[:, 1]); d = np.stack([0 * a, -np.sin(a), -np.cos(a)], 1); _, ray, at = R.intersects_id(np.stack([c[:, 0], AXIS[0] + 0 * a, AXIS[1] + 0 * a], 1) - d * .16, d, multiple_hits=False, return_locations=True); add(at[np.argsort(ray)].astype(float), w * .0015, one, two)
    t = np.linspace(0, 1, 30); c = np.stack([np.interp(t, (0, .5, 1), k) for k in ((.050, .044, .046), (1.525, 1.490, 1.452), (-.020, -.004, .006))], 1); add(b['v'][cKDTree(b['v']).query(c)[1]].astype(float), .0014, 1, 1)
    start = np.concatenate([[0], np.cumsum([len(c) for c in C])]); out = np.zeros(q.shape[:-1]).ravel(); _cords(q.reshape(-1, 3).astype(float), np.concatenate(C), np.concatenate(W), np.concatenate(A), start, out); return out.reshape(P.shape[:-1]).astype(F32)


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


def life(P, N, fade, elbow, flesh, sun):
    """what years of fights leave on skin below the neck, on top of weather() from tone.py: more melanin, more blood, what makes it dull or smooth, and a factor for the colour of old bruises.
    fade: 0 at the neck ring, where the head begins, 1 further down. flesh: 1 on top of a muscle, 0 in the furrow beside it"""
    warp = np.stack([noise(P, .0055, 101 + k, 2) for k in range(3)], -1) * .0011          # no spot is a circle
    cap = np.exp(-(((np.abs(P[:, 0]) - .180) / .060) ** 2)) * smooth(-.1, .7, N[:, 1])          # the round of the shoulder burns first
    mel, blood = .04 - .06 * flesh, .05 - .08 * flesh + .10 * cap          # under thin skin the furrows are darker and redder, the muscles paler
    clump = np.clip(.25 + .75 * sun + .9 * noise(P, .045, 109, 3) + .35 * cap, 0, 1)          # freckles come in swarms
    for size, share, r0, r1, dark, seed in ((.0062, .55, .10, .15, .34, 111), (.0125, .38, .09, .12, .38, 112), (.0300, .26, .08, .09, .17, 113)):
        c = cells(P + warp * (size / .0105) ** .5, size, seed); mel += dark * (.5 + .5 * ((c[..., 2] * 37) % 1)) * smooth(1.25, .55, c[..., 0] / (r0 + r1 * ((c[..., 2] * 91) % 1))) * smooth(1 - share * clump, 1.02 - share * clump, c[..., 2])
    c = cells(P + warp, .0090, 114); blood += .30 * smooth(1.2, .4, c[..., 0] / .10) * smooth(.80, .84, c[..., 2])          # small red spots of the hairs' roots
    mel += .15 * elbow; blood += .16 * elbow; tint = np.ones((len(P), 3), F32)
    for (x, y, z), r, c, seed in (((.262, 1.462, -.075), .020, (.93, .92, .74), 121), ((-.205, 1.470, -.040), .014, (.88, .76, .82), 122), ((-.118, 1.165, .035), .019, (.92, .87, .78), 123)):
        d = np.sqrt(((P - np.array([x, y, z], F32)) ** 2).sum(1)) / r + .55 * noise(P, .011, seed, 3); a = smooth(1.15, .35, d) * (.75 + .5 * noise(P, .004, seed + 9, 2)); tint *= 1 - np.clip(a, 0, 1)[:, None] * (1 - np.array(c, F32))
    dull = .14 * elbow - .07 + .10 * noise(P, .021, 115, 3) + .05 * noise(P, .0060, 116, 2) - .04 * cap          # oily here, dry there: an even shine is the shine of plastic
    return mel * fade, blood * fade, dull * fade, 1 - (1 - tint) * fade[:, None]


def wide(t): return .90 + .10 * smooth(0, .35, t) - .06 * smooth(.6, 1, t)


def outline(fn, s, t):
    """a place on a nail (s: -1..1 across, t: 0..1 from the root to the free edge) in the frame of the last joint of the right hand: (across, along)"""
    a, long, cx, end = NAIL[fn]; return cx + a * s * wide(t), end - long + .16 * long * s ** 2 * (1 - t) + t * long * (1 - .06 * s ** 2 - .10 * s ** 6)


def on_nail(fn, x, y):
    """the other way round: s and t of a place, and how many metres it lies outside of the nail (below 0: on it)"""
    a, long, cx, end = NAIL[fn]; t = np.clip((y - end) / long + 1, 0, 1)
    for _ in range(4): s = (x - cx) / (a * wide(t)); q = np.clip(s, -1.2, 1.2) ** 2; t = np.clip((y - end + long - .16 * long * q * (1 - t)) / (long * (1 - .06 * q - .10 * q ** 3)), -.6, 1.6)
    side, root, tip = (np.abs(s) - 1) * a, -t * long, (t - 1) * long; far = np.maximum(np.maximum(side, root), tip); two = np.maximum(side, 0) ** 2 + np.maximum(np.maximum(root, tip), 0) ** 2; return s, t, np.where(far > 0, np.sqrt(two), far)


# small cuts of the last weeks on the backs of her fingers: hand, finger, joint, both ends as (across, along) from the joint, metres
NICKS = [('r', 'index', 2, (-.0030, .0050), (.0022, .0074)), ('r', 'ring', 2, (.0005, -.0018), (.0036, .0006)), ('r', 'thumb', 3, (-.0040, -.0060), (-.0005, -.0032)), ('l', 'middle', 2, (-.0032, .0085), (-.0006, .0112)), ('l', 'index', 3, (.0010, -.0052), (.0034, -.0034)), ('l', 'pinky', 2, (-.0022, .0010), (.0010, .0026))]


def fingers(P, N, g, right, B, h, red, crease):
    """folds over the joints, skin lines, small cuts, soft tips, the folds round the nails. Changes h, red, crease and returns how much of a place lies under a nail, where the pack's own drawing of a nail has to go, and the cuts"""
    nail, old, nick = (np.zeros_like(h) for _ in range(3)); warp = noise(P, .006, 5) * .0007 + noise(P, .0022, 6) * .00025
    for S in 'rl':
        half, sg = (right if S == 'r' else ~right), (1. if S == 'r' else -1.)
        for k, fn in enumerate(FINGERS):
            m = half & (g[..., k] > .3)
            for j, lines, deep in ((2, (-.0055, -.0034, -.0014, .0006, .0027, .0049), .00036), (3, (-.0034, -.0013, .0008, .0030), .00032)):
                if fn == 'thumb': lines, deep = lines[1:-1] if j == 3 else (), deep
                M = B[f'{fn}_0{j}_{S}']; q = (P[m] - M[:3, 3]) @ M[:3, :3]; up = -(N[m] @ M[:3, 2]); back = smooth(-.05, .45, up); y = q[:, 1] + warp[m]; bend = q[:, 0] ** 2 * 22; rng = np.random.default_rng((k, j, S == 'l'))          # no two fingers have the same folds
                for i, c in enumerate(lines): c = c + rng.normal(0, .0003); e = np.exp(-((y - c - bend * np.sign(c)) / rng.uniform(.00024, .00040)) ** 2) * back * rng.uniform(.55, 1.2) * (1 - .3 * abs(i - len(lines) / 2 + .5) / len(lines)) * (.55 + .45 * noise(P[m], .004, 90 + i).clip(-1, 1)); h[m] -= e * deep; crease[m] += e * .9
                lump = np.exp(-(y / .0070) ** 2) * back; red[m] += lump * (.75 if j == 2 else .45); h[m] += lump * .00030
                net = np.cos((y + q[:, 0] * .55) * 5500 + 3 * noise(P[m], .004, 95)) + np.cos((y - q[:, 0] * .60) * 5000 + 3 * noise(P[m], .004, 96)); h[m] += net * (.3 + .7 * lump) * back * .000020          # the fine lines of dry skin, a millimetre apart
                for a, b in [n[3:] for n in NICKS if n[:3] == (S, fn, j)]: a, b = np.array(a) * (sg, 1), np.array(b) * (sg, 1); w = np.clip(((q[:, :2] - a) @ (b - a)) / ((b - a) ** 2).sum(), 0, 1); d = np.linalg.norm(q[:, :2] - a - w[:, None] * (b - a), axis=1) + .0003 * noise(P[m], .0016, 97); e = smooth(.0009, .0002, d) * smooth(-.1, .3, w) * smooth(1.1, .7, w) * back; nick[m] = np.maximum(nick[m], e); red[m] += .7 * np.exp(-(d / .0021) ** 2) * back; h[m] += e * .00012
            # the skin stands up a little round the nail and is redder there
            M = B[f'{fn}_03_{S}']; q = (P[m] - M[:3, 3]) @ M[:3, :3]; on = smooth(-.35, .05, -(N[m] @ M[:3, 2])); s, t, far = on_nail(fn, q[:, 0] * sg, q[:, 1]); held = on * smooth(1.05, .8, t); nail[m] = np.maximum(nail[m], smooth(.0001, -.0003, far) * on); old[m] = smooth(.010, .006, far) * smooth(-.55, -.2, -(N[m] @ M[:3, 2]))
            wall, slit = np.exp(-((far - .0011) / .0007) ** 2) * held, np.exp(-((far - .0001) / .00028) ** 2) * held; h[m] += wall * .00030 - slit * .00030 - smooth(0, -.0006, far) * on * .00015; crease[m] += slit * .8; red[m] += .55 * smooth(-.012, .012, q[:, 1]) + .5 * wall
    return nail, old, nick


def paint(b, keep, move, rim, low):
    """all four pictures. low: the game mesh (v, f, uv, n). Works on the list of pixels that show skin"""
    import cv2
    b3 = fine(3); own = b3['own']; on = keep[own]; q = b3['quads'][on]; t, tu = tris(q, move(b3['uv'][on], own[on])); names, B = b['names'], b['rest']; w = b3['w']; ix = lambda *k: [names.index(a + '_' + s) for a in k for s in 'lr']
    grp = np.stack([w[:, ix('upperarm')].sum(1), w[:, ix('lowerarm')].sum(1), w[:, ix('hand')].sum(1)] + [w[:, ix(*[f'{x}_0{j}' for j in (1, 2, 3)], f'{x}_04_leaf')].sum(1) for x in FINGERS], 1)
    _, old = tris(q, b3['uv'][on]); v, f, u, src, (n, g) = split(b3['v'], t, tu, (b3['n'], grp)); first = np.zeros((len(v), 2)); first[f.reshape(-1)] = old.reshape(-1, 2)      # the pack's own uv, for its normal map
    T, sg = tangents(v, f, u, n); print('fine', len(f), 'triangles'); a, mask = raster(u, f, np.concatenate([v, n, T, sg[:, None], g, first], 1), W, H, 1.5); unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-9)
    def full(x): out = np.zeros((H, W) + x.shape[1:], F32); out[mask] = x; return out
    a = a[mask]; P, N, T, sg, g, U = a[:, :3], unit(a[:, 3:6]), a[:, 6:9], np.sign(a[:, 9:10]), a[:, 10:18], a[:, 18:]; right = P[:, 0] < 0; soft = smooth(0, .025, near(P, rim)); hand = np.clip(g[:, 2:].sum(-1), 0, 1); tip = np.clip(g[:, 3:].sum(-1), 0, 1); arm, fore = g[:, 0], g[:, 1]
    h, red, crease = (np.zeros(len(P), F32) for _ in range(3)); nail, old, nick = fingers(P, N, g[:, 3:], right, B, h, red, crease); palm = smooth(.0, .5, -N[:, 1]) * hand
    # the pack's own normal map: hands, back, navel. It runs out at the borders of the UVs, where its two sides differ
    nm = cv2.GaussianBlur(cv2.resize(read(os.path.join(os.path.dirname(FILE), 'T_Superhero_Female_Normal.png'))[..., :3].astype(F32), (4096, 4096), interpolation=cv2.INTER_CUBIC), (0, 0), 1.6); at = (U[:, 1] * 4096).astype(int).clip(0, 4095), (U[:, 0] * 4096).astype(int).clip(0, 4095); k = nm[at] * 2 - 1; groove = 2 * (cv2.Sobel(nm[..., 1], cv2.CV_32F, 0, 1) - cv2.Sobel(nm[..., 0], cv2.CV_32F, 1, 0))[at]          # above 0 where its skin folds inwards
    twice = np.bincount(src, minlength=len(b3['v'])) > 1; amount = ((.35 + .65 * hand) * (1 - old) * (1 - .8 * arm) * (1 - neck.zone(P)) * smooth(0, 1, near(P, b3['v'][twice]) / (.028 - .025 * hand)))[:, None]; T = unit(T - N * (T * N).sum(-1, keepdims=True)); crease = np.maximum(crease, .65 * smooth(.10, .45, groove) * hand * amount[:, 0]); Q = np.cross(N, T) * sg; N1 = unit(T * k[:, :1] * amount - Q * k[:, 1:2] * amount + N * np.maximum(k[:, 2:3], .2))
    base = field(P); vein = veins(P, b) * (1 - hand); raised = relief(P, soft).astype(F32); flesh = smooth(.0003, .0030, raised - neck.rise(P).astype(F32)); h += raised + slim(P, N, B) * soft + vein * .00050 * (.5 + .5 * noise(P, .03, 88)).clip(.2, 1) + base['h'] * (1 - nail) + noise(P, .022, 13, 2) * .00016 * (1 - hand)
    long = P * np.array([.22, 1, 1], F32); h += noise(long, .0032, 14, 2) * .00005 * arm; scar = scars(P, right, B); h += scar * .00012; h2 = full(h)
    v1, f1, u1, n1 = low; write('skin_body_normal.png', normal_map(v1, f1, u1, n1, bump(full(P), full(N1), h2, mask), mask))
    # ---- how much light reaches the skin, clothes included
    bv, bf = [shape(b, rim)], [b['tri']]; c = len(bv[0])
    for name in ('top', 'leggings', 'wraps', 'gloves', 'head'):
        if os.path.exists(os.path.join(PIECES, name + '.npz')):
            z = load(name)
            if {'Head', 'spine_03', 'hand_r', 'lowerarm_r', 'pelvis'} & set(z['jn']): bv.append(z['v']); bf.append(z['f'] + c); c += len(z['v'])
    ao = shade(np.concatenate(bv).astype(float), np.concatenate(bf), n1.astype(float), v1.astype(float), .08, 64); o, _ = raster(u1, f1, ao, W, H, 1.5); o = np.clip(o[mask][:, 0], 0, 1) ** .9; deep = (h2 - cv2.GaussianBlur(h2, (0, 0), 14 * W / 4096))[mask]; o = o * (1 - .45 * np.clip(crease, 0, 1)) * (1 - .35 * smooth(0, .0006, -deep))
    # ---- colour
    sun = smooth(-.3, .9, N[:, 1] * .6 + N[:, 2] * .2 + .25); mel = base['melanin'] + .10 * (sun - .5) * (1 - hand) * soft - .14 * palm - .04 * vein + (.06 + .10 * tip) * red.clip(0, 1) + .04 * tip * (1 - palm) + .36 * np.clip(crease, 0, 1) * tip; blood = base['blood'] + (.17 + .09 * tip) * np.clip(red, 0, 1.4) + .10 * hand - .10 * tip + .08 * palm + .18 * np.clip(crease, 0, 1) - .06 * vein
    elbow = np.zeros(len(P), F32)
    for S in 'rl': q = P - B['lowerarm_' + S][:3, 3].astype(F32); e = np.exp(-(q[:, 0] / .034) ** 2 - (q[:, 1] / .028) ** 2) * smooth(-.006, -.034, q[:, 2]) * (.8 + .4 * noise(P, .008, 97)); mel += e * .13; blood += e * .17; elbow = np.maximum(elbow, e)                      # rough elbows
    tan, warm, lit = weather(P, N); more, flush, dull, tint = life(P, N, smooth(.004, .060, near(P, neck.ring(b)['v'])) * (1 - hand), elbow, flesh, lit); mel += tan + more; blood += warm + flush
    blood += np.exp(-(((np.abs(P[:, 0]) - .175) / .05) ** 2)) * smooth(.2, .9, N[:, 1]) * .10 - scar * .10; mel -= scar * .22; big = noise(P, .085, 31, 3); col = skin(mel, blood, base['yellow']) * tint * (1 - vein[:, None] * np.array([.17, .06, -.01], F32))
    down = smooth(.55, .85, noise(P * np.array([.16, 1, 1], F32), .0010, 51)); col *= (1 - .10 * down * (fore + .25 * arm) * (1 - hand))[:, None]                       # fine hair on the forearm
    dirt = smooth(.10, .85, noise(P, .045, 61, 4) + .40 * hand + .5 * np.clip(crease, 0, 1) + .25 * fore - .35); col = col * (1 - .20 * dirt[:, None]) + np.array([.045, .036, .028], F32) * .18 * dirt[:, None]
    col = col * (1 - .85 * nick[:, None]) + np.array([.085, .018, .012], F32) * .85 * nick[:, None]          # dry blood
    col *= 1 - np.clip(crease, 0, 1)[:, None] * hand[:, None] * np.array([.20, .30, .32], F32)          # what gathers in the folds of a hand does not wash off
    col = col * (1 - nail[:, None]) + np.array([.34, .15, .11], F32) * nail[:, None]                       # what shows beside the plate of a nail
    rough = base['rough'] - .05 * red.clip(0, 1) + .10 * palm + .10 * dirt + .15 * tip; rough = rough - scar * .08 + dull; put = lambda name, x: write(name, bleed(full(x.astype(F32)), mask, 40))
    put('skin_body_color.png', srgb(col)); put('skin_body_orm.png', np.stack([o, np.clip(rough, .2, 1), np.zeros_like(o)], -1))
    put('skin_body_mask.png', np.stack([np.clip(.16 + .10 * tip, 0, 1), np.clip(.45 + .35 * noise(P, .03, 71, 2) + .20 * arm - .2 * hand - .25 * tip + .3 * smooth(.02, 0, np.abs(P[:, 0])), 0, 1), vein], -1))


def shape(b, rim): soft = smooth(0, .025, near(b['v'], rim)); return b['v'] + b['n'] * (relief(b['v'], soft) + slim(b['v'], b['n'], b['rest']) * soft)[:, None]


def tris(q, uv): t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); return t, np.concatenate([uv[:, [0, 1, 2]], uv[:, [0, 2, 3]]])


if __name__ == '__main__':
    b = fine(1); keep = shown(b); move = layout(b, keep); rim = border(b, keep); v1 = shape(b, rim); n1 = normals(v1, b['tri']); r = neck.ring(b); n1[r['index']] = r['n']
    if '--look' in sys.argv:
        b3 = fine(3); v3 = b3['v'] + b3['n'] * relief(b3['v'])[:, None]; f3 = b3['tri']; c = np.array([.42, .28, .2]); m = v3[f3].mean(1)
        def shot(name, center, zoom, views, size): p = np.linalg.norm(m - np.array(center), axis=1) < zoom * 2.6; view([(v3, f3[p], c)], name, views=views, size=size, zoom=zoom, center=np.array(center))
        shot('sk_arm.png', (-.33, 1.41, -.05), .20, ((0, 0), (0, 89), (180, 0), (0, -89)), (900, 460)); shot('sk_belly.png', (0, 1.17, 0), .19, ((0, 0), (50, 0), (180, 0)), (700, 700)); shot('sk_back.png', (0, 1.38, 0), .21, ((0, 10), (180, 0), (140, 15)), (800, 640))
    v1, n1, w1, t, tu, own = dense(b, rim, *rows(b, keep, v1, n1)); v, f, u, src, (n, w) = split(v1, t, move(tu, own), (n1, w1)); print('skin', len(f), 'triangles'); vt = tuck(v, n, f).astype(F32); new = (np.linalg.norm(vt - v, axis=1) > 1e-6) & ~np.isin(src, r['index']); nt = np.where(new[:, None], round_normals(vt, f), n).astype(F32); save('skin', v=vt, f=f, n=nt, uv=u, mat='skin_body', jn=np.array(b['names']), w=w)
    if '--mesh' not in sys.argv: paint(b, keep, move, rim, (v, f, u, n))
    M = {'color': read(os.path.join(TEX, 'skin_body_color.png'))[..., :3], 'normal': read(os.path.join(TEX, 'skin_body_normal.png'))[..., :3]}; mid = v[f].mean(1)
    def shot(name, center, zoom, views, size): p = np.linalg.norm(mid - np.array(center), axis=1) < zoom * 2.6; view([(v, f[p], None, u, M)], name, views=views, size=size, zoom=zoom, center=np.array(center))
    shot('skin_arm.png', (-.30, 1.41, -.05), .19, ((0, 0), (0, 80), (180, 0)), (900, 520)); shot('skin_hand.png', (-.73, 1.41, -.03), .10, ((0, 65), (0, -60)), (900, 800)); shot('skin_trunk.png', (0, 1.30, 0), .25, ((20, 5), (180, 0)), (900, 900))
