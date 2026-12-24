"""The chain Mako strikes with: real links wound tight around his right forearm. The upper end is caught under the second turn,
the lower end is hooked into the wrap at the wrist. Everything is laid on the skin and the wraps of the body (hand space of hands.py)."""
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from kit import *
from hands import back, base, skin

BONES, IX = joints()

LONG, WIRE, WIDE = .0445, .0073, .0270      # outside length, thickness of the steel, outside width of a link
PITCH = LONG - 2 * WIRE - .0006
TURNS, TOP, LOW, START = 3.1, .410, .026, .15          # how often around, from which share of the forearm down to how far above the wrist, and at which side it starts: the first turn is lowest where a bent arm folds
BEND, SIDE = 6, 6                            # steps in each round end of a link, sides of the wire


def link(bend=BEND, side=SIDE):
    """One link in its own space: long along x, flat in the xy plane."""
    r = (WIDE - WIRE) / 2; s = (LONG - WIDE) / 2; per = 4 * s + 2 * np.pi * r; V, N, U = [], [], []
    stops = np.concatenate([2 * s + np.pi * r * np.arange(bend + 1) / bend, 4 * s + np.pi * r + np.pi * r * np.arange(bend + 1) / bend, [2 * s + per]]); seg = len(stops) - 1
    for i in range(seg + 1):
        a = stops[i] % per
        if a < 2 * s: c, t = np.array([s - a, r, 0]), np.array([-1., 0, 0])
        elif a < 2 * s + np.pi * r: k = (a - 2 * s) / r; c, t = np.array([-s - r * np.sin(k), r * np.cos(k), 0]), np.array([-np.cos(k), -np.sin(k), 0])
        elif a < 4 * s + np.pi * r: c, t = np.array([-s + a - 2 * s - np.pi * r, -r, 0]), np.array([1., 0, 0])
        else: k = (a - 4 * s - np.pi * r) / r; c, t = np.array([s + r * np.sin(k), -r * np.cos(k), 0]), np.array([np.cos(k), np.sin(k), 0])
        o = np.array([t[1], -t[0], 0]); o = o if o @ c >= 0 or abs(o @ c) < 1e-9 else -o; z = np.array([0, 0, 1.])
        for j in range(side + 1): w = 2 * np.pi * (j + .5) / side; e = o * np.cos(w) + z * np.sin(w); V.append(c + e * WIRE / 2 * 1.04); N.append(e); U.append(((stops[i] - stops[0]) / per, j / side))
    Q = [(i * (side + 1) + j, i * (side + 1) + j + 1, (i + 1) * (side + 1) + j + 1, (i + 1) * (side + 1) + j) for i in range(seg) for j in range(side)]; V, N, U, T = np.array(V), np.array(N), np.array(U), tris(np.array(Q))
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); return V, N, U, (T if (fn * N[T].mean(1)).sum() > 0 else T[:, ::-1])


class Around:
    """The outside of an arm (skin plus wraps) around an axis: how far out it reaches for every angle and height."""
    def __init__(s, v, tri, o, y, x):
        s.o, s.y = o, unit(y); s.x = unit(x - s.y * (x @ s.y)); s.z = np.cross(s.x, s.y); p = v - o; h, a, b = p @ s.y, p @ s.x, p @ s.z; an, r = np.arctan2(b, a), np.hypot(a, b); s.lo, s.hi = h.min(), h.max(); W, Hh = 360, 400; t = tri; c = an[t]; wrap = np.ptp(c, 1) > np.pi
        A = np.concatenate([an, an + 2 * np.pi]); L = len(v); t2 = t.copy(); t2 = np.where(wrap[:, None] & (c < 0), t + L, t); more = t2[wrap] ; t3 = np.where(more >= L, more - L, more); A = np.concatenate([an, an + 2 * np.pi, an - 2 * np.pi]); t4 = np.where(more >= L, more - L, more + 2 * L); T = np.concatenate([t2, t4]); R3, H3 = np.tile(r, 3), np.tile(h, 3)
        z, ids, *_ = raster((A + np.pi) / (2 * np.pi) * W, (H3 - s.lo) / (s.hi - s.lo) * Hh, -R3, T, W, Hh); g = np.where(ids >= 0, -z, np.nan)
        for k in range(Hh): m = np.isnan(g[k]); g[k] = np.interp(np.arange(W), np.where(~m)[0], g[k][~m], period=W) if (~m).sum() > 8 else np.nan
        for k in range(1, Hh): g[k] = np.where(np.isnan(g[k]), g[k - 1], g[k])
        for k in range(Hh - 2, -1, -1): g[k] = np.where(np.isnan(g[k]), g[k + 1], g[k])
        from scipy.ndimage import gaussian_filter
        s.g = gaussian_filter(g, (3, 5), mode=('nearest', 'wrap')); s.W, s.H = W, Hh
    def at(s, h, an):
        from scipy.ndimage import map_coordinates
        r = map_coordinates(np.concatenate([s.g, s.g[:, :2]], 1), [np.clip((h - s.lo) / (s.hi - s.lo) * s.H - .5, 0, s.H - 1), ((an + np.pi) / (2 * np.pi) * s.W - .5) % s.W], order=1, mode='nearest'); d = s.x * np.cos(an)[:, None] + s.z * np.sin(an)[:, None]; return s.o + s.y * h[:, None] + d * r[:, None], d


