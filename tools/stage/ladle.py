"""The ladle that pours in the middle of the hall, with its hooks, lifting beam and crane, and the ingot moulds on the casting car below it.
On top some helpers for rough shapes (slag, drips, dents, rivets) that furnace.py and crane.py use too."""
import math
import numpy as np
import kit as K
from kit import rot, aim, box, lathe, cyl, tube, extrude, quad, beam, bolts, flange, pipe, chain, cables, join, Mesh

L = K.LAYOUT; LOW = L['low']; UP = np.array([0, 1., 0])

# ---- rough shapes

_T = np.random.default_rng(99).random((32, 32, 32))


def noise(p, f=1., o=3):
    """Soft noise in space, about -1..1."""
    p = np.asarray(p, float) * f; s = np.zeros(len(p)); a, w = 1., 0.
    for k in range(o):
        q = p * 2.03 ** k + 11.7 * k; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t); v = 0
        for d in range(8): b = np.array([d & 1, d >> 1 & 1, d >> 2]); h = (i + b) & 31; v = v + np.prod(np.where(b, t, 1 - t), 1) * _T[h[:, 0], h[:, 1], h[:, 2]]
        s += a * (v * 2 - 1); w += a; a *= .5
    return s / w * 1.6


def sheet(P, lit=False, wrap=False):
    """A soft surface through rows of points (rows, columns, 3). wrap: the last column is the first one again. The front side is the one where columns x rows points to the eye."""
    P = np.asarray(P, float); m, n = P.shape[:2]; du, dv = np.gradient(P, axis=1), np.gradient(P, axis=0)
    if wrap: du[:, 0] = du[:, -1] = (P[:, 1] - P[:, -2]) / 2
    N = np.cross(du, dv); l = np.linalg.norm(N, axis=2)
    for i, j in ((0, 1), (m - 1, m - 2)):
        if l[i].max() < 1e-7: N[i] = N[j].mean(0)
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    u = np.concatenate([np.zeros((m, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1).mean(0); v = np.concatenate([np.zeros((1, n)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0).mean(1)
    uv = np.stack(np.meshgrid(u, v), -1).reshape(-1, 2); f = []
    for i in range(m - 1):
        for j in range(n - 1): a = i * n + j; f += [(a, a + 1, a + n + 1), (a, a + n + 1, a + n)]
    q = Mesh(P.reshape(-1, 3), N.reshape(-1, 3), f, uv, None, None, np.zeros(m * n), uv); return q if lit else q.dots()


def warp(m, amp, f=1.5, o=2, way=None, seed=0.):
    """Dents and bulges. way(p): direction of the push for each point (needed where faces meet at hard edges), else along the normals."""
    m = m.copy(); d = m.n if way is None else way(m.p); p = m.p + seed; h = noise(p, f, o); e = .06 / f; g = np.stack([noise(p + np.eye(3)[i] * e, f, o) - h for i in range(3)], 1) / e
    n = m.n - amp * (g - m.n * (g * m.n).sum(1, keepdims=True)) * np.abs((d * m.n).sum(1, keepdims=True)); m.n = n / np.linalg.norm(n, axis=1, keepdims=True); m.p = m.p + d * (amp * h)[:, None]; return m


def outward(p): q = p * [1, 0, 1]; return q / (np.linalg.norm(q, axis=1, keepdims=True) + 1e-9)


def rivets(points, normals, r=.022, n=5):
    """Round heads. normals: one direction or one per point."""
    one = lathe([(r, 0), (r * .74, r * .58), (0, r * .78)], n, smooth=88); nn = np.broadcast_to(np.asarray(normals, float), (len(points), 3)); return join([one.move(p, aim(d)) for p, d in zip(points, nn)])


def drip(at, l, r, glow=0., n=6, lean=(0, 0, 0)):
    """A frozen drop of slag that hangs down from a point."""
    g = K.rng; t = np.array([0, .10, .30, .56, .82, .95, 1.]); w = r * np.array([1.9, 1.2, .78, .52 + .2 * g.random(), .62 + .3 * g.random(), .55 + .2 * g.random(), .06]); q = np.asarray(at, float) + np.stack([np.zeros(7), -l * t, np.zeros(7)], 1) + np.asarray(lean, float) * t[:, None] ** 2 + g.normal(size=(7, 3)) * r * .22 * np.array([0, .4, 1, 1, 1, .6, .3])[:, None]
    m = tube(q, w, n); m.c[:, 2] = np.repeat(glow * np.linspace(1, .55, 7), n + 1); return m.grime(.35)


def lump(at, s, seed=0., nu=9, nv=6, rough=.35, f=1.6, turn=None):
    """A lump of slag: a dented ball, s: half sizes."""
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, nu + 1), np.linspace(-math.pi / 2, math.pi / 2, nv)); d = np.stack([np.cos(a) * np.cos(b), np.sin(b), -np.sin(a) * np.cos(b)], -1); h = 1 + rough * noise(d.reshape(-1, 3) + seed * 3.7 + 5, f, 2).reshape(d.shape[:2]); h[:, -1] = h[:, 0]
    return sheet(d * h[..., None] * np.asarray(s, float), wrap=True).move(at, turn).grime(.4).tint()


def heap(at, rx, h, rz, seed=0., nu=16, nv=5, rough=.3, points=.16):
    """A flat heap that ends on the ground. points: how far its outline runs out into tips."""
    a, b = np.meshgrid(np.linspace(0, 2 * math.pi, nu + 1), np.linspace(1, 0, nv)); e = 1 + .28 * np.sin(a * 2 + seed) + points * np.sin(a * 5 + seed * 2.3); x, z = np.cos(a) * b * e, -np.sin(a) * b * e; q = np.stack([x.ravel() * 2 + seed, z.ravel() * 2, np.full(x.size, seed)], 1)
    y = (1 - b ** 1.7) * (1 + rough * 1.6 * noise(q, 1.7, 3).reshape(x.shape)) - .04 * (b > .99); y[-1] = y[-1].mean(); y[:, -1] = y[:, 0]; return sheet(np.stack([x * rx, y * h, z * rz], -1), wrap=True).move(at).grime(.35).tint()


def arcplate(rad, y0, y1, a0, a1, t, n=8, lean=0.):
    """A plate bent around y: angles in degrees, t thick, lean: how far its top is turned against its foot (degrees). All rims closed, wear at the rims."""
    an = np.radians(np.linspace(a0, a1, n + 1)); c = lambda a, y, r: np.stack([r * np.cos(a), np.full_like(a, y), r * np.sin(a)], 1); k = math.radians(lean); r0, r1 = rad(y0), rad(y1); w = (r0 + t) * abs(an[-1] - an[0]) / 2; h = (y1 - y0) / 2; out = []
    A, B = c(an[::-1], y0, r0 + t), c(an[::-1] + k, y1, r1 + t); m = sheet(np.stack([A, B])[:, :], lit=True); u = np.tile(np.linspace(-w, w, n + 1), 2); m.e = np.stack([u, np.repeat([-h, h], n + 1), np.full(2 * n + 2, w), np.full(2 * n + 2, h)], 1); out.append(m)
    for P, Q in ((c(an[::-1], y1, 1)[:, :] * 0 + c(an[::-1] + k, y1, r1 + t), c(an[::-1] + k, y1, r1)), (c(an[::-1], y0, r0), A)): out.append(sheet(np.stack([P, Q])))
    for a, s in ((an[0], 1), (an[-1], -1)):
        P = np.array([[(r0 + t) * math.cos(a), y0, (r0 + t) * math.sin(a)], [r0 * math.cos(a), y0, r0 * math.sin(a)], [r1 * math.cos(a + k), y1, r1 * math.sin(a + k)], [(r1 + t) * math.cos(a + k), y1, (r1 + t) * math.sin(a + k)]]); out.append(quad(*(P if s > 0 else P[::-1]), lit=False))
    return join(out).tint()


STROKES = {'0': '10 30 41 45 36 16 05 01 10', '1': '05 26 20', '2': '05 16 36 45 44 00 40', '3': '06 46 23 33 42 41 30 10 01', '4': '30 36 02 42', '5': '46 06 03 33 42 41 30 10 01', '6': '45 36 16 05 01 10 30 41 42 33 03', '7': '06 46 10', '8': '13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33', '9': '01 10 30 41 45 36 16 05 04 13 43', 'T': '06 46|26 20', 'F': '00 06 46|03 33', 'L': '06 00 40', 'K': '00 06|46 03|13 40', 'G': '45 36 16 05 01 10 30 41 43 23', 'N': '00 06 40 46', 'C': '45 36 16 05 01 10 30 41', '-': '13 33', '.': '20 21', ' ': ''}


def mark(text, h, at=(0, 0, 0), turn=None, out=.005, w=.13, bevel=0.):
    """Raised casting marks: numbers and letters from straight strokes, middle of the text at zero, facing +z. h: height of the letters."""
    u = h / 6; q = []; x0 = -(len(text) * 5.6 - 1.6) * u / 2
    for i, c in enumerate(text):
        for line in STROKES[c].split('|'):
            p = [np.array([x0 + (i * 5.6 + int(a[0])) * u, (int(a[1]) - 3) * u]) for a in line.split()]
            for k, (a, b) in enumerate(zip(p[:-1], p[1:])): d = b - a; l = np.linalg.norm(d); q.append(box(l + h * w * .8, h * w, out + .001 * (k % 3) * (out > .003) * .4, bevel, (*(a + b) / 2, out / 2), rot(z=math.degrees(math.atan2(d[1], d[0]))), skip='z', lit=False))
    return join(q).tint(.8).move(at, turn)


def slab(x0, x1, y0, y1, z, t, nx=6, ny=6, bevel=.008, amp=.006):
    """A plate that faces the hall, with enough points for soot, heat and dents. z: its front, t: thick."""
    w, h = (x1 - x0) / 2, (y1 - y0) / 2; X, Y = np.meshgrid(np.linspace(-w + bevel, w - bevel, nx + 1), np.linspace(-h + bevel, h - bevel, ny + 1)); m = sheet(np.stack([X, Y, np.zeros_like(X)], -1), lit=True); m.e = np.stack([X.ravel(), Y.ravel(), np.full(X.size, w), np.full(X.size, h)], 1); out = [m]
    r = [(-w + bevel, -h + bevel), (w - bevel, -h + bevel), (w - bevel, h - bevel), (-w + bevel, h - bevel)]; o = [(-w, -h), (w, -h), (w, h), (-w, h)]; f = lambda p, q: (p[0], p[1], q)
    for i in range(4): a, b, c, d = r[i], r[(i + 1) % 4], o[i], o[(i + 1) % 4]; out += [quad(f(c, -bevel), f(d, -bevel), f(b, 0), f(a, 0), lit=False), quad(f(c, -t), f(d, -t), f(d, -bevel), f(c, -bevel), lit=False)]
    m = join(out).move(((x0 + x1) / 2, (y0 + y1) / 2, z)); m.p[:, 2] += amp * noise(m.p * [1, 1, 0] + 4, 1.1, 2); return m.shift().tint()


def squared(prof, corner=.12, n=3, lit=True, smooth=30):
    """Like lathe(), but around a square with round corners: a line of (half side, height) points."""
    q = np.asarray(prof, float); d = np.diff(q, axis=0); ln = np.hypot(d[:, 0], d[:, 1]) + 1e-9; nr = np.stack([d[:, 1], -d[:, 0]], 1) / ln[:, None]; t = np.radians(np.concatenate([np.linspace(a, a + 90, n + 1) for a in (0, 90, 180, 270)] + [[360]])); sx = np.sign(np.cos(np.radians([45] * (n + 1) + [135] * (n + 1) + [225] * (n + 1) + [315] * (n + 1) + [45]))); sz = np.sign(np.sin(np.radians([45] * (n + 1) + [135] * (n + 1) + [225] * (n + 1) + [315] * (n + 1) + [45]))); out = []
    hard = [True] + [nr[i - 1] @ nr[i] < math.cos(math.radians(smooth)) for i in range(1, len(d))] + [True]; m = len(t)
    for i in range(len(d)):
        a = nr[i] if hard[i] else nr[i] + nr[i - 1]; b = nr[i] if hard[i + 1] else nr[i] + nr[i + 1]; P, N, E = [], [], []
        for (r, y), nn, s in ((q[i], a / np.linalg.norm(a), -1), (q[i + 1], b / np.linalg.norm(b), 1)): c = min(corner, r * .9); P.append(np.stack([sx * (r - c) + c * np.cos(t), np.full(m, y), sz * (r - c) + c * np.sin(t)], 1)); N.append(np.stack([nn[0] * np.cos(t), np.full(m, nn[1]), nn[0] * np.sin(t)], 1)); E += [(0, s * ln[i] / 2, K.FAR, ln[i] / 2)] * m
        u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[int(q[i + 1][0] > q[i][0])], axis=0), axis=1))]); uv = np.concatenate([np.stack([u, np.full(m, v)], 1) for v in (q[:i + 1, 1].sum() * 0 + ln[:i].sum(), ln[:i + 1].sum())]); f = [x for j in range(m - 1) for x in ((j, j + m + 1, j + 1), (j, j + m, j + m + 1))]; out.append(Mesh(np.concatenate(P), np.concatenate(N), f, uv, E, None, np.zeros(2 * m), uv))
    z = join(out).shift().tint(); return z if lit else z.dots()


