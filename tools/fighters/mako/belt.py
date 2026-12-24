"""The wide lifting belt, its tail and keeper, and the two-prong roller buckle. Everything is built flat (s along, t up, o outward) and then wrapped around the waist."""
from trousers import *

HALF_F, HALF_B, THICK = .0375, .055, .0076       # a weight lifting belt: half its height at the buckle and at the back, how thick the leather is
MID_F, MID_B = -.0035, .0090                     # its middle line there, from the height of the belt
def wide(a): return smooth(np.radians(38), np.radians(122), np.abs(a))      # 0 around the buckle, 1 from the hips to the back


class Waist:
    """The way around the trousers at belt height, with the hollows bridged, because thick leather does not follow them."""
    def __init__(s):
        s.man = Man(); raw = load('body'); on = np.isin(raw['w'].argmax(1), [IX[n] for n in LOW]); f = tris(raw['q']); v, T = np.concatenate([s.man.v, raw['v']]), np.concatenate([s.man.f, f[on[f].all(1)] + len(s.man.v)])      # the rounded and the plain body, whichever reaches further
        drawn = None
        if os.path.exists(CACHE + '/part_torso.npz'):      # and the skin as it is drawn, with its muscles
            d = np.load(CACHE + '/part_torso.npz', allow_pickle=True); q = d['tri'].reshape(-1, 3); q = q[~covered(s.man)[cKDTree(raw['v']).query(d['v'], k=4)[1]].all(1)[q].all(1)]; q = q[(d['v'][q][:, :, 1].min(1) > s.man.belt - .06) & (d['v'][q][:, :, 1].max(1) < s.man.belt + .24)]; v, T = np.concatenate([v, d['v']]), np.concatenate([T, q + len(v)]); drawn = T[-len(q):]
        p = v[np.abs(v[:, 1] - s.man.belt) < .02]
        s.c = np.array([(p[:, 0].min() + p[:, 0].max()) / 2, 0.]); s.a = np.linspace(-np.pi, np.pi, 361); s.y = np.linspace(s.man.belt - .09, s.man.belt + .16, 26); d = np.stack([np.cos(s.a), np.sin(s.a)], 1); R, S = np.zeros((26, 361)), np.zeros((26, 361)); s.up = s.man.climb(np.stack([s.man.cx + d[:, 0], 0 * s.a, d[:, 1]], -1))
        def reach(tri, y):       # how far the body reaches in each direction: its hull, and the skin itself
            p = outline(v, tri, y) - s.c; h = (d @ p.reshape(-1, 2).T).max(1); return np.array([(h / np.maximum(d @ d[k], 1e-3))[d @ d[k] > .05].min() for k in range(361)]), around(p, s.a)
        for i, y in enumerate(s.y): R[i], S[i] = reach(T, y)
        behind = smooth(np.radians(70), np.radians(125), np.abs(s.a)); bare = smooth(-.004, .020, s.y[:, None] - s.man.top - s.up) * behind; even_ = lambda x: ndimage.gaussian_filter1d(x, 3, axis=-1, mode='wrap'); R -= .52 * behind * even_(R - S)
        if drawn is not None:       # above the cloth, in the small of the back, only the drawn skin counts, and the worn leather gives way into the furrow of the spine
            for i in np.flatnonzero(bare.max(1) > 0): h, k = reach(drawn, s.y[i]); R[i] += (h - .72 * even_(h - k) - R[i]) * bare[i]
        soft = lambda a, b: ndimage.gaussian_filter(np.concatenate([a[:, :-1]] * 3, 1), b, mode='nearest')[:, 360:721]; s.R = soft(R, (1.0, 5)); s.R += soft(ndimage.maximum_filter(np.maximum(R - s.R, 0), (3, 9)), (1., 4)); s.R += (.0074 - .0044 * bare) * np.sqrt(1 + np.gradient(s.R, s.y, axis=0) ** 2); s.hoop = Hoop(s.man); s.lean = np.sqrt(1 + np.gradient(s.R, s.y, axis=0) ** 2)
        near = [(v, T if drawn is None else drawn)] + ([(load('part_trousers')['v'], load('part_trousers')['tri'].reshape(-1, 3))] if os.path.exists(CACHE + '/part_trousers.npz') else []); s.B = np.stack([around(np.concatenate([outline(a, b, y) for a, b in near]) - s.c, s.a) for y in s.y])      # where skin and cloth really are
        m = s.mid(s.a); s.t = np.linspace(-.09, .09, 73); s.Y = np.zeros((73, 361))       # the height at the way t up the leather, measured along it
        for k in range(361):
            y = np.linspace(s.y[0], s.y[-1], 251); r = np.interp(y, s.y, s.R[:, k]); w = np.r_[0, np.cumsum(np.hypot(np.diff(y), np.diff(r)))]; s.Y[:, k] = np.interp(s.t + np.interp(m[k], y, w), w, y)
        s.Y = ndimage.gaussian_filter(np.concatenate([s.Y[:, :-1]] * 3, 1), (0, 11))[:, 360:721]          # the edges run without a corner
        r = s.look(s.R, m, s.a); p = np.stack([s.c[0] + d[:, 0] * r, m, s.c[1] + d[:, 1] * r], 1); e = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; s.L = e[-1]; s.s = e - np.interp(0, s.a, e)
    def look(s, table, y, a): return ndimage.map_coordinates(table, [np.clip((y - s.y[0]) / (s.y[1] - s.y[0]), 0, 25), (a + np.pi) / (2 * np.pi) * 360], order=1, mode='nearest')
    def high(s, a, t): return ndimage.map_coordinates(s.Y, [np.clip((t - s.t[0]) / (s.t[1] - s.t[0]), 0, 72), (a + np.pi) / (2 * np.pi) * 360], order=1, mode='nearest')
    def mid(s, a): return s.man.belt + MID_F + (MID_B - MID_F) * wide(a) + np.interp(a, s.a, s.up)
    def half(s, a): return HALF_F + (HALF_B - HALF_F) * wide(a)
    def gap(s, q):
        """How far skin or cloth lies inside the ring at (s, t)."""
        a = np.interp((q[..., 0] + s.L / 2) % s.L - s.L / 2, s.s, s.a); y = s.high(a, q[..., 1]); return s.look(s.R - s.B, y, a) / s.look(s.lean, y, a)
    def on(s, q):
        """(s, t, o) in metres to a point in space. t is measured from the middle of the belt."""
        q = np.asarray(q, float); si = (q[..., 0] + s.L / 2) % s.L - s.L / 2; a = np.interp(si, s.s, s.a); y = s.high(a, q[..., 1])
        def pt(a_, y_): a_ = (a_ + np.pi) % (2 * np.pi) - np.pi; r = s.look(s.R, y_, a_); return np.stack([s.c[0] + np.cos(a_) * r, y_, s.c[1] + np.sin(a_) * r], -1)
        n = unit(np.cross(pt(a + .02, y) - pt(a - .02, y), pt(a, y + .006) - pt(a, y - .006))); n *= np.sign((n * np.stack([np.cos(a), 0 * a, np.sin(a)], -1)).sum(-1, keepdims=True)); return pt(a, y) + n * q[..., 2:3]


