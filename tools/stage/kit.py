"""Building blocks for the foundry: small meshes as plain arrays, light map charts, the GLB writer and the Blender scene.

Space is the game's own: metres, x right, y up, z to the camera. Every vertex carries
  p place, n normal, uv metres on the surface (divided by the material's tile size in the shader),
  e edge: place on the face and half size of the face (metres), so the shader can wear the paint off exactly at the edges,
  c colour: grime 0..1, tint 0..1 (random per part), glow 0..1, wet 0..1,
  k light map chart (local number, -1 = lit per vertex) and l place in that chart (metres).
"""
import json, math, os, struct
import numpy as np
try: import meshoptimizer as mo                                          # pip install meshoptimizer: a GLB a quarter of the size
except ImportError: mo = None

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE = os.path.join(HERE, '.cache'); OUT = os.path.join(ROOT, 'public', 'stage')
LAYOUT = json.load(open(os.path.join(ROOT, 'src', 'stage', 'layout.json')))
rng = np.random.default_rng(7)
F, FAR = np.float64, 9.0

# name: metres per repeat, mean colour for the light bake, source folder in .cache
MATERIALS = {                                                                  # metres per repeat, middle colour, how much of the colour stays (greys must be grey)
    'plate': dict(tile=2.5, mean=(.10, .095, .09), sat=.35), 'scale': dict(tile=1.35, mean=(.045, .042, .039), sat=.5), 'steel': dict(tile=1.2, mean=(.16, .165, .17), sat=.5), 'rust': dict(tile=1.6, mean=(.20, .12, .08), sat=.72),
    'paint': dict(tile=1.8, mean=(.17, .15, .14), sat=.42), 'yellow': dict(tile=1.8, mean=(.30, .22, .11), sat=.62), 'green': dict(tile=2.0, mean=(.07, .09, .07), sat=.6),
    'brick': dict(tile=2.2, mean=(.17, .11, .09), sat=.6), 'concrete': dict(tile=3.0, mean=(.12, .11, .10), sat=.45), 'sheet': dict(tile=2.4, mean=(.13, .13, .13), sat=.35),
    'tread': dict(tile=1.0, mean=(.10, .095, .09), sat=.4), 'grate': dict(tile=.8, mean=(.12, .115, .11), sat=.4), 'mesh': dict(tile=1.0, mean=(.10, .095, .09), sat=.4),
    'floor': dict(tile=2.5, mean=(.10, .095, .09), sat=.35), 'black': dict(tile=1.0, mean=(.025, .025, .026)), 'glass': dict(tile=1.0, mean=(.13, .14, .15)), 'molten': dict(tile=1.0, mean=(.5, .35, .2)),
    'lamp': dict(tile=1.0, mean=(.8, .8, .8)), 'signs': dict(tile=1.0, mean=(.4, .37, .32)), 'props': dict(tile=1.0, mean=(.2, .16, .13), sat=.8),
}


def rot(x=0, y=0, z=0):
    """Turn by degrees, order y * x * z."""
    a, b, c = np.radians([x, y, z]); X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]]); Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return Y @ X @ Z


def aim(d, up=(0, 1, 0)):
    """The turn that brings +y onto the direction d."""
    y = np.array(d, F); y /= np.linalg.norm(y); u = np.array(up, F)
    if abs(y @ u) > .98: u = np.array([0, 0, 1.]) if abs(y[2]) < .9 else np.array([1., 0, 0])
    x = np.cross(y, u); x /= np.linalg.norm(x); return np.stack([x, y, np.cross(x, y)], 1)


class own:
    """with own(5): parts built in here draw their random numbers from a box of their own, so everything that is built later keeps its numbers, and with them its light map."""
    def __init__(self, seed): self.box = np.random.default_rng(seed)
    def __enter__(self): self.turn()
    def __exit__(self, *a): self.turn()
    def turn(self): global rng; rng, self.box = self.box, rng


class Mesh:
    KEYS = ('p', 'n', 'uv', 'e', 'c', 'k', 'l')

    def __init__(self, p, n, f, uv=None, e=None, c=None, k=None, l=None):
        m = len(p); self.p = np.asarray(p, F).reshape(-1, 3); self.n = np.asarray(n, F).reshape(-1, 3); self.f = np.asarray(f, np.int64).reshape(-1, 3)
        self.uv = np.zeros((m, 2)) if uv is None else np.asarray(uv, F); self.e = np.tile([0., 0, FAR, FAR], (m, 1)) if e is None else np.asarray(e, F)
        self.c = np.tile([0., .5, 0, 0], (m, 1)) if c is None else np.asarray(c, F); self.k = np.full(m, -1) if k is None else np.asarray(k, np.int64); self.l = np.zeros((m, 2)) if l is None else np.asarray(l, F)

    def copy(self): return Mesh(self.p.copy(), self.n.copy(), self.f.copy(), self.uv.copy(), self.e.copy(), self.c.copy(), self.k.copy(), self.l.copy())

    def move(self, at=(0, 0, 0), turn=None, scale=1):
        """A moved copy. turn: 3x3 matrix from rot() or aim()."""
        m = self.copy(); s = np.asarray(scale, F)
        if s.ndim: m.p = m.p * s; m.n = m.n / s; m.n /= np.linalg.norm(m.n, axis=1, keepdims=True) + 1e-12
        else: m.p = m.p * float(s)
        if s.ndim and np.prod(s) < 0: m.f = m.f[:, ::-1]
        if turn is not None: m.p = m.p @ np.asarray(turn).T; m.n = m.n @ np.asarray(turn).T
        m.p = m.p + np.asarray(at, F); return m

    def flip(self): m = self.copy(); m.n = -m.n; m.f = m.f[:, ::-1]; return m
    def grime(self, g): self.c[:, 0] = np.clip(self.c[:, 0] + g, 0, 1); return self
    def tint(self, t=None): self.c[:, 1] = rng.random() if t is None else t; return self
    def glow(self, g): self.c[:, 2] = g; return self
    def wet(self, w): self.c[:, 3] = w; return self
    def dots(self): self.k[:] = -1; return self                     # lit per vertex instead of by the light map: for small and round things
    def shift(self, d=None): self.uv = self.uv + (rng.random(2) * 7 if d is None else np.asarray(d)); return self


