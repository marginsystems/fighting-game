"""Sable's head: her own face mixed from the ICT face model (MIT), then sculpted and grown into the neck of the pack's body.
Writes the pieces head, eyes, teeth and brows with their face shapes. Run `python head.py`, then `python head_skin.py` for the textures.
The work is done in a workshop space (she looks along +x, her right is +z). place() brings it to the pack's space, back() returns."""
import glob
import neck
import pack as body
from common import *
from fetch import FACE

TOP, CHIN = 1.735, 1.512                                    # where the head sits, metres
NF, NH = 9409, 11248                                        # vertices of the face, and of face + skull + neck
QF, QH = 9230, 11144                                        # the same in polygons
MK = ['blinkL', 'blinkR', 'jaw', 'smile', 'snarl', 'brow_up', 'brow_down', 'cheek_puff', 'mouth_wide', 'lips_tight']
SIZE, SHIFT = 225.5 / 223, np.array([0, 1.5415 - 1.512 * 225.5 / 223, -.0368])          # workshop -> pack
place = lambda v: body.turn(np.asarray(v) * SIZE) + SHIFT
def back(p): q = (np.asarray(p, float) - SHIFT) / SIZE; return np.stack([q[..., 2], q[..., 1], -q[..., 0]], -1)
unspin = lambda n: np.stack([n[..., 2], n[..., 1], -n[..., 0]], -1)                      # directions, pack -> workshop
unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-20)


def ict():
    """the face model as arrays, kept in the cache after the first run"""
    p = os.path.join(CACHE, 'ict.npz')
    if not os.path.exists(p):
        verts = lambda q: np.array([l.split()[1:4] for l in open(q) if l.startswith('v ')], F32)
        base = os.path.join(FACE, 'generic_neutral_mesh.obj'); V = verts(base); uv, fq, ft, mat, cur = [], [], [], [], ''
        for l in open(base):
            if l.startswith('vt '): uv.append([float(x) for x in l.split()[1:3]])
            elif l.startswith('usemtl'): cur = l.split()[1]
            elif l.startswith('f '):
                q = [x.split('/') for x in l.split()[1:]]; a, b = [int(x[0]) - 1 for x in q], [int(x[1]) - 1 for x in q]
                if len(a) == 3: a.append(-1); b.append(-1)
                fq.append(a); ft.append(b); mat.append(cur)
        ids = np.stack([verts(os.path.join(FACE, f'identity{i:03d}.obj')) - V for i in range(100)])
        ex = {os.path.basename(q)[:-4]: verts(q) - V for q in sorted(glob.glob(FACE + '/*.obj')) if 'identity' not in q and 'generic' not in q}
        np.savez(p, V=V, uv=np.array(uv, F32), fq=np.array(fq), ft=np.array(ft), mat=np.array(mat), ids=ids, ek=np.array(list(ex)), ed=np.stack(list(ex.values())))
    return np.load(p)


def people():
    """24 made-up people. Sable is mixed from the ones that looked right"""
    rng = np.random.default_rng(5); out = {}
    for r in range(4):
        for c in range(6): w = rng.normal(size=100) * .85; w[40:] *= .6; out[f'{r}{c}'] = w
    return out


HERS = {'10': .47, '30': .30, '12': .36, '04': .14, '35': .07}  # who she is made of, and what is then changed about the mix, in millimetres
LEAD = {'jaw': -5., 'jaw low': -4., 'chin wide': -2.5, 'eye long': 2., 'eye open': 1., 'eyes apart': -2., 'eye tilt': 1., 'nose wide': -1., 'upper lip': .6, 'corners up': .8}
turn = lambda v: np.stack([v[..., 2], v[..., 1], -v[..., 0]], -1)   # ICT looks along +z with her left at +x


def measures(p):
    """what LEAD can change, and behind it what stays: eyes over the eyeballs, height, nose, profile. p: the 68 face points in millimetres"""
    d = lambda a, b: np.linalg.norm(p[a] - p[b]); y = p[:, 1]; lips = (y[62] + y[66]) / 2; r, l = p[36:42].mean(0), p[42:48].mean(0)
    return {'jaw': d(4, 12), 'jaw low': d(5, 11), 'chin wide': d(6, 10), 'eye long': (d(36, 39) + d(42, 45)) / 2, 'eye open': (y[[37, 38, 43, 44]].sum() - y[[40, 41, 46, 47]].sum()) / 4, 'eyes apart': d(39, 42), 'eye tilt': (y[36] - y[39] + y[45] - y[42]) / 2, 'nose wide': d(31, 35),
            'upper lip': y[51] - lips, 'corners up': (y[48] + y[54]) / 2 - lips, 'x': r[0] + l[0], 'y': r[1] + l[1], 'z': r[2] - l[2], 'level': r[1] - l[1], 'root': y[27], 'chin': y[8], 'nose': y[33], 'cheeks': d(1, 15), 'chin out': p[8, 0] - p[57, 0], 'nose out': p[30, 0] - p[33, 0], 'mouth': y[48] + y[54]}


def lead(D, w):
    """the smallest step from the mix w to a face with the measures of LEAD: it stays a face that could have been scanned"""
    v, i = turn(D['V'].astype(float))[LM], turn(D['ids'].astype(float))[:, LM]; mm = 10 * SIZE; at = lambda w: np.array(list(measures((v + np.tensordot(w, i, 1)) * mm).values())); names = list(measures(v)); goal = at(w) + [LEAD.get(k, 0) for k in names]
    for _ in range(6): a = at(w); J = np.stack([(at(w + e) - a) / .02 for e in np.eye(100) * .02], 1); w = w + J.T @ np.linalg.solve(J @ J.T + np.eye(len(a)) * .02, goal - a)
    return w


def mirrored(D):
    """the partner of every place of the head on its other side. No face is even, but the mix had the tip of the nose and the mouth two millimetres apart: 0.28 takes a good half of that away"""
    from scipy.spatial import cKDTree
    v = turn(D['V'][:NH].astype(float)); return cKDTree(v).query(v * (1, 1, -1))[1]


class Head:
    def __init__(self):
        D = self.D = ict(); P = people(); w = sum(P[k] * a for k, a in HERS.items()); self.fq, self.ft, self.mat = D['fq'], D['ft'], D['mat']; self.ex = dict(zip(D['ek'], D['ed']))
        v, led = (turn(D['V'] + np.tensordot(q, D['ids'], 1)) for q in (w, lead(D, w))); chin = self.chin_y(v); top = v[:NH, 1].max(); s = self.s = (TOP - CHIN) / (top - chin)          # the mix gives size and place, or the eyes would leave their balls
        v, led = v * s, led * s; up = TOP - top * s; v[:, 1] += up; led[:, 1] += up; ring = v[:NH][np.abs(v[:NH, 1] - 1.49) < .008]; ring = ring[np.abs(ring[:, 2]) < .062]; self.neck = (ring[:, 0].min() + ring[:, 0].max()) / 2
        led[:, 0] += .004 - self.neck; led[:NH] += (led[mirrored(D)] * (1, 1, -1) - led[:NH]) * .28; self.v0 = led.astype(np.float64); self.v = self.v0.copy(); self.ex = {k: turn(e) * s for k, e in self.ex.items()}

    def chin_y(self, v):
        """lowest point of the chin: on the middle line, in front, where the face turns under"""
        m = np.where((np.abs(v[:NF, 2]) < .25) & (v[:NF, 1] < -4) & (v[:NF, 0] > 5.5))[0]; return v[m, 1].min()

    def tri(self, m):
        q, t = self.fq[m], self.ft[m]; k = q[:, 3] >= 0
        self.poly = np.concatenate([np.asarray(m), np.asarray(m)[k]]) if np.asarray(m).dtype != bool else None
        return np.concatenate([q[:, [0, 1, 2]], q[k][:, [0, 2, 3]]]), np.concatenate([t[:, [0, 1, 2]], t[k][:, [0, 2, 3]]])


LM = [1225, 1888, 1052, 367, 1719, 1722, 2199, 1447, 966, 3661, 4390, 3927, 3924, 2608, 3272, 4088, 3443, 268, 493, 1914, 2044, 1401, 3615, 4240, 4114, 2734, 2509, 978, 4527, 4942, 4857, 1140, 2075, 1147, 4269, 3360, 1507, 1542, 1537, 1528, 1518, 1511, 3742, 3751, 3756, 3721, 3725, 3732, 5708, 5695, 2081, 0, 4275, 6200, 6213, 6346, 6461, 5518, 5957, 5841, 5702, 5711, 5533, 6216, 6207, 6470, 5517, 5966]   # the 68 usual face points, her right side first


def push(v, at, r, way, both=1.):
    """moves the skin around a place, softly. both: how strongly the same happens on her left side"""
    out = np.zeros_like(v)
    for side, k in ((1, 1.), (-1, both)):
        if k and (side == 1 or at[2] != 0): d = np.linalg.norm(v - np.array(at) * (1, 1, side), axis=1) / r; out += np.exp(-d ** 2 * 1.6)[:, None] * np.array(way) * (1, 1, side) * k
    return out