# ---- the ladle in its own space: y along the vessel from the bottom, the lip at +x, the pins at +-z

R, H, TILT, FACE = L['ladle']['radius'], L['ladle']['height'], L['ladle']['tilt'] + 6, 27      # FACE: how far the mouth turns to the camera
RB, IN, PIN = R - .17, R - .27, 1.47                                          # radius at the bottom, inside the brick, height of the pins
T = rot(y=-FACE) @ rot(z=-TILT); YAW = rot(y=-FACE); FLOW = YAW @ np.array([1., 0, 0]); LIP = np.array(L['pour']['lip'], float)
END = np.array([R + .30, H + .06, 0.])                                        # where the floor of the spout ends
ZERO = LIP - FLOW * .135 - UP * .02 - T @ END
rad = lambda y: RB + (R - RB) * y / H
put = lambda m: m.move(ZERO, T)
world = lambda p: ZERO + np.asarray(p, float) @ T.T
polar = lambda r, a, y: np.array([r * math.cos(math.radians(a)), y, r * math.sin(math.radians(a))])


def heat(m, k=1.):
    """Soot toward the mouth, dull red near the lip (own space)."""
    p = m.p; a = np.degrees(np.arctan2(p[:, 2], p[:, 0])); near = np.exp(-(a / 34) ** 2) * np.clip((p[:, 1] - H + .95) / .9, 0, 1) ** 1.6; n = noise(p, 2.2, 3)
    m.c[:, 0] = np.clip(m.c[:, 0] + .50 + .4 * np.clip((p[:, 1] - 1.7) / 1.0, 0, 1) + .30 * n, 0, 1); m.c[:, 2] = np.maximum(m.c[:, 2], k * np.clip(near * (.62 + .25 * n), 0, .6)); return m


