"""Builds Sable's fight kit on the pack body: python clothes.py [blades top gloves leggings wraps]
Every piece is cut out of the body's own surface, lifted by the thickness of the cloth and carries the body's own weights, so nothing can cut through when she moves. Only the leather over her knuckles bends more evenly than the skin, see follow()."""
import functools, os, re, sys, time
import numpy as np
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
import scipy.sparse as sp
import common as C
from clothes_base import Body, Sheet, Limb, unit, clip, smooth_mesh, outline, inside, flatten, stretch, band, even, TAU
from clothes_finish import finish, welded, edge, close_lips, trace, stitches, flatlock, creases, folds, pucker, vents, kites, claw
from clothes_scans import Scan, fetch

lin = lambda r, g, b: C.linear(np.array([r, g, b]) / 255.)
s_ = C.smooth
BLACK, PETROL, WORN, DUST, YARN, BONE = lin(29, 30, 33), lin(5, 56, 64), lin(66, 68, 72), lin(124, 116, 105), lin(34, 88, 96), lin(168, 170, 166)          # the lamps of the hall are strong: cloth that is painted grey comes out as pale cotton, black needs a real black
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


def sew(sheet, shape, lift, cuts, start, zoom=None, lip={}, level=1, extra=None, tidy=0, only=None, hem=None, carry=None, soft=False):
    """Cuts a garment out of the body surface. shape(p) > 0 is inside, lift(p, s) is its height over the skin, cuts = [(g(p), name if > 0, name if < 0)] are the seams between panels, start(p, name) is a rough flat layout, carry(p, w) other weights than those of the skin, soft: smooth what folds over"""
    l = body().lv[level]; p, f = l['c'], l['f']; s = shape(p); k = (s[f] > -.05).any(1) if only is None else (s[f] > -.05).any(1) & only(p[f].mean(1)); u, f = np.unique(f[k], return_inverse=True); f = f.reshape(-1, 3); q = over(l, s)[u]; s = s[u]; X = [q, l['cn'][u], l['w'][u]]; X, s = move(X, f, s, np.zeros(len(u), bool)); p, f, (n, w, s) = clip(X[0], f, s, [X[1], X[2], s[:, None]]); s = np.where(np.abs(s[:, 0]) < 1e-6, 0, s[:, 0]); open_ = s == 0
    for g, _, _ in cuts: (p, n, w, q), _ = move([p, n, w, s[:, None]], f, g(p), open_); s = q[:, 0]
    if tidy: p = smooth_mesh(p, f, tidy, .4, open_)
    if carry: w = carry(p, w)
    n = unit(n); h = lift(p, s); P = p + n * h[:, None]; P = ease(P, f, n, open_) if soft else P; N = C.normals(P, f).astype(float); parts = [('', p, f, [P, N, w, s[:, None]] + ([extra(p)] if extra else []))]; lines = []
    for g, a, b in cuts:
        new = []
        for name, p_, f_, A in parts:
            v = g(p_); v = np.where(np.abs(v) < 2e-6, 0, v); flat = (v[f_] == 0).all(1)          # a face that lies in the seam with all its corners goes to the first side
            for sign, tag in ((1, a), (-1, b)):
                if not (sign * v[f_] > 1e-6).any(): continue
                vv = sign * v; keep = ~((vv[f_] <= 1e-6).all(1)) | (flat & (sign > 0)); q, h_, B = clip(p_, f_[keep], np.where(vv == 0, 1e-7, vv), A)
                if len(h_): new.append((name + tag, q, h_, B))
        parts = new
    pts = []; first = len(sheet.p)
    for name, p_, f_, A in parts:
        e = np.concatenate([f_[:, [0, 1]], f_[:, [1, 2]]]); c, lab = connected_components(sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(p_),) * 2), False)
        for i in range(c):
            k = lab[f_[:, 0]] == i
            u, g = np.unique(f_[k], return_inverse=True); g = g.reshape(-1, 3); q = p_[u]
            if np.linalg.norm(np.cross(q[g[:, 1]] - q[g[:, 0]], q[g[:, 2]] - q[g[:, 0]]), axis=1).sum() < 2e-8: continue      # a splinter under a hundredth of a square millimetre; anything bigger would leave a hole
            P, N, w, s = (a[u] for a in A[:4]); x = A[4][u] if extra else None; nm = name + (str(i) if c > 1 else ''); uv = flatten(P, g, start(q, name)); print(f'  {sheet.mat} {nm}: {len(g)} faces, stretch', *stretch(P, g, uv)); fr = np.abs(s[:, 0]) < 1e-5; fr = fr if hem is None else fr & hem(q); d, e_ = edge(P, g, unit(N), uv, fr, w=w, x=x, **lip); pts.append(e_); sheet.add(nm, d['v'], d['f'], d['uvm'], n=d['n'], w=d['w'], x=d['x'], fr=d['fr'], hem=d['hem'], row=d['row'], root=d['root'], zoom=(zoom(nm) if zoom else 1.))
    close_lips(sheet.p[first:]); e = np.concatenate(pts); sheet.edge = (e, np.zeros(len(e))); return sheet


def ease(P, f, n, keep):
    """padding in a narrow hollow grows into the padding on the other side, and faces come to look at the skin instead of away from it. Such places are smoothed until the last one is turned round.
    n: the way out of the skin, keep: places that must not move"""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); A = sp.csr_matrix((np.ones(2 * len(e)), (np.concatenate([e[:, 0], e[:, 1]]), np.concatenate([e[:, 1], e[:, 0]]))), (len(P),) * 2); A.data[:] = 1; mean = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A; P = P.copy(); out = unit(n[f].sum(1)); rounds = 0
    turned = lambda: (unit(np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])) * out).sum(1) < .20; bad = turned(); was = int(bad.sum())
    while bad.any() and rounds < 200:
        m = np.zeros(len(P)); m[f[bad]] = 1
        for _ in range(3): m = np.maximum(m, (A @ m > 0) * 1.)
        m = (m > 0) & ~keep; P[m] += .5 * (mean @ P - P)[m]; bad = turned(); rounds += 1
    print('  faces turned over:', was, 'before,', int(bad.sum()), 'after', rounds, 'rounds'); return P


def over(l, s):
    """where the cloth lies before its thickness: always over the skin near its borders, pressed deeper only further in"""
    d = ((l['c'] - l['v']) * l['n']).sum(1); return l['c'] + l['n'] * (np.maximum(.0004 - d, 0) * (1 - s_(.013, .026, s)))[:, None]


def border(shape, lift=None, level=2):
    """the outline of a garment as dense points with the way along it"""
    l = body().lv[level]; p, f = l['c'], l['f']; s = shape(p); k = (np.abs(s[f]) < .03).any(1); p = over(l, s); return trace(p + l['cn'] * (0 if lift is None else lift(p, s)[:, None]), f[k], s)


def line(shape, g, lift, level=2):
    """a seam: where g = 0 inside the garment, on its outer face"""
    l = body().lv[level]; p, f = l['c'], l['f']; s = shape(p); k = (s[f] > -.002).any(1); p = over(l, s); return trace(p + l['cn'] * lift(p, s)[:, None], f[k], g(p))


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
    hem = 1.200; arm = outline([(.200, 1.327), (.170, 1.331), (.152, 1.347), (.135, 1.377), (.119, 1.411), (.112, 1.450), (.112, 1.52)], False); neck = outline([(.070, 1.52), (.066, 1.470), (.053, 1.436), (.030, 1.416), (0, 1.411)], False); armb = outline([(.200, 1.327), (.160, 1.330), (.124, 1.346), (.096, 1.372), (.083, 1.405), (.089, 1.440), (.108, 1.473), (.112, 1.52)], False); neckb = outline([(.070, 1.52), (.066, 1.490), (.045, 1.469), (0, 1.461)], False); poly = []
    for a, n in ((arm, neck), (armb, neckb)): h = np.concatenate([[(0, hem), (.10, hem), (.200, hem + .002)], a, n]); poly.append(np.concatenate([h, h[::-1][1:-1] * [-1, 1]]))
    def shape(p):
        k = (np.abs(p[:, 0]) < .24) & (p[:, 1] > 1.10) & (p[:, 1] < 1.56); o = np.full(len(p), -.2); q = p[k]; t = s_(-.055, -.012, q[:, 2]); o[k] = inside(poly[1], q[:, :2]) * (1 - t) + inside(poly[0], q[:, :2]) * t; return o
    return shape