def close_mouth(v, jaw, over=.0004):
    """brings the lips together without moving the corners. jaw: the moves of an opening jaw, they tell the lower lip from the upper one"""
    p = v[LM]; up, lo = p[[60, 61, 62, 63, 64]], p[[60, 67, 66, 65, 64]]; o = np.argsort(up[:, 2]); z = v[:, 2]
    yu, yl = np.interp(z, up[o, 2], up[o, 1]), np.interp(z, lo[o, 2], lo[o, 1]); xs = np.interp(z, up[o, 2], (up[o, 0] + lo[o, 0]) / 2)
    b = v[:NF][self_border(v)]; gap = np.interp(z, *_gap(b)); mid = (yu + yl) / 2; y, x = v[:, 1], v[:, 0]
    reach = smooth(-.034, -.008, x - xs) * (1 - smooth(.022, .032, np.abs(z))); d = y - mid; out = np.zeros_like(v); r = self_border(v); fall = -jaw[:, 1]; zs = np.linspace(-.022, .022, 23); lo_, hi_ = (np.array([f(fall[r][np.abs(v[r, 2] - q) < .0030]) for q in zs]) for f in (np.min, np.max)); low = smooth(.25, .75, (fall - np.interp(z, zs, lo_)) / np.maximum(np.interp(z, zs, hi_) - np.interp(z, zs, lo_), 1e-4))
    out[:, 1] = -(gap * .34 + over) * np.exp(-(d / .0075) ** 2) * (1 - low) + (gap * .66 + over) * np.exp(-(d / .0125) ** 2) * low
    out *= reach[:, None]; out[NH:] = 0; return out


def mouth_line(v, f):
    """the groove between the closed lips, seen from the front: places from her left corner to her right"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    c = v[LM][[48, 60, 61, 62, 63, 64, 54]]; c = c[np.argsort(c[:, 2])]; zs, ys = np.linspace(c[0, 2] - .0008, c[-1, 2] + .0008, 90), np.arange(-.0032, .0033, .0001); Z = np.repeat(zs, len(ys)); Y = np.interp(Z, c[:, 2], c[:, 1]) + np.tile(ys, len(zs))
    _, ray, loc = RayMeshIntersector(trimesh.Trimesh(v[:NF], f, process=False)).intersects_id(np.stack([0 * Z + .2, Y, Z], 1), np.tile([-1., 0, 0], (len(Z), 1)), multiple_hits=False, return_locations=True); x = np.full(len(Z), 1.); x[ray] = loc[:, 0]; k = x.reshape(90, -1).argmin(1)
    y = Y.reshape(90, -1)[np.arange(90), k]; return np.stack([x.reshape(90, -1)[np.arange(90), k], np.convolve(np.pad(y, 3, mode='edge'), np.ones(7) / 7, 'valid'), zs], 1)


def self_border(v):
    """places on the open edge of the face mesh around the mouth"""
    global _B
    if '_B' not in globals():
        f = ict()['fq'][:QF]; e = np.concatenate([np.stack([f[:, i], f[:, (i + 1) % 4]], 1) for i in range(4)]); e = np.sort(e[(e >= 0).all(1)], 1); u, c = np.unique(e, axis=0, return_counts=True); _B = np.unique(u[c == 1])
    b = _B; return b[(np.abs(v[b, 2]) < .03) & (v[b, 1] > 1.54) & (v[b, 1] < 1.57) & (v[b, 0] > .09)]


def _gap(b):
    zs = np.linspace(-.024, .024, 25); g = []
    for z in zs:
        m = b[np.abs(b[:, 2] - z) < .0032]; g.append(np.ptp(m[:, 1]) if len(m) > 1 else 0)
    g = np.array(g); g[np.abs(zs) > .0225] = 0; return zs, np.convolve(np.pad(g, 1, mode='edge'), [.25, .5, .25], 'valid') * .42


# how she looks when she feels nothing: awake and calm, the inner brows a little low, the lips closed. The frown of a fight is no part of it: the game's mood `focus` lies on top while a match runs
REST = {'eyeWide_L': .14, 'eyeWide_R': .18, 'eyeSquint_L': .24, 'eyeSquint_R': .20, 'browDown_L': .26, 'browDown_R': .18, 'browInnerUp_L': -.14, 'browInnerUp_R': -.14, 'browOuterUp_L': .14, 'browOuterUp_R': .20, 'mouthPress_L': .12, 'mouthPress_R': .10, 'mouthDimple_L': .04, 'mouthDimple_R': .07, 'mouthSmile_L': .05, 'mouthSmile_R': .09, 'noseSneer_R': .03, 'jawForward': .06}


def stare(v):
    """brings the brows down over the eyes, most at the nose, and lets them rise to the outside: a stare, no sad look"""
    x, y, z = v.T; a = np.abs(z); out = np.zeros_like(v); g = lambda c, w, r, up, down: np.exp(-((a - c) / w) ** 2) * np.exp(-((y - r) / np.where(y > r, up, down)) ** 2)
    out[:, 1] = (-.0036 * g(.010, .013, 1.6450, .020, .0090) - .0030 * g(.027, .012, 1.6470, .020, .0090) - .0014 * g(.041, .012, 1.6460, .020, .0085)) * smooth(.080, .094, x); return out


def sculpt(H):
    """from the mixed face to Sable: high cheekbones, low brows, a nose that was hit once, lips closed"""
    v = H.v; e = H.ex; side = np.sign(v[:NH, 2]); far = np.abs(v[:NH, 2]); v[:NH, 2] -= side * np.maximum(far - .071, 0) * .40 * smooth(.050, .040, v[:NH, 0]) * smooth(1.560, 1.575, v[:NH, 1])          # a narrower skull, the ears lie closer to it. All the way up: where this stopped above the ears, a ledge ran round the head
    v += sum(e[k] * a for k, a in REST.items()); v += stare(v)
    d = push(v, (.090, 1.604, .061), .016, (.0016, .0012, .0024), .94)          # cheekbone
    d += push(v, (.090, 1.571, .049), .019, (-.0008, .0, -.0011), 1.05)        # hollow under it
    d += push(v, (.114, 1.521, .010), .010, (.0006, -.0002, .0), 1.1) + push(v, (.1175, 1.5265, .0), .0145, (.0018, .0, .0))       # firm chin, no deep fold above it
    d += push(v, (.083, 1.655, .064), .016, (-.0004, .0, -.0016), 1.)          # temple
    d += push(v, (.1285, 1.6135, .0), .0075, (.0002, .0, .0004))               # bridge of the nose, broken once and set well
    d += push(v, (.139, 1.598, .0), .012, (.0, .0002, .0009))                  # its tip went to her right
    d += push(v, (.100, 1.6085, .034), .009, (.0004, -.0001, .0), .9)          # bags
    d += push(v, (.111, 1.585, .031), .010, (-.0006, .0, -.0003), .9)          # fold from nose to mouth
    d += push(v, (.122, 1.5835, .0125), .008, (.0, .0, -.0015), .85)           # slimmer wings of the nose
    d += push(v, (.107, 1.562, .036), .009, (.0003, .0, .0003), 1.)            # skin beside the fold stands out a little
    d += push(v, (.114, 1.5555, .030), .006, (-.0012, .0, .0), 1.)             # no rim outside the corners of the mouth: in light from the side its inner slope was a dark smudge
    d += push(v, (.128, 1.565, .0), .012, (.0002, .0, -.0006))                 # the mouth sits a hair off the middle
    d += push(v, (.1255, 1.5645, .009), .008, (.0006, .0003, .0), 1.) + push(v, (.1235, 1.5475, .008), .009, (.0006, -.0002, .0), 1.)      # fuller lips
    d += push(v, (.1290, 1.5672, .007), .0062, (.0004, .0005, .0), 1.) + push(v, (.1260, 1.5462, .008), .0070, (.0004, -.0004, .0), 1.)
    face = smooth(.030, .062, v[:, 0] + (v[:, 1] - 1.60) * .1)[:, None]; v += d * face; v[:NF] += slim(v[:NF]) + root(v[:NF]) + orbit(v[:NF]) + under_lip(v[:NF]); v[:NF] += nostrils(H, v[:NF], H.tri(np.arange(QF))[0]); v[:NH] += cords(v[:NH]); v += close_mouth(v, e['jawOpen']); return hug(H, v)


def slim(v):
    """narrow tip and wings of the nose, a straight bridge, a chin and jaw that run together more"""
    x, y, z = v.T; out = np.zeros_like(v); mid = .0008; nose = smooth(.112, .124, x) * smooth(1.576, 1.583, y) * (1 - smooth(1.606, 1.620, y)) * smooth(.025, .018, np.abs(z)); out[:, 2] -= (z - mid) * nose * (.065 + .085 * smooth(.126, .139, x))
    out[:, 0] += np.interp(y, [1.590, 1.5945, 1.598, 1.601, 1.604, 1.608, 1.613], [0, .0003, -.0003, -.0010, -.0009, -.0004, 0]) * np.exp(-(z / .0068) ** 2) * smooth(.118, .128, x); out[:, 2] -= z * .055 * smooth(1.558, 1.534, y) * smooth(.055, .085, x); return out


def root(v):
    """a soft line from the forehead into the nose. The scans bulge over a sharp notch, and under a lamp from above the bulge drew one dark bar from eye to eye"""
    from scipy.interpolate import PchipInterpolator
    x, y, z = v.T; out = np.zeros_like(v); a = np.abs(z); curve = PchipInterpolator((1.596, 1.604, 1.608, 1.612, 1.616, 1.620, 1.624, 1.628, 1.632, 1.636, 1.640, 1.645, 1.650, 1.656, 1.666), (0, -.0001, -.0005, -.0011, -.0018, -.0019, -.0009, .0002, -.0002, -.0011, -.0016, -.0014, -.0010, -.0005, 0))
    wide = np.interp(y, (1.612, 1.632, 1.645), (.0095, .0120, .0160)); side = .0015 * np.exp(-((a - .0068) / .0034) ** 2 - ((y - 1.6268) / .0050) ** 2); out[:, 0] = (curve(y.clip(1.596, 1.666)) * np.exp(-(z / wide) ** 2) + side) * smooth(.094, .104, x); return out


def nostrils(H, v, f):
    """the scans breathe through wide round holes. Wings that are thicker on the inside and a fuller wall in the middle leave openings of six millimetres that come to a point at the tip. Keeps in mind where their rim runs and what lies out of sight behind it"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    x, y, z = v.T; z = z - .0008; s = np.sign(z); n = normals(v, f); near = np.where((x > .102) & (x < .140) & (y > 1.576) & (y < 1.604) & (np.abs(z) < .017))[0]; out = np.zeros_like(v)
    k = np.arange(96) + .5; a = k * 2.39996; h = 1 - k / 48; ways = np.stack([np.sqrt(1 - h * h) * np.cos(a), h, np.sqrt(1 - h * h) * np.sin(a)], 1); free = n[near] @ ways.T > .15; i, w = np.nonzero(free)
    ends = RayMeshIntersector(trimesh.Trimesh(v, f, process=False)).intersects_any(v[near][i] + n[near][i] * 1e-4, ways[w]); hit = np.zeros(len(v)); hit[near] = np.bincount(i, ends, len(near)) / free.sum(1) > .60          # inside is where most ways out end at the nose again
    e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0); many = np.bincount(e.ravel(), minlength=len(v)); q = e[(hit[e] > 0).all(1)]; _, c = connected_components(coo_matrix((np.ones(len(q)), q.T), (len(v),) * 2), False); hit *= np.bincount(c)[c] > 60          # the crease between wing and cheek is no inside
    toward = -n[:, 2] * s; wing = hit * smooth(.10, .70, toward) * np.interp(x, [.108, .114, .122, .133], [.0010, .0017, .0020, .0028]); wall = hit * smooth(.10, .70, -toward) * .0010; move = wall - wing
    for _ in range(14): move = move * .5 + .5 * (np.bincount(e[:, 0], move[e[:, 1]], len(v)) + np.bincount(e[:, 1], move[e[:, 0]], len(v))) / np.maximum(many, 1)
    out[:, 2] = s * move; H.rim = v[e[hit[e[:, 0]] != hit[e[:, 1]]]].mean(1); print('nostrils', int(hit.sum()), 'places inside, rim', len(H.rim)); H.deep = (hit > 0) & (np.linalg.norm(v[:, None] - H.rim, axis=2).min(1) > .0068); return out


