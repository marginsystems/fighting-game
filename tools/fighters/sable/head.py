"""Sable's head: her own face mixed from the ICT face model (MIT), then sculpted and grown into the neck of the pack's body.
Writes the pieces head, eyes, teeth and brows with their face shapes. Run `python head.py`, then `python head_skin.py` for the textures.
The work is done in a workshop space (she looks along +x, her right is +z). place() brings it to the pack's space, back() returns."""
import glob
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


HERS = {'10': .47, '30': .30, '12': .36, '04': .14, '35': .07}  # who she is made of
turn = lambda v: np.stack([v[..., 2], v[..., 1], -v[..., 0]], -1)   # ICT looks along +z with her left at +x


class Head:
    def __init__(self):
        D = self.D = ict(); P = people(); w = sum(P[k] * a for k, a in HERS.items()); self.fq, self.ft, self.mat = D['fq'], D['ft'], D['mat']
        v = D['V'] + np.tensordot(w, D['ids'], 1); self.ex = dict(zip(D['ek'], D['ed']))
        v = turn(v); chin = self.chin_y(v); top = v[:NH, 1].max(); s = self.s = (TOP - CHIN) / (top - chin)
        v = v * s; v[:, 1] += TOP - top * s
        ring = v[:NH][np.abs(v[:NH, 1] - 1.49) < .008]; ring = ring[np.abs(ring[:, 2]) < .062]; self.neck = (ring[:, 0].min() + ring[:, 0].max()) / 2
        v[:, 0] += .004 - self.neck; self.v0 = v.astype(np.float64); self.v = self.v0.copy(); self.ex = {k: turn(e) * s for k, e in self.ex.items()}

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


def sculpt(H):
    """from the mixed face to Sable: harder cheekbones and jaw, hollow cheeks, straight brow, tired lids, a nose that was hit once, lips closed"""
    v = H.v; e = H.ex; side = np.sign(v[:NH, 2]); far = np.abs(v[:NH, 2]); v[:NH, 2] -= side * np.maximum(far - .071, 0) * .24 * smooth(.050, .040, v[:NH, 0]) * smooth(1.560, 1.575, v[:NH, 1]) * smooth(1.668, 1.652, v[:NH, 1])          # ears lie closer to the head
    v += e['eyeBlink_R'] * .21 + e['eyeBlink_L'] * .27 + (e['eyeSquint_L'] + e['eyeSquint_R']) * .32 + (e['browDown_L'] * .60 + e['browDown_R'] * .46) + e['mouthPress_L'] * .25 + e['mouthPress_R'] * .15
    d = push(v, (.090, 1.604, .061), .016, (.0019, .0011, .0035), .92)          # cheekbone
    d += push(v, (.090, 1.571, .049), .019, (-.0016, .0, -.0026), 1.05)        # hollow under it
    d += push(v, (.052, 1.553, .060), .018, (-.0002, -.0006, .0004), .9)       # angle of the jaw
    d += push(v, (.082, 1.533, .042), .016, (.0, -.0006, .0012), 1.)           # edge of the jaw
    d += push(v, (.114, 1.521, .010), .010, (.0010, -.0002, .0001), 1.1) + push(v, (.1175, 1.5265, .0), .0145, (.0035, .0, .0))       # firm chin, well forward, no deep fold above it
    d += push(v, (.083, 1.655, .064), .016, (-.0004, .0, -.0016), 1.)          # temple
    d += push(v, (.1285, 1.6135, .0), .0075, (.0002, .0, .0004))               # bridge of the nose, broken once and set well
    d += push(v, (.139, 1.598, .0), .012, (.0, .0002, .0009))                  # its tip went to her right
    d += push(v, (.100, 1.6085, .034), .009, (.0009, -.0002, .0), .9)          # bags
    d += push(v, (.111, 1.585, .031), .010, (-.0014, .0, -.0008), .9)          # fold from nose to mouth
    d += push(v, (.122, 1.5835, .0125), .008, (.0, .0, -.0015), .85)           # slimmer wings of the nose
    d += push(v, (.107, 1.562, .036), .009, (.0008, .0, .0008), 1.)            # skin beside the fold stands out a little
    d += push(v, (.128, 1.565, .0), .012, (.0002, .0, -.0006))                 # the mouth sits a hair off the middle
    d += push(v, (.1255, 1.5645, .009), .008, (.0009, .0005, .0), 1.) + push(v, (.1235, 1.5475, .008), .009, (.0011, -.0003, .0), 1.)      # fuller lips
    d += push(v, (.1290, 1.5672, .007), .0062, (.0005, .0008, .0), 1.) + push(v, (.1260, 1.5462, .008), .0070, (.0007, -.0008, .0), 1.)
    face = smooth(.030, .062, v[:, 0] + (v[:, 1] - 1.60) * .1)[:, None]; v += d * face; v[:NF] += slim(v[:NF]) + orbit(v[:NF]) + under_lip(v[:NF]); v[:NH] += cords(v[:NH]); v += close_mouth(v, e['jawOpen']); return hug(H, v)