def join(parts):
    parts = [p for p in parts if p is not None and len(p.p)]; n = k = 0; f = []; ks = []
    for m in parts: f.append(m.f + n); n += len(m.p); kk = m.k.copy(); kk[kk >= 0] += k; ks.append(kk); k = max(k, kk.max() + 1)
    return Mesh(*(np.concatenate([getattr(m, a) for m in parts]) for a in ('p', 'n')), np.concatenate(f), *(np.concatenate([getattr(m, a) for m in parts]) for a in ('uv', 'e', 'c')), np.concatenate(ks), np.concatenate([m.l for m in parts]))


def box(sx, sy, sz, bevel=.008, at=(0, 0, 0), turn=None, skip='', lit=True):
    """A box around its middle with real bevels that catch light. skip: faces that nobody sees, letters of xXyYzZ (small = minus side)."""
    h = np.array([sx, sy, sz], F) / 2; b = min(bevel, h.min() * .45); P, N, UV, E, K, L, FA, AX = [], [], [], [], [], [], [], []; at_ = {}; ch = 0
    faces = [(a, s) for a in range(3) for s in (-1, 1) if 'xyz'[a] not in skip or s == 1]
    faces = [(a, s) for a in range(3) for s in (-1, 1) if ('xyz'[a] if s < 0 else 'XYZ'[a]) not in skip]
    for a, s in faces:
        u, v = [(2, 1), (0, 2), (0, 1)][a]; w, t = h[u] - b, h[v] - b; base = len(P); side = 1 if a != 2 or s > 0 else -1; AX += [(u, v, side)] * 4
        for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            p = np.zeros(3); p[a] = s * h[a]; p[u] = su * w; p[v] = sv * t; nn = np.zeros(3); nn[a] = s; at_[(a, s, tuple(np.sign(p) if False else (su if i == u else sv if i == v else s for i in range(3))))] = len(P)
            P.append(p); N.append(nn); UV.append((p[u] * side, p[v])); E.append((su * h[u], sv * h[v], h[u], h[v])); K.append(ch); L.append((p[u] + h[u], p[v] + h[v]))
        q = [base, base + 1, base + 2, base + 3]; c = np.cross(P[q[1]] - P[q[0]], P[q[2]] - P[q[0]]); q = q if c[a] * s > 0 else q[::-1]; FA += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]; ch += 1
    if b > 1e-5:
        def dup(i, j):                                                # vertex of face i that belongs to the bevel of face j: the texture runs on from there, the light map place is the same
            u, v, side = AX[j]; AX.append(AX[j]); P.append(P[i]); N.append(N[i]); UV.append((P[i][u] * side, P[i][v])); E.append(E[i]); K.append(K[j]); L.append(L[j]); return len(P) - 1
        def tri(i, j, k):
            c = np.cross(P[j] - P[i], P[k] - P[i]); FA.append((i, j, k) if c @ (N[i] + N[j] + N[k]) > 0 else (i, k, j))
        for a in range(3):
            for c in range(a + 1, 3):
                o = 3 - a - c
                for sa in (-1, 1):
                    for sc in (-1, 1):
                        cs = [tuple({a: sa, c: sc, o: so}[i] for i in range(3)) for so in (-1, 1)]
                        if (a, sa, cs[0]) not in at_ or (c, sc, cs[0]) not in at_: continue
                        i0, i1 = at_[(a, sa, cs[0])], at_[(a, sa, cs[1])]; j0, j1 = dup(at_[(c, sc, cs[0])], i0), dup(at_[(c, sc, cs[1])], i1); tri(i0, i1, j1); tri(i0, j1, j0)
        for s in [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]:
            if all((a, s[a], s) in at_ for a in range(3)): i = at_[(0, s[0], s)]; tri(i, dup(at_[(1, s[1], s)], i), dup(at_[(2, s[2], s)], i))
    m = Mesh(P, N, FA, UV, E, None, K, L); m = m.shift().tint(); m = m if lit else m.dots(); return m.move(at, turn)


