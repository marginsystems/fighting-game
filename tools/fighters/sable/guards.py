"""Sable's shin guards: a padded, scuffed leather shell round the front and sides of the shin, three steel plates riveted on, a steel cap over the upper edge, three straps with buckles.
Makes the pieces `guards` (material leather_guards) and `guards_metal` (material metal_guards), both legs. The steel is rigid with the shin, the leather follows the calf."""
import os, sys
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree
import common as C
from common import F32, smooth, noise, cells
from pack import fine
import boots as B
from boots import unit, lin, mix, patch, thread

Y0, Y1 = .150, .500                     # heights the measuring covers
HIGH = .0076                            # leather and padding over the inside
JOINTS = ['thigh_r', 'calf_r', 'thigh_l', 'calf_l']


class Leg:
    """her right shin with leggings and boot as rings: angle 0 looks to the front, 90 degrees to the inner side. at(y, angle, out) gives places `out` metres over the inside of the guard"""
    def __init__(self, b, up, rows=176, cols=360):
        import trimesh, embreex
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        self.y, self.rows, self.cols = np.linspace(Y0, Y1, rows), rows, cols; a = np.arange(cols) / cols * 2 * np.pi; self.cx = lambda y: np.interp(y, [.18, .33, .47], [-.1165, -.1185, -.1120]); self.cz = lambda y: np.interp(y, [.18, .33, .47], [-.0870, -.0905, -.0760])
        Y, A = np.meshgrid(self.y, a, indexing='ij'); o = np.stack([self.cx(Y), Y, self.cz(Y)], -1); d = np.stack([np.sin(A), 0 * A, np.cos(A)], -1); r = np.zeros(Y.shape)
        f = b['tri']; f = f[(b['v'][f][:, :, 0] < 0).all(1) & (b['v'][f][:, :, 1].min(1) < .56) & (b['v'][f][:, :, 1].max(1) > .1)]; g = C.grid_faces(len(up.t), up.cols); g = g[(up.t[g[:, 0] // up.cols] > 7)]
        for v, f, more in ((b['v'], f, .0032), (up.G.reshape(-1, 3), g, .0016)):
            tri, ray, loc = RayMeshIntersector(trimesh.Trimesh(v, f, process=False)).intersects_id(o.reshape(-1, 3), d.reshape(-1, 3), multiple_hits=False, return_locations=True); h = np.zeros(Y.size); h[ray] = np.linalg.norm(loc - o.reshape(-1, 3)[ray], axis=1) + more; r = np.maximum(r, h.reshape(Y.shape))
        self.skin = r; soft = lambda q, s: gaussian_filter(q, s, mode=('nearest', 'wrap')); q = r
        for _ in range(6): q = np.maximum(soft(q, (4, 7)), r)
        self.r = soft(q, (2, 3)) + .0003; q = self.r
        for _ in range(4): q = np.maximum(soft(q, (11, 9)), self.r)
        self.stiff = soft(q, (6, 5))                       # the smoother line the steel follows

    def radius(self, y, a, grid): return map_coordinates(grid, np.stack(np.broadcast_arrays(np.clip((np.asarray(y) - Y0) / (Y1 - Y0), 0, .9999) * (self.rows - 1), (np.asarray(a) / (2 * np.pi)) % 1 * self.cols)), order=1, mode='grid-wrap')

    def at(self, y, a, out=0., grid=None):
        """places and outward directions"""
        g = self.r if grid is None else grid; y, a, out = np.broadcast_arrays(np.asarray(y, float), np.asarray(a, float), np.asarray(out, float)); one = y.ndim == 0; y, a, out = (np.atleast_1d(q) for q in (y, a, out)); e = 2e-3; f = lambda y, a: np.stack([self.cx(y) + np.sin(a) * self.radius(y, a, g), y, self.cz(y) + np.cos(a) * self.radius(y, a, g)], -1); p = f(y, a); n = unit(np.cross(f(y + e, a) - f(y - e, a), f(y, a + e * 8) - f(y, a - e * 8))); side = np.stack([np.sin(a), 0 * a, np.cos(a)], -1); n = np.where((n * side).sum(-1, keepdims=True) < 0, -n, n); p = p + n * out[..., None]; return (p[0], n[0]) if one else (p, n)

    def angle(self, y, arc, grid=None):
        """the angle that lies `arc` metres from the front line at height y"""
        a = np.linspace(-np.pi, np.pi, 721); y = np.asarray(y, float); arc = np.broadcast_to(np.asarray(arc, float), y.shape); out = np.zeros(y.shape)
        for i in np.ndindex(y.shape): p = self.at(np.full(721, y[i]), a, 0., grid)[0]; l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); out[i] = np.interp(arc[i], l - l[360], a)
        return out


WIDE = np.radians(108)                  # how far round the leg the shell reaches to each side
top_edge = lambda u: .4700 - .030 * np.abs(u) ** 2.0 - .020 * smooth(.80, 1.0, np.abs(u))
low_edge = lambda u: .1860 + .016 * np.abs(u) ** 2.0 + .020 * smooth(.80, 1.0, np.abs(u))
RIM = [(0, .0030), (.0009, .0064), (.0034, .0094), (.0068, .0089), (.0092, HIGH)]          # distance from the edge, height: a rolled binding


def shell(L):
    """outer side with its rim, and the turned in lining behind the edge"""
    rim = np.array(RIM); d, h = rim[:, 0], rim[:, 1]; k = len(d); span = .262; around = .225; inner_r = np.linspace(d[-1] / span, 1 - d[-1] / span, 12)[1:-1]; s = np.concatenate([d / span, inner_r, 1 - d[::-1] / span]); inner_c = np.linspace(-1 + 2 * d[-1] / around, 1 - 2 * d[-1] / around, 15)[1:-1]; u = np.concatenate([-1 + 2 * d / around, inner_c, 1 - 2 * d[::-1] / around])
    ds, du = np.minimum(s, 1 - s) * span, np.minimum(1 + u, 1 - u) * around / 2; D = np.minimum(ds[:, None], du[None]); H = np.interp(D, d, h); U = np.broadcast_to(u, D.shape); S = np.broadcast_to(s[:, None], D.shape); Y = top_edge(U) * (1 - S) + low_edge(U) * S; H = H * (1 - .34 * smooth(.255, .195, Y)); A = U * WIDE * np.interp(S, [0, .5, 1], [.97, 1.0, 1.04]); V, N = L.at(Y, A, H); X = np.stack([S, U, D, Y], -1); out = [patch('shell', V, X, 0, np.stack([A * .062, -Y], -1), out=N)]
    # the edge turns in: from the outermost line to the inside, then 12 mm of lining
    loop = np.concatenate([[(0, j) for j in range(len(u))], [(i, len(u) - 1) for i in range(1, len(s))], [(len(s) - 1, j) for j in range(len(u) - 2, -1, -1)], [(i, 0) for i in range(len(s) - 2, -1, -1)]]); i, j = loop[:, 0], loop[:, 1]; y, a = Y[i, j], A[i, j]; mid = np.array([.33, 0]); back = np.stack([np.clip(y - .5 * (Y0 + Y1), -.1, .1) / .1, a / WIDE], 1); yi, ai = y - np.sign(back[:, 0]) * .013 * np.abs(back[:, 0]) ** 2, a - np.sign(back[:, 1]) * .20 * np.abs(back[:, 1]) ** 6
    R = np.stack([V[i, j], L.at(y, a, .0006)[0], L.at(yi, ai, -.0004)[0]]); n = N[i, j]; x = np.stack([X[i, j]] * 3); x[1:, :, 2] = -.004; q = len(loop) // 4; c = [0, len(u) - 1, len(u) - 1 + len(s) - 1, 2 * (len(u) - 1) + len(s) - 1, len(loop) - 1]; cen = np.stack([L.cx(y), y, L.cz(y)], 1)
    for m in range(4): r = slice(c[m], c[m + 1] + 1); out.append(patch(f'lining{m}', R[:, r], x[:, r], 1, out=np.stack([unit(R[0, r] - V.mean((0, 1)))] + [cen[r] - R[k_, r] for k_ in (1, 2)]), zoom=.6))
    return out


# the greave: three plates that lie over each other like shingles, one ridge down the middle
#        upper edge at the ridge and how much lower at the sides, lower edge at the sides and how much deeper at the ridge
PLATES = [('high', .4640, .0130, .3480, .0190), ('middle', .3640, .0060, .2690, .0170), ('low', .2860, .0050, .2170, .0130)]
STEEL = .0034                            # thickness
wide = lambda y: np.interp(y, [.200, .240, .330, .420, .464], [.0350, .0390, .0480, .0540, .0535])
ridge = lambda y: np.interp(y, [.200, .330, .464], [.0085, .0110, .0125])


def plate(L, k, grid, base):
    """one plate of the greave with a bevelled edge as thick as the steel"""
    name, y1, d1, y0, d0 = PLATES[k]; long = y1 - y0 + d0; bev = np.array([0, .0001, .0011]); lift = np.array([-.0010, STEEL * .74, STEEL]); s = np.concatenate([bev / long, ([.055, .11, .165, .23, .40, .58, .76, .90] if k == 0 else [.16, .36, .56, .76, .90]), 1 - bev[::-1] / long]); e = bev / .046; q = np.concatenate([-1 + e, [-.72, -.42, -.18, -.045, 0, .045, .18, .42, .72], 1 - e[::-1]]); S, Q = np.meshgrid(s, q, indexing='ij'); aq = np.abs(Q)
    top = y1 - d1 * aq ** 2; low = y0 - d0 * (1 - aq) ** 1.15; y = top * (1 - S) + low * S; W = wide(y); arc = Q * W; a = np.zeros(S.shape)
    for i in range(len(s)):
        for r in range(0, len(q)): pass
        a[i] = L.angle(y[i], arc[i], grid)
    d = np.minimum(np.minimum(S, 1 - S) * long, (1 - aq) * W); H = np.interp(np.minimum(np.minimum(S, 1 - S) * long, (1 - aq) * .046), bev, lift); up = H > 0; under = STEEL * 1.02 * smooth(.0, 1., S) ** 1.0 if k < 2 else 0 * S; under = np.where(S < .5, under * smooth(0, .5, S), under); H = H + base + under + up * ridge(y) * (1 - aq) ** 1.55 + (~up) * ridge(y) * (1 - aq) ** 1.55 * .9
    if k == 0: t = np.clip(1 - (top - y) / .0170, 0, 1); H = H + .0088 * t ** 2 * (1 - .60 * aq ** 3)
    V, N = L.at(y, a, H, grid); X = np.stack([S, Q, d, y], -1); return patch('plate_' + name, V, X, 2, np.stack([arc, -y], -1), out=N)


def rivet(p, n, r=.0042, high=.0022, seg=8, name='rivet'):
    e = unit(np.cross(n, [.2, 1, .1])); g = np.cross(n, e); a = np.linspace(0, 2 * np.pi, seg + 1); pr = np.array([(r, -.0006), (r * .92, high * .45), (r * .52, high * .93), (0, high)]); V = p + (e * np.cos(a)[:, None] + g * np.sin(a)[:, None])[None] * pr[:, None, :1] + n * pr[:, None, 1:]; X = np.zeros(V.shape[:2] + (4,)); X[..., 0] = pr[:, None, 0] / r; X[..., 1] = a; s = np.array([1.35, 1.12, .55, 0])[:, None] * r; return patch(name, V, X, 3, np.stack([np.cos(a) * s, np.sin(a) * s], -1), False, out=np.broadcast_to(n, V.shape))


def tube(P, up, w, h, close, name, kind, seg=5, zoom=1.):
    """a bar of w x h along the line P (rounded outline)"""
    t = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if close else unit(np.gradient(P, axis=0)); up = unit(up - t * (up * t).sum(1, keepdims=True)); s = np.cross(up, t); P, up, s = (np.concatenate([q, q[:1]]) if close else q for q in (P, up, s)); a = np.linspace(0, 2 * np.pi, seg + 1) + np.pi / seg; pr = np.stack([np.cos(a) * w / 2, np.sin(a) * h / 2], 1); o = s[:, None] * pr[None, :, :1] + up[:, None] * pr[None, :, 1:]; V = P[:, None] + o; l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); X = np.zeros(V.shape[:2] + (4,)); X[..., 0] = l[:, None]; X[..., 1] = a
    return patch(name, V, X, kind, np.stack([np.broadcast_to(np.arange(seg + 1) * np.pi * (w + h) / 2 / seg, V.shape[:2]), np.broadcast_to(l[:, None], V.shape[:2])], -1), False, out=o, zoom=zoom)


STRAPS = [(.4215, .0205), (.3240, .0205), (.2310, .0190)]


def strap(L, i, y, w):
    """a strap from the inner side round the calf through the buckle on the outer side; its end lies on the shell under a loop"""
    out, steel = [], []; a = np.radians(np.array([78, 92, 102, 112, 122, 135, 150, 165, 180, 195, 210, 225, 238, 248, 258, 268, 280, 291])); tilt = .010 * np.sin((a - np.pi) * .9) * (1 if i < 2 else .5); edge = np.degrees(np.minimum(a, 2 * np.pi - a)); base = np.interp(edge, [70, 100, 108, 113, 128, 180], [HIGH + .0001, HIGH + .0004, .0100, .0088, .0036, .0034]); base = base + np.interp(np.degrees(a), [236, 246, 270, 285, 291], [0, .0010, .0012, .0006, .0002])
    t = .0026; pr = np.array([(-.5, -.0012), (-.485, t * .75), (-.40, t), (.40, t), (.485, t * .75), (.5, -.0012)]); end = np.interp(np.degrees(a), [280, 291], [1., .55]); Q = pr[:, 0][None] * end[:, None]; yy = y + tilt[:, None] + Q * w; V, N = L.at(yy, a[:, None], base[:, None] + pr[:, 1][None]); c = V.mean(1); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); X = np.stack([np.broadcast_to(l[:, None], yy.shape), Q * w, np.full(yy.shape, l[-1]), np.full(yy.shape, float(i))], -1); out.append(patch(f'strap{i}', V, X, 4, np.stack([np.broadcast_to(pr[:, 0] * w, yy.shape), np.broadcast_to(l[:, None], yy.shape)], -1), False, out=N))
    # tab, buckle and loop
    g = lambda deg, dy, o: L.at(np.array(y + np.interp(np.radians(deg), a, tilt) + dy), np.radians(np.array(deg, float)), o); bh = np.interp(np.radians(249.), a, base) + t * .6; hw, hh = 6.6, w / 2 + .0042; ring = [(-1, -.7), (-1, .7), (-.72, 1), (.72, 1), (1, .7), (1, -.7), (.72, -1), (-.72, -1)]; ps = [g(249 + q[0] * hw, q[1] * hh, bh + (.0006 if abs(q[0]) == 1 else 0)) for q in ring]; steel.append(tube(np.array([p for p, _ in ps]), np.array([n for _, n in ps]), .0036, .0032, True, f'buckle{i}', 4, 5)); pin = [g(249 + q * hw, 0, bh + h) for q, h in ((-1.15, .0012), (-.4, .0030), (.5, .0026), (1.12, .0022))]; steel.append(tube(np.array([p for p, _ in pin]), np.array([n for _, n in pin]), .0030, .0022, False, f'pin{i}', 4, 5))
    lp = [g(269 + dx, dy, h) for dx, dy, h in ((0, -w * .5 - .0022, HIGH - .0008), (0, -w * .5 - .0014, HIGH + .0046), (0, 0, HIGH + .0058), (0, w * .5 + .0014, HIGH + .0046), (0, w * .5 + .0022, HIGH - .0008))]; P, N = np.array([p for p, _ in lp]), np.array([n for _, n in lp]); d = unit(g(272, 0, .01)[0] - g(266, 0, .01)[0]); pr = np.array([(-.0042, -.0010), (-.0036, .0006), (.0036, .0006), (.0042, -.0010)]); o = N.copy(); o[0] = o[1] = unit(P[1] - P[3]); o[3] = o[4] = -o[0]; o[1] = unit(o[1] + N[1]); o[3] = unit(o[3] + N[3]); V = P[:, None] + d * pr[None, :, :1] + o[:, None] * pr[None, :, 1:]; l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); X = np.zeros(V.shape[:2] + (4,)); X[..., 0] = l[:, None]; X[..., 1] = pr[:, 0]; X[..., 2] = l[-1]; out.append(patch(f'loop{i}', V, X, 5, np.stack([np.broadcast_to(pr[:, 0], V.shape[:2]), np.broadcast_to(l[:, None], V.shape[:2])], -1), False, out=np.broadcast_to(o[:, None], V.shape)))
    for deg in (82, 89): p, n = g(deg, 0, HIGH + t + .0002); steel.append(rivet(p, n, .0036, .0017, 7, f'strapstud{i}'))
    return out, steel