def bare(m):
    """The same without its flat front and back: for plates that stand behind each other."""
    m.f = m.f[~(np.abs(m.n[m.f][:, :, 2]) > .99).all(1)]; return m


def shell(S):
    cut = [(0., 0.), (.90, .017), (1.80, .034), (H, 0)]; prof = [(0, .16), (RB - .09, .16), (RB - .09, .035), (rad(.035), .035)]
    for (y0, o0), (y1, _) in zip(cut[:-1], cut[1:]):
        if y0: prof += [(rad(y0) + o0 - .004, y0), (rad(y0) + o0, y0 + .005)]
        prof += [(rad(y) + o0, y) for y in ([y0 + .45] if y0 < 1.5 else [2.1, 2.45]) if y0 < y < y1 - .02] + [(rad(y1) + o0, y1)]
    S.add('scale', put(heat(warp(lathe(prof, 60, lit=True, smooth=28), .017, 1.5, 3, outward))), density=1.1); P, N = [], []
    def row(y, off, step, a0=-50, a1=182):
        r = rad(y) + off
        for a in np.arange(a0, a1, math.degrees(step / r)): P.append(polar(r, a, y)); N.append(polar(1, a, 0))
    for y, o in ((.90, .017), (1.80, .034)): row(y + .05, o, .185); row(y - .05, o - .017, .185)
    for y0, y1, o, an in ((.10, .80, 0, (8, 66, 131)), (1.0, 1.70, .017, (-24, 36, 152)), (1.9, 2.36, .034, (18, 66, 116, 168))):      # butt straps with their rivets
        for a in an:
            S.add('scale', put(heat(arcplate(lambda y: rad(y) + o - .004, y0, y1, a - 3.6, a + 3.6, .018, 2))))
            for y in np.arange(y0 + .06, y1, .185):
                for d in (-2.2, 2.2): P.append(polar(rad(y) + o + .013, a + d, y)); N.append(polar(1, a, 0))
    S.add('scale', put(heat(rivets(P, N, .025))))
    # rings: a flat one below, two deep box rings that carry the pins, the heavy collar at the mouth. Closed only where somebody can look
    def ring(y, h, d, off=0, mat='scale', a0=-75, a1=205): r = rad(y); b = .012; S.add(mat, put(heat(warp(lathe([(r - .01, y - h / 2), (r + d - b, y - h / 2), (r + d, y - h / 2 + b), (r + d, y + h / 2 - b), (r + d - b, y + h / 2), (r - .01, y + h / 2)], 36, lit=True, arc=a1 - a0, start=a0), .008, 1.4, 2, outward))))
    ring(.36, .10, .055); ring(1.06, .035, .185); ring(1.17, .035, .185); ring(1.115, .08, .15); ring(1.80, .035, .205); ring(1.91, .035, .205); ring(1.855, .08, .17); ring(2.47, .05, .17, a0=-100, a1=230); ring(2.63, .055, .19, a0=-100, a1=230)
    ribs = []
    for a in np.arange(-50, 200, 12.5):
        if abs(a - 90) > 28: ribs.append(box(.13, .56, .026, .005, (rad(1.485) + .075, 1.485, 0), lit=False, skip='xyY').move(turn=rot(y=-a)))
        ribs.append(box(.15, .105, .024, .004, (rad(2.55) + .08, 2.55, 0), lit=False, skip='xyY').move(turn=rot(y=-a - 5)))
    S.add('scale', put(heat(join(ribs))))
    P, N = [], []
    for a in np.arange(-50, 182, 11.6): P.append(polar(rad(1.115) + .15, a, 1.115)); P.append(polar(rad(1.855) + .17, a + 2, 1.855)); N += [polar(1, a, 0)] * 2
    S.add('scale', put(heat(rivets(P, N, .024))))
    # what is left of the hazard band
    left = lambda a: noise(np.array([[a * .045, 3.1, .5]]), 1, 2)[0] - .9 * math.exp(-(a / 46) ** 2); st = 360 / 46
    for i in range(46):
        a = -60 + i * st * .72
        if a > 190: break
        v = left(a)
        if v > -.42: S.add('yellow' if i % 2 else 'black', put(heat(arcplate(lambda y: rad(y) + .037, 2.08, 2.30, a, a + st * .72 * (1 if v > -.2 else .7), .004, 1, lean=-5.2).grime(.45))))



