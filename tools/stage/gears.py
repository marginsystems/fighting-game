"""The gear train on the left: three cast gears that mesh, a flywheel with its belt and motor, the riveted frame that carries them and the torn guard at the nip.
Turning nodes gear_a, gear_b, gear_c and wheel have their zero point on their axis (local z) and mesh at angle 0. Dimensions: src/stage/gears.json."""
import json, math, os
import numpy as np
import kit as K
from kit import aim, box, chain, cyl, extrude, join, lathe, rot, tube

G = K.LAYOUT['gears']; LIST = {g['name']: g for g in G['list']}; LOW = K.LAYOUT['low']; DIM = json.load(open(os.path.join(K.ROOT, 'src', 'stage', 'gears.json')))
A, B, C = (np.array(LIST[n]['at'], float) for n in ('gear_a', 'gear_b', 'gear_c')); MOD = LIST['gear_a']['module']; SH, WHEEL, PULLEY, FR, GU = (DIM[k] for k in ('shaft', 'wheel', 'pulley', 'frame', 'guard'))
rng = np.random.default_rng(21)
FACE = rot(x=90)                                                      # brings the axis of a lathe or cylinder onto z, top to the camera


# ---- small helpers, also used by hammer.py

def around(profile, n=48, **k):
    """A lathe around z. The profile is (radius, z), outer faces run from back to front."""
    return lathe(profile, n, turn=FACE, **k)


def nuts(points, normal, r=.03, washer=True, stud=True):
    """Big hexagon nuts on washers with the end of the stud."""
    T = aim(normal); q = [K.bolt(r, r * .85)]
    if washer: q.append(lathe([(r * 1.45, 0), (r * 1.45, r * .16), (r * .9, r * .16)], 9))
    if stud: q.append(lathe([(r * .52, r * .8), (r * .52, r * 1.3), (0, r * 1.36)], 5))
    one = join(q); return join([one.move(p, T @ rot(y=rng.random() * 60)) for p in points]).grime(.25)


def soil(m, y0, high=.35, much=.75):
    """Dirt that climbs up a part from the floor at height y0."""
    m.c[:, 0] = np.maximum(m.c[:, 0], much * np.exp(-np.maximum(0, m.p[:, 1] - y0) / high)); return m


def rivets(points, normal, r=.017): return K.bolts(points, normal, r, r * .8, far=True).grime(.1)


def lump(at, size, turn=None, n=7, k=4, rough=.28):
    """An uneven drop of grease or slag."""
    P, F = [], []; s = np.asarray(size, float)
    for j in range(k + 1):
        t = math.pi * j / k
        for i in range(n): a = 2 * math.pi * i / n; d = np.array([math.sin(t) * math.cos(a), math.cos(t), math.sin(t) * math.sin(a)]); P.append(d * (1 + rough * (rng.random() - .5) * 2 * (0 < j < k)))
    for j in range(k):
        for i in range(n): a, b, c, d = j * n + i, j * n + (i + 1) % n, j * n + n + i, j * n + n + (i + 1) % n; F += [(a, b, d)] if j == 0 else [(a, b, c)] if j == k - 1 else [(a, b, d), (a, d, c)]
    P = np.array(P) * s; N = P / (s * s); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; f = np.array(F); c = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); f = np.where(((c * N[f].sum(1)).sum(1) > 0)[:, None], f, f[:, ::-1])
    return K.Mesh(P, N, f, P[:, :2] + P[:, 2:]).tint().wet(1).move(at, turn)


def flare(r0, r1, w0, w1, f0, f1, n=5):
    """Outline of a cast arm along x that widens in round corners at both ends."""
    q = [math.pi / 2 * i / n for i in range(n + 1)]; up = [(r0 - .05, w0 / 2 + f0)] + [(r0 + f0 * (1 - math.cos(a)), w0 / 2 + f0 * (1 - math.sin(a))) for a in q] + [(r1 - f1 * (1 - math.sin(a)), w1 / 2 + f1 * (1 - math.cos(a))) for a in q] + [(r1 + .05, w1 / 2 + f1)]
    return [(x, -y) for x, y in up] + up[::-1]


def edge_rib(r0, r1, w0, w1, f0, f1, wide, n=5):
    """The raised rib along the lower long side of that arm."""
    q = np.array(flare(r0, r1, w0, w1, f0, f1, n)); q = q[1:len(q) // 2 - 1]; d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); up = q + np.stack([-d[:, 1], d[:, 0]], 1) * wide; return [tuple(x) for x in q] + [tuple(x) for x in up[::-1]]


# raised numbers and part marks as pattern makers cut them: strokes on a field of 4 x 6
STROKES = {'0': ['10 30 41 45 36 16 05 01 10'], '1': ['14.6 2.26 2.20'], '2': ['05 16 36 45 43.8 00 40'], '3': ['05 16 36 45 44 33.1 1.63.1', '33.1 42.2 41 30 10 01'], '4': ['2.90 2.96 02 42'], '5': ['3.86 .46 .23.4 33.6 42.6 41 30 10 01'], '6': ['3.66 1.65.6 03.4 01 10 30 41 42.4 33.4 13.4 02.4'], '7': ['06 46 1.40'],
           '8': ['13.2 04.2 05 16 36 45 44.2 33.2 13.2', '13.2 02.2 01 10 30 41 42.2 33.2'], '9': ['.40 2.4.4 42.6 45 36 16 05 03.6 12.6 32.6 43.6'], 'G': ['45 36 16 05 01 10 30 41 42.8 2.42.8'], 'H': ['00 06', '40 46', '03 43'], 'M': ['00 06 22.6 46 40'], 'T': ['06 46', '26 20'], 'N': ['00 06 40 46'], 'K': ['00 06', '46 02.3', '1.63.6 40'], 'B': ['03.2 00 30 41 42.2 33.2 03.2 06 2.86 3.85 3.84.2 33.2'], 'o': ['.60 2.40 3.8 32.8 2.43.6 .63.6 02.8 0.8 .60'], '-': ['.63 3.43'], '.': ['1.7.35 2.3.35']}


def marks(text, h, deep=.007, gap=1.6):
    """Raised cast lettering in the xy plane, middle at zero, bright on top where hands and brooms polish it."""
    import re
    u = h / 6; P, N, F, E = [], [], [], []; x = 0.
    def num(s): m = re.fullmatch(r'(\d*\.\d|\d)(\d*\.\d+|\d)', s) if len(s) != 2 else re.fullmatch(r'(\d)(\d)', s); return float(m[1]), float(m[2])
    for ch in text:
        for st in STROKES.get(ch, []):
            q = np.array([num(s) for s in st.split()]) * u + (x, 0); loop = np.allclose(q[0], q[-1]); q = q[:-1] if loop else q; k = len(q); e = np.roll(q, -1, 0) - q; e /= np.linalg.norm(e, axis=1, keepdims=True); n = np.stack([-e[:, 1], e[:, 0]], 1); base, m = len(P), .50 * u
            for i in range(k):
                a, b = (n[i - 1], n[i]) if loop or 0 < i < k - 1 else (n[0], n[0]) if i == 0 else (n[k - 2], n[k - 2]); d = a + b; d /= max(d @ a, .5); c = q[i] + (0 if loop or 0 < i < k - 1 else (-e[0] * m * .8 if i == 0 else e[k - 2] * m * .8))
                for s, w, z in ((-1, 1.35, 0), (-1, .8, deep), (1, .8, deep), (1, 1.35, 0)): P.append((*(c + d * s * m * w), z)); v = np.array((*(d * s), .55 if z == 0 else 1.6)); N.append(v / np.linalg.norm(v)); E.append((s * m * .8, 0, m * .8, 9))
            for i in range(k if loop else k - 1):
                j = (i + 1) % k
                for t in range(3): a, b, c, d = base + i * 4 + t, base + i * 4 + t + 1, base + j * 4 + t + 1, base + j * 4 + t; F += [(a, d, c), (a, c, b)]
            if not loop: a, b = base, base + 4 * (k - 1); F += [(a, a + 1, a + 2), (a, a + 2, a + 3), (b, b + 2, b + 1), (b, b + 3, b + 2)]
        x += (2.6 if ch in '1.- ' else 3.6 if ch == 'o' else 4) * u + gap * u
    P = np.array(P); P[:, 0] -= (x - gap * u) / 2; P[:, 1] -= h / 2; F = np.array(F); N = np.array(N); c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); F = np.where(((c * N[F].sum(1)).sum(1) > 0)[:, None], F, F[:, ::-1]); return K.Mesh(P, N, F, P[:, :2], np.array(E)).tint(.9)


