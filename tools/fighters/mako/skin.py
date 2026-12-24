"""Step 3. The skin. Sculpts over the pack's own muscles what a mesh cannot hold (veins, tendons, creases, nails, pores, scars) as height over the surface, turns it
into normal maps, and paints the colour, the shine and the mask. Two pictures: the body in the pack's layout, the head in its own. MAKO_SIZE=2048 makes a quick draft."""
import sys
import cv2
import numba as nb
from scipy.ndimage import gaussian_filter, map_coordinates
from kit import *
from head import cut

SIZE_ = int(os.environ.get('MAKO_SIZE', 4096)); BONES, IX = joints(); FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')


@nb.njit(parallel=True, fastmath=True, cache=True)
def _lines(P, a, b, wa, wb, start, reach):
    """Nearest of many short lines (in groups that belong together), only as far as `reach`. Gives distance over width, and how far along the group."""
    n = len(P); best = np.full(n, 9., np.float32); along = np.zeros(n, np.float32); groups = len(start) - 1
    lo = np.empty((groups, 3)); hi = np.empty((groups, 3))
    for g in range(groups):
        for k in range(3): lo[g, k] = min(a[start[g]:start[g + 1], k].min(), b[start[g]:start[g + 1], k].min()) - reach; hi[g, k] = max(a[start[g]:start[g + 1], k].max(), b[start[g]:start[g + 1], k].max()) + reach
    for i in nb.prange(n):
        x, y, z = P[i, 0], P[i, 1], P[i, 2]
        for g in range(groups):
            if x < lo[g, 0] or y < lo[g, 1] or z < lo[g, 2] or x > hi[g, 0] or y > hi[g, 1] or z > hi[g, 2]: continue
            m = start[g + 1] - start[g]
            for s in range(start[g], start[g + 1]):
                ex, ey, ez = b[s, 0] - a[s, 0], b[s, 1] - a[s, 1], b[s, 2] - a[s, 2]; px, py, pz = x - a[s, 0], y - a[s, 1], z - a[s, 2]; l = ex * ex + ey * ey + ez * ez + 1e-14
                t = min(1., max(0., (px * ex + py * ey + pz * ez) / l)); dx, dy, dz = px - ex * t, py - ey * t, pz - ez * t; d = np.sqrt(dx * dx + dy * dy + dz * dz) / (wa[s] + (wb[s] - wa[s]) * t)
                if d < best[i]: best[i] = d; along[i] = (s - start[g] + t) / m
    return best, along


class Lines:
    """A bundle of soft lines on the skin. Each: points in space and widths (metres)."""
    def __init__(s): s.a, s.b, s.wa, s.wb, s.start = [], [], [], [], [0]
    def add(s, pts, width, fine=.004):
        pts = np.asarray(pts, float); width = np.broadcast_to(np.asarray(width, float), len(pts)) if np.ndim(width) else np.full(len(pts), float(width))
        if len(pts) > 2: from scipy.interpolate import CubicSpline; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1) + 1e-6)]; t = np.linspace(0, l[-1], max(3, int(l[-1] / fine))); width = np.interp(t, l, width); pts = CubicSpline(l, pts)(t)
        s.a.append(pts[:-1]); s.b.append(pts[1:]); s.wa.append(width[:-1]); s.wb.append(width[1:]); s.start.append(s.start[-1] + len(pts) - 1)
    def near(s, P, reach):
        if not s.a: return np.full(len(P), 9., F), np.zeros(len(P), F)
        return _lines(np.ascontiguousarray(P, F), np.concatenate(s.a), np.concatenate(s.b), np.concatenate(s.wa), np.concatenate(s.wb), np.array(s.start), reach)


class Him:
    """The finished mesh with ways to find places on it: from the front, the back, the side, around a limb, or in the layout of the face."""
    def __init__(s):
        d = load('skin'); s.d = d; s.v, s.tri, s.uv, s.w, s.same = d['v'], d['tri'], d['uv'], d['w'], d['same']; _, one = np.unique(s.same, return_index=True); s.one = one; s.n = normals(s.v[one], s.same[s.tri])[s.same]
        body = load('body'); s.P, s.R = body['P'], body['R']; s.S = 700; torso = share(s.w, 'root', 'waist', 'chest', 'neck', 'head') > .5; s.t_ = s.tri[torso[s.tri].all(1)]; s.maps = {}
        _, ids, bu, bv = raster(s.uv[:, 0] * 1024, s.uv[:, 1] * 1024, np.zeros(len(s.uv)), s.tri, 1024, 1024); m = ids >= 0; from scipy.ndimage import distance_transform_edt; i = distance_transform_edt(~m, return_distances=False, return_indices=True); g = np.zeros((1024, 1024, 3)); g[m] = pick(s.v, s.tri, ids, bu, bv, m); s.layout = g[tuple(i)]
    def lay(s, u, v):         # a place on the skin from its place in the picture
        u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float)); at = [v.ravel() * 1024 - .5, u.ravel() * 1024 - .5]; return np.stack([map_coordinates(s.layout[..., k], at, order=1) for k in range(3)], -1).reshape(u.shape + (3,))
    def _map(s, name, a, b, c, tri):          # a, b: picture axes, c: toward the eye
        if name not in s.maps: q = s.v; z, *_ = raster((q @ a + .6) * s.S, (q @ b) * s.S * .5 + 0, -(q @ c), tri, int(1.2 * s.S), int(1.05 * s.S)); s.maps[name] = (np.where(np.isfinite(z), -z, np.nan), a, b, c)
        return s.maps[name]
    def on(s, side, across, up):
        """side: front, back, right, left. across: z for front and back, x for the sides. up: height."""
        c = {'front': [1., 0, 0], 'back': [-1., 0, 0], 'right': [0, 0, 1.], 'left': [0, 0, -1.]}[side]; a = np.array([0, 0, 1.]) if side in ('front', 'back') else np.array([1., 0, 0]); z, a, b, c = s._map(side, a, np.array([0, 1., 0]), np.array(c), s.t_)
        across, up = np.broadcast_arrays(np.asarray(across, float), np.asarray(up, float)); x, y = np.clip(((across + .6) * s.S).astype(int), 0, z.shape[1] - 1), np.clip((up * s.S * .5).astype(int), 0, z.shape[0] - 1); return across[..., None] * a + up[..., None] * b + np.nan_to_num(z[y, x])[..., None] * c
    def limb(s, bone, along, angle):
        """Around a limb: along 0..1 from joint to joint, angle in degrees: 0 front of the bone, 90 its z side."""
        i = IX[bone]; kid = {'armR': 'foreR', 'armL': 'foreL', 'foreR': 'handR', 'foreL': 'handL', 'handR': 'middle1R', 'handL': 'middle1L'}[bone]; o, R = s.P[i], s.R[i]; L = np.linalg.norm(s.P[IX[kid]] - o)
        if bone not in s.maps:
            q = (s.v - o) @ R; th, r = np.arctan2(q[:, 2], q[:, 0]), np.hypot(q[:, 0], q[:, 2]); near = (s.w[:, [i, IX[kid], BONES[i]['parent'] if isinstance(BONES[i]['parent'], int) else IX[BONES[i]['parent']]]].sum(1) > .5) & (r < .13); t = s.tri[near[s.tri].all(1)]; T = th[t]; T = T[:, :1] + (T - T[:, :1] + np.pi) % (2 * np.pi) - np.pi; px = np.concatenate([(T / (2 * np.pi) + .5 + k) * 360 for k in (-1, 0, 1)]).ravel(); py = np.tile((-q[:, 1][t] / L + .2) * 200, (3, 1)).ravel(); z, *_ = raster(px, py, np.tile(-r[t], (3, 1)).ravel(), np.arange(len(px)).reshape(-1, 3), 360, 280); s.maps[bone] = np.where(np.isfinite(z), -z, .05)
        along, angle = np.broadcast_arrays(np.asarray(along, float), np.asarray(angle, float)); m = s.maps[bone]; r = m[np.clip(((along + .2) * 200).astype(int), 0, 279), ((angle + 180) % 360).astype(int) % 360]; a = np.radians(angle); return o + np.stack([np.cos(a) * r, -along * L, np.sin(a) * r], -1) @ R.T