def lander(parts):
    """finds the outermost surface below a place"""
    import trimesh, embreex
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    v = np.concatenate([p['v'] for p in parts]); f = np.concatenate([p['f'] + o for p, o in zip(parts, np.cumsum([0] + [len(p['v']) for p in parts]))]); R = RayMeshIntersector(trimesh.Trimesh(v, f, process=False))
    def hit(p, n):
        s, t = unit(np.cross(n, [0, 1, 0])), np.array([0, 1., 0]); o = p + n * .05 + np.stack([0 * s, s, -s, t, -t]) * .0018; tri, ray, loc = R.intersects_id(o, np.array([-n] * 5), multiple_hits=False, return_locations=True); q = o + 0.; q[ray] = loc; m = unit(np.cross(q[1] - q[2], q[3] - q[4])); return q[0], m if m @ n > 0 else -m
    return hit


def build(b, up):
    """leather and steel of the right leg"""
    L = Leg(b, up); G = L.stiff; soft, hard = shell(L), []; base = HIGH + .0002; hard = [plate(L, k, G, base) for k in range(3)]; hit = lander(hard + soft)
    for sgn in (-1, 1):
        for y, r in ((.4360, .0043), (.3700, .0043), (.3270, .0040), (.2860, .0040), (.2370, .0038)): x = wide(y) - .0088; p, n = L.at(np.array([y]), L.angle(np.array([y]), sgn * x, G), 0., G); p, n = hit(p[0], n[0]); hard.append(rivet(p, n, r, r * .55))
    for i, (y, w) in enumerate(STRAPS): a, c = strap(L, i, y, w); soft += a; hard += c
    return L, soft, hard


