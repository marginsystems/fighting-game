"""The last step for every garment: lays its patches into one texture, bakes folds, seams and wear, and saves mesh, weights and pictures. Works on any mesh whose patches have cloth coordinates."""
import numpy as np
from numba import njit
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
import common as C
from common import F32
from clothes_base import unit, occlusion, rims, clip, fuse, TAU


def welded(v, f):
    """normals that ignore uv borders"""
    k, inv = np.unique(np.round(v, 5), axis=0, return_inverse=True); inv = inv.reshape(-1); return C.normals(k, inv[f])[inv].astype(float)


def edge(v, f, n, uvm, free, t=.0024, round_=.0011, sink=.0012, w=None, x=None):
    """Gives a sheet a thick rounded lip on its open edges, turned down into the skin. free(middle) says which border is open, the others are seams. Returns everything longer than before and the number of outer faces"""
    k = len(v); cent = v[f].mean(1); inward = np.zeros_like(v); iu = np.zeros_like(uvm); cu = uvm[f].mean(1)
    for c in range(3): np.add.at(inward, f[:, c], cent - v[f[:, c]]); np.add.at(iu, f[:, c], cu - uvm[f[:, c]])
    V, N, U, F, src, o = [v], [n], [uvm], [f], [np.arange(k)], k; pts = []; hem = [np.zeros(k, bool)]; row = [np.zeros(k, int)]
    for l in rims(f):
        ok = free(v[l]) if callable(free) else free[l]; m = len(l); p, nn = v[l], n[l]; tan = np.zeros_like(p); seg = (ok[:-1] & ok[1:])[:, None]; d = np.diff(p, axis=0) * seg; shut = l[0] == l[-1]; tan[:-1] += d; tan[1:] += d
        if shut: tan[0] += d[-1]; tan[-1] += d[0]
        side = unit(np.cross(tan, nn)); s = np.sign((side * -inward[l]).sum(1).mean()); out = side * s; q = iu[l]; ud = np.zeros_like(q); du = np.diff(uvm[l], axis=0) * seg; ud[:-1] += du; ud[1:] += du; ud = ud + np.concatenate([du[-1:], np.zeros((m - 2, 2)), du[:1]]) * shut; ud = np.stack([ud[:, 1], -ud[:, 0]], 1); ud /= np.maximum(np.linalg.norm(ud, axis=1, keepdims=True), 1e-12); ud *= np.sign((ud * -q).sum(1).mean()); ring = [l]
        for a, h, uu, nb in ((round_, -t * .42, .0014, .55), (round_ * .75, -t * .95, .0028, -.25), (-.0016, -t - sink, .0046, -.9)): V.append(p + out * a + nn * h); N.append(unit(nn * max(nb, -.2) + out * (1 - abs(nb) * .5))); U.append(uvm[l] + ud * uu); src.append(l); hem.append(ok & (a > 0)); row.append(np.full(m, len(ring))); ring.append(np.arange(m) + o); o += m
        hem[0][l[ok]] = True
        for a, b in zip(ring[:-1], ring[1:]):
            i = np.nonzero(ok[:-1] & ok[1:])[0]; F.append(np.concatenate([np.stack([a[i + 1], a[i], b[i]], 1), np.stack([a[i + 1], b[i], b[i + 1]], 1)]))
        if ok.any(): pts.append(p[ok])
    F = np.concatenate(F); used, inv = np.unique(F, return_inverse=True); inv = inv.reshape(-1, 3); V, N, U, src, hem, row = (np.concatenate(q)[used] for q in (V, N, U, src, hem, row)); return dict(v=V, f=inv, n=N, uvm=U, fr=len(f), src=src, hem=hem, row=row, root=v[src], w=None if w is None else w[src], x=None if x is None else x[src]), (np.concatenate(pts) if pts else np.zeros((0, 3)))


def close_lips(patches, near=3.5e-4):
    """Where panels meet in a seam both sides get exactly the same points, on the cloth and on the folded lips, so that no slit opens when she moves"""
    V, N, W, R, Q = (np.concatenate([p[k] for p in patches]) for k in ('v', 'n', 'w', 'row', 'root')); e = cKDTree(Q).query_pairs(near, output_type='ndarray'); _, lab = connected_components(sp.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(Q),) * 2), False); _, i = np.unique(lab.astype(np.int64) * 16 + R, return_inverse=True); i = i.reshape(-1); c = np.bincount(i)
    mean = lambda a: (sp.csr_matrix((np.ones(len(i)), (i, np.arange(len(i)))), (len(c), len(i))) @ a / c[:, None])[i]; V, N, W = mean(V), unit(mean(N)), mean(W); o = 0
    for p in patches: m = len(p['v']); p['v'], p['n'], p['w'] = V[o:o + m], N[o:o + m], W[o:o + m]; o += m; k = p['fr']; a, b = fuse(p['v'], p['f'][:k]), fuse(p['v'], p['f'][k:]); p['f'], p['fr'] = np.concatenate([a, b]), len(a)