def under_lip(v):
    """a shallow fold between lower lip and chin: a deep one throws a shadow that reads as a beard"""
    x, y, z = v.T; out = np.zeros_like(v); wide = np.exp(-(z / .0175) ** 4); rise = .0036 * np.exp(-((y - 1.5400) / np.where(y > 1.5400, .0040, .0052)) ** 2); out[:, 0] = rise * wide * smooth(.098, .106, x); return out


def orbit(v):
    """the bone over the eyes a little finer and more flesh between brow and lid, so that the sockets are not two dark holes"""
    x, y, z = v.T; a = np.abs(z); g = lambda c, w, r, h: np.exp(-((a - c) / w) ** 2 - ((y - r) / h) ** 2); out = np.zeros_like(v)
    fill = .0030 * g(.0310, .0095, 1.6318, .0046) + .0012 * g(.0430, .0060, 1.6310, .0050); nook = .0044 * g(.0150, .0068, 1.6282, .0062) * smooth(1.6205, 1.6265, y) * smooth(.0085, .0125, a); under = .0008 * g(.0350, .0100, 1.6070, .0042)
    out[:, 0] = (fill * smooth(1.6258, 1.6306, y) + nook + under - .0020 * g(.0270, .0170, 1.6430, .0078)) * smooth(.094, .101, x); return out


def cords(v):
    """the long muscles of the neck, the same that the body has (neck.py)"""
    x = v[:, 0] - (.0085 + (v[:, 1] - 1.503) * .30); out = np.stack([x, 0 * x, v[:, 2]], 1); return out * (neck.rise(place(v)) / SIZE / np.maximum(np.linalg.norm(out, axis=1), 1e-6))[:, None]


def hug(H, v):
    """the edges of the lids touch the eyeball"""
    for side, R in zip((1, -1), eye_rings(H)):
        c = EYE * (1, 1, side)
        for k, w in enumerate((1., .96, .85, .62, .36, .18, .08)):
            r = v[R[k]] - c; d = np.linalg.norm(r, axis=1); want = ball(np.arccos(np.clip(r[:, 0] / d, -1, 1))) + (-.0004, .00005, .00035, .00075, .00125, .0014, .0014)[k]; v[R[k]] += r / d[:, None] * ((want - d) * w * np.where(d > want, 1, 1 / w))[:, None]
        for k, far, up in ((0, .21, .0), (1, .12, .00035), (2, .05, .0003)):           # the pink flesh in the inner corner: there the lining of the lids runs down to the ball in a soft slope, two millimetres and a half long
            r = v[R[k]] - c; a = np.arctan2(r[:, 2] * side, r[:, 0]); w = smooth(-.50, -.72, a); q = np.hypot(r[:, 0], r[:, 2]); t = a + far * w; v[R[k]] = c + np.stack([q * np.cos(t), r[:, 1], q * np.sin(t) * side], 1) * (1 + up * w / np.linalg.norm(r, axis=1))[:, None]
    return v


class Neck:
    """the pack's neck ring, seen from the workshop, and how the head grows out of it"""
    CUT = .0115                                                                         # from here on the head's own mesh begins
    def __init__(self, H):
        r = neck.ring(); self.names = body.body()['names']; self.pv, self.pn, self.pw = r['v'], r['n'], r['w']; self.v, self.n = back(r['v']), unspin(r['n']); self.mid = self.v.mean(0)
        import trimesh
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        self.f, _ = H.tri(np.arange(QH)); self.skin = H.v[:NH].copy(); self.R = RayMeshIntersector(trimesh.Trimesh(self.skin, self.f, process=False)); self.bar = trimesh.triangles.points_to_barycentric
        a, r_, _ = self.polar(self.v); self.order = np.argsort(a); self.a = a[self.order]; self.r = r_[self.order]; self.y = self.v[self.order, 1]; 
        r0, r1 = (self.hit(self.a, self.y + h)[0] for h in (.001, .007)); soft = lambda q: np.convolve(np.r_[q[-4:], q, q[:4]], np.hanning(11)[1:-1] / np.hanning(11).sum(), 'valid')
        self.r0 = soft(r0 - (r1 - r0) / 6); self.lean0 = soft((r1 - r0) / .006)
        B = body.fine(1); own, self.R = self.R, RayMeshIntersector(trimesh.Trimesh(back(B['v'] + B['n'] * neck.rise(B['v'])[:, None]), B['tri'], process=False)); self.lean = soft((self.r - self.hit(self.a, self.y - .005)[0]) / .005); self.R = own
    def axis(self, y): return self.mid[0] + (y - self.mid[1]) * .30
    def polar(self, p): x = p[:, 0] - self.axis(p[:, 1]); return np.arctan2(p[:, 2], x), np.hypot(x, p[:, 2]), p[:, 1]
    def at(self, a, q): return np.interp(a, np.r_[self.a[-6:] - 2 * np.pi, self.a, self.a[:6] + 2 * np.pi], np.r_[q[-6:], q, q[:6]])
    def hit(self, a, y):
        """distance of the head's own skin from the axis. Returns distance, triangle, places"""
        d = np.stack([np.cos(a), 0 * a, np.sin(a)], 1); o = np.stack([self.axis(y), y, 0 * y], 1); tri, ray, loc = self.R.intersects_id(o, d, multiple_hits=False, return_locations=True); k = np.argsort(ray); assert len(k) == len(a), 'a ray missed the neck'; return np.linalg.norm(loc[k] - o, axis=1), tri[k], loc[k]
    def way(self, p):
        """angle, and the distance from the ring along the skin; below the ring it is negative"""
        a, r, y = self.polar(p); h = y - self.at(a, self.y); e = np.maximum(r - self.at(a, self.r0) - np.maximum(h, 0) * np.maximum(self.at(a, self.lean0), 0), 0); return a, np.where(h > 0, np.hypot(h, e), h)
    def grow(self, p):
        """moves the head's neck onto the pack's"""
        a, d = self.way(p); L = .046 + .036 * smooth(1.5, 2.6, np.abs(a)); t = np.clip(d / L, 0, 1); m = (self.at(a, self.r) - self.at(a, self.r0)) * (2 * t ** 3 - 3 * t ** 2 + 1) + (self.at(a, self.lean) - self.at(a, self.lean0)) * L * (t ** 3 - 2 * t ** 2 + t); return p + np.stack([np.cos(a), 0 * a, np.sin(a)], 1) * m[:, None], a, d
    def weights(self, a, d, use):
        """all head on the skull and the jaw, the ring's own weights at the ring"""
        w = np.stack([self.at(a, self.pw[self.order, k]) for k in use], 1); w /= w.sum(1, keepdims=True); t = smooth(.0, .040, d)[:, None]; h = np.zeros_like(w); h[:, use.index(self.names.index('Head'))] = 1; return w * (1 - t) + h * t


