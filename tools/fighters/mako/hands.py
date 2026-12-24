"""Mako's hand wraps (strips of dirty cotton, built on the skin of his own hands) and the bent steel plate over the knuckles.
Hand space: y up the arm (fingers hang along -y), x to the index finger, z out of the back of the hand (right hand; the left is its mirror),
drawn for a hand with 13.6 cm from wrist to middle knuckle: base() turns and scales the hand of the body to that, so all numbers below fit any hand."""
import sys
from scipy.spatial import cKDTree
from kit import *

BONES, IX = joints()
LIFT = .0032                    # how far the cloth lies over the skin
CUFF = -.31                     # how far up the forearm it goes (share of the bone)
KNOB = ['index', 'middle', 'ring', 'pinky']
THREADS, FRAY = 24, 28           # loose threads at the end on the forearm and around the fingers, one hand


def base():
    """The body and the way into hand space. d['hand'] holds the way back: place of the wrist, directions, size."""
    d = load('body'); o = d['P'][IX['handR']]; to = d['P'][IX['middle1R']]; long = np.linalg.norm(to - o); y = unit(o - to); x = d['P'][IX['index1R']] - d['P'][IX['pinky1R']]; x = unit(x - y * (x @ y)); z = np.cross(x, y); a = np.arcsin(.0122 / .1358)
    R = np.stack([x, y * np.cos(a) - z * np.sin(a), z * np.cos(a) + y * np.sin(a)], 1); k = long / .1358; d['hand'] = (o, R, k); return d, lambda p: (p - o) @ R / k


def back(d, p): o, R, k = d['hand']; return p * k @ R.T + o


def finer(v, q, w):
    """One step of smooth subdivision (Catmull and Clark) for squares and for triangles, which carry their last corner twice. w goes along."""
    X = np.concatenate([v, w], 1).astype(float); n, m = len(X), len(q); lone = q[:, 2] == q[:, 3]; use = np.ones((m, 4), bool); use[lone, 3] = False; face = (X[q] * use[..., None]).sum(1) / use.sum(1)[:, None]; nxt = np.roll(q, -1, 1); nxt[lone, 2] = q[lone, 0]
    a, b, f = q[use], nxt[use], np.repeat(np.arange(m), 4).reshape(m, 4)[use]; u, inv, cnt = np.unique(np.minimum(a, b) * n + np.maximum(a, b), return_inverse=True, return_counts=True); inv = inv.reshape(-1); e0, e1 = u // n, u % n; mid = (X[e0] + X[e1]) / 2; near = np.zeros_like(mid); np.add.at(near, inv, face[f]); edge = np.where((cnt == 2)[:, None], (X[e0] + X[e1] + near) / 4, mid)
    val = np.maximum(np.bincount(np.r_[e0, e1], minlength=n), 1)[:, None]; mids, fs = np.zeros_like(X), np.zeros_like(X); np.add.at(mids, e0, mid); np.add.at(mids, e1, mid); np.add.at(fs, a, face[f]); new = (fs / np.maximum(np.bincount(a, minlength=n), 1)[:, None] + 2 * mids / val + (val - 3) * X) / val
    rim = cnt == 1; s, c = np.zeros_like(X), np.bincount(np.r_[e0[rim], e1[rim]], minlength=n)[:, None]; np.add.at(s, e0[rim], X[e1[rim]]); np.add.at(s, e1[rim], X[e0[rim]]); new = np.where(c == 2, .75 * X + .125 * s, np.where(c > 0, X, new))
    e = np.zeros((m, 4), int); e[use] = inv; before = np.roll(e, 1, 1); before[lone, 0] = e[lone, 2]; Q = np.stack([q, n + e, np.repeat(n + len(u) + np.arange(m), 4).reshape(m, 4), n + before], -1)[use]; X = np.concatenate([new, edge, face]); return X[:, :3], Q, X[:, 3:]


def skin(names=('hand', 'fore', 'thumb1', 'thumb2', 'index1', 'middle1', 'ring1', 'pinky1'), times=2):
    """The right hand and forearm as a finer mesh in hand space: points, quads, weights."""
    d, H = base(); q, w, v = d['q'], d['w'], H(d['v']); keep = np.isin(w.argmax(1), [IX[n + 'R'] for n in names]); q = q[keep[q].all(1)]; used, inv = np.unique(q, return_inverse=True); v, q, w = v[used], inv.reshape(-1, 4), w[used].astype(float)
    for _ in range(times): v, q, w = finer(v, q, w)
    return fuller(v, q, w, H), q, w, d, H


def fuller(v, q, w, H):
    """Hand and forearm moved out to the finished skin (part_torso, if it is there already): its muscles are fuller than those of the plain body, and everything here must lie on top of them."""
    if not os.path.exists(os.path.join(CACHE, 'part_torso.npz')): return v
    import trimesh
    s = load('part_torso'); p, t = H(s['v']), tris(q); near = (p.min(0) * 0 + (p > v.min(0) - .03) * (p < v.max(0) + .03)).all(1); mesh = trimesh.Trimesh(p, s['tri'][near[s['tri']].all(1)], process=False); n = normals(v, t); at, far, _ = trimesh.proximity.closest_point(mesh, v)
    arm = np.clip(1.4 * w[:, [IX['foreR'], IX['handR'], IX['armR']]].sum(1) - .2, 0, 1); out = np.where(far < .014, ((at - v) * n).sum(1), 0).clip(0, .0026 + .0074 * arm); say('finished skin over the plain body, mm: fingers', (out[arm < .1].mean() * 1000).round(2) if (arm < .1).any() else '-', 'arm', (out[arm > .9].mean() * 1000).round(2)); e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); deg = np.maximum(np.bincount(e[:, 0], minlength=len(v)), 1)
    for _ in range(6): out = np.maximum(.5 * out + .5 * np.bincount(e[:, 0], out[e[:, 1]], len(v)) / deg, out - .0004)
    return v + n * out[:, None]