def slim(v):
    """narrow tip and wings of the nose, a straight bridge, a chin and jaw that run together more"""
    x, y, z = v.T; out = np.zeros_like(v); mid = .0008; nose = smooth(.112, .124, x) * smooth(1.576, 1.583, y) * (1 - smooth(1.606, 1.620, y)) * smooth(.025, .018, np.abs(z)); out[:, 2] -= (z - mid) * nose * (.065 + .085 * smooth(.126, .139, x))
    out[:, 0] += np.interp(y, [1.590, 1.5945, 1.598, 1.601, 1.604, 1.608, 1.613], [0, .0003, -.0003, -.0010, -.0009, -.0004, 0]) * np.exp(-(z / .0068) ** 2) * smooth(.118, .128, x); out[:, 2] -= z * .055 * smooth(1.558, 1.534, y) * smooth(.055, .085, x); return out


def under_lip(v):
    """a shallow fold between lower lip and chin: a deep one throws a shadow that reads as a beard"""
    x, y, z = v.T; out = np.zeros_like(v); wide = np.exp(-(z / .0175) ** 4); rise = .0036 * np.exp(-((y - 1.5400) / np.where(y > 1.5400, .0040, .0052)) ** 2); out[:, 0] = rise * wide * smooth(.098, .106, x); return out


def orbit(v):
    """the bone over the eyes a little finer and more flesh between brow and lid, so that the sockets are not two dark holes"""
    x, y, z = v.T; a = np.abs(z); g = lambda c, w, r, h: np.exp(-((a - c) / w) ** 2 - ((y - r) / h) ** 2); out = np.zeros_like(v)
    fill = .0030 * g(.0310, .0095, 1.6318, .0046) + .0012 * g(.0430, .0060, 1.6310, .0050); nook = .0044 * g(.0150, .0068, 1.6282, .0062) * smooth(1.6205, 1.6265, y) * smooth(.0085, .0125, a); under = .0008 * g(.0350, .0100, 1.6070, .0042)
    out[:, 0] = (fill * smooth(1.6258, 1.6306, y) + nook + under - .0020 * g(.0270, .0170, 1.6430, .0078)) * smooth(.094, .101, x); return out


def cords(v):
    """the two long muscles from behind the ears to the breastbone, the hollow beside them, and a hint of the throat"""
    x = v[:, 0] - (.0085 + (v[:, 1] - 1.503) * .30); y, z = v[:, 1], v[:, 2]; r = np.hypot(x, z); a = np.arctan2(np.abs(z), x); mid = np.interp(y, [1.495, 1.520, 1.548, 1.582], [.40, .72, 1.18, 1.78]); s = (a - mid) * r; end = smooth(1.499, 1.516, y) * smooth(1.592, 1.566, y) * smooth(-.010, .004, x + (y - 1.50) * .25)
    up = np.exp(-(s / .0078) ** 2) * .0020 - np.exp(-((s + .0145) / .0070) ** 2) * .0014 - np.exp(-((s - .0150) / .0090) ** 2) * .0010; up = up * end * np.where(z > 0, 1., .88); throat = np.exp(-(z / .0085) ** 2) * np.exp(-((y - 1.513) / .009) ** 2) * (x > 0) * .0011
    out = np.stack([x, 0 * x, z], 1) / np.maximum(r, 1e-6)[:, None]; return out * (up + throat)[:, None]


def hug(H, v):
    """the edges of the lids touch the eyeball"""
    for side, R in zip((1, -1), eye_rings(H)):
        c = EYE * (1, 1, side)
        for k, w in enumerate((1., .96, .85, .62, .36, .18, .08)):
            r = v[R[k]] - c; d = np.linalg.norm(r, axis=1); want = ball(np.arccos(np.clip(r[:, 0] / d, -1, 1))) + (-.0004, .00005, .00035, .00075, .00125, .0014, .0014)[k]; v[R[k]] += r / d[:, None] * ((want - d) * w * np.where(d > want, 1, 1 / w))[:, None]
    return v