# folds of the top: (distance from the middle, height) three times, width, height of the fold in metres. The chest itself stays calm
CHEST = [(.152, 1.336, .118, 1.329, .082, 1.336, .0046, .0014), (.158, 1.321, .122, 1.311, .080, 1.313, .0054, .0018), (.160, 1.305, .128, 1.294, .096, 1.293, .0048, .0014), (.156, 1.276, .126, 1.269, .098, 1.272, .0044, .0014), (.150, 1.262, .112, 1.255, .066, 1.259, .0046, .0018), (.104, 1.392, .093, 1.425, .089, 1.458, .0044, .0010), (.128, 1.372, .112, 1.392, .104, 1.418, .0044, .0010)]
CHEST0 = [(-.054, 1.257, -.004, 1.251, .050, 1.256, .0044, .0012)]
SHOULDER = [(.120, 1.347, .086, 1.336, .044, 1.339, .0054, .0018), (.130, 1.330, .094, 1.316, .046, 1.317, .0060, .0021), (.138, 1.311, .102, 1.297, .058, 1.297, .0054, .0016), (.146, 1.281, .112, 1.273, .074, 1.276, .0044, .0012), (.128, 1.262, .086, 1.255, .040, 1.259, .0048, .0019), (.094, 1.396, .084, 1.424, .082, 1.456, .0044, .0010)]
SHOULDER0 = [(-.034, 1.300, .002, 1.296, .036, 1.301, .0044, .0010), (-.030, 1.274, .004, 1.269, .034, 1.274, .0044, .0014), (-.044, 1.448, .002, 1.441, .042, 1.449, .0040, .0010)]


