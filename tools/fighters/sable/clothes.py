"""Builds Sable's fight kit on the pack body: python clothes.py [top leggings wraps gloves blades]
Every piece is cut out of the body's own surface, lifted by the thickness of the cloth and carries the body's own weights, so nothing can cut through when she moves."""
import os, sys, time
import numpy as np
from scipy.sparse.csgraph import connected_components
import scipy.sparse as sp
import common as C
from clothes_base import Body, Sheet, Limb, unit, clip, rims, hits, smooth_mesh, outline, inside, flatten, stretch, band, even, cKDTree, TAU
from clothes_finish import finish, welded, edge, trace, stitches, flatlock, creases, folds, pucker, vents
from clothes_scans import Scan, fetch

lin = lambda r, g, b: C.linear(np.array([r, g, b]) / 255.)
s_ = C.smooth
BLACK, PETROL, GREY, DUST = lin(38, 38, 39), lin(25, 62, 68), lin(96, 100, 103), lin(120, 112, 101)
_scan, _b = {}, None
def scan(n):
    if n not in _scan: _scan[n] = Scan(n)
    return _scan[n]
def body():
    global _b
    if _b is None: _b = Body()
    return _b
def mix(a, b, t): t = np.clip(t, 0, 1)[..., None]; return a * (1 - t) + b * t
def bell(x, w): return np.exp(-(x / w) ** 2)


def move(X, f, s, hold, amount=.40):
    """points that almost lie on the line s = 0 slide onto it (with everything they carry), so that a cut leaves no splinters"""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); a, b = e.T; k = ((s[a] > 0) != (s[b] > 0)) & ~hold[a]; a, b = a[k], b[k]
    if len(a) == 0: return X, s
    t = s[a] / (s[a] - s[b]); o = np.argsort(t); a, b, t = a[o], b[o], t[o]; _, k = np.unique(a, return_index=True); a, b, t = a[k], b[k], t[k]; k = t < amount; a, b, t = a[k], b[k], t[k][:, None]; X = [x.copy() for x in X]; Y = [x[b].copy() for x in X]; s = s.copy(); s[a] = 0
    for x, y in zip(X, Y): x[a] += (y - x[a]) * t
    return X, s


def sew(sheet, shape, lift, cuts, start, zoom=None, lip={}, level=1, extra=None, tidy=0, only=None, hem=None):
    """Cuts a garment out of the body surface. shape(p) > 0 is inside, lift(p, s) is its height over the skin, cuts = [(g(p), name if > 0, name if < 0)] are the seams between panels, start(p, name) is a rough flat layout"""
    l = body().lv[level]; p, f = l['c'], l['f']; s = shape(p); k = (s[f] > -.05).any(1) if only is None else (s[f] > -.05).any(1) & only(p[f].mean(1)); u, f = np.unique(f[k], return_inverse=True); f = f.reshape(-1, 3); s = s[u]; d = ((p[u] - l['v'][u]) * l['n'][u]).sum(1); q = p[u] + l['n'][u] * (np.maximum(.0004 - d, 0) * (1 - s_(.013, .026, s)))[:, None]; X = [q, l['cn'][u], l['w'][u]]; X, s = move(X, f, s, np.zeros(len(u), bool)); p, f, (n, w, s) = clip(X[0], f, s, [X[1], X[2], s[:, None]]); s = np.where(np.abs(s[:, 0]) < 1e-6, 0, s[:, 0]); open_ = s == 0
    for g, _, _ in cuts: (p, n, w, q), _ = move([p, n, w, s[:, None]], f, g(p), open_); s = q[:, 0]
    if tidy: p = smooth_mesh(p, f, tidy, .4, open_)
    n = unit(n); h = lift(p, s); P = p + n * h[:, None]; N = C.normals(P, f).astype(float); parts = [('', p, f, [P, N, w, s[:, None]] + ([extra(p)] if extra else []))]; lines = []
    for g, a, b in cuts:
        new = []
        for name, p_, f_, A in parts:
            v = g(p_); v = np.where(np.abs(v) < 2e-6, 0, v)
            for sign, tag in ((1, a), (-1, b)):
                if not (sign * v[f_] > 1e-6).any(): continue
                vv = sign * v; keep = ~((vv[f_] <= 1e-6).all(1)); q, h_, B = clip(p_, f_[keep], np.where(vv == 0, 1e-7, vv), A)
                if len(h_): new.append((name + tag, q, h_, B))
        parts = new
    pts = []
    for name, p_, f_, A in parts:
        e = np.concatenate([f_[:, [0, 1]], f_[:, [1, 2]]]); c, lab = connected_components(sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(p_),) * 2), False)
        for i in range(c):
            k = lab[f_[:, 0]] == i
            if k.sum() < 4: continue
            u, g = np.unique(f_[k], return_inverse=True); g = g.reshape(-1, 3); q = p_[u]; P, N, w, s = (a[u] for a in A[:4]); x = A[4][u] if extra else None; nm = name + (str(i) if c > 1 else ''); uv = flatten(P, g, start(q, name)); print(f'  {sheet.mat} {nm}: {len(g)} faces, stretch', *stretch(P, g, uv)); fr = np.abs(s[:, 0]) < 1e-5; fr = fr if hem is None else fr & hem(q); d, e_ = edge(P, g, unit(N), uv, fr, w=w, x=x, **lip); pts.append(e_); sheet.add(nm, d['v'], d['f'], d['uvm'], n=d['n'], w=d['w'], x=d['x'], fr=d['fr'], zoom=(zoom(nm) if zoom else 1.))
    e = np.concatenate(pts); sheet.edge = (e, np.zeros(len(e))); return sheet


def border(shape, lift=None, level=2):
    """the outline of a garment as dense points with the way along it"""
    l = body().lv[level]; p, f = l['c'], l['f']; s = shape(p); k = (np.abs(s[f]) < .03).any(1); q = p + l['cn'] * (0 if lift is None else lift(p, s)[:, None]); return trace(q, f[k], s)


def line(shape, g, lift, level=2):
    """a seam: where g = 0 inside the garment, on its outer face"""
    l = body().lv[level]; p, f = l['c'], l['f']; s = shape(p); k = (s[f] > -.002).any(1); q = p + l['cn'] * lift(p, s)[:, None]; return trace(q, f[k], g(p))


def around(*sheets, with_=()):
    """everything that throws soft shadow, with_ = saved pieces that lie on this one"""
    l = body().lv[1]; V, F, o = [l['c']], [l['f']], len(l['c'])
    for n in with_:
        if os.path.exists(os.path.join(C.PIECES, n + '.npz')): d = C.load(n); V.append(d['v'].astype(float)); F.append(d['f'] + o); o += len(d['v'])
    for s in sheets:
        for p in s.p: V.append(p['v']); F.append(p['f'] + o); o += len(p['v'])
    return np.concatenate(V), np.concatenate(F)


# ---- combat top
def top_shape():
    hem = 1.200; arm = outline([(.200, 1.327), (.170, 1.331), (.152, 1.347), (.135, 1.377), (.119, 1.411), (.112, 1.450), (.112, 1.52)], False); neck = outline([(.054, 1.52), (.053, 1.472), (.045, 1.438), (.026, 1.417), (0, 1.411)], False); armb = outline([(.200, 1.327), (.160, 1.330), (.124, 1.346), (.096, 1.372), (.083, 1.405), (.089, 1.440), (.108, 1.473), (.112, 1.52)], False); neckb = outline([(.054, 1.52), (.053, 1.492), (.038, 1.471), (0, 1.463)], False); poly = []
    for a, n in ((arm, neck), (armb, neckb)): h = np.concatenate([[(0, hem), (.10, hem), (.200, hem + .002)], a, n]); poly.append(np.concatenate([h, h[::-1][1:-1] * [-1, 1]]))
    def shape(p):
        k = (np.abs(p[:, 0]) < .24) & (p[:, 1] > 1.10) & (p[:, 1] < 1.56); o = np.full(len(p), -.2); q = p[k]; t = s_(-.055, -.012, q[:, 2]); o[k] = inside(poly[1], q[:, :2]) * (1 - t) + inside(poly[0], q[:, :2]) * t; return o
    return shape