def trace(v, f, s, step=.001):
    """the line s = 0 on a mesh as dense points with the distance run along it"""
    v2, s2 = v, s; a, g, (z,) = clip(v2, f, s2, [s2[:, None]]); P, L, o = [], [], 0.
    for l in rims(g):
        on = np.abs(z[l, 0]) < 3e-5; cut = np.nonzero(~on)[0]; runs = np.split(l, cut) if len(cut) else [l]
        for r in runs:
            r = r[np.abs(z[r, 0]) < 3e-5]
            if len(r) < 2: continue
            p = a[r]; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; m = max(int(d[-1] / step), 2); q = np.linspace(0, d[-1], m); P.append(np.stack([np.interp(q, d, p[:, k]) for k in range(3)], 1)); L.append(q + o); o += d[-1] + .01
    return (np.concatenate(P), np.concatenate(L)) if P else (np.zeros((0, 3)), np.zeros(0))


class Look:
    """What a painter sees, one row per covered texture point: P place, N normal, T and B directions of the cloth, M cloth metres, id patch, x values carried by the mesh, edge distance to the open edge, along place on it, ao"""
    def noise(q, scale, seed=0, octaves=1, gain=.5, squash=None): return C.noise(q.P if squash is None else q.P * np.array(squash), scale, seed, octaves, gain)
    def image(q, a, empty=0.): o = np.full((q.size, q.size) + a.shape[1:], empty, F32); o[q.mask] = a; return o
    def soft(q, h, s):
        w = gaussian_filter(q.mask.astype(F32), s); return (gaussian_filter(q.image(h), s) / np.maximum(w, 1e-3))[q.mask]
    def curve(q, h, s=3.): d = h - q.soft(h, s); return np.clip(d / (np.percentile(np.abs(d), 96) + 1e-9), -1.5, 1.5)
    def near(q, line, far=.04):
        """distance to a line and place along it"""
        p, l = line
        if len(p) == 0: return np.full(len(q.P), 9.), np.zeros(len(q.P))
        d, i = cKDTree(p).query(q.P, distance_upper_bound=far, workers=2); ok = d < far; return np.where(ok, d, 9.), np.where(ok, l[np.where(ok, i, 0)], 0)


