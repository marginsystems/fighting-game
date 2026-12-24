"""Step 2. His head: a scanned head from ICT-FaceKit with a face of his own, joined to the body without a seam.
Writes the whole skin as one mesh with one layout (step 3 paints it), plus eyes, mouth and lashes."""
import sys
import facekit
from kit import *

BONES, IX = joints()
AT, SCALE = np.array([.001, 1.749, 0]), 1.01
MARK = [1225, 1888, 1052, 367, 1719, 1722, 2199, 1447, 966, 3661, 4390, 3927, 3924, 2608, 3272, 4088, 3443, 268, 493, 1914, 2044, 1401, 3615, 4240, 4114, 2734, 2509, 978, 4527, 4942, 4857, 1140, 2075, 1147, 4269, 3360, 1507, 1542, 1537, 1528, 1518, 1511, 3742, 3751, 3756, 3721, 3725, 3732, 5708, 5695, 2081, 0, 4275, 6200, 6213, 6346, 6461, 5518, 5957, 5841, 5702, 5711, 5533, 6216, 6207, 6470, 5517, 5966]
def cut(p):
    """How far a point lies above the line where head and body meet: a plane through the neck, lower at the front, that turns up like a bowl over the big neck muscles."""
    return (p[:, :3] - [-.046, 1.640, 0]) @ unit(np.array([.33, 1., 0])) - 9. * np.maximum(around(p)[1] - .066, 0) ** 2

PICK = sys.argv[1:]          # head.py teeth: only this part, everything else stays as it is
REST = {'eyeWide_L': .42, 'eyeWide_R': .36, 'eyeSquint_L': .46, 'eyeSquint_R': .52, 'browDown_L': .62, 'browDown_R': .70, 'browInnerUp_L': -.22, 'browInnerUp_R': -.22, 'browOuterUp_L': .28, 'browOuterUp_R': .32, 'mouthFrown_L': .10, 'mouthFrown_R': .06, 'mouthPress_L': .32, 'mouthPress_R': .32, 'noseSneer_L': .18, 'noseSneer_R': .24, 'jawForward': .25}      # how he looks when he feels nothing: hard
SHAPES = {   # the face shapes of the plan, mixed from the scanned ones
    'blinkL': {'eyeBlink_L': .92, 'eyeWide_L': -.42}, 'blinkR': {'eyeBlink_R': .92, 'eyeWide_R': -.36}, 'jaw': {'jawOpen': 1.0, 'mouthLowerDown_L': .12, 'mouthLowerDown_R': .12},
    'smile': {'mouthSmile_L': 1, 'mouthSmile_R': .85, 'cheekSquint_L': .35, 'cheekSquint_R': .3}, 'snarl': {'noseSneer_L': 1, 'noseSneer_R': 1, 'mouthUpperUp_L': .8, 'mouthUpperUp_R': .9, 'cheekRaiser_L': .3, 'cheekRaiser_R': .3},
    'brow_up': {'browInnerUp_L': .8, 'browInnerUp_R': .8, 'browOuterUp_L': .8, 'browOuterUp_R': .8}, 'brow_down': {'browDown_L': .90, 'browDown_R': .90, 'eyeSquint_L': .22, 'eyeSquint_R': .22},
    'cheek_puff': {'cheekPuff_L': 1, 'cheekPuff_R': 1}, 'mouth_wide': {'mouthStretch_L': 1, 'mouthStretch_R': 1, 'mouthLowerDown_L': .5, 'mouthLowerDown_R': .5, 'mouthFrown_L': .3, 'mouthFrown_R': .3}, 'lips_tight': {'mouthPress_L': .9, 'mouthPress_R': .9, 'mouthRollLower': .45, 'mouthRollUpper': .45, 'mouthFrown_L': .25, 'mouthFrown_R': .25},
}