def path():
    """The line the chain follows and the direction away from the arm, in hand space."""
    v, q, w, d, H = skin(('fore', 'hand'), 2); f = tris(q); e = H(d['P'][IX['foreR']]); W = np.load(os.path.join(CACHE, 'wrap_right.npz')); wv, wt = W['V0'], W['T0']; L = np.linalg.norm(e)
    arm = Around(np.concatenate([v, wv]), np.concatenate([f, wt + len(v)]), np.zeros(3), e, np.array([1., 0, 0])); t = np.linspace(0, 1.05, 3150); go = TURNS * 2 * np.pi * t; step = (L * TOP - LOW) / TURNS
    h = L * TOP - (L * TOP - LOW) * t + .0022 * np.sin(t * 37) + .0016 * np.sin(t * 61 + 1) - step * (1 - smooth(0, .85, go)); p, n = arm.at(h, START + go); n = unit(gaussian_filter1d(n, 10, axis=0, mode='nearest'))
    over = .0050 * np.exp(-((go - 2 * np.pi - .1) / .30) ** 2)                      # here the second turn runs over the end of the first
    return gaussian_filter1d(p + n * (.0088 + over)[:, None], 12, axis=0, mode='nearest'), n, d, H, wv, wt


def rings(p, n, lv, ln):
    """Links along the path, neighbours turned against each other so that they hang in one another."""
    l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); count = int((l[-1] / 1.05 - .012) / PITCH); rng = np.random.default_rng(4); V, N, C = [], [], []
    ends = np.arange(count + 1) * PITCH; pt = np.stack([np.interp(ends, l, p[:, k]) for k in range(3)], 1); nn = unit(np.stack([np.interp(ends, l, n[:, k]) for k in range(3)], 1))
    for i in range(count):
        c, x = (pt[i] + pt[i + 1]) / 2, unit(pt[i + 1] - pt[i]); up = unit(nn[i] + nn[i + 1]); up = unit(up - x * (up @ x)); side = np.cross(up, x); a = np.radians((46 if i % 2 else -46) + rng.normal(0, 5)); y = side * np.cos(a) + up * np.sin(a); z = np.cross(x, y); M = np.stack([x, y, z], 1); V.append(lv @ M.T + c); N.append(ln @ M.T); C.append(np.tile(c, (len(lv), 1)))
    return V, N, C, count, l, pt, nn


def build():
    from trimesh import Trimesh, proximity
    p, n, d, H, wv, wt = path(); lv, ln, lu, lt = link(); v, q, *_ = skin(('arm', 'fore', 'hand', 'thumb1'), 2); under = [Trimesh(v, tris(q), process=False), Trimesh(wv, wt, process=False)]
    # heavy steel presses into skin and cloth, but not deeper than about 2 mm: lift the path where links lie too deep
    for _ in range(5):
        V, N, C, count, l, pt, nn = rings(p, n, lv, ln); q = np.concatenate(V); low = np.full(len(q), 9.)
        for m in under: near, dist, face = proximity.closest_point(m, q); s = ((q - near) * m.face_normals[face]).sum(1); low = np.minimum(low, np.where(dist < .016, s, 9.))
        deep = np.maximum(-low.reshape(count, -1).min(1) - .0018, 0); say('deepest link', (deep.max() * 1000 + 1.8).round(1), 'mm,', (deep > .0005).sum(), 'too deep')
        if deep.max() < .0005: break
        k = np.interp(l, (np.arange(count) + .5) * PITCH, np.maximum(deep, np.maximum(np.append(deep[1:], 0), np.insert(deep[:-1], 0, 0)) * .7)); p = p + n * gaussian_filter1d(k, .010 / (l[-1] / len(l)), mode='nearest')[:, None]
    V, N, C, count, l, pt, nn = rings(p, n, lv, ln); say('chain', l[-1].round(2), 'm,', count, 'links'); T = [lt + len(lv) * i for i in range(count)]; U = [lu * [.985, .47] + [.0075, .015 + .5 * (i % 2)] for i in range(count)]
    b = len(lv) * count
    # the hook at the end: a bent bar that follows the arm, its point goes through the cloth
    from boots import tube
    x, up = unit(pt[-1] - pt[-2]), nn[-1]; up = unit(up - x * (up @ x)); side = np.cross(up, x)
    a, h = np.array([-.0045, .0035, .0110, .0185, .0255, .0315, .0355, .0375]), np.array([-.0003, -.0010, -.0026, -.0036, -.0042, -.0062, -.0104, -.0154])          # how far along the arm and how high over the line of the chain
    hk = np.stack([np.interp(count * PITCH + a, l, p[:, k]) for k in range(3)], 1) + unit(np.stack([np.interp(count * PITCH + a, l, n[:, k]) for k in range(3)], 1)) * h[:, None]
    Vh, Nh, L, Q = tube(hk, .0046, 8, 1., side); w = np.linspace(1.1, .60, len(hk)).repeat(9)[:, None]; ce = hk.repeat(9, 0); Vh = ce + (Vh - ce) * w
    V.append(Vh); N.append(Nh); U.append(np.stack([.0075 + .985 * L[:, 0] / L[:, 0].max(), .015 + .47 * L[:, 1]], 1)); T.append(tris(Q) if Q.shape[1] == 4 else Q + b); C.append(np.tile(ce.mean(0), (len(Vh), 1))); V, N, U, T, C = (np.concatenate(z) for z in (V, N, U, T, C))
    # every link moves with the bone it lies on
    ids = [IX['foreR'], IX['handR']]; v = H(d['v']); m = d['w'][:, ids].sum(1) > .6; k_, i = cKDTree(v[m]).query(C, k=6); g = 1 / np.maximum(k_, 1e-3); w2 = (d['w'][m][:, ids][i] * g[..., None]).sum(1); w2 /= w2.sum(1, keepdims=True); w = np.zeros((len(V), len(BONES)), F); w[:, ids[0]], w[:, ids[1]] = w2.T
    return V, N, U, T, w, d, lv, ln, lu, lt