def finish(sheet, paint, around, body, name=None, rays=40, far=.10, ao_step=5, save=True, goal=None, keep_hems=False, also=None):
    S = sheet.size; q = Look(); q.size, q.px = S, sheet.px; ids = np.full((S, S), -1, np.int16); kx = max([0] + [p['x'].shape[1] for p in sheet.p if p.get('x') is not None]); A = np.zeros((S, S, 12 + kx), F32); V, F, U, NN, W, off = [], [], [], [], [], 0; q.names = [p['name'] for p in sheet.p]
    for i, p in enumerate(sheet.p):
        v, f, uv = p['v'], p['f'], p['uv']; n = p.get('n'); n = welded(v, f) if n is None else n; V.append(v); F.append(f + off); U.append(uv); NN.append(n); off += len(v); W.append(p['w'] if p.get('w') is not None else body.weights(v, only=p.get('only'), ban=p.get('ban')))
        t, s = C.tangents(v, f, p['uvm'], n); x = np.zeros((len(v), kx))          # along the threads, also where the patch lies upside down
        if p.get('x') is not None: x[:, :p['x'].shape[1]] = p['x']
        a, m = C.raster(uv, f, np.concatenate([v, n, t, s[:, None], p['uvm'], x], 1).astype(F32), S, S, 1.6); new = m & (ids < 0); ids[new] = i; A[new, :12 + kx] = a[new]
    q.mask = ids >= 0; a = A[q.mask]; del A; q.id = ids[q.mask]; q.P = a[:, :3].astype(float); q.N = unit(a[:, 3:6]); q.T = unit(a[:, 6:9] - q.N * (a[:, 6:9] * q.N).sum(1, keepdims=True)); q.B = np.cross(q.N, q.T) * np.sign(a[:, 9:10]); q.M = a[:, 10:12].astype(float); q.x = a[:, 12:]
    V, F, U, NN, W = np.concatenate(V), np.concatenate(F), np.concatenate(U), np.concatenate(NN), np.concatenate(W); q.edge, q.along = q.near(sheet.edge) if getattr(sheet, 'edge', None) is not None else (np.full(len(q.P), 9.), np.zeros(len(q.P)))
    pi, ni = q.image(q.P.astype(F32)), q.image(q.N.astype(F32)); q.ao = occlusion(pi, ni, q.mask, around, ao_step, rays, far)[q.mask] if around is not None else np.ones(len(q.P)); out = paint(q); m = q.mask; h = q.image(out['height']); N = C.bump(pi, ni, h, m); sl = out.get('slope')
    if sl is not None: N = unit(N - q.image((q.T * sl[:, :1] + q.B * sl[:, 1:2]).astype(F32)))
    W = W / np.maximum(W.sum(1, keepdims=True), 1e-9); part = np.concatenate([np.full(len(p['v']), i) for i, p in enumerate(sheet.p)]); before = len(F); lock = np.concatenate([p['hem'] if keep_hems and p.get('hem') is not None else np.zeros(len(p['v']), bool) for p in sheet.p]); keep, F, err = slim(V, F, NN, U, W, goal, S / sheet.px, lock=lock, part=part, also=also and also(V, W)); V, U, NN, W, part = (z[keep] for z in (V, U, NN, W, part))
    nm = C.normal_map(V, F, U, NN, N.astype(F32), m); mat = sheet.mat; full = lambda x: np.broadcast_to(np.asarray(x, F32), len(q.P)); pad = lambda x: C.bleed(q.image(x), m, 24); ao = q.ao * np.clip(full(out.get('cavity', 1.)), 0, 1)
    C.write(mat + '_color.png', C.srgb(pad(out['color'].astype(F32)))); C.write(mat + '_normal.png', nm); C.write(mat + '_orm.png', np.stack([pad(ao.astype(F32)), np.clip(pad(full(out['rough'])), .03, 1), pad(full(out.get('metal', 0.)))], -1))
    if save: C.save(name or mat.split('_', 1)[1], v=V.astype(F32), f=F.astype(np.int32), n=NN.astype(F32), uv=U.astype(F32), mat=mat, jn=np.array(body.jn), w=W.astype(F32), part=part, parts=np.array(q.names)); print(mat, 'triangles', before, 'reduced to', len(F), f'error {err * 1000:.2f} mm')
    return q


def stitches(q, d, along, at, step=.0045, wide=.0007, high=.0006):
    """a row of thread at the distance `at` from a line: height and mask"""
    x = np.abs(d - at) / wide; y = np.abs((along / step) % 1 - .5) * 2; m = np.clip(1 - x, 0, 1) * np.clip((.82 - y) * 6, 0, 1); hole = np.clip(1 - x * .7, 0, 1) * np.clip((y - .84) * 8, 0, 1); return m ** .6 * high - hole * high * 1.1 - np.exp(-(x / 2.2) ** 2) * high * .5, m


def flatlock(q, d, along, wide=.0034, step=.0022):
    """Flat seam as on sports cloth: a low ridge with fine threads across and three needle lines along it. Height and thread mask"""
    x = d / wide; c = .5 + .5 * np.cos(TAU * along / step); cross = c ** 1.4 * C.smooth(1.06, .94, x); rail = (np.exp(-((d - wide * .94) / .00048) ** 2) + np.exp(-(d / .00048) ** 2) * .8) * (.55 + .45 * c); m = np.clip(cross * .55 + rail * .8, 0, 1); return np.clip(1 - x ** 2, 0, 1) * .00045 + cross * .00012 + rail * .00020 - np.exp(-((d - wide - .0010) / .0008) ** 2) * .00045, m


def vents(m, pitch=.0040):
    """small knitted holes in staggered rows: distance to the nearest middle, in pitches"""
    a = m / pitch; o = np.full(len(a), 9.)
    for r in (0, 1): y = (np.round((a[:, 1] / .866 - r) / 2) * 2 + r) * .866; x = np.round(a[:, 0] - r * .5) + r * .5; o = np.minimum(o, np.hypot(a[:, 0] - x, a[:, 1] - y))
    return o