class Neck:
    """the pack's neck ring, seen from the workshop, and how the head grows out of it"""
    CUT = .0115                                                                         # from here on the head's own mesh begins
    def __init__(self, H):
        r = body.neck_ring(); self.names = body.body()['names']; self.pv, self.pn, self.pw = r['v'], r['n'], r['w']; self.v, self.n = back(r['v']), unspin(r['n']); self.mid = self.v.mean(0)
        import trimesh
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        self.f, _ = H.tri(np.arange(QH)); self.skin = H.v[:NH].copy(); self.R = RayMeshIntersector(trimesh.Trimesh(self.skin, self.f, process=False)); self.bar = trimesh.triangles.points_to_barycentric
        a, r_, _ = self.polar(self.v); self.order = np.argsort(a); self.a = a[self.order]; self.r = r_[self.order]; self.y = self.v[self.order, 1]; 
        r0, r1 = (self.hit(self.a, self.y + h)[0] for h in (.001, .007)); soft = lambda q: np.convolve(np.r_[q[-4:], q, q[:4]], np.hanning(11)[1:-1] / np.hanning(11).sum(), 'valid')
        self.r0 = soft(r0 - (r1 - r0) / 6); self.lean0 = soft((r1 - r0) / .006)
        B = body.fine(1); own, self.R = self.R, RayMeshIntersector(trimesh.Trimesh(back(B['v']), B['tri'], process=False)); self.lean = soft((self.r - self.hit(self.a, self.y - .005)[0]) / .005); self.R = own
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
    out[0], out[1] = e['eyeBlink_L'] * .84 + e['eyeSquint_L'] * .3, e['eyeBlink_R'] * .90 + e['eyeSquint_R'] * .3
    out[2] = e['jawOpen']
    out[3] = both('mouthSmile') * .85 + both('cheekSquint') * .6 + both('mouthDimple') * .2
    out[4] = both('noseSneer') + both('mouthUpperUp') * .75 + both('browDown') * .35 + both('cheekSquint') * .4
    out[5] = both('browInnerUp') + both('browOuterUp') * .8
    out[6] = both('browDown') + both('noseSneer') * .15
    out[7] = both('cheekPuff')
    out[8] = both('mouthStretch') + both('mouthLowerDown') * .7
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
    for side in (1, -1):                                                              # the pink flesh in the inner corner, its colour sits in a corner of the picture
        a, phi = np.meshgrid(np.linspace(0, np.pi / 2, 4), np.arange(9) / 8 * 2 * np.pi, indexing='ij'); c = CORNER * (1, 1, side); r = np.array([.0030, .0021, .0030])
        q = np.stack([np.cos(a), np.sin(a) * np.sin(phi), -np.sin(a) * np.cos(phi)], -1); p = c + q * r; p[..., 0] -= np.maximum(p[..., 2] * side - c[2] * side, 0) * .45; f = grid_faces(4, 9); w = p.reshape(-1, 3); g = np.cross(w[f[:, 1]] - w[f[:, 0]], w[f[:, 2]] - w[f[:, 0]]); ok = np.linalg.norm(g, axis=1) > 1e-13; f, g = f[ok], g[ok]
        flip = (g * (w[f].mean(1) - c)).sum(1) < 0; f[flip] = f[flip][:, ::-1]; F.append(f + sum(map(len, V))); V.append(w); N.append(unit(q / r).reshape(-1, 3)); s = a / (np.pi / 2) * .034; U.append(np.stack([(.02 if side > 0 else .98) + s * np.cos(phi) * .5, .04 - s * np.sin(phi)], -1).reshape(-1, 2))
    return [np.concatenate(x).astype(t) for x, t in ((V, F32), (F, np.int32), (U, F32), (N, F32))]


CORNER = np.array([.1010, 1.6194, .0187])