def reach(v, d, H):
    """How far each point may be covered: > 0 inside the wraps. Ends on the forearm, past the knuckles and at the thumb."""
    e = H(d['P'][IX['foreR']]); up = unit(e); arm = v @ up / np.linalg.norm(e); lim = (.317 - arm) * np.linalg.norm(e); out = lim                       # metres left on the forearm side
    best, next_, end, torn = np.full(len(v), 9.), np.full(len(v), 9.), np.full(len(v), 9.), np.zeros(len(v))
    def ragged(k, p, s): i = unit(np.cross(k, [0, 0, 1.])); a = np.arctan2(p @ np.cross(i, k), p @ i); return .0009 * np.sin(3 * a + s * 2.1) + .0011 * np.sin(5 * a + s * 4.7) + .0007 * np.sin(8 * a + s)          # torn by hand, not cut
    for j, f in enumerate(KNOB):                                                                 # one line past the knuckles, also in the webs between the fingers
        a, b = H(d['P'][IX[f + '1R']]), H(d['P'][IX[f + '2R']]); k = unit(b - a); t = (v - a) @ k; off = np.linalg.norm(v - a - k * np.maximum(t, 0)[:, None], axis=1); m = off < best; next_ = np.where(m, best, np.minimum(next_, off)); best[m] = off[m]; end[m] = .0125 - t[m]; torn[m] = ragged(k, (v - a)[m], j + 1)
    end += torn * smooth(.0, .004, next_ - best)
    b, c = H(d['P'][IX['thumb2R']]), H(d['P'][IX['thumb3R']]); k = unit(c - b); t = (v - b) @ k; thumb = np.linalg.norm(v - b - k * np.clip(t, -.03, .06)[:, None], axis=1); out = np.where(thumb < best + .004, np.where(t > -.02, np.minimum(out, .010 - t + ragged(k, v - b, 6)), out), np.minimum(out, end)); return out


def clip(v, tri, w, val):
    """Cuts a mesh at val = 0, keeps the positive side."""
    s = val > 0; V, W, X, T, cache = list(v), list(w), list(val), [], {}
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache: t = val[a] / (val[a] - val[b]); cache[k] = len(V); V.append(v[a] + (v[b] - v[a]) * t); W.append(w[a] + (w[b] - w[a]) * t); X.append(0.)
        return cache[k]
    for t in tri:
        k = s[t]; n = k.sum()
        if n == 3: T.append(tuple(t))
        elif n: 
            r = 0
            while not (k[r] and (n == 1 or k[(r + 1) % 3])): r += 1
            a, b, c = t[r], t[(r + 1) % 3], t[(r + 2) % 3]
            if n == 1: T.append((a, cut(a, b), cut(a, c)))
            else: x, y = cut(b, c), cut(a, c); T += [(a, b, x), (a, x, y)]
    T = np.array(T); u, inv = np.unique(T, return_inverse=True); return np.array(V)[u], inv.reshape(-1, 3), np.array(W)[u], np.array(X)[u]


def relax(v, tri, times, k=.5, hold=None):
    import scipy.sparse as sp
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v),) * 2).tocsr(); A.data[:] = 1; deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)[:, None]
    for _ in range(times): m = A @ v / deg; m = v + (m - v) * k; v = m if hold is None else np.where(hold[:, None], v, m)
    return v


def rims(tri):
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]); s = {(a, b) for a, b in e.tolist()}; return np.array([(a, b) for a, b in s if (b, a) not in s])


def cloth():
    v, q, w, d, H = skin(); t = tris(q); n = normals(v, t); val = reach(v, d, H); c, tc, wc, xc = clip(v, t, w, val)
    # thinner cloth cannot follow every hollow: smooth it, then keep it off the skin
    edge = np.linalg.norm(c[tc[:, 0]] - c[tc[:, 1]], axis=1).mean(); times = int(np.clip(14 * (.0048 / edge) ** 2, 8, 70)); say('mean edge', edge.round(5), 'smoothing', times)
    n0 = normals(v, t); tree = cKDTree(v); hold = np.zeros(len(c), bool); hold[np.unique(rims(tc))] = True; s = relax(c, tc, times, .5, hold)
    for _ in range(3):
        i = tree.query(s, k=4)[1]; g = ((s[:, None] - v[i]) * n0[i]).sum(-1).max(1); s = s + unit(n0[i].mean(1)) * np.clip(LIFT * .8 - g, 0, .01)[:, None]; s = relax(s, tc, 1, .3, hold)
    i = tree.query(s, k=3)[1]; g = ((s[:, None] - v[i]) * n0[i]).sum(-1).max(1); s = s + unit(n0[i].mean(1)) * np.clip(LIFT * .9 - g, 0, .01)[:, None]; return s, tc, wc, v, t, w, d, H


def bent(d, H, v, w, M):
    """Points of the right hand in a pose (matrices seen from the hand joint): places in hand space and how each point is turned."""
    B = np.einsum('ij,jkl->ikl', w, M[:, :3], optimize=True); R = d['hand'][1]; return H(np.einsum('ikl,il->ik', B, np.c_[back(d, v), np.ones(len(v))])), R.T @ B[:, :, :3] @ R


def seen(d, H):
    """The finished skin (part_torso, if it is there already) where it stays under the border of the wraps after the packer has left out what the mask hides: points, directions, weights."""
    if not os.path.exists(os.path.join(CACHE, 'part_torso.npz')): return None
    s = load('part_torso'); p, w = H(s['v']), s['w']; near = np.isin(w.argmax(1), [IX[n + 'R'] for n in ('hand', 'fore', 'thumb1', 'thumb2', 'index1', 'middle1', 'ring1', 'pinky1', 'index2', 'middle2', 'ring2', 'pinky2')]); near[near] = (reach(p[near], d, H) > .0004); i = np.where(near)[0]; i = i[~hidden(d, H)[cKDTree(H(d['v'])).query(p[i], k=4)[1]].all(1)]; return p[i], unit(s['n'][i] @ d['hand'][1]), w[i]


def clear(V, T, P, Q):
    """Shoot out of the skin (points P, directions Q): how far each cloth point must go out so that its triangles stay over the skin."""
    a, e1, e2 = V[T[:, 0]], V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]; fn = np.cross(e1, e2); det = Q @ -fn.T; ap = P[:, None] - a[None]; tt = (ap * fn).sum(-1) / np.where(np.abs(det) < 1e-12, 1e-12, det); hit = P[:, None] + Q[:, None] * tt[..., None] - a[None]; c = np.cross(hit, Q[:, None]); dd = (np.cross(e1, e2)[None] * Q[:, None]).sum(-1); dd = np.where(np.abs(dd) < 1e-12, 1e-12, dd)
    u, v = (np.cross(hit, e2[None]) * Q[:, None]).sum(-1) / dd, (np.cross(e1[None], hit) * Q[:, None]).sum(-1) / dd; ok = (u > -.02) & (v > -.02) & (u + v < 1.02) & (np.abs(tt) < .009) & (dd > .2 * np.linalg.norm(fn, axis=1)[None]); g = np.where(ok, tt, 9.); f = g.argmin(1); g = g.min(1); bad = g < .0016; push = np.zeros(len(V))
    for j in range(3): np.maximum.at(push, T[f[bad], j], .0018 - g[bad])
    return push, bad.sum()