def faults(v, f, uv, part, most=3.):
    """area in square metres of every face that lies turned over in the texture or is stretched more than `most` times there, else 0"""
    a, b, c = (v[f[:, i]] for i in range(3)); p, q, r = (uv[f[:, i]] for i in range(3)); area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2; d, e = q - p, r - p; s = (d[:, 0] * e[:, 1] - d[:, 1] * e[:, 0]) / 2; w = part[f[:, 0]]; m = int(part.max()) + 1; side = np.sign(np.bincount(w, s, m)); A, S = np.bincount(w, area, m), np.bincount(w, np.abs(s), m); k = np.sqrt(A / np.maximum(S, 1e-18))[w]
    det = np.where(np.abs(s) < 1e-16, 1e-16, s * 2); tu = ((b - a) * e[:, 1:2] - (c - a) * d[:, 1:2]) / det[:, None]; tv = ((c - a) * d[:, 0:1] - (b - a) * e[:, 0:1]) / det[:, None]; g, h, x = (tu * tu).sum(1), (tv * tv).sum(1), (tu * tv).sum(1); long = np.sqrt((g + h) / 2 + np.sqrt(((g - h) / 2) ** 2 + x ** 2)) / np.maximum(k, 1e-12); return np.where((np.sign(s) != side[w]) | (long > most), area, 0)


def slim(v, f, n, uv, w, goal, size, limit=.004, lock=None, part=None, also=None):
    """Fewer triangles, only by leaving points out, so every point that stays keeps its place, texture place, normal and weights. Seams stay closed, locked points stay, no face looks away from its normals. Where a face would turn over in the texture, the points around it are kept and it tries again. also: where the points lie in a second pose, whose shape counts as much. Returns the kept points, the new faces and the error in metres"""
    def turn(g): a, b, c = v[g[:, 0]], v[g[:, 1]], v[g[:, 2]]; bad = (np.cross(b - a, c - a) * n[g].sum(1)).sum(1) < 0; g = g.copy(); g[bad] = g[bad][:, ::-1]; return g
    if not goal or len(f) <= goal: return np.arange(len(v)), turn(f), 0.
    import ctypes as ct, meshoptimizer as mo; Z = ct.c_size_t
    p = np.ascontiguousarray(np.round(v, 5), np.float32); big = float(np.ptp(p, axis=0).max()); too = np.zeros((len(v), 0)) if also is None else also; k = np.argsort(-w.var(0))[:min(26, 27 - too.shape[1])]; a = np.ascontiguousarray(np.concatenate([n, uv * size, too, w[:, k]], 1), np.float32); aw = np.r_[[.0040 / big] * 3, [1. / big] * (2 + too.shape[1]), [.25 / big] * len(k)].astype(np.float32); hold = np.zeros(len(v), bool) if lock is None else lock.copy(); part = np.zeros(len(v), int) if part is None else part; tree = cKDTree(v); before = faults(v, f, uv, part).sum(); best = None; first = None
    for _ in range(10):
        out = np.zeros(f.size, np.uint32); e = np.zeros(1, np.float32); c = mo.simplify_with_attributes(out, np.ascontiguousarray(f, np.uint32).reshape(-1), p, a, aw, Z(f.size), Z(len(p)), Z(12), Z(a.shape[1] * 4), Z(len(aw)), hold.astype(np.uint8), Z(goal * 3), ct.c_float(limit / big), ct.c_uint(0), e); g = out[:c].astype(np.int64).reshape(-1, 3)
        if best is not None and len(g) > goal: break
        x = faults(v, g, uv, part); score = x.sum(); first = score if first is None else first
        if best is None or score < best[0]: best = (score, g, float(e[0]) * big)
        i = np.nonzero(x > .3e-6)[0]
        if not len(i): break
        t = v[g[i]]; r = np.linalg.norm(t - t.mean(1, keepdims=True), axis=2).max(1) * (1.05 + .15 * _)
        for near in tree.query_ball_point(t.mean(1), r): hold[near] = True
    score, g, e = best; g = turn(g); print(f'  faces turned over or stretched in the texture: {before * 1e6:.0f} mm2 in the full mesh, {first * 1e6:.0f} after the first try, {score * 1e6:.0f} at the end'); keep = np.unique(g); return keep, np.searchsorted(keep, g), e