def face(k):
    """Identity 26 of a random draw, then what life did to him."""
    v = k['v'] + np.tensordot(np.random.default_rng(26).normal(0, 1, 100), k['identity'], 1); v = v.astype(float); m = v[MARK].copy(); skin = np.arange(len(v)) < 11248
    bump = lambda c, r: np.exp(-(((v - c) / r) ** 2).sum(1)) * skin
    lo, hi = m[30], m[27]; t = np.clip((v[:, 1] - lo[1]) / (hi[1] - lo[1]), -.6, 1.4); near = np.exp(-(v[:, 2] / .017) ** 2) * smooth(.085, .105, v[:, 0]) * smooth(-.55, -.1, t) * (1 - smooth(1.0, 1.35, t)) * skin
    v[:, 2] += near * (.0052 * np.sin(np.clip(t, 0, 1) * np.pi) * 1. - .0030 * (1 - smooth(-.2, .5, t)))           # broken once: the bridge bows to his right, the tip points back
    v[:, 0] += .0030 * bump(hi * .42 + lo * .58, [.02, .010, .010]) - .0022 * bump(hi * .10 + lo * .90 + [0, .004, 0], [.02, .009, .012])
    v[:, 0] -= .0048 * bump(lo + [0, .001, 0], [.016, .013, .018]) + .0016 * bump(hi * .5 + lo * .5, [.02, .012, .008])          # hit flat more than once: a shorter, wider nose
    for s in (1, -1): v[:, 2] += s * (.0026 * bump(lo + [-.010, -.001, .013 * s], [.014, .010, .008]) + .0016 * bump(hi * .55 + lo * .45 + [-.006, 0, .009 * s], [.014, .016, .007]))
    for s in (1, -1):                                                                                                # heavy brow, wide jaw, thick chewing muscles, deep-set eyes
        eye = m[36:42].mean(0) if m[36, 2] * s > 0 else m[42:48].mean(0); brow = m[17:22].mean(0) if m[17, 2] * s > 0 else m[22:27].mean(0)
        v[:, 0] += .0040 * bump(brow + [0, .002, -.006 * s], [.03, .010, .020]) + .0014 * bump(brow + [0, .014, 0], [.03, .02, .03]); v[:, 1] -= .0004 * bump(brow, [.03, .010, .024])
        out = np.exp(-(((v - eye) / [.030, .013, .024]) ** 2).sum(1)); out[11248:] = (np.abs(v[11248:, 2] - eye[2]) < .024) & (np.abs(v[11248:, 1] - eye[1]) < .024) & (v[11248:, 0] > eye[0] - .034); v[:, 0] += .0024 * out          # eyes a little further out, so that light from above reaches them under this brow
        near_, far_, side_ = (m[21], m[17], m[36]) if m[17, 2] * s > 0 else (m[22], m[26], m[45])
        v[:, 1] += -.0024 * bump(brow, [.03, .011, .026]) - .0034 * bump(near_, [.03, .011, .013]) + .0024 * bump(far_, [.03, .011, .013]) + .0013 * bump(side_, [.02, .006, .008])          # brows low over the eyes, falling to the middle: a stare, not a sad look
        jaw = np.array([.012, m[4, 1] + .012, .066 * s]); n = unit(np.array([.15, -.25, s])); v += .0082 * bump(jaw, [.030, .024, .03])[:, None] * n; v += .0044 * bump([.035, -.045, .058 * s], [.022, .03, .02])[:, None] * n
        v[:, 2] += s * .0034 * bump([.068, -.012, .056 * s], [.02, .012, .02])                                         # cheek bones
    v[:, 0] += .0048 * bump(m[8] + [0, .008, 0], [.03, .016, .024]); v[:, 1] -= .0018 * bump(m[8], [.03, .014, .024])
    return v


def skull(P): return (np.asarray(P) - AT) * 1.06 / SCALE + [.056, 1.751, 0]          # where a place on the head was before the head moved to the pack's neck: the numbers in hairmap.py count from there
def axis(y): return -.043 + (y - 1.60) * .24          # the middle of the neck at a height
def around(p):          # angle, height and distance around the axis of the neck
    x = axis(p[:, 1]); d = p[:, 0] - x; return np.arctan2(p[:, 2], d), np.hypot(d, p[:, 2]), x


def girth(v, tri):
    """Distance from the neck axis to the body's skin, as a map over angle and height."""
    W, H, lo, hi = 720, 400, 1.52, 1.86; th, r, _ = around(v); T = th[tri]; keep = (v[tri][:, :, 1].min(1) > lo - .03) & (r[tri].max(1) < .2); T, R, Y = T[keep], r[tri][keep], v[tri][keep][:, :, 1]
    T = T[:, :1] + (T - T[:, :1] + np.pi) % (2 * np.pi) - np.pi; px, py, pz = [], [], []
    for s in (-1, 0, 1): px.append((T / (2 * np.pi) + .5 + s) * W); py.append((Y - lo) / (hi - lo) * H); pz.append(-R)
    px, py, pz = (np.concatenate(a).ravel() for a in (px, py, pz)); z, ids, *_ = raster(px, py, pz, np.arange(len(px)).reshape(-1, 3), W, H)
    from scipy.ndimage import map_coordinates, distance_transform_edt
    miss = ids < 0; i = distance_transform_edt(miss, return_distances=False, return_indices=True); m = -z[tuple(i)]
    return lambda p: map_coordinates(np.pad(m, ((0, 0), (4, 4)), mode='wrap'), [np.clip((p[:, 1] - lo) / (hi - lo) * H - .5, 0, H - 1), (around(p)[0] / (2 * np.pi) + .5) * W - .5 + 4], order=1)


