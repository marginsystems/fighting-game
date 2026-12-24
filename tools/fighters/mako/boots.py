"""Mako's boots: heavy steel-toe foundry boots. Shaped as a distance field, simplified in Blender, the leather drawn into the maps.
Boot space: x to the toes, y up from the sole, z outward (right boot), drawn for a foot of 28 cm. measure() reads the foot, the calf and the joints
of the body, the shaft follows the calf and the finished boot is stretched onto the foot. The left one is its mirror and shares the pictures."""
import sys
from kit import *
from scipy.interpolate import PchipInterpolator as Curve, splprep, splev
from scipy.ndimage import map_coordinates

BONES, IX = joints()
ROOM = [(.10, .006), (.16, .008), (.24, .012), (.30, .016)]        # height, space between skin and boot for the cloth that goes into the shaft
LEATHER = .0065


def measure(high=.300):
    """What the boot needs to know of the body: ankle, bend of the toes, heel, tip, width and the outline of the calf. high: where the shaft ends."""
    d = load('body'); A, B = d['P'][IX['footR']], d['P'][IX['toeR']]; fx = unit((B - A) * [1, 0, 1]); fz = np.cross(fx, [0, 1, 0]); q = d['v'] - [A[0], 0, A[2]]; q = np.stack([q @ fx, q[:, 1], q @ fz], 1)
    own = share(d['w'], 'footR', 'toeR', 'toetipR', 'shinR') > .5; t = tris(d['q']); tri = q[t[own[t].all(1)]]
    def cut(k, at):
        s, out = tri[:, :, k] - at, []
        for i in range(3): j = (i + 1) % 3; c = s[:, i] * s[:, j] < 0; u = s[c, i] / (s[c, i] - s[c, j]); out.append(tri[c, i] + (tri[c, j] - tri[c, i]) * u[:, None])
        return np.concatenate(out)
    foot = tri.reshape(-1, 3); foot = foot[foot[:, 1] < .055]; heel, tip = foot[:, 0].min(), foot[:, 0].max(); side = lambda x: (lambda c: (c[c[:, 1] < .055, 2].min(), c[c[:, 1] < .055, 2].max()))(cut(0, x)); toe = (B - A) @ fx; ball, back = side(toe), side(heel * .6)
    sx = (tip + .012 - heel + .036) / .3275; sy = A[1] / .093; sz = np.clip((ball[1] - ball[0] + .007) / .121, .95, 1.12); x0, z0 = heel - .036 + .100 * sx, (sum(ball) + sum(back)) / 4 - .002; leg = []
    for y in np.arange(.155, high + .031, .0145):
        c = cut(1, y)[:, [0, 2]]; o, r = (c.max(0) + c.min(0)) / 2, np.ptp(c, 0) / 2; r = r * np.sqrt((((c - o) / r) ** 2).sum(1)).max() + LEATHER + np.interp(y, *np.array(ROOM).T); leg.append((y / sy, (o[0] - r[0] - x0) / sx, (o[0] + r[0] - x0) / sx, (o[1] - z0) / sz, r[1] / sz))
    return dict(ankle=A, fx=fx, fz=fz, scale=np.array([sx, sy, sz]), move=np.array([x0, 0, z0]), toe=(toe - x0) / sx, rim=high / sy, leg=np.array(leg))


FIT = measure(); RIM = FIT['rim']
BOX = np.array([[-.128, -.004, -.095], [.250, RIM + .050, .104]]); STEP = .0016
TRIS = 2130


def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def cv(*pts): x, y = np.array(pts).T; c = Curve(x, y, extrapolate=False); lo, hi = y[0], y[-1]; return lambda t: np.where(t < x[0], lo, np.where(t > x[-1], hi, np.nan_to_num(c(np.clip(t, x[0], x[-1])))))


# ---- the outline of the sole, seen from above
OUT = np.array([(-.100, 0), (-.094, .021), (-.078, .035), (-.045, .0425), (0, .043), (.05, .047), (.095, .057), (.135, .0635), (.17, .0615), (.198, .049), (.218, .027), (.2275, -.004), (.219, -.034), (.198, -.053), (.17, -.060), (.135, -.0575), (.095, -.048), (.05, -.038), (0, -.037), (-.045, -.0385), (-.078, -.033), (-.094, -.020), (-.100, 0)])
_tck, _ = splprep(OUT.T, s=0, per=True); LINE = np.array(splev(np.linspace(0, 1, 361)[:-1], _tck)).T
_gx, _gz = np.arange(-.13, .262, .0015), np.arange(-.10, .1005, .0015)


def _flat():
    g = np.stack(np.meshgrid(_gx, _gz, indexing='ij'), -1).reshape(-1, 2); a, b = LINE, np.roll(LINE, -1, 0); d = np.full(len(g), 9.); inside = np.zeros(len(g), bool)
    for p, q in zip(a, b):
        e = q - p; t = np.clip(((g - p) @ e) / (e @ e), 0, 1); d = np.minimum(d, np.linalg.norm(g - p - t[:, None] * e, axis=1))
        c = (p[1] > g[:, 1]) != (q[1] > g[:, 1]); inside ^= c & (g[:, 0] < e[0] * (g[:, 1] - p[1]) / (e[1] if e[1] else 1e-9) + p[0])
    return np.where(inside, -d, d).reshape(len(_gx), len(_gz))