def around(p, a):
    """How far the segments p of a cut reach from the middle in the directions a."""
    p = (p[:, :1] + (p[:, 1:] - p[:, :1]) * np.linspace(0, 1, 12)[None, :, None]).reshape(-1, 2); k = np.round((np.arctan2(p[:, 1], p[:, 0]) + np.pi) / (2 * np.pi) * 360).astype(int); r = np.zeros(361); np.maximum.at(r, k, np.hypot(*p.T)); r[0] = r[360] = max(r[0], r[360]); on = r > 0; return np.interp(a, a[on], r[on])


def outline(v, tri, y):
    """The cut through the body at height y, as segments (x, z)."""
    t = v[tri]; d = t[:, :, 1] - y; s = d > 0; k = s.sum(1); on = (k == 1) | (k == 2); t, d, s = t[on], d[on], s[on]; one = np.where(s.sum(1) == 1, s.argmax(1), (~s).argmax(1)); i = np.arange(len(t))
    a, b, c = t[i, one], t[i, (one + 1) % 3], t[i, (one + 2) % 3]; da, db, dc = d[i, one], d[i, (one + 1) % 3], d[i, (one + 2) % 3]; return np.stack([(a + (b - a) * (da / (da - db))[:, None])[:, [0, 2]], (a + (c - a) * (da / (da - dc))[:, None])[:, [0, 2]]], 1)