def low():
    import bpy
    s, t, w, sv, st, sw, d, H = cloth(); say('cloth', len(s), len(t))
    bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('w'); me.from_pydata(s.tolist(), [], t.tolist()); ob = bpy.data.objects.new('w', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    if len(t) > 1160: m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = 1160 / len(t); bpy.ops.object.modifier_apply(modifier='d')
    me = ob.data; me.calc_loop_triangles(); V = np.array([x.co for x in me.vertices]); T = np.array([x.vertices for x in me.loop_triangles])
    # the simplified cloth must stay over the skin: shoot out of the skin, push the triangle that lies too deep
    cage, q = H(d['v']), d['q']; use = np.unique(q); cn = normals(cage, tris(q)); P, Q = np.concatenate([sv, cage[use]]), np.concatenate([normals(sv, st), cn[use]]); m = reach(P, d, H) > .004; P, Q = P[m], Q[m]; near = cKDTree(V).query(P)[0] < .03; P, Q = P[near], Q[near]
    k, i = cKDTree(s).query(V, k=3); g = 1 / np.maximum(k, 1e-5); W = (w[i] * g[..., None]).sum(1) / g.sum(1, keepdims=True); W /= W.sum(1, keepdims=True)
    for _ in range(6): push, k = clear(V, T, P, Q); V = V + normals(V, T) * np.minimum(push, .004)[:, None]
    # the same in a fist and with open fingers, but only for skin near the border: what lies deeper is not drawn (see hidden). Finger sides that press on each other do not count.
    # The push is shared with the neighbours, so that the cloth swells and never shows single points
    deep, sn = reach(sv, d, H), normals(sv, st); kx = [H(d['P'][IX[f + '1R']])[0] for f in KNOB]; side = np.abs(sn[:, 0]) > .55; outer = (sv[:, 0] > kx[0]) & (sn[:, 0] > 0) | (sv[:, 0] < kx[3]) & (sn[:, 0] < 0); soft = (sw[:, [IX['handR'], IX['foreR']]].sum(1) < .97) & (deep > .0006) & (deep < .012) & (~side | outer | (sv[:, 1] > -.10)); left = [int(k)]
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]]); deg = np.maximum(np.bincount(e[:, 0], minlength=len(V)), 1)
    best = (1e9, V)
    for r in range(6):
        was, now = V, 0
        for M in fists(d)[1:3]:
            p, _ = bent(d, H, sv, sw, M); c, B = bent(d, H, V, W, M); push, k = clear(c, T, p[soft], normals(p, st)[soft]); push = np.minimum(push, .0025)
            for _ in range(2): push = np.maximum(push, .75 * np.bincount(e[:, 0], push[e[:, 1]], len(V)) / deg)
            N = normals(V, T); go = np.linalg.solve(B, (normals(c, T) * push[:, None])[..., None])[..., 0]; V = V + N * np.clip((go * N).sum(1), 0, .0025)[:, None]; left.append(int(k)); now += int(k)
        best = min(best, (now, was), key=lambda a: a[0])
    V = best[1]                  # the calmest round: more pushing makes the cloth swell into itself
    real, rest, best = seen(d, H), [], (1e9, V)
    for r in range(7 if real else 0):
        was, now = V, []
        for M in fists(d):
            p, C = bent(d, H, real[0], real[2], M); c, B = bent(d, H, V, W, M); push, k = clear(c, T, p, unit(np.einsum('ikl,il->ik', C, real[1]))); push = np.minimum(push, .0020)
            for _ in range(2): push = np.maximum(push, .7 * np.bincount(e[:, 0], push[e[:, 1]], len(V)) / deg)
            N = normals(V, T); go = np.linalg.solve(B, (normals(c, T) * push[:, None])[..., None])[..., 0]; V = V + N * np.clip((go * N).sum(1), 0, .0020)[:, None]; now.append(int(k))
        rest.append(now); best = min(best, (sum(now), was), key=lambda a: a[0])
    if real: V = best[1]
    say('finished skin under the border:', len(real[0]) if real else 'not there yet', 'points, close or through per round (rest, fist, open)', rest)
    say('skin under the cloth, points still close at rest and in the poses', left); N = normals(V, T); V0 = V; at, mid, e_, f_ = seat(V, T, W, d, H); a, b = (V - mid) @ e_, (V - mid) @ f_; q = np.stack([np.abs(a) - HALF, np.abs(b) - DEEP], 1); gap = np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0)
    V = V + N * (.0021 * np.exp(-((gap - .0035) / .0045) ** 2) * (N[:, 2] > .25) - .0008 * smooth(-.002, -.006, gap) * (N[:, 2] > .25))[:, None]; N = normals(V, T)
    # thick edge: the border turns in to the skin
    r = rims(T); N0, T0, W0 = N, T, W; b = np.unique(r); ix = {k_: len(V) + j for j, k_ in enumerate(b)}; V2 = np.concatenate([V, V[b] - N[b] * (LIFT + .0012)]); T2 = [T]; side = []
    for a, c in r: side += [(c, a, ix[a]), (c, ix[a], ix[c])]
    T2 = np.concatenate([T, np.array(side)]); W2 = np.concatenate([W, W[b]]); import xatlas
    vm, idx, uv = xatlas.parametrize(V2.astype(F), T2.astype(np.uint32), np.concatenate([N, N[b]]).astype(F)); uv = np.array(uv) * [.985, .965] + .0075; say('low', len(idx), 'charts ok'); V, T, N, W = V2[vm], idx.astype(int), np.concatenate([N, N[b]])[vm], W2[vm]
    # loose threads around the end on the forearm: thin blades that lie on the arm. They share the lowest strip of the picture
    up = unit(H(d['P'][IX['foreR']])); every, rng, tree, n0, slot = r, np.random.default_rng(3), cKDTree(sv), normals(sv, st), THREADS + FRAY; tv, tn, tu, tw, tq = [], [], [], [], []
    def seam(r): along = V2[r[:, 1]] - V2[r[:, 0]]; size = np.linalg.norm(along, axis=1); return unit(along), size
    def lay(p, h): m = tree.query(p)[1]; return p + n0[m] * (h - (p - sv[m]) @ n0[m]), m                  # h metres over the skin
    def loose(r, way, at_, long, wide, turn_, first):
        i = r[at_]; along = unit(V2[i[1]] - V2[i[0]]); n = unit(N0[i].mean(0)); o = V2[i[0]] + (V2[i[1]] - V2[i[0]]) * rng.uniform(.1, .9); go = unit(way + along * rng.normal(0, .45)); far = unit(go + along * rng.normal(0, turn_)); mid_, a = lay(o + go * long * .5, rng.uniform(.0024, .0036)); tip, b = lay(mid_ + far * long * .5, rng.uniform(.0007, .0034)); w_ = unit(np.cross(n, go)) * wide; j = len(tv); u = (first + .15) / slot
        tq.append([(j, j + 1, j + 3), (j, j + 3, j + 2), (j + 2, j + 3, j + 4)]); tv.extend([o + w_ - n * .0006 - go * .0015, o - w_ - n * .0006 - go * .0015, mid_ + w_ * .85, mid_ - w_ * .85, tip]); tn.extend([n, n, unit(n + n0[a]), unit(n + n0[a]), unit(n + n0[b])]); tu.extend([(u, .9835), (u + .7 / slot, .9835), (u + .05 / slot, .9905), (u + .65 / slot, .9905), (u + .35 / slot, .998)]); tw.extend([W2[i[0]], W2[i[0]], sw[a], sw[a], sw[b]])
    r = every[(V2[every] @ up).min(1) > .05]; along, size = seam(r)
    for k, i in enumerate(rng.choice(len(r), THREADS, False, size / size.sum())): loose(r, up, i, rng.uniform(.005, .012), rng.uniform(.00026, .00042), 1., k)
    # and around the fingers: 3 to 6 mm, mostly where a fist shows them. They move with the skin they lie on
    r = every[(V2[every] @ up).max(1) < 0]; along, size = seam(r); m = N0[r].mean(1); shown = np.where((m[:, 2] > -.35) | (m[:, 0] > .6) & (V2[r[:, 0], 0] > .02) | (m[:, 0] < -.6) & (V2[r[:, 0], 0] < -.03), 1, .10) * size
    for k, i in enumerate(rng.choice(len(r), FRAY, False, shown / shown.sum())): loose(r, np.cross(along[i], unit(m[i])), i, rng.uniform(.0040, .0068), rng.uniform(.00026, .00042), .9, THREADS + k)
    q, tv, tn = np.array([x for y in tq for x in y]), np.array(tv), np.array(tn); q = facing(tv, tn, q); return np.concatenate([V, tv]), np.concatenate([T, q + len(V)]), np.concatenate([uv, tu]), np.concatenate([W, tw]), np.concatenate([N, tn]), sv, st, d, H, V0, T0, W0, (at, mid, e_, f_)