def mouth(S):
    """Brick lining, its worn head course, the slag crust around the rim, the spout and the steel."""
    y = [H - .03, H - .3, H - .62, H - 1.0, H - 1.5, H - 2.05, .34]; m = lathe([(IN - .02 + .05 * i / 6, v) for i, v in enumerate(y)] + [(0, .30)], 44, smooth=80, lit=True); m = warp(m, .035, 2.6, 3, outward); p = m.p; a = np.degrees(np.arctan2(p[:, 2], p[:, 0]))
    m.c[:, 2] = np.clip(.80 + .17 * np.exp(-(a / 80) ** 2) + .13 * noise(p, 2.6, 2) + .07 * noise(p, 7., 2) - .16 * np.clip((p[:, 1] - H + .40) / .40, 0, 1), .3, 1.0); S.add('brick', put(m.grime(.3)))
    k = 44; br = []                                                           # head course: single bricks, some worn down, some gone
    for i in range(k):
        a = i * 360 / k; d = min(a, 360 - a)
        if d < 13 or K.rng.random() < .08: continue
        w = 2 * math.pi * (IN + .12) / k - .012; h = .16 + K.rng.uniform(-.045, .02); b = box(.235 + K.rng.uniform(-.03, .01), h, w, .014, (IN + .125, H - .04 + h / 2 - .08, 0), rot(z=K.rng.uniform(-2, 2)), skip='y', lit=False).move(turn=rot(y=-a)); g = np.clip(.46 * math.exp(-(d / 80) ** 2) + .24, 0, 1); b.c[:, 2] = g * np.clip(1.35 - (np.hypot(b.p[:, 0], b.p[:, 2]) - IN) / .28, .15, 1); br.append(b.grime(.35))
    S.add('brick', put(join(br)))
    # crust: slag that flowed over the rim and froze, thick lobes with sharp creases between them at the lip, thin at the sides. There the glowing head course looks out of it
    c = np.array([(IN - .02, -.24), (IN - .035, -.10), (IN + .02, .02), (IN + .11, .05), (R + .01, .045), (R + .11, .03), (R + .18, -.01), (R + .195, -.08), (R + .185, -.17), (R + .175, -.26), (R + .10, -.34), (R + .05, -.44), (R + .045, -.60)]); k = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(c, axis=0).T))]); an = np.concatenate([np.arange(-150, -66, 6.), np.arange(-66, 66.1, 1.5), np.arange(72, 151, 6.)])[::-1]; m_ = 14; sp = np.linspace(0, 1, m_) ** .92; P, G, GR = [], [], []
    for a in an:
        w = math.exp(-(a / 58) ** 2); run = noise(np.array([[a * .13, 1.7, .3], [a * .31, 6.1, .3]]), 1., 2); end = .64 + w * (.34 + .42 * run[0] + .14 * run[1]) - .06 * (1 - w); q0 = np.clip((1 - w) * (.19 + .13 * run[1]), 0, .30); q = np.minimum(q0 + sp * (end - q0), k[-1]); x, y = np.interp(q, k, c[:, 0]), np.interp(q, k, c[:, 1]); dx, dy = np.interp(q + .03, k, c[:, 0]) - np.interp(q - .03, k, c[:, 0]), np.interp(q + .03, k, c[:, 1]) - np.interp(q - .03, k, c[:, 1]); ln = np.hypot(dx, dy) + 1e-9; nx, ny = -dy / ln, dx / ln
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a)); o = np.stack([ca * x, y, sa * x], 1); lane = noise(np.stack([np.full(m_, a * .105), q * 2.9, np.full(m_, 2.)], 1), 1., 2); lobe = 1 - np.clip(1 - np.abs(lane) * 1.9, 0, 1) ** 2; knob = noise(o + 3, 4.6, 2); fine = noise(o + 7, 11., 2)
        t = .004 + .050 * w + (.030 + .070 * w) * lobe + (.018 + .030 * w) * knob + .012 * fine; t = np.where(sp > .8, t * np.sqrt(np.clip((1 - sp) / .2, 0, 1)) - .05 * np.clip((sp - .8) / .2, 0, 1) ** 2, t) - .05 * np.clip((.12 - sp) / .12, 0, 1)
        P.append(np.stack([ca * (x + nx * t), H + y + ny * t, sa * (x + nx * t)], 1)); hot = math.exp(-(a / 26) ** 2); G.append(np.clip(.06 + .28 * w * (1 - .6 * sp) + .32 * hot * (1 - .75 * sp) + (.16 + .26 * w) * np.exp(-(sp / .12) ** 2) - .9 * (t - .05 - .06 * w) + .05 * knob, .02, .80)); GR.append(np.clip(.45 - 5 * (t - .03 - .05 * w), 0, 1))
    m = sheet(np.transpose(np.array(P), (1, 0, 2))); m = m if (m.n * (m.p - [0, H - .1, 0]))[:, 1].sum() > 0 else m.flip(); m.c[:, 2] = np.array(G).T.ravel(); m.c[:, 0] = np.array(GR).T.ravel(); S.add('molten', put(m.tint()))
    # the spout: steel trough, thick refractory in it, crust on its edges, steel over it
    A, E = np.array([IN - .06, H - .27]), END[:2]; ax = E - A; ln = np.linalg.norm(ax); ax /= ln; up = np.array([-ax[1], ax[0]]); low = lambda t: .125 * np.clip((t - .62) / .38, 0, 1) ** 1.5          # low(t): the walls of the spout get lower toward the lip
    def trough(prof, t0, t1, w0=1., w1=.74, n=5):
        rows = []
        for t in np.linspace(t0, t1, n): k = w0 + (w1 - w0) * t; o = A + ax * ln * t; rows.append([(o[0] + up[0] * g, o[1] + up[1] * g, z * k) for z, h in prof for g in [h - low(t) * min(max(h, 0) / .2, 1)]])
        return np.array(rows)
    for prof, mat, g in (([(-.30, .20), (-.27, -.03), (-.19, -.115), (.19, -.115), (.27, -.03), (.30, .20)], 'steel', .30), ([(.245, .235), (.20, .05), (.12, .0), (-.12, .0), (-.20, .05), (-.245, .235)], 'brick', .85)):
        q = sheet(trough(prof, 0 if mat == 'brick' else .25, 1)[:, ::-1]); q = warp(q, .012, 5, 2) if mat == 'brick' else q; q.c[:, 2] = g * (.75 + .25 * np.clip((q.p[:, 0] - A[0]) / .4, 0, 1)); S.add(mat, put(q.grime(.4)))
    e = trough([(-.30, .20), (-.27, -.03), (-.19, -.115), (.19, -.115), (.27, -.03), (.30, .20)], 1, 1, n=2)[0]; i_ = trough([(-.245, .235), (-.20, .05), (-.12, 0), (.12, 0), (.20, .05), (.245, .235)], 1, 1, n=2)[0]; q = sheet(np.stack([e, i_])); S.add('brick', put(q.glow(.72).grime(.3)))
    for s in (-1, 1):                                                         # crust on both edges of the spout. It ends in a nose that hangs over the corner of the lip
        ts = np.append(np.linspace(.05, 1., 8), 1.07); pts = [A + ax * ln * t + up * (.225 - low(t) + .012 * math.sin(9 * t + s) - .085 * (t > 1.01)) for t in ts]; r = np.array([.055, .07, .062, .085, .07, .092, .082, .080, .012]) * .95; q = tube([(p_[0], p_[1], s * .272 * (1 - .26 * t)) for p_, t in zip(pts, ts)], r, 9); q = warp(q, .022, 6, 2); q.c[:, 2] = .50; S.add('molten', put(q.tint()))
    S.add('steel', put(join([box(.03, .30, .02, .003, (R + .12, H - .20, s * .31), rot(z=-20), lit=False) for s in (-1, 1)] + [box(.30, .02, .025, .003, (R + .16, H - .17, s * z), rot(z=28), lit=False) for s in (-1, 1) for z in (.10, .20)]).glow(.35).grime(.6)))
    # steel: the level pool inside, a little lower than the stream that src/stage/molten.js draws from the root of the spout on
    y0 = world((A[0], A[1], 0))[1] + .045; top = lambda x: (y0 - ZERO[1] - T[1, 0] * x) / T[1, 1]; rows = []
    for x in np.linspace(IN - .03, -IN + .03, 7): hw = math.sqrt(max((IN - .02) ** 2 - x * x, 1e-4)); rows.append([(x, max(min(top(x), H - .02), .32), z) for z in np.linspace(hw, -hw, 5)])
    S.add('molten', put(sheet(rows)).glow(1.0))
    # frozen drops, straight down in the world
    d = []
    for i in range(16):
        a = K.rng.normal(0, 30); a = a if abs(a) > 11 else 11 * np.sign(a + .01) + a; a = a if a > -50 else a + 90; w = math.exp(-(a / 50) ** 2); q = world(polar(R + .205 + K.rng.uniform(-.03, .01), a, H - .10 + K.rng.uniform(-.08, .05))); d.append(drip(q, K.rng.uniform(.06, .2) + .36 * w * K.rng.random() ** 1.5, K.rng.uniform(.012, .030), .42 * w * K.rng.uniform(.3, 1.3), 5))
    for i in range(8): q = world((R + .16 * K.rng.random() + .06, H - .12 + .08 * K.rng.random(), K.rng.uniform(-.24, .24))); d.append(drip(q, K.rng.uniform(.10, .42), K.rng.uniform(.014, .030), K.rng.uniform(.3, .62), 5))
    S.add('molten', join(d))
    for i in range(8): a = K.rng.normal(0, 34); y_ = H - K.rng.uniform(.34, .95); r = K.rng.uniform(.035, .10); S.add('molten', put(lump(polar(rad(y_) + .035, a, y_), (r * .8, r * 1.7, r * .42), i, 7, 5, turn=rot(y=-a + 90)).glow(.20 * math.exp(-(a / 35) ** 2))))