def split(q, t):
    """One point per place and layout position: returns triangles, place index, layout index."""
    a, b = tris(q), None; q, t = np.asarray(q), np.asarray(t); T1 = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); T2 = np.concatenate([t[:, [0, 1, 2]], t[:, [0, 2, 3]]]); ok = (T1[:, 0] != T1[:, 1]) & (T1[:, 1] != T1[:, 2]) & (T1[:, 0] != T1[:, 2])
    k, inv = np.unique(np.stack([T1[ok].ravel(), T2[ok].ravel()], 1), axis=0, return_inverse=True); return inv.reshape(-1, 3), k[:, 0], k[:, 1]


def settle(a, tri, near=.0030):
    """Points that lie almost on the cut are moved onto it along the surface, picture and all, so that the cut leaves no splinters."""
    a = a.copy(); _, one, inv = np.unique(np.round(a[:, :3] / 2e-5).astype(int), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); N = normals(a[one, :3], inv[tri])[inv]; old = a.copy(); todo = np.nonzero(np.abs(cut(a)) < near)[0]; at = {}
    for t in tri[np.isin(tri, todo).any(1)]:
        for i in range(3): at.setdefault(t[i], set()).update((t[(i + 1) % 3], t[(i + 2) % 3]))
    for i in todo:
        if i not in at: continue
        p = old[i, :3].copy()
        for _ in range(6): g = np.array([(cut((p + d)[None]) - cut((p - d)[None]))[0] for d in np.eye(3) * 1e-5]) / 2e-5; g -= N[i] * (g @ N[i]); p = p - g * cut(p[None])[0] / (g @ g)
        D = old[list(at[i])] - old[i]; J = np.linalg.lstsq(D[:, :3], D[:, 3:], rcond=.05)[0]; a[i, 3:] += (p - old[i, :3]) @ J; a[i, :3] = p
    say('moved onto the cut:', len(todo)); return a


def slice_(a, tri, side):
    """Cuts a mesh along the neck plane. a: values per point, the first three are the place. Keeps the part above (side 1) or below (-1). Returns values, triangles and which points lie on the cut."""
    s = cut(a) * side; on = np.abs(s) < 1e-6; s = np.where(on, 0, s); up, down = s > 0, s < 0; nu, nd = up[tri].sum(1), down[tri].sum(1); out, new, val, count = [tri[(nd == 0) & (nu > 0)]], {}, [], len(a)
    def mid(i, j):
        nonlocal count
        k = (min(i, j), max(i, j))
        if k not in new: u = s[k[0]] / (s[k[0]] - s[k[1]]); val.append(a[k[0]] + (a[k[1]] - a[k[0]]) * u); new[k] = count; count += 1
        return new[k]
    more = []
    for t in tri[(nd > 0) & (nu > 0)]:
        if on[t].any(): i = int(np.nonzero(on[t])[0][0]); p, q, r = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; x = mid(q, r); more.append([p, q, x] if up[q] else [p, x, r]); continue
        i = [x for x in range(3) if up[t[x]] == (up[t].sum() == 1)][0]; p, q, r = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; x, y = mid(p, q), mid(p, r)
        more += [[p, x, y]] if up[p] else [[x, q, r], [x, r, y]]
    a = np.concatenate([a, np.array(val)]); tri = np.concatenate(out + [np.array(more)]); used, inv = np.unique(tri, return_inverse=True); rim = (used >= len(s)) | np.r_[on, np.zeros(len(val), bool)][used]; return a[used], inv.reshape(-1, 3), rim