def strip(way, s_, t_edge, profile, lift=0., o0=0.):
    """A strap along s_ (n places) with a cross-section given as (height -1..1, inset from the edge, outward) points."""
    q = np.stack([np.stack([np.full(len(s_), 0.) + s_, h * t_edge(s_) + i, np.full(len(s_), o + lift) + o0], -1) for h, i, o in profile], 1); n, m = q.shape[:2]; J = np.arange(n * m).reshape(n, m); return q, tris(np.stack([J[:-1, :-1], J[:-1, 1:], J[1:, 1:], J[1:, :-1]], -1).reshape(-1, 4))


def tube(path, radius, sides, closed=False, flat=1.):
    """A round bar along a line of points in (s, t, o)."""
    p = np.asarray(path, float); n = len(p); d = unit((np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else np.gradient(p, axis=0)); up = np.array([0, 0, 1.]); a = unit(np.cross(d, up)); b = np.cross(a, d); r = np.broadcast_to(radius, n); th = np.arange(sides + 1) / sides * 2 * np.pi
    q = p[:, None] + a[:, None] * (np.cos(th)[None, :, None] * r[:, None, None]) + b[:, None] * (np.sin(th)[None, :, None] * r[:, None, None] * flat); q = np.concatenate([q, q[:1]]) if closed else q; k = len(q); J = np.arange(k * (sides + 1)).reshape(k, sides + 1); lens = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.concatenate([p, p[:1]]) if closed else p, axis=0), axis=1))]
    return q, tris(np.stack([J[:-1, :-1], J[:-1, 1:], J[1:, 1:], J[1:, :-1]], -1).reshape(-1, 4)), lens, th


def gather(way, bits):
    """bits: (q (n, m, 3) flat points, triangles, uv (n, m, 2), marks (n, m, k))"""
    V, T, U, K, base = [], [], [], [], 0
    for q, t, uv, k in bits:
        v = way.on(q).reshape(-1, 3); fl = q.reshape(-1, 3); V.append(v); T.append(t + base); U.append(uv.reshape(-1, 2)); K.append(k.reshape(len(v), -1)); base += len(v)
    return [np.concatenate(z) for z in (V, T, U, K)]


def welded(v, t):
    key = np.round(v / 2e-5).astype(np.int64); _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return normals(v[i], inv.reshape(-1)[t])[inv.reshape(-1)]


def weights(way, v): return four(way.hoop.at(v))
def shade(*z): return linear(np.array([[z]], np.uint8))[0, 0]