def steel(lv, ln, lu, lt, size=1024):
    """Two variants of a used link, one above the other: rust in the inside of the ends, polished where steel rubs."""
    V = np.concatenate([lv, lv + [0, 0, .2]]); N = np.concatenate([ln, ln]); U = np.concatenate([lu * [.985, .47] + [.0075, .015 + .5 * k] for k in (0, 1)]); T = np.concatenate([lt, lt + len(lv)]); S = Sheet(V, T, U, N, size); P = S.P; n = lambda s, o, seed: noise(P, s, o, .55, seed); q = P.copy(); q[:, 2] -= .2 * (P[:, 2] > .1)
    end = smooth((LONG - WIDE) / 2 - .002, LONG / 2 - .004, np.abs(q[:, 0])); inn = (S.N * np.stack([-np.sign(q[:, 0]) * end, -np.sign(q[:, 1]) * (1 - end), 0 * end], 1)).sum(1); bear = end * smooth(.25, .8, inn); outer = smooth(.35, .95, -inn) + .5 * smooth(.6, 1, np.abs(S.N[:, 2])); weld = np.exp(-((q[:, 0]) / .0016) ** 2) * (q[:, 1] > 0)
    H = .00012 * n(.004, 4, 1) - .00018 * np.clip(n(.0022, 3, 2) * 2 - .3, 0, 1) + .0004 * weld * (1 + n(.0015, 2, 3)); C = lambda *k: np.array(k, F); mix = lambda a, b, t: a + (b - a) * np.clip(np.asarray(t, F), 0, 1)[:, None]
    pol = np.clip(.75 * outer + bear + .5 * n(.008, 4, 5) - .15, 0, 1); rust = np.clip(.55 + 1.5 * n(.010, 5, 6) - .9 * pol + .35 * smooth(.2, .8, inn) * (1 - bear), 0, 1); col = np.tile(C(.255, .245, .232), (len(P), 1)); col = mix(col, C(.56, .54, .51), pol * .9); col = mix(col, C(.165, .068, .028) * (1 + .5 * n(.003, 3, 7))[:, None], rust * .74); col = mix(col, C(.045, .036, .030), .6 * np.clip(-n(.006, 3, 8) * 2 - .2, 0, 1) * (1 - pol))
    rough = np.clip(.50 - .24 * pol + .34 * rust, .18, 1); met = np.clip(.50 + .50 * pol - rust * .55, 0, 1); occ = np.clip(1 - .45 * end * smooth(-.2, .6, inn) - .25 * smooth(.2, .9, inn), .25, 1); texture('metal_chain_colour', S.colour(col)); texture('metal_chain_normal', S.normal(S.bend(H))); texture('metal_chain_orm', S.colour(np.stack([occ, rough, met], 1), False))


if __name__ == '__main__':
    V, N, U, T, w, d, lv, ln, lu, lt = build(); steel(lv, ln, lu, lt); save('part_chain', v=back(d, V).astype(F), n=(N @ d['hand'][1].T).astype(F), uv=U.astype(F), tri=T, w=w, material='metal_chain'); say('chain', len(T), 'triangles')