def zip_(A, ta, ra, B, tb, rb):
    """Gives both cut edges the same points, so that head and body close without a gap."""
    ga, gb = around(A[:, :3])[0], around(B[:, :3])[0]; line = []
    for X, r_, g_ in ((A, ra, ga), (B, rb, gb)): i = np.nonzero(r_)[0]; i = i[np.argsort(g_[i])]; line.append((g_[i], around(X[i, :3])[1], X[i, 1]))
    mean = lambda g_, c: sum(np.interp(g_, l[0], l[c], period=2 * np.pi) for l in line) / 2
    for X, r_, g_ in ((A, ra, ga), (B, rb, gb)): y = mean(g_[r_], 2); x = axis(y); rr = mean(g_[r_], 1); X[r_, :3] = np.stack([x + np.cos(g_[r_]) * rr, y, np.sin(g_[r_]) * rr], 1)
    ia, ib = np.nonzero(ra)[0], np.nonzero(rb)[0]; d = np.abs((gb[ib][:, None] - ga[ia][None] + np.pi) % (2 * np.pi) - np.pi); j = d.argmin(1); m = d.min(1) < .006; B[ib[m], :3] = A[ia[j[m]], :3]; gb[ib[m]] = ga[ia[j[m]]]      # points that nearly meet become one
    def one(X, tx, rx, gx, Y, ry, gy):
        ys = np.nonzero(ry)[0]; _, i = np.unique(np.round(gy[ys], 5), return_index=True); ys = ys[i]; add_, tri = [], []; count = len(X)
        for t in tx:
            e = [x for x in range(3) if rx[t[x]] and rx[t[(x + 1) % 3]]]
            if not e: tri.append(t); continue
            i, j, k = t[e[0]], t[(e[0] + 1) % 3], t[(e[0] + 2) % 3]; d = (gx[j] - gx[i] + np.pi) % (2 * np.pi) - np.pi; u = ((gy[ys] - gx[i] + np.pi) % (2 * np.pi) - np.pi) / d; m = (u > 1e-4) & (u < 1 - 1e-4); m = ys[m][np.argsort(u[m])], np.sort(u[m]); last = i
            for y, w in zip(*m): p = X[i] * (1 - w) + X[j] * w; p[:3] = Y[y, :3]; add_.append(p); tri.append([last, count, k]); last = count; count += 1
            tri.append([last, j, k])
        return (np.concatenate([X, np.array(add_)]) if add_ else X), np.array(tri), np.concatenate([rx, np.ones(len(add_), bool)])
    a, b = one(A, ta, ra, ga, B, rb, gb), one(B, tb, rb, gb, A, ra, ga); return a, b


def sharpen(v, q, w):
    """The body's own muscles, drawn deeper: what stands out against a softened copy stands out more."""
    e = np.unique(np.sort(np.concatenate([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 3]], q[:, [3, 0]]]), 1), axis=0); c = np.bincount(e.ravel(), minlength=len(v)); soft = v.copy(); out = v.copy(); n = normals(v, tris(q))
    k = share(w, 'chest', 'waist', 'root', 'armR', 'armL', 'foreR', 'foreL') * (1 - smooth(1.60, 1.66, v[:, 1]))
    for step in range(1, 25):
        a = np.stack([np.bincount(e[:, 0], soft[e[:, 1], j], len(v)) + np.bincount(e[:, 1], soft[e[:, 0], j], len(v)) for j in range(3)], 1); soft = soft + (a / np.maximum(c, 1)[:, None] - soft) * .6 * (c > 0)[:, None]
        if step in (4, 24): d = ((v - soft) * n).sum(1); out += n * (np.clip(d, -.010, .010) * k * (.95 if step == 4 else .42))[:, None]
    return out


def islands(t, n):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    i = np.concatenate([t[:, 0], t[:, 1]]); j = np.concatenate([t[:, 1], t[:, 2]]); return connected_components(coo_matrix((np.ones(len(i)), (i, j)), (n, n)), directed=False)[1]


def onto(p, v, tri):
    """The nearest places on a surface."""
    from scipy.spatial import cKDTree
    c = np.abs(cut(v))[tri].min(1); t = v[tri[(c < .07) & (v[tri][:, :, 1].min(1) > 1.50)]]; g = np.array([(i, j, 14 - i - j) for i in range(15) for j in range(15 - i)]) / 14; s = np.einsum('gk,tkd->tgd', g, t).reshape(-1, 3); n = np.repeat(unit(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])), len(g), 0); i = cKDTree(s).query(p)[1]; return p - n[i] * ((p - s[i]) * n[i]).sum(1, keepdims=True)


def tidy(V, T, inv, rim, v, tri, short=.0032):
    """Splinters along the join are merged away: a short edge becomes one point, as long as nothing folds and the layout stays whole. V: places, T: corners, inv: corner to place."""
    from scipy.spatial import cKDTree
    N = normals(v, tri); look = N[cKDTree(v).query(V)[1]]; T = T.copy(); at = {}; alive = np.ones(len(T), bool); zone = np.abs(cut(V)) < .009; done = 0
    for i, t in enumerate(T):
        for x in t: at.setdefault(inv[x], set()).add(i)
    face_ok = lambda p, k: (lambda n: n @ look[k] > .55 * np.linalg.norm(n) and np.linalg.norm(n) > 2e-8)(np.cross(V[p[1]] - V[p[0]], V[p[2]] - V[p[0]]))
    for limit in (short * .25, short * .5, short * .75, short):
        P = inv[T[alive]]; e = np.unique(np.sort(np.concatenate([P[:, [0, 1]], P[:, [1, 2]], P[:, [2, 0]]]), 1), axis=0); e = e[zone[e].all(1)]; l = np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1)
        for a, b in e[np.argsort(l)][:(l < limit).sum()]:
            for a, b in ((a, b), (b, a)):
                if a == b or not at.get(a) or not at.get(b) or (rim[b] and not rim[a]) or np.linalg.norm(V[a] - V[b]) > limit: continue
                both = at[a] & at[b]; swap = {}
                for i in both: x = {inv[c]: c for c in T[i]}; swap[x[b]] = x[a]
                rest = at[b] - both; own = {c for i in rest for c in T[i] if inv[c] == b}
                if not both or not own <= set(swap): continue
                if any(not face_ok([a if inv[c] == b else inv[c] for c in T[i]], a) and face_ok([inv[c] for c in T[i]], a) for i in rest): continue
                ring = lambda k: {inv[c] for i in at[k] for c in T[i]} - {a, b}
                if len(ring(a) & ring(b)) > len(both): continue
                for i in both: alive[i] = False; [at[inv[c]].discard(i) for c in T[i]]
                for i in rest: T[i] = [swap.get(c, c) if inv[c] == b else c for c in T[i]]; at[a].add(i)
                at[b] = set(); done += 1; break
    say('join tidied:', done, 'points merged,', (~alive).sum(), 'triangles gone'); return T[alive], alive