def belt(way):
    H = lambda s_: way.half(np.interp((s_ + way.L / 2) % way.L - way.L / 2, way.s, way.a)); R = THICK
    k = R / .0085; prof = [(-1, .017, -.0004), (-1, .0006, .0), (-1, 0, .0026 * k), (-1, .0009, .0058 * k), (-1, .0036, .0080 * k), (-.45, 0, R), (0, 0, R * 1.05), (.45, 0, R), (1, -.0036, .0080 * k), (1, -.0009, .0058 * k), (1, 0, .0026 * k), (1, -.0006, .0), (1, -.017, -.0004)]
    bits = []; L = way.L; vv = np.array([0, .10, .135, .17, .205, .36, .5, .64, .795, .83, .865, .90, 1])
    def lay(s_, row, prof_, edge, piece, lift=0., scale=None):
        q, t = strip(way, s_, edge, prof_, lift); n, m = q.shape[:2]
        for e in (0, -1): q[:, e, 2] = -np.clip(ndimage.gaussian_filter1d(way.gap(q[:, e]), 1., mode='nearest'), .001, .028) - .005      # the padded lining leans on skin and cloth
        k = (s_ - s_.min()) / (scale or np.ptp(s_)); uv = np.stack(np.broadcast_arrays((.004 + k * .992)[:, None], (row + .006 + (1 - vv[None, :]) * .238)), -1); mark = np.concatenate([q, np.full((n, m, 1), piece), np.broadcast_to(edge(s_)[:, None, None], (n, m, 1))], -1); bits.append((q, t, uv, mark))
    lay(np.linspace(-L / 4, L / 4, 37), 0, prof, H, 0); lay(np.linspace(L / 4, L * 3 / 4, 31), .25, prof, H, 1)
    # the tail comes out of the buckle and runs to his left hip (s < 0), tapered to a point
    s_ = np.r_[np.linspace(.028, -.24, 20), np.linspace(-.252, -.285, 6)]; tip = lambda x: HALF_F * .90 * np.where(x < -.24, np.sqrt(np.clip(1 - ((-.24 - x) / .047) ** 2, .0, 1)), 1) + .0004; lift = lambda x: R + .0012 + .0055 * np.exp(-((x + .0) / .030) ** 2) + .0010 * np.sin(x * 30)
    q, t = strip(way, s_, tip, prof[1:-1], 0.); q[..., 2] += lift(s_)[:, None]; n, m = q.shape[:2]; uv = np.stack(np.broadcast_arrays((.004 + (s_.max() - s_) / .56 * .992)[:, None], (.5 + .006 + (1 - vv[None, 1:-1]) * .238)), -1); bits.append((q, t[:, ::-1], uv, np.concatenate([q, np.full((n, m, 1), 2), np.broadcast_to(tip(s_)[:, None, None], (n, m, 1))], -1)))
    # keeper: a loop of thinner leather around both layers
    k0 = -.105; w_ = .011; hh = HALF_F + .0050; o_ = 2 * R + .0062; loop = np.array([[-hh + .004, .002], [-hh - .0016, .0045], [-hh - .0014, o_ - .003], [-hh + .004, o_ + .0005], [-.4 * hh, o_ + .0014], [.4 * hh, o_ + .0014], [hh - .004, o_ + .0005], [hh + .0014, o_ - .003], [hh + .0016, .0045], [hh - .004, .002]]); el = np.r_[0, np.cumsum(np.linalg.norm(np.diff(loop, axis=0), axis=1))]; el /= el[-1]
    pr = [(-w_, -.0030), (-w_, -.0008), (-w_ + .0018, .0), (0, .0004), (w_ - .0018, .0), (w_, -.0008), (w_, -.0030)]; nn_ = unit(np.stack([np.gradient(loop[:, 1]), -np.gradient(loop[:, 0])], 1)); nn_ *= np.sign((nn_ * (loop - [0, .004])).sum(1, keepdims=True)); q = np.stack([np.stack([np.full(10, k0 + a), loop[:, 0] + nn_[:, 0] * b, loop[:, 1] + nn_[:, 1] * b], -1) for a, b in pr], 1)
    J = np.arange(70).reshape(10, 7); t = tris(np.stack([J[:-1, :-1], J[:-1, 1:], J[1:, 1:], J[1:, :-1]], -1).reshape(-1, 4)); uv = np.stack(np.broadcast_arrays((.004 + el * .25)[:, None], .76 + np.linspace(0, .10, 7)[None]), -1); bits.append((q, t, uv, np.concatenate([q, np.full((10, 7, 1), 3), np.full((10, 7, 1), hh)], -1)))
    V, T, U, K = gather(way, bits); fix(V, T, way); N = welded(V, T); say('belt', len(T), 'triangles'); save('part_belt', v=V, tri=T, uv=U, n=N, w=weights(way, V), material='leather_belt'); return V, T, U, N, K