def top():
    shape = top_shape(); hem = lambda p: p[:, 1] - 1.2; zs = lambda y: np.interp(y, [1.2, 1.3, 1.38, 1.47], [-.006, -.022, -.045, -.058]); lift = lambda p, s: .0021 + .0011 * (1 - s_(1.2375, 1.2415, p[:, 1])) + .0007 * (1 - s_(.0085, .0115, s))
    fb = lambda p: p[:, 2] - zs(p[:, 1]); tall = lambda y: np.interp(y, [1.2, 1.24, 1.28, 1.32, 1.36, 1.40], [.066, .076, .090, .105, .121, .140]); tallb = lambda y: np.interp(y, [1.2, 1.24, 1.28, 1.32, 1.36], [.060, .067, .078, .093, .114]); side = lambda p: np.abs(p[:, 0]) - np.where(fb(p) > 0, tall(p[:, 1]), tallb(p[:, 1])) + s_(.02, .0, np.abs(fb(p))) * 0
    def start(p, name): a = np.arctan2(p[:, 0], p[:, 2] + .01) if 'front' in name else np.arctan2(-p[:, 0], -(p[:, 2] + .01)); return np.stack([a * .125, -p[:, 1]], 1)
    s = Sheet('cloth_top', 2048); sew(s, shape, lift, [(fb, 'front', 'back')], start, extra=lambda p: np.stack([p[:, 1], side(p), shape(p)], 1)); s.pack(); rim = border(shape, lift); s.edge = rim; sides = line(shape, side, lift); under = line(shape, lambda p: p[:, 1] - 1.2405, lift); body().cover('top', shape(body().lv[1]['c']), rim[0]); knit, rib, tight = scan('jersey_melange'), scan('jersey_melange'), scan('bi_stretch')
    def paint(q):
        y, sd, ins = q.x[:, 0], q.x[:, 1], q.x[:, 2]; k = tight.at(q.M, 1 / q.px, scale=.9); g = knit.at(q.M, 1 / q.px, 90., scale=.8); ub = 1 - s_(1.2392, 1.2410, y); pet = s_(-.0006, .0006, sd) * (1 - ub); bind = 1 - s_(.0088, .0098, ins); bind = np.where(y < 1.23, 0, bind); d1, a1 = q.near(sides); d2, a2 = q.near(under); d1 = np.where(ub > .5, 9, d1); e, al = q.edge, q.along
        ribu = np.abs(((q.M[:, 0] / .0042) % 1) - .5) * 2; ribs = np.abs(((q.M[:, 0] / .0060 + pet * .2) % 1) - .5) * 2; h = q.noise(.022, 2, 3) * .0003; x, z = q.P[:, 0], q.P[:, 2]; ax = np.abs(x); under_arm = bell(np.hypot(ax - .140, y - 1.315), .050); r, t = np.hypot(ax - .155, y - 1.335), np.arctan2(y - 1.335, ax - .155); h = h + creases(r, t * .055, .0085, 3, .3) * under_arm * .0017 + creases(ax, y, .010, 7, .22) * bell(y - 1.262, .020) * .0010 + creases(q.M[:, 1], q.M[:, 0], .010, 9, .2) * bell(ax - .085, .035) * s_(1.36, 1.43, y) * .0008
        h = h + ub * ((1 - ribu ** 3) * .00055 + .0002) + pet * (1 - ribs ** 2.5) * .00045; f1, m1 = flatlock(q, d1, a1); f2, m2 = flatlock(q, d2, a2, .0036); b1, m3 = stitches(q, e, al, .0072, .0030, .00055, .0004); b2, m4 = stitches(q, e, al, .0050, .0030, .00055, .0004); dn = y > 1.23; h = h + f1 + f2 + (b1 + b2) * dn + bind * .0004 - bell(ins - .0098, .0007) * .0005 * dn; b3, m5 = stitches(q, y, q.M[:, 0], 1.2065, .0032, .0006, .0004); h = h + b3; thread = np.clip(m1 + m2 + (m3 + m4) * dn + m5, 0, 1)
        wear = np.clip(q.curve(h, 3) * .55 + q.noise(.014, 9, 4) * .6 - .28, 0, 1); high = np.clip(bell(np.hypot(ax - .085, y - 1.318), .035) * (z > 0) + bell(ax - .083, .02) * s_(1.44, 1.47, y), 0, 1); shine = np.clip(high * (q.noise(.02, 12, 3) + .75), 0, 1); wet = q.noise(.055, 17, 4) * .55 + bell(x, .040) * np.where(z > 0, bell(y - 1.35, .07), bell(y - 1.33, .10)) * 1.0 + bell(np.hypot(ax - .14, y - 1.29), .045) * .9; dark = s_(.45, .75, wet); salt = bell(wet - .50, .13) * np.clip(q.noise(.010, 19, 4) * 1.3 + .1, 0, 1); dust = np.clip(q.noise(.045, 23, 4) * 1.1 - .12, 0, 1)
        col = mix(np.broadcast_to(BLACK, (len(y), 3)), np.broadcast_to(PETROL, (len(y), 3)), pet); col = col * (1 + .22 * q.noise(.09, 31, 3)[:, None]); tone = np.where(pet > .5, g[:, 0], k[:, 0]); tone = np.where(ub > .5, 1 - ribu ** 3 * .45, tone); col = col * (.50 + .50 * np.clip(tone, .2, 1.8))[:, None] * (1 - pet * ribs ** 3 * .35)[:, None]; col = mix(col, GREY, wear * .22 + shine * .10 + s_(.0035, 0, e) * .30); col = col * (1 - .30 * dark)[:, None]; col = mix(col, lin(150, 148, 142), salt * .07); col = mix(col, DUST, dust * .10); col = mix(col, lin(104, 112, 116), thread * .55)
        w3 = np.where(pet > .5, 1., 0)[:, None]; slope = (k[:, 1:3] * .9 * (1 - w3) + g[:, 1:3] * .8 * w3) * (1 - ub[:, None] * .6); return dict(color=col, rough=np.clip(.74 + k[:, 3] * .5 - shine * .20 - dark * .12 + dust * .08 + pet * .05, .3, .97), height=h, slope=slope, cavity=1 - np.clip(-q.curve(h, 2), 0, 1) * .25)
    return finish(s, paint, around(s), body())


# ---- leggings
def leg_axis():
    """middle line of each leg: x (outwards) and z over the height"""
    if not hasattr(leg_axis, 't'):
        p = body().lv[2]['c']; ys = np.linspace(.13, .83, 36); X, Z = [], []
        for y in ys: q = p[(np.abs(p[:, 1] - y) < .008) & (p[:, 0] < -.004) & (p[:, 0] > -.24)]; X.append(-(q[:, 0].min() + q[:, 0].max()) / 2); Z.append((q[:, 2].min() + q[:, 2].max()) / 2)
        ys = np.r_[ys, .90, 1.0, 1.11]; X = np.r_[X, .088, .070, .055]; Z = np.r_[Z, -.022, -.018, -.004]; from scipy.ndimage import gaussian_filter1d; leg_axis.t = ys, gaussian_filter1d(X, 1.5), gaussian_filter1d(Z, 1.5)
    return leg_axis.t