def dirt(x0, x1, z0, z1, y=0., high=.05, wide=.13, step=.35):
    """Ash and scale swept against the foot of a machine."""
    n = lambda a, b: max(2, round(abs(b - a) / step)); q = [(x, z0) for x in np.linspace(x0, x1, n(x0, x1) + 1)[:-1]] + [(x1, z) for z in np.linspace(z0, z1, n(z0, z1) + 1)[:-1]] + [(x, z1) for x in np.linspace(x1, x0, n(x0, x1) + 1)[:-1]] + [(x0, z) for z in np.linspace(z1, z0, n(z0, z1) + 1)[:-1]]; q = np.array(q); c = np.array(((x0 + x1) / 2, (z0 + z1) / 2)); d = q - c; d /= np.linalg.norm(d, axis=1, keepdims=True); k = len(q); r = rng.random((k, 3)); P, N, F = [], [], []
    for i in range(k): hh, w = high * (.35 + r[i, 0]), wide * (.5 + r[i, 1]); i0, m, o = q[i] - d[i] * .02, q[i] + d[i] * w * .4, q[i] + d[i] * w; P += [(i0[0], y + hh, i0[1]), (m[0], y + hh * .42, m[1]), (o[0], y + .003, o[1])]; N += [(d[i][0] * .6, .8, d[i][1] * .6), (d[i][0] * .35, .93, d[i][1] * .35), (d[i][0] * .1, 1, d[i][1] * .1)]
    for i in range(k):
        j = (i + 1) % k
        for t in (0, 1): a, b, c_, d_ = i * 3 + t, i * 3 + t + 1, j * 3 + t + 1, j * 3 + t; F += [(a, b, c_), (a, c_, d_)]
    P, N, F = np.array(P), np.array(N), np.array(F); c_ = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); F = np.where((c_[:, 1] > 0)[:, None], F, F[:, ::-1]); N /= np.linalg.norm(N, axis=1, keepdims=True); return K.Mesh(P, N, F, P[:, [0, 2]]).tint(.3).grime(.75)


# ---- teeth

def flanks(teeth, shift=0., n=5):
    """Radius and half tooth angle from the root to the tip. shift: moves the teeth outward (in modules), as real builders do to give small gears strong roots."""
    t = DIM['tooth']; m = MOD; slack, press = t['slack'], t['pressure']; rp = teeth * m / 2; rb = rp * math.cos(math.radians(press)); ra, rf = rp + m * (t['head'] + shift), rp - m * (t['foot'] - shift)
    inv = lambda r: math.tan(math.acos(min(1, rb / r))) - math.acos(min(1, rb / r)); half = (math.pi / 2 + 2 * shift * math.tan(math.radians(press))) / teeth * (1 - slack)
    th = lambda r: half + inv(rp) - inv(max(r, rb)); rs = [rf, rf + m * .09, rf + m * .28] + list(np.linspace(rf + m * .62, ra - m * .07, n - 1)) + [ra]
    a = [th(r) for r in rs]; a[0] += .19 * m / rf; a[1] += .075 * m / rf; a[-1] -= .06 * m / ra; return np.array(rs), np.array(a)


def carve(rs, a, teeth, other, teeth2, gap=.004):
    """Thins the teeth of a small gear where the tips of the big one sweep through."""
    d = (teeth + teeth2) * MOD / 2; ro, ao = other; u = np.linspace(0, 1, 60); v = np.linspace(0, 1, len(ro)); r2, s2 = np.interp(u, v, ro), np.interp(u, v, ao); r2, s2 = np.concatenate([r2, r2]), np.concatenate([s2, -s2]); need = np.zeros(400); bins = np.linspace(rs[0], rs[-1] + .02, 400)
    for t in np.linspace(-1.6, 1.6, 700) * 2 * math.pi / teeth2:
        x, y = r2 * np.cos(s2 + t) - d, r2 * np.sin(s2 + t); w = t * teeth2 / teeth; X, Y = x * math.cos(w) - y * math.sin(w), x * math.sin(w) + y * math.cos(w); r = np.hypot(X, Y); psi = np.abs(np.arctan2(Y, -X)); ok = (r < bins[-1]) & (psi < math.pi / teeth); i = np.clip(np.searchsorted(bins, r[ok]), 0, 399); np.maximum.at(need, i, psi[ok])
    for _ in range(3): need = np.maximum(need, np.minimum(np.roll(need, 1), np.roll(need, -1)))
    cut = np.interp(rs, bins, need); return rs, np.where(cut > 0, np.minimum(a, math.pi / teeth - cut - gap / rs), a)


def outline(teeth, fl, start=0.):
    """The whole tooth line, counter clockwise: places and, for each, (tooth, step on the flank, side)."""
    rs, th = fl; p = 2 * math.pi / teeth; pts, own = [], []; m = len(rs)
    for i in range(teeth):
        a = start + i * p
        for j in range(m): pts.append((rs[j] * math.cos(a - th[j]), rs[j] * math.sin(a - th[j]))); own.append((i, j, -1))
        for j in range(m - 1, -1, -1): pts.append((rs[j] * math.cos(a + th[j]), rs[j] * math.sin(a + th[j]))); own.append((i, j, 1))
        pts.append((rs[0] * math.cos(a + p / 2), rs[0] * math.sin(a + p / 2))); own.append((i, 0, 0))
    return np.array(pts), own


def ring(teeth, fl, depth, rin, start=0., bevel=.012, strips=2, back=False, oil=.7):
    """The toothed ring around z: black oil in the roots, bright flanks, bevelled ends. fl: result of flanks(). strips: 2 or 3 bands along the tooth. oil: how black the face is around the roots."""
    rs, _ = fl; P, N, UV, E, CO, F = [], [], [], [], [], []; h = depth / 2; q, own = outline(teeth, fl, start); m = len(rs); low = (rs - rs[0]) / (rs[-1] - rs[0])
    k = len(q); e = np.roll(q, -1, 0) - q; ln = np.linalg.norm(e, axis=1); nr = np.stack([e[:, 1], -e[:, 0]], 1) / ln[:, None]; pn = np.roll(nr, 1, 0); d = nr + pn; d /= np.maximum((d * nr).sum(1), .5)[:, None]; inn = q - d * bevel
    chip = rng.random(teeth); s = np.concatenate([[0], np.cumsum(ln)]); half = rs * fl[1] - bevel
    def grime(o, end):
        i, j, side = o; g = 1. if side == 0 or j < 2 else .75 if j == 2 else .30 - .26 * math.sin(math.pi * min(1, low[j])) if j < m - 1 else .30
        return min(1, g + (.22 if end else 0)), chip[i], 0, 1. if g > .7 else .55
    def put(p, n, uv, ed, c): P.append(p); N.append(n); UV.append(uv); E.append(ed); CO.append(c); return len(P) - 1
    def tri(i, j, l): c = np.cross(np.subtract(P[j], P[i]), np.subtract(P[l], P[i])); F.append((i, j, l) if c @ np.add(np.add(N[i], N[j]), N[l]) > 0 else (i, l, j))
    zs = [-h + bevel, h - .06, h - bevel] if strips == 2 else [-h + bevel, -h + .06, h - .06, h - bevel]
    for i in range(k):
        j = (i + 1) % k; n0 = pn[i] + nr[i] if pn[i] @ nr[i] > .72 else nr[i]; n1 = nr[i] + nr[j] if nr[i] @ nr[j] > .72 else nr[i]; n0, n1 = n0 / np.linalg.norm(n0), n1 / np.linalg.norm(n1); rows = []
        for t, nn, u in ((i, n0, s[i]), (j, n1, s[i] + ln[i])):
            tip = rs[-1] - rs[own[t][1]]; rows.append([put((q[t][0], q[t][1], z), (nn[0], nn[1], 0), (z, u), (9 - tip if tip < .1 else 0, z, 9, h), grime(own[t], v == len(zs) - 1 or v == 0 and strips > 2)) for v, z in enumerate(zs)])
        for v in range(len(zs) - 1): tri(rows[0][v], rows[1][v], rows[1][v + 1]); tri(rows[0][v], rows[1][v + 1], rows[0][v + 1])
        for sg, v in ((1, len(zs) - 1), (-1, 0))[:2 if back else 1]:
            a, b = rows[0][v], rows[1][v]; g = [put((inn[t][0], inn[t][1], sg * h), (0, 0, sg), UV[w], E[w], CO[w]) for t, w in ((i, a), (j, b))]; tri(a, b, g[1]); tri(a, g[1], g[0])
    for sg in (1, -1)[:2 if back else 1]:                             # the flat ends: each tooth, then the ring below
        ids = {}
        for i in range(k): t, j, side = own[i]; ids[own[i]] = put((inn[i][0], inn[i][1], sg * h), (0, 0, sg), (inn[i][0] * sg, inn[i][1]), (side * half[j], 9 - (rs[-1] - rs[j]), max(half[j], .001), 9) if side else (0, 0, 9, 9), (max(.95 * oil, .66) if j < 2 else .5 if j < 4 else .34, chip[t], 0, .35 + .5 * oil if j < 2 else .4 if j < 4 else .2))
        for t in range(teeth):
            for j in range(m - 1): a, b, c, e_ = ids[(t, j, -1)], ids[(t, j, 1)], ids[(t, j + 1, 1)], ids[(t, j + 1, -1)]; tri(a, b, c); tri(a, c, e_)
            loop = [ids[(t, 0, -1)], ids[(t, 0, 1)], ids[(t, 0, 0)], ids[((t + 1) % teeth, 0, -1)]]; base = []
            for w in loop: x, y, _ = P[w]; r = math.hypot(x, y); base.append(put((x / r * rin, y / r * rin, sg * h), (0, 0, sg), (x / r * rin * sg, y / r * rin), (0, 0, 9, 9), (max(.55 * oil, .42), .5, 0, .4)))
            for w in range(3): tri(loop[w], loop[w + 1], base[w + 1]); tri(loop[w], base[w + 1], base[w])
    return K.Mesh(P, N, F, UV, E, CO).shift()