def paint(V, T, U, N, sv, st, d, H, more, size=1024):
    S = Sheet(V, T, U, N, size); P = S.P; n = lambda s, o, seed, k=(1, 1, 1): noise(P * np.array(k, F), s, o, .55, seed); kn = np.array([H(d['P'][IX[f + '1R']]) for f in KNOB]); el = H(d['P'][IX['foreR']]); up = unit(el)
    # strips, one winding over the other. Each: along (how far across the strip direction), around (along the strip), where it lies
    x, y, z = P.T; aw = P @ up; ang = np.arctan2(z + .004, x - .002); wob = .0020 * n(.05, 2, 1)
    layers = [(y + .01125 * (ang / np.pi) + wob + .10 * x, ang * .040, .0225, np.ones(len(P)), -.0800 * np.pi),                                                    # around the palm
              (y * .80 + x * .60 + .0060 * (ang / np.pi) + wob, ang * .042, .0260, smooth(-.0055, -.0025, z) * smooth(-.115, -.105, y) * smooth(-.012, -.022, y), .37),          # over the back of the hand, one way
              (y * .82 - x * .57 - .0060 * (ang / np.pi) + wob + .004, ang * .042, .0290, smooth(-.0015, .0015, z) * smooth(-.098, -.090, y) * smooth(-.004, -.016, y) * smooth(-.042, -.038, x), .37),    # and the other
              (aw - .01075 * (ang / np.pi) + wob, ang * .034, .0215, smooth(-.030, -.024, aw + .3 * wob), .0680 * np.pi)]                                          # around the wrist
    hgt, edge, thr, who, rnd, under = np.zeros(len(P), F), np.full(len(P), 9., F), np.zeros(len(P), F), np.zeros(len(P), F), np.zeros(len(P), F), np.full(len(P), 9., F)
    for k, (a, s, wide, m, lap) in enumerate(layers):
        f = a / wide + .37 * k; turn = np.floor(f); f = f - turn; soft = smooth(.25, .75, m); m = m > .5; s = s + turn * lap; rag = .0016 * noise(np.stack([s, 0 * s + k, 0 * s], 1), .030, 2, .5, 7 + k) + .0002 * noise(np.stack([s, 0 * s + k, 0 * s], 1), .0045, 2, .6, 9 + k); e = f * wide + rag; e = np.where(e < 0, e + wide, e); hi = .0003 + (.0021 * (1 - f) ** 1.5 + .0005 * np.exp(-((e - .0022) / .0012) ** 2)) * smooth(0, .0011, e)      # each strip lies on the one before, its folded edge stands up a little
        hgt = hgt * (1 - soft) + (hi + .0007 * k) * soft; edge = np.where(m, np.minimum(e, wide - e), edge); who = np.where(m, k * 1.7 + s * 7.3, who); thr = np.where(m, e, thr); rnd = np.where(m, s, rnd); under = np.where(m, wide - e, under)
    pull = noise(np.stack([rnd * .13 + thr * .10, thr, rnd * .02], 1), .0062, 2, .5, 31); folds = n(.022, 3, 32) * .0009 + .0011 * pull * np.clip(n(.026, 2, 33) + .35, 0, 1) * smooth(0, .004, np.clip(edge, 0, 1))
    fray = np.exp(-np.clip(edge, 0, 1) / .0011) * np.clip(n(.0022, 2, 35) * 2.2, 0, 1); left = reach(P, d, H) + .0011 * n(.0060, 2, 36); cut = smooth(.0040, .0008, left) * (aw < 0); hole = cut * smooth(.46, .60, .5 + .9 * n(.0013, 2, 37, (1, .16, 1))) * (.35 + .65 * smooth(.0030, .0006, left)); thread = S.read(U)[:, 1] > .982; height = np.where(thread, 0, hgt + folds + fray * .0006 - hole * .0008); NN = S.bend(height)
    ao = sky(P, S.N, np.concatenate([V, sv, more[0]]), np.concatenate([T, st + len(V), more[1] + len(V) + len(sv)]), 110, 700, .05, .0016); crev = np.clip(np.exp(-np.clip(under, 0, 1) / .0011) + .55 * np.exp(-np.clip(under, 0, 1) / .0042), 0, 1) * ~thread      # deep shadow right under each edge, soft further out
    C = lambda *c: np.array(c, F); mix = lambda a, b, t: a + (b - a) * np.clip(np.asarray(t, F), 0, 1)[:, None]
    tone = np.sin(who * 2.1) * .5 + .5; col = mix(np.tile(C(.440, .372, .272), (len(P), 1)), C(.330, .275, .194), tone * .8); col *= (1 + .18 * n(.030, 4, 41))[:, None]
    grime = np.clip(.30 + .95 * n(.045, 5, 42) + .35 * n(.012, 3, 43) + .40 * crev - .16 * pull, 0, 1); col = mix(col, C(.082, .064, .048), grime * .80); palm = smooth(-.002, -.014, z) * smooth(.02, -.02, aw); col = mix(col, C(.050, .040, .033), palm * np.clip(.55 + n(.02, 4, 44), 0, 1) * .75)
    rust = np.clip(n(.05, 4, 45) * 2.4 - .7, 0, 1); col = mix(col, C(.150, .078, .036), rust * .40); soot = np.clip(n(.028, 5, 46) * 2.6 - .65 + .25 * smooth(-.075, -.115, y), 0, 1); col = mix(col, C(.040, .035, .031), soot * .55)
    k = np.min(np.linalg.norm(P[:, None] - (kn + [0, .004, .012])[None], axis=2) * [1, .95, 1.05, 1.15], 1); blood = smooth(.030, .010, k + .016 * n(.016, 5, 51) + .006 * n(.004, 3, 52)); drip = smooth(.10, .35, n(.012, 4, 53, (1, .35, 1))) * smooth(.050, .020, k) * .7; blood = np.clip(np.maximum(blood, drip), 0, 1); col = mix(col, C(.132, .052, .028) * (1 + .7 * n(.006, 3, 54) + .5 * n(.018, 3, 55))[:, None], blood * .80); col = mix(col, C(.075, .024, .013), blood * (1 - blood) * 1.5)      # old blood: brown, darker rim
    col *= (1 - .66 * crev)[:, None]; col = mix(col, C(.42, .365, .28), np.maximum(fray * .5, .42 * np.exp(-((thr - .0014) / .0009) ** 2)) * (1 - blood) * (1 - grime * .6)); col = np.where(thread[:, None], mix(np.tile(C(.37, .32, .24), (len(P), 1)), C(.16, .13, .095), .5 * n(.010, 2, 47) + .3), col); rough = np.clip(.93 - .30 * blood * smooth(.3, .9, blood) - .06 * grime, .4, 1); occ = np.clip(ao ** .9 * (1 - .62 * crev), 0, 1)
    col = mix(col, C(.36, .305, .225) * (1 - .55 * grime)[:, None], (cut - hole) * .45 * ~thread); col = mix(col, C(.050, .030, .021), hole * .85 * ~thread)          # the cut edge: the weave comes apart, dark between the threads
    texture('cloth_wraps_colour', S.colour(col)); texture('cloth_wraps_normal', S.normal(NN)); texture('cloth_wraps_orm', S.colour(np.stack([occ, rough, 0 * occ], 1), False))