def sphere(p):
    A = np.c_[2 * p, np.ones(len(p))]; c = np.linalg.lstsq(A, (p ** 2).sum(1), rcond=None)[0]; return c[:3], np.sqrt(c[3] + (c[:3] ** 2).sum())


def main():
    from scipy.spatial import cKDTree
    k = facekit.read(); raw = face(k) + sum(k['express'][facekit.SHAPES.index(p)] * a for p, a in REST.items()); H = raw * SCALE + AT; body = load('body'); v, q, t, w = body['v'], body['q'], body['t'], body['w']
    crisp = sharpen(v, q, w); top = w[q].sum(1).argmax(1); arms = np.isin(top, [IX[n + s] for n in ('arm', 'fore', 'hand', *[f'{f}{j}' for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for j in (1, 2, 3, 4)]) for s in 'RL']); y = v[q][:, :, 1]
    keep = (y.min(1) > 1.055) & (y.max(1) < 1.76) | arms; used, q1 = np.unique(q[keep], return_inverse=True); ut, t1 = np.unique(t[keep], return_inverse=True); v2, q2, vt2, t2, w2 = finer(crisp[used], q1.reshape(-1, 4), body['vt'][ut], t1.reshape(-1, 4), w[used])
    # ---- the neck of the scan swells to the neck of the body, so that both lie on one surface where they are cut
    r_of = girth(v2, tris(q2)); s = cut(H); neck = np.arange(len(H)) < 11248; low = neck & (s < .09); th, r, x = around(H); want = r_of(H); d = want - r; ramp = np.where(d > 0, 1 - smooth(.004, .068, s), 1 - smooth(.002, .026, s)); front = smooth(.0, .028, H[:, 0]) * smooth(.012, .03, s); d = np.where(low, d * ramp * (1 - front), 0)
    r2 = r + d; H[low, 0] = x[low] + np.cos(th[low]) * r2[low]; H[low, 2] = np.sin(th[low]) * r2[low]
    qh = k['q'][:11144]; e = np.unique(np.sort(np.concatenate([qh[:, [0, 1]], qh[:, [1, 2]], qh[:, [2, 3]], qh[:, [3, 0]]]), 1), axis=0); soft = np.where(low, smooth(.006, .024, s) * (1 - smooth(.045, .085, s)), 0)[:, None] * .5
    for _ in range(14):
        a = np.zeros_like(H); c = np.zeros(len(H)); np.add.at(a, e[:, 0], H[e[:, 1]]); np.add.at(a, e[:, 1], H[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); H = H + (a / np.maximum(c, 1)[:, None] - H) * soft
    s = cut(H); near = np.nonzero(neck & (s > -.045) & (s < .034))[0]; H[near] += (onto(H[near], v2, tris(q2)) - H[near]) * (1 - smooth(.005, .034, s[near]))[:, None]
    moved = {n: sum(k['express'][facekit.SHAPES.index(p)] * a for p, a in mix.items()).astype(float) * SCALE for n, mix in SHAPES.items()}
    # lids and the skin around them always lie outside of the eyeballs, at rest, with every shape, and when the eyes turn (.30 radians) under them
    lids = np.arange(len(H)) < 11248; balls = [sphere(H[lo:hi]) for lo, hi in ((21451, 22221), (23021, 23791))]
    def clear(x, gap):
        x = x.copy()
        for o, r in balls:
            d = x - o; l = np.linalg.norm(d, axis=1); front = lids & (d[:, 0] > r * .10) & (l < r + gap) & (l > r * .55); bulge = .0009 * (1 - (np.maximum(np.arccos(np.clip(d[:, 0] / np.maximum(l, 1e-9), -1, 1)) - .30, 0) / np.radians(31)) ** 2).clip(0) ** .8; want = r * .995 + bulge + gap; x[front] = o + d[front] / l[front, None] * np.maximum(l, want)[front, None]
        return x
    H0 = clear(H, .00070); moved = {n: clear(H + d, .00070) - H0 for n, d in moved.items()}; say('pushed off the eyes', (np.linalg.norm(H0 - H, axis=1) > 1e-6).sum()); H = H0
    moved = {n: d * np.where(neck, smooth(.003, .036, cut(H)), 1)[:, None] for n, d in moved.items()}          # nothing moves at the join, or it would open
    # ---- weights: the skull is stiff, the throat follows the body's own weights
    near, i = cKDTree(v[np.unique(q)]).query(H, k=6); i = np.unique(q)[i]; g = 1 / (near + .004) ** 2; g /= g.sum(1, keepdims=True); wn = (w[i] * g[..., None]).sum(1); hold = smooth(.012, .075, s)[:, None] ; only = np.zeros_like(wn); only[:, IX['head']] = 1; wh = wn * (1 - hold) + only * hold
    # ---- cut both, close them, one layout
    qs, ts = k['q'][:11144], k['t'][:11144]; tri, pi, ui = split(qs, ts); names = list(SHAPES); uv = k['vt'][ui].copy(); face_ = (uv[:, 0] < 1.0); uv = np.where(face_[:, None], np.stack([uv[:, 0] * .5, (1 - uv[:, 1]) * .5], 1), np.stack([.5 + (uv[:, 0] - 1) * .5, (1 - uv[:, 1]) * .5], 1))
    A = np.concatenate([H[pi], uv, wh[pi]] + [moved[n][pi] for n in names], 1); A, ta, ra = slice_(settle(A, tri), tri, 1)
    tri, pi, ui = split(q2, t2); B = np.concatenate([v2[pi], vt2[ui] + [0, 1], w2[pi]], 1); B, tb, rb = slice_(settle(B, tri), tri, -1)            # the body keeps the pack's own layout, one picture below the head's
    isl = islands(tb, len(B)); say('islands of the body', np.sort(np.bincount(isl))[::-1][:16])
    (A, ta, ra), (B, tb, rb) = zip_(A, ta, ra, B, tb, rb)
    # ---- one skin: directions are shared across the join and across layout seams
    n = len(BONES); V = np.concatenate([A[:, :3], B[:, :3]]); T = np.concatenate([ta, tb + len(A)]); UV = np.concatenate([A[:, 3:5], B[:, 3:5]]); W = np.concatenate([A[:, 5:5 + n], B[:, 5:5 + n]]); rim = np.concatenate([ra, rb])
    M = A[:, 5 + n:].reshape(len(A), len(names), 3).transpose(1, 0, 2); M = np.concatenate([M, np.zeros((len(names), len(B), 3))], 1)
    _, one, inv = np.unique(np.round(V / 2e-5).astype(int), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    for a in (W, M.transpose(1, 0, 2).reshape(len(V), -1)): pass
    share = lambda x: (lambda c: np.stack([np.bincount(inv, x[:, j]) for j in range(x.shape[1])], 1) / c[:, None])(np.bincount(inv))[inv]
    W = share(W); W = np.where(W < .004, 0, W); W /= W.sum(1, keepdims=True); M = share(M.transpose(1, 0, 2).reshape(len(V), -1)).reshape(len(V), len(names), 3).transpose(1, 0, 2)
    edge = np.zeros(len(one), bool); edge[inv[rim]] = True; T, alive = tidy(V[one], T, inv, edge, v2, tris(q2)); ta = ta[alive[:len(ta)]]; tb = tb[alive[len(alive) - len(tb):]]
    e = np.unique(np.sort(np.concatenate([inv[T][:, [0, 1]], inv[T][:, [1, 2]], inv[T][:, [2, 0]]]), 1), axis=0); U = V[one].copy(); near = np.exp(-(cut(U) / .018) ** 2)[:, None] * .6; c = np.bincount(e.ravel(), minlength=len(U))
    near[np.abs(cut(U)) > .05] = 0
    N_ = normals(v2, tris(q2))[cKDTree(v2).query(U)[1]]
    for _ in range(24): a = np.stack([np.bincount(e[:, 0], U[e[:, 1], j], len(U)) + np.bincount(e[:, 1], U[e[:, 0], j], len(U)) for j in range(3)], 1); U += N_ * (((a / np.maximum(c, 1)[:, None] - U) * N_).sum(1) * near[:, 0])[:, None]          # only in and out: sideways it would pull the picture
    V = U[inv]; used, k_ = np.unique(T, return_inverse=True); T = k_.reshape(-1, 3); isA = used < len(A); V, UV, W, M = V[used], UV[used], W[used], M[:, used]; _, one, inv = np.unique(inv[used], return_index=True, return_inverse=True); inv = inv.reshape(-1)
    from rounder import rounder; V, T, UV, W, M, isA, inv = rounder(V, T, UV, W, M, isA, inv); one = np.unique(inv, return_index=True)[1]
    say('skin', len(V), 'points', len(T), 'triangles; head', len(ta), 'body', len(tb), 'open edges', edges(inv[T]))
    if not PICK: save('skin', v=V, tri=T, uv=UV, w=W, morph=M, morph_name=names, head=isA, same=inv, mark=H[MARK]); save('scan', H=H, moved=np.stack([moved[n] for n in names]), wh=wh, raw=raw)
    nn = normals(V[one], inv[T])[inv]; at = [-.03, 1.68, 0]; ims = [clay(V, T, yaw=y, pitch=p, at=at, tall=.62, size=(640, 640), normal=nn) for y, p in ((0, 0), (50, 0), (90, 0), (180, 0))] + [clay(V + M[names.index(x)], T, yaw=25, at=[.0, 1.74, 0], tall=.40, size=(640, 640)) for x in ('jaw', 'snarl', 'blinkL', 'brow_down')]
    ims += [clay(V, T, yaw=y, pitch=p, at=[0, 1.30, 0], tall=1.05, size=(640, 640), normal=nn) for y, p in ((0, 0), (45, 0), (180, 0), (225, 5))]
    sheet(ims, os.path.join(REPO, 'shots/head.jpg')); inner(k, H, moved, names)


def inner(k, H, moved, names):
    """Mouth, eyes and lashes: thinned pieces of the scan, eyeballs with a real bulge over the iris."""
    import bpy
    M = np.stack([moved[n] for n in names]); only = np.zeros((1, len(BONES))); only[0, IX['head']] = 1
    def thin(q, t, ratio, whole=False):
        tri, pi, ui = split(q, t); 
        if ratio >= 1: return tri, H[pi], k['vt'][ui], pi
        bpy.ops.wm.read_factory_settings(use_empty=True); m = bpy.data.meshes.new('m'); used, inv = np.unique(tris(q), return_inverse=True); inv = inv.reshape(-1, 3); m.from_pydata(H[used].tolist(), [], inv.tolist()); T2 = np.concatenate([t[:, [0, 1, 2]], t[:, [0, 2, 3]]]); T1 = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); ok = (T1[:, 0] != T1[:, 1]) & (T1[:, 1] != T1[:, 2]) & (T1[:, 0] != T1[:, 2]); layer = m.uv_layers.new(); layer.data.foreach_set('uv', k['vt'][T2[ok]].ravel().astype(F))
        o = bpy.data.objects.new('o', m); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = ratio; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
        v = np.empty(len(e.vertices) * 3, F); e.vertices.foreach_get('co', v); v = v.reshape(-1, 3); lt = np.empty(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('loops', lt); lv = np.empty(len(e.loops), int); e.loops.foreach_get('vertex_index', lv); u = np.empty(len(e.loops) * 2, F); e.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 2)
        key, inv = np.unique(np.concatenate([lv[lt][:, None], np.round(u[lt] * 8192)], 1), axis=0, return_inverse=True); from scipy.spatial import cKDTree; pv = v[key[:, 0].astype(int)]; tri = inv.reshape(-1, 3); src = used[cKDTree(H[used]).query(pv)[1]]
        if whole: src = same_jaw(pv, tri, src, used, H, np.linalg.norm(M[names.index('jaw')], axis=1))
        return tri, pv, key[:, 1:] / 8192, src
    q, t = k['q'], k['t']; drop = [(17006, 17398), (18858, 19250), (19250, 19616), (21130, 21496)]; keep = np.ones(len(q), bool)
    for a, b in drop: keep[a:b] = False
    out = []; count = 0
    for (a, b), ratio, box, lo in (((11144, 13226), .16, (0, .5, .5, .5), (1.018, .706, .226, .276)), ((14034, 17006), .18, (.5, 0, .5, .5), (2, 0, 1, 1)), ((17006, 21496), .30, (0, 0, .5, .5), (3, 0, 1, 1))):
        i = np.arange(a, b); i = i[keep[i]]; tri, v, u, src = thin(q[i], t[i], ratio, a > 11144); u = own_place(v, tri, u, lo) if a == 17006 else u; u = (u - lo[:2]) / lo[2:]; u[:, 1] = 1 - u[:, 1]; out.append((v, tri + count, u * box[2:] + box[:2], M[:, src])); count += len(v)
    v, tri, uv = np.concatenate([o[0] for o in out]), np.concatenate([o[1] for o in out]), np.concatenate([o[2] for o in out]); part(v, tri, uv, np.concatenate([o[3] for o in out], 1), names, np.repeat(only, len(v), 0), 'teeth')
    # eyeballs: a disc layout, the iris in the middle
    V, T, UV = [], [], []; count = 0
    for lo, hi in ((21451, 22221), (23021, 23791)):
        o, r = sphere(H[lo:hi]); say('eyeball', np.round(o, 4), 'radius', round(r, 4)); rings, seg = 13, 24          # closed at the back: the loader takes the middle of the ball from its outline
        for i in range(rings + 1):
            a = np.pi * (i / rings) ** 1.35; bulge = .0009 * max(0, 1 - (a / np.radians(31)) ** 2) ** .8
            for j in range(seg + 1): b = 2 * np.pi * j / seg; V.append(o + np.array([np.cos(a), np.sin(a) * np.sin(b), np.sin(a) * np.cos(b)]) * (r * .995 + bulge)); UV.append([.5 + np.cos(b) * min(a / np.radians(118), 1) * .49, .5 - np.sin(b) * min(a / np.radians(118), 1) * .49])
        for i in range(rings):
            for j in range(seg): a, b = count + i * (seg + 1) + j, count + (i + 1) * (seg + 1) + j; T += [[a, b, b + 1], [a, b + 1, a + 1]] if i else [[a, b, b + 1]]
        count += (rings + 1) * (seg + 1)
    V, T = np.array(V), np.array(T); c = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); mid = V[T].mean(1); o = np.where(mid[:, 2:] > 0, V[V[:, 2] > 0].mean(0), V[V[:, 2] < 0].mean(0)); T[(c * (mid - o + [.004, 0, 0])).sum(1) < 0] = T[(c * (mid - o + [.004, 0, 0])).sum(1) < 0][:, ::-1]
    part(V, T, np.array(UV), None, names, np.repeat(only, len(V), 0), 'eyes')
    i = np.arange(25304, 26384); tri, pi, ui = split(q[i], t[i]); u = k['vt'][ui] - [6.5, 0]; u = np.stack([u[:, 0] * 2, 1 - u[:, 1]], 1); part(H[pi], tri, u, M[:, pi], names, np.repeat(only, len(pi), 0), 'lash', 'hair_lash')