def lathe(profile, n=24, at=(0, 0, 0), turn=None, arc=360, smooth=38, lit=False, start=0, turned=False):
    """Turns a line of (radius, height) points around y. Corners sharper than `smooth` degrees stay hard and get an edge mark. The surface picture is wound around it, but lies flat on faces that run across the axis: wound around a middle it would be a star. turned: fresh from the lathe, the picture is drawn out into the rings that the tool left, on the end faces too: it changes along the radius and hardly around the axis."""
    q = np.asarray(profile, F); d = np.diff(q, axis=0); ln = np.hypot(d[:, 0], d[:, 1]) + 1e-9; nr = np.stack([d[:, 1], -d[:, 0]], 1) / ln[:, None]
    P, N, UV, E, K, L, FA = [], [], [], [], [], [], []; an = np.radians(start + np.linspace(0, arc, n + 1)); cs, sn = np.cos(an), np.sin(an); rm = max(q[:, 0].max(), 1e-3); along = np.concatenate([[0], np.cumsum(ln)]); ch = 0; run = 0
    hard = [True] + [nr[i - 1] @ nr[i] < math.cos(math.radians(smooth)) for i in range(1, len(d))] + [True]
    for i in range(len(d)):
        if hard[i]: run = i
        end = next(j for j in range(i + 1, len(q)) if hard[j]); a, b = along[run], along[end]; mid, hf = (a + b) / 2, (b - a) / 2
        n0 = nr[i] if hard[i] else nr[i - 1] + nr[i]; n1 = nr[i] if hard[i + 1] else nr[i] + nr[i + 1]; n0, n1 = n0 / np.linalg.norm(n0), n1 / np.linalg.norm(n1); base = len(P)
        for (r, y), nn, s in ((q[i], n0, along[i]), (q[i + 1], n1, along[i + 1])):
            for c, w, t in zip(cs, sn, an): P.append((r * c, y, r * w)); N.append((nn[0] * c, nn[1], nn[0] * w)); UV.append((s, min(.06, r) * c) if turned else (r * c, r * w) if abs(d[i, 1]) < .4 * abs(d[i, 0]) else (t * rm, s)); E.append((0, s - mid, FAR, hf)); K.append(ch); L.append((t * rm, s - along[i]))
        for j in range(n):
            a0, a1, b0, b1 = base + j, base + j + 1, base + n + 1 + j, base + n + 2 + j
            if q[i][0] > 1e-6: FA.append((a0, b1, a1))
            if q[i + 1][0] > 1e-6: FA.append((a0, b0, b1))
        ch += 1
    m = Mesh(P, N, FA, UV, E, None, K, L); m.n /= np.linalg.norm(m.n, axis=1, keepdims=True) + 1e-12; m = m.shift().tint(); m = m if lit else m.dots(); return m.move(at, turn)


def cyl(r, h, n=16, bevel=.006, at=(0, 0, 0), turn=None, caps=True, lit=False, r2=None):
    """A round bar around its middle, along y."""
    r2 = r if r2 is None else r2; b = max(min(bevel, r * .4, h * .4), 1e-4); y = h / 2          # a tenth of a millimetre at least: two points on one place have no direction
    prof = [(r, -y), (r2, y)] if not caps else [(0, -y), (r - b, -y), (r, -y + b), (r2, y - b), (r2 - b, y), (0, y)]
    return lathe(prof, n, at, turn, lit=lit)


def tube(path, r, n=10, closed=False, lit=False, round_=0, seg=4):
    """A pipe or cable along points. round_: radius of the bends."""
    q = [np.asarray(p, F) for p in path]
    if round_:
        out = [q[0]]
        for i in range(1, len(q) - 1):
            a, b, c = q[i - 1], q[i], q[i + 1]; u, v = (a - b), (c - b); lu, lv = np.linalg.norm(u), np.linalg.norm(v); u, v = u / lu, v / lv; t = min(round_, lu * .45, lv * .45)
            for s in np.linspace(0, 1, seg + 1): out.append((1 - s) ** 2 * (b + u * t) + 2 * s * (1 - s) * b + s * s * (b + v * t))
        q = out + [q[-1]]
    q = np.array(q); m = len(q); t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12; x = np.cross(t[0], [0, 1, 0]); x = np.cross(t[0], [1, 0, 0]) if np.linalg.norm(x) < .1 else x; x /= np.linalg.norm(x)
    P, N, UV, L, FA = [], [], [], [], []; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); r = np.broadcast_to(np.asarray(r, F), (m,)); an = np.linspace(0, 2 * math.pi, n + 1)
    for i in range(m):
        x = x - t[i] * (x @ t[i]); x /= np.linalg.norm(x); y = np.cross(t[i], x)
        for a in an: d = x * math.cos(a) + y * math.sin(a); P.append(q[i] + d * r[i]); N.append(d); UV.append((a * max(r[i], .02), s[i])); L.append((a * r[i], s[i]))
    for i in range(m - 1):
        for j in range(n): a, b = i * (n + 1) + j, (i + 1) * (n + 1) + j; FA += [(a, a + 1, b + 1), (a, b + 1, b)]
    z = Mesh(P, N, FA, UV, None, None, np.zeros(len(P)), L); z = z.shift().tint(); return z if lit else z.dots()


def ear(poly):
    """Triangles of a simple outline (counter clockwise), by cutting ears."""
    idx = list(range(len(poly))); p = np.asarray(poly, F); out = []; guard = 0
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    while len(idx) > 3 and guard < 20000:
        for i in range(len(idx)):
            guard += 1; a, b, c = idx[i - 1], idx[i], idx[(i + 1) % len(idx)]
            if cr(p[a], p[b], p[c]) <= 1e-12: continue
            q = p[[j for j in idx if j not in (a, b, c)]]
            if len(q) and np.any((((p[b][0] - p[a][0]) * (q[:, 1] - p[a][1]) - (p[b][1] - p[a][1]) * (q[:, 0] - p[a][0])) >= 0) & (((p[c][0] - p[b][0]) * (q[:, 1] - p[b][1]) - (p[c][1] - p[b][1]) * (q[:, 0] - p[b][0])) >= 0) & (((p[a][0] - p[c][0]) * (q[:, 1] - p[c][1]) - (p[a][1] - p[c][1]) * (q[:, 0] - p[c][0])) >= 0)): continue
            out.append((a, b, c)); idx.pop(i); break
        else: break
    if len(idx) == 3: out.append(tuple(idx))
    return out