def veins(him, seed=3):
    """Paths a vein would take: the cheapest way over the skin between two places, on ground made uneven by noise."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import dijkstra; from scipy.spatial import cKDTree
    v = him.v[him.one]; t = him.same[him.tri]; e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); mid = v[e].mean(1); m = (v[t].mean(1)); base = len(v)
    # a finer net: middles of edges are places too
    E = {}; a, b = e[:, 0], e[:, 1]; k = np.arange(len(e)) + base; key = {(x, y): i for i, (x, y) in enumerate(map(tuple, e))}; te = np.array([[key[tuple(sorted((x[i], x[(i + 1) % 3])))] for i in range(3)] for x in t]) + base; pts = np.concatenate([v, mid]); links = np.concatenate([np.stack([a, k], 1), np.stack([b, k], 1), te[:, [0, 1]], te[:, [1, 2]], te[:, [2, 0]], np.stack([t[:, 2], te[:, 0]], 1), np.stack([t[:, 0], te[:, 1]], 1), np.stack([t[:, 1], te[:, 2]], 1)])
    out = Lines(); tree = cKDTree(pts); rng = np.random.default_rng(seed)
    def run(places, width, wob=1.0, s=0):
        c = np.linalg.norm(pts[links[:, 0]] - pts[links[:, 1]], axis=1); q = pts[links].mean(1); c = c * (1 + wob * (1 + noise(q, .035, 2, seed=seed + s) * 1.6 + noise(q, .012, 2, seed=seed + 9 + s) * .8)).clip(.15); g = coo_matrix((c, (links[:, 0], links[:, 1])), (len(pts), len(pts))).tocsr(); path = []
        ids = tree.query(np.array(places))[1]
        for i, j in zip(ids[:-1], ids[1:]):
            _, pre = dijkstra(g, False, i, return_predecessors=True, limit=1.0); p = [j]
            while p[-1] != i and pre[p[-1]] >= 0: p.append(pre[p[-1]])
            path += p[::-1] if not path else p[::-1][1:]
        p = pts[path]
        for _ in range(3): p[1:-1] = p[1:-1] * .4 + (p[:-2] + p[2:]) * .3
        p = p[::2] if len(p) > 8 else p; out.add(p, np.linspace(width[0], width[1], len(p)) * 1.22, .003); return p
    for s_, S in enumerate('RL'):
        L = lambda bone, al, an: him.limb(bone + S, al, an if S == 'R' else -an)
        run([L('hand', .72, 100), L('hand', .25, 84), L('fore', .80, 60), L('fore', .42, 44), L('fore', .08, 20), L('arm', .72, 30), L('arm', .35, 45), L('arm', .02, 40)], (.0021, .0024), 1.0, s_)                              # cephalic: thumb side, elbow, groove beside the biceps, front of the shoulder
        run([L('fore', .86, 140), L('fore', .5, 120), L('fore', .22, 60)], (.0017, .0020), 1.1, 3 + s_); run([L('fore', .95, -60), L('fore', .55, -50), L('fore', .12, -28), L('arm', .75, -60), L('arm', .4, -80)], (.0016, .0022), 1.1, 5 + s_)
        run([L('fore', .30, 36), L('fore', .16, -10), L('fore', .10, -30)], (.0019, .0019), .8, 7 + s_); run([L('fore', .62, 52), L('fore', .50, 88), L('fore', .40, 118)], (.0015, .0012), 1.2, 9 + s_); run([L('fore', .74, -52), L('fore', .60, -10), L('fore', .44, 30)], (.0014, .0014), 1.2, 11 + s_); run([L('arm', .5, 40), L('arm', .42, 8), L('arm', .25, -8)], (.0016, .0011), 1.2, 13 + s_); run([L('arm', .55, 38), L('arm', .3, 72), L('arm', .12, 84)], (.0014, .0010), 1.2, 15 + s_)
        for k_, (a0, a1) in enumerate(((60, 88), (84, 95), (104, 104), (122, 112))): run([L('hand', .92, a0), L('hand', .5, (a0 + a1) / 2 + rng.uniform(-9, 9)), L('hand', .12, a1)], (.0013, .0016), 1.3, 17 + k_)
        z = 1 if S == 'R' else -1; run([him.lay(.25 - z * .172, .088), him.lay(.25 - z * .160, .070), him.lay(.25 - z * .162, .048)], (.0024, .0020), 1.5, 23 + s_)
        run([him.on('front', z * .040, 1.612), him.lay(.25 - z * .135, .41), him.lay(.25 - z * .155, .345)], (.0026, .0018), .5, 27 + s_)
        run([him.on('front', z * .135, 1.120), him.on('front', z * .122, 1.170), him.on('front', z * .140, 1.235)], (.0019, .0011), 1.2, 31 + s_); run([him.on('front', z * .070, 1.110), him.on('front', z * .080, 1.165)], (.0015, .0009), 1.2, 33 + s_)
    return out


def point_(at, wide): L = Lines(); L.add(np.stack([at, at + [0, 1e-4, 0]]), wide); return L


def crease(him, S, z, near, P, w, N, out, M, coarse=False):
    """Fingers: skin folds over the joints, lines on the inside, nails with their beds."""
    p = P[near]; W_ = w[near]; h = np.zeros(len(p), F); up_all = N[near]; nail, quick, joint, dirt, moon, rind = (np.zeros(len(p), F) for _ in range(6)); luck = np.random.default_rng(17 + (S == 'L')); wob = .0010 * noise(p, .007, 3, seed=92) if not coarse else 0.
    for f in FINGERS:
        for j in (1, 2, 3):
            i = IX[f'{f}{j}{S}']; tip = IX[f'{f}{j + 1}{S}']; prev = IX[f'{f}{j - 1}{S}'] if j > 1 else IX['hand' + S]; own = W_[:, [i, tip, prev]].sum(1) * (np.linalg.norm(p - him.P[i], axis=1) < .05)
            if not (own > .2).any(): continue
            R = him.R[i]; q = (p - him.P[i]) @ R; s, x, up = -q[:, 1], q[:, 0], q[:, 2] * z; no = up_all @ R; top = smooth(.15, .75, no[:, 2] * z) * own; under = smooth(.15, .75, -no[:, 2] * z) * own; big_ = 1.25 if f == 'thumb' else 1.
            joint += np.exp(-(s / (.013 if j == 1 else .0085)) ** 2) * top; half = np.linalg.norm(him.P[tip] - him.P[i]) / 2
            if coarse: h += {1: .0013, 2: .0012, 3: .0007}[j] * np.exp(-(s / {1: .010, 2: .0075, 3: .0060}[j]) ** 2) * top - .0007 * np.exp(-((s - half) / (half * .45)) ** 2) * own * (1 - under) + .0009 * np.exp(-((s - half) / (half * .60)) ** 2) * under
            if not coarse:
                # the skin over a knuckle lies in folds that open like an eye around its middle, no two alike; on the inside one or two sharp lines
                top = top * np.exp(-(x / .0072) ** 4); m_ = lambda size, k: .62 + .62 * noise(np.stack([x, s * .5, up], 1), size, 2, seed=k)
                def lines(at, wide, deep, side, seed):
                    out_ = np.zeros(len(p), F)
                    for i_, a in enumerate(at):
                        a = a * big_ + luck.normal(0, .00030); w_ = wide * luck.uniform(.75, 1.35); d_ = deep * luck.uniform(.55, 1.25); off = luck.uniform(-.0018, .0018); y = s + wob - a * (1 - .42 * (x / .0075) ** 2) - 9. * x ** 2; c_ = np.exp(-(y / w_) ** 2) * np.exp(-((x - off) / luck.uniform(.0052, .0078)) ** 4) * m_(.0045, 200 + i_ + seed).clip(.1, 1.3) * side
                        out_ += -d_ * c_ + d_ * .40 * np.exp(-((y - w_ * 1.9) / w_) ** 2) * side * .6; np.maximum(dirt, c_ * min(1., d_ / .0005), out=dirt)
                    return out_
                sd = FINGERS.index(f) * 20 + j * 7
                if j == 2 or (j == 3 and f == 'thumb'): h += lines((-.0074, -.0050, -.0030, -.0012, .0006, .0026, .0050), .00058, .00062, top, sd); h += lines((-.0013, .0015), .00075, .00075, under, sd + 3)
                elif j == 3: h += lines((-.0036, -.0016, .0002, .0024), .00055, .00046, top, sd); h += lines((0.,), .00075, .00065, under, sd + 3)
                else: h += top * np.exp(-(s / .013) ** 2) * (.00050 * noise(np.stack([s * 2.4, x, up], 1), .0060, 3, seed=93))
            if j == 3:                                      # the nail: a plate on the back of the last joint, sunk at its root and sides
                L = np.linalg.norm(him.P[tip] - him.P[i]); wide = .0080 if f == 'thumb' else .0061 if f != 'pinky' else .0050; a0, a1 = L * (.57 if f == 'thumb' else .62), L * (1.07 if f == 'thumb' else 1.24); u = (s - (a0 + a1) / 2) / ((a1 - a0) / 2); v_ = (x + luck.normal(0, .0003)) / wide
                e = (np.abs(u) ** 2.7 + np.abs(v_) ** 2.7) ** (1 / 2.7) + .035 * noise(p, .0030, 2, seed=96); on_ = smooth(-.15, .25, no[:, 2] * z) * (own > .3); plate = smooth(1.02, .94, e) * on_; tipward = smooth(.62, .92, u) * smooth(1.05, .80, np.abs(v_)) * on_
                if coarse: h += .0004 * plate - .0004 * np.exp(-((e - 1.12) / .12) ** 2) * on_ * (1 - tipward)
                else: h += .00030 * plate + .00045 * plate * smooth(-.2, 1., u) - .00050 * np.exp(-((e - 1.03) / .065) ** 2) * on_ * (1 - .6 * tipward) + .00060 * np.exp(-((e - 1.25) / .13) ** 2) * on_ * (u < .85) + plate * .00010 * noise(np.stack([x, s * .05, up * 0], 1), .0013, 2, seed=94)
                nail = np.maximum(nail, plate); rag = (.55 + .75 * noise(p, .0022, 2, seed=99)).clip(.12, 1.2); quick = np.maximum(quick, .60 * np.exp(-((e - 1.02) / .050) ** 2) * on_ * rag + np.exp(-((e - 1.) / .055) ** 2) * tipward * rag * 1.2); moon = np.maximum(moon, plate * smooth(-.50, -.74, u + .30 * v_ ** 2)); rind = np.maximum(rind, np.exp(-((e - 1.17) / .07) ** 2) * on_ * (u < .4) * rag)
    # the backs of the fingers: fine folds across, and the net of dry skin
    if not coarse: h += (.00013 * noise(p, .0026, 3, seed=89) + .00010 * noise(p, .0052, 2, seed=88)) * smooth(-.4, .3, (up_all @ him.R[IX['hand' + S]])[:, 2] * z)
    out[near] += h; M['nail'][near] = np.maximum(M['nail'][near], nail); M['quick'][near] = np.maximum(M['quick'][near], quick.clip(0, 1)); M['joint'][near] = np.maximum(M['joint'][near], joint.clip(0, 1)); M['line'][near] = np.maximum(M['line'][near], dirt.clip(0, 1)); M['moon'][near] = np.maximum(M['moon'][near], moon); M['rind'][near] = np.maximum(M['rind'][near], rind); M['palm'][near] = np.maximum(M['palm'][near], smooth(.05, .6, -(up_all @ him.R[IX['hand' + S]])[:, 2] * z))


def sculpt(him, P, uv, w, vein, N, coarse=False):
    """Height over the skin at any points: (large, small) in metres, plus masks for the painter. coarse: for the mesh, which cannot follow sharp edges."""
    n = len(P); big, fine, M = np.zeros(n, F), np.zeros(n, F), {}
    face, scalp, body = (uv[:, 0] < .5) & (uv[:, 1] < .5), (uv[:, 0] >= .5) & (uv[:, 1] < .5), uv[:, 1] >= .5; on, lay = him.on, him.lay; W = lambda *b: share(w, *b)
    hand = W(*[f'hand{S}' for S in 'RL'], *[f'{f}{j}{S}' for f in FINGERS for j in (1, 2, 3, 4) for S in 'RL']); arm, fore = W('armR', 'armL'), W('foreR', 'foreL'); trunk = W('root', 'waist', 'chest')
    def groove(lines, depth, reach=.03, lip=.12, where=None, soft=True):
        """A furrow with softly raised edges."""
        d, t = lines.near(P, reach); worn = (.72 + .55 * noise(P, .011, 3, seed=77)).clip(.15, 1.3) * smooth(0, .16, t) * smooth(1, .84, t) if soft else 1.; h = -depth * np.exp(-np.abs(d) ** 1.6 * 1.3) + depth * lip * np.exp(-((d - 2.1) ** 2) * .9); return h * worn * (where if where is not None else 1)
    def form(lines, depth, reach, lip=.15, ends=.22):
        """A broad dent of the body itself: soft, and fading at both ends."""
        d, t = lines.near(P, reach); return depth * (lip * np.exp(-((d - 1.9) ** 2) * 1.1) - np.exp(-d ** 2 * .9)) * smooth(0, ends, t) * smooth(1, 1 - ends, t)
    H = M['H'] = (smooth(-.075, .055, cut(P)) * (P[:, 1] > 1.50)).astype(F)          # 1 on the head, 0 on the body, blending over the neck, the same in both pictures
    calm = np.where(face | scalp, 1, smooth(-.060, -.004, cut(P)) * (P[:, 1] > 1.52)).astype(F)          # the relief comes from the body's own layout, so it ends where the head begins
    def ridge(lines, height, reach=.03): d, _ = lines.near(P, reach); return height * np.exp(-(d ** 2) * 1.3)
    # ---- the muscles of the pack, higher than in the file; softer over the belly, because he is heavy, not dry
    z_, y_ = P[:, 2], P[:, 1]
    if body.any():
        m = np.load(os.path.join(CACHE, 'relief.npy')); m = gaussian_filter(m, 5. if coarse else .8); k = map_coordinates(m, [(uv[body, 1] - 1) * m.shape[0] - .5, uv[body, 0] * m.shape[1] - .5], order=1 if coarse else 3, mode='nearest')
        # flatter over belly, shoulder balls and hands; pit(): the holes under the collar bones and beside the breast bone become hollows
        belly = smooth(1.42, 1.36, y_) * smooth(.17, .12, np.abs(z_)) * smooth(.0, .05, P[:, 0]) * trunk; ball = smooth(.150, .205, np.abs(z_)) * smooth(.40, .33, np.abs(z_)) * smooth(1.42, 1.48, y_); amp = (1.25 + .25 * fore - .12 * arm - .30 * ball - .78 * belly - .35 * hand) * (1 - calm); pit = lambda x, y, z, r, k: k * np.exp(-((P[:, 0] - x) ** 2 + (P[:, 1] - y) ** 2 + (np.abs(P[:, 2]) - z) ** 2) / r ** 2); amp *= 1 - pit(.005, 1.583, .162, .030, .60) - pit(.042, 1.584, .012, .016, .85); big[body] += k * amp[body]; M['muscle'] = np.zeros(n, F); M['muscle'][body] = k * (1 - calm[body])
    M.setdefault('muscle', np.zeros(n, F))
    # ---- the face, in the layout: folds a hard life leaves
    if face.any():
        L = Lines(); wob = lambda x, k: .0016 * np.sin(x * 70 + k * 2.1) + .0011 * np.sin(x * 131 + k)
        for k, (v0, a, b) in enumerate(((.026, .165, .335), (.043, .150, .350), (.059, .155, .345), (.073, .170, .325))): x = np.linspace(a, b, 15); L.add(lay(x, v0 + wob(x, k) + .010 * ((x - .25) / .1) ** 2 * (.4 if k < 2 else .8)), .0026)
        fine += groove(L, .00042, .014); L = Lines()
        for z in (-1, 1): L.add(lay(.25 + z * np.array([.0105, .0125, .0115, .010]), [.082, .092, .104, .114]), [.0022, .0034, .0036, .0022])
        fine += groove(L, .00125, .016); L = Lines()
        for z in (-1, 1):
            for a, b in ((-.026, -.030), (-.034, -.012), (-.036, .006), (-.030, .020)): L.add(lay(.25 + z * (.0985 - np.array([0, .45, 1]) * a), .1405 + np.array([0, .6, 1]) * b), [.0014, .0018, .0010])
        fine += groove(L, .00034, .010); L = Lines()
        for z in (-1, 1):
            L.add(lay(.25 + z * np.array([.050, .064, .080, .094]), [.1555, .1645, .1655, .1585]), [.0016, .0026, .0026, .0014]); L.add(lay(.25 + z * np.array([.046, .060, .078]), [.166, .182, .186]), [.0024, .0036, .0022])
        fine += groove(L, .00055, .016); L = Lines()
        for z in (-1, 1): L.add(lay(.25 + z * np.array([.039, .050, .060, .0655, .067]), [.2215, .234, .252, .272, .291]), [.0030, .0052, .0060, .0050, .0028])
        big += groove(L, .0016, .030, .30); L = Lines()
        for z in (-1, 1): L.add(lay(.25 + z * np.array([.0585, .062, .060]), [.287, .305, .325]), [.0018, .0034, .0020])
        fine += groove(L, .0006, .016)
        lips = M['lips'] = smooth(.0, .35, 1 - np.abs((uv[:, 0] - .25) / .0585) ** 2.6 - np.maximum((uv[:, 1] - .286) / .036, (.286 - uv[:, 1]) / (.0385 - .006 * np.exp(-((uv[:, 0] - .25) / .010) ** 2))).clip(0) ** 2) * face
        c = noise(np.stack([uv[:, 0] * 260, uv[:, 1] * 34, uv[:, 0] * 0], 1), 1., 3); fine += lips * (.00016 * c - .00010 * np.abs(noise(np.stack([uv[:, 0] * 120, uv[:, 1] * 16, uv[:, 0] * 0], 1), 1., 2, seed=4)))
        # scar through his right brow, one on the chin, one on the cheekbone
        S1 = Lines(); S1.add(lay([.1465, .1520, .1545, .1535, .1500], [.066, .083, .102, .118, .131]), [.0010, .0022, .0026, .0020, .0009]); S1.add(lay([.283, .288, .2905], [.334, .347, .362]), [.0010, .0018, .0010]); S1.add(lay([.372, .386, .404], [.196, .190, .188]), [.0008, .0015, .0008]); d, _ = S1.near(P, .012); M['scar'] = np.exp(-d ** 2 * 1.2); fine += -.00042 * np.exp(-d ** 2 * 1.8) * (.8 + .5 * noise(P, .004, 2, seed=78)) + .00016 * np.exp(-((d - 1.4) ** 2) * 2.4) + M['scar'] * .00014 * noise(P, .0021, 3)
    M.setdefault('lips', np.zeros(n, F)); M.setdefault('scar', np.zeros(n, F))
    # ---- neck: rolls at the back of the skull, rings in front, cords
    L = Lines(); th = np.radians(np.linspace(-62, 62, 13)); from_back = lambda y, k: on('back', np.sin(th) * .075, y + .010 * np.cos(th * 1.4) * k)
    L.add(from_back(1.692, 1.), np.r_[.006, np.full(11, .0085), .006]); L.add(from_back(1.660, .8), np.r_[.006, np.full(11, .0085), .006]); big += form(L, .0030, .045, .45, .3)
    L = Lines()
    for y in (1.648, 1.628): L.add(on('front', np.linspace(-.062, .062, 9), y - .012 * np.cos(np.linspace(-1.4, 1.4, 9))), .0022)
    fine += groove(L, .0005, .012); L = Lines()
    for z, s_ in ((1, 'right'), (-1, 'left')): L.add(np.concatenate([on(s_, np.array([-.036, -.018, .002]), np.array([1.722, 1.690, 1.658])), on('front', z * np.array([.037, .021]), np.array([1.628, 1.606]))]), [.017, .019, .017, .012, .008])
    big += ridge(L, .0031, .10)
    # ---- trunk: collar bones with the pits above and below, breast bone, belly over the belt, navel, nipples, spine
    L = Lines(); K = Lines(); J = Lines()
    for z in (-1, 1):
        x = np.array([.020, .058, .100, .145, .185]); y = np.array([1.588, 1.594, 1.602, 1.612, 1.619]); L.add(on('front', z * x, y), [.0060, .0070, .0072, .0072, .0058]); K.add(on('front', z * x[1:], y[1:] - .021), [.010, .014, .015, .011]); J.add(on('front', z * x[1:4], y[1:4] + .020), [.010, .013, .010])
    big += ridge(L, .0042, .05) + form(K, .0008, .06, .05, .2) + form(J, .0022, .05, .0, .2); d, _ = Lines.near(point_(on('front', np.zeros(1), np.array([1.598]))[0], .019), P, .07); big -= .0018 * np.exp(-d ** 2)
    L = Lines()
    for y, z0, k in ((1.140, .165, .010), (1.160, .150, .004)): x = np.linspace(-z0, z0, 11); L.add(on('front', x, y + k * (x / z0) ** 2 + .0015 * np.sin(x * 60 + y * 90)), .0042)
    for y, z0 in ((1.150, .165), (1.178, .150)):
        for z in (-1, 1): L.add(on('back', z * np.linspace(.025, z0, 6), y + np.array([0, -.002, -.003, -.001, .004, .010])), .0045)
    fine += form(L, .0013, .03, .35, .25)
    at = on('front', np.zeros(1), np.array([1.207]))[0]; q = P - at; rr = np.sqrt((q[:, 2] / .0085) ** 2 + (q[:, 1] / .0105) ** 2 + (q[:, 0] / .03) ** 2); M['navel'] = np.exp(-rr ** 2 * .9); big += -.0060 * M['navel'] + .0022 * np.exp(-((rr - 1.8) / .55) ** 2) * smooth(-.004, .008, q[:, 1]); M['nipple'] = np.zeros(n, F)
    for z in (-1, 1):
        at = on('front', z * np.array([.138]), np.array([1.440]))[0]; r_ = np.linalg.norm((P - at) * [.8, 1.1, .95], axis=1); near = r_ < .03
        if near.any(): bump = cells(P[near], .0034, 8); rim = smooth(.0145, .0125, r_[near] + .0012 * noise(P[near], .008, 2, seed=90)); M['nipple'][near] = np.maximum(M['nipple'][near], rim); fine[near] += .0007 * rim + .00035 * rim * (1 - smooth(.1, .4, bump[:, 0])) + .0030 * np.exp(-(r_[near] / .0036) ** 4) - .0006 * np.exp(-((r_[near] - .0052) / .0012) ** 2)
    L = Lines(); [L.add(on('back', np.array([-.004, .004]), np.array([y, y - .001])), .0085) for y in (1.612, 1.590, *np.arange(1.170, 1.33, .031))]; big += ridge(L, .0026, .03)
    M['marks'] = np.zeros(n, F)
    for z in (-1, 1):                                      # stretch marks where the shoulder grew faster than its skin
        q = P - on('front', z * np.array([.178]), np.array([1.520]))[0]; near = np.linalg.norm(q, axis=1) < .085
        if near.any(): p = P[near]; t = noise(np.stack([p[:, 1] * .16 + p[:, 0] * .10, p[:, 2] * z - p[:, 1] * .35, p[:, 0]], 1), .0062, 2, seed=91); k = smooth(.22, .52, t) * np.exp(-(np.linalg.norm(q[near] * [1, .8, 1.3], axis=1) / .040) ** 2); M['marks'][near] = np.maximum(M['marks'][near], k); fine[near] -= .00035 * k
    # old cuts from work and fights: a stitched one across the right ribs, one on the right arm, a short one on the chest
    for pts, wide, seams in ((on('front', np.array([.158, .136, .108, .082, .066]), np.array([1.342, 1.326, 1.302, 1.288, 1.284])), [.0010, .0022, .0026, .0022, .0010], 15), (him.limb('armR', np.array([.34, .46, .60, .70]), np.array([18., 30., 46., 60.])), [.0009, .0020, .0022, .0009], 0), (on('front', np.array([-.052, -.074, -.096]), np.array([1.512, 1.500, 1.482])), [.0008, .0017, .0008], 0)):
        L = Lines(); L.add(pts, wide); d, t = L.near(P, .014); k = np.exp(-d ** 2 * 1.2); fine += (-.00050 * np.exp(-d ** 2 * 1.9) + .00028 * np.exp(-((d - 1.5) / .5) ** 2)) * (.8 + .5 * noise(P, .004, 2, seed=95))
        if seams: k = np.maximum(k, .62 * smooth(.26, .14, np.abs((t * seams) % 1 - .5)) * smooth(5.2, 4.2, d) * smooth(.03, .08, t) * smooth(.97, .92, t)); fine += .00016 * k * (d > 1.6)
        M['scar'] = np.maximum(M['scar'], k)
    # fibres under thin skin: noise drawn long in the direction the muscle pulls
    def fibres(where, towards, size=.007, long=14, amp=.00055, seed=0):
        m = where > .02
        if not m.any(): return
        q = P[m] - towards; r = np.linalg.norm(q, axis=1); q = q / r[:, None]; k = np.stack([q[:, 0] / size, q[:, 1] / size, q[:, 2] / size], 1) * np.median(r); s = noise(np.concatenate([k[:, :2], (k[:, 2] + r / size / long)[:, None]], 1), 1., 3, seed=seed); fine[m] += amp * .42 * s * where[m] * (.55 + .9 * noise(P[m], .05, 2, seed=seed + 60)).clip(0, 1.4)
    for z, S in ((1, 'R'), (-1, 'L')):
        sh = him.P[IX['arm' + S]]; front = smooth(.02, .09, P[:, 0]) * trunk
        fibres(front * smooth(.02, .05, P[:, 2] * z) * smooth(1.41, 1.45, P[:, 1]) * (1 - smooth(1.56, 1.60, P[:, 1])), sh + [.03, -.03, .06 * z], .0065, 16, .00060, 1)
        up = w[:, IX['arm' + S]]; q = P - sh; fibres(up * smooth(.0, .06, -(q @ him.R[IX['arm' + S]][:, 1])) , sh + him.R[IX['arm' + S]] @ np.array([0, .14, 0]), .0075, 14, .00030, 2)
        fibres(w[:, IX['fore' + S]] * (1 - .6 * M['scar']), him.P[IX['fore' + S]] + him.R[IX['fore' + S]] @ np.array([0, .10, 0]), .0060, 18, .00022, 3)
        fibres(smooth(.02, .07, -P[:, 0]) * trunk * smooth(.03, .06, P[:, 2] * z) * smooth(1.22, 1.30, P[:, 1]), np.array([-.07, 1.53, .24 * z]), .0085, 12, .00050, 4)
    # ---- arms: elbow, wrist, fingers with creases and nails; burn on the left forearm
    M['elbow'], M['nail'], M['quick'], M['joint'], M['palm'], M['line'], M['moon'], M['rind'] = (np.zeros(n, F) for _ in range(8))
    for S in 'RL':
        z = 1 if S == 'R' else -1; at = him.limb('fore' + S, .0, 180.); at = at.reshape(3); q = (P - at) @ him.R[IX['fore' + S]]; k = np.exp(-(q[:, 0] / .030) ** 2 - (q[:, 1] / .036) ** 2 - (q[:, 2] / .032) ** 2) * (arm + fore); M['elbow'] += k; fine += k * .0013 * noise(np.stack([q[:, 1] * 3.2, q[:, 2], q[:, 0]], 1), .010, 3, seed=5)
        L = Lines()
        for t in (.962, .985, 1.008): a = np.linspace(-150, -30, 9) * z; L.add(him.limb('fore' + S, t + .006 * np.sin(np.arange(9)), a), .0017)
        for t, k in ((-.035, 55), (.020, 48)): L.add(him.limb('fore' + S, t + .008 * np.cos(np.linspace(-1.4, 1.4, 9)), np.linspace(-k, k, 9)), .0024)
        fine += groove(L, .0005, .009)
        near = hand * (w[:, [IX[f'{f}{j}{S}'] for f in FINGERS for j in (1, 2, 3, 4)] + [IX['hand' + S]]].sum(1) > .3) > 0
        if near.any() and not coarse: crease(him, S, z, near, P, w, N, fine, M)
        elif near.any(): crease(him, S, z, near, P, w, N, big, M, True)
    q = (P - him.P[IX['foreL']]) @ him.R[IX['foreL']]; t = -q[:, 1] / .256; a = np.degrees(np.arctan2(q[:, 2], q[:, 0])); zone = smooth(.08, .24, t) * (1 - smooth(.82, .97, t)) * w[:, IX['foreL']] * smooth(118, 72, np.abs((a + 40 + 180) % 360 - 180))
    k = noise(P, .055, 4, seed=11); burn = M['burn'] = np.clip(smooth(-.04, .40, zone * .9 + k * .5 + .10 * noise(P, .012, 3, seed=25) - .30) * (zone > .01), 0, 1); flat = np.stack([-q[:, 1] * .36 + .010 * noise(P, .030, 2, seed=20), q[:, 0] + .006 * noise(P, .022, 2, seed=21), q[:, 2] + .006 * noise(P, .022, 2, seed=22)], 1); ropes = 1 - smooth(.0, .16, np.abs(noise(flat, .017, 2, seed=5))); thin = 1 - smooth(.0, .13, np.abs(noise(flat + .3, .0075, 2, seed=23)))
    much = smooth(-.25, .45, noise(P, .032, 3, seed=24)); web = M['web'] = np.clip(ropes * (.35 + .65 * much) + .45 * thin * much, 0, 1); fine += burn * (.0008 * ropes * (.3 + .7 * much) + .00035 * thin * much + .0004 * noise(P, .009, 3, seed=6)); big += -.0010 * burn + .0009 * np.exp(-((burn - .45) / .25) ** 2) * (zone > .02) * smooth(-.05, .40, noise(P, .026, 2, seed=26))
    M['zone'] = zone
    # ---- veins stand out where the skin is thin
    d, t = vein.near(P, .012); ends = smooth(0., .10, t) * smooth(1., .84, t); show = (.75 + .5 * noise(P, .05, 2, seed=31)).clip(.3, 1.2) * ends * (1 - .60 * smooth(1.72, 1.78, P[:, 1]));          # hardly there above the jaw: at the temple a dark line looks like a loose hair
    v = np.exp(-d ** 2 * 1.1); lift = (.0004 - .00022 * H) * (1 - hand - fore - arm).clip(0, 1) + .0009 * hand + .0013 * fore + .00080 * arm; fine += v * lift * show; M['vein'] = v * show          # relief, colour and mask fade together
    # ---- the grain of the skin
    M['pore'] = np.zeros(n, F); f = H > .01
    if f.any():
        p, k = P[f], H[f]; c = cells(p, .00125, 1); x_, y_ = uv[f, 0], uv[f, 1]; nose = np.exp(-((x_ - .25) / .040) ** 2 - ((y_ - .195) / .045) ** 2); cheek = np.exp(-((np.abs(x_ - .25) - .075) / .045) ** 2 - ((y_ - .215) / .05) ** 2); fore_ = np.exp(-((y_ - .055) / .035) ** 2) * (np.abs(x_ - .25) < .13); m = np.where(face[f], .30 + .75 * nose + .65 * cheek + .30 * fore_, .22) * (1 - M['lips'][f]) * k; cheek = cheek * face[f]
        pore = (1 - smooth(.05, .36, c[:, 0])) * (.45 + .9 * c[:, 2]); M['pore'][f] = pore * m; net = cells(p, .0011, 2); fine[f] += -.000085 * pore * m + k * (.000030 * smooth(0, .25, net[:, 1] - net[:, 0]) + .00006 * noise(p, .004, 3, seed=7) + .00014 * noise(p, .012, 2, seed=8)); pit = cells(p, .0085, 3); fine[f] += -.00032 * (1 - smooth(.05, .26, pit[:, 0])) * (pit[:, 2] > .62) * cheek
    f = H < .99
    if f.any(): p = P[f]; net = cells(p, .0030, 4); c = cells(p, .0036, 6); fine[f] += (1 - H[f]) * (.00007 * smooth(0, .3, net[:, 1] - net[:, 0]) - .00010 * (1 - smooth(.05, .30, c[:, 0])) * c[:, 2] + .00016 * noise(p, .010, 3, seed=9) + .00035 * noise(p, .045, 2, seed=10))
    M.update(face=face, scalp=scalp, body=body, hand=hand, arm=arm, fore=fore, trunk=trunk); return big, fine, M


def kept(name, him, make, *also):
    """Slow results are kept as long as the mesh (and whatever else they depend on) stays the same."""
    import hashlib, pickle; key = hashlib.md5(b''.join(np.ascontiguousarray(x).tobytes() for x in (him.v, him.tri, *also))).hexdigest()[:10]; f = os.path.join(CACHE, f'kept_{name}_{key}.pkl')
    if os.path.exists(f): return pickle.load(open(f, 'rb'))
    x = make(); pickle.dump(x, open(f + str(os.getpid()), 'wb')); os.replace(f + str(os.getpid()), f); return x


def main():
    him = Him(); say('mesh', len(him.tri)); import inspect; vein = kept('veins', him, lambda: veins(him), np.frombuffer(inspect.getsource(veins).encode(), np.uint8)); say('veins', len(vein.start) - 1); one = lambda x: np.stack([np.bincount(him.same, x[:, j]) for j in range(x.shape[1])], 1)[him.same] / np.bincount(him.same)[him.same][:, None]
    big, _, _ = sculpt(him, him.v.astype(F), him.uv, him.w, vein, him.n, True); V = unfold(him, one(him.v + him.n * big[:, None])); Nn = normals(V[him.one], him.same[him.tri])[him.same]; say('mesh pressed'); bare = '--shape' in sys.argv; only = [x for x in sys.argv[1:] if x[0] != '-']          # --shape: new mesh, same pictures
    hd = him.d['head']; shade = None if bare else kept('shade', him, lambda: sky(V, Nn, V, him.tri, 150, 1000, .22)[:, None], V); say('shade')
    for name, part, sel, tall, flat in (('skin_head', 'head', hd, SIZE_ // 2, him.uv * [1, 2]), ('skin', 'torso', ~hd, SIZE_, him.uv - [0, 1])):
        if only and name not in only: continue
        t = him.tri[sel[him.tri].all(1)]
        if not bare: bake(him, name, t, flat, tall, V, Nn, shade, vein, around_neck(him, vein))
        used, inv = np.unique(t, return_inverse=True); d = dict(v=V[used], tri=inv.reshape(-1, 3), uv=flat[used], n=Nn[used], w=him.w[used], material=name)
        if part == 'head': mo = him.d['morph']; d.update(morph=mo[:, used], morph_n=np.stack([(normals((V + x)[him.one], him.same[him.tri])[him.same] - Nn)[used] for x in mo]), morph_name=him.d['morph_name'])
        save('part_' + part, **d)
    say('saved')


def join(P, wide=.020):
    """0 where the two pictures meet at the neck, 1 a little further on: whatever only one of them has fades out before the other begins."""
    return np.where((P[:, 1] > 1.50) & (np.abs(P[:, 2]) < .20), smooth(.0, wide, np.abs(cut(P))), 1).astype(F)


def around_neck(him, vein):
    """The mean height within a centimetre of every point near the join, taken from both sides of it: the pictures end there, the skin does not. Second: how much it counts."""
    from scipy.spatial import cKDTree
    k = smooth(.080, .045, np.abs(cut(him.v))) * (him.v[:, 1] > 1.50) * (np.abs(him.v[:, 2]) < .24); t = him.tri; m = him.v[t].mean(1); t = t[(np.abs(cut(m)) < .11) & (m[:, 1] > 1.48) & (np.abs(m[:, 2]) < .27)]; a, b, c = (him.v[t[:, i]] for i in range(3)); area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    rng = np.random.default_rng(7); n = 26000; i = rng.choice(len(t), n, p=area / area.sum()); s, r = np.sqrt(rng.random(n))[:, None], rng.random(n)[:, None]; mix = lambda x: (x[t[i, 0]] * (1 - s) + x[t[i, 1]] * s * (1 - r) + x[t[i, 2]] * s * r); Q = mix(him.v)
    big, fine, _ = sculpt(him, Q.astype(F), mix(him.uv), mix(him.w).astype(F), vein, unit(mix(him.n)).astype(F)); on = k > 0; d, j = cKDTree(Q).query(him.v[on], k=60); g = np.exp(-(d / .0075) ** 2); mean = np.zeros(len(him.v)); mean[on] = (g * (big + fine)[j]).sum(1) / g.sum(1); return np.stack([mean, k], 1).astype(F)


def even(S, him, flat, x, reach=20):
    """The layout cuts the skin open. Whatever was measured inside the picture (a blur, for one) ends there and differs on both sides: brings both sides to their mean at the cut and fades out over `reach` texels."""
    from scipy.ndimage import distance_transform_edt; from scipy.spatial import cKDTree
    t = S.tri; k = S.w / 4096; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); far = np.concatenate([t[:, 2], t[:, 0], t[:, 1]]); p = him.same[e]; o = np.argsort(np.sort(p, 1) @ [len(him.v), 1], kind='stable'); q = np.sort(p, 1)[o]; two = (q[1:] == q[:-1]).all(1); a, b = o[:-1][two], o[1:][two]
    ea, eb = e[a], e[b]; turn = him.same[ea[:, 0]] != him.same[eb[:, 0]]; eb[turn] = eb[turn][:, ::-1]; cut_ = np.abs(flat[ea] - flat[eb]).max((1, 2)) > 1e-5; ea, eb, fa, fb = ea[cut_], eb[cut_], far[a][cut_], far[b][cut_]; size = np.array([S.w, S.h])
    if not len(ea): return x
    n = np.maximum(np.ceil(np.linalg.norm(him.v[ea[:, 0]] - him.v[ea[:, 1]], axis=1) / .0012).astype(int), 1); i = np.repeat(np.arange(len(n)), n); m = ((np.arange(len(i)) - np.repeat(np.cumsum(n) - n, n) + .5) / n[i])[:, None]
    def side(e, f): A, B, C = flat[e[i, 0]] * size, flat[e[i, 1]] * size, flat[f[i]] * size; at = A * (1 - m) + B * m; d = C - at; return at, at + d / np.linalg.norm(d, axis=1, keepdims=True) * 2.
    (la, ia), (lb, ib) = side(ea, fa), side(eb, fb); full, there = S.full(x.astype(F)), S.mask.astype(F); g, w = gaussian_filter(full, 1.5 * k), gaussian_filter(there, 1.5 * k); read = lambda at: map_coordinates(g, [at[:, 1] - .5, at[:, 0] - .5], order=1) / np.maximum(map_coordinates(w, [at[:, 1] - .5, at[:, 0] - .5], order=1), .05)
    step = read(ib) - read(ia); P = him.v[ea[i, 0]] * (1 - m) + him.v[ea[i, 1]] * m; d, j = cKDTree(P).query(P, k=min(12, len(P))); c = np.exp(-(d / .004) ** 2); step = (c * step[j]).sum(1) / c.sum(1)
    mark = np.full((S.h, S.w), -1, np.int64); at = np.concatenate([la, lb]); mark[np.clip(at[:, 1].astype(int), 0, S.h - 1), np.clip(at[:, 0].astype(int), 0, S.w - 1)] = np.arange(len(at)); d, (y, z) = distance_transform_edt(mark < 0, return_indices=True); d, y, z = d[S.mask], y[S.mask], z[S.mask]; near = d < reach * k
    add = np.zeros(len(x), F); add[near] = (.5 * np.concatenate([step, -step]))[mark[y[near], z[near]]] * (1 - smooth(0, reach * k, d[near])); say('cuts evened, worst step', np.abs(step).max().round(3), 'mean', np.abs(step).mean().round(3)); return x + add


PIT = np.array([[-.032, 1.495, .229], [-.073, 1.437, .230], [-.163, 1.458, .224]])          # the fold of the armpit in the bind pose

def pit(P, wide, tight):
    """1 in the fold of the armpit, 0 further away than `wide`."""
    q = np.stack([P[:, 0], P[:, 1], np.abs(P[:, 2])], 1); far = np.full(len(q), 9., F)
    for a, b in zip(PIT[:-1], PIT[1:]): t = ((q - a) @ (b - a) / ((b - a) ** 2).sum()).clip(0, 1); far = np.minimum(far, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1))
    return smooth(wide, tight, far)


def unfold(him, V):
    """Pressed inwards from both sides the armpit lies over itself, and a raised arm shows that as a torn edge: the fold is rounded until no two triangles close on each other. Joints and weights stay."""
    T = him.same[him.tri]; e = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); e = e[e[:, 0] != e[:, 1]]; U = V[him.one].astype(float); m = pit(U, .062, .034)[:, None] * .5; e = e[(m[e] > 0).any(1)[:, 0]]; c = np.maximum(np.bincount(e.ravel(), minlength=len(U)), 1)[:, None]
    for _ in range(36): a = np.zeros_like(U); np.add.at(a, e[:, 0], U[e[:, 1]]); np.add.at(a, e[:, 1], U[e[:, 0]]); U += (a / c - U) * m
    say('armpit rounded, moved by', round(np.linalg.norm(U - V[him.one], axis=1).max() * 1000, 1), 'mm at most'); return U[him.same].astype(V.dtype)


def hold(want, S, fine, P):
    """The fold of the armpit belongs to the bind pose, a raised arm has another one: there the skin follows the smooth mesh and keeps only its grain. Nowhere does the relief lean over by more than about 42 degrees."""
    m = pit(P, .072, .030)[:, None]; want = unit(want * (1 - m) + S.bend(fine * .6) * m) if m.any() else want
    c = (want * S.N).sum(1).clip(-1, 1); lean = np.arccos(c); top = np.radians(32); less = np.where(lean > top, top + np.tanh((lean - top) / .30) * .17, lean); side = unit(want - S.N * c[:, None])
    return np.where((lean > top)[:, None], S.N * np.cos(less)[:, None] + side * np.sin(less)[:, None], want).astype(F)


def bake(him, name, t, flat, tall, V, Nn, shade, vein, neck):
    S0, S1 = Sheet(him.v, t, flat, him.n, SIZE_, tall), Sheet(V, t, flat, Nn, SIZE_, tall); uv = S0.read(him.uv); use = [i for i in range(len(BONES)) if him.w[t.ravel(), i].max() > .02]; w = np.zeros((len(uv), len(BONES)), F); w[:, use] = S0.read(him.w[:, use].astype(F))
    b, f, M = sculpt(him, S0.P, uv, w, vein, S0.N); h = b + f; texture(name + '_normal', S1.normal(hold(S0.bend(h), S1, f, S0.P))); say(name, 'covers', S0.mask.mean().round(3), 'sculpted')
    # shade: closed corners of the body, then the creases of the relief itself, from pores to the furrows between muscles
    mean, near = S0.read(neck).T; ao = S0.read(shade)[:, 0]; full = S0.full(h.astype(F)); m = S0.mask.astype(F); k = SIZE_ / 4096; cav, rim = np.zeros(len(h), F), np.zeros(len(h), F); small = S0.full(f.astype(F))
    for r, a in ((3 * k, 1200.), (11 * k, 420.)) if name == 'skin_head' else ((2 * k, 900.), (6 * k, 420.)): g = gaussian_filter(full, r) / np.maximum(gaussian_filter(m, r), .05); cav += np.clip((full - g)[S0.mask] * a, -.5, .3); g = gaussian_filter(small, r) / np.maximum(gaussian_filter(m, r), .05); rim += np.clip((small - g)[S0.mask] * a, -.5, .3)
    cav = rim + (cav - rim) * join(S0.P, .012); g = gaussian_filter(full, 36 * k) / np.maximum(gaussian_filter(m, 36 * k), .05)          # the blur leans to one side where a picture ends: there only the pores count, not the slope of the big forms
    if name == 'skin': cav += np.clip((full - g)[S0.mask] * 70., -.5, .3) * (1 - near)
    cav += np.clip((h - mean) * 70., -.5, .3) * near; cav = even(S0, him, flat, cav); paint(him, name, S0, S1, flat, uv, w, h, cav, ao, M); say(name, 'painted')


def strands(S0, him, flat, chance, flow, count, long, seed, curl=.35):
    """Short body hairs, drawn one by one into the picture. Gives how much hair lies over every covered texel."""
    rng = np.random.default_rng(seed); t = S0.tri; v = him.v; a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; k = np.linalg.norm(np.cross(b - a, c - a), axis=1) * chance
    if k.sum() <= 0: return np.zeros(S0.mask.sum(), F)
    i = rng.choice(len(t), count, p=k / k.sum()); s = np.sqrt(rng.random(count))[:, None]; r = rng.random(count)[:, None]; mixy = lambda x: x[t[i, 0]] * (1 - s) + x[t[i, 1]] * s * (1 - r) + x[t[i, 2]] * s * r; p, u, n = mixy(v), mixy(flat), unit(mixy(him.n))
    d = flow(p, i) + rng.normal(0, .30, (count, 3)); d = unit(d - n * (d * n).sum(1, keepdims=True)); e = np.cross(n, d); Pu, Pv = S0.Pu[i], S0.Pv[i]; A, B, C = (Pu * Pu).sum(1), (Pu * Pv).sum(1), (Pv * Pv).sum(1); det = np.maximum(A * C - B * B, 1e-12)
    way = lambda x: np.stack([(C * (Pu * x).sum(1) - B * (Pv * x).sum(1)) / det, (A * (Pv * x).sum(1) - B * (Pu * x).sum(1)) / det], 1); L = long * (.55 + .8 * rng.random(count))[:, None]; bend = rng.normal(0, curl, count)[:, None]; D, E = way(d) * L, way(e) * L * bend
    fine_ = 2 if S0.w >= 4096 else 4; W_, H_ = S0.w * fine_, S0.h * fine_; pts = np.stack([u + D * x + E * x * x for x in np.linspace(0, 1, 6)], 1) * [W_, H_]; img = np.zeros((H_, W_), np.uint8); q = np.round(pts * 16).astype(np.int32)
    for g, val in enumerate((120, 165, 210, 250)): cv2.polylines(img, list(q[g::4]), False, val, 1, cv2.LINE_AA, 4)
    return cv2.resize(img, (S0.w, S0.h), interpolation=cv2.INTER_AREA)[S0.mask].astype(F) / 255 * (1.35 if fine_ == 2 else 2.)


def paint(him, name, S0, S1, flat, uv, w, h, cav, ao, M):
    P, N, n = S0.P, S0.N, len(uv); up = pit(P, .125, .045); ao = ao + (1 - ao) * .75 * up; cav = cav * (1 - .75 * up)          # the shade under the arm belongs to the bind pose, a raised arm shows it as a grey patch
    face, scalp, body, H = M['face'], M['scalp'], M['body'], M['H']; mix = lambda a, b, t: a + (np.asarray(b, F) - a) * np.clip(t, 0, 1)[:, None]; rgb = lambda *c: np.array(c, F) / 255; hand, fore, arm, trunk = M['hand'], M['fore'], M['arm'], M['trunk']
    c = np.tile(rgb(184, 144, 121), (n, 1)); lo, mid, hi = noise(P, .16, 4, seed=40), noise(P, .035, 4, seed=41), noise(P, .009, 3, seed=42)
    # ---- blood and sun: tanned to the sleeves of a work shirt, paler on the trunk and inside of the arms
    red, tan = rgb(178, 97, 81), rgb(146, 102, 78); outer = smooth(-.55, .65, N[:, 1]); away = np.abs(P[:, 2]); sleeve = smooth(.33, .40, away + .012 * mid) * (arm + fore + hand) ; tanned = sleeve * (.24 + .40 * outer) + .30 * smooth(1.57, 1.63, P[:, 1]) * (1 - H) * (1 - sleeve) + .20 * smooth(1.50, 1.58, P[:, 1]) * smooth(.12, .02, away) * trunk + .16 * outer * (trunk + arm)
    c = mix(c, rgb(202, 158, 134), .42 * (1 - H) * (1 - tanned * 2).clip(0, 1) * (1 - outer * .5)); c = mix(c, tan, tanned + .20 * lo * (1 - .4 * H)); c = mix(c, red, .10 + .17 * mid.clip(0) + .10 * lo); c = mix(c, tan, .22 * H)
    if (H < 1).any():                                      # uneven like real skin: warm patches, a faint net of blood, yellow over bone, purple in the furrows
        net = np.abs(noise(P, .026, 3, seed=43)); c = mix(c, rgb(170, 92, 80), .30 * (1 - H) * (1 - smooth(.02, .16, net)) * smooth(-.1, .5, noise(P, .11, 2, seed=44))); c = mix(c, rgb(196, 112, 88), .34 * (1 - H) * smooth(.12, .55, noise(P, .070, 4, seed=45))); c = mix(c, rgb(206, 166, 118), .22 * (1 - H) * smooth(.10, .50, noise(P, .085, 3, seed=46)))
        speck = noise(P, .0042, 2, seed=47); c *= (1 + .035 * speck * (1 - H))[:, None]; c = mix(c, rgb(140, 78, 70), (1 - H) * smooth(.0004, .0040, -M['muscle']) * .30); c = mix(c, rgb(214, 162, 134), (1 - H) * smooth(.0012, .0050, M['muscle']) * .22)
        c = mix(c, rgb(176, 96, 78), .35 * smooth(.60, .95, N[:, 1]) * (trunk + arm) * smooth(.09, .12, away) * (.6 + mid) * (1 - H)); c = mix(c, rgb(190, 122, 102), .62 * M['palm'] * hand); c = mix(c, rgb(214, 172, 132), .30 * M['palm'] * hand * smooth(.0, .5, noise(P, .018, 2, seed=48)))
        ny = M['nipple']; c = mix(c, rgb(140, 84, 72) * (1 + .12 * hi[:, None]), .86 * ny); c = mix(c, rgb(98, 54, 46), .75 * M['navel'] ** 1.5); c = mix(c, rgb(222, 178, 158), .55 * M['marks'])
    c = mix(c, red, .55 * M['elbow']); c *= (1 + .055 * mid + .035 * hi)[:, None]
    u, v = uv[:, 0], uv[:, 1]; s = np.abs(u - .25); edge = join(P); g = lambda x0, y0, rx, ry: np.exp(-((s - x0) / rx) ** 2 - ((v - y0) / ry) ** 2) * face * edge
    c = mix(c, rgb(196, 138, 108), .5 * H)
    if face.any(): ao = np.maximum(ao, .84 * smooth(.12, .55, g(.066, .131, .036, .017)))          # the upper lid hides in its fold while the eye is open, a closed lid shows that shade as dark spots
    if face.any():
        blood = .44 * g(0, .205, .032, .030) + .42 * g(.085, .205, .042, .034) + .34 * g(0, .365, .05, .03) + .26 * g(.06, .07, .09, .04) + .28 * g(.10, .150, .03, .02) + .54 * g(.215, .185, .05, .07); c = mix(c, rgb(178, 80, 62), blood * (.62 + .45 * mid)); c = mix(c, rgb(205, 156, 116), .30 * g(0, .045, .11, .035))
        thread = np.abs(noise(P, .0065, 3, seed=50)); c = mix(c, rgb(158, 48, 42), (1 - smooth(.0, .055, thread)) * (.30 * g(.075, .200, .040, .028) + .26 * g(.018, .205, .022, .022)))      # burst little vessels
        c = mix(c, rgb(126, 74, 70), .55 * g(.066, .158, .030, .012) + .35 * g(.066, .128, .036, .010)); c = mix(c, rgb(150, 66, 58), .75 * g(.066, .1425, .036, .0055)); c = mix(c, rgb(164, 74, 62), .5 * g(.043, .1435, .0045, .0045)); c = mix(c, rgb(96, 36, 30), 1.1 * g(.020, .2275, .012, .0045))
        lips = M['lips']; c = mix(c, rgb(150, 82, 72) * (1 + .10 * hi[:, None]), lips * .80); c = mix(c, rgb(92, 42, 38), lips * np.exp(-((v - .285) / .014) ** 2) * .9); M['slit'] = lips * np.exp(-((v - .285) / .0165) ** 2)
    c = mix(c, rgb(158, 88, 70), .36 * M['joint']); scab = M['scab'] = M['joint'] * smooth(.30, .48, noise(P, .0060, 3, seed=97)) * (cells(P, .021, 98)[:, 2] > .50); c = mix(c, rgb(96, 42, 34), .62 * scab)
    # ---- veins shine through blue green, freckles, moles, sun spots, little burns from flying sparks. No veins in the middle of the face; where the head picture ends they are as strong as in the body picture, so that a vein crosses the join
    c = mix(c, rgb(108, 101, 101), .40 * M['vein'] * np.where(body | (s > .12), 1, 1 - edge)); fr = cells(P, .0062, 60); on_ = smooth(1.48, 1.58, P[:, 1]) * .8 * trunk + .55 * fore + .4 * hand + .8 * arm + .5 * H; c = mix(c, rgb(128, 78, 52), .42 * (1 - smooth(.07, .19, fr[:, 0])) * (fr[:, 2] > .66) * on_.clip(0, 1) * (.5 + lo).clip(0, 1)); mo = cells(P, .062, 61); c = mix(c, rgb(74, 44, 34), .88 * (1 - smooth(.017, .030, mo[:, 0])) * (mo[:, 2] > .55)); sp = cells(P, .021, 62); c = mix(c, rgb(150, 96, 66), .28 * (1 - smooth(.12, .22, sp[:, 0] + .05 * hi)) * (sp[:, 2] > .72) * on_.clip(0, 1))
    if (H < 1).any(): sk = cells(P, .034, 64); r_ = sk[:, 0] + .03 * hi; there = (sk[:, 2] > .74) * (fore + hand + .6 * arm + .6 * trunk * smooth(1.30, 1.45, P[:, 1])).clip(0, 1) * (1 - H); c = mix(c, rgb(216, 164, 146), .62 * (1 - smooth(.045, .075, r_)) * there); c = mix(c, rgb(132, 70, 54), .50 * np.exp(-((r_ - .088) / .020) ** 2) * there)
    # ---- scars and burn
    c = mix(c, rgb(214, 158, 138), .80 * M['scar']); b = M['burn']; pale = noise(P, .017, 3, seed=63); patch = noise(P, .040, 3, seed=66); c = mix(c, rgb(188, 118, 100), b * .62); c = mix(c, rgb(222, 178, 158), b * smooth(.05, .50, patch) * .55); c = mix(c, rgb(146, 78, 66), b * smooth(.05, .50, -patch) * .45); c = mix(c, rgb(224, 182, 162), b * M['web'] * .30); c = mix(c, rgb(136, 88, 68), .26 * np.exp(-((b - .4) / .25) ** 2) * (M['zone'] > .02) * smooth(-.2, .5, pale))
    # ---- nails, hair on arms, chest and belly
    streak = noise(P * [1, 1, 1], .0032, 2, seed=77); c = mix(c, rgb(120, 62, 50), .30 * hand * smooth(.05, .50, noise(P, .0085, 3, seed=78))); c = mix(c, rgb(206, 158, 122), .28 * hand * smooth(.10, .50, noise(P, .0125, 3, seed=79)))          # blotched: blood and calluses
    c = mix(c, rgb(70, 48, 39), .62 * M['line']); c = mix(c, rgb(184, 130, 108) * (1 + .10 * streak[:, None]), .72 * M['nail']); c = mix(c, rgb(212, 176, 156), .50 * M['moon']); c = mix(c, rgb(210, 166, 146), .42 * M['rind']); c = mix(c, rgb(60, 44, 36), .84 * M['quick'].clip(0, 1))
    if body.any():
        t = S0.tri; tc, tw, tn = him.v[t].mean(1), him.w[t].mean(1), unit(him.n[t].mean(1)); fur = np.zeros(n, F)
        for k_, S in enumerate('RL'):
            z = 1 if S == 'R' else -1; R = him.R[IX['fore' + S]]; hurt = np.zeros(len(t)) + (S == 'L') * smooth(.52, .62, -tc[:, 2]); f_ = share(tw, 'fore' + S); top = smooth(-.75, .35, tn[:, 1])
            fur = np.maximum(fur, strands(S0, him, flat, f_ * (.12 + top) * (1 - .85 * hurt), lambda p, i: np.tile(-R[:, 1] + .45 * np.array([-1, 0, 0]), (len(p), 1)), 9500, .0085, 100 + k_, .22)); fur = np.maximum(fur, .75 * strands(S0, him, flat, share(tw, 'arm' + S) * smooth(.33, .46, np.abs(tc[:, 2])) * (.1 + top), lambda p, i: np.tile(-R[:, 1] + .3 * np.array([-1, 0, 0]), (len(p), 1)), 900, .007, 102 + k_))
            fur = np.maximum(fur, .8 * strands(S0, him, flat, share(tw, 'hand' + S) * smooth(.2, .8, tn[:, 1]) * (tc[:, 0] < -.05), lambda p, i: np.tile(-R[:, 1], (len(p), 1)), 420, .008, 104 + k_))
        for k_, S in enumerate('RL'): R = him.R[IX['hand' + S]]; fur = np.maximum(fur, .8 * strands(S0, him, flat, share(tw, *[f'{f_}1{S}' for f_ in FINGERS[1:]]) * smooth(.3, .8, tn[:, 1]), lambda p, i: np.tile(-R[:, 1], (len(p), 1)), 520, .0055, 106 + k_, .25))
        front = smooth(.02, .07, tc[:, 0]) * share(tw, 'root', 'waist', 'chest'); y, a = tc[:, 1], np.abs(tc[:, 2]); flow = lambda p, i: np.stack([p[:, 0] * 0, -.55 - .9 * smooth(1.42, 1.38, p[:, 1]), -.8 * np.sign(p[:, 2]) * smooth(.0, .03, np.abs(p[:, 2])) * smooth(1.38, 1.42, p[:, 1])], 1)
        fur = np.maximum(fur, strands(S0, him, flat, front * smooth(1.39, 1.44, y) * smooth(1.585, 1.53, y) * (np.exp(-(a / .055) ** 2) + .28 * np.exp(-((a - .135) / .05) ** 2 - ((y - 1.45) / .05) ** 2)), flow, 9500, .0095, 110, .6)); fur = np.maximum(fur, strands(S0, him, flat, front * smooth(1.42, 1.38, y) * (np.exp(-(a / .012) ** 2) + .55 * np.exp(-(a / .055) ** 2 - ((y - 1.12) / .07) ** 2)), flow, 3000, .0085, 111, .8)); fur = np.maximum(fur, .6 * strands(S0, him, flat, smooth(.0, .06, -tc[:, 0]) * share(tw, 'chest', 'neck') * smooth(1.50, 1.60, y) * np.exp(-((a - .07) / .07) ** 2), lambda p, i: np.tile(np.array([0, -1., 0]), (len(p), 1)), 700, .010, 112))
        c = mix(c, rgb(84, 60, 47), .40 * fur * (1 - .8 * b)); M['fur'] = fur
    # ---- beard shadow and clipped hair
    try:
        import hairmap; q = P; bd, tp, sh, br = np.zeros(n, F), np.zeros(n, F), np.zeros(n, F), np.zeros(n, F); f = face | scalp
        if f.any(): bd[f], tp[f], sh[f], br[f] = (fn(q[f], uv[f]) * edge[f] for fn in (hairmap.beard, hairmap.top, hairmap.shaved, hairmap.brow))
        ground = np.zeros(n, F); drawn = np.zeros(n, F)
        if f.any():
            ground[f] = hairmap.under(q[f], uv[f]); t = S0.tri; tc = him.v[t].mean(1); tu = him.uv[t].mean(1); turn = hairmap.frame()[0]; face_way = lambda p, i: hairmap.way(hairmap.home(p), tu[i], unit(him.n[t[i]].mean(1)) @ turn.T) @ turn
            for fn, count, long, k_, seed in ((hairmap.beard, 30000, .0062, 1., 120), (hairmap.brow, 3200, .0075, 1., 121), (hairmap.shaved, 60000, .0016, .75, 122), (hairmap.top, 16000, .0090, 1., 123)): drawn = np.maximum(drawn, k_ * strands(S0, him, flat, fn(tc, tu) ** 1.3, face_way, count, long, seed, .5))
        dots = cells(P, .00095, 70); follicle = (1 - smooth(.10, .34, dots[:, 0])) * np.clip(.7 * bd + .8 * sh, 0, 1); hairy = np.clip(ground * .86 + (1 - ground * .7) * np.maximum(.62 * drawn, .45 * follicle), 0, 1) * (1 - .92 * M['scar']) * edge; M['stub'] = hairy          # nothing grows on a scar
        c = mix(c, rgb(104, 84, 76), .30 * bd + .26 * sh); c = mix(c, rgb(38, 27, 21), hairy); M['shorn'] = np.maximum(sh, tp)          # shaved sides and the skin under the top hair, which shows through at the thin rim
    except ImportError: say('no hair map yet'); M['stub'] = M['shorn'] = np.zeros(n, F)
    # ---- dirt of the foundry: soot in the creases, smears, oil
    soot = smooth(.12, .62, noise(P, .085, 5, seed=80) + .30 * noise(P, .012, 3, seed=81)) * (.50 + .30 * fore + .62 * hand + .02 * H) * (1 - .8 * up); c = mix(c, rgb(62, 50, 44), .46 * soot); c = mix(c, rgb(70, 48, 40), np.clip(-cav, 0, 1) * (.42 + .25 * H - .16 * hand) * (1 - .6 * M['burn'])); c *= (1 - .17 * M['pore'])[:, None]; c *= (1 + .16 * cav.clip(0, .5))[:, None]; c *= (.72 + .28 * smooth(.1, .75, ao))[:, None]
    c *= np.array([.975, 1.03, .985], F)          # weathered, not pink: the light under the skin adds red of its own
    texture(name + '_colour', S0.colour(c.clip(.02, 1), linear=False))
    # ---- shine: oily forehead, nose, shoulders; dull soot; matt burn
    rough = np.full(n, .50, F) + .05 * mid + .05 * hi; oil = .6 * g(0, .055, .11, .035) + .8 * g(0, .19, .022, .05) + .25 * g(.095, .190, .030, .02) + .5 * g(0, .35, .04, .025) + .6 * (1 - H) * smooth(.2, .9, N[:, 1]) * (1 - hand) + .35 * trunk * smooth(.05, .15, P[:, 0]); rough -= .12 * oil.clip(0, 1.2); rough = rough - .03 * H; rough += .16 * soot - .14 * M['lips'] - .08 * M['scar'] + .05 * b + .22 * M['stub'] + .08 * M['pore'] - .16 * M['nail'] * (1 - M['quick']) + .10 * M['palm'] * hand + .05 * M['joint'] + .16 * M['scab'] - .05 * M['marks'] + .16 * M['shorn']; rough += .10 * np.clip(-cav, 0, 1) + .35 * M.get('slit', 0)
    occ = np.clip(ao * (1 + cav.clip(-.75, 0)) * (1 - .8 * M.get('slit', 0)) * (1 - .5 * M['navel']) * (1 - .40 * M['stub']), .05, 1); texture(name + '_orm', S0.colour(np.stack([occ, rough.clip(.24, .85), np.zeros(n)], 1), linear=False))
    # ---- mask: thin flesh, where sweat gathers, veins
    ear = g(.215, .185, .045, .07); tips = sum(np.exp(-(np.linalg.norm(P - him.P[IX[f'{f_}4{S}']], axis=1) / .020) ** 2) for f_ in FINGERS for S in 'RL'); web = sum(np.exp(-(np.linalg.norm(P - him.P[IX[f'{f_}2{S}']], axis=1) / .020) ** 2) for f_ in FINGERS for S in 'RL') * hand; thin = .22 + .20 * ear + .38 * g(.030, .222, .016, .014) + .35 * g(.066, .14, .035, .012) + .30 * M['lips'] + .45 * tips + .22 * web + .10 * hand
    wet = .22 + .28 * g(0, .06, .13, .04) + .35 * g(.13, .10, .03, .05) + .4 * g(0, .24, .05, .012) + .45 * np.clip(-cav, 0, 1) * (1 - .8 * H) + .35 * np.exp(-(P[:, 2] / .03) ** 2) * trunk + .25 * smooth(1.55, 1.62, P[:, 1]) * (1 - H)
    wet = wet * (1 - .9 * M['shorn'])          # skin with hair on it is dull all over the scalp: a film of sweat below the thin rim of the top hair shimmered grey
    texture(name + '_mask', S0.colour(np.stack([thin.clip(0, 1), wet.clip(0, 1), M['vein'].clip(0, 1)], 1), linear=False))


if __name__ == '__main__': main()