# ---- painting
def paint_leather(k, L, scan, seed=31):
    """dark brown leather: the bound edge, ribs of padding sewn down at the sides, belts with holes, rubbed light where it touches things"""
    P, S, U, D, Y, n = k.P, k.X[..., 0], k.X[..., 1], k.X[..., 2], k.X[..., 3], k.size; shell_, lining, belt, loop_ = (k.kind == i for i in (0, 1, 4, 5)); hide = ~lining; tone, slope, dull, big = B.leather(k, scan, seed, .9); fine_, mid = noise(P, .0045, seed + 1, 3), noise(P, .016, seed + 2, 3); H, cav, sewn = np.zeros((n, n), F32), np.ones((n, n), F32), np.zeros((n, n), F32); arc = np.abs(U) * .1125
    deep, brown, worn, rubbed, pale, dust, yarn, binding = (lin(c) for c in ('241a14', '35271d', '4f392a', '7d6047', 'a08a6e', '75695a', 'a8946f', '1d1713'))
    # the bound edge, a row of thread behind it
    bound = shell_ * smooth(.0092, .0084, D); groove = shell_ * np.exp(-((D - .0092) / .0009) ** 2); cav -= groove * .55; H -= groove * .0006; h, m = thread(D, np.where(np.minimum(S, 1 - S) * .262 < (1 - np.abs(U)) * .1125, arc * np.sign(U), Y), .0124, .0050, .0006, .0005); H += h * shell_; sewn = np.maximum(sewn, m * shell_)
    # padding at the sides: slanted ribs, sewn down between
    pad = shell_ * smooth(.0540, .0565, arc) * smooth(.0150, .0175, D); w = (Y + arc * .55) / .0165; r = np.abs((w % 1) - .5) * 2; H += pad * .0024 * (1 - r ** 3.0); cav -= pad * .50 * smooth(.82, 1., r); d = (1 - r) * .0165 / 2; h, m = thread(-d, arc, -.0002, .0048, .0006, .0005); H += h * pad; sewn = np.maximum(sewn, m * pad); frame = shell_ * np.exp(-((np.minimum(arc - .0540, D - .0150)) / .0009) ** 2) * (arc > .050) * (D > .012); H -= frame * .0007; cav -= frame * .4
    # belts: thread along both borders, holes in the end
    a, b, total, i = k.X[..., 0], k.X[..., 1], k.X[..., 2], k.X[..., 3]; half = np.where(i < 1.5, .01025, .0095); e = half - np.abs(b); h, m = thread(e, a, .0028, .0042, .00050, .0004); H += h * belt; sewn = np.maximum(sewn, m * belt); back = total - a; hole = belt * (back < .058) * (back > .010); q = np.hypot((back / .0095) % 1 - .5, b / .0095); hit = hole * smooth(.21, .15, q); H -= hit * .0012; cav -= hit * .85; H += belt * .0004 * smooth(.0, .004, e)
    fold = noise(np.stack([a * 7, b * 1.5, i], -1), .05, seed + 7, 3) * belt; H += fold * .0003 + (big * .0006 + mid * .00022) * shell_
    # creases where the leather bends round the calf
    s = Y + noise(P, .02, seed + 8, 2) * .006; z = np.zeros_like(H)
    for y, dp in ((.449, .0006), (.386, .0007), (.352, .0006), (.284, .0008), (.262, .0006), (.206, .0009), (.199, .0007)): z -= np.exp(-((s - y) / .0011) ** 2) * dp * smooth(.052, .075, arc) * smooth(.4, -.2, big)
    H += z * shell_ * (1 - pad * .4); cav -= np.clip(-z / .0009, 0, 1) * .3 * shell_; cav = np.clip(cav, .15, 1)
    # colour
    col = mix(np.ones((n, n, 3), F32) * brown, deep, np.clip(smooth(.10, -.45, big + mid * .4) * .8 + (1 - cav) * .8, 0, 1)); col = mix(col, worn, smooth(-.05, .55, big * .7 + mid * .6) * .85); col = mix(col, binding, bound * .85); col = col * np.clip(1 + (tone - 1) * 1.25, .35, 2.2)[..., None]
    high = smooth(.0014, .0025, H) * pad; edge = shell_ * np.exp(-((D - .0030) / .0024) ** 2) + (belt | loop_) * smooth(.0020, .0002, np.where(belt, e, .0040 - np.abs(b))); streak = noise(np.stack([P[..., 0] * 3, P[..., 1] * 9, P[..., 2] * 3], -1), .014, seed + 9, 4); low = smooth(.26, .19, Y) * shell_
    rub = np.clip(edge * smooth(-.35, .4, mid + fine_ * .6) + high * smooth(-.15, .5, fine_ + mid + big * .5) * .75 + smooth(.25, .70, streak * .8 + big * .3 + low * .35) * .8 * (shell_ | belt), 0, 1); nick = B.scratches(k, seed + 21, shell_ * (.4 + low * 2 + pad * .5) + belt * .3, 700, (.004, .032)); scuff = B.scratches(k, seed + 22, shell_ * (.2 + low + pad * .6), 16, (.015, .045), 1, (0, 28), (26, .007))
    col = mix(col, rubbed * np.clip(tone, .6, 1.5)[..., None], rub * .62); col = mix(col, pale * np.clip(tone, .6, 1.5)[..., None], np.clip(rub * 1.6 - .95, 0, 1) * .6); mark = np.maximum(nick, scuff * .8) * (shell_ | belt); col = mix(col, pale, mark * .45); H -= mark * .00012; col = mix(col, yarn * (1 + fine_ * .3)[..., None], sewn * .85)
    dirt = np.clip((1 - cav) * .55 + smooth(.25, .19, Y) * .40 * shell_ + mid * .15, 0, 1) * smooth(-.4, .5, mid + big + fine_ * .3); col = mix(col, dust, dirt * .30); rough = np.clip(.50 + dull * .9 + rub * .20 - (1 - rub) * .08 * smooth(0, .5, big) + fine_ * .05 + mark * .2, .26, .95); rough = mix(rough, .9, dirt * .6); col = np.where(lining[..., None], lin('2a2420') * (1 + mid * .3)[..., None], col); rough = np.where(lining, .93, rough)
    return H.astype(F32), np.clip(col, .002, .9).astype(F32), rough.astype(F32), np.zeros((n, n), F32), cav.astype(F32), slope * np.where(lining, .2, .60 - .25 * rub)[..., None]


