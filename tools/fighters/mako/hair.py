"""Mako's strands: short hair on top, beard, brows and lashes as many narrow overlapping cards with drawn hairs.
Every card stands on the skin, follows the way hair grows there and moves with the skin under it: joint weights and face shapes are read at its root.
Everything is planted where the numbers of hairmap.py count from and carried back to where skin.npz has the head now.
The pictures run along the hair: v = 0 at the root, v = 1 at the tip. The shape is in the alpha, the colour stays calm.
python hair.py [plant | paint]"""
import sys, cv2
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
import hairmap
from kit import *

CW, CH = 128, 1024                       # points across a wide tuft, and along every picture
# which part of a picture a card shows: (first, last + 1, how many of that width fit side by side)
FULL, LOOSE, GREYS, EDGE = (0, 4, 8), (4, 5, 8), (6, 8, 8), (20, 24, 32)          # hair on top: tufts, loose hairs, tufts with grey for the temples, narrow strips of single hairs for every edge
MANY, FEW, CHIN = (0, 8, 16), (8, 12, 16), (12, 16, 16)                           # beard and brows: strips with three or four single hairs, with one or two, with rust and grey
Y = ((np.arange(CH) + .5) / CH).astype(F)


# The game's light and colour grading swallow dark browns: hair drawn in the brown one wants to see comes out black. So the pictures are lighter and less red than the hair looks.
# ---- drawing. A tuft lives in a cell of size 1 x 1: roots at the top edge, tips at the bottom. The game cuts the outline at half alpha, so the dark between two hairs
# that stand close in a tuft on top is kept just under the cut: from further away the smaller pictures fill up and the tuft stays full. Beard, brows and edges are single hairs
# with clear gaps instead: every hair stays alone, and from far away the shade painted on the skin (hairmap.under) takes over
rgb = lambda r, g, b: linear(np.array([[r, g, b]]))[0]
DARK, BROWN, GREY, RUST = rgb(46, 35, 29), rgb(84, 64, 50), rgb(128, 118, 108), rgb(116, 72, 48)


def tone(rng, deep, grey=.0, rust=.0, light=1., wild=.25):
    """Colour of one hair: dark brown, one in five a quarter lighter, a few rust or grey."""
    c = (DARK * (1 - deep) * (.75 if wild else 1) + BROWN * deep) * rng.uniform(.82, 1.18) * light * (1.6 if rng.random() < wild else 1); x = rng.random()
    return c * .4 + RUST * rng.uniform(.4, .75) if x < rust else GREY * rng.uniform(.35, .8) if x > 1 - grey else c


def tuft(rng, wide, clumps, per, hair=.15, spread=.62, length=(.6, 1.), start=.10, gather=.85, lean=.06, curve=.05, wave=.012, uneven=0., kinds={}, w=CW):
    """A tuft `wide` mm across: damp clumps of a few hairs that meet in points of different length. Every hair is `hair` mm at the root and nothing at the tip; uneven: how much the clumps differ in brightness."""
    out, mm, slant = [], w / wide, rng.normal(0, lean); at = .5 + ((np.arange(clumps) + rng.uniform(.2, .8, clumps)) / clumps - .5) * (1 - 1.1 * hair * 2 / wide) * .84; depth = rng.permutation(clumps) / max(clumps - 1, 1)
    for c in np.argsort(depth):
        l, own, bow, ph, f, face = rng.uniform(*length), slant + rng.normal(0, lean * .7), rng.normal(0, curve), rng.uniform(0, 6.3), rng.uniform(.6, 1.4), rng.uniform(-.38, .38); half = spread / clumps * rng.uniform(.8, 1.35); own_light = rng.uniform(1 - uneven, 1 + uneven); n = int(rng.integers(per[0], per[1] + 1)); order = rng.permutation(n)
        middle = lambda q, a: at[c] + own * Y ** 1.5 + bow * np.sin(np.pi * Y) + a * (np.sin(q + Y * f * 6.283) - np.sin(q)) * Y ** .7; mid = middle(ph, wave); narrow = 1 - gather * np.clip(Y / l, 0, 1) ** 1.25
        for j in order:
            off = ((j + rng.uniform(.1, .9)) / n * 2 - 1) * half; deep = float(np.clip(.55 * depth[c] + .45 * rng.random(), 0, 1)); y0 = start * rng.random() ** 1.5; y1 = max(l * rng.uniform(.74, 1) * .985, y0 + .2); t = (Y - y0) / (y1 - y0)
            r = np.where((t > 0) & (t < 1), hair * mm * .5 * rng.uniform(.8, 1.2) * np.minimum(1, .35 + t * 8) * (1 - np.clip(t, 0, 1) ** 1.7), 0)
            out.append((np.clip(middle(ph + rng.normal(0, .30), wave * rng.uniform(.6, 1.4)) + off * narrow + rng.normal(0, .010) * np.clip(t, 0, 1) ** 2, .025, .975) * w, r, tone(rng, deep, **kinds) * own_light, deep, mid * w, np.maximum(half * narrow, .02) * w, face))
    return out