def polar(p):
    """places round the leg: angle in degrees (0 front, + outwards, 180 back), height, radius, side (-1 her right)"""
    ys, X, Z = leg_axis(); side = np.where(p[:, 0] < 0, -1., 1.); dx, dz = p[:, 0] * side - np.interp(p[:, 1], ys, X), p[:, 2] - np.interp(p[:, 1], ys, Z); return np.degrees(np.arctan2(dx, dz)), p[:, 1], np.hypot(dx, dz), side


def leg_shape(p):
    front = 1.090 + .010 * (1 - s_(-.06, .05, p[:, 2])); s = np.minimum(front - p[:, 1], p[:, 1] - .150); return np.where(np.abs(p[:, 0]) > .26, -.2, s)


def knee(p):
    """signed distance to the outline of the padded knee, > 0 inside"""
    a, y, r, _ = polar(p); u = np.radians(a) * .062; v = y - .545; w = np.interp(v, [-.085, -.03, .03, .085], [.046, .055, .060, .052]); q = np.stack([np.abs(u) - w + .022, np.abs(v) - .086 + .022], 1); d = np.hypot(*np.maximum(q, 0).T) + np.minimum(q.max(1), 0) - .022; return np.where(np.abs(a) > 100, -.05, -d)


def flank(p):
    """the petrol panel: from the outer hip along the thigh, behind the calf"""
    a, y, r, _ = polar(p); a = np.where(a < -90, a + 360, a); lo = np.interp(y, [.15, .25, .40, .47, .54, .62, .75, .90, 1.0, 1.1], [128, 126, 118, 108, 98, 86, 66, 52, 50, 56]); hi = np.interp(y, [.15, .25, .40, .47, .54, .62, .75, .90, 1.0, 1.1], [236, 232, 214, 186, 158, 142, 132, 126, 124, 122]); return np.radians(np.minimum(a - lo, hi - a)) * np.minimum(r, .10)


def quad(p):
    """the seam that follows the thigh muscle from the hip to the inner side of the knee, > 0 outside of it"""
    a, y, r, _ = polar(p); return np.radians(np.where(a < -120, a + 360, a) - np.interp(y, [.60, .63, .70, .78, .86, .94, 1.0, 1.05], [-42, -40, -31, -14, 7, 26, 37, 45])) * np.minimum(r, .10)


# folds of the leggings: (degrees, height) twice bent, width, height of the fold in metres
GROIN = [(.012, .901, .050, .918, .104, .958, .0052, .0026), (.014, .887, .058, .899, .122, .933, .0060, .0034), (.022, .875, .070, .880, .134, .904, .0056, .0031), (.034, .863, .080, .860, .138, .873, .0050, .0026), (.046, .849, .088, .840, .132, .844, .0050, .0020), (.030, .913, .058, .935, .084, .970, .0042, .0014), (.060, .892, .092, .899, .128, .916, .0036, .0016), (.050, .834, .082, .821, .120, .820, .0046, .0013)]
FRONT = [(-84, .664, -20, .641, 44, .652, .0044, .0021), (-10, .662, 38, .655, 92, .676, .0040, .0016), (-100, .686, -52, .668, 6, .674, .0050, .0015), (24, .640, 60, .637, 98, .646, .0038, .0018), (-26, .706, 8, .699, 34, .706, .0044, .0008), (-88, .456, -4, .449, 78, .458, .0046, .0030), (-60, .438, 10, .432, 92, .441, .0046, .0030), (-96, .422, -20, .417, 60, .425, .0046, .0026), (20, .470, 62, .462, 104, .470, .0040, .0022), (-104, .474, -72, .464, -40, .466, .0040, .0022), (-112, .800, -70, .762, -34, .700, .0075, .0018), (-120, .772, -84, .730, -52, .676, .0070, .0018), (-96, .822, -52, .796, -12, .752, .0070, .0014), (52, .985, 84, .966, 112, .972, .0050, .0014), (58, .955, 88, .940, 118, .950, .0050, .0010), (52, .612, 80, .598, 118, .606, .0046, .0019), (60, .584, 74, .574, 88, .578, .0032, .0015), (56, .560, 88, .543, 122, .553, .0050, .0022), (70, .528, 84, .524, 104, .531, .0032, .0014), (52, .506, 86, .497, 126, .507, .0046, .0024), (-54, .606, -84, .590, -122, .603, .0048, .0019), (-62, .574, -76, .566, -92, .571, .0032, .0014), (-56, .548, -90, .536, -126, .548, .0050, .0022), (-58, .512, -72, .505, -90, .509, .0034, .0017), (-60, .490, -92, .481, -124, .491, .0046, .0024)]
BACK = [(-78, .484, 0, .491, 74, .482, .0050, .0032), (-72, .502, -4, .511, 66, .500, .0052, .0040), (-64, .522, 4, .530, 70, .520, .0056, .0044), (-70, .543, 0, .548, 60, .542, .0056, .0042), (-52, .563, 6, .566, 62, .558, .0052, .0034), (-44, .583, 0, .582, 48, .587, .0048, .0022), (-20, .512, 14, .520, 44, .514, .0034, .0024), (-46, .535, -16, .539, 12, .534, .0034, .0024), (-90, .466, -10, .470, 80, .463, .0048, .0026), (-70, .446, 6, .450, 88, .444, .0048, .0026), (-60, .838, 0, .828, 56, .841, .0064, .0020), (-40, .820, 8, .813, 50, .822, .0056, .0015), (-52, .640, 0, .632, 50, .643, .0060, .0013)]