def grease(teeth, fl, depth, start, share=1., fat=1., n=5, thick=.5):
    """thick: how much there is of it, without a change of the random numbers that follow. Black grease pressed out at the ends of the teeth: an uneven bead on the face along each root, some of it hanging down. It stays inside the tooth line, so the other wheel never cuts it."""
    rs, th = fl; out = []; p = 2 * math.pi / teeth; m = 4; z = depth / 2 - .007
    for i in range(teeth):
        if rng.random() > share: continue
        a = start + i * p; at = lambda r, t: (r * math.cos(t), r * math.sin(t)); hi = rng.integers(1, m, 2); k = hi[0] + hi[1] + 3; u = np.linspace(-1, 1, k); r = (.0035 + .0230 * np.sqrt(np.maximum(0, 1 - u * u)) * rng.random(k) ** 2.4) * fat * thick; q = []
        for w, j in zip(r + .001, list(range(hi[0], -1, -1)) + [-1] + list(range(0, hi[1] + 1))):       # up one flank, over the root, up the next flank, always its own thickness inside the edge
            s = 1 if len(q) <= hi[0] else -1; low = w if j <= 0 else 0; q.append(at(rs[0] - w, a + p / 2) if j < 0 else at(rs[j] - low, a + (th[j] - w / rs[j] if s > 0 else p - th[j] + w / rs[j])))
        out.append(tube([(x, y, z) for x, y in q], r, n).wet(1))
        if rng.random() < .3 * fat: b = a + p / 2 + rng.normal() * .02; out.append(lump((*at(rs[0] - .040, b), z + .004), np.array((.026, .040, .014)) * thick, rot(z=math.degrees(b) + 90 + rng.normal() * 15), 6, 3, .2))
    return join(out)


def phases():
    """Start angles so that all teeth interlock, with the small gears turned to suit gear_a."""
    za, zb, zc = (LIST[n]['teeth'] for n in ('gear_a', 'gear_b', 'gear_c')); two = 2 * math.pi; out = {'gear_a': 0.}
    for n, p, z in (('gear_b', B, zb), ('gear_c', C, zc)): d = math.atan2(p[1] - A[1], p[0] - A[0]); f = d / two * za; out[n] = d + math.pi - (.5 - f) * two / z
    return out


def profile(name):
    """Tooth profile of a gear: (radii, half angles)."""
    z, big, s = LIST[name]['teeth'], LIST['gear_a']['teeth'], DIM['tooth']['shift']; a = flanks(big, -s, 4); return a if name == 'gear_a' else flanks(z, s, 3) if name == 'gear_c' else carve(*flanks(z, s, 6), z, a, big)


# ---- the turning parts

def shaft(r, z0, z1, n=28, steps=()):
    """A turned shaft with shoulders, chamfered end and centre hole."""
    pr = [(0, z0), (r, z0)]
    for z, r2 in steps: pr += [(pr[-1][0], z), (r2, z)]
    e = pr[-1][0]; pr += [(e, z1 - .012), (e - .012, z1), (.032, z1), (.016, z1 - .03), (0, z1 - .03)]; return around(pr, n, turned=True).tint(.4).grime(.33).wet(.45)


def big_gear(S):
    g = LIST['gear_a']; z, dp = g['teeth'], g['depth']; fl = profile('gear_a'); S.node('gear_a', A); add = lambda m, *p: S.add(m, *p, node='gear_a'); rf = fl[0][0]; ri = rf - .075; dark = .16
    add('steel', ring(z, fl, dp, ri)); add('black', grease(z, fl, dp, 0, .6, n=4))
    add('steel', around([(ri + .058, .205), (ri - .115, .205), (ri - .15, .17), (ri - .155, .075), (ri - .20, .05), (ri - .235, .047), (ri - .24, .150), (ri - .25, .158), (ri - .28, .158), (ri - .29, .148), (ri - .29, -.15)], 68).tint(dark).grime(.30))
    rb = ri - .058; add('rust', K.bolts([(rb * math.cos(a), rb * math.sin(a), .205) for a in (np.arange(20) + .5) * math.pi / 10], (0, 0, 1), .024, .02).grime(.2))
    r0, r1, w0, w1, f0, f1 = .47, ri - .262, .40, .30, .12, .16
    for i in range(6):
        T = rot(z=i * 60); add('steel', extrude(flare(r0 + .016, r1 - .016, w0 - .040, w1 - .040, f0, f1, 4), .10 + .006 * (i % 2), .010, back=False).move(turn=T).tint(dark).grime(.34))
        for sy in (1, -1): add('steel', extrude([(x, y * sy) for x, y in edge_rib(r0, r1 - .062, w0, w1, f0, f1, .055, 4)][::sy], .30 + .003 * sy, .014, back=False).move(turn=T).tint(dark + .1).grime(.12))
        add('steel', extrude([(.70, -.13), (.75, -.13), (.75, .13), (.70, .13)], .20, .01, back=False).move(turn=T).tint(dark + .1).grime(.15))
        add('steel', cyl(.085, .312, 12, .014, turn=T @ rot(z=30) @ FACE).move(T @ rot(z=30) @ np.array((.505, 0, 0))).tint(dark + .05).grime(.25))      # fills the corner where the ribs of two spokes meet
    for a, t in ((60, '34-118'), (240, 'No 4')): add('steel', marks(t, .13).move((1.10, 0, .0495 + (.003 if a == 60 else 0))).move(turn=rot(z=a)).grime(.05))
    # hub: cast body, two shrink rings, the bolted clamp of the split gear, keys and nuts
    add('steel', around([(.40, -.32), (.43, -.29), (.43, -.13), (.50, -.10), (.50, .10), (.43, .13), (.43, .31), (.40, .34), (.20, .34)], 48).tint(dark).grime(.35))
    add('steel', around([(.42, .185), (.478, .187), (.482, .275), (.42, .285)], 48).tint(.85).grime(.08), around([(.285, .34), (.285, .372), (.275, .382), (.17, .382)], 40).tint(.6).grime(.28).wet(.4))
    add('steel', nuts([(.345 * math.cos(a), .345 * math.sin(a), .34) for a in np.arange(8) * math.pi / 4 + .2], (0, 0, 1), .034, False)); add('steel', *[box(.075, .07, .5, .005, (.185 * math.cos(a), .185 * math.sin(a), .16), rot(z=math.degrees(a)), skip='z').tint(.8).grime(.2) for a in (.4, .4 + math.pi * .5)])
    for a in (30, 210):                                               # the split: bolted lugs at the rim and at the hub
        T = rot(z=a); r = ri - .30
        for sy in (1, -1): add('steel', extrude([(r - .10, sy * .008), (r + .06, sy * .008), (r + .16, sy * .008), (r + .16, sy * .17), (r + .10, sy * .085), (r - .08, sy * .085)][::sy], .30, .012, back=False).move(turn=T).tint(dark + .2).grime(.15))
        for sy in (1, -1): add('rust', nuts([T @ np.array((r - .01, sy * .085, zz)) for zz in (.085, -.085)], T @ np.array((0, sy, 0)), .032, False))
        for sy in (1, -1): add('steel', box(.17, .075, .24, .012, T @ np.array((.555, sy * .046, 0)), T, skip='z').tint(dark + .1)); add('rust', nuts([T @ np.array((.575, sy * .084, .055))], T @ np.array((0, sy, 0)), .026, False))
        add('black', box(.114, .010, .004, 0, T @ np.array((ri - .058, 0, .2055)), T, skip='z'), box(.030, .010, .004, 0, T @ np.array((ri - .265, 0, .1585)), T, skip='z'))
    add('steel', shaft(SH['gear_a'], -.76, 1.0, steps=((.50, SH['front']),)))