def both(v, n, w, d):
    """From hand space to the bind pose, right and mirrored left."""
    names = [b['name'] for b in BONES]; swap = [names.index(x[:-1] + {'r': 'l', 'l': 'r'}[x[-1]]) if x[-2:] in ('_r', '_l') else i for i, x in enumerate(names)]; pr, nr = back(d, v), n @ d['hand'][1].T; return pr, nr, w, pr * [1, 1, -1], nr * [1, 1, -1], w[:, swap]


def hidden(d, H):
    """Points of body.npz that lie well under the wraps, on both hands."""
    a = d['w'].argmax(1); got = np.zeros(len(d['v']), bool)
    for s in 'RL': got |= np.isin(a, [IX[n + s] for n in ('hand', 'fore', 'thumb1', 'thumb2', 'index1', 'middle1', 'ring1', 'pinky1')]) & (reach(H(d['v'] * [1, 1, 1 if s == 'R' else -1]), d, H) > .0015)
    return got


def out(name, v, t, u, n, w, d, material, **more):
    a, na, wa, b, nb_, wb = both(v, n, w, d)
    def four(x): x = np.where(x >= np.sort(x, 1)[:, [-4]], x, 0); return x / np.maximum(x.sum(1, keepdims=True), 1e-9)       # at most four joints per point
    T = np.concatenate([t, t[:, ::-1] + len(v)]); save('part_' + name, v=np.concatenate([a, b]).astype(F), tri=T, uv=np.concatenate([u, u]).astype(F), n=np.concatenate([na, nb_]).astype(F), w=np.concatenate([four(wa), four(wb)]).astype(F), material=material, **more); say(name, len(T), 'triangles')


# ---- the steel plate over the knuckles
def fists(d):
    """The right hand open as in the bind pose, as a fist and with spread fingers, both from the library's clips: one matrix per joint, seen from the hand joint."""
    from clips import turn
    h = IX['handR']; out = [np.tile(np.eye(4), (len(BONES), 1, 1))]
    for clip, t in (('Punch_Cross', .3), ('Spell_Simple_Idle_Loop', 0)): M = turn(clip, t); out.append(np.linalg.inv(M[h]) @ M)
    return out


def roof(d, H, cv, ct, cw, lo, hi, cell=.0006):
    """The highest cloth or skin under every place of the plate, in all of these poses."""
    v, q, w, *_ = skin(('hand', 'index1', 'index2', 'middle1', 'middle2', 'ring1', 'ring2', 'pinky1', 'pinky2'), 1); t = tris(q); W, L = int((hi[0] - lo[0]) / cell), int((hi[1] - lo[1]) / cell); top = np.full((L, W), -.05)
    for M in fists(d):
        for p, f, g in ((cv, ct, cw), (v, t, w)): b = back(d, p); b = np.einsum('ij,jkl,il->ik', g, M[:, :3], np.c_[b, np.ones(len(b))], optimize=True); b = H(b); z, ids, *_ = raster((b[:, 0] - lo[0]) / cell, (b[:, 1] - lo[1]) / cell, -b[:, 2], f, W, L); top = np.maximum(top, np.where(ids >= 0, -z, -.05))
    return top


# the plate: 74 x 34 x 3 mm with cut corners. All sizes in hand space (real size / .9)
HALF, DEEP, CUT, THICK, SOFT = .0411, .0189, .0078, .0033, .0016