def single(rng, wide, n, hair, length=(.60, 1.), start=.12, bend=.09, own=.05, thin=.40, w=64, kinds={}):
    """n hairs on a strip `wide` mm across that keep clear of each other: one common sweep, and for each its own height, length, bend and shade; the light ones are thinner."""
    at, slant, bow, out = .5 + ((np.arange(n) + rng.uniform(.34, .66, n)) / n - .5) * .78, rng.normal(0, bend), rng.normal(0, bend), []
    for j in range(n):
        y0 = start * rng.random(); t = (Y - y0) / ((.985 - start) * rng.uniform(*length)); u = np.clip(t, 0, 1); shade = rng.random()
        x = np.clip(at[j] + (slant + rng.normal(0, own)) * u ** 1.6 + (bow + rng.normal(0, own)) * np.sin(2.8 * u), .05, .95) * w; r = np.where((t > 0) & (t < 1), hair * (1.08 - thin * shade) * w / wide * .5 * rng.uniform(.8, 1.15) * np.minimum(1, .5 + t * 8) * (1 - u ** 3.2), 0)          # full width for most of the length, then a quick point: a hair under one pixel is cut away
        out.append((x, r, tone(rng, shade, wild=0, **kinds), .5 + .5 * shade, x, np.full(CH, w, F), rng.uniform(-.3, .3)))
    return out


def ink(hairs, w=CW, fill=.45, near=5., root=.40, back=DARK * .60, tip=1., full=(.30, .72)):
    """One picture of hairs: colour, tilt, occlusion + roughness, outline."""
    C, T, R, A = np.tile(back.astype(F), (CH, w, 1)), np.tile(np.array([0, 0, 1], F), (CH, w, 1)), np.tile(np.array([.40, .72, 0], F), (CH, w, 1)), np.zeros((CH, w), F); shade = (1 - .67 * (1 - root) * (1 - smooth(0, .30, Y))) * (1 + (tip - 1) * smooth(.25, .95, Y)); shade = shade[:, None, None]; open_ = (root + (1 - root) * smooth(0, .38, Y))[:, None]
    for x, r, c, deep, mid, half, face in hairs:
        i = np.nonzero(r > .03)[0]
        if not len(i): continue
        o = np.arange(-int(np.ceil(r.max())) - 1, int(np.ceil(r.max())) + 2); q = np.floor(x[i]).astype(int)[:, None] + o; d = q + .5 - x[i][:, None]; rr = r[i][:, None]; a = np.clip(rr + .5 - np.abs(d), 0, 1) * np.minimum(1, 2 * rr) * ((q >= 0) & (q < w)); q = np.clip(q, 0, w - 1); I = np.broadcast_to(i[:, None], q.shape); k = a[..., None].astype(F)
        nx = face + .50 * np.clip((q + .5 - mid[i][:, None]) / half[i][:, None], -1, 1) + .35 * np.clip(d / np.maximum(rr, .5), -1, 1); e = np.stack([nx, np.broadcast_to(.10 * (Y[i][:, None] - .3), nx.shape), np.full(nx.shape, .85)], -1)
        for img, z in ((C, c * shade[i]), (T, e), (R, np.stack(np.broadcast_arrays(open_[i] * (.55 + .45 * deep), .56 + .16 * (1 - deep), 0.), -1))): img[I, q] = img[I, q] * (1 - k) + z * k
        A[I, q] = np.maximum(A[I, q], a)
    soft = cv2.GaussianBlur(A, (0, 0), sigmaX=near, sigmaY=near * 2.5, borderType=cv2.BORDER_CONSTANT); return C, T, R, np.maximum(A, np.clip(1.5 * soft, 0, fill) * (1 - smooth(*full, Y))[:, None])          # filled at the roots, open towards the tips