PINAT = world((0, PIN, 0)); OUTW = YAW @ np.array([0, 0, 1.])                  # middle between the pins, direction of the near pin


def pins(S):
    """Pins with their saddles, the laminated hooks, tilting quadrant with gear box."""
    for s in (1, -1):
        a = 90 * s; TT = rot(x=90 * s); n = 34 if s > 0 else 12; c = lambda m: put(m.move((0, PIN, 0), TT))
        S.add('steel', put(heat(arcplate(lambda y: rad(y) + .012, 1.185, 1.785, a - 25, a + 25, .055, 10)))); r0 = rad(PIN)
        S.add('steel', c(lathe([(.40, r0 + .03), (.40, r0 + .115), (.385, r0 + .13), (.27, r0 + .145), (.225, r0 + .17), (.205, r0 + .21), (.205, r0 + .66), (.21, r0 + .665), (.29, r0 + .665), (.30, r0 + .675), (.30, r0 + .725), (.29, r0 + .735), (.09, r0 + .735), (.085, r0 + .75), (0, r0 + .75)][0 if s > 0 else 5:10 if s < 0 else 99], n, lit=s > 0, smooth=25)).grime(.25))
        if s < 0: continue
        S.add('steel', c(join([K.bolt(.030, .026, (math.cos(b) * .225, r0 + .735, math.sin(b) * .225)) for b in np.arange(8) * math.pi / 4] + [box(.13, .16, .03, .006, (.32, r0 + .09, 0), rot(z=0), lit=False).move(turn=rot(y=k * 45 + 22)) for k in range(8)])).grime(.3))
        S.add('steel', put(rivets([polar(rad(y) + .066, a + q, y) for y in (1.235, 1.735) for q in np.linspace(-22, 22, 9)] + [polar(rad(y) + .066, a + q, y) for y in np.linspace(1.33, 1.64, 4) for q in (-22.6, 22.6)], [polar(1, a, 0)] * 26, .026)))
    # laminated hooks: plates riveted together, they hang straight in the world
    arc = lambda r, a0, a1, n, x=0., y=0.: [(x + r * math.cos(t), y + r * math.sin(t)) for t in np.radians(np.linspace(a0, a1, n))]
    out = arc(.56, 186, 366, 15, 0, -.03) + [(.555, .12), (.52, .24), (.44, .31), (.335, .32), (.262, .25), (.235, .12)] + arc(.232, 0, -180, 11)[1:] + [(-.222, .18), (-.15, .46), (.03, .82), (.17, 1.12), (.215, 1.45), (.215, 1.98)] + arc(.345, -38, 218, 13, 0, 2.28) + [(-.215, 1.98), (-.215, 1.5), (-.265, 1.2), (-.40, .88), (-.50, .55), (-.55, .2)]; r0 = rad(PIN)
    for s in (1, -1):
        HK = lambda m: m.move(PINAT + OUTW * s * (r0 + .45), YAW); k = 5 if s > 0 else 1; th = .264 / k; e = K.rng.normal(0, .006, (k, 2))
        S.add('steel', HK(join([(lambda m: m if i == k - 1 else bare(m))(extrude(out, th - .007, .006, (e[i][0], e[i][1], (i - (k - 1) / 2) * th), smooth=24, lit=i == k - 1, back=False)).tint() for i in range(k)])).grime(.18))
        if s < 0: continue
        pts = [(-.42, -.2), (-.27, -.42), (0, -.47), (.27, -.42), (.43, -.18), (-.38, .30), (-.40, .12), (-.27, .62), (-.12, .84), (-.10, 1.12), (.09, 1.14), (-.12, 1.45), (.12, 1.45), (-.12, 1.8), (.12, 1.8), (-.2, 2.42), (.2, 2.42)]; S.add('steel', HK(rivets([(x, y, .134) for x, y in pts], (0, 0, 1), .034, 6))); S.add('steel', HK(tube([(.232 * math.cos(t), .232 * math.sin(t), 0) for t in np.radians(np.linspace(-172, -8, 12))], .02, 6).move(scale=(1, 1, 8.2))).grime(.1))
        S.add('yellow', HK(join([box(.31, .16, .30, .01, (0, 1.62, 0)), box(.31, .10, .30, .01, (0, 1.32, 0))]).grime(.5)))
        # toothed quadrant on the pin, pinion and gear box on the hook
        m, z0, z1 = .044, -38, 52; pr = .70; pt = []; st = math.degrees(m * math.pi / pr)
        for a in np.arange(z0, z1, st):
            for q, r in ((-.27, pr - .052), (-.20, pr), (-.11, pr + .043), (.11, pr + .043), (.20, pr), (.27, pr - .052)): t = math.radians(a + q * st); pt.append((r * math.cos(t), r * math.sin(t)))
        quad_ = pt + [(.60 * math.cos(math.radians(z1 + 4)), .60 * math.sin(math.radians(z1 + 4)))] + arc(.30, z1 + 40, z1 + 180, 6) + arc(.30, z0 - 160, z0 - 40, 5) + [(.60 * math.cos(math.radians(z0 - 4)), .60 * math.sin(math.radians(z0 - 4)))]
        QQ = lambda m_: m_.move(PINAT + OUTW * (r0 + .235), YAW)
        S.add('green', QQ(extrude(quad_, .075, .008, smooth=20, back=False)).grime(.35)); S.add('green', QQ(mark('L 3', .13, (-.13, -.40, .0375), rot(z=-18), .006, .15)).grime(.2)); S.add('steel', HK(mark('60 T', .13, (.032, .98, .1285), rot(z=-20), .007, .16)).grime(.05)); S.add('steel', QQ(bolts([(.40 * math.cos(math.radians(a)), .40 * math.sin(math.radians(a)), .038) for a in np.arange(-150, 210, 45)], (0, 0, 1), .030, .024)))
        g = math.radians(40); gx, gy = (pr + .10) * math.cos(g), (pr + .10) * math.sin(g); S.add('steel', QQ(lathe([(0, -.06), (.085, -.06), (.095, -.05), (.095, .05), (.085, .06), (.05, .06), (.05, .30)], 12, (gx, gy, 0), rot(x=90))))
        G = lambda m_: m_.move(PINAT + OUTW * (r0 + .47) + YAW @ np.array([gx, gy, 0.]), YAW)
        S.add('green', G(join([box(.40, .52, .24, .03, (0, .05, 0)), box(.46, .06, .28, .012, (0, .05, 0)), box(.30, .20, .30, .03, (0, .30, 0)), cyl(.17, .10, 20, .015, (0, -.02, .15), rot(x=90)), cyl(.085, .10, 14, .012, (0, .30, .18), rot(x=90))]).grime(.35))); S.add('steel', G(join([bolts([(x, .05 + y, .13) for x in (-.21, -.10, .10, .21) for y in (0,)], (0, 0, 1), .018, .016), bolts([(.13 * math.cos(b), -.02 + .13 * math.sin(b), .20) for b in np.arange(6) * math.pi / 3], (0, 0, 1), .015, .013)])))
        S.add('paint', G(join([lathe([(0, -.22), (.11, -.22), (.125, -.2), (.125, .16), (.14, .17), (.14, .20), (0, .20)][:], 20, (0, .62, 0), lit=False)] + [box(.012, .34, .03, 0, (.128, .58, 0), lit=False).move((0, 0, 0)).move(turn=rot(y=b)) for b in np.arange(0, 360, 30)]))); S.add('steel', G(join([box(.62, .07, .05, .006, (-.42, .16, -.05), lit=False), box(.62, .07, .05, .006, (-.42, -.12, -.05), lit=False)])))
        wh = [(.27 * math.cos(b), .27 * math.sin(b), 0) for b in np.linspace(0, 2 * math.pi, 21)]; S.add('yellow', G(join([tube(wh, .017, 6)] + [tube([(0, 0, 0), (.27 * math.cos(b), .27 * math.sin(b), 0)], .012, 5) for b in np.arange(5) * math.tau / 5] + [cyl(.045, .07, 10, .006, turn=rot(x=90)), cyl(.016, .11, 8, .004, (.27, 0, .06), rot(x=90))]).move((0, .30, .30))).grime(.4)); S.add('steel', G(cyl(.022, .16, 8, .002, (0, .30, .24), rot(x=90))))