def pinion(S, start):
    g = LIST['gear_b']; z, dp = g['teeth'], g['depth']; fl = profile('gear_b'); S.node('gear_b', B); add = lambda m, *p: S.add(m, *p, node='gear_b'); rf = fl[0][0]
    add('steel', ring(z, fl, dp, rf - .035, start, .014, 3, oil=.45)); add('black', grease(z, fl, dp, start, 1, 1.25, 5, .44))
    add('steel', around([(rf - .030, .247), (rf - .075, .247), (rf - .09, .235), (rf - .10, .19), (.245, .185), (.235, .20), (.235, .315), (.222, .33), (.12, .33)], 40).tint(.5).grime(.42).wet(.4))
    add('steel', nuts([(.30 * math.cos(a), .30 * math.sin(a), .187) for a in np.arange(8) * math.pi / 4], (0, 0, 1), .027)); add('steel', box(.06, .075, .30, .005, (.118, 0, .20), skip='z').grime(.15))
    # lock plate and the big nut that holds the pinion on its shaft
    add('steel', lathe([(.17, .33), (.17, .355), (0, .355)], 24, turn=FACE).grime(.4), lathe([(.135, .355), (.135, .455), (.118, .475), (0, .475)], 6, turn=FACE, smooth=20).tint(.8).grime(.15), shaft(.075, .47, .56, 20)); add('steel', extrude([(-.03, .12), (.03, .12), (.035, .215), (-.035, .215)], .02, .004, (0, 0, .366)))
    add('steel', shaft(SH['gear_b'], -.76, -.24, 24)); add('black', *[lump((.21 * math.cos(a), .21 * math.sin(a), .322), (.045, .012, .022), FACE @ rot(y=-math.degrees(a)), 7, 3, .3) for a in (.9, 3.6)])


def web_gear(S, start):
    g = LIST['gear_c']; z, dp = g['teeth'], g['depth']; fl = profile('gear_c'); S.node('gear_c', C); add = lambda m, *p: S.add(m, *p, node='gear_c'); rf = fl[0][0]; ri = rf - .06; tone = .32
    add('steel', ring(z, fl, dp, ri, start)); add('black', grease(z, fl, dp, start, .45, n=4))
    add('steel', around([(ri + .043, .19), (ri - .075, .19), (ri - .10, .165), (ri - .115, .05), (ri - .13, .034)], 66).tint(tone).grime(.28))
    r0, r1 = .30, ri - .11; n = 5; mid, hr = (r0 + r1) / 2 + .03, .205
    for i in range(n):                                                # one slice of the web with its round hole, then the rib that hides the seam
        a0 = 2 * math.pi / n; arc = np.linspace(-a0 / 2, a0 / 2, 9); out = [(r1 * math.cos(t), r1 * math.sin(t)) for t in arc] + [(r * math.cos(a0 / 2), r * math.sin(a0 / 2)) for r in np.linspace(r1, r0, 5)[1:-1]] + [(r0 * math.cos(t), r0 * math.sin(t)) for t in np.linspace(a0 / 2, -a0 / 2, 5)] + [(r * math.cos(a0 / 2), -r * math.sin(a0 / 2)) for r in np.linspace(r0, r1, 5)[1:-1]]
        hole = [(mid + hr * math.cos(math.atan2(y, x - mid)), hr * math.sin(math.atan2(y, x - mid))) for x, y in out]; T = rot(z=i * 72 + math.degrees(start)); add('steel', extrude(out, .07, .004, hole=hole, smooth=60, back=False).move(turn=T).tint(tone).grime(.35))
        add('steel', around([(hr + .052, .032), (hr + .05, .058), (hr + .042, .066), (hr + .008, .066), (hr, .03)], 22).move((mid, 0, 0)).move(turn=T).tint(tone + .15)); add('steel', extrude(flare(r0, r1 + .02, .06, .05, .06, .06, 3), .27, .012, back=False).move(turn=T @ rot(z=36)).tint(tone + .1).grime(.1))
    for i, ch in enumerate('22-118'): a = 90 + math.degrees(start) - (i - 2.5) * 10.5; add('steel', marks(ch, .10).move((0, .405, .0345)).move(turn=rot(z=a - 90)))
    add('steel', around([(.32, -.05), (.32, .23), (.29, .26), (.14, .26)], 40).tint(tone).grime(.3), around([(.31, .11), (.358, .113), (.36, .182), (.31, .19)], 40).tint(.85), nuts([(.235 * math.cos(a), .235 * math.sin(a), .26) for a in np.arange(8) * math.pi / 4], (0, 0, 1), .025, False))
    add('steel', shaft(SH['gear_c'], -1.35, .36), box(.06, .065, .36, .004, (.145, 0, .13), skip='z').tint(.8)); add('rust', nuts([(.075 * math.cos(a), .075 * math.sin(a), .36) for a in (0, 2.09, 4.19)], (0, 0, 1), .018, False, False))


def flywheel(S):
    """The belt wheel on the shaft of gear_c: heavy rim, curved cast arms."""
    R = WHEEL['radius']; S.node('wheel', (C[0], C[1], WHEEL['z'])); add = lambda m, *p: S.add(m, *p, node='wheel'); tone = .10
    add('steel', around([(R - .003, -.155), (R, 0), (R - .010, .17)], 84).tint(.8).grime(.12)); add('steel', around([(R - .010, .17), (R - .13, .17), (R - .15, .15), (R - .16, .05), (R - .20, .035), (R - .20, -.05)], 84).tint(tone).grime(.22))
    for i in range(6):                                                # S shaped arms, thick at the hub
        t = np.linspace(0, 1, 9); r = .24 + (R - .42) * t; a = np.radians(i * 60 + 26 * np.sin(t * math.pi) * (1 - t * .35)); w = .115 - .045 * t; c = np.stack([r * np.cos(a), r * np.sin(a)], 1); d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); nn = np.stack([-d[:, 1], d[:, 0]], 1); q = np.concatenate([c - nn * w[:, None], (c + nn * w[:, None])[::-1]])
        add('steel', extrude([tuple(x) for x in q], .11, .03, smooth=60, back=False).tint(tone + .08).grime(.2))
    add('steel', around([(.30, -.05), (.30, .19), (.27, .22), (.14, .22)], 32).tint(tone).grime(.35)); add('rust', nuts([(.21 * math.cos(a), .21 * math.sin(a), .22) for a in np.arange(6) * math.pi / 3], (0, 0, 1), .024, False))


# ---- the fixed parts

def pillow(axis, r, wide, base, depth, near=False):
    """A split bearing block: foot plate, cast body and cap with a real bore, studs, end rings and drip oiler. axis: place on the shaft, base: height of the foot under it, near: with small parts for close-ups."""
    R = r + .085; w = wide / 2; h = r + .02; bore = lambda a, b, n: [(h * math.cos(t), h * math.sin(t)) for t in np.linspace(a, b, n)]; g = []
    out = [(-w, -base + .05), (w, -base + .05), (w, -base + .13), (R + .05, -base + .19), (R + .02, 0)] + bore(0, -math.pi, 9) + [(-R - .02, 0), (-R - .05, -base + .19), (-w, -base + .13)]
    g.append(('green', extrude(out, depth, .012, back=False).tint(.3).grime(.25))); g.append(('steel', box(wide + .06, .05, depth + .05, .006, (0, -base + .025, 0)).tint(.3).grime(.4)))
    arc = [(R * math.cos(t), .012 + R * math.sin(t)) for t in np.linspace(0, math.pi, 13)]; g.append(('green', extrude([(R + .10, .012), (R + .10, .075), (R + .01, .085)] + [p for p in arc if p[1] > .10] + [(-R - .01, .085), (-R - .10, .075), (-R - .10, .012)] + bore(math.pi - .06, .06, 9), depth * .86, .012, smooth=35, back=False).tint(.35).grime(.12)))
    g.append(('steel', nuts([(sx * (R + .055), .075, sz * depth * .27) for sx in (1, -1) for sz in (1, -1)[:1 + near]], (0, 1, 0), .026, near, near))); g.append(('rust', nuts([(sx * (w - .05), -base + .13, sz * depth * .25) for sx in (1, -1) for sz in (1, -1)[:1 + near]], (0, 1, 0), .024, near, near)))
    p = r + SH['play']
    for s in (1, -1)[:1 + near]: g.append(('steel', lathe([(r + .055, depth / 2 - .004), (r + .055, depth / 2 + .022), (r + .045, depth / 2 + .03), (p, depth / 2 + .03), (p, depth / 2 - .004)], 24, turn=rot(x=90 * s)).tint(.8).grime(.35).wet(.8)))
    g.append(('steel', lathe([(.012, 0), (.012, .05), (.034, .055), (.034, .115), (.02, .125), (.02, .14), (0, .14)], 9, (0, R + .005, 0)).tint(.8).wet(.5)))
    return [(m, p_.move(axis)) for m, p_ in g]