def finish(name, sheet):
    c, t, r, a = (np.concatenate(x, 1) for x in zip(*sheet)); c = np.clip(np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055), 0, 1); to = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)
    texture(name + '_colour', to(np.dstack([c, a]))); texture(name + '_normal', to(unit(t) * .5 + .5)); texture(name + '_orm', to(r)); m = a > .5; say(name, 'mean colour', (c[m].mean(0) * 255).round().astype(int), 'light hairs', (np.percentile(c[m], 90, axis=0) * 255).round().astype(int)); far = cv2.resize(a, None, fx=1 / 8, fy=1 / 8, interpolation=cv2.INTER_AREA); say(name, a.shape[1], 'x', a.shape[0], 'alpha', a.mean(0).reshape(8, -1).mean(1).round(2), 'far over the cut', (far > .5).mean(0).reshape(8, -1).mean(1).round(2))


def pictures():
    def sheet(name, seed, shine, tiles):          # shine: strength of the highlights (the light that falls on a hair from a lamp does not depend on it); tiles: how many, width in points, the drawing, and how it is filled
        out = []
        for count, w, draw, how in tiles:
            for _ in range(count): q = ink(draw(np.random.default_rng(seed + len(out)), w), w, **how); q[2][..., 0] *= shine; out.append(q)
        finish(name, out)
    alone = dict(fill=0., root=.75, back=(DARK + BROWN) * .5); grey = lambda g, r_, l=1.: dict(grey=g, rust=r_, light=l); lock = lambda k: lambda r, w: tuft(r, 8., 6, (9, 14), .15, length=(.50, 1.), lean=.08, uneven=.42, kinds=k)
    locks = dict(root=.30, back=DARK * .75, tip=1.5); lines = dict(alone, tip=1.4)
    sheet('hair_top', 100, .54, [(4, 128, lock(grey(.008, .03, 1.7)), locks), (1, 128, lambda r, w: single(r, 8., 7, .30, bend=.10, own=.06, start=.2, w=w, kinds=grey(.02, .03, 1.95)), lines), (4, 32, lambda r, w: single(r, 2.2, int(r.integers(3, 5)), .25, bend=.08, start=.2, w=w, kinds=grey(.02, .02, 1.7)), lines), (2, 128, lock(grey(.10, .02, 1.7)), locks)])
    hairs = lambda many, hair, wide, k, **o: lambda r, w: single(r, wide, int(r.integers(*many)), hair, w=w, kinds=k, **o)
    sheet('hair_beard', 300, .42, [(8, 64, hairs((4, 6), .29, 2.3, grey(.002, .14, 2.1), length=(.66, 1.)), dict(alone, tip=.72)), (4, 64, hairs((1, 4), .27, 2.3, grey(.0, .10, 2.1)), dict(alone, tip=.80)), (4, 64, hairs((4, 6), .29, 2.3, grey(.03, .28, 2.1), length=(.66, 1.)), dict(alone, tip=.72))])
    sheet('hair_brow', 500, .26, [(8, 64, hairs((4, 6), .22, 2.0, grey(.0, .04, 1.15), bend=.07, length=(.66, 1.)), alone), (4, 64, hairs((2, 4), .20, 2.0, grey(.0, .04, 1.15), bend=.10), alone), (4, 64, hairs((3, 5), .22, 2.0, grey(.0, .04, 1.15), bend=.09), alone)])
    out = []                                  # lashes: left half for the upper lid, right half for the lower one, 13 mm of lid each; a strip runs over it three times, there and back
    for lower in (False, True): r = np.random.default_rng(700 + lower); out.append(ink(tuft(r, wide=13., clumps=8 if lower else 21, per=(1, 2), hair=.11 if lower else .13, spread=.60, length=(.45, 1.) if lower else (.60, 1.), start=.02, gather=.80, lean=.012, curve=.010, wave=.0, kinds=dict(light=.5), w=512), w=512, near=6., full=(.08, .30)))
    finish('hair_lash', out)