FLAT = _flat()
def flat(x, z): return map_coordinates(FLAT, [(x - _gx[0]) / .0015, (z - _gz[0]) / .0015], order=1, mode='nearest')
_xs = np.linspace(-.0995, .2265, 160)
def _edge(x, far):
    """Where the outline crosses x: the outer (far=1) or inner side."""
    a, b = LINE, np.roll(LINE, -1, 0); m = (a[:, 0] - x) * (b[:, 0] - x) <= 0; t = (x - a[m, 0]) / np.where(b[m, 0] == a[m, 0], 1e-9, b[m, 0] - a[m, 0]); z = a[m, 1] + t * (b[m, 1] - a[m, 1]); return z.max() if far > 0 else z.min()
_zo, _zi = np.array([_edge(x, 1) for x in _xs]), np.array([_edge(x, -1) for x in _xs])

lift = lambda x: .010 * np.clip((x - .155) / .075, 0, 1) ** 2
TOP = cv((-.100, .070), (-.09, .105), (-.07, .125), (-.03, .137), (0, .150), (.03, .152), (.055, .141), (.08, .124), (.105, .1105), (.13, .1015), (.155, .0965), (.175, .0935), (.195, .087), (.209, .076), (.218, .060), (.2215, .046), (.2225, .036))
# the shaft: drawn round the heel, from there up it follows the calf of the body
_l = FIT['leg']; BACK = cv((.03, -.091), (.06, -.0935), (.10, -.086), *_l[:, [0, 1]]); FRONT = cv((.05, .060), (.10, .061), *_l[:, [0, 2]]); MID = cv((.09, 0), *_l[:, [0, 3]]); WIDE = cv((.03, .037), (.08, .0395), (.12, .0445), *_l[:, [0, 4]])


def shaft(x, y, z):
    b, f, w = BACK(y), FRONT(y), WIDE(y); cx, rx = (b + f) / 2, (f - b) / 2; k = np.sqrt(((x - cx) / rx) ** 2 + ((z - MID(y)) / w) ** 2); return (k - 1) * np.minimum(rx, w) * (.72 + .28 * np.clip(np.abs((x - cx) / rx) / np.maximum(k, 1e-3), 0, 1))


def rim(x): return RIM + .012 * np.clip(x, -.1, .1)


def upper(x, y, z, folds=True):
    y0 = .028 + lift(x); ins = .0062; wo, wi = np.interp(x, _xs, _zo) - ins, np.interp(x, _xs, _zi) + ins; w = np.maximum((wo - wi) / 2, .004); zc = (wo + wi) / 2; h = np.maximum(TOP(x) - y0, .004)
    q, r = np.abs(z - zc) / w, np.maximum((y - y0) / h, 0); lean = 1 - .10 * r * smooth(.02, .10, x)           # sides lean in a little toward the top
    foot = ((np.maximum(q / lean, 1e-4) ** 2.7 + r ** 2.35) ** (1 / 2.5) - 1) * np.minimum(w, h) * .92; foot = np.maximum(foot, np.maximum(-.0985 - x, x - .2222))
    leg = shaft(x, y, z); leg = smax(leg, .045 - y, .02); d = smin(foot, leg, .030)
    for c, r_ in (((-.004, .100, .041), .017), ((.006, .106, -.035), .016)): d = smin(d, np.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) - r_, .022)     # ankle bones push the leather out
    d = smax(d, (.026 + lift(x)) - y, .002)
    if folds:
        p = np.stack([x, y, z], -1).reshape(-1, 3); n = lambda s, o, seed, k: noise(p * k, s, o, .5, seed).reshape(x.shape)
        a = smooth(.050, .080, x) * (1 - smooth(.132, .155, x)) * smooth(.052, .098, y); wave = np.sin((x * .92 - y * .5) * 2 * np.pi / .021 + 2.2 * n(.05, 2, 3, np.array([1, 1, .6]))); d = d + a * (.0024 * wave * (.55 + .9 * n(.03, 2, 5, np.array([1, 1, 1]))) + .0012 * n(.018, 3, 6, np.array([1, 1, .5])))
        b = smooth(.085, .11, y) * (1 - .62 * smooth(.165, .20, y)) * (1 - smooth(RIM - .075, RIM - .035, y)); wave = np.sin((y + .28 * np.abs(x + .012) - .10 * x) * 2 * np.pi / .027 + 3.0 * n(.07, 2, 8, np.array([.7, 1, .7]))); d = d + b * .0026 * wave * (.45 + 1.1 * n(.045, 2, 9, np.array([1, 1, 1])))
        d = d + .0016 * n(.05, 3, 11, np.array([1, 1, 1])) * smooth(.04, .07, y) * (1 - smooth(.150, .165, x) * .7)
    # hollow shaft, padded rim, tongue
    t = rim(x); ring = np.sqrt(np.minimum(np.abs(leg + .004), 1.) ** 2 + (y - t + .006) ** 2) - .0085; hole = smax(leg + .0065, .165 - y, .006); d = smax(d, y - t, .003); d = smin(d, np.where(leg < .03, ring, 1.), .006); d = smax(d, -smax(hole, -(ring + .0), .001), .002)
    # the tongue: soft padded flap, a finger wide above the rim, rounded and leaning out a little
    up_, zz = np.clip(y - RIM + .015, 0, 1), z - MID(y); lip = smax(smax(np.abs(leg + .0040 - .16 * up_ - 2.2 * up_ ** 2) - (.0034 + .0040 * smooth(RIM - .012, RIM + .010, y)), np.abs(zz) - (.0325 - .06 * up_), .0075), smax(y - (RIM + .0225 - 9.5 * zz * zz), .17 - y, .002), .0065); d = smin(d, np.where(x > 0, lip, 1.), .003)
    return d