def leggings():
    ys, X, Z = leg_axis(); belt = lambda p: p[:, 1] - (1.038 + .010 * (1 - s_(-.06, .05, p[:, 2]))); fb = lambda p: p[:, 2] - np.interp(p[:, 1], ys, Z); rl = lambda p: p[:, 0]; kn = lambda p: p[:, 1] - np.where(fb(p) > 0, .448, .505); shape = lambda p: np.minimum(leg_shape(p), .009 - knee(p)); lift = lambda p, s: .0017 + .0012 * s_(-.0015, .0015, belt(p)); rib = lambda y: 1 - np.abs((((y - .545) / .0205 + .5) % 1) - .5) ** 2.1 * 2 ** 2.1; quilt = lambda p: rib(p[:, 1]) * s_(.0075, .0125, knee(p)); padlift = lambda p, s: .0036 + .0042 * quilt(p); carry = lambda p: np.stack([knee(p), flank(p), belt(p), leg_shape(p), quad(p)], 1)
    def start(p, name): side = -1 if 'R' in name else 1; dx, dz = p[:, 0] - side * np.interp(p[:, 1], ys, X), fb(p); a = np.arctan2(dx, dz) if 'front' in name else np.arctan2(-dx, -dz); return np.stack([a * .085, -p[:, 1]], 1)
    s = Sheet('cloth_leggings', 2048); sew(s, shape, lift, [(fb, 'front', 'back'), (rl, 'L', 'R'), (kn, 'up', 'low')], start, zoom=lambda n: .62 if 'low' in n else 1., extra=carry, hem=lambda p: leg_shape(p) < .002); body_n = len(s.p)
    for side in (-1, 1): sew(s, knee, padlift, [], lambda p, n: np.stack([np.arctan2(p[:, 0] - side * np.interp(p[:, 1], ys, X), fb(p)) * .062, -p[:, 1]], 1), zoom=lambda n: 1.35, extra=carry, level=2, only=lambda c: c[:, 0] * side > 0, lip=dict(t=.0030, round_=.0011, sink=.0006))
    s.pack(); rim = border(leg_shape, lift); s.edge = rim; body().cover('leggings', leg_shape(body().lv[1]['c']), rim[0]); outer = lambda p, s: lift(p, s) + s_(-.001, .001, knee(p)) * .0022
    L = {n: line(leg_shape, g, outer) for n, g in (('fl', flank), ('pad', knee), ('belt', belt), ('mid', rl), ('side', fb), ('quad', quad), ('knee', lambda p: np.where(knee(p) > 0, .05, kn(p))))}; tight, twill, knit = scan('bi_stretch'), scan('denim_fabric_06'), scan('jersey_melange')
    def paint(q):
        kd, fl, be, ins, qd = q.x.T[:5]; a, y, r, side = polar(q.P); on = q.id >= body_n; pad = on * 1.; blt = s_(-.0005, .0005, be); pet = s_(-.0006, .0006, fl) * (1 - pad) * (1 - blt); inn = (1 - s_(-.0006, .0006, qd)) * (1 - pad) * (1 - blt) * (1 - pet) * s_(-.2, .1, np.cos(np.radians(a))) * (y > .60); k = tight.at(q.M, 1 / q.px, scale=.9); g = knit.at(q.M, 1 / q.px, 90., scale=.8); t = twill.at(q.M, 1 / q.px, 45., scale=.8); d = {n: q.near(l) for n, l in L.items()}; back = np.cos(np.radians(a)); x = q.P[:, 0] * side
        bins = np.linspace(.15, 1.1, 60); i = np.digitize(y, bins); rm = np.bincount(i, r, 62)[1:61] / np.maximum(np.bincount(i, minlength=62)[1:61], 1); rm = np.interp(bins, bins[rm > 0], rm[rm > 0]); R = lambda y: np.interp(y, bins, rm); lay = lambda q_: [(np.radians(l[0]) * R(l[1]), l[1], np.radians(l[2]) * R(l[3]), l[3], np.radians(l[4]) * R(l[5]), l[5], l[6], l[7]) for l in q_]; F = np.zeros(len(y)); u = np.radians(a) * R(y); u2 = np.radians(np.where(a < 0, a + 360, a) - 180) * R(y)
        for sd in (-1, 1): m = side == sd; F[m] = folds(u[m], y[m], lay(FRONT), 11 + sd) * s_(-.95, -.55, back[m]) + folds(u2[m], y[m], lay(BACK), 21 + sd) * s_(.75, .35, back[m]) + folds(x[m], y[m], GROIN, 31 + sd) * s_(-.05, .30, back[m]) * (y[m] > .78)
        F = F * (1 - pad) * (1 - blt); h = q.noise(.022, 2, 3) * .00025 + F; ch = 1 - rib(y); ribs = np.abs(((q.M[:, 0] / .0060) % 1) - .5) * 2; ribw = np.abs(((q.M[:, 0] / .0044) % 1) - .5) * 2; vd = vents(q.M, .0046); hole = 1 - s_(.17, .33, vd); h = h + pet * (1 - ribs ** 2.5) * .0004 + blt * (1 - ribw ** 3) * .0005 - inn * hole * .0004
        bend = np.clip(bell(y - .53, .055) * s_(.35, -.2, back) + bell(y - .445, .028) + bell(y - .87, .05) * s_(0, .4, back) + bell(y - .665, .03) * .5, 0, 1); h = h + creases(np.radians(a) * .07, y, .0085, 41, .17) * bend * (1 - pad) * (1 - blt) * .0010; gath = 1 - blt; h = h + bell(be + .006, .008) * gath * creases(y, np.radians(a) * .10, .0060, 48, .2) * .0009
        if True:                                                                 # the straps of the blade holder press into the cloth of her right thigh
            th = -np.radians(a); ds = np.min([np.abs(y - (yy - tl * np.cos(th - .6))) - .0125 for yy, tl in ((.7470, .006), (.6420, -.004))], 0); st = (side < 0) * (1 - pad); h = h + st * (bell(ds - .0065, .0050) * .0010 + bell(np.maximum(ds, 0), .011) * creases(y, np.radians(a) * R(y), .0075, 51, .22) * .0016 - (ds < 0) * .0006)
        fr = np.where(blt > .5, 9., 0); th = np.zeros(len(y))
        for n, wd in (('fl', .0034), ('mid', .0030), ('side', .0030), ('knee', .0030), ('quad', .0032)):
            dd, al = d[n]; dd = np.where(on, 9., dd + fr); dd = np.where((n == 'mid') & (y < .84) | (n == 'quad') & ((back < -.1) | (y < .60) | (pet > .5) & (d['fl'][0] > .003)), 9, dd); f1, m1 = flatlock(q, dd, al, wd, .0030); h = h + f1 + pucker(q, dd, al, seed=len(n)) * .0005; th = np.maximum(th, m1)
        dd, al = d['pad']
        for at in (.0026, .0062): f1, m1 = stitches(q, np.where(on, kd, 9.), al, at, .0036, .0006, .0005); h = h + f1; th = np.maximum(th, m1)
        h = h - bell(kd + .0010, .0016) * (1 - pad) * .0012; f1, m1 = flatlock(q, d['belt'][0], d['belt'][1], .0032, .0030); h = h + f1; th = np.maximum(th, m1); f1, m1 = stitches(q, ins, q.M[:, 0], .0075, .0034, .0006, .0004); h = h + f1 * (y > .5); th = np.maximum(th, m1 * (y > .5)); deep = s_(.0090, .0120, kd) * pad; f1, m1 = stitches(q, np.where(on, ch, 9.), q.M[:, 0], .985, .0036, .055, .0005); h = h + f1 * deep + pad * creases(y, u, .0050, 53, .25) * s_(.35, .95, ch) * deep * .0010; th = np.maximum(th, m1 * deep * .8)
        fine = q.noise(.0021, 61, 3); n1 = q.noise(.012, 9, 4); wear = np.clip(q.curve(h, 3) * .55 + n1 * .5 - .28, 0, 1); cap = bell(np.hypot(u, (y - .552) * .85), .043); crest = s_(.75, .05, ch); hem_ = s_(.0024, .0004, kd) * pad; lines_ = np.clip(1 - np.abs(q.noise(.0040, 14, 2, squash=(1, .12, 1))) * 6, 0, 1); rub = pad * s_(.40, .78, cap * (.35 + .55 * crest) + hem_ * .55 + fine * .34 + n1 * .20 + lines_ * .16); thru = pad * s_(.86, 1.05, cap * (.45 + .55 * crest) + fine * .42 + n1 * .22 + hem_ * .25)
        shine = np.clip((bell(a - 30, 42) * s_(.62, .8, y) * (1 - s_(.95, 1.02, y))) * (q.noise(.03, 16, 3) + .6), 0, 1) * (1 - pet) * (1 - inn); dust = np.clip(.95 - (y - .30) / .32 + q.noise(.045, 23, 4) * .8, 0, 1) * .6 + np.clip(q.noise(.05, 24, 4) * 1.2 - .25, 0, 1) * .4; wetn = q.noise(.05, 25, 4) * .5 + bell(y - .53, .05) * s_(.2, -.5, back) * 1.0 + bell(be + .02, .035) * s_(.3, -.4, back) * 1.0; wet = s_(.5, .8, wetn) * (1 - pad); salt = bell(wetn - .52, .10) * np.clip(q.noise(.010, 26, 4) * 1.3 + .1, 0, 1) * (1 - pad); top_, low_ = np.clip(F / .0024, 0, 1), np.clip(-F / .0016, 0, 1)
        col = mix(np.broadcast_to(BLACK * .92, (len(y), 3)), np.broadcast_to(PETROL, (len(y), 3)), pet); col = mix(col, lin(47, 48, 50), inn); col = col * (1 + .20 * q.noise(.09, 31, 3)[:, None]); tone = np.where(on, t[:, 0], np.where(pet > .5, g[:, 0], k[:, 0])); tone = np.where(blt > .5, 1 - ribw ** 3 * .45, tone); col = np.where(on[:, None], lin(43, 43, 43) * (1 - .35 * s_(.4, 1., ch) * deep)[:, None], col); col = col * (.62 + .38 * np.clip(tone, .2, 1.8))[:, None] * (1 - pet * ribs ** 3 * .30 - inn * hole * .45)[:, None]
        col = mix(col, lin(86, 85, 83), rub * .55); col = mix(col, lin(118, 115, 108), thru * .42); col = mix(col, GREY, (1 - pad) * (wear * .18 + shine * .05 + top_ * .16) + s_(.0035, 0, ins) * .25); col = col * (1 - .34 * low_ - .22 * wet)[:, None]; col = mix(col, lin(140, 138, 132), salt * .06); col = mix(col, DUST, dust * (.16 + .20 * pad)); col = mix(col, lin(86, 92, 95), th * .55)
        slope = np.where(on[:, None], t[:, 1:3] * .8, np.where(pet[:, None] > .5, g[:, 1:3] * .5, k[:, 1:3] * .5)) * (1 - blt[:, None] * .6); seat = s_(.25, -.25, back) * s_(.70, .84, y); base = np.where(on, .84, np.where(pet > .5, .86, np.where(inn > .5, .80, .66 + .18 * seat))); base = np.where(blt > .5, .78, base); return dict(color=col, rough=np.clip(base + q.noise(.03, 33, 3) * .05 + k[:, 3] * .25 - shine * .05 - wet * .06 + rub * .05 + dust * .10, .3, .97), height=h, slope=slope, cavity=1 - np.clip(-q.curve(h, 2.5), 0, 1) * .30)
    return finish(s, paint, around(s, with_=('strap', 'guards')), body(), goal=7500)