def paint_steel(k, L, seed=57):
    """old plate: dull grey, bright where it is rubbed and scratched, dark grime in every recess, dents of blocked kicks"""
    P, n = k.P, k.size; plates, studs, bars = (k.kind == i for i in (2, 3, 4)); S, Q, D, Y = (k.X[..., i] for i in range(4)); aq = np.abs(Q); big, mid, fine_ = noise(P, .040, seed, 3), noise(P, .013, seed + 1, 3), noise(P, .0032, seed + 2, 3); grain, pit = noise(P * np.array([1, .10, 1], F32), .0011, seed + 5, 2), np.clip(noise(P, .0017, seed + 6, 2) - .50, 0, 1); H = np.zeros((n, n), F32); rng = np.random.default_rng(seed); cav = np.ones((n, n), F32)
    for i in np.unique(k.part[plates]):                      # dents
        ys, xs = np.nonzero(k.part == i); box = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; p, own = P[box], k.part[box] == i
        for _ in range(15 if len(ys) > 330000 else 8):
            j = rng.integers(len(ys)); c = P[ys[j], xs[j]]; r = rng.uniform(.0035, .013); deep = r * rng.uniform(.04, .085); w = np.array([1, rng.uniform(.6, 1.5), 1]); d = np.linalg.norm((p - c) * w, axis=-1) / r + noise(p, r * .8, seed + j % 97, 1) * .22; g = -deep * np.exp(-d ** 2 * 1.3) + deep * .28 * np.exp(-((d - 1.35) / .35) ** 2); H[box] += np.where(own, g, 0)
    hollow = np.clip(-H / .0005, 0, 1); line = plates * np.exp(-((D - .0068) / .0006) ** 2); H -= line * .0005; H += plates * (big * .0003 + mid * .00011 - pit * .00035 + grain * .000014); crest = plates * smooth(.13, .02, aq)
    hot = plates * (.45 + .8 * smooth(0, .5, big) + crest * 1.2 + .8 * smooth(.0060, .0, D)); fine_s = B.scratches(k, seed + 3, hot, 1500, (.004, .030)); deep_s = B.scratches(k, seed + 4, hot, 170, (.010, .050), 2, (0, 40)); scuff = B.scratches(k, seed + 7, hot, 34, (.022, .070), 1, (-8, 24), (46, .0075)); H -= deep_s * .00024 + (fine_s + scuff) * .00003
    rim = plates * smooth(.0030, .0009, D + mid * .0016 + fine_ * .0006); ground = plates * smooth(.05, .55, big * .8 + mid * .5); shut = np.clip(rim * smooth(-.6, .3, mid + fine_) + crest * smooth(-.5, .4, mid + fine_ * .5) * .8 + ground * .35, 0, 1); mark = np.clip(fine_s * .6 + deep_s + scuff * .7, 0, 1)
    col = mix(lin('8b9094'), lin('a9aeb2'), smooth(-.4, .4, big + mid * .5)) * np.clip(1 + grain * .16 + mid * .14 + fine_ * .08 - pit * 1.3, .35, 1.8)[..., None]; col = mix(col, lin('ced1d2'), np.clip(shut * .75 + mark * .75, 0, 1)); rough = np.clip(.43 - .13 * np.clip(big * 1.4 + mid * .5, -1, 1) + grain * .07 + pit * .5 + fine_ * .05 - shut * .10 - mark * .08, .24, .62); metal = np.clip(.72 + shut * .2 + mark * .3 - smooth(.1, -.5, big + mid * .4) * .22, .4, 1)
    rr = k.X[..., 0]; ring = studs * smooth(.70, .97, rr); run = noise(P * np.array([1, .22, 1], F32), .010, seed + 9, 4); soil = np.clip(plates * (line * .9 + smooth(.0060, .0022, D) * smooth(-.25, .35, mid + big * .7) * .5 * (1 - rim) + hollow * .40 + smooth(.12, .55, run + big * .35) * .55 + pit * 1.5) + ring * .9 + bars * smooth(-.1, .5, mid) * .35, 0, 1) * (1 - np.clip(mark * .8, 0, .8)); col = mix(col, lin('2a241e'), soil * .82); rough = mix(rough, .78, soil * .8); metal = metal * (1 - soil * .72)
    dome = studs * smooth(.60, .15, rr); col = mix(col, lin('ced1d2'), dome * .6); rough = np.where(studs, np.clip(rough - dome * .10, .22, 1), rough); specks = plates * smooth(.40, .62, noise(P, .006, seed + 12, 3) + soil * .35) * .5; col = mix(col, lin('5b3d2a'), specks * .55); metal = metal * (1 - specks * .5); cav -= soil * .18
    return H.astype(F32), np.clip(col, .002, .95).astype(F32), rough.astype(F32), metal.astype(F32), np.clip(cav, 0, 1).astype(F32), np.zeros((n, n, 2), F32)