def mouth(H, md):
    """teeth, gums, palate, tongue, throat and the inside of cheeks and lips, one closed bag that starts exactly at the rim of the lips.
    Returns v, f, uv, normals, moves, and per place what it is: kind (0 tooth, 1 gum, 2 tongue, 3 throat, 4 cheek) and how near to the tip of its tooth (0 at the gum, 1 at the tip)"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    from scipy.spatial import cKDTree
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    def parts(k, n): return connected_components(coo_matrix((np.ones(len(k) * 2), (np.r_[k[:, 0], k[:, 1]], np.r_[k[:, 1], k[:, 2]])), (n, n)), False)[1]
    out = [[] for _ in range(7)]; off = 0; U = H.D['uv']; rim = self_border(H.v0)
    for kind, (a, b), (tile, lo, size) in (('teeth', (17006, 21496), ((3, 0), (0, 0), (1, 1))), ('gums', (14034, 17006), ((2, 0), (0, 0), (1, 1))), ('socket', (11144, 13226), ((1, 0), (.016, .704), (.229, .279)))):
        f, t = H.tri(np.arange(a, b)); use, f = np.unique(f, return_inverse=True); f = f.reshape(-1, 3).astype(np.int32); v = H.v[use].copy(); nn = normals(v.astype(F32), f); q = (U[t] - tile - lo) / size; q = np.stack([q[..., 0], 1 - q[..., 1]], -1).clip(.002, .998) * .496 + .002 + np.array({'teeth': (0, 0), 'gums': (.5, 0), 'socket': (0, .5)}[kind])
        isle = parts(np.unique(t, return_inverse=True)[1].reshape(-1, 3), len(np.unique(t))); who = isle[np.searchsorted(np.unique(t), t[:, 0])]; lab = parts(f, len(v)); v2, f2, uv, src, _ = split(v, f, q); keep = np.isin(use[src], rim)
        if kind == 'teeth':
            deg = np.abs(np.degrees(np.arctan2(v[:, 2], v[:, 0] - .068))); at = np.array([deg[lab == k].mean() for k in range(lab.max() + 1)])[lab][src]; zone = np.digitize(at[f2[:, 0]], [48, 72])
            lo_, hi_ = (np.array([fn(v[lab == k, 1]) for k in range(lab.max() + 1)]) for fn in (np.min, np.max)); up = (lo_ + hi_) / 2 > 1.5595; h = (v[:, 1] - lo_[lab]) / (hi_ - lo_)[lab]; tip = np.where(up[lab], 1 - h, h); what = np.zeros(len(v)); ahead = unit(np.stack([v[:, 0] - .068, 0 * h, v[:, 2]], 1))
            # long roots hide under the gums: they are cut away. low: where the visible part of a tooth begins in its middle, 0 at the end of the root, 1 at the tip
            _, ray, loc = RayMeshIntersector(trimesh.Trimesh(H.v, H.tri(np.arange(14034, 17006))[0], process=False)).intersects_id(v + ahead * 2e-5, ahead, multiple_hits=False, return_locations=True); under = np.zeros(len(v), bool); under[ray] = np.linalg.norm(loc - v[ray], axis=1) < .012
            mid = np.array([v[lab == k].mean(0) for k in range(lab.max() + 1)])[lab]; across = unit(np.stack([-mid[:, 2], 0 * h, mid[:, 0] - .068], 1)); s = np.abs(((v - mid) * across).sum(1)); s /= np.array([s[lab == k].max() for k in range(lab.max() + 1)])[lab]; facing = (nn * ahead).sum(1)
            low = np.array([np.max(tip[under & (facing > .3) & (s < .45) & (lab == k)], initial=0) for k in range(lab.max() + 1)])[lab]; shown = tip > low - .06; f2, zone = (q[shown[src][f2].any(1)] for q in (f2, zone)); q = v[f[(up[lab] & (deg < 46) & (tip > low - .02))[f].any(1)]]; crown = np.concatenate([q.reshape(-1, 3), q.mean(1), (q + np.roll(q, 1, 1)).reshape(-1, 3) / 2])
            keep |= (up[lab] & (deg < 44) & shown & (tip < low + .15) & (facing > -.1))[src]; zone[(zone == 0) & ~up[lab][src][f2[:, 0]]] = 3; g = np.concatenate([lighter(v2, f2[zone == k], keep, c, nn[src], error=.5) for k, c in enumerate((620, 380, 100, 480))]);
            wide = ((v - mid) * across).sum(1, keepdims=True) * across * .085; v2 += (wide - ahead * (.0003 * (tip < low - .01))[:, None])[src]; v2[:, 0] -= .0008                      # behind the lips, and what is left of the roots behind the gums
            q = (.65 * smooth(42, 54, deg))[:, None]; mid = np.array([v[shown & (lab == k)].mean(0) for k in range(lab.max() + 1)])[lab]; nn = unit(nn * (1 - q) + q * unit(v - mid)).astype(F32); tip = np.clip((tip - low) / (1 - low), 0, 1)          # back teeth are lit like round stones, few triangles would glitter
        elif kind == 'gums':
            tip = np.zeros(len(v)); name = np.full(who.max() + 1, 1.)
            for k in range(who.max() + 1):
                p = v[f[who == k]].reshape(-1, 3)
                if len(p) and np.abs(p[:, 2]).max() < .022 and p[:, 1].max() < 1.565 and p[:, 0].max() > .1: name[k] = 2.
                elif len(p) and p[:, 0].min() < .0505: name[k] = 3.
            what = np.zeros(len(v)); what[f.reshape(-1)] = np.repeat(name[who], 3); group = ((v2[f2][:, :, 0].min(1) > .0935) & (name[who] == 1)) * (1 + (v2[f2][:, :, 1].mean(1) > 1.5595))          # 1 the lower front, 2 the upper front
            for k in (1, 2): keep[np.intersect1d(f2[group == k], f2[group != k])] = True
            keep |= ((cKDTree(crown).query(v)[0] < .0018) & (v[:, 1] > 1.5595) & ((nn * unit(np.stack([v[:, 0] - .068, 0 * v[:, 0], v[:, 2]], 1))).sum(1) > -.2))[src]          # the gum line of the upper front teeth stays as it is
            g = np.concatenate([lighter(v2, f2[group == m], keep, c, nn[src] * k, error=.5) for m, c, k in ((2, 520, 4.), (1, 420, 4.), (0, 680, 1.5))]); v2[:, 0] -= .0008
        else: g = lighter(v2, f2, keep, 340, nn[src], error=.5); tip = np.zeros(len(v)); what = np.full(len(v), 4.)
        on = np.unique(g); g = np.searchsorted(on, g); w = src[on]
        for box, x in zip(out, (v2[on], g + off, uv[on], nn[w], md[:, use[w]], what[w], tip[w])): box.append(x)
        off += len(on)
    v, f, uv, n, m, what, tip = (np.concatenate(x, 1 if i == 4 else 0) for i, x in enumerate(out)); return v.astype(F32), f.astype(np.int32), uv.astype(F32), n.astype(F32), m.astype(F32), what.astype(F32), tip.astype(F32)


def onto(v, f, p, axis):
    """drops places p onto a surface along rays that run toward `axis` points. Returns places, normals"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    M = trimesh.Trimesh(v, f, process=False); d = unit(axis - p); tri, ray, loc = RayMeshIntersector(M).intersects_id(p - d * .03, d, multiple_hits=False, return_locations=True); o = np.argsort(ray); assert len(o) == len(p)
    tri, loc = tri[o], loc[o]; bar = trimesh.triangles.points_to_barycentric(M.triangles[tri], loc); return loc, unit((normals(v.astype(F32), f)[f[tri]] * bar[..., None]).sum(1))