# ---- planting
age = lambda name: os.path.getmtime(os.path.join(CACHE, name + '.npz'))
def put(sk, name, **k):
    """Saves a part, but never one that was planted on an older head."""
    assert age('skin') == sk.age, 'the skin has changed while the hair was planted: run hair.py again'; save('part_' + name, **k)


class Skin:
    """His head, brought onto the reference head."""
    def __init__(s):
        s.age = age('skin'); k = load('skin'); R, z, _ = hairmap.frame(); hd = k['head']; s.tri = k['tri'][hd[k['tri']].all(1)]; n = normals(k['v'], k['tri']); s.v, s.uv, s.w, s.M, s.names = hairmap.home(k['v']), k['uv'], k['w'], (z * k['morph'] @ R.T).astype(F), k['morph_name']
        if 'same' in k: n = unit(np.stack([np.bincount(k['same'], n[:, j]) for j in range(3)], 1))[k['same']]           # one normal on both sides of a cut in the picture
        s.n = n @ R.T; a, b, c = (s.v[s.tri[:, i]] for i in range(3)); s.area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2; s.tree = cKDTree(s.v[hd]); s.head = np.nonzero(hd)[0]; assert len(s.names) == 10, 'the skin has ten face shapes'
    def scatter(s, density, spacing, seed, box, thin=(.10, .55)):
        """Even but irregular places where density says so. spacing(places, layout, density): metres between neighbours."""
        rng = np.random.default_rng(seed); mid = s.v[s.tri].mean(1); p = s.area * ((mid > box[0]) & (mid < box[1])).all(1); n = int(p.sum() / .0008 ** 2); t = rng.choice(len(p), n, p=p / p.sum()); r1, r2 = np.sqrt(rng.random(n)), rng.random(n); b = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1).astype(F)
        P, U = (s.v[s.tri[t]] * b[..., None]).sum(1), (s.uv[s.tri[t]] * b[..., None]).sum(1); d = density(P, U); keep = d > rng.uniform(*thin, n); P, U, t, b, d = P[keep], U[keep], t[keep], b[keep], d[keep]; r = np.broadcast_to(spacing(P, U, d), len(P)); near = cKDTree(P).query_ball_point(P, r); alive = np.ones(len(P), bool); taken = []
        for i in range(len(P)):
            if alive[i]: taken.append(i); alive[near[i]] = False
        i = np.array(taken); return dict(P=P[i], uv=U[i], t=t[i], b=b[i], d=d[i], n=unit((s.n[s.tri[t[i]]] * b[i][..., None]).sum(1)), w=(s.w[s.tri[t[i]]] * b[i][..., None]).sum(1))
    def layout(s, P): return s.uv[s.head[s.tree.query(P)[1]]]