def extrude(poly, depth, bevel=.008, at=(0, 0, 0), turn=None, back=True, lit=True, hole=None, smooth=30):
    """Pushes an outline (x, y; counter clockwise) along z, around z = 0, with bevelled rims. hole: a second outline with as many points, cut out of the middle."""
    def ring(o, s):
        o = np.asarray(o, F); m = len(o); e = np.roll(o, -1, 0) - o; ln = np.linalg.norm(e, axis=1) + 1e-12; nr = np.stack([e[:, 1], -e[:, 0]], 1) / ln[:, None] * s; pn = np.roll(nr, 1, 0); d = nr + pn; d /= np.maximum((d * nr).sum(1), .35)[:, None]; return o, nr, pn, d, ln
    P, N, UV, E, K, L, FA = [], [], [], [], [], [], []; z = depth / 2; b = min(bevel, z * .45); ch = [0]
    def put(p, n, uv, e, k, l): P.append(p); N.append(n); UV.append(uv); E.append(e); K.append(k); L.append(l); return len(P) - 1
    def tri(i, j, k):
        c = np.cross(np.subtract(P[j], P[i]), np.subtract(P[k], P[i])); FA.append((i, j, k) if c @ (np.add(np.add(N[i], N[j]), N[k])) > 0 else (i, k, j))
    outs = [(poly, 1)] + ([(hole, -1)] if hole is not None else []); caps = {}
    for w, (o, sg) in enumerate(outs):
        if sg < 0: o = np.asarray(o)                                # both outlines run the same way round
        o, nr, pn, d, ln = ring(o, sg); m = len(o); inn = o - d * b; s = 0
        for i in range(m):
            j = (i + 1) % m; soft0 = pn[i] @ nr[i] > math.cos(math.radians(smooth)); soft1 = nr[i] @ nr[j] > math.cos(math.radians(smooth))
            n0 = (nr[i] + pn[i]) if soft0 else nr[i]; n1 = (nr[i] + nr[j]) if soft1 else nr[i]; n0, n1 = n0 / np.linalg.norm(n0), n1 / np.linalg.norm(n1); c = ch[0]; ch[0] += 1; q = []; hw = FAR if soft0 or soft1 else ln[i] / 2
            for (pt, nn, u, su) in ((o[i], n0, s, -1), (o[j], n1, s + ln[i], 1)):
                for zz in (-1, 1): q.append(put((pt[0], pt[1], zz * (z - b)), (nn[0], nn[1], 0), (u, zz * z), (su * ln[i] / 2 if hw < FAR else 0, zz * z, hw, z), c, (u - s, zz * z + z)))
            tri(q[0], q[1], q[3]); tri(q[0], q[3], q[2])
            along = (o[j] - o[i]) / ln[i]                             # a bevel is mitred at its ends: the texture has to know, or it runs askew
            for zz, a, e in ((1, q[1], q[3]), (-1, q[0], q[2])):    # bevel to the flat side
                if zz < 0 and not back: continue
                g = [put((inn[t][0], inn[t][1], zz * z), (0, 0, zz), (UV[v][0] + (inn[t] - o[t]) @ along, UV[v][1] + zz * b), (0, 0, FAR, 0), K[v], L[v]) for t, v in ((i, a), (j, e))]; tri(a, e, g[1]); tri(a, g[1], g[0])
            s += ln[i]
        caps[w] = inn
    for zz in (1, -1):
        if zz < 0 and not back: continue
        c = ch[0]; ch[0] += 1; lo = np.min([q.min(0) for q in caps.values()], 0)
        ids = [[put((x, y, zz * z), (0, 0, zz), (x * zz, y), (0, 0, FAR, FAR), c, (x - lo[0], y - lo[1])) for x, y in q] for q in caps.values()]
        if hole is None:
            for a, b_, d_ in ear(caps[0]): tri(ids[0][a], ids[0][b_], ids[0][d_])
        else:
            m = len(ids[0])
            for i in range(m): j = (i + 1) % m; tri(ids[0][i], ids[0][j], ids[1][j]); tri(ids[0][i], ids[1][j], ids[1][i])
    r = Mesh(P, N, FA, UV, E, None, K, L); r = r.shift().tint(); r = r if lit else r.dots(); return r.move(at, turn)


def quad(p0, p1, p2, p3, lit=True, uv=None):
    """One flat sheet, counter clockwise seen from the front."""
    p = np.array([p0, p1, p2, p3], F); u = p[1] - p[0]; lu = np.linalg.norm(u); n = np.cross(u, p[3] - p[0]); n /= np.linalg.norm(n); v = np.cross(n, u / lu); l = np.stack([(p - p[0]) @ (u / lu), (p - p[0]) @ v], 1); l -= l.min(0)
    m = Mesh(p, np.tile(n, (4, 1)), [(0, 1, 2), (0, 2, 3)], l if uv is None else uv, None, None, np.zeros(4), l); return m if lit else m.dots()


def grid(p0, du, dv, nu, nv, lit=True):
    """A sheet of nu x nv cells, for floors and walls that need light and wear per part."""
    p0, du, dv = (np.asarray(a, F) for a in (p0, du, dv)); n = np.cross(du, dv); n /= np.linalg.norm(n); a, b = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); a, b = a.ravel(), b.ravel(); l = np.stack([a * np.linalg.norm(du), b * np.linalg.norm(dv)], 1); w = nu + 1
    f = [t for j in range(nv) for i in range(nu) for t in ((j * w + i, j * w + i + 1, j * w + w + i + 1), (j * w + i, j * w + w + i + 1, j * w + w + i))]
    m = Mesh(p0 + a[:, None] * du + b[:, None] * dv, np.tile(n, (len(a), 1)), f, l, None, None, np.zeros(len(a)), l); return m if lit else m.dots()