def pieces(v, tri):
    """Which connected piece every point belongs to."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    place = np.unique(np.round(v, 6), axis=0, return_inverse=True)[1].reshape(-1); t = place[tri]; n = place.max() + 1; return connected_components(coo_matrix((np.ones(2 * len(t)), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (n, n)), False)[1][place]


def same_jaw(v, tri, src, used, H, moves):
    """The rows of teeth touch at the bite: every tooth and gum takes its movement from points of its own jaw only, or it is torn into spikes when the mouth opens."""
    from scipy.spatial import cKDTree
    low = moves[used] > .25 * moves[used].max(); piece = pieces(v, tri); down = np.zeros(len(v), bool)
    for i in np.unique(piece): k = piece == i; down[k] = (moves[src[k]] > .25 * moves[used].max()).mean() > .5
    for row in (True, False): src[down == row] = used[low == row][cKDTree(H[used[low == row]]).query(v[down == row])[1]]
    return src


def own_place(v, tri, u, lo):
    """Left and right teeth share their places in the layout. One tooth, the upper left canine, moves to the free corner of the picture: it is made of steel."""
    p = skull(v); piece = pieces(v, tri); u = u.copy(); best = min((i for i in np.unique(piece) if p[piece == i][:, 1].max() > 1.725), key=lambda i: abs(p[piece == i][:, 2].mean() + .0187)); k = piece == best; a, b = u[k].min(0), u[k].max(0)
    want = np.stack([.62 + .28 * (u[k, 0] - a[0]) / (b[0] - a[0]), .62 + .28 * (1 - (u[k, 1] - a[1]) / (b[1] - a[1]))], 1); want[:, 0], want[:, 1] = want[:, 0] / .5, 1 - want[:, 1] / .5; u[k] = want * lo[2:] + lo[:2]; say('steel tooth', int(k.sum()), 'points'); return u


def part(v, tri, uv, morph, names, w, name, material=None):
    if PICK and name not in PICK: return
    n = normals(v, tri); d = dict(v=v, tri=tri, uv=uv, n=n, w=w, material=material or name)
    if morph is not None: d.update(morph=morph, morph_n=np.stack([normals(v + m, tri) - n for m in morph]), morph_name=names)
    save('part_' + name, **d); say(name, len(tri), 'triangles')


def edges(t):
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); _, c = np.unique(e, axis=0, return_counts=True); return int((c == 1).sum())


if __name__ == '__main__': main()