class Follow:
    """hairs that stand on moving skin: every hair moves with the skin at its root and turns with the patch around it"""
    def __init__(self, H, md, k=14):
        from scipy.spatial import cKDTree
        self.v, self.md, self.k, self.tree = H.v[:NF], md[:, :NF], k, cKDTree(H.v[:NF])
    def __call__(self, root, p):
        """root (h, 3), p (h, s, 3) -> (morphs, h, s, 3) moves"""
        far, ix = self.tree.query(root, self.k); a = self.v[ix]; ca = a.mean(1, keepdims=True); out = []; w = 1 / (far[:, :4] ** 2 + 1e-7); w /= w.sum(1, keepdims=True)
        for d in self.md:
            b = a + d[ix]; cb = b.mean(1, keepdims=True); u, _, vt = np.linalg.svd(np.einsum('hki,hkj->hij', a - ca, b - cb)); s = np.sign(np.linalg.det(np.einsum('hij,hjk->hik', u, vt)))
            u[:, :, 2] *= s[:, None]; R = np.einsum('hij,hjk->hik', u, vt); out.append(np.einsum('hsi,hij->hsj', p - root[:, None], R) + root[:, None] + np.einsum('hk,hkc->hc', w, d[ix[:, :4]])[:, None] - p)
        return np.stack(out)