def cards(r, flow, L, W, lift, drop, turn, roll, cell, seed, rows=2, soft=.93, sink=.0008):
    """One card per root. flow: way of growth, L/W: length and width, lift/drop: angle over the skin at root and tip, turn: how far it bends sideways, roll: tilt around its own length, cell: (u, v of the roots, w, h to the tips)."""
    rng = np.random.default_rng(seed); n = r['n']; f = unit(flow - n * (flow * n).sum(1, keepdims=True)); s = np.cross(n, f); at = r['P'] - n * sink; k = len(at); V, N, UV = np.empty((k, rows, 2, 3)), np.empty((k, rows, 2, 3)), np.empty((k, rows, 2, 2)); steps = 6 * (rows - 1); flip = rng.random(k) < .5
    x0, x1 = np.where(flip, cell[:, 0] + cell[:, 2], cell[:, 0]), np.where(flip, cell[:, 0], cell[:, 0] + cell[:, 2])
    for i in range(steps + 1):
        t = i / steps; a, y = lift + (drop - lift) * t, turn * t; g = f * np.cos(y)[:, None] + s * np.sin(y)[:, None]; go = g * np.cos(a)[:, None] + n * np.sin(a)[:, None]
        if i % 6 == 0:
            j = i // 6; side = np.cross(n, g); up = np.cross(go, side); e = side * np.cos(roll)[:, None] + up * np.sin(roll)[:, None]; w = W[:, None] * .5; V[:, j, 0], V[:, j, 1] = at - e * w, at + e * w; lean = unit(n * soft + up * (1 - soft) * .8 + go * .10 * (t - .4)); N[:, j, 0], N[:, j, 1] = unit(lean - e * .12), unit(lean + e * .12)
            for q, x in ((0, x0), (1, x1)): UV[:, j, q] = np.stack([x, cell[:, 1] + cell[:, 3] * t], 1)
        at = at + go * (L / steps)[:, None]
    q = np.array([[2 * i, 2 * i + 3, 2 * i + 1, 2 * i, 2 * i + 2, 2 * i + 3] for i in range(rows - 1)]).ravel()          # the front looks away from the skin: the game turns the light around on the back of a card
    return V.reshape(-1, 3), N.reshape(-1, 3), UV.reshape(-1, 2), (np.arange(k)[:, None] * rows * 2 + q).reshape(-1, 3), np.repeat(np.arange(k), rows * 2)


def follow(sk, r, V, card):
    """Face shapes for the cards: each one is carried along by the piece of skin it stands on, place and turn."""
    T, b, P, out = sk.tri[r['t']], r['b'], r['P'], []
    def frame(v): a, q, c = (v[T[:, i]] for i in range(3)); x = unit(q - a); n = unit(np.cross(q - a, c - a)); return np.stack([x, np.cross(n, x), n], 2)
    A = frame(sk.v)
    for m in sk.M:
        d = (m[T] * b[..., None]).sum(1); R = np.einsum('nij,nkj->nik', frame(sk.v + m), A) * .8 + np.eye(3) * .2; dv = np.einsum('nij,nj->ni', R[card], V - P[card]) + (P + d)[card] - V; dv[np.linalg.norm(d, axis=1)[card] < 2e-5] = 0; out.append(dv)
    return np.stack(out)


def keep(name, material, sk, layers, shapes=True):
    V, n_, UV, T, W, M = [], [], [], [], [], []; count = 0; R, z, _ = hairmap.frame()
    for r, (v, n, uv, tri, card) in layers:
        V.append(hairmap.back(v)); n_.append(n @ R); UV.append(uv); T.append(tri + count); W.append(r['w'][card]); count += len(v)
        if shapes: M.append(follow(sk, r, v, card) @ R / z)
    d = dict(v=np.concatenate(V), n=np.concatenate(n_), uv=np.concatenate(UV), tri=np.concatenate(T), w=np.concatenate(W), material=material)
    if shapes: d.update(morph=np.concatenate(M, 1), morph_name=sk.names)
    put(sk, name, **d); say(name, len(d['tri']), 'triangles in', [len(r['P']) for r, _ in layers], 'cards'); return len(d['tri'])


def cell(rng, k, which): return np.stack([rng.integers(which[0], which[1], k) / which[2], np.zeros(k), np.full(k, 1 / which[2]), np.ones(k)], 1)
def some(r, m): return {k: a[m] for k, a in r.items()}