# ---- bound forearms
def arm(side, pad=.03):
    b = body(); k = 'r' if side < 0 else 'l'; return Limb(b, b.at['lowerarm_' + k], b.at['hand_' + k], ('lowerarm_' + k, 'hand_' + k, 'upperarm_' + k), front=(0, 1, 0), rows=80, cols=96, pad=pad, limit=.09)


def wraps():
    import clothes_wraps as WR
    s = Sheet('cloth_wraps', 2048); b = body(); ends = []
    for side, n in ((-1, 'r'), (1, 'l')):
        L = arm(side); s0, s1 = .440 - abs(L.a[0]) + .014, .622 - abs(L.a[0]) - .012
        for nm, v, f, m, x, nn in WR.strips(L, n, s0, s1, 7.4 if side < 0 else 6.9, .0385 if side < 0 else .041, start=.6 * side, hand=side, seed=5 + side): s.add(nm, v, f, m, x=x, n=nn, w=b.weights(v, spread=.008, only=[k + n for k in ('lowerarm_', 'hand_', 'upperarm_')]))
        ends += [L.place(np.full(60, q), np.linspace(0, TAU, 60)) for q in (s0 - .012, s1 + .012)]
    s.pack(); sh = lambda p: np.minimum(np.abs(p[:, 0]) - .446, .616 - np.abs(p[:, 0])); b.cover('wraps', sh(b.lv[1]['v']), np.concatenate(ends), .012); hs = scan('hessian_380')
    def paint(q):
        ln, al, tr = q.x.T[:3]; g = hs.at(q.M, 1 / q.px, scale=.55); e = np.minimum(ln, 1 - ln) * .039; w1 = q.weave(.0060, 91, 3, (.16, 1)); w2 = q.weave(.028, 92, 2); h = w1 * .0009 + w2 * .0011 + bell(e, .0020) * .0006; fray = np.clip(1 - e / .0022, 0, 1) * np.clip(q.weave(.0011, 97, 2, (1, .3)) * 2 + .1, 0, 1); h = h - fray * .0007; tight_ = creases(q.M[:, 0], q.M[:, 1], .0055, 93, .10); h = h + tight_ * .0007
        n = q.noise(.035, 93, 4); n2 = q.noise(.012, 94, 3); wrist = s_(.52, .62, np.abs(q.P[:, 0])); d = np.clip(.22 + n * .9 + bell(e, .004) * .35 + (1 - q.ao) * .9 + wrist * .22, 0, 1); col = mix(lin(141, 139, 133), lin(66, 62, 57), d * .85); col = mix(col, lin(98, 88, 72), np.clip(q.noise(.05, 95, 3) * 1.4 - .1, 0, 1) * .45); blood = np.clip(q.noise(.018, 96, 4) * 1.9 - .72 + wrist * .15, 0, 1); col = mix(col, lin(74, 30, 24), blood * .55); col = mix(col, lin(44, 42, 40), np.clip(n2 * 2 - .75, 0, 1) * .5); th = np.clip(g[:, 0], 0, 1.7); col = col * (.40 + .60 * th)[:, None]
        return dict(color=col, rough=np.clip(.90 + g[:, 3] * .3 - blood * .1, .6, 1), height=h, slope=g[:, 1:3] * 1.0, cavity=.62 + .38 * np.clip(g[:, 0], 0, 1))
    return finish(s, paint, around(s), b, far=.03, ao_step=4)


# ---- gloves
def thumb():
    a = body().at; t1, t2, t3 = a['thumb_01_r'], a['thumb_02_r'], a['thumb_03_r']; d = unit(t3 - t2); u = np.array([-.2, .55, .8]); return t1, t2, t3, d, unit(u - d * (u @ d))


def right(p): return p * [-1, 1, 1] if p[:, 0].mean() > 0 else p


def glove_shape(p):
    q = np.where(p[:, :1] > 0, -1, 1) * p[:, :1]; q = np.concatenate([q, p[:, 1:]], 1); d = -q[:, 0]; t1, t2, t3, td, tu = thumb(); z = q[:, 2]; cut = np.where(z > -.0295, .7475, np.where(z > -.055, .7485, np.where(z > -.0772, .7435, .7345))); w = q - t2; a = w @ td; off = np.linalg.norm(w - a[:, None] * td, axis=1); th = (off < .024) & (q[:, 1] < 1.3985) & (a > -.002); s = np.minimum(d - .584, np.where(th, .0205 - a, cut - d)); return np.where(d < .5, -.2, s)


def glove_side(p):
    """> 0 back of the hand, < 0 palm"""
    q = np.concatenate([np.where(p[:, :1] > 0, -1, 1) * p[:, :1], p[:, 1:]], 1); t1, t2, t3, td, tu = thumb(); d = -q[:, 0]; g = q[:, 1] - np.interp(d, [.58, .64, .70, .73, .76], [1.4175, 1.4150, 1.4135, 1.4140, 1.4140]); w = q - t1; a = np.clip(w @ td, 0, None); off = np.linalg.norm(w - (w @ td)[:, None] * td, axis=1); gt = w @ tu + .001; k = s_(.012, .030, w @ td) * (1 - s_(.020, .034, off)) * (1 - s_(1.396, 1.408, q[:, 1])); return g * (1 - k) + gt * k


def pads(p):
    """raised pads on the back of the hand: knuckles (four cushions) and hand"""
    q = np.concatenate([np.where(p[:, :1] > 0, -1, 1) * p[:, :1], p[:, 1:]], 1); d, z = -q[:, 0], q[:, 2]; up = glove_side(p); mid = .7135 - np.abs(z + .045) * .10; box = lambda u, v, a, b, r: r - (np.hypot(np.maximum(np.abs(u) - a + r, 0), np.maximum(np.abs(v) - b + r, 0)) + np.minimum(np.maximum(np.abs(u) - a + r, np.abs(v) - b + r), 0)); k = box(d - mid, z + .0485, .0195, .0455, .009); h = box(d - .6660, z + .050, .0215, .036, .012); no = up < .0035; k, h = np.where(no, np.minimum(k, up - .0035), k), np.where(no, np.minimum(h, up - .0035), h); gap = np.min(np.abs(z[:, None] - np.array([-.0295, -.0548, -.0772])), 1); return k, h, gap