def join(H, md):
    """cuts the head above the ring, bends it onto the ring and closes the gap. Returns a dict of arrays, workshop space"""
    N = Neck(H); f, t = H.tri(np.arange(QH)); poly = H.poly; nv, a, d = N.grow(H.v[:NH]); keep = (d[f] > N.CUT).all(1)
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    g = f[keep]; _, lab = connected_components(coo_matrix((np.ones(len(g) * 2), (np.r_[g[:, 0], g[:, 1]], np.r_[g[:, 1], g[:, 2]])), (NH, NH)), False); keep[keep] = lab[g[:, 0]] == lab[LM[30]]; f, t, poly = f[keep], t[keep], poly[keep]
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); open_ = u[(c == 1)]; open_ = open_[(d[open_] < N.CUT + .016).all(1)]; near = {}
    for x, y in open_: near.setdefault(int(x), []).append(int(y)); near.setdefault(int(y), []).append(int(x))
    assert all(len(q) == 2 for q in near.values()), 'the cut is not one clean line'; edge = [min(near, key=lambda i: abs(a[i]))]
    while True:
        q = [i for i in near[edge[-1]] if len(edge) < 2 or i != edge[-2]]; n = max(q, key=lambda i: a[i]) if len(edge) == 1 else q[0]
        if n == edge[0]: break
        edge.append(n)
    edge = np.array(edge); assert len(edge) == len(near)
    # rows between the ring and the cut lie on the bent skin
    o = N.order; rows, ds, move = [N.v[o]], [np.zeros(72)], [np.zeros((len(MK), 72, 3))]; low = np.minimum(d[edge].min(), N.CUT)
    for h in (.0032, .0070):
        r, tri, loc = N.hit(N.a, N.y + h); p, _, dd = N.grow(loc); b = N.bar(N.skin[N.f[tri]], loc); rows.append(p); ds.append(np.full(72, h)); move.append((md[:, N.f[tri]] * b[None, ..., None]).sum(2))
    k = len(rows); R = np.arange(72 * k).reshape(k, 72) + NH; nx = np.roll(np.arange(72), -1); F = [np.concatenate([np.stack([R[i], R[i + 1], R[i][nx]], 1), np.stack([R[i][nx], R[i + 1], R[i + 1][nx]], 1)]) for i in range(k - 1)]
    # last gap: walk round both lines at once
    A, B = R[-1], edge; aa, ab = N.a, a[edge]; s = np.argmin(np.abs(np.angle(np.exp(1j * (ab - aa[0]))))); B = np.roll(B, -s); un = lambda q: np.unwrap(np.r_[q, q[0]]); ua, ub = un(aa), un(np.roll(ab, -s)); ub += 2 * np.pi * np.round((ua[0] - ub[0]) / 2 / np.pi); i = j = 0; Z = []
    while i < 72 or j < len(B):
        if j == len(B) or (i < 72 and ua[i + 1] < ub[j + 1]): Z.append((A[i % 72], B[j % len(B)], A[(i + 1) % 72])); i += 1
        else: Z.append((A[i % 72], B[j % len(B)], B[(j + 1) % len(B)])); j += 1
    F = np.concatenate(F + [np.array(Z)]); v = np.concatenate([nv] + rows); d = np.concatenate([d] + ds); a = np.concatenate([a] + [N.a] * k); m = np.concatenate([md[:, :NH]] + move, 1); q = v[F]; cr = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); mid = q.mean(1); mid[:, 0] -= N.axis(mid[:, 1])
    if (cr * mid * (1, 0, 1)).sum() < 0: F = F[:, ::-1]
    low_neck = np.r_[np.ones(NH, bool), np.ones(72 * k, bool)]; m = m * np.where(low_neck, smooth(.001, .034, d), 1)[None, :, None]
    print('neck: cut line of', len(edge), 'places, strip of', len(F), 'triangles, bent by', np.round(np.abs(N.r - N.r0).max() * 1000, 1), 'mm'); return dict(v=v, f=f, t=t, poly=poly, strip=F, d=d, a=a, md=m, ring=R[0], N=N, order=o)


def layout(H, J):
    """one picture: the face on top, a narrow band for the neck, below it the skull lying on its side. The shaved half gets most of the room.
    Returns uv per corner for the head's triangles and the strip's"""
    uv = H.D['uv'][J['t']].copy(); uv[..., 1] = 1 - uv[..., 1]; rear = J['poly'] >= QF; a, b = uv[~rear], uv[rear]; y = a[..., 1]; a[..., 1] = np.interp(y, [0, .22, .74, y.max()], [.003, .150, .600, .668]); a[..., 0] = .004 + a[..., 0] * .992
    lo, hi = b.reshape(-1, 2).min(0), b.reshape(-1, 2).max(0); q = (b - lo) / (hi - lo); z = J['v'][J['f'][rear]][..., 2]; top = J['v'][J['f'][rear]][..., 1] > 1.62; across = q[..., 0]
    if (across * z)[top].mean() - across[top].mean() * z[top].mean() < 0: across = 1 - across                      # 0 at her left
    b = np.stack([.006 + q[..., 1] * .988, .708 + np.interp(across, [0, .45, 1], [0, .70, 1]) * .289], -1); uv[~rear], uv[rear] = a, b
    an = J['a'][J['strip']]; an = np.angle(np.exp(1j * (an - an[:, :1]))) + an[:, :1]; u = (an + np.pi) / (2 * np.pi); u -= np.floor(u.mean(1, keepdims=True)); st = np.stack([.03 + u * .94, .674 + (1 - np.clip(J['d'][J['strip']] / .030, 0, 1)) * .028], -1); return uv, st


def shapes(H):
    """the ten face shapes, from the model's finer ones"""
    e = H.ex; both = lambda k: e[k + '_L'] + e[k + '_R']; out = np.zeros((len(MK), len(H.v), 3))
    for i, k in ((0, '_L'), (1, '_R')): out[i] = e['eyeBlink' + k] * 1.11 - e['eyeWide' + k] * REST['eyeWide' + k] + e['eyeSquint' + k] * (.62 - REST['eyeSquint' + k])
    out[2] = e['jawOpen'] * .84
    out[3] = e['mouthSmile_R'] * .58 + e['mouthSmile_L'] * .55 + both('cheekSquint') * .45 + both('mouthPress') * -.10          # small and calm, one corner a hair higher
    out[4] = both('noseSneer') * (1 - .55 * smooth(1.578, 1.562, H.v[:, 1:2])) + both('mouthUpperUp') * .35 + both('mouthLowerDown') * .90 + both('browDown') * .15 + both('cheekSquint') * .4          # a sneer pulls at the nose, less at the lip: both rows of teeth, not a hand's breadth of gum
    out[5] = both('browInnerUp') + both('browOuterUp') * .8
    out[6] = both('browDown') * .52 + both('browInnerUp') * -.15 + both('noseSneer') * .22
    out[7] = both('cheekPuff')
    out[8] = both('mouthStretch') + both('mouthLowerDown') * 1.4          # bares the lower row
    out[9] = both('mouthPress') + e['mouthRollLower'] * .35 + e['mouthRollUpper'] * .3
    # a closing lid keeps its thickness and slides over the eyeball
    for k, side in ((0, -1), (1, 1)):
        c = EYE * (1, 1, side); off = lambda p: np.linalg.norm(p - c, axis=1) - ball(np.arccos(np.clip((p - c)[:, 0] / np.maximum(np.linalg.norm(p - c, axis=1), 1e-9), -1, 1))); v = H.v[:NF]; m = np.where((np.linalg.norm(v - c, axis=1) < .030) & (np.linalg.norm(out[k][:NF], axis=1) > .0004))[0]
        o0 = np.maximum(off(v[m]), .0002); end = v[m] + out[k][m]; o1 = off(end); r = unit(end - c); w = smooth(.0004, .0025, np.linalg.norm(out[k][m], axis=1)); end += r * ((np.clip(o1, o0, o0 + .0009) - o1) * w)[:, None]
        low = np.maximum(.0003 - off(v[m] * .5 + end * .5), 0) * (o0 > .0006); end += r * np.minimum(low * 1.6, .0010)[:, None]; out[k][m] = end - v[m]
    return out