def bail(S):
    """Lifting beam, sheaves, ropes, trolley, the crane that carries the ladle, the tilting chain. High above the picture, so only its big shapes and the undersides."""
    r0 = rad(PIN) + .45; top = PINAT + UP * 2.28; B = lambda m: m.move(top + UP * .16, YAW)                                     # z runs along the beam
    S.add('paint', B(join([box(.05, .62, 2 * r0 + .70, .008, (s * .17, .16, 0)) for s in (-1, 1)] + [box(.50, .05, 2 * r0 + .66, .008, (0, y, 0)) for y in (-.13, .45)]).grime(.5))); S.add('paint', B(join([box(.40, .52, .03, 0, (0, .16, z), lit=False, skip='yYxX') for z in np.linspace(-r0 + .5, r0 - .5, 4)])))
    for s in (-1, 1): S.add('steel', B(join([cyl(.115, .62, 14, .012, (0, -.16, s * r0), rot(z=90)), cyl(.18, .03, 16, .006, (.215, -.16, s * r0), rot(z=90))]).grime(.25)), B(bolts([(.196, y, s * r0 + z) for z in (-.26, .26) for y in (-.02, .34)], (1, 0, 0), .024, .02)))
    by, bz = L['crane']['beam'] - .14, top[2]; tr = top * [1, 0, 1] + UP * (by + .30); ropes = []             # by: middle of the girders. Everything stays under the lower chords of the roof
    for s in (-1, 1):
        c = top + UP * .72 + YAW @ np.array([0, 0, s * .8]); X = lambda m: m.move(c, YAW)
        S.add('paint', X(join([extrude([(-.30, -.30), (.30, -.30), (.34, .0), (.2, .32), (-.2, .32), (-.34, .0)], .04, .01, (x, 0, 0), rot(y=90), lit=False) for x in (-.16, .16)])).grime(.5)); S.add('steel', X(join([lathe([(.05, -.05), (.27, -.05), (.24, -.015), (.24, .015), (.27, .05), (.05, .05)], 16, (x, .02, 0), rot(z=90)) for x in (-.065, .065)])))
        for x in (-.065, .065):
            for z in (-.25, .25): a = c + YAW @ np.array([x, .02, z]); b = tr + YAW @ np.array([x * 1.2, -.1, s * .8 + z * .7]); ropes.append(tube([a, b], .014, 5))
    S.add('steel', join(ropes).grime(.5))
    # crane bridge along x on the rails of the hall, trolley with its drum
    for s in (-1, 1): z = bz + s * 1.15; S.add('paint', beam((-9.0, by, z), (9.0, by, z), .42, .80, .022).grime(.35)); S.add('paint', join([box(.012, .74, .19, 0, (x, by, z + .105), lit=False, skip='yYz') for x in np.arange(-8.4, 8.6, 1.2)]))
    for s in (-1, 1): S.add('paint', box(.36, .5, 3.6, .02, (s * 9.2, by + .32, bz))); S.add('steel', *[cyl(.20, .10, 14, .01, (s * 9.2, 7.624, bz + z), rot(z=90)) for z in (-1.45, 1.45)])
    S.add('paint', box(1.7, .14, 2.9, .012, (tr[0], by + .47, bz), skip='Y')); S.add('steel', cyl(.20, 1.5, 14, .02, (tr[0], by + .22, bz), rot(x=90)))
    q = world((-rad(.3) - .10, .30, 0)); S.add('steel', put(join([box(.30, .22, .10, .012, (-rad(.3) - .06, .30, 0), lit=False)] + [box(.24, .5, .05, .008, (-rad(.3) - .02, .32, z), lit=False) for z in (-.10, .10)])), chain(q, (q[0], q[1] + 1.9, q[2]), .27, .034, n=4, seg=3).grime(.3), tube([(q[0], q[1] + 1.9, q[2]), (q[0], by, q[2])], .034, 5).grime(.4))



# ---- moulds on their car

def rounded(a, b, r, n=3):
    """Outline of a rectangle with round corners, counter clockwise."""
    return [(sx * (a - r) + r * math.cos(t), sy * (b - r) + r * math.sin(t)) for sx, sy, t0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for t in np.radians(np.linspace(t0, t0 + 90, n + 1))]