def gloves():
    b = body(); import clothes_metal as ME
    def lift(p, s): k, h, gap = pads(p); d = np.abs(p[:, 0]); return .0015 + .0046 * (1 - s_(.618, .640, d)) + .0052 * s_(.0, .0065, k) * (1 - .38 * bell(gap, .0032)) + .0020 * s_(0, .005, h)
    def start(p, name): x = p[:, 0]; L_ = x.mean() > 0; D = x if L_ else -x; u = p[:, 2] * (1 if ('back' in name) != L_ else -1); return np.stack([u, D], 1)
    s = Sheet('leather_gloves', 2048)
    for side in (-1, 1): sew(s, lambda p: np.where(p[:, 0] * side > 0, glove_shape(p), -.2), lift, [(glove_side, 'back', 'palm')], start, extra=lambda p: np.stack([*pads(p)[:2], glove_shape(p), glove_side(p)], 1), lip=dict(t=.0022, round_=.0009))
    names = len(s.p)
    for side, n in ((-1, 'r'), (1, 'l')):                                             # wrist strap with a small steel buckle
        L = Limb(b, b.at['hand_' + n] - [side * .06, 0, 0], b.at['hand_' + n] + [side * .02, 0, 0], ('lowerarm_' + n, 'hand_' + n), front=(0, 1, 0), rows=40, cols=96, limit=.07, smooth=(4, 3)); only = ['lowerarm_' + n, 'hand_' + n]; prof = lambda w, t, z=0.: [(-w, z - .0022), (-w - .0003, z + t * .5), (-w + .0010, z + t * .95), (0, z + t * 1.05), (w - .0010, z + t * .95), (w + .0003, z + t * .5), (w, z - .0022)]; mid, base = .0365, .0068
        th = np.linspace(0, TAU, 45)[:-1]; ln = L.place(np.full(44, mid), th, base); v, f, m, _ = band(ln, L.out(ln), prof(.0140, .0024), True); s.add('strap' + n, v, f, m, w=b.weights(v, only=only), x=np.zeros((len(v), 4)))
        th = np.linspace(-1.75, .42, 20); ln = L.place(np.full(20, mid), th, base); w_ = .0118 * np.clip(np.minimum((np.arange(20)[::-1] + .35) / 1.6, 1), 0, 1) ** .5; v, f, m, _ = band(ln, L.out(ln), np.stack([np.array(prof(max(q, .002), .0023, .0024)) for q in w_])); s.add('tongue' + n, v, f, m, w=b.weights(v, only=only), x=np.zeros((len(v), 4))); ring = [(-.0165, -.40), (-.0165, .0), (-.0165, .13), (.0, .16), (.0165, .13), (.0165, 0), (.0165, -.40), (.0165, -.53), (0, -.56), (-.0165, -.53)]; r = outline([(a_, t_ * .03) for a_, t_ in ring], True, .0055); ln = L.place(mid + r[:, 0], r[:, 1] / .03 * .75 + .02, base + .0044); v, f, m, _ = band(ln, L.out(ln), [(np.cos(a_) * .0017, np.sin(a_) * .0015) for a_ in np.linspace(-np.pi, np.pi, 7)], True); s.add('buckle' + n, v, f, m, w=b.weights(v, only=only), x=np.ones((len(v), 4)))
    s.pack(); shape = lambda p: glove_shape(p); rim = border(shape, lift); s.edge = rim; b.cover('gloves', shape(b.lv[1]['c']), rim[0], .010); kl, hl = line(shape, lambda p: pads(p)[0], lift), line(shape, lambda p: pads(p)[1], lift); sl = line(shape, glove_side, lift); le, pa = scan('brown_leather'), scan('fabric_leather_02'); hard = np.array([i >= names for i in range(len(s.p))]); steel_ = np.array(['buckle' in p['name'] for p in s.p])
    def paint(q):
        hd, st = hard[q.id], steel_[q.id]; k, hp, ins, up = q.x.T[:4]; k, hp, ins, up = (np.where(hd, -9., a) for a in (k, hp, ins, up)); d = np.abs(q.P[:, 0]); z = q.P[:, 2]; g = le.at(q.M, 1 / q.px, scale=.55); g2 = pa.at(q.M, 1 / q.px, scale=.45); palm = (up < 0) & ~hd; bk = (up > 0) & ~hd; gap = np.min(np.abs(z[:, None] - np.array([-.0295, -.0548, -.0772])), 1); kp, hh = s_(-.0003, .0005, k) * bk, s_(-.0003, .0005, hp) * bk; dk, ak = q.near(kl); dh, ah = q.near(hl); ds, as_ = q.near(sl); dk, dh, ds = (np.where(hd, 9., a) for a in (dk, dh, ds)); e = np.where(hd, 9., q.edge)
        h = q.noise(.010, 2, 3) * .0003 - np.clip(1 - np.abs(q.noise(.014, 62, 3)) * 7, 0, 1) * .00045 * np.clip(q.noise(.02, 61, 2) + .5, 0, 1); h = h - kp * bell(gap, .0013) * .0012; bend = bell(d - .728, .010) * palm + bell(d - .640, .014) * .7; h = h + creases(z, d, .0055, 63, .22) * bend * .0011; th = np.zeros(len(d))
        for dd, aa, at in ((dk, ak, .0024), (dh, ah, .0024), (ds, as_, .0028)): f1, m1 = stitches(q, np.where((dd == dk) & (k < 0) | (dd == dh) & (hp < 0), 9., dd), aa, at, .0030, .0005, .00045); h = h + f1; th = np.maximum(th, m1)
        h = h - bell(ds, .0007) * .0009 - bell(dk, .0008) * .0007 - bell(dh, .0008) * .0006; f1, m1 = stitches(q, e, q.along, .0036, .0030, .0005, .00045); h = h + f1; th = np.maximum(th, m1); w_ = q.M[:, 1] - .0; ew = np.minimum(np.abs(w_ - .0045), np.abs(w_ - .0265)); f1, m1 = stitches(q, np.where(hd & ~st, ew, 9.), q.M[:, 0], .0, .0032, .0005, .00045); h = h + f1; th = np.maximum(th, m1 * (hd & ~st))
        n1 = q.noise(.010, 9, 4); wr = np.clip(q.curve(h, 3) * .6 + n1 * .6 - .22, 0, 1); hit = kp * np.clip(bell(d - .716, .016) * 1.1 + q.noise(.007, 71, 4) * 1.4 - .45, 0, 1); shiny = palm * np.clip(q.noise(.025, 72, 3) + .75, 0, 1) * np.clip(bell(d - .690, .045), 0, 1); wr = np.clip(wr + s_(.0030, .0005, e) * .7, 0, 1); base = np.where((palm)[:, None], lin(52, 47, 43), np.where((kp > .5)[:, None], lin(33, 33, 34), np.where((hh > .5)[:, None], PETROL * .82, lin(37, 37, 38)))); tone = np.where(palm, g2[:, 0], g[:, 0]); col = base * (1 + .25 * q.noise(.05, 74, 3)[:, None]) * (.45 + .55 * np.clip(tone, .2, 1.8))[:, None]; col = mix(col, np.where(palm[:, None], lin(104, 92, 80), lin(112, 108, 102)), wr * .42); col = mix(col, lin(132, 124, 114), hit * .62); col = col * (1 - .28 * shiny)[:, None]; col = mix(col, DUST, np.clip(q.noise(.03, 76, 4) - .1, 0, 1) * .22); col = mix(col, lin(118, 122, 124), th * .55); sc, sr = ME.steel(q, up=(1, 0, 0)); col = np.where(st[:, None], sc, col)
        sl_ = np.where(palm[:, None], g2[:, 1:3] * .7, g[:, 1:3] * .8) * (1 - hit * .5)[:, None]; return dict(color=col, rough=np.where(st, sr, np.clip(.56 + g[:, 3] * .5 + wr * .18 + hit * .16 - shiny * .20, .24, .95)), metal=st * 1., height=np.where(st, 0, h), slope=np.where(st[:, None], 0, sl_), cavity=np.where(st, 1, 1 - np.clip(-q.curve(h, 2), 0, 1) * .35))
    return finish(s, paint, around(s), b, far=.03, ao_step=4)