# ---- parts made of blocks

def beam(p0, p1, w=.2, h=.3, t=.018, up=(0, 1, 0), lit=True, bevel=.005):
    """An I beam from p0 to p1. w: width of the flanges, h: height of the web."""
    p0, p1 = np.asarray(p0, F), np.asarray(p1, F); L = np.linalg.norm(p1 - p0); d = (p1 - p0) / L; u = np.asarray(up, F); u = u - d * (u @ d)
    if np.linalg.norm(u) < .05: u = np.array([0, 0, 1.]) - d * d[2]
    u /= np.linalg.norm(u); T = np.stack([np.cross(u, d), u, d], 1)
    return join([box(w, t, L, bevel, (0, h / 2 - t / 2, 0), lit=lit), box(w, t, L, bevel, (0, -h / 2 + t / 2, 0), lit=lit), box(t * .8, h - 2 * t, L, .0, lit=lit, skip='yY')]).tint().move((p0 + p1) / 2, T)


def bolt(r=.018, h=.014, at=(0, 0, 0), turn=None):
    """A hexagon head, lit per vertex. It points along +y."""
    return lathe([(r, 0), (r, h * .7), (r * .8, h), (0, h)], 6, at, turn, smooth=20)


def rivet(r=.018, h=.012): return lathe([(r, 0), (r * .72, h * .8), (0, h)], 5, smooth=80)


def bolts(points, normal, r=.018, h=.014, far=False):
    T = aim(normal); b = rivet(r, h) if far else bolt(r, h); return join([b.move(p, T @ rot(y=rng.random() * 60)) for p in points])


def flange(at, d, r, t=.03, n=8, seg=16):
    """A pipe flange with its bolts."""
    T = aim(d); R = r * 1.55; return join([cyl(R, t, seg, .004)] + [bolt(r * .13, r * .11, (math.cos(a) * r * 1.3, t / 2, math.sin(a) * r * 1.3)) for a in np.arange(n) * 2 * math.pi / n]).tint().move(at, T)