def moulds(S):
    M = L['moulds']; z, y1 = M['z'], M['y'] + .10; y0 = .07; hs = M['size'][0] / 2 - .06; g = K.rng                                  # y0: deck of the car, y1: rim
    for i, (x, h) in enumerate(zip(M['x'], M['heat'])):
        # the two on the left stand farther back, behind the feet of the gear frame
        at = np.array([x + (.10, .03, .0, .055, -.03)[i], 0, z + (-.265, -.25, .0, .02, -.02)[i]]); t = rot(y=(.4, -1.0, -.6, -2.4, 3.4)[i]); A = lambda m: m.move(at, t); w = hs; o = hs + .13;
        # old cast iron, nearly black with scale. Only the inner edge of the rim glows, in patches
        def hot(m, k=.58): q = (m.p - at) @ np.asarray(t); near = np.clip(1 - (np.maximum(np.abs(q[:, 0]), np.abs(q[:, 2])) - w) / .13, 0, 1); up = np.clip((m.p[:, 1] - y0 - .10) / (y1 - y0 - .10), 0, 1); m.c[:, 2] = np.clip(k * (h - .25) * (.95 * near ** 2 + .18) * up ** 9 * (1 + 1.1 * noise(m.p, 5, 3)), 0, .55); m.c[:, 0] = np.clip(m.c[:, 0] + .86 + .30 * noise(m.p, 1.6, 3), 0, 1); return m
        Y = lambda f: y0 + f * (y1 - y0)
        prof = [(o + .10, y0), (o + .10, y0 + .065), (o + .08, y0 + .085), (o + .012, y0 + .095), (o, y0 + .12), (o, y1 - .155), (o + .05, y1 - .125), (o + .062, y1 - .11), (o + .062, y1 - .022), (o + .042, y1), (w + .022, y1), (w, y1 - .022), (w - .004, y1 - .26)]
        S.add('plate', hot(A(warp(squared(prof, .13), .007, 2.6, 2, outward))), density=1.2)
        # deep upright ribs as on a real mould, a heavy band with its cast number, short pins at both sides for the crane
        rb = [box(.075, y1 - y0 - .245, .080, .016, (q, (y0 + y1) / 2 - .025, o + .026), lit=False, skip='zyY') for q in (-.42, -.21, 0, .21, .42)] + [box(.080, y1 - y0 - .245, .075, .016, (s * (o + .026), (y0 + y1) / 2 - .025, q), lit=False, skip=('x' if s > 0 else 'X') + 'yY') for q in (.34, .02) for s in (-1, 1)]; S.add('plate', hot(A(join(rb))))
        S.add('steel', hot(A(join([lathe([(.105, 0), (.105, .025), (.062, .04), (.062, .085), (.082, .092), (.082, .112), (.0, .116)], 9, (s * (o + .004), Y(.52), .18), rot(z=-90 * s)) for s in (-1, 1)])), .35)); S.add('steel', hot(A(mark(str(i + 1) + (' - 6' if i % 2 else ' - 4'), .070, (.20 if i % 2 else -.22, y1 - .066, o + .060), None, .008, .17)), .5))
        # steel, or a half frozen crust on it that breaks at the wall
        q = np.linspace(-1, 1, 9); X, Z = np.meshgrid(q, q[::-1]); r = np.maximum(np.abs(X), np.abs(Z)); q = np.stack([X * (w + .004), np.zeros_like(X), Z * (w + .004)], -1); e = noise(q.reshape(-1, 3) + i * 5, 4, 3).reshape(X.shape); q[..., 1] = M['y'] + (.02 * e - .018 * r ** 4) * (1.2 if h < .9 else .5); m = sheet(q); m = m if m.n[:, 1].mean() > 0 else m.flip(); m.c[:, 2] = np.clip(h + .10 * e.ravel() - .10 * (r.ravel() > .95), 0, 1.1); S.add('molten', A(m))
        # overflow: tongues that ran over the rim, crust on the rim
        for k in range(3 if h > .3 else 1):
            q0 = (k - 1) * .29 + g.uniform(-.09, .09); wd = g.uniform(.035, .11); l = g.uniform(.05, .36) * (.6 + h * .7); prof = np.array([(w - .05, -.03), (w + .03, .012), (o - .02, .016), (o + .055, .006), (o + .066, -.05), (o + .058, -.10 - l * .32), (o + .024, -.13 - l * .93), (o + .012, -.15 - l)]); th = np.linspace(-1, 1, 5); rows = []; fat = .020 + .34 * wd
            for j, (a, b) in enumerate(prof): ww = wd * (1., 1., .96, .90, .80, .70, .76, .34)[j]; up = (.5, .9, 1., .8, .3, 0, 0, -.3)[j] * fat; out_ = (0, 0, 0, .55, .95, 1., 1.15, .45)[j] * fat; rows.append([(q0 + ww * v + .02 * math.sin(j + k), y1 + b + up * math.sqrt(1 - v * v) - .02 * v * v, a + out_ * math.sqrt(1 - v * v) - .012 * v * v) for v in th])
            m = sheet(rows); m = m if m.n[:15, 1].mean() > 0 else m.flip(); m = warp(m, .012, 7, 2); m.c[:, 2] = np.repeat(np.linspace(1, .30, 8), 5) * min(.80, .18 + h * .58); S.add('molten', A(m))
        for k in range(5): q0 = g.uniform(-.5, .5); r = g.uniform(.03, .075); S.add('molten', A(lump((q0, y1 + .008, (1 if k < 4 else -1) * (w + g.uniform(.04, .14))), (r * 1.5, r * .55, r), i * 7 + k, 7, 4)).glow(.05 + .30 * (h - .25)))
        if i in (0, 4):                                                          # a cover plate with its ring, on one mould half pulled away
            lid = join([box(.98, .055, .92, .014, lit=False), box(.14, .05, .92, .01, (0, .045, 0), lit=False, skip='y'), box(.98, .05, .12, .01, (0, .043, 0), lit=False, skip='y'), tube([(.09 * math.cos(b), .115 + .09 * math.sin(b), 0) for b in np.linspace(0, 2 * math.pi, 13)], .014, 6)]).tint().grime(.35)
            S.add('plate', A(lid.move((.03, y1 + .034, -.05), rot(y=7, z=1.2))) if i else A(lid.move((-.12, y1 + .036, .05), rot(y=8))))
    # two cars, coupled: deck plates, side beams, wheels, on narrow rails in the pit. f: front edge, the left one stays behind the gear frame
    zt = z - .10
    for x0, x1, f, b, xs in ((-3.61, -.70, z + .435, z - .97, (-3.0, -1.35)), (-.62, 3.91, z + .75, z - .75, (0., 3.2))):
        cx, ln = (x0 + x1) / 2, x1 - x0; S.add('plate', box(ln, .035, f - b, .005, (cx, y0 - .018, (f + b) / 2), skip='y').grime(.45)); S.add('paint', *[beam((x0, -.06, q), (x1, -.06, q), .13, .22, .02).grime(.35) for q in (f - .09, b + .09)])
        S.add('steel', rivets([(x, .012 - .035, f - .015) for x in np.arange(x0 + .1, x1, .42)], (0, 0, 1), .017)); S.add('paint', join([box(.03, .17, .055, .003, (x, -.06, f - .06), lit=False, skip='zyY') for x in np.arange(x0 + .3, x1, .62)]))
        for x in xs: S.add('paint', box(.20, .15, .05, .01, (x, -.15, f - .05), lit=False, skip='z')); S.add('steel', lathe([(0, -.05), (.18, -.045), (.18, .02), (.215, .03), (.215, .05), (.16, .02), (0, .02)], 12, (x, -.155, zt + .36), rot(x=-90)).grime(.2))
    S.add('steel', box(.16, .06, .14, .01, (-.66, -.06, z), lit=False), cyl(.03, .16, 8, .004, (-.66, -.05, z)))
    for s in (-1, 1): S.add('steel', *[box(w, h, 10.3, .004, (-1.35, LOW + y, zt + s * .36), rot(y=90), lit=False, skip='yzZ') for w, h, y in ((.062, .035, .105), (.02, .07, .06))])
    S.add('paint', *[box(.18, .05, .86, 0, (x, LOW + .004, zt), lit=False, skip='yz').grime(.5) for x in np.arange(-6.3, 3.6, .74)])