def strips(line, width, side):
    """flat tapered hairs. line (h, s, 3), width (h,), side (h, 3): direction of the width. Returns v (h, 2s-1, 3), faces, uv"""
    h, s = line.shape[:2]; t = np.linspace(0, 1, s); w = width[:, None] * (1 - t[:-1] ** 1.6 * .75)[None]; along = unit(np.gradient(line, axis=1)); sd = unit(side[:, None] - along * (side[:, None] * along).sum(-1, keepdims=True))
    a, b = line[:, :-1] - sd[:, :-1] * w[..., None] / 2, line[:, :-1] + sd[:, :-1] * w[..., None] / 2
    v = np.concatenate([np.stack([a, b], 2).reshape(h, -1, 3), line[:, -1:]], 1); n = 2 * (s - 1); f = []
    for i in range(s - 2): k = 2 * i; f += [[k, k + 1, k + 2], [k + 1, k + 3, k + 2]]
    f.append([n - 2, n - 1, n]); f = np.array(f)[None] + np.arange(h)[:, None, None] * (n + 1); u = np.concatenate([np.stack([np.tile([0, 1], s - 1), np.repeat(t[:-1], 2)], 1), [[.5, 1]]]); nn = np.cross(sd, along); nv = np.concatenate([np.repeat(nn[:, :-1], 2, 1), nn[:, -1:]], 1)
    return v, f.reshape(-1, 3), np.tile(u, (h, 1)), nv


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


def lashes(H, rng):
    """curved lashes, short at the nose, up to 8 mm at the outer corner, in loose bundles; fine short ones below"""
    lines, widths, sides, roots = [], [], [], []
    for i, curve in enumerate(lid_edges(H)):
        side, up = (1 if i < 2 else -1), (1 if i % 2 == 0 else -1); cen = EYE * (1, 1, side); n = 118 if up > 0 else 52; u = np.linspace(0, 1, 60); at_ = lambda t: np.stack([np.interp(np.clip(t, 0, 1), u, curve[:, k]) for k in range(3)], 1)
        t = (np.arange(n) + rng.uniform(-.45, .45, n)) / n * (.93 if up > 0 else .80) + (.06 if up > 0 else .17); b = np.floor(t * 34 + .35 * np.sin(t * 47)); mid = np.array([t[b == c].mean() for c in b]); lean = np.array([np.sin(c * 12.9) for c in b]) * .10; t = np.clip(t + (mid - t) * .40, .05, .995); at = at_(t); tan = unit(at_(t + .02) - at_(t - .02)); out = unit(at - cen)
        fan = (t - .40) * (1.05 if up > 0 else .8); s = np.linspace(0, 1, 4 if up > 0 else 3)[None, :, None]
        if up > 0: L = (.0042 + .0044 * smooth(.02, .80, t) * (1 - .18 * smooth(.92, 1., t))) * rng.uniform(.70, 1.0, n); d0 = unit(out + np.array([.25, -.22, 0]) + tan * (fan + lean)[:, None]); d1 = unit(out * .50 + np.array([.10, 1.10, 0]) + tan * (fan * 1.3 + lean * 1.5)[:, None])
        else: L = (.0014 + .0017 * smooth(.2, .8, t)) * rng.uniform(.35, 1.1, n); d0 = unit(out + np.array([.25, -.35, 0]) + tan * (fan + lean)[:, None]); d1 = unit(out * .55 + np.array([.10, -.95, 0]) + tan * (fan * 1.25 + lean * .8)[:, None])
        at = at - out * .0002; lines.append((at[:, None] + (d0[:, None] * (s - s ** 2 * .5) + d1[:, None] * s ** 2 * .55) * L[:, None, None], up)); widths.append(rng.uniform(.00013, .00022, n) * (1 if up > 0 else .42)); a = rng.uniform(-.9, .9, n)[:, None]; sides.append(tan * np.cos(a) + out * np.sin(a)); roots.append(at)
    return lines, widths, sides, roots