def sole(x, y, z):
    f = flat(x, z); up = lift(x); arch = .0125 * smooth(-.020, -.013, x) * (1 - smooth(.047, .062, x)); d = smax(smax(f + .0022, y - .025 - up, .002), up + arch - y, .002)
    welt = smax(smax(f - .0012, y - .0325 - up, .0015), .0245 + up - y, .0015); return np.minimum(d, welt)


def field(p): x, y, z = p[..., 0], p[..., 1], p[..., 2]; return np.minimum(upper(x, y, z), sole(x, y, z)).astype(F)


def low():
    """The dense shape and the simplified one from it."""
    import bpy
    from skimage.measure import marching_cubes
    n = np.round((BOX[1] - BOX[0]) / STEP).astype(int); ax = [BOX[0][k] + np.arange(n[k]) * STEP for k in range(3)]; g = np.stack(np.meshgrid(*ax, indexing='ij'), -1); d = field(g); say('field', d.shape)
    v, f, *_ = marching_cubes(d, 0, spacing=(STEP,) * 3); v += BOX[0]; f = f[:, ::-1] if ((np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]) * v[f].mean(1)).sum() < 0) else f
    import trimesh
    m = trimesh.Trimesh(v, f, process=False); parts = m.split(only_watertight=False); m = max(parts, key=lambda a: len(a.faces)); v, f = np.array(m.vertices), np.array(m.faces); say('dense', len(v), len(f))
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('b'); me.from_pydata(v.tolist(), [], f.tolist()); ob = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    mod = ob.modifiers.new('d', 'DECIMATE'); mod.ratio = TRIS / len(f); bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.shade_smooth(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=np.radians(58), island_margin=.006, area_weight=.2, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    me = ob.data; me.calc_loop_triangles(); V = np.array([x.co for x in me.vertices]); L = np.array([t.loops for t in me.loop_triangles]); T = np.array([t.vertices for t in me.loop_triangles]); UV = np.array([x.uv for x in me.uv_layers.active.data])
    say('low', len(V), len(T)); return V, T, UV[L]


# ---- laces and hooks as real pieces
def snap(p, d, far=.05):
    """From outside along -d onto the leather."""
    a, b = p + d * far, p - d * .02; ts = np.linspace(0, 1, 90); q = a[None] + (b - a)[None] * ts[:, None]; v = upper(q[:, 0], q[:, 1], q[:, 2], True); i = int(np.argmax(v < 0)) if (v < 0).any() else 45
    lo, hi = ts[max(i - 1, 0)], ts[i]
    for _ in range(14): m = (lo + hi) / 2; r = a + (b - a) * m; lo, hi = (lo, m) if upper(r[:1], r[1:2], r[2:3], True)[0] < 0 else (m, hi)
    return a + (b - a) * hi


GUIDE = np.array([(.112, .106), (.103, .111), (.088, .121), (.077, .134)] + [(float(FRONT(y)) + .003, y) for y in np.linspace(.154, RIM + .004, 8)]); LAST = len(GUIDE) - 1
def front():
    g = GUIDE; t = np.gradient(g, axis=0); d = unit(np.stack([t[:, 1], -t[:, 0], 0 * t[:, 0]], 1)); return np.array([snap(np.array([*q, float(MID(q[1]))]), k) for q, k in zip(g, d)]), d
ROWS = np.linspace(.9, LAST - 1.05, 8)       # where on the guide the rows sit: four of eyelets, four of hooks


def tube(path, r, sides=4, flat=.72, up=None, caps=True, turn=.25):
    path = np.asarray(path, float); t = unit(np.gradient(path, axis=0)); up = np.array([0, 0, 1.]) if up is None else np.asarray(up, float); V, N, U, Q = [], [], [], []; l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    for i, (p, k) in enumerate(zip(path, t)):
        u = up[i] if up.ndim == 2 else up; a = unit(np.cross(u, k)); b = np.cross(k, a)
        for j in range(sides + 1):
            w = 2 * np.pi * (j + turn) / sides; e = a * np.cos(w) + b * np.sin(w) * flat; V.append(p + e * r); N.append(unit(a * np.cos(w) * flat + b * np.sin(w))); U.append((l[i], j / sides))
    for i in range(len(path) - 1):
        for j in range(sides): c = i * (sides + 1) + j; e = c + sides + 1; Q += [(c, c + 1, e + 1), (c, e + 1, e)]
    V, N, U, Q = np.array(V), np.array(N), np.array(U), np.array(Q)
    if ((np.cross(V[Q[:, 1]] - V[Q[:, 0]], V[Q[:, 2]] - V[Q[:, 0]])) * N[Q].mean(1)).sum() < 0: Q = Q[:, ::-1]
    return V, N, U, Q


def curve(pts, n):
    pts = np.array(pts, float); t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); return np.stack([Curve(t, pts[:, k])(np.linspace(0, t[-1], n)) for k in range(3)], 1)