def laced(x, z, y0, y1, w=.42, d=.30):
    """An old steelworks column: two channels, flat bars in zigzag, tie plates and rivets."""
    out = []; riv = []
    for s in (1, -1):
        cx = x + s * (w / 2 - .035); out += [box(.012, y1 - y0, d - .03, 0, (x + s * (w / 2 - .006), (y0 + y1) / 2, z), skip='yYzZ')] + [box(.07, y1 - y0, .015, 0, (cx, (y0 + y1) / 2, z + sz * (d / 2 - .0075)), skip='yY') for sz in (1, -1)]
    n = max(1, round((y1 - y0 - .4) / (w * .82))); ys = np.linspace(y0 + .2, y1 - .2, n + 1); hw = w / 2 - .04
    for i in range(n):
        s = 1 if i % 2 else -1
        for zz, k in ((z + d / 2 + .005, 1), (z - d / 2 - .005, -1)):
            p0, p1 = np.array((x - s * k * hw, ys[i], zz)), np.array((x + s * k * hw, ys[i + 1], zz)); v = p1 - p0; out.append(box(.055, np.linalg.norm(v) + .05, .009, 0, (p0 + p1) / 2 + (0, 0, .003 * (i % 2) * k), aim(v, (0, 0, 1)), skip='yY', lit=False))
            if k > 0 and 1.5 < ys[i] < 4.6: riv += [p0 + (0, 0, .007), p1 + (0, 0, .007)]
    for y in (y0 + .12, y1 - .12): out.append(box(w - .01, .20, .014, .002, (x, y, z + d / 2 + .009)))
    return join(out).tint(.22).grime(.2), rivets(riv, (0, 0, 1))


def girder(p0, p1, h=.42, w=.24, step=.62, rivet=.16):
    """A riveted plate girder with stiffeners, along x."""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float); m = (p0 + p1) / 2; L = p1[0] - p0[0]; z = m[2]; out = [box(L, h - .002, .014, 0, m, skip='yY'), box(L, .022, w, .003, m + (0, h / 2 + .011, 0)), box(L, .022, w, .003, m - (0, h / 2 + .011, 0))]
    for sy in (1, -1): out += [box(L - .01, .075, .012, 0, (m[0], m[1] + sy * (h / 2 - .040), z + .013), skip='z'), box(L - .01, .012, .08, 0, (m[0], m[1] + sy * (h / 2 - .007), z + .05), skip='z')]
    xs = np.arange(p0[0] + step / 2, p1[0], step); out += [box(.012, h - .03, w / 2 - .012, 0, (x, m[1], z + w / 4 + .004), skip='zyY') for x in xs]
    return join(out).tint(.38).grime(.15), rivets([(x, m[1] + sy * (h / 2 - .045), z + .019) for x in np.arange(p0[0] + .06, p1[0], rivet) for sy in (1, -1)], (0, 0, 1))


def strip(q, w, t=.012):
    """A flat belt along points in the xy plane, w wide in z."""
    q = np.asarray(q, float); d = np.gradient(q, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.stack([-d[:, 1], d[:, 0]], 1); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); P, N, UV, F = [], [], [], []
    def face(a, za, b, zb, nn):
        i = len(P)
        for k in range(len(q)): P.extend([(*a[k], za), (*b[k], zb)]); N.extend([nn[k], nn[k]]); UV.extend([(za + s[0], s[k]), (zb + abs(a[k] - b[k]).max(), s[k])])
        for k in range(len(q) - 1):
            j = i + 2 * k; f = [(j, j + 1, j + 3), (j, j + 3, j + 2)]
            for u in f: c = np.cross(np.subtract(P[u[1]], P[u[0]]), np.subtract(P[u[2]], P[u[0]])); F.append(u if c @ np.array(N[u[0]]) > 0 else u[::-1])
    o, i_ = q + n * t / 2, q - n * t / 2; n3 = np.concatenate([n, np.zeros((len(n), 1))], 1); f3 = np.tile([0., 0, 1], (len(q), 1)); face(o, -w / 2, o, w / 2, n3); face(i_, -w / 2, i_, w / 2, -n3); face(i_, w / 2, o, w / 2, f3); face(i_, -w / 2, o, -w / 2, -f3); return K.Mesh(P, N, F, UV)


def motor(at, r=.40, long=.85):
    """An electric motor seen from its end: cooling ribs all around, bolted end shield, feet, terminal box."""
    at = np.asarray(at, float); g = []; z0 = -long; g.append(('green', around([(r - .02, z0 + .06), (r - .02, -.05), (r - .06, -.02), (r * .55, .012), (r * .50, .05), (.10, .055)], 32).tint(.35).grime(.38).wet(.3)))
    ribs = [box(.075, .016, long - .16, 0, ((r + .012) * math.cos(a), (r + .012) * math.sin(a), z0 / 2 - .02), rot(z=math.degrees(a)), skip='xz') for a in np.arange(28) * 2 * math.pi / 28 if not -2.2 < a - 2 * math.pi * (a > math.pi) < -.94]; g.append(('green', join(ribs).tint(.45).grime(.25)))
    g.append(('rust', nuts([((r - .055) * math.cos(a), (r - .055) * math.sin(a), -.012) for a in np.arange(8) * math.pi / 4 + .39], (0, 0, 1), .020, False, False)))
    for s in (1, -1): g.append(('green', box(.16, .07, long * .8, .01, (s * r * .78, -r - .02, z0 / 2)))); g.append(('green', box(.03, .20, long * .7, .006, (s * r * .70, -r * .82, z0 / 2))))
    g.append(('green', box(.20, .24, .30, .012, (r + .10, .10, z0 / 2)).tint(.5))); g.append(('steel', lathe([(.03, r), (.03, r + .03), (.05, r + .05), (.03, r + .09), (0, r + .095)], 8, (0, 0, z0 / 2)))); return [(m, p.move(at)) for m, p in g]


def sheet(P, t=.008):
    """Bent sheet metal from a grid of places (rows, columns, 3), with a back and a light map of its own. The last column is the torn edge."""
    P = np.asarray(P, float); a, b = P.shape[:2]; N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9; N = N if N[..., 2].sum() > 0 else -N; n = N.reshape(-1, 3); f = np.array([q for j in range(a - 1) for i in range(b - 1) for q in ((j * b + i, j * b + i + 1, j * b + b + i + 1), (j * b + i, j * b + b + i + 1, j * b + b + i))]); q = (P + N * t / 2).reshape(-1, 3)
    c = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]]); f = np.where(((c * n[f].sum(1)).sum(1) > 0)[:, None], f, f[:, ::-1]); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[:, 0], axis=0), axis=1))]); w = np.linalg.norm(P - P[:, :1], axis=2); l = np.stack([np.repeat(s, b), w.ravel()], 1)
    e = np.stack([9 - w.ravel(), np.zeros(a * b), np.full(a * b, 9.), np.full(a * b, 9.)], 1); return [K.Mesh(q, n, f, q[:, :2], e, None, np.zeros(a * b), l), K.Mesh(q - n * t, -n, f[:, ::-1], q[:, :2] + .4, e)]