def ground(S):
    """Slag, splash plates, spilled steel, launder, control stand, tongs and rods around the pit."""
    r = K.rng; M = L['moulds']; z = M['z']
    def slag(at, rx, h, rz, seed, nu, nv, rough, g):                            # a heap of broken slag, hot only in its cracks
        m = heap(at, rx, h, rz, seed, nu, nv, rough, .05); m = warp(m, .035, 5.5, 2, seed=seed); m.c[:, 2] = np.clip(g + .28 * noise(m.p, 3.5, 2), 0, .9); return m
    for x, dz, sx, h, sz, g in ((-2.22, -.24, .20, .10, .46, .12), (-.66, -.10, .17, .13, .50, .42), (.90, 0, .17, .11, .5, .55), (2.46, .1, .2, .12, .5, .10)): S.add('molten', slag((x, .072, z + dz), sx, h, sz, x, 12, 4, .3, g))      # what fell between the moulds
    for x, zz, s, h in ((-1.9, -9.05, .55, .24), (.75, -8.95, .7, .20), (2.7, -9.0, .6, .30), (-.3, -11.5, .8, .3), (3.6, -11.6, .7, .3)): S.add('molten', slag((x, LOW, zz), s, h, s * .7, x * 3, 16, 5, .6, .02))
    for x, zz, s, g in ((-.35, -9.12, .52, .5), (1.25, -9.2, .40, .42)): S.add('molten', slag((x, LOW + .002, zz), s, .055, s * .62, x + 2, 16, 4, .2, g))
    for i in range(13): x = r.uniform(-3.4, 3.6); s = r.uniform(.045, .12); S.add('molten', lump((x, LOW + s * .4, z + r.choice([1.05, 1.2, 1.4]) + r.uniform(-.15, .2)), (s * 1.3, s * .8, s), i, 7, 5, .5).glow(.02))
    for x, k, a, t in ((-.62, 1, 17, 3.5), (.98, -1, 21, -6)):                   # splash plates cut from scrap that lean against the car, and what hit them
        e = [(-.37, -.31), (.35, -.31), (.38, .12), (.29, .20), (.25, .31), (.06, .27), (-.05, .33), (-.24, .30), (-.36, .34)]; e = e if k > 0 else [(-x_ * .86, y_ * .9) for x_, y_ in e][::-1]; R_ = rot(z=t) @ rot(x=-a); c = np.array([x, .08, -9.27]); Q = lambda m: m.move(c, R_); m = extrude(e, .028, .005, smooth=10); S.add('plate', Q(m).grime(.35)); S.add('steel', Q(bolts([(k * .27, .14, .014), (k * .27, -.18, .014), (-k * .28, -.2, .014)], (0, 0, 1), .018, .014))); S.add('molten', Q(join([lump((r.uniform(-.28, .28), r.uniform(-.25, .2), .016), np.array([1, r.uniform(1, 2), .35]) * r.uniform(.016, .04), i, 6, 4) for i in range(6)])).glow(.10))
    # launder on trestles that leads from the furnace to the moulds, with a hot rest in it
    a, b = np.array([3.62, .98, -9.75]), np.array([2.22, .84, -9.98]); d = b - a; ll = np.linalg.norm(d); d /= ll; TL = np.stack([d, UP - d * d[1], np.cross(d, UP)], 1); TL[:, 1] /= np.linalg.norm(TL[:, 1]); q = [(-.20, .13), (-.15, -.10), (.15, -.10), (.20, .13), (.145, .13), (.09, .0), (-.09, .0), (-.145, .13)]
    S.add('plate', extrude(q, ll, .008).move((a + b) / 2, TL @ rot(y=90)).grime(.4)); S.add('steel', *[extrude([(-.235, .10), (-.18, -.135), (.18, -.135), (.235, .10), (.20, .10), (.155, -.103), (-.155, -.103), (-.20, .10)], .04, .004, lit=False).move(a + (b - a) * t, TL @ rot(y=90)).grime(.3) for t in (.05, .36, .68, .96)]); g = heap((0, 0, 0), ll / 2 * .95, .03, .075, 4, 14, 4).move((a + b) / 2 + UP * .012, TL); g.c[:, 2] = np.clip(.55 + .3 * noise(g.p, 6, 2), .1, .9); S.add('molten', g)
    for t in (.25, .8): c = a + (b - a) * t; S.add('steel', *[tube([(c[0], c[1] - .12, c[2] + s * .10), (c[0], LOW, c[2] + s * .30)], .022, 6) for s in (-1, 1)], box(.05, .05, .5, .004, (c[0], c[1] - .15, c[2]), lit=False))
    # control stand
    C = lambda m: m.move((1.84, -.19, -8.41), rot(y=-10)); S.add('green', C(join([box(.52, 1.12, .40, .018, (0, .60, 0)), box(.60, .05, .48, .01, (0, .03, 0)), box(.60, .035, .46, .008, (0, 1.19, .0), rot(x=16)), box(.40, .55, .012, .004, (0, .60, .207), lit=False)])).grime(.4)); S.add('steel', C(join([cyl(.028, .035, 8, .004, (x, 1.235 - .05 * k, -.08 + .17 * k), rot(x=16)) for x in (-.18, -.06, .06, .18) for k in (0, 1)] + [tube([(-.24, 1.2, -.05), (-.24, 1.42, -.02)], .010, 5), cyl(.022, .04, 8, .006, (-.24, 1.43, -.02)), box(.03, .09, .02, .003, (.16, .62, .222), lit=False)] + [bolts([(x, y, .213) for x in (-.18, .18) for y in (.36, .84)], (0, 0, 1), .010, .008)]))); S.add('steel', C(mark('L 3', .10, (0, .74, .213), None, .004, .16)))
    for x, g in ((-.18, .0), (-.06, .9), (.06, .0), (.18, .55)): S.add('lamp', C(lathe([(.019, 0), (.016, .012), (0, .018)], 8, (x, 1.256, -.085), rot(x=16), smooth=80)).glow(g))
    S.add('black', C(cables([(-.1, .1, -.2), (-.2, .03, -.3), (-.45, -.22, -.55), (-.9, -.24, -.8)], 3, .015, .05)))
    # rods, tongs and a skimmer lean on a rack
    RK = lambda m: m.move((-.74, LOW, -8.80), rot(y=-6)); S.add('paint', RK(join([tube([(s * .45, 0, .25), (s * .45, 1.15, 0), (s * .45, 0, -.25)], .022, 6) for s in (-1, 1)] + [tube([(-.5, 1.12, .02), (.5, 1.12, .02)], .024, 6)])))
    for i in range(6):
        x = -.40 + i * .16 + r.uniform(-.02, .02); l = r.uniform(1.9, 2.5); a = math.radians(r.uniform(13, 18)); foot = np.array([x + r.uniform(-.06, .06), .02, 1.12 * math.tan(a) + .02]); tip = foot + np.array([r.uniform(-.05, .05), math.cos(a), -math.sin(a)]) * l; m = tube([foot, foot + (tip - foot) * .5, tip], .012 + .003 * (i % 2), 6); S.add('steel', RK(m).grime(.4))
        if i in (1, 4): S.add('steel', RK(lathe([(.02, 0), (.10, .03), (.115, .075), (.105, .075), (.09, .04), (0, .02)], 12, tip, aim((.2, .3, 1)))).grime(.6))
        if i == 2: S.add('steel', RK(join([tube([tip, tip + (s * .07, .10, 0), tip + (s * .05, .20, 0), tip + (-s * .03, .27, 0)], .012, 6) for s in (-1, 1)])))


def build(S):
    shell(S); mouth(S); pins(S); bail(S); moulds(S); ground(S)