def head(sk):
    """Short hair on top: damp locks that lie forward and a little to his left, each at its own height, single hairs across them, and at every edge fine short hairs before the locks begin."""
    box = ([-.1, 1.82, -.12], [.2, 2., .12]); layers = []; way = lambda r, rng, mess: hairmap.way(r['P'], r['uv'], r['n']) + rng.normal(0, mess, r['P'].shape); top = lambda P, U: hairmap.top(P, U, True)
    near = lambda P: smooth(1.862, 1.874, P[:, 1] + .010 * smooth(.02, .10, P[:, 0]))          # 0 where the hair is short above the clipped sides
    size = lambda P: (.40 + .60 * smooth(1.856, 1.886, P[:, 1])) * (.74 + .26 * smooth(-.02, .06, P[:, 0]))       # short where the clipped sides begin, longest in front
    inner = lambda P, U: near(P) * np.minimum(top(P, U), top(P + np.stack([.0060 * smooth(.05, .10, P[:, 0]), -.0040 * smooth(.05, .10, P[:, 0]), .0045 * np.sign(P[:, 2]) * smooth(.02, .05, np.abs(P[:, 2])) * smooth(.05, .10, P[:, 0])], 1), U))          # the locks start behind the hairline
    for seed, gap, mess, long, wide, up, rows in ((1, .0052, .13, .0245, .0094, 11, 2), (2, .0075, .18, .0300, .0082, 22, 3), (4, .0112, .40, .0320, .0074, 33, 3)):          # the painted skin fills the ground, so most cards stand up and make volume
        rng = np.random.default_rng(seed); r = sk.scatter(inner, lambda P, U, d: gap * (1 - .20 * smooth(.10, .15, P[:, 0])), seed, box, (.72, .97)); P = r['P']; k = len(P); s = size(P); temple = (np.abs(P[:, 2]) > .052) & (P[:, 0] > .05) & (P[:, 1] < 1.885) & (rng.random(k) < .7); high, turn = noise(P, .017, 2, .5, 77), noise(P, .021, 2, .5, 78)          # neighbours rise and turn together: that makes locks
        c = cell(rng, k, FULL); c[temple] = cell(rng, temple.sum(), GREYS); loose = (seed == 4) & (rng.random(k) < .60); c[loose] = cell(rng, loose.sum(), LOOSE); f = way(r, rng, mess); f = f + np.cross(r['n'], unit(f)) * (.75 * turn)[:, None]
        L = long * s * rng.uniform(.62, 1.30, k) * (1 + .22 * high); lift = np.radians(up + 14 * smooth(.06, .13, P[:, 0]) + 10 * high + rng.normal(0, 6, k)).clip(.04, .95) * (.5 + .5 * s)
        layers.append((r, cards(r, f, L, wide * (.40 + .60 * s) * rng.uniform(.75, 1.25, k), lift, lift * (.45 if seed == 4 else .15) - np.radians(6 if seed > 1 else 0), rng.normal(0, .20, k), rng.normal(0, .30 if seed == 1 else .45, k), c, seed, rows=rows, soft=.60)))
    border = lambda P, U: smooth(.04, .45, top(P, U)) * smooth(1., .85, inner(P, U)); rng = np.random.default_rng(5); r = sk.scatter(border, lambda P, U, d: .0034 - .0007 * (1 - near(P)), 5, box, (.10, .95)); k = len(r['P']); s = size(r['P'])          # every edge ends in single hairs
    layers.append((r, cards(r, way(r, rng, .26), .0205 * s * rng.uniform(.50, 1.15, k), .0023 * rng.uniform(.8, 1.25, k), np.radians(17 + 10 * s + rng.normal(0, 6, k)), np.zeros(k), rng.normal(0, .25, k), rng.normal(0, .3, k), cell(rng, k, EDGE), 5, sink=.0005)))
    return keep('hair', 'hair_top', sk, layers, shapes=False)