EYE, BALL, APEX, IRIS = np.array([.0909, 1.6217, .0312]), .0155, .0177, .0058         # middle of her right eye, size of the ball, front of the cornea, size of the iris


def ball(a):
    """distance of the eye's skin from its middle, a: angle from the line of sight"""
    xl = np.sqrt(BALL ** 2 - IRIS ** 2); sag = APEX - xl; rc = (IRIS ** 2 + sag ** 2) / (2 * sag); c0 = APEX - rc
    q = rc ** 2 - (c0 * np.sin(a)) ** 2; cor = np.where((q > 0) & (a < 1.), c0 * np.cos(a) + np.sqrt(np.maximum(q, 0)), 0); k = .00022
    m = np.maximum(BALL, cor); return m + k * np.log1p(np.exp(-np.abs(BALL - cor) / k))


AMAX, APOW = np.radians(78), .75                                                      # how far round the picture of an eye reaches
def eye_uv(a, phi, side): r = .492 * (a / AMAX) ** APOW; return np.stack([(.25 if side > 0 else .75) + r * np.cos(phi) * .5, .5 - r * np.sin(phi)], -1)


def eyes():
    rings = np.radians([0, 6, 12, 17, 20.5, 23.5, 28, 36, 48, 62, 78]); seg = 34; V, F, U, N = [], [], [], []
    for side in (1, -1):
        a, phi = np.meshgrid(rings, np.arange(seg + 1) / seg * 2 * np.pi, indexing='ij'); r = ball(a)
        pos = lambda a, phi: ball(a)[..., None] * np.stack([np.cos(a), np.sin(a) * np.sin(phi), -np.sin(a) * np.cos(phi)], -1)
        p = pos(a, phi); h = 1e-4; da, dp = pos(a + h, phi) - pos(np.abs(a - h), phi + (a < h) * np.pi), np.stack([0 * a, np.cos(phi), np.sin(phi)], -1)
        n = unit(np.cross(dp, da)); n *= np.sign((n * p).sum(-1, keepdims=True)); n[0] = (1, 0, 0)
        f = grid_faces(len(rings), seg + 1); f = f[~((f[:, 0] < seg + 1) & (f[:, 2] < seg + 1) & (f[:, 1] >= seg + 1) & False)]
        w = p.reshape(-1, 3); g = np.cross(w[f[:, 1]] - w[f[:, 0]], w[f[:, 2]] - w[f[:, 0]]); ok = np.linalg.norm(g, axis=1) > 1e-13; f, g = f[ok], g[ok]
        flip = (g * w[f].mean(1)).sum(1) < 0; f[flip] = f[flip][:, ::-1]
        F.append(f + sum(map(len, V))); V.append((p + EYE * (1, 1, side)).reshape(-1, 3)); N.append(n.reshape(-1, 3)); U.append(eye_uv(a, phi, side).reshape(-1, 2))
    for side in (1, -1):                                                              # its back, one far point behind each ball: the loader takes the middle of the box around a ball for its middle and looks for the lids from there. The last millimetre: the net it shoots its rays into skips boxes that a ray only clips, from here none is lost and the wet edge of her lids has no gap
        o = sum(map(len, V)); ring = (0 if side > 0 else len(V[0])) + (len(rings) - 1) * (seg + 1) + np.arange(seg + 1); f = np.stack([ring[:-1], ring[1:], np.full(seg, o)], 1); V.append((EYE * (1, 1, side) - (APEX + .0010, 0, 0))[None]); N.append(np.array([[-1., 0, 0]])); U.append(np.array([[.5, .999]]))
        w = np.concatenate(V); g = np.cross(w[f[:, 1]] - w[f[:, 0]], w[f[:, 2]] - w[f[:, 0]]); flip = (g * (w[f].mean(1) - EYE * (1, 1, side))).sum(1) < 0; f[flip] = f[flip][:, ::-1]; F.append(f)
    return [np.concatenate(x).astype(t) for x, t in ((V, F32), (F, np.int32), (U, F32), (N, F32))]