@njit(cache=True)
def _folds(U, V, P, lo, hi, wide, high, lean, out):
    K, m = P.shape[0], P.shape[1]
    for i in range(len(U)):
        u, v = U[i], V[i]; acc = 0.
        for k in range(K):
            if u < lo[k, 0] or u > hi[k, 0] or v < lo[k, 1] or v > hi[k, 1]: continue
            best = 1e9; t = 0.; sg = 1.
            for j in range(m - 1):
                ax, ay = P[k, j, 0], P[k, j, 1]; dx, dy = P[k, j + 1, 0] - ax, P[k, j + 1, 1] - ay; l = dx * dx + dy * dy + 1e-18; s = ((u - ax) * dx + (v - ay) * dy) / l; s = min(max(s, 0.), 1.); x, y = u - ax - dx * s, v - ay - dy * s; d = x * x + y * y
                if d < best: best = d; t = (j + s) / (m - 1); sg = 1. if dx * y - dy * x > 0 else -1.
            e = np.sin(np.pi * min(max(t, 0.), 1.)) ** .65; w = wide[k] * (.5 + .5 * e); x = best ** .5 * sg * lean[k] / w
            if abs(x) < 4.5: acc += high[k] * e * (np.exp(-x * x * (1.8 if x > 0 else .8)) - .55 * np.exp(-(x - 1.55) ** 2 * 1.6) - .20 * np.exp(-(x + 2.3) ** 2 * .7))
        out[i] = acc


def folds(u, v, lines, seed=0, jitter=1.):
    """Folds laid by hand: lines = [(u0, v0, u1, v1, u2, v2, width, height)], bent lines in metres that swell in the middle and run out at both ends, steep on one side with a valley next to it. Height for every point"""
    r = np.random.default_rng(seed); L = np.array(lines, float); k = len(L); t = np.linspace(0, 1, 13)[None, :, None]; A, B, D = (L[:, None, i:i + 2] + r.normal(0, .0022 * jitter, (k, 1, 2)) for i in (0, 2, 4)); P = A * (1 - t) ** 2 + B * 2 * t * (1 - t) + D * t ** 2; w = r.normal(0, 1, (k, 5)); P[..., 1] += np.stack([np.interp(t[0, :, 0], np.linspace(0, 1, 5), q) for q in w]) * L[:, 6:7] * .35 * jitter
    wide, high = L[:, 6] * r.uniform(.85, 1.2, k), L[:, 7] * r.uniform(.75, 1.2, k); pad = wide[:, None] * 4.5; out = np.zeros(len(u)); _folds(np.asarray(u, float), np.asarray(v, float), P, P.min(1) - pad, P.max(1) + pad, wide, high, r.choice([-1., 1.], k, p=[.3, .7]), out); return out


def kites(u, v, much, px, wide=.0104, high=.0190):
    """a print of small blades, points down, in staggered rows. much (0 to 1) is their size, so they can grow out of nothing. px = size of a texture point in metres. Mask with clean edges"""
    o = np.zeros(len(u)); much = np.clip(much, 0, 1); L, W = .54 * high * much ** .5 + 1e-6, .30 * wide * much
    for r in (0, .5): x, y = u / wide - r, v / high - r; x, y = (x - np.round(x)) * wide, (y - np.round(y)) * high; t = (y + L) / (2 * L); o = np.maximum(o, np.clip((W * np.minimum(t / .32, (1 - t) / .68) - np.abs(x)) / px + .5, 0, 1) * (much > .02))
    return o


def claw(u, v, size, px):
    """her sign: three slim blades spread out from one point above, each split down the middle. (u, v) = metres from its middle, v down. Mask with clean edges"""
    o = np.zeros(len(u)); v = v + size * .62
    for a, far in ((-.36, .96), (0, 1.16), (.36, .96)): along, across = u * np.sin(a) + v * np.cos(a), np.abs(u * np.cos(a) - v * np.sin(a)); t = (along / size - .20) / (far - .20); d = np.minimum(size * .064 * np.minimum(t / .30, (1 - t) / .70) - across, np.where(t < .90, across - size * .009, 1)); o = np.maximum(o, np.clip(d / px + .5, 0, 1))
    return o


def pucker(q, d, along, wide=.0065, gap=.0065, seed=0):
    """cloth gathered a little by the thread of a seam: short waves square to the seam. About -1..1"""
    return C.noise(np.stack([along, along * 0 + seed * .37, np.minimum(d, .05) * .25], 1), gap, 700 + seed, 2) * np.exp(-(d / wide) ** 2)


def creases(a, b, gap, seed, long=.16):
    """pulled folds: narrow ridges that run along a, spaced along b (metres), broken and uneven. 0..1"""
    p = np.stack([a * long, b, a * 0 + seed * 1.37], 1); p[:, 1] += C.noise(p * [2.2, .4, 1], gap * 2.2, seed + 5, 2) * gap * .8; n = C.noise(p, gap, seed, 2); return np.clip(n * 1.5 + .12, 0, 1) ** 1.35