def pipe(path, r=.08, n=12, bend=None, flanges=True, every=2.2, bolts=6):
    """A pipe with round bends and flanges along its straight runs."""
    q = [np.asarray(p, F) for p in path]; out = [tube(q, r, n, round_=bend or r * 2.6)]
    if flanges:
        for a, b in zip(q[:-1], q[1:]):
            L = np.linalg.norm(b - a); d = (b - a) / L; m = max(1, int(L // every))
            for i in range(m):
                t = (i + .5) / m; out.append(flange(a + (b - a) * t, d, r, t=.05, n=bolts, seg=n))
    return join(out).tint()


def chain(p0, p1, link=.09, wire=.012, sag=0, n=4, seg=4):
    """Links along a line or a hanging curve. Lit per vertex."""
    p0, p1 = np.asarray(p0, F), np.asarray(p1, F); m = max(2, int(np.linalg.norm(p1 - p0) * (1 + sag * .6) / (link * .72))); t = np.linspace(0, 1, m + 1); q = p0 + (p1 - p0) * t[:, None]; q[:, 1] -= sag * 4 * t * (1 - t) * np.linalg.norm(p1 - p0) * .5
    a = np.linspace(0, 2 * math.pi, 2 * seg + 1)[:-1]; w, h = link * .30, link * .5 - link * .30; ring = [(math.cos(x) * w, math.sin(x) * w + (h if math.sin(x) > 0 else -h), 0) for x in a]; ring.append(ring[0]); one = tube(ring, wire, n)
    return join([one.move((q[i] + q[i + 1]) / 2, aim(q[i + 1] - q[i]) @ rot(y=90 * (i % 2) + 8 * rng.random())) for i in range(m)]).tint()


def rail(p0, p1, h=1.05, post=1.5, r=.021, toe=True, mid=1, lit=False, seg=8):
    """A guard rail of steel tube with posts, middle bar and a toe board."""
    p0, p1 = np.asarray(p0, F), np.asarray(p1, F); L = np.linalg.norm(p1 - p0); m = max(1, round(L / post)); up = np.array([0, 1., 0]); out = [tube([p0 + up * h, p1 + up * h], r, seg)]
    for i in range(mid): out.append(tube([p0 + up * h * (i + 1) / (mid + 1), p1 + up * h * (i + 1) / (mid + 1)], r * .85, min(seg, 6)))
    for i in range(m + 1): a = p0 + (p1 - p0) * i / m; out += [tube([a, a + up * h], r, seg), cyl(r * 2.2, .012, seg + 2, .002, a + up * .006), cyl(r * 1.3, r * 2.6, seg, .003, a + up * h, aim(p1 - p0))]
    if toe: d = (p1 - p0) / L; out.append(box(L, .12, .006, .001, (p0 + p1) / 2 + up * .07, np.stack([d, up, np.cross(d, up)], 1), lit=lit))
    return join(out).tint()


def ladder(p, h, w=.45, face=0, step=.3):
    a = [tube([(-w / 2, 0, 0), (-w / 2, h, 0)], .022, 8), tube([(w / 2, 0, 0), (w / 2, h, 0)], .022, 8)] + [tube([(-w / 2, y, 0), (w / 2, y, 0)], .013, 6) for y in np.arange(step, h, step)]
    return join(a).tint().move(p, rot(y=face))


def cables(path, n=5, r=.014, spread=.04, sag=.0):
    """A bundle of cables that wander a little against each other."""
    out = []; q = np.asarray(path, F)
    for i in range(n):
        o = rng.normal(size=(len(q), 3)) * spread * .5; s = q + o
        if sag: t = np.linspace(0, 1, 8); a, b = s[0], s[-1]; s = a + (b - a) * t[:, None]; s[:, 1] -= sag * (.7 + .6 * rng.random()) * 4 * t * (1 - t)
        out.append(tube(s, r * (.7 + .6 * rng.random()), 4, round_=0 if sag else .15, seg=2).tint())
    return join(out)


def gear(teeth, module, depth, hub=.18, rim=.12, spokes=6, bore=.07, bevel=.01, detail=3):
    """A spur gear around z with cut teeth, rim, web with holes or spokes, hub, shaft and keys. One part for each finish: {'steel': worn faces, 'paint': body}."""
    rp = teeth * module / 2; ra, rf = rp + module, rp - 1.25 * module; pts = []; step = 2 * math.pi / teeth
    for i in range(teeth):
        a = i * step
        for da, r in ((-.27, rf), (-.255, rp - module * .55), (-.215, rp), (-.13, ra), (.13, ra), (.215, rp), (.255, rp - module * .55), (.27, rf)): pts.append((r * math.cos(a + da * step), r * math.sin(a + da * step)))
    inner = [((rf - rim) * math.cos(math.atan2(y, x)), (rf - rim) * math.sin(math.atan2(y, x))) for x, y in pts]; steel, paint = [extrude(pts, depth, bevel, hole=inner, smooth=24)], []
    ri = rf - rim; R = lambda pr, n=40: lathe(pr, n, turn=rot(x=90), lit=True)
    if spokes:
        paint.append(R([(ri + .01, -depth * .32), (ri - .05, -depth * .32), (ri - .07, -depth * .2), (ri - .07, depth * .2), (ri - .05, depth * .32), (ri + .01, depth * .32)][::-1], 64).flip() if False else R([(ri - .05, depth * .36), (ri - .05, -depth * .36)], 64))
        for i in range(spokes):
            a = i * 2 * math.pi / spokes; l = ri - hub; w0, w1 = min(.34, hub * .95), min(.24, hub * .8); out = [(hub * .7, -w0 / 2), (ri + .005, -w1 / 2 - .05), (ri + .005, w1 / 2 + .05), (hub * .7, w0 / 2)]
            T = rot(z=math.degrees(a)); paint += [extrude(out, depth * .34, .02).move(turn=T), extrude([(hub * .7, -.035), (ri, -.03), (ri, .03), (hub * .7, .035)], depth * .74, .012).move(turn=T)]
    else: paint.append(R([(hub * .8, -depth * .3), (ri + .01, -depth * .3)], 48)); paint.append(R([(ri + .01, depth * .3), (hub * .8, depth * .3)], 48))
    H = depth * .62; paint.append(R([(bore, -H), (hub - .02, -H), (hub, -H + .02), (hub, H - .02), (hub - .02, H), (bore, H)], 40)); steel += [cyl(bore, depth * 1.9, 28, .012, turn=rot(x=90), lit=True), box(bore * .5, bore * .55, H * 2.04, .004, (0, bore * 1.0, 0))]
    steel.append(join([bolt(.026, .022, (math.cos(a) * hub * .76, math.sin(a) * hub * .76, s * H), rot(x=90 * s)) for a in np.arange(8) * math.pi / 4 for s in (1, -1)])); return {'steel': join(steel), 'paint': join(paint).tint(.5)}


# ---- the collected scene

class Scene:
    """Parts by node and material. Node 'static' is the fixed place; every other node is a machine part that moves, with its own zero point."""
    def __init__(self): self.nodes = {}; self.spots = {}; self.lights = []

    def node(self, name, at=(0, 0, 0), turn=None, parent=None):
        self.nodes[name] = dict(at=np.asarray(at, F), turn=np.eye(3) if turn is None else np.asarray(turn, F), parent=parent, parts={}); return name

    def add(self, material, *parts, node='static', density=1.0):
        """density: light map texels per metre against the usual 40."""
        if node not in self.nodes: self.node(node)
        for m in parts:
            if m is None or not len(m.p): continue
            self.nodes[node]['parts'].setdefault(material, []).append((m, density))

    def spot(self, name, at, look=None): self.spots[name] = dict(at=[float(x) for x in at], look=None if look is None else [float(x) for x in look])

    def lamp(self, name, kind, at, colour, watts, layer, size=.1, aim_=None, angle=None, blend=.5, wide=None):
        """layer: cool, hot, pour, furnace or key, see lights.py. kind: point, spot, area, sun. angle: width of the beam in degrees (spot 60, area 180 when it is left out)."""
        self.lights.append(dict(name=name, kind=kind, at=[float(x) for x in at], colour=[float(x) for x in colour], watts=float(watts), layer=layer, size=size, aim=aim_, angle=angle, blend=blend, wide=wide))

    def finish(self, texels=2048, base=40):
        """Joins the parts and packs all charts of the static parts into one square light map."""
        res = {}; rects = []
        for name, nd in self.nodes.items():
            for mat, parts in nd['parts'].items():
                m = join([p for p, _ in parts]) if mat == 'props' else join([fold(p, MATERIALS[mat]['tile']) for p, _ in parts]); dn = np.concatenate([np.full(len(p.p), d) for p, d in parts]); res[(name, mat)] = m
                if name == 'static':
                    ks = m.k; ok = ks >= 0
                    if ok.any():
                        num = ks.max() + 1; hi = np.full((num, 2), -1e9); lo = np.full((num, 2), 1e9); np.maximum.at(hi, ks[ok], m.l[ok]); np.minimum.at(lo, ks[ok], m.l[ok]); de = np.zeros(num); np.maximum.at(de, ks[ok], dn[ok]); m.l[ok] -= lo[ks[ok]]; rects.append(((name, mat), hi - lo, de))
        scale = 1.6; pad = 2
        while rects:
            W, H, D, own = [], [], [], []
            for key, sz, de in rects: s = de * base * scale; W.append(np.maximum(1, np.ceil(sz[:, 0] * s))); H.append(np.maximum(1, np.ceil(sz[:, 1] * s))); D.append(s); own.append(np.full(len(s), len(own)))
            W, H = np.concatenate(W), np.concatenate(H); swap = H > W; w, h = np.where(swap, H, W) + pad, np.where(swap, W, H) + pad; use = (w * h).sum() / texels ** 2
            if use < .97 and w.max() <= texels and (at := skyline(w, h, texels)) is not None: X, Y = at; break
            scale *= .97
        n = 0
        for (key, sz, de) in rects:
            m = res[key]; ks = m.k; ok = ks >= 0; s = (de * base * scale)[ks[ok]]; i = ks[ok] + n; l = m.l[ok] * s[:, None]; l = np.where(swap[i][:, None], l[:, ::-1], l); m.l[ok] = (np.stack([X[i], Y[i]], 1) + pad / 2 + .5 + l * ((np.stack([w[i], h[i]], 1) - pad - 1) / np.maximum(np.stack([w[i], h[i]], 1) - pad, 1))) / texels; n += len(sz)
        self.res = res; self.density = base * scale
        print('light map: %d charts, %.1f texels per metre at %d, %.0f%% of the picture used' % (n, self.density, texels, use * 100 if rects else 0)); return res


def skyline(w, h, size):
    """Puts every chart on the lowest free place, tall ones first. None: they do not fit."""
    X, Y, sky = np.zeros(len(w)), np.zeros(len(w)), [[0, 0, size]]          # the outline from below: from x, height, how wide
    for i in np.lexsort((-w, -h)):
        a, b, best = w[i], h[i], None
        for k, (x, _, _) in enumerate(sky):
            if x + a > size: break
            y, left, j = 0, a, k
            while left > 0: y = max(y, sky[j][1]); left -= sky[j][2]; j += 1
            if best is None or y < best[0]: best = (y, x, k)
        if best is None or best[0] + b > size: return None
        y, x, k = best; X[i], Y[i] = x, y; end = x + a; j = k
        while j < len(sky) and sky[j][0] + sky[j][2] <= end: j += 1
        rest = [[end, sky[j][1], sky[j][0] + sky[j][2] - end]] if j < len(sky) and sky[j][0] < end else []; sky[k:j + len(rest)] = [[x, y + b, a]] + rest
        if k and sky[k - 1][1] == sky[k][1]: sky[k - 1][2] += sky[k][2]; del sky[k]
    return X, Y


def fold(m, tile):
    """Takes whole repeats off the pattern coordinates, so that they fit into two bytes."""
    m.uv = m.uv - np.floor((m.uv.min(0) + m.uv.max(0)) / 2 / tile) * tile; return m


def drawn(p, f):
    """Leaves out the triangles that draw nothing: those with two corners in one place, and of two that cover each other exactly the one that comes first. The last one stays, because it is drawn over the other."""
    k = np.unique(np.round(p * 1e6), axis=0, return_inverse=True)[1].ravel()[f]; ok = (k[:, 0] != k[:, 1]) & (k[:, 1] != k[:, 2]) & (k[:, 0] != k[:, 2]); f, k = f[ok], k[ok]; s = k.argmin(1); k = np.stack([k[np.arange(len(k)), (s + i) % 3] for i in range(3)], 1)
    return f[np.sort(len(f) - 1 - np.unique(k[::-1], axis=0, return_index=True)[1])]


def split(m):
    """The part with a light map and the part lit per vertex."""
    fl = m.k[m.f[:, 0]] >= 0; out = []
    for sel in (fl, ~fl):
        f = drawn(m.p, m.f[sel])
        if not len(f): out.append(None); continue
        u, inv = np.unique(f, return_inverse=True); q = inv.astype(np.uint32).ravel()
        if mo is not None:                                            # an order that graphics cards and the compressor like. Blender gets the same order
            z = np.zeros_like(q); mo.optimize_vertex_cache(z, q, len(q), len(u)); r = np.zeros(len(u), np.uint32); mo.optimize_vertex_fetch_remap(r, z, len(z), len(u)); q = r[z]; b = np.empty_like(u); b[r] = u; u = b
        out.append(Mesh(m.p[u], m.n[u], q.astype(np.int64).reshape(-1, 3), m.uv[u], m.e[u], m.c[u], m.k[u], m.l[u]))
    return out


def write_glb(path, scene, extra=None):
    """One GLB, no textures inside: nodes and meshes named `<node>__<material>` (light map) and `<node>__<material>__dots` (light per vertex)."""
    blob = bytearray(); views, acc, meshes, nodes = [], [], [], []; plain = 0
    if mo is not None: mo.encode_vertex_version(0); mo.encode_index_version(1)
    def put(a, comp, kind, norm=False, target=34962, bounds=False):
        nonlocal plain
        while len(blob) % 4: blob.append(0)
        a = np.ascontiguousarray(a); stride = a.dtype.itemsize * (a.shape[1] if a.ndim > 1 else 1); pad = (-stride) % 4; attr = target == 34962
        if pad and attr: b = np.concatenate([a.view(np.uint8).reshape(len(a), -1), np.zeros((len(a), pad), np.uint8)], 1); stride += pad
        else: b = a.view(np.uint8).reshape(len(a), -1)
        size = b.size; raw = b.tobytes(); v = dict(buffer=0, byteOffset=len(blob), byteLength=size, target=target)
        if attr: v['byteStride'] = stride
        if mo is not None:
            raw = mo.encode_vertex_buffer(np.ascontiguousarray(b), len(b), stride) if attr else mo.encode_index_buffer(a.astype(np.uint32).ravel(), a.size, int(a.max()) + 1); c = dict(buffer=0, byteOffset=len(blob), byteLength=len(raw), byteStride=stride, count=len(b), mode='ATTRIBUTES' if attr else 'TRIANGLES')
            v = dict(buffer=1, byteOffset=plain, byteLength=size, target=target, extensions=dict(EXT_meshopt_compression=c)); plain += size + (-size) % 4
            if attr: v['byteStride'] = stride
        blob.extend(raw); views.append(v); d = dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=kind)
        if norm: d['normalized'] = True
        if bounds: d['min'] = [float(x) for x in a.min(0)]; d['max'] = [float(x) for x in a.max(0)]
        acc.append(d); return len(acc) - 1
    order = {}; tris = 0; names = list(scene.nodes)
    for name in names:
        nd = scene.nodes[name]; kids = []
        for (n2, mat), m in scene.res.items():
            if n2 != name: continue
            for tag, q in zip(('', '__dots'), split(m)):
                if q is None: continue
                if not (np.linalg.norm(q.n, axis=1) > .5).all(): raise ValueError(f'{name}__{mat}{tag}: a point without a direction, it would be drawn black')
                lo, hi = q.p.min(0), q.p.max(0); mid, half = (lo + hi) / 2, np.maximum((hi - lo).max() / 2, 1e-4); at = dict()
                at['POSITION'] = put(np.round((q.p - mid) / half * 32767).astype(np.int16), 5122, 'VEC3', True, bounds=True); acc[-1]['min'] = [float(x) for x in acc[-1]['min']]
                at['NORMAL'] = put(np.round(np.clip(q.n, -1, 1) * 127).astype(np.int8), 5120, 'VEC3', True); at['TEXCOORD_0'] = put(np.clip(np.round(q.uv * (16384 if mat == 'props' else 800)), -32767, 32767).astype(np.int16), 5122, 'VEC2')    # the shader knows the scale
                if not tag and name == 'static': at['TEXCOORD_1'] = put(np.round(np.clip(q.l, 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', True)
                at['_EDGE'] = put(np.clip(np.round(q.e * 3000), -32767, 32767).astype(np.int16), 5122, 'VEC4', True); at['COLOR_0'] = put(np.round(np.clip(q.c, 0, 1) * 255).astype(np.uint8), 5121, 'VEC4', True)
                big = len(q.p) > 65535; idx = put(q.f.reshape(-1).astype(np.uint32 if big else np.uint16), 5125 if big else 5123, 'SCALAR', target=34963); tris += len(q.f); label = f'{name}__{mat}{tag}'; order[label] = len(q.p)
                meshes.append(dict(name=label, primitives=[dict(attributes=at, indices=idx)])); nodes.append(dict(name=label, mesh=len(meshes) - 1, translation=[float(x) for x in mid], scale=[float(half)] * 3)); kids.append(len(nodes) - 1)
        nd['kids'] = kids
    ids = {}
    for name in names:
        nd = scene.nodes[name]; T = nd['turn']; w = math.sqrt(max(0, 1 + T.trace())) / 2
        if w > 1e-4: q = [(T[2, 1] - T[1, 2]) / 4 / w, (T[0, 2] - T[2, 0]) / 4 / w, (T[1, 0] - T[0, 1]) / 4 / w, w]
        else: x = np.sqrt(np.maximum(0, (np.diag(T) + 1) / 2)); q = [*x, 0]
        nodes.append(dict(name=name, translation=[float(x) for x in nd['at']], rotation=[float(x) for x in q], children=list(nd['kids']))); ids[name] = len(nodes) - 1
    top = []
    for name in names:
        p = scene.nodes[name]['parent']
        if p: nodes[ids[p]]['children'].append(ids[name])
        else: top.append(ids[name])
    for n in nodes:
        if 'children' in n and not n['children']: del n['children']
    ext = ['KHR_mesh_quantization'] + (['EXT_meshopt_compression'] if mo is not None else [])
    g = dict(asset=dict(version='2.0', generator='tools/stage'), extensionsUsed=ext, extensionsRequired=ext, scene=0, scenes=[dict(nodes=top, extras=extra or {})], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))] + ([dict(byteLength=plain, extensions=dict(EXT_meshopt_compression=dict(fallback=True)))] if mo is not None else []))
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); blob += b'\0' * (-len(blob) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob))); f.write(struct.pack('<I4s', len(j), b'JSON')); f.write(j); f.write(struct.pack('<I4s', len(blob), b'BIN\0')); f.write(blob)
    print('%s: %d triangles, %d meshes, %.2f MB' % (os.path.basename(path), tris, len(meshes), (28 + len(j) + len(blob)) / 1e6)); return order