def seat(cv, ct, cw, d, H):
    """The bent surface the plate lies on, right behind the heads of the knuckles: at(a, t) gives place, normal and both directions
    for a = way along the row of knuckles over the bend (to the index finger) and t = way to the fingers."""
    from scipy.ndimage import grey_closing, maximum_filter
    M = fists(d)[1]; j = [IX[f + '1R'] for f in KNOB]; kn = np.array([H(d['P'][k]) * .4 + H((M[k] @ np.r_[d['P'][k], 1])[:3]) * .6 for k in j]); e = unit((kn[0] - kn[3]) * [1, 1, 0]); f = np.array([e[1], -e[0], 0]); mid = (kn[0] + kn[3]) / 2 * [1, 1, 0] - f * (.0040 + DEEP) + e * .0010
    lo, hi = np.array([-.095, -.185]), np.array([.065, -.035]); top = roof(d, H, cv, ct, cw, lo, hi); g = np.arange(-20, 21) * .0012; ball = -(g[:, None] ** 2 + g[None] ** 2) / (2 * .045); high = grey_closing(maximum_filter(top, 3)[::2, ::2], structure=ball).repeat(2, 0).repeat(2, 1)      # a ball of 45 mm rolls over the hand: hollows are bridged, the ends bend down
    flat = lambda a, t: mid + e * np.asarray(a)[..., None] + f * (np.asarray(t) + .0035 * (1 - (np.asarray(a) / HALF) ** 2))[..., None]
    a, t = np.meshgrid(np.linspace(-1.08, 1.08, 61) * HALF, np.linspace(-1.1, 1.1, 27) * DEEP); p = flat(a, t); E = high[((p[..., 1] - lo[1]) / .0006).astype(int), ((p[..., 0] - lo[0]) / .0006).astype(int)].ravel(); ok = E > -.03; a, t, E = a.ravel()[ok], t.ravel()[ok], E[ok]
    base_ = lambda a, t: (lambda x, y: np.stack([0 * x + 1, x, x ** 2, x ** 3, x ** 4, y, y ** 2, x * y, x ** 2 * y, x * y ** 2], -1))(np.asarray(a) / HALF, np.asarray(t) / DEEP); A = base_(a, t); g = np.ones(len(E))
    for _ in range(50): c = np.linalg.lstsq(A * g[:, None] ** .5, E * g ** .5, rcond=None)[0]; g = np.where(E > A @ c + .0002, np.minimum(g * 1.5, 2000), np.maximum(g * .97, .3))
    over = np.percentile(E - A @ c, 98); say('plate: gap to the cloth', ((A @ c + over - E).mean() * 1000).round(1), 'mm on average, lifted by', (over * 1000).round(1))
    def put(a, t): p = flat(a, t); p[..., 2] = base_(a, t) @ c + over + .0002; return p
    q = np.linspace(-HALF, HALF, 201); way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(put(q, q * 0), axis=0), axis=1))]); way -= np.interp(0, q, way)
    def at(a, t):
        a = np.interp(a, way, q, left=None, right=None) + np.where(np.abs(a) > way[-1], a - np.sign(a) * way[-1], 0) * .8; h = 5e-4; x, y = (put(a + h, t) - put(a - h, t)) / 2 / h, (put(a, t + h) - put(a, t - h)) / 2 / h; n = unit(np.cross(y, x)); return put(a, t), n * np.sign(n[..., 2:]), unit(x), unit(y)
    return at, mid, e, f


def dome(p, n, x, r, h, sides=8):
    """A round rivet head."""
    y = np.cross(n, x); ring = [(1, -.4, .15), (1, .10, .45), (.70, .72, .80)]; w = np.arange(sides) * 2 * np.pi / sides; V, N, U, Q = [], [], [], []
    for k, (a, b, up) in enumerate(ring):
        for c in w: o = x * np.cos(c) + y * np.sin(c); V.append(p + o * r * a + n * h * b); N.append(unit(o * np.sqrt(1 - up * up) + n * up)); U.append((a * (1 if k else 1.12) * np.cos(c), a * (1 if k else 1.12) * np.sin(c)))
        if k: Q += [(k * sides - sides + i, k * sides - sides + (i + 1) % sides, k * sides + (i + 1) % sides, k * sides + i) for i in range(sides)]
    V.append(p + n * h); N.append(n); U.append((0, 0)); T = np.concatenate([tris(np.array(Q)), [(2 * sides + i, 2 * sides + (i + 1) % sides, 3 * sides) for i in range(sides)]]); return np.array(V), np.array(N), np.array(U), T


def facing(V, N, T): f = (np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]) * N[T].sum(1)).sum(1) < 0; T = T.copy(); T[f] = T[f][:, ::-1]; return T


def plate(at):
    """Hammered steel with cut corners and rounded edges, four rivets."""
    nu, nv = 13, 5; xs = np.concatenate([[-HALF], np.linspace(-HALF + CUT, HALF - CUT, nu - 2), [HALF]]); ys = np.concatenate([[-DEEP], np.linspace(-DEEP + CUT, DEEP - CUT, nv - 2), [DEEP]]); G = np.stack(np.meshgrid(xs, ys), -1)
    for j in (0, -1):
        for i in (0, -1): G[j, i] = [np.sign(xs[i]) * (HALF - CUT / 2), np.sign(ys[j]) * (DEEP - CUT / 2)]
    idx = np.arange(nu * nv).reshape(nv, nu); loop = np.concatenate([idx[0, :], idx[1:, -1], idx[-1, -2::-1], idx[-2:0:-1, 0]]); O = G.reshape(-1, 2)[loop]; e0, e1 = unit(O - np.roll(O, 1, 0)), unit(np.roll(O, -1, 0) - O); out0, out1 = np.stack([e0[:, 1], -e0[:, 0]], 1), np.stack([e1[:, 1], -e1[:, 0]], 1); o2 = unit(out0 + out1); o2 /= (o2 * out0).sum(1, keepdims=True); o2 *= np.sign((o2 * O).sum())
    I = G.reshape(-1, 2).copy(); I[loop] = O - o2 * SOFT; p, n, *_ = at(I[:, 0], I[:, 1]); V, N, U = [p + n * THICK], [n], [np.stack([.5 + .96 * I[:, 0] / HALF / 2, .245 + .96 * I[:, 1] / HALF / 2], 1)]; Q = []
    for j in range(nv - 1):
        for i in range(nu - 1): q = (idx[j, i], idx[j, i + 1], idx[j + 1, i + 1], idx[j + 1, i]); Q.append(q if (i == 0) == (j == 0) or 0 < i < nu - 2 else q[1:] + q[:1])
    L = len(loop); run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(O, -1, 0) - O, axis=1))]); run /= run[-1]
    for k, (inset, drop, side) in enumerate(((SOFT, 0, 0), (SOFT * .293, SOFT * .293, .707), (0, SOFT, 1), (0, THICK + .0012, 1))):       # the rounded rim
        q = O - o2 * inset; p, n, x, y = at(q[:, 0], q[:, 1]); o = unit(x * o2[:, :1] + y * o2[:, 1:]); p = p + n * (THICK - drop); n = unit(n * np.sqrt(1 - side * side) + o * side); b = nu * nv + k * (L + 1); V.append(np.concatenate([p, p[:1]])); N.append(np.concatenate([n, n[:1]])); U.append(np.stack([.02 + .96 * run, np.full(L + 1, .515 + .02 * k)], 1))
        if k: Q += [(b - L - 1 + i, b - L + i, b + i + 1, b + i) for i in range(L)]
    V, N, U, T, riv = np.concatenate(V), np.concatenate(N), np.concatenate(U), tris(np.array(Q)), []
    for a in (-1, 1):
        for t in (-1, 1): p, n, x, y = at(np.array([a * (HALF - .0082)]), np.array([t * (DEEP - .0078)])); v, m, u, f = dome(p[0] + n[0] * THICK, n[0], x[0], .0040, .0023); T = np.concatenate([T, f + len(V)]); V, N, U = np.concatenate([V, v]), np.concatenate([N, m]), np.concatenate([U, u * .060 + .88]); riv.append(p[0] + n[0] * THICK)
    w = np.zeros((len(V), len(BONES)), F); w[:, IX['handR']] = 1; return V, facing(V, N, T), U, N, w, np.array(riv)