# tongues of burst plate along the tear line of the hood: from and to (m along the line, from the top left over the right side to the bottom left), how long (m), how far bent out (degrees),
# where the tip lies (0..1), how much further the end of the tongue is bent than its beginning (degrees)
BURST = [(0, .30, .055, 14, .6, 0), (.30, .56, .115, 48, .35, 10), (.56, .72, .05, 20, .5, 0), (.72, 1.16, .27, 84, .62, 22), (1.16, 1.27, .10, 30, .4, 0), (1.27, 1.66, .23, 58, .30, -26), (1.66, 1.80, .06, 16, .6, 0), (1.80, 2.26, .36, 104, .58, 18),
         (2.26, 2.38, .13, 42, .5, 0), (2.38, 2.92, .43, 122, .42, -20), (2.92, 3.02, .07, 22, .5, 0), (3.02, 3.50, .34, 88, .66, 26), (3.50, 3.90, .17, 40, .3, 12)]


def burst(base, inward, tongues, seed=5, t=.008):
    """Plate that burst open. Plate is stiff: it tears into a few large tongues, each folds out along one crease and stays nearly flat beyond it. Thin sheet would curl like leaves. base: places of the
    tear line, inward: direction of the hole for each. Returns the painted side, the bare inner side and the bright broken edge."""
    r = np.random.default_rng(seed); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(base, axis=0), axis=1))]); at = lambda u: np.stack([np.interp(u, s, base[:, k]) for k in range(3)], -1); out, inner, rim = [], [], []; bow = .034
    for u0, u1, long, bend, tip, twist in tongues:
        n = 5 if u1 - u0 > .2 else 3; foot = at(np.linspace(u0, min(u1, s[-1]), n + 1)); c = (foot[-1] - foot[0])[:2]; wide = np.linalg.norm(c); c /= wide; d = np.array([-c[1], c[0]]); d *= np.sign(d @ np.array([np.interp((u0 + u1) / 2, s, inward[:, k]) for k in (0, 1)])); X, Y = (foot[:, :2] - foot[0, :2]) @ c, (foot[:, :2] - foot[0, :2]) @ d
        # the plate lies flat up to the straight crease, then come three narrow rows for the fold and wide ones up to the tip
        y0 = max(Y.max(), 0) + .008; long = max(long, y0 + bow + .02); rows = np.concatenate([[0, y0, y0 + bow / 3, y0 + bow * 2 / 3], np.linspace(y0 + bow, long, 6 if long > .15 else 3)]); v = np.clip(rows / long, 0, 1); m = len(rows); end, blunt = X[0] + wide * tip, r.uniform(.010, .022) + wide * .03
        rag = r.uniform(-1, 1, (m, 2)) * np.clip(rows / .10, .15, 1)[:, None] * np.minimum(.016, .06 * wide); rag[0] = 0; left, right = [a + (b - a) * v ** r.uniform(.85, 1.3) + rag[:, k] for k, (a, b) in enumerate(((X[0], end - blunt), (X[-1], end + blunt)))]; x = left[:, None] + (right - left)[:, None] * np.linspace(0, 1, n + 1); x[0] = X
        y = np.repeat(rows[:, None], n + 1, 1); y[0] = Y; y[-1] += r.uniform(-1, 1, n + 1) * .012; y[1:] += (r.uniform(-.02, .02) * np.linspace(-1, 1, n + 1)) * (1 - v[1:, None]); past = np.maximum(rows - y0, 0)[:, None] * np.ones(n + 1); past[-1] += y[-1] - rows[-1]; turn = np.radians(bend + twist * (x / wide - .5)); more = math.radians(r.uniform(4, 22))
        q = past[..., None] * np.linspace(0, 1, 25); a = turn[..., None] * np.clip(q / bow, 0, 1) ** 2 * (3 - 2 * np.clip(q / bow, 0, 1)) + more * np.maximum(q - bow, 0) / long; run, rise = np.cos(a).mean(-1) * past, np.sin(a).mean(-1) * past; P = np.zeros((m, n + 1, 3)); P[..., :2] = foot[0, :2] + x[..., None] * c + (y - past + run)[..., None] * d; P[..., 2] = np.interp(x, X, foot[:, 2]) + rise + r.normal(size=x.shape) * .0025 * (v[:, None] > .3)
        N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9; N = N if N[0, :, 2].sum() > 0 else -N; g = np.arange(m * (n + 1)).reshape(m, n + 1); f = np.concatenate([np.stack([g[:-1, :-1], g[:-1, 1:], g[1:, 1:]], -1).reshape(-1, 3), np.stack([g[:-1, :-1], g[1:, 1:], g[1:, :-1]], -1).reshape(-1, 3)]); p, no = P.reshape(-1, 3), N.reshape(-1, 3)
        w = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); f = np.where(((w * no[f].sum(1)).sum(1) > 0)[:, None], f, f[:, ::-1])
        # paint is gone along the broken edge and along the fold
        near = np.minimum(np.minimum(x - left[:, None], right[:, None] - x), rows[-1] - rows[:, None]).clip(0); near[0] = np.minimum(X - X[0], X[-1] - X); near = np.minimum(near, abs(past - bow / 2) * .8 + .004 + .05 * (rows[:, None] < y0)); e = np.stack([.5 - near.ravel(), np.zeros(near.size), np.full(near.size, .5), np.full(near.size, 9.)], 1); uv = np.stack([x.ravel(), y.ravel()], 1) + r.random(2) * 5
        out.append(K.Mesh(p + no * t / 2, no, f, uv, e)); inner.append(K.Mesh(p - no * t / 2, -no, f[:, ::-1], uv + .3, e)); line = np.concatenate([g[:, 0], g[-1, 1:-1], g[::-1, -1]]); mid = p[g[m // 2]].mean(0); a, b = line[:-1], line[1:]; nn = np.cross(p[b] - p[a], no[a] + no[b]); nn *= np.sign((nn * ((p[a] + p[b]) / 2 - mid)).sum(1))[:, None]; nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9
        q = np.stack([p[a] + no[a] * t / 2, p[b] + no[b] * t / 2, p[b] - no[b] * t / 2, p[a] - no[a] * t / 2], 1).reshape(-1, 3); k = np.arange(len(a))[:, None] * 4; f = np.concatenate([k + (0, 1, 2), k + (0, 2, 3)]); w = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]]); nq = np.repeat(nn, 4, 0); f = np.where(((w * nq[f[:, 0]]).sum(1) > 0)[:, None], f, f[:, ::-1]); rim.append(K.Mesh(q, nq, f, q[:, :2]))
    return join(out), join(inner), join(rim)


def cracks(G3, base, seed=4):
    """Where two tongues part, the crack runs on into the plate as a dark thin line."""
    r = np.random.default_rng(seed); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(base, axis=0), axis=1))]); k, n = G3.shape[:2]; out = []
    def on(a, b): i, j = min(int(a), k - 2), min(int(b), n - 2); a, b = a - i, b - j; return (G3[i, j] * (1 - a) + G3[i + 1, j] * a) * (1 - b) + (G3[i, j + 1] * (1 - a) + G3[i + 1, j + 1] * a) * b
    for u, far in zip([BURST[i][0] for i in (3, 5, 7, 8, 9, 11, 12)], (.7, .5, .45, 1.5, .8, 1.9, .9)):
        row = np.interp(u, s, np.arange(k)); w = np.cumsum(r.normal(size=7)) * .06 + r.uniform(-1, 1, 7) * .09; p = np.array([on(np.clip(row + w[i] - w[0], 0, k - 1), n - 1 - far * i / 6) for i in range(7)]); d = np.gradient(p[:, :2], axis=0); d = np.stack([-d[:, 1], d[:, 0]], 1) / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-9); h = np.linspace(.0055, .0005, 7)[:, None]
        q = np.concatenate([np.c_[p[:, :2] + d * h, p[:, 2] + .007], np.c_[p[:, :2] - d * h, p[:, 2] + .007]]); i = np.arange(6)[:, None]; f = np.concatenate([i + (0, 1, 8), i + (0, 8, 7)]); w = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]])[:, 2]; out.append(K.Mesh(q, np.tile([0, 0, 1.], (14, 1)), np.where(w[:, None] > 0, f, f[:, ::-1]), q[:, :2]))
    return join(out)