# ---- throwing blades on the right thigh
def blades():
    import clothes_metal as ME
    b = body(); a = b.at; T = Limb(b, a['thigh_r'], a['calf_r'], ('thigh_r', 'calf_r'), rows=90, cols=128, smooth=(2, 3), limit=.16); stiff = Limb(b, a['thigh_r'], a['calf_r'], ('thigh_r', 'calf_r'), rows=90, cols=128, smooth=(13, 11), limit=.16); jn = ['thigh_r']; y0 = a['thigh_r'][1]; mid = np.radians(-80.); R = .094; lift = .0062
    def at(x, y, out=0.): s_y = y0 - y; return stiff.place(s_y, mid + x / R, lift + np.asarray(out))                      # x: across, + to the front; y: height
    def normal(x, y): e = .002; du, dv = at(x + e, y) - at(x - e, y), at(x, y + e) - at(x, y - e); n = unit(np.cross(du, dv)); o = stiff.out(at(x, y)); return n * np.sign((n * o).sum(-1, keepdims=True))
    H, M = Sheet('leather_strap', 2048), Sheet('metal_blades', 1024); one = lambda v: np.eye(len(b.jn))[[b.jn.index('thigh_r')] * len(v)]
    def slab(name, x0, x1, y_0, y_1, base, t, r, rows, cols, dome=0., tag=0., high=None):
        """a stiff piece of leather with round corners and a turned edge"""
        cx, cy, hx, hy = (x0 + x1) / 2, (y_0 + y_1) / 2, (x1 - x0) / 2, (y_1 - y_0) / 2; u, w = np.meshgrid(np.linspace(-1, 1, cols + 1), np.linspace(1, -1, rows + 1)); X, Y = u * hx, w * hy; ov = np.minimum(1, np.abs(u) ** 1) * np.abs(w); k = np.maximum(np.abs(X) - hx + r, 0), np.maximum(np.abs(Y) - hy + r, 0); d = np.hypot(*k); f_ = np.where(d > 1e-9, np.minimum(1, r / np.maximum(np.maximum(*k), 1e-9) * np.maximum(*k) / np.maximum(d, 1e-9)), 1); X, Y = np.sign(X) * (np.abs(X) - k[0] * (1 - f_)), np.sign(Y) * (np.abs(Y) - k[1] * (1 - f_)); o = np.full(X.shape, t); o = o + (0 if high is None else high(X + cx, Y + cy)); G = [at(X + cx, Y + cy, base + o)]; U = [np.stack([X + cx, -(Y + cy)], -1)]
        P, V = G[0], U[0]; nn = normal(X + cx, Y + cy); v, f, uv, n = P.reshape(-1, 3), C.grid_faces(rows + 1, cols + 1), V.reshape(-1, 2), nn.reshape(-1, 3); g = C.normals(v, f); f = f if (g * n).sum(1).mean() > 0 else f[:, ::-1]; g = welded(v, f); e, pts = edge(v, f, g, uv, np.ones(len(v), bool), t=t, round_=.0012, sink=.0015 + base * .0); H.add(name, e['v'], e['f'], e['uvm'], n=e['n'], fr=e['fr'], w=one(e['v']), x=np.full((len(e['v']), 1), tag)); return pts
    xs = np.linspace(-.0445, .0445, 5); rng = np.random.default_rng(4); E = []; pocket = lambda x, y: .0030 * np.exp(-(np.min(np.abs(np.asarray(x)[..., None] - xs), -1) / .0085) ** 4)
    E.append(slab('plate', -.0600, .0600, .6130, .7600, 0, .0034, .014, 12, 12)); E.append(slab('pocket', -.0575, .0575, .6160, .6740, .0034, .0026, .012, 8, 40, tag=1, high=pocket)); E.append(slab('keeper', -.0590, .0590, .7150, .7330, .0040, .0024, .005, 3, 40, tag=2, high=lambda x, y: pocket(x, y) * .9))
    for i, x in enumerate(xs):                                                      # five blades, none exactly like the next
        dx, dy, tw = rng.normal(0, .0007), rng.normal(0, .0022), rng.normal(0, .018); c, s1 = np.cos(tw), np.sin(tw)
        for v, f, uv, kind in ME.knife(): p = np.stack([v[:, 0] * c - v[:, 1] * s1, v[:, 0] * s1 + v[:, 1] * c], 1); X, Y = x + dx - p[:, 0], .6950 + dy + p[:, 1]; w = at(X, Y, .0034 + .0022 + v[:, 2]); n = C.normals(w, f); f = f if (n * normal(X, Y)).sum(1).mean() > 0 or kind else f; g = C.normals(w, f); f = f if kind or (g * normal(X, Y)).sum(1).mean() > 0 else f[:, ::-1]; f = f[:, ::-1] if kind and ((welded(w, f) * (w - w.mean(0))).sum(1).mean() < 0) else f; M.add(f'blade{i}{kind}', w, f, uv, w=one(w), x=np.stack([v[:, 0], v[:, 1]], 1))
    for i, (x, y) in enumerate([(-.0525, .7515), (.0525, .7515), (-.0525, .6225), (.0525, .6225), (-.0540, .7240), (.0540, .7240)]): X, Y = np.array([x]), np.array([y]); p, n = at(X, Y, .0062 if i > 3 else .0052 if i > 1 else .0036)[0], normal(X, Y)[0]; v, f, uv = ME.stud(p, n, .0040); M.add(f'stud{i}', v, f, uv, w=one(v), x=np.zeros((len(v), 2)) + 1)
    prof = lambda w, t, z=0.: [(-w, z - .0026), (-w - .0003, z + t * .5), (-w + .0011, z + t * .95), (0, z + t * 1.04), (w - .0011, z + t * .95), (w + .0003, z + t * .5), (w, z - .0026)]
    for i, (y, tilt) in enumerate(((.7470, .006), (.6420, -.004))):                  # two straps round the thigh, over the cloth
        th = np.linspace(0, TAU, 57)[:-1]; line_ = lambda th, out: T.place(y0 - y + tilt * np.cos(th - .6), th, out); under = np.exp(-((((th - mid + np.pi) % TAU) - np.pi) / .72) ** 6); ln = line_(th, .0026 + .0008 * (1 - under)); v, f, m, _ = band(ln, T.out(ln), prof(.0125, .0026), True); w = b.weights(v, only=['thigh_r', 'calf_r', 'pelvis']); H.add(f'strap{i}', v, f, m, w=w, x=np.full((len(v), 1), 3.)); bk = np.radians(8.)
        th = np.linspace(bk - .62, bk + .14, 14); ln = line_(th, .0036); wd = .0108 * np.clip((np.arange(14) + .3) / 2.2, 0, 1) ** .5; v, f, m, _ = band(ln, T.out(ln), np.stack([np.array(prof(max(q, .002), .0024, .0022)) for q in wd])); H.add(f'end{i}', v, f, m, w=b.weights(v, only=['thigh_r', 'calf_r', 'pelvis']), x=np.full((len(v), 1), 4.)); th = np.linspace(bk - .36, bk - .30, 3); q = np.array([(-.0150, -.0006), (-.0150, .0072), (0, .0080), (.0150, .0072), (.0150, -.0006)]); ln = line_(np.linspace(bk - .40, bk - .29, 4), .0022); v, f, m, _ = band(ln, T.out(ln), q); H.add(f'loop{i}', v, f, m, w=b.weights(v, only=['thigh_r', 'calf_r', 'pelvis']), x=np.full((len(v), 1), 5.)); cn = np.array([(-.0165, -.0125), (-.0165, .0125), (.0165, .0125), (.0165, -.0125)]); sq = np.concatenate([np.linspace(a_, e_, 8)[:-1] for a_, e_ in zip(cn, np.roll(cn, -1, 0))]); c = line_(np.array([bk]), .0052)[0]; r = T.radius(y0 - y, bk); ln = T.place(y0 - y + tilt * np.cos(bk - .6) + sq[:, 0], bk + sq[:, 1] / r, .0068); v, f, m, _ = band(ln, T.out(ln), [(np.cos(a_) * .0019, np.sin(a_) * .0016) for a_ in np.linspace(-np.pi, np.pi, 7)], True); M.add(f'buckle{i}', v, f, m, w=b.weights(v, only=['thigh_r', 'calf_r', 'pelvis']), x=np.zeros((len(v), 2)) + 2)
        ln = T.place(np.full(6, y0 - y + tilt * np.cos(bk - .6)), np.linspace(bk - .145, bk + .145, 6), np.array([.0072, .0090, .0092, .0090, .0084, .0076])); v, f, m, _ = band(ln, T.out(ln), [(np.cos(a_) * .0013, np.sin(a_) * .0012) for a_ in np.linspace(-np.pi, np.pi, 6)]); M.add(f'pin{i}', v, f, m, w=b.weights(v, only=['thigh_r', 'calf_r', 'pelvis']), x=np.zeros((len(v), 2)) + 3)
    H.pack(); M.pack(); pts = [even(e, .001, False)[0] for e in E]; H.edge = np.concatenate(pts), np.concatenate([np.arange(len(p)) * .001 for p in pts]); le = scan('brown_leather'); pa = scan('fabric_leather_02')
    def paint(q):
        k = q.x[:, 0]; g = le.at(q.M, 1 / q.px, scale=.6); slab_ = k < 2.5; e = np.where(slab_, q.edge, np.minimum(np.abs(q.M[:, 1] - .0036), np.abs(q.M[:, 1] - .0310 + .0036 * 0))); st = np.abs(q.M[:, 1] - np.where(k == 3, .0177, .0150)); strap = (k == 3) | (k == 4); h = q.noise(.010, 2, 3) * .0003 - np.clip(1 - np.abs(q.noise(.016, 62, 3)) * 7, 0, 1) * .0005 * np.clip(q.noise(.02, 61, 2) + .5, 0, 1); f1, m1 = stitches(q, np.where(slab_, q.edge, 9.), q.along, .0042, .0042, .0006, .0006); half = np.where(k == 3, .0098, .0080); f2, m2 = stitches(q, np.where(strap, np.abs(st - half), 9.), q.M[:, 0], .0, .0040, .0006, .0005); h = h + f1 + f2; th = np.clip(m1 + m2, 0, 1); x, y = q.M[:, 0], -q.M[:, 1]; gaps = np.min(np.abs(x[:, None] - (xs[:-1] + xs[1:]) / 2), 1); pk = (k == 1) | (k == 2); f3, m3 = stitches(q, np.where(pk, np.abs(gaps - .0008), 9.), y, .0, .0036, .0005, .0005); h = h + f3 - pk * bell(gaps, .0016) * .0007; th = np.maximum(th, m3); holes = np.where(k == 4, np.hypot((q.M[:, 0] % .012) - .006, st), 9.); h = h - s_(.0022, .0014, holes) * .0014
        wr = np.clip(q.curve(h, 3) * .6 + q.noise(.010, 9, 4) * .6 - .20, 0, 1); wr = np.clip(wr + s_(.0032, .0004, np.where(slab_, q.edge, np.maximum(half + .0030 - st, 0))) * .75, 0, 1); rub = np.clip(q.noise(.022, 70, 4) * 1.5 - .35, 0, 1); scr = np.clip(1 - np.abs(q.noise(.005, 72, 2, squash=(1, .2, 1))) * 8, 0, 1) * np.clip(q.noise(.03, 73, 2), 0, 1) * 1.4; col = np.where((k == 1)[:, None] | (k == 2)[:, None], lin(38, 37, 37), np.where((k == 0)[:, None], lin(30, 30, 31), lin(41, 39, 38))) * (1 + .3 * q.noise(.05, 74, 3)[:, None]) * (.45 + .55 * np.clip(g[:, :1], .2, 1.8)); col = mix(col, lin(118, 107, 95), wr * .55 + scr * .4 + rub * .12); col = mix(col, DUST, np.clip(q.noise(.035, 76, 4) + .05, 0, 1) * .25); col = mix(col, lin(122, 120, 112), th * .55); col = col * (1 - .75 * s_(.0022, .0014, holes))[:, None]; return dict(color=col, rough=np.clip(.52 + g[:, 3] * .5 + wr * .2 + scr * .15, .26, .95), height=h, slope=g[:, 1:3] * .85, cavity=1 - np.clip(-q.curve(h, 2), 0, 1) * .35)
    def metal(q):
        kind = np.array([0 if n.startswith('blade') and n[-1] == '0' else 1 for n in q.names])[q.id]; bx, by = q.x[:, 0], q.x[:, 1]; bl = kind == 0; col, rough = ME.steel(q); y = by + .064; grind = (y < .078) & bl; ww = np.interp(y, [0, .012, .024, .038, .052, .064, .0735, .08], [.0004, .0048, .0074, .0088, .0086, .0074, .0056, .0043]); ed = np.clip((ww - np.abs(bx)) / .0016, 0, 1); lines = C.noise(np.stack([bx * .15, by, q.id * .3], 1), .0007, 81, 2); h = lines * .000035 * grind + np.where(bl, -np.clip(1 - np.abs(q.noise(.0035, 82, 2, squash=(1, .35, 1))) * 14, 0, 1) * .00006, 0); nick = np.clip(q.noise(.0022, 83, 2) * 3 - 1.5, 0, 1) * (1 - ed) * bl; col = np.where((bl & ~grind)[:, None], lin(52, 55, 58) * (1 + .5 * q.noise(.006, 84, 3))[:, None], col); col = np.where((grind & (ed < .9))[:, None], lin(196, 200, 204) * (1 - nick * .5)[:, None], col * np.where(grind, 1.05, 1.)[:, None]); rough = np.where(bl & ~grind, .48 + q.noise(.006, 85, 3) * .2, np.where(grind & (ed < .9), .17 + nick * .3, rough + lines * .06 * grind)); return dict(color=np.clip(col, .01, 1), rough=np.clip(rough, .1, .9), metal=np.ones(len(bx)), height=h - nick * .0002, slope=None)
    env = around(H, M); finish(H, paint, env, b, name='strap', far=.03, ao_step=3); return finish(M, metal, env, b, name='blades', far=.03, ao_step=2)


if __name__ == '__main__':
    fetch(); t = time.time()
    for n in [a for a in sys.argv[1:] if a in globals()] or ['top', 'leggings', 'wraps', 'gloves', 'blades']: globals()[n](); print(n, 'done after', round(time.time() - t), 's')