def mouth(H, md):
    """teeth, gums, palate, tongue, throat and the inside of cheeks and lips, one closed bag that starts exactly at the rim of the lips. The teeth are my own (teeth.py), the rest is the scan's.
    Returns v, f, uv, normals, moves, and per place what it is: kind (0 tooth, 1 gum, 2 tongue, 3 throat, 4 cheek), number of the tooth, how far across it and how high (0 its edge, 1 the gum)"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    import teeth
    def parts(k, n): return connected_components(coo_matrix((np.ones(len(k) * 2), (np.r_[k[:, 0], k[:, 1]], np.r_[k[:, 1], k[:, 2]])), (n, n)), False)[1]
    out = [[] for _ in range(9)]; off = 0; U = H.D['uv']; rim = self_border(H.v0); T = teeth.crowns(); jaw = lambda k: np.linalg.norm(md[2][k], axis=1)
    def add(v, f, uv, n, m, what, *own):
        nonlocal off; on = np.unique(f); own = own or [np.full(len(v), -1.), np.zeros(len(v)), np.zeros(len(v))]
        for box, x in zip(out, (v[on], np.searchsorted(on, f) + off, uv[on], n[on], m[:, on], what[on], *(x[on] for x in own))): box.append(x)
        off += len(on)
    low = np.arange(17006, 21496); low = low[jaw(low) > .004]; turn = np.linalg.lstsq(np.c_[H.v[low], np.ones(len(low))], md[:, low].transpose(1, 0, 2).reshape(len(low), -1), rcond=None)[0]          # the jaw carries its teeth as one stiff piece
    for i, t in enumerate(T):
        goal = {0: 130, 1: 130, 2: 70 if t['name'] == 'two' else 40}[t['kind']] if t['up'] else {0: 90, 1: 90, 2: 90 if t['name'] == 'lowtwo' else 100}[t['kind']]; f = lighter(t['v'], t['f'], np.zeros(len(t['v'])), goal, t['n'] * 2, error=.5)
        move = np.zeros((len(md), len(t['v']), 3)) if t['up'] else (np.c_[t['v'], np.ones(len(t['v']))] @ turn).reshape(len(t['v']), len(md), 3).transpose(1, 0, 2); add(t['v'], f, t['uv'], t['n'], move, np.zeros(len(t['v'])), np.full(len(t['v']), float(i)), t['across'], t['high'])
    for kind, (a, b), (tile, lo, size) in (('gums', (14034, 17006), ((2, 0), (0, 0), (1, 1))), ('socket', (11144, 13226), ((1, 0), (.016, .704), (.229, .279)))):
        f, t = H.tri(np.arange(a, b)); use, f = np.unique(f, return_inverse=True); f = f.reshape(-1, 3).astype(np.int32); v = H.v[use].copy(); nn = normals(v.astype(F32), f); q = (U[t] - tile - lo) / size; q = np.stack([q[..., 0], 1 - q[..., 1]], -1).clip(.002, .998) * .496 + .002 + np.array({'gums': (.5, 0), 'socket': (0, .5)}[kind])
        isle = parts(np.unique(t, return_inverse=True)[1].reshape(-1, 3), len(np.unique(t))); who = isle[np.searchsorted(np.unique(t), t[:, 0])]
        if kind == 'gums':
            name = np.full(who.max() + 1, 1.)
            for k in range(who.max() + 1):
                p = v[f[who == k]].reshape(-1, 3)
                if np.abs(p[:, 2]).max() < .022 and p[:, 1].max() < 1.565 and p[:, 0].max() > .1: name[k] = 2.
                elif p[:, 0].min() < .0505: name[k] = 3.
            what = np.zeros(len(v)); what[f.reshape(-1)] = np.repeat(name[who], 3); j = jaw(use); v[:, 1] += (teeth.SEAT[0] * smooth(.006, 0, j) + teeth.SEAT[1] * smooth(.006, .014, j)) / 1000; v[:, 0] -= teeth.BACK / 1000; gum, w0 = (what == 1) & (j < .002), v.copy()          # the flesh moves with its row
            frames = [(t_, *teeth.skin_of(t_, w0)) for t_ in T if t_['up']]; whose = np.argmin([np.abs((w0 - t_['at']) @ t_['out']) * 2000 / t_['w'] + 9 * (np.abs(z) > .010) for t_, _, _, z, _, _ in frames], 0)
            for i, (t_, p, h, z, far, n) in enumerate(frames):                        # the flesh goes under the crowns and comes out again above their necks, where they are painted as gum. Between two teeth it bridges the gap and ends in a point
                m = gum & (whose == i) & (h > -.2) & (np.abs(z) < .008) & (nn @ t_['go'] > .1); on = smooth(1.06, .96, np.abs(p)); flat = -.00030 - .0009 * smooth(1.0, .55, h) + .0005 * smooth(1.0, 1.3, h) + .0009 * smooth(1.3, 2.2, h); under = (far - z) - .0006; hid = on * smooth(1.20, 1.02, h); wish = under * hid + flat * (1 - hid); k = 1 - smooth(2.0, 2.8, h)
                v[m] += (np.where((h > 1.4) | (hid > .5), np.minimum(wish - far, 0), wish - far) * k)[m, None] * t_['go']
            calm = gum & (w0[:, 0] > .085); soft = normals(v.astype(F32), f); nn[calm] = unit(nn[calm] * .35 + soft[calm] * .65)
            tongue = what == 2; z = v[:, 2] + .00045; v[tongue, 1] += (.0022 * np.clip(1 - (z / .017) ** 2, 0, 1) * smooth(.050, .070, v[:, 0]) * (v[:, 1] > 1.549))[tongue]; nn[tongue] = normals(v.astype(F32), f)[tongue]          # a tongue is a thick round muscle, no board
            v2, f2, uv, src, _ = split(v, f, q); keep = np.isin(use[src], rim); kinds = name[who]; mine = np.zeros(len(v2)); mine[f2] = kinds[:, None]; at = v2[f2].mean(1); group = np.where(kinds == 2, 4 - ((at[:, 1] > 1.5495) | (at[:, 0] < .056)), ((v2[f2][:, :, 0].min(1) > .0935) & (kinds == 1)) * (1 + (at[:, 1] > 1.5595)))          # 1 the lower front, 2 the upper front, 3 the tongue, 4 what lies under it, which nobody sees
            for k in (1, 2, 3, 4): keep[np.intersect1d(f2[group == k], f2[group != k])] = True
            g = np.concatenate([lighter(v2, f2[group == m], keep, c, nn[src] * k, error=.5) for m, c, k in ((2, 460, 3.), (1, 240, 2.), (3, 290, 3.), (4, 50, 1.), (0, 520, 1.5))])
        else: v2, f2, uv, src, _ = split(v, f, q); keep = np.isin(use[src], rim); g = lighter(v2, f2, keep, 340, nn[src], error=.5); mine = np.full(len(v2), 4.)
        move = md[:, use[src]].copy()
        if kind == 'gums':
            move[2, :, 1] -= (np.interp(w0[src, 0], (.046, .0577, .0676, .0776, .0878, .0982, .108), (.0160, .0150, .0120, .0093, .0076, .0065, .0062)) + .0035 * np.clip(np.abs(w0[src, 2] + .00045) / .018, 0, 1) ** 2.5) * (what[src] == 2)          # with the jaw down the tongue lies behind the lower teeth as one low hill, and the throat opens behind it
            v2[:, 1] -= .022 * smooth(1.5475, 1.5390, v2[:, 1]) * smooth(.034, .029, v2[:, 0]) * (what[src] == 3)          # the back of the throat goes on downward, or one could look over the tongue into the hollow head. move holds differences, so this place goes along into every face shape
        add(v2, g, uv, nn[src], move, mine)
    v, f, uv, n, m, what, num, across, high = (np.concatenate(x, 1 if i == 4 else 0) for i, x in enumerate(out)); return v.astype(F32), f.astype(np.int32), uv.astype(F32), n.astype(F32), m.astype(F32), dict(what=what.astype(F32), num=num.astype(F32), across=across.astype(F32), high=high.astype(F32), kind=np.array([t['kind'] for t in T]), up=np.array([t['up'] for t in T]), tall=np.array([t['tall'] for t in T]))


def onto(v, f, p, axis):
    """drops places p onto a surface along rays that run toward `axis` points. Returns places, normals"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    M = trimesh.Trimesh(v, f, process=False); d = unit(axis - p); tri, ray, loc = RayMeshIntersector(M).intersects_id(p - d * .03, d, multiple_hits=False, return_locations=True); o = np.argsort(ray); assert len(o) == len(p)
    tri, loc = tri[o], loc[o]; bar = trimesh.triangles.points_to_barycentric(M.triangles[tri], loc); return loc, unit((normals(v.astype(F32), f)[f[tri]] * bar[..., None]).sum(1))


def eye_rings(H):
    """loops of face vertices around her right and left eye, from the inner edge of the lids outwards, each sorted round the eye"""
    f = H.fq[:QF]; e = np.concatenate([np.stack([f[:, i], f[:, (i + 1) % 4]], 1) for i in range(4)]); e = np.sort(e[(e >= 0).all(1)], 1); u, c = np.unique(e, axis=0, return_counts=True); nb = {}
    for a, b in u: nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    out = []
    for side in (1, -1):
        cen = EYE * (1, 1, side); cur = [i for i in np.unique(u[c == 1]) if np.linalg.norm(H.v0[i] - cen) < .03]; seen, rings = set(cur), [cur]
        for _ in range(8): cur = [j for i in cur for j in nb[i] if not (j in seen or seen.add(j))]; rings.append(cur)
        srt = []
        for r in rings: r = np.array(r); q = H.v0[r] - H.v0[rings[4]].mean(0); srt.append(r[np.argsort(np.arctan2(q[:, 1] * 2.2, -q[:, 2] * side))])
        out.append(srt)
    return out


def lid_edges(H):
    """the edge of every lid as a line of places from the inner to the outer corner: right upper, right lower, left upper, left lower"""
    out = []
    for side, R in zip((1, -1), eye_rings(H)):
        p = H.v[R[4]]; z = p[:, 2] * side; inner, outer, n = z.argmin(), z.argmax(), len(p); arcs = []
        for step in (1, -1):
            ix = [inner]
            while ix[-1] != outer: ix.append((ix[-1] + step) % n)
            c = p[ix]; q = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; arcs.append(np.stack([np.interp(np.linspace(0, q[-1], 60), q, c[:, k]) for k in range(3)], 1))
        out += sorted(arcs, key=lambda c: -c[:, 1].mean())
    return out


BROW_UP, BROW_H = (-.0016, -.0017, -.0014, -.0007, -.0004), (.0028, .0041, .0039, .0028, .0010)      # against the bone under it, and half its height


def brow_line(H, side):
    """the middle of an eyebrow as places on the skin, inner end first, and its half height"""
    p = H.v[LM[17:22][::-1] if side > 0 else LM[22:27]]; lift = np.array(BROW_UP) + (.0006 if side < 0 else 0); q = p.copy(); q[:, 1] += lift; q[0, 2] -= side * .0010; q[-1, 2] += side * .0010; q[-1, 1] -= .0012
    return q, np.array(BROW_H)


SCAR = (.60, .14)                                                                      # an old cut runs through the outer part of her left eyebrow