def guard(S):
    """The hood over the pinion: one plate from the arch on top down to the floor. It burst open at the nip, where the teeth pull a body in."""
    add = S.add; c = B[:2]; zf, zb, ro = GU['z'], GU['back'], GU['radius']; x1 = c[0] + ro; x0, y0 = -3.44, .55; P = lambda r, a: (c[0] + r * math.cos(math.radians(a)), c[1] + r * math.sin(math.radians(a)))
    arc = [P(ro, a) for a in np.linspace(116, 0, 14)]; side = [(x1, y) for y in np.linspace(c[1], y0, 9)[1:]]; foot = [(x, y0) for x in np.linspace(x1, x0, 9)[1:]]; out = np.array(arc + side + foot); k = len(out); u = np.linspace(0, 1, k)
    hole = np.array([P(.84, 116), P(.80, 96), P(.70, 74), P(.63, 50), P(.56, 28), P(.52, 6), P(.53, -14), P(.60, -34), P(.70, -52), P(.82, -68), P(.94, -84), (-2.62, 1.68), (-2.95, 1.60), (-3.22, 1.66), (x0, 1.86)]); inn = np.stack([np.interp(u, np.linspace(0, 1, len(hole)), hole[:, i]) for i in (0, 1)], 1); r = np.random.default_rng(8); bulge = np.interp(u, [0, .15, .35, .5, .62, .8, 1], [.02, .05, .03, .09, .16, .12, .05]) + r.normal(size=k) * .010
    v = np.linspace(0, 1, 5); G3 = np.zeros((k, 5, 3)); G3[..., :2] = out[:, None] * (1 - v[None, :, None]) + inn[:, None] * v[None, :, None]; G3[..., 2] = zf + bulge[:, None] * v[None] ** 2.2 + r.normal(size=(k, 5)) * .004 * (v > .1); a, b = sheet(G3); a.tint(.9).grime(.10); a.c[:, 0] += np.clip(np.tile(v, k) - .55, 0, 1) * 1.1; a.c[:, 3] = np.clip(np.tile(v, k) - .40, 0, 1) * 1.2; add('green', soil(a, y0, .30, .7), density=1.6)
    base = G3[:, -1]; way = np.gradient(base[:, :2], axis=0); way = np.stack([way[:, 1], -way[:, 0]], 1); way *= np.sign((way * (inn - out)).sum(1))[:, None]; way = way / np.linalg.norm(way, axis=1, keepdims=True) + .35 * (np.array((-2.75, 2.35)) - inn); sh, back, ed = burst(base, way, BURST); add('green', sh.tint(.9).grime(.34).wet(.5), back.tint(.1).grime(.66).wet(.8)); add('steel', ed.tint(.45).grime(.35)); add('black', cracks(G3, base).tint(.2))          # the break is thinner than a picture point from the fight: bright it was a row of dots
    wall = arc + side; hoop = strip([(x - (.006 if i > 12 else 0), y) for i, (x, y) in enumerate(wall)], zf - zb - .01).move((0, 0, (zf + zb) / 2 - .006)).tint(.22).grime(.56); n = 2 * len(wall); hoop.c[n:2 * n] = (.80, .1, 0, .85); add('green', hoop); lip = [P(ro + .06, a) for a in np.linspace(116, 0, 14)] + [(x1 + .06, y) for y in np.linspace(c[1], y0, 5)[1:]]; inr = [P(ro - .004, a) for a in np.linspace(116, 0, 14)] + [(x1 - .004, y) for y in np.linspace(c[1], y0, 5)[1:]]
    add('green', extrude(lip[::-1] + inr, .014, 0, (0, 0, zf - .008), smooth=40, back=False).tint(.45).grime(.2)); add('steel', nuts([(*P(ro + .032, a), zf - .001) for a in np.arange(108, -1, -18)] + [(x1 + .032, y, zf - .001) for y in np.arange(c[1] - .29, y0, -.29)] + [(x, y0 + .06, zf + .008) for x in np.arange(x0 + .1, x1, .4)], (0, 0, 1), .017, False, False))
    # what a yard adds in forty years: a warning sign, a riveted patch, a lifting handle, pressed air slots. Each sits on the bulged sheet where it really is
    top = lambda x, y, r=.24: max(zf, G3[..., 2][np.hypot(G3[..., 0] - x, G3[..., 1] - y) < r].max(initial=zf)) + .006
    sx, sy = -1.545, 1.60; sz = top(sx, sy); add('steel', box(.32, .34, .08, .003, (sx, sy, sz - .04), rot(z=2.5)).tint(1).grime(.05)); tri = lambda r: [(r * math.cos(math.radians(a)), r * math.sin(math.radians(a)) - .022) for a in (-30, 90, 210)]; on = lambda m, h: m.move((sx, sy, sz + h), rot(z=2.5))
    add('black', on(extrude(tri(.170), .003, 0, back=False), .0015), *[on(box(w, h, .003, 0, (x, y, 0), rot(z=t), skip='zxXyY'), .0075) for w, h, x, y, t in ((.074, .046, .004, -.052, 0), (.014, .044, -.024, -.006, 5), (.014, .056, -.006, 0, 1), (.014, .054, .012, -.001, -3), (.014, .042, .030, -.007, -8), (.015, .046, -.044, -.036, 42))]); add('yellow', on(extrude(tri(.128), .003, 0, back=False), .0045).tint(1).grime(0))
    dx, dy = -2.02, .97; dz = top(dx, dy, .42); add('green', soil(box(.62, .50, .05, .006, (dx, dy, dz - .018)).tint(1).grime(.05), y0, .30, .6), *[box(.40, .022, .03, .008, (dx, dy + q, dz + .010), skip='z').tint(1) for q in (-.10, 0, .10)]); add('steel', *[box(.05, .09, .03, .005, (dx - .325, dy + q, dz)).tint(.6) for q in (-.15, .15)], tube([(dx + .25, dy - .06, dz), (dx + .25, dy - .06, dz + .05), (dx + .25, dy + .06, dz + .05), (dx + .25, dy + .06, dz)], .011, 6).tint(.8))
    px, py = -1.55, 2.13; pz = top(px, py); add('steel', box(.34, .27, .07, .003, (px, py, pz - .035), rot(z=-5)).tint(.45).grime(.2)); add('rust', rivets([(px + dx * .14, py + dy * .105 - dx * .012, pz) for dx in (-1, 0, 1) for dy in (-1, 1)], (0, 0, 1), .014)); add('steel', tube([(-1.62, 2.47, zf - .01), (-1.62, 2.47, zf + .09), (-1.40, 2.47, zf + .09), (-1.40, 2.47, zf - .01)], .014, 6, round_=.03, seg=2).tint(.7))
    add('green', *[box(.21, .020, .055, .004, (-1.50, 2.66 + .052 * i, zf + .010), rot(x=32)).tint(.6).grime(.1) for i in range(5)])
    L = lambda p0, p1, w=.05: box(*[abs(p1[i] - p0[i]) + w for i in range(3)], .004, [(p0[i] + p1[i]) / 2 for i in range(3)]).tint(.3).grime(.25); zi = zf - .012; add('steel', L((x0, LOW, zi - .03), (x0, 2.02, zi - .03), .06), L((x1 - .045, LOW, zi - .03), (x1 - .045, y0, zi - .03), .06), L((x0 + .06, y0, zi - .025), (x1 - .10, y0, zi - .025)), L((x0 + .06, 1.1, zi - .022), (x1 - .04, 1.1, zi - .022), .04), L((x1 - .045, LOW, zb), (x1 - .045, 2.4, zb), .06))