def beard(sk):
    box = ([.03, 1.60, -.12], [.2, 1.83, .12]); layers = []; full = lambda P, U: hairmap.beard(P, U, True)
    def zone(U): u, v = hairmap._half(U), U[:, 1]; return hairmap.lip_hair(U), smooth(.285, .330, v), smooth(.13, .20, u) * smooth(.320, .350, v), smooth(.41, .385, v)          # moustache, jaw and below, chin, throat (1 = still beard)
    for seed, wide_, close, up in ((11, .0035, .00228, 0), (12, .0078, .00470, 7)):
        def gap(P, U, d): mo, jaw, chin, _ = zone(U); return np.where(mo, close * .92, wide_ + (close - wide_) * jaw) * (1 + .55 * smooth(.85, .15, d))
        rng = np.random.default_rng(seed); r = sk.scatter(full, gap, seed, box, (.04, .80)); k = len(r['P']); mo, jaw, chin, throat = zone(r['uv']); thick = smooth(.15, .85, r['d'])
        f = hairmap.way(r['P'], r['uv'], r['n']) + rng.normal(0, .24, r['P'].shape); L = np.where(mo, .0088, .0078 + .0018 * jaw + .0024 * chin) * (.55 + .45 * thick) * (.6 + .4 * throat) * rng.uniform(.70, 1.25, k)
        cut = hairmap.scar(sk.layout(r['P'] + unit(f) * L[:, None])) < .0042; L = np.where(cut, L * .5, L); c = cell(rng, k, MANY); m = (chin > .3) & (rng.random(k) < .55); c[m] = cell(rng, m.sum(), CHIN); m = thick < rng.uniform(.1, 1., k); c[m] = cell(rng, m.sum(), FEW)
        lift = np.radians(np.where(mo, 19, 16 + 5 * jaw + 6 * chin) + up + rng.normal(0, 4, k)); layers.append((r, cards(r, f, L, .0023 * rng.uniform(.85, 1.2, k), lift, lift * .3 - np.radians(6), rng.normal(0, .25, k), rng.normal(0, .28, k), c, seed, sink=.0004)))
    rng = np.random.default_rng(13); rim = lambda P, U: full(P, U) * smooth(.330, .345, U[:, 1]) * smooth(.100, .125, hairmap._half(U)); r = sk.scatter(rim, lambda P, U, d: .0142, 13, box, (.45, .80)); k = len(r['P']); say('long hairs', k)          # single longer hairs that leave the outline at chin and jaw
    layers.append((r, cards(r, hairmap.way(r['P'], r['uv'], r['n']) + rng.normal(0, .35, r['P'].shape), .0165 * rng.uniform(.8, 1.15, k), .0021 * rng.uniform(.9, 1.2, k), np.radians(40 + rng.normal(0, 8, k)), np.radians(8 + rng.normal(0, 10, k)), rng.normal(0, .45, k), rng.normal(0, .4, k), cell(rng, k, FEW), 13, rows=3, sink=.0004)))
    return keep('beard', 'hair_beard', sk, layers)


def brow(sk):
    box = ([.08, 1.78, -.09], [.22, 1.84, .09]); layers = []; B = hairmap.BROW
    for seed, gap in ((21, .00138), (22, .00190)):
        rng = np.random.default_rng(seed); r = sk.scatter(lambda P, U: hairmap.brow(P, U, True), lambda P, U, d: gap, seed, box, (.06, .75)); k = len(r['P']); u, v = hairmap._half(r['uv']), r['uv'][:, 1]; L = (.0086 + .0018 * smooth(.215, .16, u) - .0022 * smooth(.14, .12, u)) * rng.uniform(.75, 1.15, k)
        c, w, lean = hairmap.SCAR_BROW; room = (u - c - (v - .0925) * lean - w * .55) * .62; L = np.where((r['uv'][:, 0] < .25) & (room > 0), np.minimum(L, room), L); ok = L > .0024; r, u, v, L = some(r, ok), u[ok], v[ok], L[ok]; k = len(L)      # no hair falls into the scar
        inner = smooth(.175, .228, u); f = hairmap.brow_way(r['uv'], np.sign(r['P'][:, 2]))[0] + rng.normal(0, .17, (k, 3)); lift = np.radians(17 + 10 * inner + rng.normal(0, 6, k))
        q = cell(rng, k, MANY); m = r['d'] < rng.uniform(.35, 1., k); q[m] = cell(rng, m.sum(), FEW); layers.append((r, cards(r, f, L, .0020 * rng.uniform(.8, 1.2, k), lift, lift * .1 - np.radians(4), rng.normal(0, .22, k), rng.normal(0, .25, k), q, seed, sink=.0004)))
    return keep('brow', 'hair_brow', sk, layers)