def body_weights(b):
    """weights of the skin below, for the leather"""
    j = [b['names'].index(n) for n in JOINTS]; tree = cKDTree(b['v']); w = b['w'][:, j]
    def f(p): d, i = tree.query(p['v'], k=10); a = np.exp(-((d - d[:, :1]) / .015) ** 2)[..., None]; q = (w[i] * a).sum(1); return q / np.maximum(q.sum(1, keepdims=True), 1e-9)
    return f


def rigid(p):
    w = np.zeros((len(p['v']), 4)); w[:, 3 if p.get('foot', 0) else 1] = 1; return w


def main(size=2048):
    from clothes_scans import Scan
    up = B.Upper(B.Form(lambda: fine(3))); b = fine(1); L, soft, hard = build(b, up); soft, hard = ([dict(p, foot=0) for p in q] + B.mirror(q) for q in (soft, hard)); legs = B.legs(b, .62); g = C.grid_faces(len(up.t), up.cols); u = up.G.reshape(-1, 3); shaft = [(u, g), (u * [-1, 1, 1], g[:, ::-1])]; join = lambda q: (np.concatenate([p['v'] for p in q]), np.concatenate([p['f'] + o for p, o in zip(q, np.cumsum([0] + [len(p['v']) for p in q]))]))
    B.bake('guards', 'leather_guards', soft, size, lambda k: paint_leather(k, L, Scan('brown_leather')), [legs, join(hard)] + shaft, JOINTS, body_weights(b)); B.bake('guards_metal', 'metal_guards', hard, size, lambda k: paint_steel(k, L), [legs, join(soft)] + shaft, JOINTS, rigid)


if __name__ == '__main__': main(int(sys.argv[1]) if len(sys.argv) > 1 else 2048)