def fix(V, T, way):
    """Turns every triangle so that it looks away from the middle of the strap it belongs to."""
    c = V[T].mean(1); n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); g = np.zeros(len(V), int); from scipy.sparse.csgraph import connected_components; from scipy.sparse import coo_matrix
    k, lab = connected_components(coo_matrix((np.ones(3 * len(T)), (np.r_[T[:, 0], T[:, 1], T[:, 2]], np.r_[T[:, 1], T[:, 2], T[:, 0]])), (len(V), len(V))), directed=False); lt = lab[T[:, 0]]
    for i in range(k):
        s = lt == i; out = c[s] - np.array([way.c[0], way.man.belt, way.c[1]]); out[:, 1] = 0; bad = (n[s] * unit(out)).sum() < 0
        if bad: T[s] = T[s][:, ::-1]


def buckle(way):
    """In flat coordinates. The strap fold sits at s > 0, the tail leaves to s < 0."""
    h, wL, wR, r = HALF_F + .0105, -.030, .030, .0050; o = THICK + .0050; pts = []; cr = .012
    for cx, cy, a0 in ((wR - cr, h - cr, 0), (wL + cr, h - cr, 90), (wL + cr, -h + cr, 180), (wR - cr, -h + cr, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, 6)): pts.append([cx + cr * np.cos(a), cy + cr * np.sin(a), o + .0035 * np.cos((cy + cr * np.sin(a)) / h * 1.2)])
    pts = np.array(pts); dense = []
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]; m = max(1, int(np.linalg.norm(b - a) / .018)); dense += [a + (b - a) * j / m for j in range(m)]
    bits = []; row = 0.
    def put(q, t, lens, th, y0, y1, piece, L=.30): uv = np.stack(np.broadcast_arrays((.006 + lens / L * .988)[:, None], y0 + (th / th[-1])[None] * (y1 - y0)), -1); bits.append((q, t, uv, np.concatenate([q, np.full(q.shape[:2] + (1,), piece)], -1)))
    put(*tube(dense, r, 10, True, .82), .01, .20, 0)
    y = np.linspace(-(h - .0075), h - .0075, 7); roll = np.stack([np.full(7, wL), y, o + .0035 * np.cos(y / h * 1.2)], 1); q, t, l, th = tube(roll, .0074, 12); put(q, t, l, th, .22, .42, 1)
    for i, x in enumerate((-.0165, .0165)):
        s_ = np.array([wR + .0035, wR + .0060, wR + .001, .018, .004, -.012, wL + .006, wL - .004, wL - .0095]); lift = np.array([.0030, .0075, .0125, .0145, .0148, .0140, .0128, .0112, .0070]); q, t, l, th = tube(np.stack([s_, np.full(9, x), THICK + lift], 1), np.array([.0034, .0040, .0040, .0036, .0035, .0034, .0032, .0028, .0008]), 8); put(q, t, l, th, .44 + i * .14, .56 + i * .14, 2 + i, .15)
    # caps of the roller
    V, T, U, K = gather(way, bits); n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); N = welded(V, T); bad = 0
    # a bar must look away from its own middle line
    base = 0
    for q, t, uv, k in bits:
        m = q.shape[0] * q.shape[1]; c = way.on(q).mean(1, keepdims=True); vv = way.on(q); a = N[base:base + m].reshape(vv.shape)
        if (a * (vv - c)).sum() < 0: s = (T[:, 0] >= base) & (T[:, 0] < base + m); T[s] = T[s][:, ::-1]
        base += m
    N = welded(V, T); say('buckle', len(T), 'triangles'); save('part_buckle', v=V, tri=T, uv=U, n=N, w=np.repeat(four(way.hoop.at(V).mean(0, keepdims=True)), len(V), 0), material='metal_buckle'); return V, T, U, N, K