def frame(S):
    add = S.add; zf = FR['z']; tops = (6.4, 6.4, 3.16)
    for x, y1 in zip(FR['columns'], tops): a, r = laced(x, zf, LOW + .03, y1); add('paint', a.tint(.6)); add('rust', r); add('steel', box(.62, .03, .50, .006, (x, LOW + .015, zf)).tint(.2).grime(.5)); add('concrete', dirt(x - .31, x + .31, zf - .25, zf + .25, LOW))
    for y, x1, k in zip(FR['beams'], (-3.05, -3.05, -5.6), (.31, .31, 1)): a, r = girder((-9.6, y, zf), (x1, y, zf), rivet=k); add('paint', a.tint(.8)); add('rust', r)
    for x, s in ((FR['columns'][1], 1), (FR['columns'][2], -1), (FR['columns'][1], -1), (FR['columns'][0], 1)): add('steel', extrude([(0, 0), (s * .34, 0), (0, -.38)][::s], .014, .002, (x + s * .215, 3.155, zf + .10)).tint(.5))
    # bearings: gear_a behind and in front, gear_c, pinion
    y1, y2 = FR['beams'][0] + .235, FR['beams'][1] + .235; zb = zf + .02
    for m, p in pillow((A[0], A[1], zf), SH['gear_a'], .84, A[1] - y1, .34) + pillow((C[0], C[1], zf), SH['gear_c'], .74, C[1] - y2, .32) + pillow((B[0], B[1], zb), SH['gear_b'], .62, .36, .32): add(m, p)
    add('paint', extrude([(-.36, -2.79), (.36, -2.79), (.30, -2.72), (.24, -.365), (-.24, -.365), (-.30, -2.72)], .30, .016, (B[0], B[1], zb), hole=[(-.22, -2.60), (.22, -2.60), (.20, -2.40), (.14, -.56), (-.14, -.56), (-.20, -2.40)]).tint(.7).grime(.2), box(.44, 2.0, .05, 0, (B[0], 1.2, zb - .02), skip='xXyYz').tint(.1), box(.80, .06, .50, .01, (B[0], LOW + .03, zb)).tint(.2)); add('concrete', dirt(B[0] - .4, B[0] + .4, zb - .25, zb + .25, LOW))
    # front pedestal of gear_a: a cast A frame with a rib in the middle and its part mark
    zp = FR['front']; top = 1.72; base = A[1] - top
    for m, p in pillow((A[0], A[1], zp), SH['front'], .80, base, .34, True): add(m, p)
    add('paint', *[soil(m, LOW, .45, .8) for m in (extrude([(-.86, LOW + .06), (.86, LOW + .06), (.80, LOW + .16), (.45, top - .004), (-.45, top - .004), (-.80, LOW + .16)], .28, .018, (A[0], 0, zp), hole=[(-.62, LOW + .24), (.62, LOW + .24), (.60, LOW + .30), (.30, top - .20), (-.30, top - .20), (-.60, LOW + .30)], back=False).tint(.8).grime(.12), extrude([(-.07, LOW + .2), (.07, LOW + .2), (.05, top - .16), (-.05, top - .16)], .22, .012, (A[0], 0, zp), back=False).tint(.6).grime(.2), marks('B2-170', .10).move((A[0], top - .10, zp + .1395)), box(1.9, .07, .46, .01, (A[0], LOW + .035, zp)).tint(.25).grime(.4))]); add('rust', nuts([(A[0] + s * .88, LOW + .07, zp + t * .16) for s in (1, -1) for t in (1, -1)], (0, 1, 0), .035, True, False)); add('concrete', dirt(A[0] - .95, A[0] + .95, zp - .23, zp + .23, LOW, .06, .16))


def drive(S):
    """Motor on its own platform, belt pulley, belt. The lower run of the belt passes in front of the platform."""
    add = S.add; at = np.array(PULLEY['at'], float); d = at[:2] - C[:2]; ln = np.linalg.norm(d); th = math.atan2(d[1], d[0]); R, r = WHEEL['radius'] + .009, PULLEY['radius']; f = math.acos((R - r) / ln); a0, a1 = th + f, th - f + 2 * math.pi
    q = [C[:2] + R * np.array([math.cos(a), math.sin(a)]) for a in np.linspace(a0, a1, 34)]; e = [at[:2] + (r + .009) * np.array([math.cos(a), math.sin(a)]) for a in np.linspace(a1, a0 + 2 * math.pi, 9)]; sag = lambda p, q_, k: [p + (q_ - p) * t + np.array([0, -k * 4 * t * (1 - t)]) for t in np.linspace(0, 1, 9)[1:-1]]
    path = q + sag(q[-1], e[0], -.02) + e + sag(e[-1], q[0], .10) + [q[0]]; add('black', strip(path, WHEEL['belt']).move((0, 0, WHEEL['z'])).tint(.4).grime(.2))
    add('steel', around([(r - .01, -.16), (r, -.145), (r + .003, 0), (r, .145), (r - .01, .16), (r - .045, .16), (r - .055, .11), (.09, .11), (.085, .17), (.05, .18), (.045, .20), (0, .20)], 28).move(at).tint(.7).grime(.2))
    for m, p in motor((at[0], at[1], WHEEL['z'] - .30)): add(m, p)
    y = at[1] - .462
    for x in (at[0] - .34, at[0] + .34):
        add('steel', K.beam((x, y - .09, -10.17), (x, y - .09, -11.25), .12, .16, .016, bevel=.003).tint(.3))
        for z in (-10.26, -11.15): add('steel', K.beam((x, LOW, z), (x, y - .172, z), .14, .14, .016, bevel=0).tint(.2).grime(.2))
    add('tread', box(1.05, .014, 1.06, .002, (at[0], y - .003, -10.71)))


def pit(S):
    add = S.add; z = -8.40
    for x0, x1 in ((-7.05, -6.02), (-6.0, -4.98), (-4.52, -3.46)): add('tread', box(x1 - x0, .92, .012, .002, ((x0 + x1) / 2, .02, z), skip='z').grime(.3)); add('rust', rivets([(x, y, z + .006) for x in (x0 + .05, x1 - .05) for y in (-.3, 0, .36)], (0, 0, 1)))
    add('steel', *[box(.05, .98, .05, .004, (x, .04, z - .037)).tint(.2) for x in (-7.03, -6.01, -5.0, -4.5, -3.46)], box(3.5, .05, .05, .004, (-5.25, .50, z - .041)).tint(.2))
    add('concrete', box(4.7, .30, .16, .012, (-5.05, LOW + .15, -8.52)), box(4.7, .30, .16, .012, (-5.05, LOW + .15, -9.24)), box(.16, .30, .60, .012, (-7.36, LOW + .15, -8.88)))
    add('black', K.quad((-7.25, LOW + .02, -8.6), (-2.75, LOW + .02, -8.6), (-2.75, LOW + .02, -9.16), (-7.25, LOW + .02, -9.16)).wet(1).grime(1))


def lines(S):
    """Oil pipes from the pump box to every bearing, cables, the chain hoist."""
    add = S.add; bx = (-6.12, 2.45, -9.21); add('green', box(.34, .42, .16, .012, bx).tint(.5).grime(.2)); add('steel', *[K.bolt(.018, .016, (bx[0] - .12 + .08 * i, bx[1] + .212, -9.22)) for i in range(4)], around([(.062, 0), (.066, .012), (.066, .022), (.054, .024), (.052, .014), (0, .014)], 16).move((bx[0], bx[1] + .06, -9.129)).tint(.8))
    top = lambda p, z, r: (p[0], p[1] + r + .10, z); pipes = [[(bx[0] - .12, bx[1] + .21, -9.22), (bx[0] - .12, 3.0, -9.22), (C[0] + .4, 3.05, -9.24), (C[0] + .33, 4.25, -9.25), (C[0], 4.42, -9.40), top(C, -9.45, .22)], [(bx[0] - .04, bx[1] + .21, -9.22), (bx[0] - .04, 2.86, -9.23), (A[0] - .3, 2.88, -9.24), (A[0], 2.62, -9.36), top(A, -9.45, .255)],
        [(bx[0] + .04, bx[1] + .21, -9.22), (bx[0] + .04, 2.95, -9.24), (-3.42, 2.98, -9.25), (-3.1, 3.02, -9.27), (B[0], 3.08, -9.36), top(B, -9.43, .205)]]
    for p in pipes: add('steel', tube(p, .011, 6, round_=.07, seg=2).tint(.6).grime(.15))
    add('steel', tube([(A[0] + .06, A[1] + .34, -8.16), (A[0] + .30, A[1] + .42, -8.2), (A[0] + .52, 1.5, -8.2), (A[0] + .66, .2, -8.0)], .011, 6, round_=.09, seg=3).tint(.6))
    x, y = PULLEY['at'][0] + .52, PULLEY['at'][1] - .05; add('black', K.cables([(x, y, -10.7), (x + .03, 3.55, -10.6), (-3.42, 3.2, -9.75), (-3.42, 1.2, -9.7), (-3.42, LOW, -9.7)], 4, .015, .06))
    # chain hoist on the top girder, for lifting gear_c
    add('yellow', box(.26, .32, .22, .03, (-6.85, 5.72, -8.56)), box(.10, .10, .9, .01, (-6.85, 5.97, -9.0)), cyl(.05, .12, 12, .012, (-6.88, 4.30, -8.56))); add('steel', chain((-6.88, 5.56, -8.56), (-6.88, 4.35, -8.56), .13, .015, n=4, seg=3), chain((-6.72, 5.56, -8.52), (-6.70, 3.55, -8.52), .13, .013, n=3, seg=3))
    a = np.radians(np.linspace(0, 250, 8)); add('steel', tube([(-6.88, 4.28, -8.56), (-6.88, 4.17, -8.56)] + [(-6.88 + .065 * math.sin(t), 4.07 + .065 * math.cos(t), -8.56) for t in a], [.018] * 2 + list(np.linspace(.024, .012, 8)), 7).tint(.8))


def build(S):
    p = phases(); big_gear(S); pinion(S, p['gear_b']); web_gear(S, p['gear_c']); flywheel(S); frame(S); drive(S); guard(S); pit(S); lines(S)