def laces():
    g, d = front(); idx = np.arange(len(g)); at = lambda t: np.array([np.interp(t, idx, g[:, k]) for k in range(3)]); dr = lambda t: unit(np.array([np.interp(t, idx, d[:, k]) for k in range(3)])); out, holes = [], []
    wide = lambda t: np.interp(t, [0, LAST], [.0185, .0245]); mid_ = lambda y: float(MID(y)); eye = {(i, s): snap(np.array([*at(t)[:2], mid_(at(t)[1]) + s * wide(t)]), dr(t)) + dr(t) * .0012 for i, t in enumerate(ROWS) for s in (-1, 1)}
    for i in range(len(ROWS) - 1):
        for s in (-1, 1):
            a, b = eye[i, s], eye[i + 1, -s]; n = unit(dr(ROWS[i]) + dr(ROWS[i + 1])); up = .0052 + (.0036 if s > 0 else 0); m = (a + b) / 2; top = snap(np.array([m[0], m[1], mid_(m[1])]), n); mid = m + n * max((top - m) @ n + up, .004)
            out.append((curve([a - n * .001, a * .72 + mid * .28 + n * .0018, mid, b * .72 + mid * .28 + n * .0018, b - n * .001], 5), n))
    a, b, n = eye[0, -1], eye[0, 1], dr(ROWS[0]); m = snap(np.array([*at(ROWS[0])[:2], mid_(at(ROWS[0])[1])]), n) + n * .0035; out.append((curve([a, m, b], 5), n))
    t, n = ROWS[-1], dr(ROWS[-1]); k = snap(np.array([*at(t)[:2], mid_(at(t)[1])]), n) + n * .0085; top_ = len(ROWS) - 1; up = np.array([0, 1., 0])
    for s in (-1, 1): out.append((curve([eye[top_, s], (eye[top_, s] + k) / 2 + n * .004, k], 3), n))
    for s in (-1, 1):       # the bow: two loops and two loose ends, hanging heavy
        out.append((curve([k, k + [.010, .004, s * .018], k + [.013, -.010, s * .040], k + [.008, -.030, s * .046], k + [.006, -.026, s * .030], k + [.002, -.004, s * .006]], 8), n)); out.append((curve([k, k + [.009, -.010, s * .009], k + [.007, -.034, s * .017], k + [.002, -.060, s * .021]], 5), n))
    parts = [tube(p, .0037 if len(p) != 8 else .0034, 4, .70, u) for p, u in out]; kn = tube([k - [0, .0055, 0], k, k + [0, .0055, 0]], .0068, 5, .8, n); parts.append(kn)
    hooks = []
    for i in range(4, len(ROWS)):
        for s in (-1, 1): e, n = eye[i, s], dr(ROWS[i]); o = np.array([0, 0, s * 1.]); hooks.append(tube([e - n * .001 - o * .0015, e + n * .0042 + o * .0005, e + n * .0050 + o * .0060], .0036, 4, .42, np.array([0, 1., 0]), turn=.5))
    return parts, hooks, [eye[i, s] for i in range(4) for s in (-1, 1)], g


def split(V, T, U, sharp=48):
    """Hard edges keep their own normals: corners are welded only where the faces meet softly."""
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); ar = np.linalg.norm(fn, axis=1, keepdims=True); fu = fn / np.maximum(ar, 1e-14); at = [[] for _ in V]; c = np.cos(np.radians(sharp)); N = np.zeros((len(T), 3, 3))
    for i, t in enumerate(T):
        for k in t: at[k].append(i)
    for i, t in enumerate(T):
        for j, k in enumerate(t): m = np.array(at[k]); m = m[fu[m] @ fu[i] > c]; N[i, j] = fn[m].sum(0)
    N = unit(N); key = np.concatenate([V[T].reshape(-1, 3), U.reshape(-1, 2), N.reshape(-1, 3)], 1); _, first, inv = np.unique(np.round(key, 5), axis=0, return_index=True, return_inverse=True); return key[first, :3], inv.reshape(-1, 3), key[first, 3:5], key[first, 5:]


STRIP = .962        # below this line of the picture lie the laces
def assemble():
    d = dict(np.load(os.path.join(CACHE, 'boot_low.npz'))); e = d['V'][d['T']]; real = np.linalg.norm(np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]), axis=1) > 1e-9; d['T'], d['U'] = d['T'][real], d['U'][real]      # no crumbs without area
    U = d['U'].copy(); U[..., 1] = 1 - U[..., 1]; U = U * [.996, (STRIP - .008)] + [.002, .002]; v, t, u, n = split(d['V'], d['T'], U); kind = np.zeros(len(v), int); parts, hooks, holes, g = laces()
    vs, ts, us, ns, ks, base = [v], [t], [u], [n], [kind], len(v)
    for k, group in ((1, parts), (2, hooks)):
        for V, N, L, Q in group:
            uu = np.stack([.004 + (L[:, 0] % .24) / .26 if k == 1 else .945 + .05 * L[:, 0] / .012, STRIP + .004 + L[:, 1] * (.996 - STRIP - .004)], 1); vs.append(V); ns.append(N); us.append(uu); ts.append(Q + base); ks.append(np.full(len(V), k)); base += len(V)
    return np.concatenate(vs), np.concatenate(ts), np.concatenate(us), np.concatenate(ns), np.concatenate(ks), np.array(holes), g