BROW_UP, BROW_H = (-.0016, -.0017, -.0014, -.0007, -.0004), (.0023, .0033, .0032, .0023, .0008)      # against the bone under it, and half its height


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
        fade = rng.random(n * 4) < (.10 + .90 * smooth(.0, .22, t)) * (.12 + .88 * smooth(1.0, .68, t)); cut = (side > 0) | (np.abs(t + e * .045 - SCAR[0]) > SCAR[1] * .28) | (rng.random(n * 4) < .04); k = np.where(fade & cut)[0][:n]; t, e = t[k], e[k]; m = len(k)
        at = C(t); at[:, 1] += e * HH(t); at, nn = onto(H.v[:NF], f, at, at * (0, 1, 1) + (.02, 0, 0))
        lat = unit(C(np.clip(t + .03, 0, 1)) - C(np.clip(t - .03, 0, 1))); upw = unit(np.cross(nn, lat)); upw *= np.sign(upw[:, 1:2])
        a = np.interp(t, [0, .10, .3, .62, 1], [1.36, 1.05, .60, .22, -.02]) - e * np.interp(t, [0, .25, 1], [.15, .55, .42]) + rng.normal(0, .13, m)      # hairs stand at the nose, lie outwards at the end, lower ones rise and upper ones fall
        d = unit(lat * np.cos(a)[:, None] + upw * np.sin(a)[:, None]); L = np.interp(t, [0, .15, .55, 1], [.0040, .0060, .0062, .0042]) * rng.uniform(.65, 1.15, m); s = np.linspace(0, 1, 3)[None, :, None]; bend = upw * -(np.sin(a) * .28)[:, None] + lat * .15
        up = rng.uniform(.10, .26, m)[:, None, None] * rise; line = at[:, None] + (d[:, None] * s + bend[:, None] * s ** 2 * .6 + nn[:, None] * (up * (s - s ** 2 * .85))) * L[:, None, None]
        lines.append(line); widths.append(rng.uniform(.00011, .00017, m)); w = rng.uniform(-.5, .5, m)[:, None]; sides.append(unit(np.cross(d, nn)) * np.cos(w) + nn * np.sin(w)); roots.append(at); up_.append(nn)
    return lines, widths, sides, roots, up_


def fall(line, move, cen):
    """the upper lashes on a closed eye: from the lowered lid forward and down, the tips a little up again"""
    root = line[:, 0] + move[:, 0]; way = line[:, -1] - line[:, 0]; L = np.linalg.norm(way, axis=1); o = unit((root - cen) * (1, 0, 1)); tan = np.stack([-o[:, 2], 0 * L, o[:, 0]], 1); lean = ((way * tan).sum(1) / L)[:, None] * tan; s = np.linspace(0, 1, line.shape[1])[None, :, None]
    a, b = unit(o * .82 + (0, -.58, 0) + lean * .8), unit(o * .80 + (0, -.10, 0) + lean * 1.2); return root[:, None] + (a[:, None] * (s - s ** 2 * .5) + b[:, None] * s ** 2 * .55) * L[:, None, None]


def hairs(H, md):
    rng = np.random.default_rng(11); fo = Follow(H, md); V, F, U, N, D, off = [], [], [], [], [], 0
    a, b = lashes(H, rng), brows(H, rng); groups = [(l, w, s, r, None) for (l, _), w, s, r in zip(*a)] + list(zip(*b))
    for g, (line, w, sd, root, skin) in enumerate(groups):
        v, f, u, n = strips(line, w, sd); n = n if skin is None else unit(np.repeat(skin[:, None], n.shape[1], 1) + n * np.sign((n * skin[:, None]).sum(-1, keepdims=True)) * .25); m = fo(root, line); s = line.shape[1]
        if g in (0, 2): m[1 if g == 0 else 0] = fall(line, m[1 if g == 0 else 0], EYE * (1, 1, 1 - g)) - line
        mv = np.concatenate([np.repeat(m[:, :, :-1], 2, 2), m[:, :, -1:]], 2)
        V.append(v.reshape(-1, 3)); F.append(f + off); U.append(u); N.append(n.reshape(-1, 3)); D.append(mv.reshape(len(MK), -1, 3)); off += len(V[-1])
    return np.concatenate(V).astype(F32), np.concatenate(F).astype(np.int32), np.concatenate(U).astype(F32), np.concatenate(N).astype(F32), np.concatenate(D, 1).astype(F32)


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