def top():
    shape = top_shape(); hem = lambda p: p[:, 1] - 1.2; zs = lambda y: np.interp(y, [1.2, 1.3, 1.38, 1.47], [-.006, -.022, -.045, -.058]); lift = lambda p, s: .0021 + .0011 * (1 - s_(1.2375, 1.2415, p[:, 1])) + .0007 * (1 - s_(.0085, .0115, s))
    fb = lambda p: p[:, 2] - zs(p[:, 1]); tall = lambda y: np.interp(y, [1.2, 1.24, 1.28, 1.32, 1.36, 1.40], [.066, .076, .090, .105, .121, .140]); tallb = lambda y: np.interp(y, [1.2, 1.24, 1.28, 1.32, 1.36], [.060, .067, .078, .093, .114]); side = lambda p: np.abs(p[:, 0]) - np.where(fb(p) > 0, tall(p[:, 1]), tallb(p[:, 1]))
    def start(p, name): a = np.arctan2(p[:, 0], p[:, 2] + .01) if 'front' in name else np.arctan2(-p[:, 0], -(p[:, 2] + .01)); return np.stack([a * .125, -p[:, 1]], 1)
    s = Sheet('cloth_top', 2048); sew(s, shape, lift, [(fb, 'front', 'back')], start, extra=lambda p: np.stack([p[:, 1], side(p), shape(p)], 1)); s.pack(); rim = border(shape, lift); s.edge = rim; yoke = lambda p: np.where(fb(p) > 0, p[:, 1] - (1.3730 + .85 * p[:, 0] ** 2), -.2); sides = [np.concatenate(k) for k in zip(line(shape, side, lift), line(shape, fb, lift), line(shape, yoke, lift))]; under = line(shape, lambda p: p[:, 1] - 1.2405, lift);          # the second line is where front and back meet, under the arm and on the shoulder
    body().cover('top', shape(body().lv[1]['c']), rim[0], .011); knit, rib, tight = scan('jersey_melange'), scan('jersey_melange'), scan('bi_stretch')
    def paint(q):
        y, sd, ins = q.x[:, 0], q.x[:, 1], q.x[:, 2]; k = tight.at(q.M, 1 / q.px, scale=.9); g = knit.at(q.M, 1 / q.px, 90., scale=.8); ub = 1 - s_(1.2392, 1.2410, y); pet = s_(-.0006, .0006, sd) * (1 - ub); bind = np.where(y < 1.23, 0, 1 - s_(.0088, .0098, ins)); d1, a1 = q.near(sides); d2, a2 = q.near(under); d1 = np.where(ub > .5, 9, d1); e, al = q.edge, q.along; x, z = q.P[:, 0], q.P[:, 2]; ax = np.abs(x); fr = z > zs(y); dn = y > 1.23
        yk = s_(-.0005, .0005, y - (1.3730 + .85 * x ** 2)) * fr * (1 - pet) * (1 - ub) * (1 - bind); pipe = s_(.0094, .0100, ins) * s_(.0124, .0118, ins) * dn * (1 - ub)          # yoke over the chest, thin petrol piping along neck and arm holes
        F = np.zeros(len(y))
        for sd_ in (-1, 1):
            m = (np.sign(x) == sd_) & fr; F[m] = folds(ax[m], y[m], CHEST, 61 + sd_); m = (np.sign(x) == sd_) & ~fr; F[m] = folds(ax[m], y[m], SHOULDER, 71 + sd_)
        F[fr] += folds(x[fr], y[fr], CHEST0, 81); F[~fr] += folds(x[~fr], y[~fr], SHOULDER0, 82); F = F * (1 - ub) * (1 - bind)
        ribu = np.abs(((q.M[:, 0] / .0042) % 1) - .5) * 2; ribs = np.abs(((q.M[:, 0] / .0060 + pet * .2) % 1) - .5) * 2; ribk = np.abs(((q.M[:, 0] / .0026) % 1) - .5) * 2; r, t = np.hypot(ax - .155, y - 1.335), np.arctan2(y - 1.335, ax - .155); h = q.noise(.022, 2, 3) * .00025 + F + creases(r, t * .055, .0075, 3, .3) * bell(np.hypot(ax - .140, y - 1.315), .045) * .0010 + creases(q.M[:, 1], q.M[:, 0], .010, 9, .2) * bell(ax - .085, .035) * s_(1.38, 1.44, y) * .0007 + creases(y, ax, .0062, 7, .2) * bell(y - 1.247, .008) * .0008
        zone = s_(.056, .036, ax) * s_(1.250, 1.272, y) * s_(1.392, 1.360, y) * ~fr; hole = 1 - s_(.05 + .12 * zone, .15 + .19 * zone, vents(q.M, .0040)); hole = hole * (zone > .02); h = h - hole * .0004 + ub * ((1 - ribu ** 3) * .00055 + .0002) + pet * (1 - ribs ** 2.5) * .00045 + yk * (1 - ribk ** 2.5) * .00022
        # the print: petrol blades that leave the side panel and get smaller toward the middle. Her sign: small over the heart, large between the shoulders. Both lie on the cloth like thin rubber and are cracked and rubbed off in places
        plain = (1 - pet) * (1 - ub) * (1 - bind) * (1 - yk); mid_ = np.array([np.median(q.M[(ax < .004) & (fr == w), 0]) for w in (False, True)])[fr * 1]; grow = s_(-.060, -.003, sd) * s_(1.246, 1.262, y) * np.where(fr, 1, s_(1.440, 1.400, y)); ink = kites(q.M[:, 0] - mid_, q.M[:, 1], grow * .92, 1 / q.px) * plain; sign = np.zeros(len(y))
        for at, size, front in (((.0800, 1.4070), .0300, True), ((0, 1.4230), .0560, False)):
            m = np.flatnonzero((np.hypot(x - at[0], y - at[1]) < size) & (fr == front)); o = q.M[m[np.argmin(np.hypot(x[m] - at[0], y[m] - at[1]))]]; sign[m] = claw(q.M[m, 0] - o[0], q.M[m, 1] - o[1], size, 1 / q.px)
        crack = np.clip(1 - np.abs(q.noise(.0040, 41, 3)) * 9, 0, 1) * s_(-.1, .5, q.noise(.014, 42, 2)); gone = s_(.34, .52, q.noise(.0032, 43, 3) * .55 + q.noise(.018, 44, 2) * .45); left = np.clip(1 - crack * .7 - gone, 0, 1); ink, sign = ink * left, sign * left; h = h + np.maximum(ink, sign) * .00016
        f1, m1 = flatlock(q, d1, a1); f2, m2 = flatlock(q, d2, a2, .0032); b1, m3 = stitches(q, e, al, .0072, .0030, .00050, .0004); b2, m4 = stitches(q, e, al, .0050, .0030, .00050, .0004); b3, m5 = stitches(q, y, q.M[:, 0], 1.2065, .0032, .0005, .0004); h = h + f1 + f2 + (b1 + b2) * dn + b3 + bind * .0004 + pipe * .0004 - bell(ins - .0098, .0007) * .0005 * dn + pucker(q, d1, a1, seed=1) * .0005 + pucker(q, d2, a2, seed=2) * .0005 + pucker(q, np.abs(ins - .0098), al, .005, .005, 3) * dn * .0004; thread = np.clip(m1 + m2 + (m3 + m4) * dn + m5, 0, 1)
        wear = np.clip(q.curve(h, 3) * .5 + q.noise(.012, 9, 4) * .5 - .28, 0, 1); high = np.clip(bell(ax - .088, .02) * s_(1.44, 1.47, y) + bell(np.hypot(ax - .100, y - 1.33), .03) * fr * .5, 0, 1); shine = np.clip(high * (q.noise(.02, 12, 3) + .75), 0, 1); wet = q.noise(.05, 17, 4) * .55 + bell(x, .040) * np.where(fr, bell(y - 1.36, .06), bell(y - 1.33, .10)) * .95 + bell(np.hypot(ax - .14, y - 1.29), .040) * .9; dark = s_(.42, .85, wet); dust = np.clip(q.noise(.045, 23, 4) * 1.1 - .10, 0, 1); top_, low_ = np.clip(F / .0020, 0, 1), np.clip(-F / .0013, 0, 1)
        col = mix(np.broadcast_to(BLACK, (len(y), 3)), np.broadcast_to(PETROL, (len(y), 3)), np.maximum(pet, pipe)); col = col * (1 + .16 * q.noise(.09, 31, 3)[:, None]); tone = np.where((pet > .5) | (yk > .5), g[:, 0], k[:, 0]); tone = np.where(ub > .5, 1 - ribu ** 3 * .45, tone); col = col * (.62 + .38 * np.clip(tone, .2, 1.8))[:, None] * (1 - pet * ribs ** 3 * .30 - yk * ribk ** 3 * .22 - hole * .45)[:, None]
        col = mix(col, PETROL * 1.25, ink * .92); col = mix(col, WORN, (wear * .18 + shine * .10 + top_ * .16) * (1 - ink) + s_(.0032, 0, e) * .25); col = col * (1 - .22 * dark - .30 * low_)[:, None]; col = mix(col, DUST, dust * .035); col = mix(col, YARN, thread * .62); col = mix(col, BONE, sign * .92)
        w3 = np.where((pet > .5) | (yk > .5), 1., 0)[:, None]; slope = (k[:, 1:3] * .42 * (1 - w3) + g[:, 1:3] * .5 * w3) * (1 - ub[:, None] * .6) * (1 - .7 * np.maximum(ink, sign))[:, None]; rough = .60 + pet * .16 + yk * .20 + ub * .12 - bind * .06; rough = rough + (.44 - rough) * np.maximum(ink, sign) * .9
        return dict(color=col, rough=np.clip(rough + k[:, 3] * .3 - shine * .08 - dark * .06 + dust * .06 + wear * .08, .3, .97), height=h, slope=slope, cavity=1 - np.clip(-q.curve(h, 2.5), 0, 1) * .30)
    return finish(s, paint, around(s), body(), goal=5250, keep_hems=True)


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
    s = Sheet('cloth_leggings', 3072); sew(s, shape, lift, [(fb, 'front', 'back'), (rl, 'L', 'R'), (kn, 'up', 'low')], start, zoom=lambda n: .75 if 'low' in n else 1., extra=carry, hem=lambda p: (leg_shape(p) < .002) & (p[:, 1] > .5)); body_n = len(s.p)
    for side in (-1, 1): sew(s, knee, padlift, [], lambda p, n: np.stack([np.arctan2(p[:, 0] - side * np.interp(p[:, 1], ys, X), fb(p)) * .062, -p[:, 1]], 1), zoom=lambda n: 1.35, extra=carry, level=2, only=lambda c: c[:, 0] * side > 0, lip=dict(t=.0030, round_=.0011, sink=.0006))
    s.nest(); rim = border(leg_shape, lift); s.edge = rim; body().cover('leggings', leg_shape(body().lv[1]['c']), rim[0]); outer = lambda p, s: lift(p, s) + s_(-.001, .001, knee(p)) * .0022
    L = {n: line(leg_shape, g, outer) for n, g in (('fl', flank), ('pad', knee), ('belt', belt), ('mid', rl), ('side', fb), ('quad', quad), ('knee', lambda p: np.where(knee(p) > 0, .05, kn(p))))}; tight, twill, knit = scan('bi_stretch'), scan('denim_fabric_06'), scan('jersey_melange')
    def paint(q):
        kd, fl, be, ins, qd = q.x.T[:5]; a, y, r, side = polar(q.P); on = q.id >= body_n; pad = on * 1.; blt = s_(-.0005, .0005, be); pet = s_(-.0006, .0006, fl) * (1 - pad) * (1 - blt); inn = (1 - s_(-.0006, .0006, qd)) * (1 - pad) * (1 - blt) * (1 - pet) * s_(-.2, .1, np.cos(np.radians(a))) * (y > .60); k = tight.at(q.M, 1 / q.px, scale=.9); g = knit.at(q.M, 1 / q.px, 90., scale=.8); t = twill.at(q.M, 1 / q.px, 45., scale=.8); d = {n: q.near(l) for n, l in L.items()}; back = np.cos(np.radians(a)); x = q.P[:, 0] * side
        bins = np.linspace(.15, 1.1, 60); i = np.digitize(y, bins); rm = np.bincount(i, r, 62)[1:61] / np.maximum(np.bincount(i, minlength=62)[1:61], 1); rm = np.interp(bins, bins[rm > 0], rm[rm > 0]); R = lambda y: np.interp(y, bins, rm); lay = lambda q_: [(np.radians(l[0]) * R(l[1]), l[1], np.radians(l[2]) * R(l[3]), l[3], np.radians(l[4]) * R(l[5]), l[5], l[6], l[7]) for l in q_]; F = np.zeros(len(y)); u = np.radians(a) * R(y); u2 = np.radians(np.where(a < 0, a + 360, a) - 180) * R(y)
        for sd in (-1, 1): m = side == sd; F[m] = folds(u[m], y[m], lay(FRONT), 11 + sd) * s_(-.95, -.55, back[m]) + folds(u2[m], y[m], lay(BACK), 21 + sd) * s_(.75, .35, back[m]) + folds(x[m], y[m], GROIN, 31 + sd) * s_(-.05, .30, back[m]) * (y[m] > .78)
        F = F * (1 - pad) * (1 - blt); h = q.noise(.022, 2, 3) * .00025 + F; ch = 1 - rib(y); ribs = np.abs(((q.M[:, 0] / .0060) % 1) - .5) * 2; ribw = np.abs(((q.M[:, 0] / .0044) % 1) - .5) * 2; vd = vents(q.M, .0046); hole = 1 - s_(.17, .33, vd); h = h + pet * (1 - ribs ** 2.5) * .0004 + blt * (1 - ribw ** 3) * .0005 - inn * hole * .0004
        bend = np.clip(bell(y - .53, .055) * s_(.35, -.2, back) + bell(y - .445, .028) + bell(y - .87, .05) * s_(0, .4, back) + bell(y - .665, .03) * .5, 0, 1); h = h + creases(np.radians(a) * .07, y, .0085, 41, .17) * bend * (1 - pad) * (1 - blt) * .0010; gath = 1 - blt; h = h + bell(be + .006, .008) * gath * creases(y, np.radians(a) * .10, .0060, 48, .2) * .0009
        # the straps of the blade holder press into the cloth of her right thigh
        th = -np.radians(a); ds = np.min([np.abs(y - (yy - tl * np.cos(th - .6))) - .0125 for yy, tl in ((.7470, .006), (.6420, -.004))], 0); st = (side < 0) * (1 - pad); h = h + st * (bell(ds - .0065, .0050) * .0010 + bell(np.maximum(ds, 0), .011) * creases(y, np.radians(a) * R(y), .0075, 51, .22) * .0016 - (ds < 0) * .0006)
        fr = np.where(blt > .5, 9., 0); th = np.zeros(len(y))
        for n, wd in (('fl', .0034), ('mid', .0030), ('side', .0030), ('knee', .0030), ('quad', .0032)):
            dd, al = d[n]; dd = np.where(on, 9., dd + fr); dd = np.where((n == 'mid') & (y < .84) | (n == 'quad') & ((back < -.1) | (y < .60) | (pet > .5) & (d['fl'][0] > .003)) | (n == 'side') & (pet > .5) & (d['fl'][0] > .003), 9, dd); f1, m1 = flatlock(q, dd, al, wd, .0030); h = h + f1 + pucker(q, dd, al, seed=len(n)) * .0005; th = np.maximum(th, m1)
        dd, al = d['pad']
        for at in (.0026, .0062): f1, m1 = stitches(q, np.where(on, kd, 9.), al, at, .0036, .0006, .0005); h = h + f1; th = np.maximum(th, m1)
        h = h - bell(kd + .0010, .0016) * (1 - pad) * .0012; f1, m1 = flatlock(q, d['belt'][0], d['belt'][1], .0032, .0030); h = h + f1; th = np.maximum(th, m1); f1, m1 = stitches(q, ins, q.M[:, 0], .0075, .0034, .0006, .0004); h = h + f1 * (y > .5); th = np.maximum(th, m1 * (y > .5)); deep = s_(.0090, .0120, kd) * pad; f1, m1 = stitches(q, np.where(on, ch, 9.), q.M[:, 0], .985, .0036, .055, .0005); h = h + f1 * deep + pad * creases(y, u, .0050, 53, .25) * s_(.35, .95, ch) * deep * .0010; th = np.maximum(th, m1 * deep * .8)
        # the print: petrol blades that leave the side panel and get smaller toward the middle of the thigh. Her sign: large on the left thigh, on the other one she carries the real blades
        grow = np.where(back > 0, s_(-.062, -.003, fl), s_(-.036, -.003, fl)) * s_(.590, .640, y) * s_(1.012, .990, y); ink = kites(q.M[:, 0], q.M[:, 1], grow * .92, 1 / q.px, .0122, .0225) * (1 - pet) * (1 - pad) * (1 - blt) * (1 - inn); sign = claw(np.radians(np.where(a < -90, a + 360, a) - 94) * R(y), .800 - y, .084, 1 / q.px) * pet * (side > 0) * (np.abs(y - .800) < .07)
        crack = np.clip(1 - np.abs(q.noise(.0040, 41, 3)) * 9, 0, 1) * s_(-.1, .5, q.noise(.014, 42, 2)); gone = s_(.34, .52, q.noise(.0032, 43, 3) * .55 + q.noise(.018, 44, 2) * .45); left = np.clip(1 - crack * .7 - gone, 0, 1); ink, sign = ink * left, sign * left; h = h + np.maximum(ink, sign) * .00016
        fine = q.noise(.0021, 61, 3); n1 = q.noise(.012, 9, 4); wear = np.clip(q.curve(h, .0019 * q.px) * .55 + n1 * .5 - .28, 0, 1); cap = bell(np.hypot(u, (y - .552) * .85), .043); crest = s_(.75, .05, ch); hem_ = s_(.0024, .0004, kd) * pad; lines_ = np.clip(1 - np.abs(q.noise(.0040, 14, 2, squash=(1, .12, 1))) * 6, 0, 1); rub = pad * s_(.40, .78, cap * (.35 + .55 * crest) + hem_ * .55 + fine * .34 + n1 * .20 + lines_ * .16); thru = pad * s_(.86, 1.05, cap * (.45 + .55 * crest) + fine * .42 + n1 * .22 + hem_ * .25)
        shine = np.clip((bell(a - 30, 42) * s_(.62, .8, y) * (1 - s_(.95, 1.02, y))) * (q.noise(.03, 16, 3) + .6), 0, 1) * (1 - pet) * (1 - inn); dust = np.clip(.95 - (y - .30) / .32 + q.noise(.045, 23, 4) * .8, 0, 1) * .6 + np.clip(q.noise(.05, 24, 4) * 1.2 - .25, 0, 1) * .4; wetn = q.noise(.05, 25, 4) * .5 + bell(y - .53, .05) * s_(.2, -.5, back) * 1.0 + bell(be + .02, .035) * s_(.3, -.4, back) * 1.0; wet = s_(.5, .8, wetn) * (1 - pad); top_, low_ = np.clip(F / .0024, 0, 1), np.clip(-F / .0016, 0, 1)
        col = mix(np.broadcast_to(BLACK, (len(y), 3)), np.broadcast_to(PETROL, (len(y), 3)), pet); col = mix(col, lin(37, 38, 42), inn); col = col * (1 + .18 * q.noise(.09, 31, 3)[:, None]); tone = np.where(on, t[:, 0], np.where(pet > .5, g[:, 0], k[:, 0])); tone = np.where(blt > .5, 1 - ribw ** 3 * .45, tone); col = np.where(on[:, None], lin(34, 34, 36) * (1 - .40 * s_(.4, 1., ch) * deep)[:, None], col); col = col * (.62 + .38 * np.clip(tone, .2, 1.8))[:, None] * (1 - pet * ribs ** 3 * .30 - inn * hole * .45)[:, None]
        col = mix(col, lin(78, 76, 73), rub * .50); col = mix(col, lin(112, 108, 101), thru * .42); col = mix(col, PETROL * 1.25, ink * .92); col = mix(col, WORN, ((1 - pad) * (wear * .18 + shine * .05 + top_ * .18)) * (1 - ink) + s_(.0035, 0, ins) * .25); col = col * (1 - .34 * low_ - .22 * wet)[:, None]; col = mix(col, DUST, dust * (.045 + .10 * pad)); col = mix(col, np.where((pad > .5)[:, None], lin(74, 78, 80), YARN), th * .60); col = mix(col, BONE, sign * .88)
        slope = np.where(on[:, None], t[:, 1:3] * .8, np.where(pet[:, None] > .5, g[:, 1:3] * .5, k[:, 1:3] * .5)) * (1 - blt[:, None] * .6); seat = s_(.25, -.25, back) * s_(.70, .84, y); base = np.where(on, .84, np.where(pet > .5, .78, np.where(inn > .5, .80, .62 + .14 * seat))); base = np.where(blt > .5, .74, base); base = base + (.44 - base) * np.maximum(ink, sign) * .9; return dict(color=col, rough=np.clip(base + q.noise(.03, 33, 3) * .05 + k[:, 3] * .25 - shine * .05 - wet * .06 + rub * .05 + dust * .10, .3, .97), height=h, slope=slope, cavity=1 - np.clip(-q.curve(h, .0016 * q.px), 0, 1) * .30)
    return finish(s, paint, around(s, with_=('strap', 'guards')), body(), goal=7500, keep_hems=True)