def paint_belt(V, T, U, N, K, near):
    S = Sheet(V, T, U, N, 1024); k = S.read(K); s, t, o, piece, edge = k.T; piece = np.round(piece).astype(int); P = np.stack([s, t, piece * 1.7], 1); oc = sky(S.P[::1], S.N, *near, reach=.05, rays=90, size=900)
    rim = edge - np.abs(t); rim = np.where(piece == 3, .011 - np.abs(s + .105), rim); al = np.where(piece == 3, t, s); face = smooth(-.001, .004, rim)
    big, mid, fine = noise(P, .14, 4, seed=1), noise(P, .03, 4, seed=2), noise(P, .0032, 2, seed=3); c1 = cells(P * [1.7, 1, 1] + .003 * np.stack([noise(P, .01, 2, seed=q) for q in (5, 6, 7)], 1), .0095, 4); crack = smooth(.09, .015, c1[:, 1] - c1[:, 0])
    thread = np.zeros(len(s)); groove = np.zeros(len(s)); rows = [(.0075, piece < 3), (.0125, piece < 2), (.0028, piece == 3)]
    for d, on in rows: thread += on * stitch(al, rim - d, .0056, .0015); groove += on * np.exp(-((rim - d) / .0021) ** 2)
    # a second layer sewn over the back, wide in the middle: where the weight sits
    L2 = np.abs((s - S_L / 2)); pad = (piece == 1) * (edge * .70 * np.sqrt(np.clip(1 - (L2 / .20) ** 2, 0, 1)) - np.abs(t)); h = .0016 * smooth(-.0008, .0008, pad) * (piece == 1); thread += (piece == 1) * stitch(s, pad - .005, .0056, .0015); groove += (piece == 1) * np.exp(-((pad - .005) / .002) ** 2)
    hole = np.full(len(s), 9.)
    for x in np.arange(-.225, -.04, .030):
        for y in (-.0165, .0165): hole = np.minimum(hole, np.where(piece == 2, np.hypot(s - x, (t - y)), 9.))
    h += -.0030 * smooth(.0040, .0030, hole) + .0007 * np.exp(-((hole - .0052) / .0016) ** 2); h += -.0010 * groove + .0011 * thread; h += .0007 * np.exp(-((rim - .018) / .004) ** 2) * (piece < 2)
    bend = -np.abs(noise(P * [1.8, .5, 1], .028, 3, .5, 12)) * .0022 * smooth(-.1, .5, big + .3); h += bend + .0009 * mid - .00045 * crack * smooth(-.2, .5, mid + .2)
    rng = np.random.default_rng(5); scr = np.zeros(len(s))
    for _ in range(34):
        x0, y0, a, ln = rng.uniform(-.3, .85), rng.uniform(-.05, .05), rng.normal(0, .35), rng.uniform(.008, .032); z = -(s - x0) * np.sin(a) + (t - y0) * np.cos(a); q = (s - x0) * np.cos(a) + (t - y0) * np.sin(a); scr = np.maximum(scr, smooth(.0032, .0003, np.abs(z)) * smooth(ln, ln * .3, np.abs(q)) * rng.uniform(.3, .8))
    h -= .0004 * scr; texture('leather_belt_normal', S.normal(S.bend(h)))
    worn = np.clip(.85 * smooth(.0055, .0005, rim) + .35 * smooth(-.1, .6, mid + .5 * big) + .4 * np.exp(-((hole - .0055) / .0025) ** 2) + .35 * smooth(.0, .004, pad) * np.exp(-(pad / .004) ** 2), 0, 1); col = shade(78, 38, 28) * (1 + .30 * big + .24 * mid + .14 * fine)[:, None]
    col += (shade(134, 80, 58) - col) * (.56 * worn * smooth(-.6, .3, fine + mid))[:, None]; col += (shade(32, 18, 14) - col) * np.clip(.55 * crack + .55 * groove + .75 * smooth(.022, .003, edge - t + .010 * mid) * (piece < 2), 0, .9)[:, None] * .8; col += (shade(28, 18, 14) - col) * (.85 * smooth(.0002, -.0030, o) * (piece < 2))[:, None]
    col += (shade(146, 98, 70) - col) * (.30 * scr)[:, None]; col += (shade(118, 88, 48) - col) * (.80 * np.clip(thread, 0, 1) * smooth(-.6, .1, mid))[:, None]; col = np.where((hole < .0034)[:, None], shade(10, 8, 8), col); col *= (.35 + .65 * oc)[:, None] ** .6
    texture('leather_belt_colour', S.colour(np.clip(col, .003, 1))); rough = np.clip(.50 - .10 * worn + .22 * crack + .16 * scr + .14 * mid + .10 * groove - .08 * smooth(-.004, .02, t), .26, .95); texture('leather_belt_orm', S.colour(np.stack([np.clip(oc, 0, 1) * (1 - .45 * groove * (thread < .3)) * np.where(hole < .0034, .3, 1), rough, 0 * oc], 1), linear=False))