def lighter(v, f, keep, goal, *more, error=.02):
    """fewer triangles, using only places that are already there. keep: places that stay"""
    import ctypes as C
    from meshoptimizer import simplifier
    P, z = C.POINTER, C.c_size_t; fn = simplifier.lib.meshopt_simplifyWithAttributes; fn.restype = z; fn.argtypes = [P(C.c_uint), P(C.c_uint), z, P(C.c_float), z, z, P(C.c_float), z, P(C.c_float), z, P(C.c_ubyte), z, C.c_float, C.c_uint, P(C.c_float)]          # the wrapper leaves them out
    out = np.zeros(f.size, np.uint32); at = np.concatenate([x.reshape(len(v), -1) for x in more], 1).astype(F32); n = simplifier.simplify_with_attributes(out, f.reshape(-1).astype(np.uint32), v.astype(F32), at, np.full(at.shape[1], .35, F32), vertex_lock=keep.astype(np.uint8), target_index_count=goal * 3, target_error=error); return out[:n].reshape(-1, 3).astype(np.int32)


if __name__ == '__main__':
    H = Head(); H.v = sculpt(H); md = shapes(H); K = np.array(MK); spin = lambda m: body.turn(m * SIZE).astype(F32); J = join(H, md); N = J['N']; head_only = lambda n: dict(jn=['Head'], w=np.ones((n, 1), F32))
    ut, us = layout(H, J); f = np.concatenate([J['f'], J['strip']]); nn = normals(J['v'].astype(F32), f)
    for c in H.v[LM][[48, 54]]: q = .7 * np.exp(-(np.linalg.norm(J['v'] - c, axis=1) / .0038) ** 2)[:, None]; nn = unit(nn * (1 - q) + q * np.array([1., 0, 0])).astype(F32)          # the corners of the mouth look forward, or they turn black when it opens
    pv = place(J['v']); pn = body.turn(nn); near = (1 - smooth(.001, .017, J['d']))[:, None]; pn = unit(pn * (1 - near) + near * unit(np.stack([N.at(J['a'], N.pn[J['order'], k]) for k in range(3)], 1))).astype(F32); pv[J['ring']], pn[J['ring']] = N.pv[J['order']], N.pn[J['order']]          # the ring exactly as the body has it
    use = [N.names.index(k) for k in ('Head', 'neck_01', 'spine_03')] + [k for k in np.nonzero(N.pw.max(0) > 0)[0] if N.names[k] not in ('Head', 'neck_01', 'spine_03')]; w = N.weights(J['a'], J['d'], use); w[J['ring']] = N.pw[J['order']][:, use]
    v, f, uv, src, _ = split(pv.astype(F32), f, np.concatenate([ut, us])); full = np.minimum(src, NH - 1); H.v[:NH] = J['v'][:NH]
    fixed = np.zeros(len(J['v']), bool); fixed[NH:] = True; fixed[self_border(H.v0)] = True
    for R in eye_rings(H):
        for r in R[:7]: fixed[r] = True
    p = J['v']; fixed |= (J['d'] < .02) & (p[:, 1] < 1.53); fixed[:NH] |= np.linalg.norm(p[:NH] - (.120, 1.557, 0), axis=1) < .017
    f = lighter(v, unfold(v, f, pn[src]), fixed[src], 16900, pn[src], J['md'][2][src] * 30, J['md'][3][src] * 30, J['md'][5][src] * 30); on = np.unique(f); f = np.searchsorted(on, f).astype(np.int32); v, uv, src = v[on], uv[on], src[on]
    save('head', v=v, f=f, n=pn[src].astype(F32), uv=uv, mat='skin_head', jn=[N.names[k] for k in use], w=w[src].astype(F32), mk=K, md=spin(J['md'][:, src]))
    ev, ef, eu, en = eyes(); save('eyes', v=place(ev).astype(F32), f=ef, n=body.turn(en).astype(F32), uv=eu, mat='eyes', **head_only(len(ev)))
    hv, hf, hu, hn, hd = hairs(H, md); save('brows', v=place(hv).astype(F32), f=hf, n=body.turn(hn).astype(F32), uv=hu, mat='hair_brows', **head_only(len(hv)), mk=K, md=spin(hd))
    tv, tf, tu, tn, tm, what, tip = mouth(H, md); save('teeth', v=place(tv).astype(F32), f=tf, n=body.turn(tn).astype(F32), uv=tu, mat='teeth', **head_only(len(tv)), mk=K, md=spin(tm))
    np.savez(os.path.join(CACHE, 'head_full.npz'), v=H.v, md=md, src=src, lm=H.v[LM], d=J['d'][src], groove=mouth_line(H.v, H.tri(np.arange(QF))[0]), lids=np.array(lid_edges(H)), what=what, tip=tip); print('small pieces together', len(ef) + len(hf) + len(tf), 'triangles')