# ---- bound forearms
def arm(side, pad=.03):
    b = body(); k = 'r' if side < 0 else 'l'; return Limb(b, b.at['lowerarm_' + k], b.at['hand_' + k], ('lowerarm_' + k, 'hand_' + k, 'upperarm_' + k), front=(0, 1, 0), rows=80, cols=96, pad=pad, limit=.09)


def wraps():
    import clothes_wraps as WR
    s = Sheet('cloth_wraps', 2048); b = body(); ends = []
    for side, n in ((-1, 'r'), (1, 'l')):
        L = arm(side); s0, s1 = .440 - abs(L.a[0]) + .014, .622 - abs(L.a[0]) - .012
        for nm, v, f, m, x, nn in WR.strips(L, n, s0, s1, 8.4 if side < 0 else 7.9, .0385 if side < 0 else .041, start=.6 * side, hand=side, seed=5 + side, cols=23): s.add(nm, v, f, m, x=x, n=nn, w=b.skin_weights(v))
        ends += [L.place(np.full(60, q), np.linspace(0, TAU, 60)) for q in (s0 - .012, s1 + .012)]
    s.pack(); sh = lambda p: np.minimum(np.abs(p[:, 0]) - .446, .616 - np.abs(p[:, 0])); b.cover('wraps', sh(b.lv[1]['v']), np.concatenate(ends), .012); hs = scan('hessian_380')
    def paint(q):
        ln, al, tr, run = q.x.T[:4]; M = np.stack([run + (q.P[:, 0] > 0) * 7., q.M[:, 1]], 1); g = hs.at(M, 1 / q.px, scale=.55); e = np.minimum(ln, 1 - ln) * .039; cloth = lambda scale, seed, oct, sq=(1, 1): C.noise(np.stack([M[:, 0] * sq[0], M[:, 1] * sq[1], 0 * run], 1), scale, seed, oct)      # runs on over the cuts between the turns
        w1 = cloth(.0060, 91, 3, (.22, 1)); w2 = cloth(.024, 92, 2); h = w1 * .00034 + w2 * .0010 + bell(e, .0020) * .0006; fray = np.clip(1 - e / .0024, 0, 1) * np.clip(cloth(.0011, 97, 2, (1, .3)) * 2 + .1, 0, 1); h = h - fray * .0007 + creases(M[:, 0] + M[:, 1] * .7, M[:, 1] - M[:, 0] * .16, .0060, 93, .14) * .0006; loose = np.zeros(len(e)); r = np.random.default_rng(8)
        for i in np.unique(q.id):                                                    # single threads that came loose and lie flat
            m = q.id == i; u, v = q.M[m].T; L_ = []
            for _ in range(r.integers(1, 4)): x, y, a, l = r.uniform(u.min() + .03, u.max() - .03), r.choice([-.016, .015, .0]) + r.normal(0, .002), r.normal(0, .5), r.uniform(.010, .026); c = r.normal(0, .004, 2); L_.append((x, y, x + l * .5 * np.cos(a) + c[0], y + l * .5 * np.sin(a) + c[1], x + l * np.cos(a), y + l * np.sin(a) * .7, .00042, .0006))
            loose[m] = np.clip(folds(u, v, L_, 50 + i, .3) / .00045, 0, 1)
        h = h * (1 - loose * .3) + loose * .0005; n = q.noise(.035, 93, 4); n2 = q.noise(.012, 94, 3); n3 = q.noise(.0045, 98, 3); wrist = s_(.50, .61, np.abs(q.P[:, 0])); under = np.clip((1 - q.ao) * 1.1, 0, 1); d = np.clip(.40 + n * .95 + n2 * .30 + bell(e, .0035) * .42 + under + wrist * .20, 0, 1)
        col = mix(lin(142, 137, 126), lin(66, 60, 53), d * .78); sweat = q.noise(.045, 95, 3) + .15 * n3; col = mix(col, lin(104, 88, 62), s_(.10, .45, sweat) * .42); col = mix(col, lin(76, 62, 44), bell(sweat - .10, .06) * .16); bl = q.noise(.020, 96, 4) + n3 * .20 + wrist * .16; blood = s_(.47, .68, bl); col = mix(col, lin(70, 27, 20), blood * .62); col = mix(col, lin(44, 17, 14), bell(bl - .53, .05) * .28); col = mix(col, lin(56, 51, 46), s_(.25, .75, n2 + n3 * .4) * .30); th = np.clip(g[:, 0], 0, 1.7); col = col * (.62 + .38 * th)[:, None] * (1 - .30 * fray)[:, None]; col = mix(col, lin(150, 143, 130), loose * .55)
        return dict(color=col, rough=np.clip(.92 + g[:, 3] * .2 - blood * .12 - s_(.10, .45, sweat) * .05, .6, 1), height=h, slope=g[:, 1:3] * .7, cavity=.72 + .28 * np.clip(g[:, 0], 0, 1))
    return finish(s, paint, around(s, with_=('gloves',)), b, far=.03, ao_step=4)