def paint_buckle(V, T, U, N, K, near):
    S = Sheet(V, T, U, N, 1024); k = S.read(K); P = k[:, :3] + k[:, 3:4] * .7; oc = sky(S.P, S.N, *near, reach=.04, rays=90, size=1100, bias=.0015); n1, n2, n3 = noise(P, .03, 4, seed=1), noise(P, .008, 3, seed=2), noise(P, .004, 2, seed=3); c = cells(P, .009, 6); dent = smooth(.45, .0, c[:, 0]) * smooth(.45, .8, c[:, 2])
    h = -.00055 * dent + .00025 * n2; texture('metal_buckle_normal', S.normal(S.bend(h)))
    grime = np.clip(smooth(.75, .25, oc) + .8 * dent * .5 + smooth(.1, .6, n1) * .55, 0, 1); rust_ = smooth(.25, .65, n1 + .5 * n2) * smooth(.9, .5, oc); col = shade(198, 192, 183) * (1 + .12 * n2 + .10 * n3)[:, None]; col += (shade(60, 52, 46) - col) * (.72 * grime)[:, None]; col += (shade(110, 62, 36) - col) * (.65 * rust_)[:, None]
    texture('metal_buckle_colour', S.colour(np.clip(col, .01, 1))); texture('metal_buckle_orm', S.colour(np.stack([oc, np.clip(.40 + .24 * grime + .10 * n2 + .25 * rust_, .16, .9), np.clip(1 - .75 * rust_ - .35 * grime, 0, 1)], 1), linear=False))


if __name__ == '__main__':
    way = Waist(); S_L = way.L; say('around', round(way.L, 3)); a, b = belt(way), buckle(way); tr = load('part_trousers')
    if os.path.exists(CACHE + '/part_torso.npz'): b_ = load('part_torso'); q = b_['tri'].reshape(-1, 3); q = q[b_['v'][q][:, :, 1].max(1) < way.man.belt + .22]; tr = dict(v=np.concatenate([tr['v'], b_['v']]), tri=np.concatenate([tr['tri'].reshape(-1, 3), q + len(tr['v'])]))
    near = (np.concatenate([a[0], b[0], tr['v']]), np.concatenate([a[1], b[1] + len(a[0]), tr['tri'] + len(a[0]) + len(b[0])])); paint_belt(*a, near); paint_buckle(*b, near); say('done')