def brows(H, rng, n=210, rise=1.):
    """hairs of both eyebrows. rise 0 keeps them flat on the skin, for painting"""
    from scipy.interpolate import PchipInterpolator
    f, _ = H.tri(np.arange(QF)); lines, widths, sides, roots, up_ = [], [], [], [], []
    for side in (1, -1):
        c, hh = brow_line(H, side); u = np.linspace(0, 1, 5); C, HH = PchipInterpolator(u, c), PchipInterpolator(u, hh); t = rng.random(n * 4); e = np.clip(rng.normal(0, .46, n * 4), -1, 1)
        fade = rng.random(n * 4) < (.10 + .90 * smooth(.0, .22, t)) * (.12 + .88 * smooth(1.0, .68, t)); cut = (side > 0) | (np.abs(t + e * .045 - SCAR[0]) > SCAR[1] * .15) | (rng.random(n * 4) < .04); k = np.where(fade & cut)[0][:n]; t, e = t[k], e[k]; m = len(k); young = smooth(.24, .02, t)          # where a brow begins its hairs are short, fine and lie about like grass, else they stand there like a fence
        at = C(t); at[:, 1] += e * HH(t); at[:, 2] += rng.normal(0, .0010, m) * young; at, nn = onto(H.v[:NF], f, at, at * (0, 1, 1) + (.02, 0, 0))
        lat = unit(C(np.clip(t + .03, 0, 1)) - C(np.clip(t - .03, 0, 1))); upw = unit(np.cross(nn, lat)); upw *= np.sign(upw[:, 1:2])
        a = np.interp(t, [0, .10, .3, .62, 1], [1.36, 1.05, .60, .22, -.02]) - e * np.interp(t, [0, .25, 1], [.40, .55, .42]) + rng.normal(0, .13, m) * (1 + 1.5 * young)      # hairs stand at the nose, lie outwards at the end, lower ones rise and upper ones fall
        d = unit(lat * np.cos(a)[:, None] + upw * np.sin(a)[:, None]); L = np.interp(t, [0, .15, .55, 1], [.0036, .0060, .0062, .0042]) * rng.uniform(.65 - .20 * young, 1.15, m); s = np.linspace(0, 1, 3)[None, :, None]; bend = upw * -(np.sin(a) * .28)[:, None] + lat * .15
        up = rng.uniform(.10, .26, m)[:, None, None] * rise; line = at[:, None] + (d[:, None] * s + bend[:, None] * s ** 2 * .6 + nn[:, None] * (up * (s - s ** 2 * .85))) * L[:, None, None]
        lines.append(line); widths.append(rng.uniform(.00011, .00017, m)); w = rng.uniform(-.5, .5, m)[:, None]; sides.append(unit(np.cross(d, nn)) * np.cos(w) + nn * np.sin(w)); roots.append(at); up_.append(nn)
    return lines, widths, sides, roots, up_


def stencils(H):
    """where the game grows her brows and lashes (src/fighter/shared/hair.js): one patch a brow and one strip an eye, a hair's breadth over the skin. They are never drawn themselves,
    and the hairs follow the face shapes of the skin under them. Returns two lists of (places, faces, directions)"""
    from scipy.interpolate import PchipInterpolator
    f, _ = H.tri(np.arange(QF)); skin = H.v[:NF]; hair, lash = [], []; rows = np.linspace(1, -1, 5); u = np.linspace(0, 1, 5)
    for side in (1, -1):
        c, hh = brow_line(H, side); C, HH = PchipInterpolator(u, c), PchipInterpolator(u, hh); parts = [(0, 1)] if side > 0 else [(0, SCAR[0] - SCAR[1] * .10), (SCAR[0] + SCAR[1] * .10, 1)]; V, F, N, ends = [], [], [], []
        for a, b in parts:
            t = np.linspace(a, b, max(3, round((b - a) * 26))); T, R = np.meshgrid(t, rows, indexing='ij'); lean = np.where(side < 0, R * .045 * np.exp(-((T - SCAR[0]) / .1) ** 2), 0); at = C(np.clip(T - lean, 0, 1).ravel()); at[:, 1] += (R * (HH(T) * .84 + .0005) * smooth(-.05, .17, T)).ravel(); at, nn = onto(skin, f, at, at * (0, 1, 1) + (.02, 0, 0)); g = grid_faces(len(t), len(rows)); w = at + nn * .0012
            flip = (np.cross(w[g[:, 1]] - w[g[:, 0]], w[g[:, 2]] - w[g[:, 0]]) * nn[g[:, 0]]).sum(1) < 0; g[flip] = g[flip][:, ::-1]; o = sum(map(len, V)); V.append(w); N.append(nn); F.append(g + o); ends.append((o + np.arange(2), o + (len(t) - 1) * len(rows) + np.arange(2)))
        if len(parts) > 1:                                                               # the scar parts it for the eye only: under the skin a thread keeps it one piece, and its hairs one direction
            deep = np.concatenate(V)[[ends[0][1][0], ends[1][0][0]]].mean(0) - N[0][-1] * .0062; k = sum(map(len, V)); V.append(deep[None]); N.append(N[0][-1:]); al = np.concatenate(V); g = np.array([(*ends[0][1], k), (*ends[1][0], k)]); out = (np.cross(al[g[:, 1]] - al[g[:, 0]], al[g[:, 2]] - al[g[:, 0]]) * N[0][-1]).sum(1) > 0; g[out] = g[out][:, ::-1]; F.append(g)
        hair.append((np.concatenate(V), np.concatenate(F), np.concatenate(N)))
    for i, curve in list(enumerate(lid_edges(H)))[::2]:                                 # the upper lid only: every strip grows the lashes of both
        cen = EYE * (1, 1, 1 if i < 2 else -1); p = curve[4:-3:3]; out = unit(p - cen); up = 1 if i % 2 == 0 else -1; w = np.stack([p + out * .0004, p + out * .0010 + (0, up * .0022, 0)], 1).reshape(-1, 3); g = grid_faces(len(p), 2); nn = np.repeat(out, 2, 0); flip = (np.cross(w[g[:, 1]] - w[g[:, 0]], w[g[:, 2]] - w[g[:, 0]]) * nn[g[:, 0]]).sum(1) < 0; g[flip] = g[flip][:, ::-1]; lash.append((w, g, nn))
    return hair, lash


def unfold(v, f, n, least=.4e-6):
    """a triangle that lies the wrong way round gets the other diagonal together with its best neighbour"""
    f = f.copy(); side = lambda t: (np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]]) * n[list(t)].sum(0)).sum(); c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in np.nonzero(((c * n[f].sum(1)).sum(1) < 0) & (np.linalg.norm(c, axis=1) > 2 * least))[0]:
        best = None
        for a, b, p in (f[k], np.roll(f[k], -1), np.roll(f[k], -2)):
            for j in np.nonzero((f == a).any(1) & (f == b).any(1))[0]:
                if j == k: continue
                q = f[j][(f[j] != a) & (f[j] != b)][0]; new = (a, q, p), (q, b, p); w = min(side(t) for t in new)
                if w > 0 and (best is None or w > best[0]): best = w, j, new
        if best: f[k], f[best[1]] = best[2]
    return f


def finer(v, f, n, long, *more):
    """cuts edges longer than long (metres, one value a place) in the middle. The new place lies where a round surface with these normals would have it. more: other values of the places, averaged. The last one are numbers of places: a new one takes that of its first neighbour"""
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); one, to = np.unique(e, axis=0, return_inverse=True); a, b = one.T; way = v[b] - v[a]; size = np.linalg.norm(way, axis=1); cut = np.where((size > long[a]) & (size > long[b]))[0]; a, b, way = a[cut], b[cut], way[cut]; dot = lambda p, q: (p * q).sum(1, keepdims=True)
    mid = (v[a] + v[b]) / 2 + (dot(way, n[b]) * n[b] - dot(way, n[a]) * n[a]) / 8; s = n[a] + n[b]; nn = unit(s + 2 * unit(s - 2 * dot(way, s) / np.maximum(dot(way, way), 1e-12) * way)); num = np.full(len(one), -1); num[cut] = len(v) + np.arange(len(cut)); m = num[to.reshape(-1)].reshape(3, -1).T; out = [f[(m < 0).all(1)]]
    for k in range(3):                                                                 # one edge cut makes two triangles, two make three, three make four
        i, x = np.roll(f, -k, 1), np.roll(m, -k, 1); q = (x[:, 0] >= 0) & (x[:, 1] < 0) & (x[:, 2] < 0); out += [np.stack([i[q, 0], x[q, 0], i[q, 2]], 1), np.stack([x[q, 0], i[q, 1], i[q, 2]], 1)]
        q = (x[:, 0] >= 0) & (x[:, 1] >= 0) & (x[:, 2] < 0); out += [np.stack([x[q, 0], i[q, 1], x[q, 1]], 1), np.stack([i[q, 0], x[q, 0], x[q, 1]], 1), np.stack([i[q, 0], x[q, 1], i[q, 2]], 1)]
    q = (m >= 0).all(1); i, x = f[q], m[q]; out += [np.stack([i[:, 0], x[:, 0], x[:, 2]], 1), np.stack([x[:, 0], i[:, 1], x[:, 1]], 1), np.stack([x[:, 2], x[:, 1], i[:, 2]], 1), x]
    return np.concatenate([v, mid]).astype(F32), np.concatenate(out).astype(np.int32), np.concatenate([n, nn]).astype(F32), *(np.concatenate([q, (q[a] + q[b]) / 2]).astype(q.dtype) for q in more[:-1]), np.concatenate([more[-1], more[-1][a]])


# the folds of an ear seen from the side: a line of places in millimetres (forward from the axis of the head, height over 1.57 m), how high it stands out and how wide it is
FOLDS = [(((23.0, 16.2), (19.5, 15.4), (15.0, 15.8), (11.2, 18.8), (8.6, 24.0), (7.8, 29.6), (8.8, 34.6)), 1.0, 2.3), (((8.8, 34.6), (10.6, 38.8), (13.0, 42.4), (15.4, 45.0)), .9, 2.2), (((8.8, 34.6), (12.0, 37.2), (15.6, 39.0), (20.0, 39.6)), .9, 1.6),
         (((12.5, 14.0), (8.9, 17.0), (5.9, 22.2), (4.0, 28.0), (3.4, 33.0), (4.1, 38.2), (6.5, 42.4), (10.0, 45.2)), -1.6, 1.9), (((13.0, 40.0), (16.0, 41.8), (19.4, 42.6)), -1.3, 1.8), (((27.6, 15.6), (27.2, 13.4)), -.8, 1.8)]