# ---- gloves
def thumb():
    a = body().at; t1, t2, t3 = a['thumb_01_r'], a['thumb_02_r'], a['thumb_03_r']; d = unit(t3 - t2); u = np.array([-.2, .55, .8]); return t1, t2, t3, d, unit(u - d * (u @ d))


def right(p): return p * [-1, 1, 1] if p[:, 0].mean() > 0 else p


def glove_shape(p):
    q = np.where(p[:, :1] > 0, -1, 1) * p[:, :1]; q = np.concatenate([q, p[:, 1:]], 1); d = -q[:, 0]; t1, t2, t3, td, tu = thumb(); z = q[:, 2]; cut = np.where(z > -.0295, .7475, np.where(z > -.055, .7485, np.where(z > -.0772, .7435, .7345))); w = q - t2; a = w @ td; off = np.linalg.norm(w - a[:, None] * td, axis=1); th = (off < np.where(a > .012, .0175, .024)) & (q[:, 1] < 1.3985) & (a > -.002); s = np.minimum(d - .584, np.where(th, .0205 - a, cut - d)); return np.where(d < .5, -.2, s)


def hand_side(p):
    """> 0 back of the hand and of the fingers, < 0 palm"""
    return p[:, 1] - np.interp(np.abs(p[:, 0]), [.58, .64, .70, .73, .76], [1.4175, 1.4150, 1.4135, 1.4140, 1.4140])


def thumb_axes(p):
    """along the thumb from its second joint, across it, and up (the nail side)"""
    q = np.concatenate([-np.abs(p[:, :1]), p[:, 1:]], 1); _, t2, _, td, tu = thumb(); w = q - t2; return w @ td, w @ np.cross(td, tu), w @ tu


def thumb_in(p):
    """> 0 inside the seam that sets in the thumb"""
    a, v, u = thumb_axes(p); r = .0225 - np.hypot(v, u); a = a + .0045; h = np.clip(.5 + .5 * (r - a) / .008, 0, 1); return a * h + r * (1 - h) - .008 * h * (1 - h)


FOUR = ('index', 'middle', 'ring', 'pinky')
KNUCKLES = np.array([-.0295, -.0548, -.0772])                                        # the gaps between the four fingers


def loops(p):
    """how far down the arm the seam between hand and finger loops lies"""
    return .7315 - .0070 * s_(-.0752, -.0790, p[:, 2])


def pads(p):
    """raised pads on the back of the hand: four knuckle cushions and the hand plate, > 0 inside. Third: distance to the gap between two cushions"""
    d, z = np.abs(p[:, 0]), p[:, 2]; up = hand_side(p); mid = .7125 - np.abs(z + .045) * .10; box = lambda u, v, a, b, r: r - (np.hypot(np.maximum(np.abs(u) - a + r, 0), np.maximum(np.abs(v) - b + r, 0)) + np.minimum(np.maximum(np.abs(u) - a + r, np.abs(v) - b + r), 0)); k = box(d - mid, z + .0485, .0185, .0450, .008); h = box(d - .6660, z + .050, .0205, .034, .009); no = np.minimum(up - .0035, loops(p) - .0010 - d); return np.minimum(k, no), np.minimum(h, no), np.min(np.abs(z[:, None] - KNUCKLES), 1)


def knuckle(p):
    """how far a place goes along when the fingers close: 0 on the back of the hand, 1 on the finger, an even bend over seven centimetres"""
    a = body().at; J = np.array([a[f + '_01_r'] for f in FOUR[::-1]]); x = (np.abs(p[:, 0]) - np.interp(p[:, 2], J[:, 2], -J[:, 0]) + .006) / .024; S = lambda x: np.where(x < -1, 0, np.where(x > 1, x, (np.minimum(x, 1) + 1) ** 2 / 4)); return S(x + .5) - S(x - .5)


@functools.lru_cache(None)
def loop_hems():
    """the hems of the four finger loops of her right hand: a tree of their places across the fingers, how far down the arm they lie, and how much the skin there already goes along with the middle joint"""
    l = body().lv[2]; c, jn = l['c'], body().jn; k = (np.abs(glove_shape(c)) < .0012) & (c[:, 0] < -.725); return cKDTree(c[k, 1:]), -c[k, 0], l['w'][k][:, [jn.index(f'{f}_{j}_r') for f in FOUR for j in ('02', '03')]].sum(1)


def follow(p, w):
    """the weights of the leather. The pack bends a finger within twelve millimetres and leather lies seventeen over the joint, there it would stretch to six times its length. So it bends evenly over the knuckles, takes up the bend of the middle joint on the whole way to the hem of its loop. At the hems and on the palm side, where it is thin, it goes exactly with the skin"""
    a_, jn = body().at, body().jn; out = w.copy(); J = np.array([a_[f + '_01_r'] for f in FOUR[::-1]]); tree, far_, bent = loop_hems()
    for S, sg in (('r', -1), ('l', 1)):
        m = np.nonzero((p[:, 0] * sg > .60) & (glove_shape(p) > 0))[0]; o = w[m]; q = p[m]; d, z = np.abs(q[:, 0]), q[:, 2]; F = np.array([n.endswith('_' + S) and n.split('_')[0] in FOUR for n in jn]); T = np.array([n.startswith('thumb') and n.endswith('_' + S) for n in jn]); H = np.zeros_like(o); H[:, jn.index('hand_' + S)] = 1
        g = [s_(k - .008, k + .008, z) for k in KNUCKLES]; lane = np.clip(np.stack([g[0], g[1] - g[0], g[2] - g[1], 1 - g[2]], 1), 0, 1); L = np.zeros_like(o); L[:, [jn.index(f'{f}_01_{S}') for f in FOUR]] = lane / lane.sum(1, keepdims=True)          # on the back of the hand the four fingers melt into each other
        a = o[:, F].sum(1, keepdims=True); far = .02 * s_(.6, .95, a); up = s_(.7160, .7315, d)[:, None]; fing, back = (o * F + .02 * L) / (a + .02) * up + L * (1 - up), (o * ~F + far * H) / np.maximum(1 - a + far, 1e-9)
        r, i = tree.query(q[:, 1:], k=6); k = 1 / np.maximum(r, 2e-4) ** 2; k = k / k.sum(1, keepdims=True); x = np.interp(z, J[:, 2], -J[:, 0]) - .010; part = (bent[i] * k).sum(1) * np.clip((d - x) / ((far_[i] * k).sum(1) - x), 0, 1.3) ** 1.5
        for f in FOUR: c = [jn.index(f'{f}_{j}_{S}') for j in ('01', '02', '03')]; all_ = fing[:, c].sum(1); fing[:, c] = np.stack([all_ * (1 - part), all_ * part, 0 * part], 1)
        k = (knuckle(q) * (1 - s_(.2, .6, o[:, T].sum(1))))[:, None]; out[m] = o + (fing * k + back * (1 - k) - o) * (s_(.0005, .0030, glove_shape(q)) * s_(-.004, .004, hand_side(q)))[:, None]
    return out