def lash(sk):
    """The scan's lash strips (19 x 6 points, three layers a lid), cut to a man's length and thinned: v runs from the lid to the tips."""
    d = load('part_lash')
    if len(d['tri']) == 2160: save('lash_scan', **d)              # head.py writes the raw strips; what stands there otherwise is already mine
    assert age('lash_scan') > sk.age - 5, 'the lash strips are older than the skin: run head.py first'; d = load('lash_scan'); e = load('part_eyes')['v']; balls = {k: (e[(e[:, 2] > 0) == k].min(0) + e[(e[:, 2] > 0) == k].max(0)) / 2 for k in (True, False)}; uv, t = d['uv'], d['tri']; i, j = t[:, [0, 1]].ravel(), t[:, [1, 2]].ravel(); isl = connected_components(coo_matrix((np.ones(len(i)), (i, j)), (len(uv),) * 2), directed=False)[1]; out = {k: [] for k in ('v', 'w', 'm', 'uv', 'tri')}; count = 0; eye = {}
    for i in range(isl.max() + 1):
        k = np.nonzero(isl == i)[0]; g = k[np.lexsort((uv[k, 0].round(3), uv[k, 1].round(3)))].reshape(6, 19); lower = uv[k, 1].mean() > .5; key = (d['v'][k, 2].mean() > 0, lower); layer = eye[key] = eye.get(key, -1) + 1
        if layer > (0 if lower else 2): continue
        long = (.50 if lower else .70) * (1 - .12 * layer); row = np.array([0, .45, 1]); s = row * long * 5; a = np.minimum(s.astype(int), 4); f = (s - a)[:, None, None]; mix = lambda x: (x[..., g[a], :] * (1 - f) + x[..., g[a + 1], :] * f)
        v, w, m = mix(d['v']), mix(d['w']), mix(d['morph']); at = v[0]; away = at - balls[bool(key[0])]; away[:, 1] *= .3; away = unit(away); reach = np.linalg.norm(v[2] - at, axis=1, keepdims=True); own = unit(v[2] - at); up = np.array([0, -.70 if lower else .55 + .12 * layer, 0])
        first, last = unit(own * .45 + away - up * (0 if lower else .45)), unit(away + up); v = np.stack([at, at + first * reach * row[1], at + first * reach * row[1] + last * reach * (1 - row[1])]); say('lashes reach', round(float(np.median(reach)) * 1e3, 1), 'mm') if layer == 0 else 0; m = m[:, :1] + (m - m[:, :1]) * .7          # forward off the eye, then a little up (or down), never back into the lid
        x = np.abs((np.arange(19) / 6 + 1) % 2 - 1) * .43 + .035 * layer; x = .5 - x if (layer + key[0]) % 2 else x; q = (np.arange(2)[:, None] * 19 + np.arange(18)).ravel()[:, None] + count
        out['v'].append(v.reshape(-1, 3)); out['w'].append(w.reshape(-1, w.shape[-1])); out['m'].append(m.reshape(10, -1, 3)); out['uv'].append(np.stack(np.broadcast_arrays(x[None] + .5 * lower, row[:, None]), -1).reshape(-1, 2)); out['tri'].append(np.concatenate([q + [0, 1, 20], q + [0, 20, 19]])); count += 57
    v, tri = np.concatenate(out['v']), np.concatenate(out['tri']); n = normals(v, tri); put(sk, 'lash', v=v, tri=tri, uv=np.concatenate(out['uv']).astype(F), n=n, w=np.concatenate(out['w']), material='hair_lash', morph=np.concatenate(out['m'], 1), morph_name=d['morph_name']); say('lash', len(tri), 'triangles'); return len(tri)


if __name__ == '__main__':
    if 'plant' not in sys.argv: pictures()
    if 'paint' not in sys.argv: k = Skin(); n = head(k) + beard(k) + brow(k) + lash(k); say('together', n, 'triangles'); assert n < 14500, 'hair, beard, brows and lashes may use 14500 triangles'