# ---- drawing the leather
def along(p, line):
    """Nearest place on a line of points: distance to it and how far along."""
    best, s = np.full(len(p), 9., F), np.zeros(len(p), F); run = 0
    for a, b in zip(line, line[1:]):
        e = b - a; l = np.linalg.norm(e); t = np.clip(((p - a) @ e) / (l * l), 0, 1); d = np.linalg.norm(p - a - t[:, None] * e, axis=1); m = d < best; best[m] = d[m]; s[m] = run + t[m] * l; run += l
    return best, s
def step(d, high, wide=.0007): return high * smooth(-wide, wide, d)
def stitch(d, s, gap=.0036):
    """Thread along a line: d across, s along. Returns height and where the thread is."""
    q = np.abs((s / gap) % 1 - .5); on = (q < .36) * np.clip(1 - (d / .00062) ** 2, 0, 1) ** .5 * smooth(.40, .28, q); return on * .00050 - .00035 * np.exp(-(d / .0011) ** 2), on


def paint(size=2048):
    V, T, U, N, K, holes, g = assemble(); S = Sheet(V, T, U, N, size); s = Sheet(V, T, U, N, size // 2); say('sheets', S.mask.mean().round(3))
    import cv2
    # smooth true shape behind the simple one, at half size
    kind = s.read(K.astype(float)).round()[:, 0]; body = kind == 0; p = s.P[body].copy(); e = 6e-4; f3 = lambda q: upper(q[:, 0], q[:, 1], q[:, 2]); f4 = lambda q: sole(q[:, 0], q[:, 1], q[:, 2]); isS = f4(p) < f3(p)
    fld = lambda q: np.where(isS, f4(q), f3(q)); grad = lambda q: np.stack([fld(q + np.eye(3, dtype=F)[k] * e) - fld(q - np.eye(3, dtype=F)[k] * e) for k in range(3)], 1) / (2 * e)
    G = unit(grad(p)); d = fld(p); ok = (np.abs(d) < .009) & ((G * s.N[body]).sum(1) > .25); p2 = p - G * np.clip(d, -.006, .006)[:, None]; G2 = unit(grad(p2)); G2[~ok] = s.N[body][~ok]; ok2 = (G2 * s.N[body]).sum(1) > .15; G2[~ok2] = s.N[body][~ok2]; NN = s.N.copy(); NN[body] = G2; say('shape read', ok.mean().round(3))
    dirs = np.linspace(0, 1, 3); mv = V.copy(); ao = sky(s.P, NN, mv, T, 130, 800, .10, .0025); say('sky')
    up2 = lambda a: cv2.resize(grow(s.full(a.astype(F)), s.mask, 6), (size, size), interpolation=cv2.INTER_LINEAR); NB = unit(up2(NN)[S.mask].astype(F)); ao = np.clip(up2(ao)[S.mask], 0, 1)
    P = S.P; x, y, z = P.T; kind = S.read(K.astype(float)).round()[:, 0]; az = np.abs(z - MID(y)); n = lambda size, o, seed, k=(1, 1, 1): noise(P * np.array(k, F), size, o, .55, seed); H = np.zeros(len(P), F); thread = np.zeros(len(P), F)
    rub = (sole(x, y, z) < upper(x, y, z)) & (kind == 0); lea = (kind == 0) & ~rub; cx = (BACK(y) + FRONT(y)) / 2; hi = rim(x); fr, sf = along(P * [1, 1, 0], np.array(g) * [1, 1, 0]); fr_ok = (x > cx + .012) & (y > .095) & (fr < .030)
    inside = lea & (shaft(x, y, z) < -.0052) & (y > .15)
    def seam(d, s_, rows=(.0028,), high=.0015, mask=1.):
        nonlocal H, thread
        H += step(d, high) * mask
        for r in rows: a, b = stitch(d - r, s_); H += a * mask; thread = np.maximum(thread, b * mask)
    arc = np.arctan2(z, y - .030) * .052
    cap = x - (.146 + .016 * np.cos(np.clip(z / .062, -1, 1) * 1.5) - .10 * np.clip(.085 - y, 0, .06)); seam(cap, arc, (.0030, .0062), .0017, lea * 1.)
    wf = np.interp(y, [.10, RIM], [.0330, .0405]); face = wf - az; fm = lea * fr_ok; seam(face, sf, (.0030, .0056), .0016, fm * 1.)
    gap = np.interp(y, [.10, RIM], [.0098, .0155]) - az; throat = fm * smooth(-.0008, .0008, gap); H -= .0030 * throat
    heel = -.034 - .32 * (y - .03) - x; heel = np.minimum(heel, .118 - y); seam(heel, y + x * .6, (.0030, .0058), .0015, lea * (y < .16) * 1.)
    quart = .078 - .95 * (y - .03) - x + .006 * np.sin(y * 40); seam(np.where(y < .118, quart, 1.), y * 1.38, (.0028, .0052), .0014, lea * (y < .125) * (x > .0) * 1.)
    strap = .0125 - az; seam(strap, y, (.0026,), .0018, lea * (~inside) * (x < cx) * (y > .118) * (x < -.03) * 1.)
    band = y - (hi - .021); a, b = stitch(band, np.arctan2(z, x - cx) * .066); m = lea * (np.abs(band) < .003) * (~inside); H += (a * 1.4 - .0012 * np.exp(-(band / .0022) ** 2)) * m; thread = np.maximum(thread, b * m)
    ring = np.min(np.linalg.norm(P[:, None] - holes[None], axis=2), 1) if len(P) < 1 else np.full(len(P), 9., F)
    for h in holes: ring = np.minimum(ring, np.linalg.norm(P - h, axis=1))
    metal = lea * smooth(.0066, .0060, ring); H += metal * .0014 * np.sqrt(np.clip(1 - ((ring - .0043) / .0021) ** 2, 0, 1)) - .002 * smooth(.0028, .0022, ring) * lea; hole = smooth(.0029, .0023, ring) * lea
    # leather itself: cracks where it bends, deep scuffs, dents. The fine grain comes from the game's shader
    bend = smooth(.050, .080, x) * (1 - smooth(.140, .160, x)) * smooth(.05, .08, y) + smooth(.09, .11, y) * (1 - smooth(.17, .20, y)); crack = np.clip(1 - np.abs(n(.012, 4, 21, (1.6, 1.6, .55))) * 7, 0, 1) ** 2 * np.clip(bend * .9 + .12, 0, 1)
    H += lea * (-.00060 * crack + .0007 * n(.030, 4, 22) + .0004 * n(.009, 3, 23) * np.clip(bend + .25, 0, 1))
    def scratches(seed, k, thin): q = n(.19, 1, seed, k) * 34 + .10 * n(.02, 2, seed + 2); k_ = np.round(q); f = np.abs(q - k_); one = np.sin(k_ * 12.9898 + seed) * 43758.5453 % 1; return smooth(thin, 0, f) * (one < .20) * (.6 + 2.4 * one) * smooth(.02 + .5 * one, .20 + .5 * one, n(.030, 2, seed + 1) + .12)      # single straight strokes, each with its own length
    sc = np.maximum(scratches(31, (.6, 1.6, 1.1), .055), np.maximum(scratches(41, (1.3, .6, 1.5), .05), scratches(51, (1.5, 1.1, .6), .055))); H -= lea * sc * .00022
    # worn high places: toe, heel, creases, edges
    curv = up2(np.where(body_full(s, body), cavity(s, NN), 0))[S.mask]; edge = np.clip(curv * 1.0, -1, 1); toe = smooth(.150, .200, x) * smooth(.035, .06, y); wear = np.clip(.50 * toe + .35 * smooth(-.075, -.095, x) * smooth(.09, .04, y) + .9 * np.clip(edge, 0, 1) + .5 * sc + .30 * bend * np.clip(n(.02, 3, 61) + .2, 0, 1) + .55 * n(.035, 5, 62) - .05, 0, 1)
    wear = np.maximum(wear, lea * .85 * np.exp(-((cap - .0009) / .0012) ** 2)); bare = lea * toe * smooth(.50, .60, .62 * smooth(.165, .206, x) + .80 * n(.030, 5, 71) + .35 * n(.009, 3, 72) + .10) * smooth(.044, .052, y) * (1 - smooth(.94, 1., y / .1)); H -= .0011 * bare
    rubbed = .47 * smooth(.095, .150, x) * smooth(.030, .055, y) * (1 - smooth(.085, .115, y)) + .44 * smooth(-.060, -.092, x) * smooth(.125, .06, y) + .55 * np.clip(edge, 0, 1) + .26 * bend + .36 * smooth(.012, .0, np.abs(y - hi + .010)) + .14 * smooth(.030, .046, np.abs(z)) * smooth(.12, .07, y); worn = lea * ~inside * (1 - bare) * np.clip(smooth(.56, .92, rubbed + .44 * n(.020, 5, 63) + .34 * n(.0060, 4, 64, (.35, 1.7, 1)) + .06) + .5 * sc * (n(.05, 2, 65) > -.05), 0, 1); half = lea * ~inside * smooth(.34, .80, rubbed + .44 * n(.020, 5, 63) + .06); H -= .00028 * worn      # through the coat, and the greyed rim around it
    low = np.clip(1 - ao, 0, 1); dust = np.clip(.35 * smooth(.075, .030, y) + .9 * low * .5 + .55 * np.clip(NB[:, 1], 0, 1) * .35 + .55 * n(.040, 5, 81) - .18, 0, 1); slag = cells(P, .017, 91); sl = smooth(.20, .02, slag[:, 0] + .07 * n(.004, 2, 92)) * (slag[:, 2] > .86) * (y < .20) * (z > -.2); H += sl * .0010
    c = cells(P + .0030 * np.stack([n(.008, 3, 98), n(.008, 3, 99), n(.008, 3, 100)], 1), .0075, 97); level = y - lift(x) - .0305 - .0060 * n(.030, 4, 93) - .0040 * n(.007, 3, 94); there = smooth(.30, .52, .42 + .85 * n(.022, 4, 117) + .30 * smooth(.0, .45, low)); mud = np.clip(smooth(.0050, -.0015, level) * smooth(.012, .022, y - lift(x)) * there + .7 * lea * smooth(.74, .82, .5 + .80 * n(.010, 4, 112) + .20 * smooth(.075, .035, y)) * smooth(.080, .045, y), 0, 1) * (lea | rub) * ~inside; thick_ = mud * (.4 + .6 * smooth(.0, .5, low)); split_ = smooth(.075, .015, c[:, 1] - c[:, 0]) * smooth(.55, .95, mud) * smooth(.45, .60, .5 + .8 * n(.018, 3, 118)); H += .0009 * thick_ * (1 + .55 * n(.0045, 3, 113)) - .0004 * split_
    # rubber: layers, notches, tread
    lf, ls = along(np.stack([x, z, 0 * x], 1), np.concatenate([np.c_[LINE, 0 * LINE[:, 0]], [[*LINE[0], 0]]])[::4]); side = rub * smooth(.75, .35, np.abs(NB[:, 1])); yy = y - lift(x); H += side * (-.0011 * np.exp(-((yy - .0215) / .0009) ** 2) - .0030 * smooth(.0035, .0025, np.abs((ls % .0165) - .00825)) * smooth(.0175, .0160, yy)); wt = rub * (NB[:, 1] > .6) * (yy > .028); a, b = stitch(lf - .0048, ls, .0062); H += wt * a * 2.0; thread = np.maximum(thread, wt * b)
    # tread: lugs around the edge that go on from the notches of the side, arrows in the middle, a groove between them, heel and front apart
    bot = rub * smooth(-.6, -.85, NB[:, 1]); arch_ = smooth(-.026, -.020, x) * (1 - smooth(.054, .060, x)); across = np.abs((ls % .0165) - .00825); lug = smooth(.0032, .0042, across); channel = smooth(.0024, .0032, np.abs(lf - .0190)); zig = np.abs(((x + np.abs(z - .004) * .75) / .0195) % 1 - .5) * .0195; mid_ = smooth(.0026, .0036, zig) * smooth(.0010, .0018, np.abs(z - .004)); tread = np.where(lf < .0190, lug, mid_) * channel; tread = tread * (1 - arch_) + arch_ * (.55 + .30 * smooth(.0012, .0022, np.abs((x / .0085) % 1 - .5) * .0085)); H += bot * .0042 * (tread - 1); H += rub * (.00012 * n(.004, 3, 95) + .0005 * n(.02, 4, 96))
    # laces: plaited thread
    lace = kind == 1; L = S.read(U)[lace]; a, b = (L[:, 0] - .004) * .26, (L[:, 1] - STRIP) / (1 - STRIP); pl = np.sin((a / .0034 + b * 2) * 2 * np.pi) * np.sin((a / .0034 - b * 2) * 2 * np.pi); H[lace] = .00022 * pl; hook = kind == 2
    # colours, linear
    C = lambda *c: np.array(c, F); mix = lambda a, b, t: a + (b - a) * np.asarray(t, F)[:, None]; col = np.tile(C(.030, .0245, .0215), (len(P), 1)); col *= (1 + .35 * n(.05, 4, 101))[:, None]; col = mix(col, C(.058, .036, .024), np.clip(.35 + n(.07, 4, 102), 0, 1) * .45); col = mix(col, C(.085, .066, .052), half * .42); col = mix(col, C(.120, .074, .046), np.clip(wear * 1.25 - .28, 0, 1) * .30); col = mix(col, C(.128, .078, .049) * (1 + .5 * n(.010, 4, 66) + .45 * n(.0028, 3, 67, (.4, 1.6, 1)))[:, None], worn * .80); col = mix(col, C(.205, .160, .125), sc * .5 * lea); col = mix(col, C(.006, .005, .005), crack * .75)
    rubc = np.tile(C(.034, .032, .030), (len(P), 1)) * (1 + .4 * n(.03, 4, 103))[:, None]; col = np.where(rub[:, None], mix(rubc, C(.075, .068, .060), np.clip(.35 * np.clip(edge, 0, 1) + .5 * n(.02, 4, 104) + .12, 0, 1)), col); col = np.where(inside[:, None], C(.045, .034, .026) * (1 + .3 * n(.004, 2, 105))[:, None], col)
    steel = C(.36, .335, .315) * (1 + .25 * n(.012, 4, 106))[:, None]; steel = mix(steel, C(.16, .070, .030), np.clip(smooth(.10, .42, n(.016, 5, 107)) * .8 + .7 * smooth(.0, 1., low), 0, 1) * .8); col = mix(col, steel, bare); col = mix(col, C(.27, .235, .19), metal); col = mix(col, C(.004, .004, .004), hole)
    col = mix(col, C(.17, .125, .080) * (1 + .4 * n(.003, 2, 108))[:, None], thread * .85); col = mix(col, C(.165, .140, .115) * (1 + .3 * n(.01, 3, 109))[:, None], np.clip(dust, 0, 1) * np.where(rub, .60, .30) * (1 - bare * .7)); col = mix(col, C(.030, .024, .021), sl * .9); packed = bot * smooth(.40, .05, tread) * smooth(.50, .70, .45 + .9 * n(.016, 4, 114)); col = np.where((bot > .5)[:, None], col * (.22 + 1.45 * tread * (1 + .4 * n(.012, 4, 119)))[:, None], col); soil = np.clip(np.maximum(mud, packed), 0, 1); col = mix(col, C(.158, .130, .100) * (1 + .45 * n(.009, 4, 115) + .25 * n(.0022, 2, 116))[:, None] * (1 - .45 * split_)[:, None] * np.where(bot > .5, .62, 1)[:, None], soil * .84)
    col[lace] = mix(np.tile(C(.235, .185, .125), (lace.sum(), 1)), C(.060, .044, .030), np.clip(.40 - pl * .28 + n(.02, 3, 110)[lace] * .8, 0, 1)); col[hook] = C(.22, .19, .155); col = mix(col, C(.004, .0035, .003), throat * .55)
    rough = .50 + .10 * n(.02, 4, 111) + .16 * wear + .10 * crack; rough = np.where(rub, .80, rough); rough = rough * (1 - bare) + bare * (.36 + .25 * np.clip(n(.016, 5, 107), 0, 1)); rough = rough + (.92 - rough) * np.clip(dust, 0, 1) * .75; rough = rough * (1 - metal) + metal * .42; rough[lace] = .88; rough[hook] = .45; rough = np.clip(rough + sl * .2 + .10 * worn, .18, 1); rough = rough + (.96 - rough) * soil; met = np.clip((bare * .85 + metal * (1 - hole)) * (1 - soil), 0, 1); met[hook] = 1
    cavm = np.clip(1 + edge * .5, .35, 1.) * (1 - .45 * throat) * (1 - .8 * hole) * (1 - .35 * crack); occ = np.clip(ao ** 1.15 * cavm, 0, 1); say('painted')
    texture('leather_boots_colour', S.colour(col)); texture('leather_boots_normal', S.normal(S.bend(H, NB))); texture('leather_boots_orm', S.colour(np.stack([occ, rough, met], 1), False)); say('maps')
    return V, T, U, N, K


def body_full(s, body): out = np.zeros(len(s.P), bool); out[body] = True; return out
def cavity(s, N):
    """How much the surface bulges (+) or folds in (-), read from the picture of directions."""
    import cv2
    pos, nor = s.full(s.P), s.full(N.astype(F)); m = s.mask.astype(F); r = 5; k = lambda a: cv2.blur(a, (2 * r + 1, 2 * r + 1)); w = np.maximum(k(m), 1e-3)[..., None]; dp = k(pos * m[..., None]) / w - pos; h = -(dp * nor).sum(-1); return np.clip(h[s.mask] / .0011, -1, 1).astype(F)


def bind(V, N, right=True):
    """From boot space onto the foot of the body in the bind pose, with weights: the boot bends where the foot bends."""
    m = np.array([1, 1, 1 if right else -1]); q = V * FIT['scale'] + FIT['move']; n = unit(N / FIT['scale']); axes = np.stack([FIT['fx'], [0, 1, 0], FIT['fz']]); p = (q @ axes + FIT['ankle'] * [1, 0, 1]) * m; w = np.zeros((len(V), len(BONES)), F); x, y = V[:, 0], V[:, 1]; j = 'R' if right else 'L'
    a = smooth(FIT['toe'] - .040, FIT['toe'] + .024, x) * smooth(.150, .110, y); b = smooth(.085, .215, y) * np.maximum(smooth(.115, .080, x), smooth(.145, .190, y)); w[:, IX['toe' + j]] = a; w[:, IX['shin' + j]] = b * (1 - a); w[:, IX['foot' + j]] = 1 - a - b * (1 - a); return p, (n @ axes) * m, w



def hidden(high=.300):
    """Points of body.npz that the pair covers for good: both feet and the shins up to 5 cm below the end of the shaft."""
    d = load('body'); foot = share(d['w'], 'footR', 'toeR', 'toetipR', 'footL', 'toeL', 'toetipL') > .5; return foot | ((share(d['w'], 'shinR', 'shinL') > .5) & (d['v'][:, 1] < high - .05))


if __name__ == '__main__':
    if 'shape' in sys.argv or not os.path.exists(os.path.join(CACHE, 'boot_low.npz')): V, T, U = low(); np.savez(os.path.join(CACHE, 'boot_low.npz'), V=V, T=T, U=U)
    V, T, U, N, K = paint(int(os.environ.get('SIZE', 2048))) if 'nopaint' not in sys.argv else assemble()[:5]
    pr, nr, wr = bind(V, N, True); pl, nl, wl = bind(V, N, False); tri = np.concatenate([T, T[:, ::-1] + len(V)]); save('part_boots', v=np.concatenate([pr, pl]).astype(F), tri=tri, uv=np.concatenate([U, U]).astype(F), n=np.concatenate([nr, nl]).astype(F), w=np.concatenate([wr, wl]), material='leather_boots', hides=hidden()); say('boots', len(tri), 'triangles')
    sheet([clay(V, T, yaw=y, pitch=p, at=a, tall=t, size=(620, 620), normal=N) for y, p, a, t in ((90, 8, [.06, .13, 0], .42), (35, 18, [.06, .13, 0], .42), (-90, 8, [.06, .13, 0], .42), (10, 30, [.06, .16, 0], .22), (60, 15, [.04, .19, 0], .20), (90, -60, [.06, .13, 0], .42))], REPO + '/shots/b_boot1.jpg', 3)