@functools.lru_cache(None)
def fist():
    """how far the three joints of each finger close in the shape `fist` of src/anim/hands.ts, in radians: {finger: (first, second, third)}"""
    s = open(os.path.join(C.ROOT, 'src', 'anim', 'hands.ts')).read(); q = np.array(re.findall(r'-?\d*\.?\d+', re.search(r'\bfist: \[(.+?)\],?\s*\]', s, re.S).group(1)), float).reshape(15, 4); return {f: 2 * np.arccos(np.abs(q[3 + 3 * i:6 + 3 * i, 3])) for i, f in enumerate(FOUR)}


def clench(v, w):
    """where places with the weights w lie when both hands are fists: the joints of the pack, each closed as far as in the game"""
    jn, B = body().jn, body().bind; out = v * (1 - w[:, [n.split('_')[0] in FOUR for n in jn]].sum(1, keepdims=True))
    for S in 'rl':
        for f in FOUR:
            chain = [(B[f'{f}_{j}_{S}'], a) for j, a in zip(('01', '02', '03', '04_leaf'), [*fist()[f], 0])]
            for i in range(4):
                q = v
                for M, a in chain[i::-1]: X = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]); q = (q - M[:3, 3]) @ (M[:3, :3] @ X @ M[:3, :3].T).T + M[:3, 3]
                out = out + q * w[:, [jn.index(f'{f}_{("01", "02", "03", "04_leaf")[i]}_{S}')]]
    return out


FIST = [(.624, -.092, .627, -.05, .623, -.012, .0026, .0012), (.633, -.096, .637, -.06, .634, -.030, .0024, .0010), (.642, -.070, .645, -.045, .641, -.015, .0022, .0008), (.690, -.094, .693, -.070, .689, -.050, .0018, .0006), (.691, -.044, .6935, -.028, .690, -.008, .0018, .0006)]                  # folds on the back: (along the arm, across) three times, width, height
PALM = [(.7255, -.092, .7235, -.055, .7265, -.012, .0022, .0011), (.7195, -.088, .7180, -.060, .7200, -.034, .0020, .0008), (.706, -.090, .699, -.062, .702, -.030, .0024, .0011), (.697, -.022, .681, -.046, .650, -.050, .0026, .0013), (.690, -.018, .672, -.036, .646, -.038, .0020, .0008), (.628, -.088, .631, -.055, .627, -.020, .0026, .0012), (.638, -.080, .641, -.055, .638, -.030, .0022, .0008), (.712, -.070, .694, -.076, .676, -.074, .0018, .0006)]