def strap(at, mid, e, f, cv, ct, cw, d, H, wide=.0112, thick=.0021, seg=22):
    """The leather strap that holds the plate: once around the palm, pulled tight, so it bridges every hollow (convex outline of the wrapped hand)."""
    from scipy.ndimage import gaussian_filter1d
    from scipy.spatial import ConvexHull
    g = np.array([(i, j, 6 - i - j) for i in range(7) for j in range(7 - i)]) / 6; c = mid + [0, 0, -.006]; pts = []
    for M in fists(d)[:2]: p = bent(d, H, cv, cw, M)[0]; q = np.einsum('gk,tkl->tgl', g, p[ct]).reshape(-1, 3); own = np.einsum('gk,tk->tg', g, cw[:, IX['handR']][ct]).ravel(); pts.append(q[(own > .62) | (own > .30) & ((q - c) @ e > .018) & (q[:, 2] > c[2] - .022)])
    p = np.concatenate(pts) - c; a, t, z = p @ e, p @ f, p[:, 2]; th = np.linspace(-np.pi, np.pi, 721)[:-1]; ray = np.stack([np.cos(th), np.sin(th)], 1); rs = []
    for b in (-wide, 0, wide): k = np.abs(t - b) < .005; h = ConvexHull(np.stack([a[k], z[k]], 1)).equations; q = ray @ h[:, :2].T; r = np.where(q > 1e-6, -h[:, 2] / np.maximum(q, 1e-6), 9).min(1); rs.append(gaussian_filter1d(r, 8, mode='wrap'))
    ends = []
    for s in (1, -1): p = at(np.array([s * (HALF - .010)]), np.array([0.]))[0][0] - c; ends.append(np.arctan2(p[2], p @ e))
    a0, a1 = ends[0], ends[1] - 2 * np.pi; fine = np.linspace(a0, a1, 400); r = np.interp((fine + np.pi) % (2 * np.pi) - np.pi, th, rs[1], period=2 * np.pi); xy = np.stack([np.cos(fine) * r, np.sin(fine) * r], 1); way = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(xy, axis=0), axis=1))]); go = np.interp(np.linspace(0, way[-1], seg + 1), way, fine)
    rows = []
    for b, (k, up) in ((-1, (0, 0)), (-1, (0, 1)), (0, (1, 1)), (1, (2, 1)), (1, (2, 0))):
        r = np.interp((go + np.pi) % (2 * np.pi) - np.pi, th, rs[k], period=2 * np.pi) + (.0003 + thick * (1 if b == 0 else .86) if up else -.0010); p = c + e * (np.cos(go) * r)[:, None] + f * (b * wide + 0 * r)[:, None] + np.array([0, 0, 1.]) * (np.sin(go) * r)[:, None]; rows.append(p)
    R = np.stack(rows, 1); s = (R - mid) @ e; lift = at(s, np.clip((R - mid) @ f, -DEEP, DEEP))[0][..., 2] + THICK * .45; under = (np.abs(s) < HALF * .97) & (R[..., 2] > c[2] + .004); R[..., 2] = np.where(under, np.minimum(R[..., 2], lift), R[..., 2])       # its ends lie under the plate
    along = unit(np.gradient(R[:, 2], axis=0)); out_ = unit(np.cross(along, f)); out_ *= np.sign((out_ * (R[:, 2] - c)).sum(1, keepdims=True)); half = (seg // 2); V, N, U, Q = [], [], [], []; long = way[-1]
    for part, (i0, i1) in enumerate(((0, half), (half, seg))):       # two halves in the picture
        for lane, (j0, j1) in enumerate(((0, 1), (1, 3), (3, 4))):
            b = len(V); js = range(j0, j1 + 1); m = len(js)
            for i in range(i0, i1 + 1):
                for j in js: V.append(R[i, j]); n = out_[i] if lane == 1 else f * (-1 if lane == 0 else 1); N.append(unit(n + (f * (-.35 if j == 1 else .35 if j == 3 else 0) if lane == 1 else out_[i] * .5 * (j in (1, 3))))); U.append((.02 + .96 * (i - i0) / half, .03 + part * .49 + (0, .05, .33)[lane] + (.045, .275, .045)[lane] * (j - j0) / (m - 1)))
            Q += [(b + (i - i0) * m + k, b + (i - i0) * m + k + 1, b + (i - i0 + 1) * m + k + 1, b + (i - i0 + 1) * m + k) for i in range(i0, i1) for k in range(m - 1)]
    V, N, U, T = np.array(V), np.array(N), np.array(U), tris(np.array(Q)); w = np.zeros((len(V), len(BONES)), F); w[:, IX['handR']] = 1; say('strap', (long * d['hand'][2] * 1000).round(), 'mm'); return V, facing(V, N, T), U, N, w


def forge(V, T, U, N, riv, cv, ct, size=1024):
    """Raw steel: dents of the hammer, scratches down to bright metal, dirt and a little rust in the corners."""
    S = Sheet(V, T, U, N, size); P = S.P; n = lambda s, o, seed, k=(1, 1, 1): noise(P * np.array(k, F), s, o, .55, seed); uv = S.read(U); top = uv[:, 1] < .50; head = uv[:, 1] > .75; C = lambda *k: np.array(k, F); mix = lambda a, b, t: a + (b - a) * np.clip(np.asarray(t, F), 0, 1)[:, None]
    x, y = np.abs(uv[:, 0] - .5) * 2 / .96 * HALF, np.abs(uv[:, 1] - .245) * 2 / .96 * HALF; edge = np.where(top, np.minimum(np.minimum(HALF - x, DEEP - y), (HALF + DEEP - CUT - x - y) * .707), 0); corner = np.where(top, smooth(.0230, .0060, np.hypot(HALF - x, DEEP - y)), .4)
    c, c2 = cells(P * [1, 1, .5], .0105, 5), cells(P * [1, 1, .5] + .3, .0072, 9); dent = 1 - np.maximum(smooth(.62, .02, c[:, 0]) * (.4 + .6 * c[:, 2]), .7 * smooth(.60, .02, c2[:, 0]) * (c2[:, 2] > .45))      # each blow leaves a shallow round dish with a soft border

    def line(seed, k, much):
        q = n(.15, 1, seed, k) * 52; k_ = np.round(q); one = np.sin(k_ * 12.9898 + seed) * 43758.5453 % 1; return smooth(.075, 0, np.abs(q - k_)) * (one < much) * (.35 + .65 * one / much) * smooth(.02 + .5 * one, .22 + .5 * one, n(.020, 2, seed + 1) + .14)

    scr = np.clip(line(11, (.6, 1.8, 1), .60) + line(21, (1.6, .8, 1), .50) + line(33, (1.1, 1.3, 1), .40), 0, 1) * (top | head); nick = smooth(.62, .80, n(.0032, 2, 61) + .5) * smooth(.0030, .0008, edge) * top
    rr = np.min(np.linalg.norm(P[:, None] - riv[None], axis=2), 1); foot = smooth(.0072, .0044, rr) * top; H_ = .00080 * dent + .00012 * n(.010, 3, 3) - .00014 * scr - .0005 * nick - .0003 * foot
    dirt = np.clip(.95 * corner + .8 * foot + .9 * n(.013, 4, 43) - .25 + .25 * (1 - dent), 0, 1) * smooth(.0004, .0025, edge + .004 * head + .0012 * n(.004, 3, 48)); dirt = np.where(top, dirt, np.where(head, .25 + .5 * smooth(.6, 1.05, np.hypot(uv[:, 0] - .88, uv[:, 1] - .88) / .060), .35 + .6 * n(.012, 3, 49))); dirt = np.clip(dirt, 0, 1) * (1 - .8 * scr)
    rust = np.clip(corner * 1.3 + foot * .5 - .75 + 1.5 * n(.0075, 5, 46), 0, 1) * (top | ~head) * (1 - scr) * (.0 + corner)
    col = np.tile(C(.300, .283, .258), (len(P), 1)) * (1 + .30 * n(.012, 4, 41) + .16 * n(.003, 3, 47))[:, None] * (.62 + .55 * dent)[:, None]; shiny = np.clip(scr + nick + .75 * smooth(.0022, .0004, edge) * ~head * (.6 + n(.008, 3, 31)) + .55 * head * smooth(.75, .2, np.hypot(uv[:, 0] - .88, uv[:, 1] - .88) / .060) + .22 * np.clip(dent - .80, 0, 1), 0, 1); col = mix(col, C(.66, .64, .61), shiny * .85); col = mix(col, C(.052, .041, .031), dirt * .78); col = mix(col, C(.210, .082, .030), rust * .80)
    rough = np.clip(.44 + .12 * n(.009, 4, 44) - .18 * shiny + .32 * dirt + .35 * rust, .22, 1); met = np.clip((.66 + .34 * shiny) * (1 - .9 * dirt) - rust, 0, 1); ao = sky(P, S.N, np.concatenate([V, cv]), np.concatenate([T, ct + len(V)]), 90, 600, .03, .0012); occ = np.clip(ao * (1 - .35 * foot), 0, 1)
    texture('metal_plate_colour', S.colour(col)); texture('metal_plate_normal', S.normal(S.bend(H_))); texture('metal_plate_orm', S.colour(np.stack([occ, rough, met], 1), False))


def tan(V, T, U, N, cv, ct, size=1024):
    """Dark strap leather: burnished edges, one seam along each side, cracks where it bends, dirt."""
    S = Sheet(V, T, U, N, size); P = S.P; uv = S.read(U); n = lambda s, o, seed: noise(P, s, o, .55, seed); C = lambda *k: np.array(k, F); mix = lambda a, b, t: a + (b - a) * np.clip(np.asarray(t, F), 0, 1)[:, None]; v = np.where(uv[:, 1] > .50, uv[:, 1] - .49, uv[:, 1]) - .03; face = (v > .048) & (v < .328); y = np.clip((v - .05) / .275, 0, 1) * 2 - 1; run = uv[:, 0] * 105 + (uv[:, 1] > .5) * 101
    q = np.abs(np.abs(y) - .78); seam = smooth(.10, .03, q) * face; st = (run / 2.7) % 1 - .5; stitch = smooth(1.05, .70, np.hypot(q / .055, np.abs(st) ** 1.5 / .24)) * face; c = cells(P * [1, 1, 1], .0034, 7); crack = .6 * smooth(.09, .02, c[:, 1] - c[:, 0]) * smooth(.15, .50, n(.016, 3, 8)); H_ = -.00055 * seam + .00065 * stitch - .00030 * crack + .00035 * n(.012, 4, 9) - .0010 * smooth(.86, 1, np.abs(y)) * face
    worn = np.clip(smooth(.80, .98, np.abs(y)) * face * .8 + .9 * n(.010, 4, 10) - .12, 0, 1); col = np.tile(C(.052, .031, .020), (len(P), 1)) * (1 + .5 * n(.02, 4, 11))[:, None]; col = mix(col, C(.170, .098, .054), worn * .7); col = mix(col, C(.008, .006, .005), np.maximum(crack * .8, seam * .6)); col = mix(col, C(.130, .100, .066), stitch * .85); dust = np.clip(n(.03, 4, 12) * 1.6 - .1, 0, 1); col = mix(col, C(.075, .060, .045), dust * .35)
    rough = np.clip(.58 - .14 * worn + .22 * dust + .2 * stitch + .1 * crack, .3, 1); ao = sky(P, S.N, np.concatenate([V, cv]), np.concatenate([T, ct + len(V)]), 90, 600, .03, .0012); occ = np.clip(ao * (1 - .4 * seam), 0, 1); texture('leather_strap_colour', S.colour(col)); texture('leather_strap_normal', S.normal(S.bend(H_))); texture('leather_strap_orm', S.colour(np.stack([occ, rough, 0 * occ], 1), False))


if __name__ == '__main__':
    old = os.path.join(CACHE, 'wrap_right.npz'); full = 'plate' not in sys.argv or not os.path.exists(old)
    if full: V, T, U, W, N, sv, st, d, H, V0, T0, W0, (at, mid, e, f) = low(); np.savez(old, V=V, T=T, N=N, W=W, V0=V0, T0=T0, W0=W0); out('wraps', V, T, U, N, W, d, 'cloth_wraps', hides=hidden(d, H))
    else: z = np.load(old); V, T, V0, T0, W0 = (z[k] for k in ('V', 'T', 'V0', 'T0', 'W0')); d, H = base(); at, mid, e, f = seat(V0, T0, W0, d, H)        # only the plate and its strap, on the saved wraps
    pv, pt, pu, pn, pw, riv = plate(at); bv, bt, bu, bn, bw = strap(at, mid, e, f, V0, T0, W0, d, H); out('plate', pv, pt, pu, pn, pw, d, 'metal_plate'); out('strap', bv, bt, bu, bn, bw, d, 'leather_strap')
    if full and 'nopaint' not in sys.argv: paint(V, T, U, N, sv, st, d, H, (np.concatenate([pv, bv]), np.concatenate([pt, bt + len(pv)])))
    if 'nopaint' not in sys.argv: av, at_ = np.concatenate([V, pv, bv]), np.concatenate([T, pt + len(V), bt + len(V) + len(pv)]); forge(pv, pt, pu, pn, riv, av, at_); tan(bv, bt, bu, bn, av, at_)