def ears(v, f, n, uv, w, dm, src):
    """the scan has the rolled rim of an ear and its bowl, and between them a flat plate. Here the plate gets more places, and then the ridge that forks at the top, the groove behind the rim, the hollow in the fork and a rounder flap in front of the ear hole. v: places in the pack's space"""
    from scipy.interpolate import PchipInterpolator
    from scipy.spatial import cKDTree
    side = lambda p: np.sign(p[:, 2]); flat = lambda p: p[:, :2] * 1000 - (0, 1570); lines = [(cKDTree(PchipInterpolator(np.arange(len(c)), np.array(c, float))(np.linspace(0, len(c) - 1, 80))), high, wide) for c, high, wide in FOLDS]
    for _ in range(2):
        p, q = back(v), unspin(n); near = np.min([t.query(flat(p))[0] for t, _, _ in lines], 0); on = (np.abs(p[:, 2]) > .060) & (near < 5) & (q[:, 2] * side(p) > .05); v, f, n, uv, w, dm, src = finer(v, f, n, np.where(on, .0021, 1.), uv, w, dm, src)
    p, q = back(v), unspin(n); a, s = flat(p), side(p); out = q[:, 2] * s; deep = np.abs(p[:, 2]) * 1000; rise = sum(high * np.exp(-(t.query(a)[0] / wide) ** 2) for t, high, wide in lines) * smooth(58, 62, deep) * (.5 + .5 * smooth(-.15, .25, out)) * np.where(s > 0, 1, .85)
    flap = np.exp(-((a[:, 1] - 24.0) / 4.2) ** 2 - ((a[:, 0] - 27.5) / 3.4) ** 2) * smooth(66, 70, deep); p += np.stack([-.0024 * flap, 0 * rise, rise * s / 1000], 1); moved = smooth(.02, .15, np.abs(rise) + 2.4 * flap)[:, None]; v = place(p).astype(F32)
    _, one, weld = np.unique(np.round(v * 1e6).astype(np.int64), axis=0, return_index=True, return_inverse=True); weld = weld.reshape(-1); return v, f, unit(n * (1 - moved) + normals(v[one], weld[f])[weld] * moved).astype(F32), uv, w, dm, src


def lighter(v, f, keep, goal, *more, error=.02):
    """fewer triangles, using only places that are already there. keep: places that stay"""
    import ctypes as C
    from meshoptimizer import simplifier
    P, z = C.POINTER, C.c_size_t; fn = simplifier.lib.meshopt_simplifyWithAttributes; fn.restype = z; fn.argtypes = [P(C.c_uint), P(C.c_uint), z, P(C.c_float), z, z, P(C.c_float), z, P(C.c_float), z, P(C.c_ubyte), z, C.c_float, C.c_uint, P(C.c_float)]          # the wrapper leaves them out
    out = np.zeros(f.size, np.uint32); at = np.concatenate([x.reshape(len(v), -1) for x in more], 1).astype(F32); n = simplifier.simplify_with_attributes(out, f.reshape(-1).astype(np.uint32), v.astype(F32), at, np.full(at.shape[1], .35, F32), vertex_lock=keep.astype(np.uint8), target_index_count=goal * 3, target_error=error); return out[:n].reshape(-1, 3).astype(np.int32)


if __name__ == '__main__':
    H = Head(); H.v = sculpt(H); md = shapes(H); K = np.array(MK); spin = lambda m: body.turn(m * SIZE).astype(F32); J = join(H, md); N = J['N']; head_only = lambda n: dict(jn=['Head'], w=np.ones((n, 1), F32))
    ut, us = layout(H, J); f = np.concatenate([J['f'], J['strip']]); nn = normals(J['v'].astype(F32), f)
    for c in H.v[LM][[48, 54]]:                                                       # the corners of the mouth look the way the skin 5 to 13 mm outside of them does, or they turn black when it opens
        r = J['v'] - c; d = np.linalg.norm(r, axis=1); q = .7 * np.exp(-(d / .0038) ** 2)[:, None]; nn = unit(nn * (1 - q) + q * unit(nn[(d < .013) & (r[:, 2] * np.sign(c[2]) > .005)].mean(0))).astype(F32)
    pv = place(J['v']); pn = body.turn(nn); near = (1 - smooth(.001, .017, J['d']))[:, None]; pn = unit(pn * (1 - near) + near * unit(np.stack([N.at(J['a'], N.pn[J['order'], k]) for k in range(3)], 1))).astype(F32); pv[J['ring']], pn[J['ring']] = N.pv[J['order']], N.pn[J['order']]          # the ring exactly as the body has it
    use = [N.names.index(k) for k in ('Head', 'neck_01', 'spine_03')] + [k for k in np.nonzero(N.pw.max(0) > 0)[0] if N.names[k] not in ('Head', 'neck_01', 'spine_03')]; w = N.weights(J['a'], J['d'], use); w[J['ring']] = N.pw[J['order']][:, use]
    v, f, uv, src, _ = split(pv.astype(F32), f, np.concatenate([ut, us])); full = np.minimum(src, NH - 1); H.v[:NH] = J['v'][:NH]
    fixed = np.zeros(len(J['v']), bool); fixed[NH:] = True; fixed[self_border(H.v0)] = True
    for R in eye_rings(H):
        for r in R[:7]: fixed[r] = True
    p = J['v']; fixed |= (J['d'] < .02) & (p[:, 1] < 1.53); fixed[:NH] |= np.linalg.norm(p[:NH] - (.120, 1.557, 0), axis=1) < .017
    f = unfold(v, f, pn[src]); deep = np.zeros(len(J['v']), bool); deep[:NF] = H.deep; deep = deep[src][f].all(1); far = np.linalg.norm(p[:, None] - H.rim, axis=2).min(1)[src]; far[np.unique(f[deep])] = 1; more = pn[src], *(J['md'][k][src] * 30 for k in (2, 3, 5)); inner = lighter(v, f[deep], np.isin(np.arange(len(v)), f[~deep]), 90, *more)          # nobody sees the depth of the nose: its triangles go to the rim of the nostrils
    edge = np.where(far < .0021, .0011, 1.); goal = 16900 - len(inner) - 674; f = lighter(v, f[~deep], fixed[src] | (far < .0036) | np.isin(np.arange(len(v)), inner), goal, *more); f = np.concatenate([f, inner]); on = np.unique(f); f = np.searchsorted(on, f).astype(np.int32); src = src[on]
    v, f, n, uv, w, dm, src = finer(v[on], f, pn[src].astype(F32), edge[on], uv[on], w[src], J['md'][:, src].transpose(1, 0, 2), src); full_ = len(f); v, f, n, uv, w, dm, src = ears(v, f, n, uv, w, dm, src); print('head', len(f), 'triangles, the ears took', len(f) - full_, 'more, the depth of the nose', len(inner))
    save('head', v=v, f=f, n=n, uv=uv, mat='skin_head', jn=[N.names[k] for k in use], w=w.astype(F32), mk=K, md=spin(dm.transpose(1, 0, 2)))
    ev, ef, eu, en = eyes(); save('eyes', v=place(ev).astype(F32), f=ef, n=body.turn(en).astype(F32), uv=eu, mat='eyes', **head_only(len(ev)))
    for name, mat, parts in zip(('brows', 'lashes'), ('hair_brow', 'hair_lash'), stencils(H)):
        o = np.cumsum([0] + [len(p[0]) for p in parts]); hv, hf, hn = np.concatenate([p[0] for p in parts]), np.concatenate([p[1] + k for p, k in zip(parts, o)]), np.concatenate([p[2] for p in parts]); save(name, v=place(hv).astype(F32), f=hf.astype(np.int32), n=body.turn(unit(hn)).astype(F32), uv=(hv[:, [2, 1]] * (6, -6) + (.5, 10.35)).clip(0, 1).astype(F32), mat=mat, **head_only(len(hv))); print(name, len(hf), 'triangles')
    tv, tf, tu, tn, tm, inside = mouth(H, md); save('teeth', v=place(tv).astype(F32), f=tf, n=body.turn(tn).astype(F32), uv=tu, mat='teeth', **head_only(len(tv)), mk=K, md=spin(tm))
    np.savez(os.path.join(CACHE, 'head_full.npz'), v=H.v, md=md, src=src, lm=H.v[LM], d=J['d'][src], groove=mouth_line(H.v, H.tri(np.arange(QF))[0]), lids=np.array(lid_edges(H)), **inside); print('eyes and mouth', len(ef) + len(tf), 'triangles')