def gloves():
    b = body(); import clothes_metal as ME; soft = lambda k, w: 1 - (1 - np.clip(k / w, 0, 1)) ** 2
    def lift(p, s): k, h, gap = pads(p); d = np.abs(p[:, 0]); return .0015 + .0046 * (1 - s_(.618, .640, d)) + .0054 * soft(k, .0048) * (1 - .72 * bell(gap, .0021)) + .0019 * soft(h, .0026) + .0009 * (1 - s_(.0042, .0056, glove_shape(p))) + .0012 * bell(np.hypot(d - .727, p[:, 2] + .0755), .0045)
    finger = np.array([-.0175, -.0432, -.0678, -.0880]); s = Sheet('leather_gloves', 2048); hem = lambda p: glove_shape(p) < .0015; own = {}
    def lay(p, name):
        L_ = p[:, 0].mean() > 0; back = 'back' in name; sg = 1 if back != L_ else -1; d = np.abs(p[:, 0])
        if 'thumb' in name: a, v, u = thumb_axes(p); return np.stack([np.arctan2(v, u) * .0115 * (1 if L_ else -1), a], 1) if back else np.stack([np.arctan2(-v, -u) * .0115 * (1 if L_ else -1), a], 1)
        if 'finger' in name: z = finger[np.argmin(np.abs(finger - p[:, 2].mean()))]; return np.stack([np.arctan2(p[:, 2] - z, (p[:, 1] - 1.4145) * (1 if back else -1)) * .0095 * sg, d], 1)
        return np.stack([p[:, 2] * sg, d], 1)
    for side in (-1, 1):
        mine = lambda p, side=side: np.where(p[:, 0] * side > 0, glove_shape(p), -.2); hand = lambda p, mine=mine: np.minimum.reduce([mine(p), -thumb_in(p), loops(p) - np.abs(p[:, 0])]); fing = lambda p, mine=mine: np.minimum(mine(p), np.abs(p[:, 0]) - loops(p)); thb = lambda p, mine=mine: np.minimum(mine(p), thumb_in(p)); up = lambda p: thumb_axes(p)[2]; own[side] = hand, fing, thb
        for shape, g, n in ((hand, hand_side, ''), (fing, hand_side, 'finger'), (thb, up, 'thumb')): sew(s, shape, lift, [(g, n + 'back', n + 'palm')], lay, extra=lambda p, g=g: np.stack([*pads(p)[:2], glove_shape(p), g(p)], 1), lip=dict(t=.0022, round_=.0009), level=2, hem=hem, carry=follow, soft=True)      # the same fine surface for all three, so that both sides of a seam share every point
    names = len(s.p); close_lips(s.p)
    for side, n in ((-1, 'r'), (1, 'l')):                                             # wrist strap that runs back through a small steel buckle
        L = Limb(b, b.at['hand_' + n] - [side * .06, 0, 0], b.at['hand_' + n] + [side * .02, 0, 0], ('lowerarm_' + n, 'hand_' + n), front=(0, 1, 0), rows=40, cols=96, limit=.07, smooth=(4, 3)); only = ['lowerarm_' + n, 'hand_' + n]; prof = lambda w, t, z=0.: [(-w, z - .0022), (-w - .0003, z + t * .5), (-w + .0010, z + t * .95), (0, z + t * 1.05), (w - .0010, z + t * .95), (w + .0003, z + t * .5), (w, z - .0022)]; mid, base = .0365, .0068
        th = np.linspace(0, TAU, 45)[:-1]; ln = L.place(np.full(44, mid), th, base); v, f, m, _ = band(ln, L.out(ln), prof(.0130, .0022), True); s.add('strap' + n, v, f, m, w=b.weights(v, only=only), x=np.zeros((len(v), 4)))
        th = np.linspace(-1.70, .30, 20); ln = L.place(np.full(20, mid), th, base); w_ = .0112 * np.clip(np.minimum((np.arange(20) + .35) / 1.8, 1), 0, 1) ** .5; v, f, m, _ = band(ln, L.out(ln), np.stack([np.array(prof(max(q, .002), .0021, .0021)) for q in w_])); s.add('tongue' + n, v, f, m, w=b.weights(v, only=only), x=np.zeros((len(v), 4)))
        r = outline([(-.0152, -.0105), (-.0152, .0105), (.0152, .0105), (.0152, -.0105)], True, .0034); rad = np.linalg.norm(L.place(mid, .12, base) - L.place(mid, .08, base)) / .04; r = np.sign(r) * np.minimum(np.abs(r * 1.14), [.0152, .0105]); ln = L.place(mid + r[:, 0], .24 + r[:, 1] / rad, base + .0026 + .0019 * s_(.002, -.007, r[:, 1])); v, f, m, _ = band(ln, L.out(ln), [(np.cos(a_) * .0016, np.sin(a_) * .0014) for a_ in np.linspace(-np.pi, np.pi, 7)], True); s.add('buckle' + n, v, f, m, w=b.weights(v, only=only), x=np.ones((len(v), 4)))
    s.pack(); rim = border(glove_shape, lift); s.edge = rim; b.cover('gloves', glove_shape(b.lv[1]['c']), rim[0], .007, .009); join = lambda ls: (np.concatenate([l[0] for l in ls]), np.concatenate([l[1] for l in ls])); kl, hl = (line(glove_shape, lambda p, i=i: pads(p)[i], lift) for i in (0, 1)); H = [own[i][0] for i in (-1, 1)]; F_ = [own[i][1] for i in (-1, 1)]; T_ = [own[i][2] for i in (-1, 1)]; sl = join([line(q, hand_side, lift) for q in H + F_] + [line(q, lambda p: thumb_axes(p)[2], lift) for q in T_]); tl = join([line(glove_shape, thumb_in, lift)]); fl = line(glove_shape, lambda p: np.abs(p[:, 0]) - loops(p), lift); le, pa = scan('brown_leather'), scan('fabric_leather_02'); hard = np.array([i >= names for i in range(len(s.p))]); steel_ = np.array(['buckle' in p['name'] for p in s.p])
    def paint(q):
        hd, st = hard[q.id], steel_[q.id]; k, hp, ins, up = (np.where(hd, -9., a) for a in q.x.T[:4]); d = np.abs(q.P[:, 0]); z = q.P[:, 2]; M = q.M + np.stack([0 * d, .014 * knuckle(q.P) * ~hd], 1); g = le.at(M, 1 / q.px, scale=.40); g2 = pa.at(M, 1 / q.px, scale=.40); palm = (up < 0) & ~hd; bk = (up > 0) & ~hd; gap = np.min(np.abs(z[:, None] - KNUCKLES), 1); kp, hh = s_(-.0002, .0003, k) * bk, s_(-.0002, .0003, hp) * bk; ds, as_ = q.near(sl); dt, at_ = q.near(tl); df, af = q.near(fl); dk, ak = q.near(kl); dh, ah = q.near(hl); ds, dt, df, dk, dh = (np.where(hd, 9., a) for a in (ds, dt, df, dk, dh)); e = np.where(hd, 9., q.edge)
        h = q.noise(.010, 2, 3) * .00025; F = np.zeros(len(d)); F[bk] = folds(d[bk], z[bk], FIST, 3); F[palm] = folds(d[palm], z[palm], PALM, 4); F = F * (1 - kp); h = h + F + creases(d, z, .0030, 63, .3) * (bell(d - .632, .010) * .8 + bell(d - .7235, .006) * palm + bell(hp + .003, .004) * .4) * (1 - kp) * .0006
        h = h - kp * bell(gap, .0009) * .0008; th = np.zeros(len(d))
        for dd, aa, at, ok in ((k, ak, .0021, kp > .5), (hp, ah, .0020, hh > .5), (ds, as_, .0024, ~hd), (dt, at_, .0022, ~hd), (df, af, .0019, ~hd), (np.abs(gap), d, .0030, kp > .5)): f1, m1 = stitches(q, np.where(ok, dd, 9.), aa, at, .0027, .00042, .00040); h = h + f1 * .9; th = np.maximum(th, m1)
        for dd, w_, a_ in ((ds, .0007, .0009), (dt, .0007, .0009), (df, .0006, .0007), (dk, .0008, .0008), (dh, .0007, .0006)): h = h - bell(dd, w_) * a_
        h = h - bell(ins - .0052, .0006) * .0007 * ~hd; f1, m1 = stitches(q, e, q.along, .0036, .0027, .00042, .00040); h = h + f1; th = np.maximum(th, m1); w_ = q.M[:, 1]; lo_, hi_ = .0045, .0245; ew = np.minimum(np.abs(w_ - lo_), np.abs(w_ - hi_)); f1, m1 = stitches(q, np.where(hd & ~st, ew, 9.), q.M[:, 0], .0, .0030, .00045, .00040); h = h + f1; th = np.maximum(th, m1 * (hd & ~st))
        fine = q.noise(.0011, 91, 3); n1 = q.noise(.009, 9, 4); n2 = q.noise(.0035, 92, 3); lines_ = np.clip(1 - np.abs(q.noise(.0022, 93, 2, squash=(.14, 1, 1))) * 7, 0, 1); top_ = bell(d - .7165, .0105) * s_(.0015, .0060, gap); wr = np.clip(q.curve(h, 3) * .55 + n1 * .5 - .30, 0, 1); hem_ = s_(.0022, .0004, np.where(hd, np.minimum(np.abs(w_ - .0026), np.abs(w_ - .0266)), e)); hem_ = np.maximum(hem_, bell(k - .0012, .0011) * kp * .8); hem_ = np.maximum(hem_, bell(hp - .0008, .0008) * hh * .6)
        rub = s_(.44, .80, kp * top_ * .70 + hem_ * .46 + hh * (.16 + .30 * bell(np.hypot((d - .674) * 1.3, z + .048), .020)) + fine * .26 + n2 * .22 + n1 * .16 + lines_ * .10 * kp); thru = s_(.80, 1.02, kp * top_ * .70 + fine * .34 + n2 * .26 + n1 * .20); heel = palm * np.clip(bell(d - .655, .020) + bell(d - .717, .011) + bell(d - .738, .010), 0, 1); shiny = heel * np.clip(.75 + q.noise(.02, 72, 3) * .6, 0, 1); grime = np.clip((1 - q.ao) * .7 + bell(ds, .0025) * .4 + bell(dt, .0025) * .4 + bell(dk + (k > 0) * 9, .0025) * .6 + np.clip(-F / .0008, 0, 1) * .4, 0, 1)
        base = np.where(palm[:, None], lin(56, 48, 42), np.where((kp > .5)[:, None], lin(46, 44, 43), np.where((hh > .5)[:, None], PETROL * .72, lin(50, 48, 47)))); tone = np.where(palm, g2[:, 0], g[:, 0]); col = base * (1 + .28 * q.noise(.04, 74, 3)[:, None]) * (.66 + .34 * np.clip(tone, .2, 1.8))[:, None]; col = mix(col, np.where(palm[:, None], lin(84, 72, 61), lin(74, 70, 66)), wr * .35 + shiny * .28); col = mix(col, lin(82, 76, 70), rub * .62); col = mix(col, lin(112, 101, 89), thru * .55); col = col * (1 - .45 * grime)[:, None]; col = mix(col, DUST, np.clip(q.noise(.03, 76, 4) - .05, 0, 1) * (.20 + .14 * hh)); col = col * (1 - .22 * hh * s_(.1, .6, n1))[:, None]; blood = np.clip(q.noise(.012, 77, 4) * 1.8 - .85 + top_ * kp * .35, 0, 1); col = mix(col, lin(52, 20, 16), blood * .45); col = mix(col, lin(96, 98, 98), th * .50); sc, sr = ME.steel(q, up=(1, 0, 0)); col = np.where(st[:, None], sc * .8, col)
        sl_ = np.where(palm[:, None], g2[:, 1:3] * .55, g[:, 1:3] * .40) * (1 - rub * .5)[:, None]; return dict(color=col, rough=np.where(st, sr, np.clip(.60 + g[:, 3] * .3 + n1 * .06 + wr * .12 + rub * .18 - shiny * .22 + grime * .10 + (hh > .5) * .08, .26, .95)), metal=st * 1., height=np.where(st, 0, h), slope=np.where(st[:, None], 0, sl_), cavity=np.where(st, 1, 1 - np.clip(-q.curve(h, 2), 0, 1) * .35))
    return finish(s, paint, around(s), b, far=.03, ao_step=4, goal=7000, also=clench)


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
        for v, f, uv, kind in ME.knife(): p = np.stack([v[:, 0] * c - v[:, 1] * s1, v[:, 0] * s1 + v[:, 1] * c], 1); X, Y = x + dx - p[:, 0], .6950 + dy + p[:, 1]; w = at(X, Y, .0034 + .0022 + v[:, 2]); n = C.normals(w, f); f = f if (n * normal(X, Y)).sum(1).mean() > 0 or kind else f; g = C.normals(w, f); f = f if kind or (g * normal(X, Y)).sum(1).mean() > 0 else f[:, ::-1]; f = f[:, ::-1] if kind and ((welded(w, f) * (w - w.mean(0))).sum(1).mean() < 0) else f; M.add(f'blade{i}{kind}', w, f, uv, hem=np.full(len(w), kind == 1), w=one(w), x=np.stack([v[:, 0], v[:, 1]], 1))
    for i, (x, y) in enumerate([(-.0525, .7515), (.0525, .7515), (-.0525, .6225), (.0525, .6225), (-.0540, .7240), (.0540, .7240)]): X, Y = np.array([x]), np.array([y]); p, n = at(X, Y, .0062 if i > 3 else .0052 if i > 1 else .0036)[0], normal(X, Y)[0]; v, f, uv = ME.stud(p, n, .0040); M.add(f'stud{i}', v, f, uv, w=one(v), x=np.zeros((len(v), 2)) + 1)
    prof = lambda w, t, z=0.: [(-w, z - .0026), (-w - .0003, z + t * .5), (-w + .0011, z + t * .95), (0, z + t * 1.04), (w - .0011, z + t * .95), (w + .0003, z + t * .5), (w, z - .0026)]
    for i, (y, tilt) in enumerate(((.7470, .006), (.6420, -.004))):                  # two straps round the thigh, over the cloth
        th = np.linspace(0, TAU, 57)[:-1]; line_ = lambda th, out: T.place(y0 - y + tilt * np.cos(th - .6), th, out); under = np.exp(-((((th - mid + np.pi) % TAU) - np.pi) / .72) ** 6); ln = line_(th, .0026 + .0008 * (1 - under)); v, f, m, _ = band(ln, T.out(ln), prof(.0125, .0026), True); w = b.weights(v, only=['thigh_r', 'calf_r', 'pelvis']); H.add(f'strap{i}', v, f, m, w=w, x=np.full((len(v), 1), 3.)); bk = np.radians(8.)
        th = np.linspace(bk - .62, bk + .14, 14); ln = line_(th, .0036); wd = .0108 * np.clip((np.arange(14) + .3) / 2.2, 0, 1) ** .5; v, f, m, _ = band(ln, T.out(ln), np.stack([np.array(prof(max(q, .002), .0024, .0022)) for q in wd])); H.add(f'end{i}', v, f, m, w=b.weights(v, only=['thigh_r', 'calf_r', 'pelvis']), x=np.full((len(v), 1), 4.)); th = np.linspace(bk - .36, bk - .30, 3); q = np.array([(-.0150, -.0006), (-.0150, .0072), (0, .0080), (.0150, .0072), (.0150, -.0006)]); ln = line_(np.linspace(bk - .40, bk - .29, 4), .0022); v, f, m, _ = band(ln, T.out(ln), q); H.add(f'loop{i}', v, f, m, w=b.weights(v, only=['thigh_r', 'calf_r', 'pelvis']), x=np.full((len(v), 1), 5.)); sq = outline([(-.0165, -.0125), (-.0165, .0125), (.0165, .0125), (.0165, -.0125)], True, .0030); c = line_(np.array([bk]), .0052)[0]; r = T.radius(y0 - y, bk); ln = T.place(y0 - y + tilt * np.cos(bk - .6) + sq[:, 0], bk + sq[:, 1] / r, .0068); v, f, m, _ = band(ln, T.out(ln), [(np.cos(a_) * .0019, np.sin(a_) * .0016) for a_ in np.linspace(-np.pi, np.pi, 7)], True); M.add(f'buckle{i}', v, f, m, w=b.weights(v, only=['thigh_r', 'calf_r', 'pelvis']), x=np.zeros((len(v), 2)) + 2)
        ln = T.place(np.full(6, y0 - y + tilt * np.cos(bk - .6)), np.linspace(bk - .145, bk + .145, 6), np.array([.0072, .0090, .0092, .0090, .0084, .0076])); v, f, m, _ = band(ln, T.out(ln), [(np.cos(a_) * .0013, np.sin(a_) * .0012) for a_ in np.linspace(-np.pi, np.pi, 6)]); M.add(f'pin{i}', v, f, m, w=b.weights(v, only=['thigh_r', 'calf_r', 'pelvis']), x=np.zeros((len(v), 2)) + 3)
    H.pack(); M.pack(); pts = [even(e, .001, False)[0] for e in E]; H.edge = np.concatenate(pts), np.concatenate([np.arange(len(p)) * .001 for p in pts]); le = scan('brown_leather'); pa = scan('fabric_leather_02')
    def paint(q):
        k = q.x[:, 0]; g = pa.at(q.M, 1 / q.px, scale=.42); slab_ = k < 2.5; e = np.where(slab_, q.edge, np.minimum(np.abs(q.M[:, 1] - .0036), np.abs(q.M[:, 1] - .0310))); st = np.abs(q.M[:, 1] - np.where(k == 3, .0177, .0150)); strap = (k == 3) | (k == 4); h = q.noise(.012, 2, 3) * .0003 + creases(q.M[:, 1], q.M[:, 0], .0034, 62, .3) * strap * .0003; f1, m1 = stitches(q, np.where(slab_, q.edge, 9.), q.along, .0040, .0036, .0005, .0005); half = np.where(k == 3, .0098, .0080); f2, m2 = stitches(q, np.where(strap, np.abs(st - half), 9.), q.M[:, 0], .0, .0036, .0005, .0004); h = h + f1 + f2; th = np.clip(m1 + m2, 0, 1); x, y = q.M[:, 0], -q.M[:, 1]; gaps = np.min(np.abs(x[:, None] - (xs[:-1] + xs[1:]) / 2), 1); pk = (k == 1) | (k == 2); f3, m3 = stitches(q, np.where(pk, np.abs(gaps - .0008), 9.), y, .0, .0036, .0005, .0005); h = h + f3 - pk * bell(gaps, .0016) * .0007; th = np.maximum(th, m3); holes = np.where(k == 4, np.hypot((q.M[:, 0] % .012) - .006, st), 9.); h = h - s_(.0022, .0014, holes) * .0014
        fine = q.noise(.0013, 91, 3); n1 = q.noise(.010, 9, 4); n2 = q.noise(.004, 92, 3); lip = np.where(slab_, q.edge, np.maximum(half + .0030 - st, 0)); wr = np.clip(q.curve(h, 3) * .55 + n1 * .5 - .30, 0, 1); hem_ = s_(.0024, .0003, lip); rub = s_(.44, .82, hem_ * .52 + bell(gaps - .0085, .0035) * (k == 1) * .22 + fine * .26 + n2 * .24 + n1 * .20); thru = s_(.80, 1.05, hem_ * .60 + fine * .36 + n2 * .28 + n1 * .20); scr = np.clip(1 - np.abs(q.noise(.0035, 72, 2, squash=(1, .10, 1))) * 14, 0, 1) * s_(.15, .5, q.noise(.025, 73, 2)); grime = np.clip((1 - q.ao) * .8 + pk * bell(gaps, .0022) * .5 + bell(st - half, .0016) * strap * .3, 0, 1)
        col = np.where(pk[:, None], lin(39, 36, 34), np.where((k == 0)[:, None], lin(30, 29, 29), lin(42, 37, 34))) * (1 + .28 * q.noise(.05, 74, 3)[:, None]) * (.66 + .34 * np.clip(g[:, :1], .2, 1.8)); col = mix(col, lin(76, 66, 57), wr * .35 + scr * .30); col = mix(col, lin(84, 72, 61), rub * .60); col = mix(col, lin(116, 100, 84), thru * .55); col = col * (1 - .45 * grime)[:, None]; col = mix(col, DUST, np.clip(q.noise(.035, 76, 4) + .0, 0, 1) * .20); col = mix(col, lin(98, 95, 88), th * .50); col = col * (1 - .75 * s_(.0022, .0014, holes))[:, None]
        return dict(color=col, rough=np.clip(.56 + g[:, 3] * .35 + n1 * .06 + wr * .12 + rub * .16 + grime * .10, .28, .95), height=h, slope=g[:, 1:3] * .55, cavity=1 - np.clip(-q.curve(h, 2), 0, 1) * .35)
    def metal(q):
        kind = np.array([0 if n.startswith('blade') and n[-1] == '0' else 1 for n in q.names])[q.id]; bx, by = q.x[:, 0], q.x[:, 1]; bl = kind == 0; col, rough = ME.steel(q); y = by + .064; grind = (y < .078) & bl; ww = np.interp(y, [0, .004, .012, .024, .038, .052, .064, .0735, .08], [.0003, .0022, .0048, .0074, .0088, .0086, .0074, .0056, .0043]); ed = ww - np.abs(bx); hair = C.noise(np.stack([bx * .04, y, q.id * .3], 1), .00055, 81, 2); wide = C.noise(np.stack([bx * .05, y, q.id * .7], 1), .0040, 82, 2); shine = s_(.00150, .00060, ed) * grind; nick = np.clip(C.noise(np.stack([bx * .5, y, q.id * .9], 1), .0024, 83, 2) * 3 - 1.4, 0, 1) * shine; smear = np.clip(q.noise(.010, 84, 4) * 1.2 + .1, 0, 1)
        dark = lin(58, 61, 65) * (1 + .16 * hair + .16 * wide)[:, None] * (1 - .30 * smear)[:, None]; dark = np.where((bl & ~grind)[:, None], lin(38, 40, 43) * (1 + .4 * q.noise(.006, 85, 3))[:, None], dark); c = np.where(bl[:, None], mix(dark, lin(190, 195, 200) * (1 - nick * .5)[:, None], shine), col * .80); r = np.where(bl, np.where(grind, .40 + hair * .07 + smear * .12, .52 + q.noise(.006, 86, 3) * .12) * (1 - shine) + shine * (.20 + nick * .3), rough); return dict(color=np.clip(c, .01, 1), rough=np.clip(r, .12, .9), metal=np.ones(len(bx)), height=np.where(grind, hair * .000008 - nick * .00015 - bell(ed - .0016, .0003) * .00005, 0), slope=None)
    env = around(H, M); finish(H, paint, env, b, name='strap', far=.03, ao_step=3, goal=2800); return finish(M, metal, env, b, name='blades', far=.03, ao_step=2, goal=2200, keep_hems=True)


if __name__ == '__main__':
    fetch(); t = time.time()
    for n in [a for a in sys.argv[1:] if a in globals()] or ['blades', 'top', 'gloves', 'leggings', 'wraps']: globals()[n](); print(n, 'done after', round(time.time() - t), 's')
