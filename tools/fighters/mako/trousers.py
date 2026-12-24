"""Heavy work trousers, close to the leg and tucked into the boots, and the leather sewn on the knees.
The shape follows from the body: a smooth level of its distance field, 5 to 18 mm off the skin, plus folds. All heights come from its joints, so another body needs no new numbers.
   python trousers.py        surface, folds, pictures
   python trousers.py sim    settles the folds again with the cloth solver in a fighting stance, then the same"""
import sys
from scipy import ndimage, sparse
from scipy.spatial import cKDTree
from kit import *

B, IX = joints(); NB = len(B)
COLS, ROWS, RISE, KNEE, BOOT = 160, 192, 44, 118, 176     # fine grid of one leg: around, down, the row where the legs part, the row at the knee, the row at the edge of the boot
STEP = 4                                                   # the game mesh takes every fourth line
LOW = ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'thigh_r', 'calf_r', 'foot_r', 'ball_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l')
STANCE = ('Punch_Jab', 0.)


def finer(v, w, f):
    """Every triangle becomes four, rounded (Loop)."""
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); o = np.r_[f[:, 2], f[:, 0], f[:, 1]]; u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.reshape(-1); n = len(v); cnt = np.bincount(inv)
    s = np.zeros((len(u), 3)); np.add.at(s, inv, v[o]); mid = (v[u[:, 0]] + v[u[:, 1]]) * .375 + s * .125; rim = cnt != 2; mid[rim] = (v[u[rim, 0]] + v[u[rim, 1]]) / 2
    a = np.zeros((n, 3)); np.add.at(a, u[:, 0], v[u[:, 1]]); np.add.at(a, u[:, 1], v[u[:, 0]]); k = np.bincount(u.ravel(), minlength=n); b = np.where(k == 3, 3 / 16, 3 / (8 * np.maximum(k, 1)))[:, None]; nv = v * (1 - k[:, None] * b) + a * b; ed = np.unique(u[rim]); nv[ed] = v[ed]
    x, y, z = inv.reshape(3, -1) + n; return np.concatenate([nv, mid]), np.concatenate([w, (w[u[:, 0]] + w[u[:, 1]]) / 2]), np.concatenate([np.stack(t, 1) for t in ((f[:, 0], x, z), (f[:, 1], y, x), (f[:, 2], z, y), (x, y, z))])


RAISE = .050                                               # how much higher trousers and belt sit over the spine than at the buckle


class Man:
    """The body under the clothes and the heights that matter, read off its joints and its surface."""
    def __init__(s):
        b = load('body'); s.v, s.w, s.P = np.asarray(b['v'], float), np.asarray(b['w'], float), b['P']; f = tris(b['q']); on = np.isin(s.w.argmax(1), [IX[n] for n in LOW]); f = f[on[f].all(1)]
        for _ in range(2): s.v, s.w, f = finer(s.v, s.w, f)
        u = np.unique(f); k = np.full(len(s.v), -1); k[u] = np.arange(len(u)); s.v, s.w, s.f = s.v[u], s.w[u], k[f]
        hip, knee, ankle = (s.P[IX[n]][1] for n in ('thighR', 'shinR', 'footR')); s.hip, s.knee = hip, knee; s.belt = hip + .158 * (hip - knee); s.top = s.belt + .016; s.boot = ankle + .437 * (knee - ankle); s.end = ankle + .27 * (knee - ankle)
        mid = np.flatnonzero((np.abs(s.v[:, 2]) < 2e-3) & (s.v[:, 1] < hip) & (s.v[:, 1] > knee) & np.isin(s.w.argmax(1), [IX['pelvis']])); c = mid[s.v[mid, 1].argmin()]; s.fork = s.v[c].copy(); s.fork[2] = 0
        p = s.v[np.abs(s.v[:, 1] - s.belt) < .02, 0]; s.cx = (p.min() + p.max()) / 2
    def climb(s, p):
        """The soft slope of the waist: nothing at the buckle, half at the sides, all of it in the small of the back."""
        return RAISE * smooth(np.radians(15), np.radians(165), np.abs(np.arctan2(p[..., 2], p[..., 0] - s.cx)))


def skin(v, w, M): return np.einsum('nij,nj->ni', np.einsum('nb,bij->nij', w, M[0]), v) + w @ M[1]
def unskin(v, w, M): return np.linalg.solve(np.einsum('nb,bij->nij', w, M[0]), (v - w @ M[1])[..., None])[..., 0]
def stance(clip=STANCE[0], t=STANCE[1]):
    from clips import turn
    M = turn(clip, t); return M[:, :3, :3], M[:, :3, 3]


# ---- the surface: a smooth level of the distance to the body
CELL = .005


class Skin:
    """Distance to one side of the body. The hollows a cloth would span (seat, groin, back of the knee) are filled."""
    def __init__(s, man, side):
        f = man.f[(man.v[man.f][:, :, 1] > man.end - .10).any(1)]; d, s.lo = field(man.v, man.f, CELL, .06); e = ndimage.distance_transform_edt; solid = d < 0; z = s.lo[2] + np.arange(d.shape[2]) * CELL; j = int(np.ceil((man.fork[1] - s.lo[1]) / CELL))
        def shut(a, r): near = e(~a) <= r; return a | (e(near) > r)
        torso = solid.copy(); torso[:, :j] = False; leg = solid & (z * side > -.0026)[None, None]; leg[:, j + 14:] = False; torso, leg = shut(torso, 8), shut(leg, 5)
        soft = lambda a: ndimage.gaussian_filter(e(~a) - e(a), 1.3) * CELL
        s.torso, leg = soft(torso), soft(leg); s.d = np.minimum(s.torso, leg); s.side = side; ys = s.lo[1] + np.arange(d.shape[1]) * CELL; s.ys = ys; half = solid & (z * side > 0)[None, None]; X = s.lo[0] + np.arange(d.shape[0]) * CELL
        n = np.maximum(half.sum((0, 2)), 1); s.c = np.stack([(half.sum(2) * X[:, None]).sum(0) / n, (half.sum(0) * (z * side)[None]).sum(1) / n], 1); s.c = ndimage.gaussian_filter1d(s.c, 3, axis=0, mode='nearest')
    def at(s, p, grid=None): return ndimage.map_coordinates(s.d if grid is None else grid, [(p[..., k] - s.lo[k]) / CELL for k in range(3)], order=1, mode='nearest')
    def slope(s, p): h = .004; return unit(np.stack([s.at(p + h * np.eye(3)[k]) - s.at(p - h * np.eye(3)[k]) for k in range(3)], -1))
    def out(s, o, d, level, far=.30, grid=None):
        """From inside point o along d until the distance reaches level."""
        t = np.arange(.0, far, .003); a = np.stack([s.at(o + d * k, grid) for k in t]) - level; inside = np.maximum.accumulate(a < 0, 0); hit = inside[:-1] & (a[:-1] < 0) & (a[1:] >= 0); i = np.where(hit.any(0), hit.argmax(0), len(t) - 2); A, C = (np.take_along_axis(a, (i + k)[None], 0)[0] for k in (0, 1)); return t[i] + .003 * np.clip(A / np.where(np.abs(A - C) < 1e-9, 1e-9, A - C), 0, 1)


ROWS_AT = [0, 22, 44, 69, 94, 106, 118, 133, 153, 167, 174, 180, 192]
OFF = np.array([[5, 7, 10, 10, 9, 8, 8, 8, 10, 15, 16, 7, 5], [5, 7, 10, 11, 11, 11, 10, 10, 12, 16, 17, 7, 5], [5, 8, 12, 12, 12, 14, 15, 14, 13, 16, 17, 7, 5], [6, 9, 12, 7, 8, 10, 11, 11, 12, 15, 16, 7, 5]]) * .001      # mm off the skin: front, outside, back, inside


def offsets():
    """The distance of the cloth from the skin on the fine grid (rows, columns)."""
    r = np.arange(ROWS + 1); t = np.stack([np.interp(r, ROWS_AT, o) for o in OFF], 1); c = np.arange(COLS + 1) / COLS * 4; k = np.array([0, 1, 2, 3, 4]); u = np.concatenate([t[:, 3:4], t], 1); i = np.clip(c.astype(int), 0, 3); f = c - i; f = f * f * (3 - 2 * f); return u[:, i] * (1 - f) + u[:, i + 1] * f


def even(p, a, half):
    """New angles so that the points sit evenly along each half of every ring."""
    e = np.concatenate([np.zeros(p.shape[:1] + (1,)), np.cumsum(np.linalg.norm(np.diff(p, axis=1), axis=-1), 1)], 1); out = a.copy()
    for i in range(len(p)): m = np.interp(half, a[i], e[i]); out[i] = np.interp(np.r_[np.linspace(0, m, COLS // 2 + 1), np.linspace(m, e[i, -1], COLS // 2 + 1)[1:]], e[i], a[i])
    return out


def surface(man, side):
    """One leg panel on the body in the bind pose: rows from the waistband down into the boot, columns front seam, outside, back seam."""
    S = Skin(man, side); o = offsets(); G = np.zeros((ROWS + 1, COLS + 1, 3)); flip = np.array([1, 1, side]); at = lambda y: np.stack([np.interp(y, S.ys, S.c[:, k]) for k in (0, 1)], -1)
    # the middle seam, down the belly, under and up the seat
    q = np.array([man.fork[0], man.top, 0]); th = np.radians(np.linspace(0, -240, 481)); d = np.stack([np.cos(th), np.sin(th), 0 * th], 1); lv = np.interp(np.abs(th + np.pi / 2), [0, .5, np.pi / 2], [.011, .010, .006]); m = q + d * S.out(np.broadcast_to(q, d.shape), d, lv, .34, S.torso)[:, None]; m = np.stack([ndimage.gaussian_filter1d(m[:, k], 2.5, mode='nearest') for k in range(3)], 1)
    end = m[:, 1].argmin(); end += int(np.argmax(m[end:, 1] >= man.top + RAISE)); m = m[:end + 1]; m[-1] += (m[-2] - m[-1]) * (m[-1, 1] - man.top - RAISE) / max(m[-1, 1] - m[-2, 1], 1e-6)       # up to the raised waist
    low = np.flatnonzero(m[:, 1] < m[:, 1].min() + .006); i = low[np.abs(m[low, 0] - man.fork[0]).argmin()]; fork = m[i]; walk = lambda c: (lambda e: np.stack([np.interp(np.linspace(0, e[-1], RISE + 1), e, c[:, k]) for k in range(3)], 1))(np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); F, K = walk(m[:i + 1]), walk(m[:i - 1:-1])
    # the leg: level rings
    r = np.arange(RISE, ROWS + 1); y = np.interp(r, [RISE, KNEE, BOOT, ROWS], [fork[1], man.knee, man.boot, man.end]); y = ndimage.gaussian_filter1d(y, 5, mode='nearest'); y[0] = fork[1]; c = at(y); first = np.arctan2(-c[0, 1], fork[0] - c[0, 0]); a0 = -np.pi / 2 + (first + np.pi / 2) * smooth(40, 0, r - RISE)
    ang = a0[:, None] + np.linspace(0, 2 * np.pi, COLS + 1)[None]; u = np.linspace(0, 1, COLS + 1); u = np.minimum(u, 1 - u); dip = .034 * np.sin(np.pi * np.clip(u / .24, 0, 1) ** .62) ** 1.5 * smooth(34, 0, r - RISE)[:, None]; level_ = y[:, None] - dip
    def rings(ang, c, y, lv, lim=True):
        dirs = np.stack([np.cos(ang), 0 * ang, np.sin(ang)], -1); y = y if y.ndim == 2 else y[:, None] * np.ones((1, COLS + 1)); q = at(y); org = np.stack([q[..., 0], y, q[..., 1]], -1); t = S.out(org * flip, dirs * flip, lv); wall = np.where(dirs[..., 2] < -1e-3, (org[..., 2] - .0018) / np.maximum(-dirs[..., 2], 1e-3), 9.); return org + dirs * (np.minimum(t, wall) if lim else t)[..., None]
    p = rings(ang, c, level_, o[RISE:]); ang = even(p, ang, np.pi / 2); p = rings(ang, c, level_, o[RISE:]); p[:, 0] = p[:, -1] = (p[:, 0] + p[:, -1]) / 2; p[0, [0, -1]] = fork; G[RISE:] = p
    # the waistband
    c = at(np.array([man.top, man.top + RAISE])); a = np.linspace(np.arctan2(-c[0, 1], F[0, 0] - c[0, 0]), 2 * np.pi + np.arctan2(-c[1, 1], K[0, 0] - c[1, 0]), COLS + 1)[None]; y = np.full((1, COLS + 1), man.top)
    for i in range(6):
        p = rings(a, c, y, o[:1], False); y = man.top + man.climb(p)
        if i == 2: a = even(p, a, np.pi / 2)
    G[0] = p[0]; G[0, 0], G[0, -1] = F[0], K[0]
    # between waistband, middle seam and leg: evened out while it keeps its distance
    def settle(P, lv, n):
        for _ in range(n):
            P[1:-1, 1:-1] = P[1:-1, 1:-1] * .1 + (P[:-2, 1:-1] + P[2:, 1:-1] + P[1:-1, :-2] + P[1:-1, 2:]) * .225; q = P[1:-1, 1:-1] * flip; g = S.slope(q) * flip; miss = np.clip(lv[1:-1, 1:-1] - S.at(q), -.012, .012); stuck = (P[1:-1, 1:-1, 2] < .004) & (g[..., 2] < 0) & (miss > 0); g[..., 2] = np.where(stuck, 0, g[..., 2]); P[1:-1, 1:-1] += g * miss[..., None]; P[1:-1, 1:-1, 2] = np.maximum(P[1:-1, 1:-1, 2], .0016)
        return P
    s, u = np.linspace(0, 1, RISE + 1)[:, None, None], np.linspace(0, 1, COLS + 1)[None, :, None]; T_, L_ = G[0][None], G[RISE][None]; P = (1 - s) * T_ + s * L_ + (1 - u) * F[:, None] + u * K[:, None] - ((1 - s) * (1 - u) * T_[:, :1] + (1 - s) * u * T_[:, -1:] + s * (1 - u) * L_[:, :1] + s * u * L_[:, -1:]); lv = o[:RISE + 1]
    small = settle(P[::4, ::4].copy(), lv[::4, ::4], 160); big = np.stack([ndimage.zoom(small[..., k], (RISE / (RISE / 4 + 0) * (RISE / 4 + 1 / 4) / (RISE / 4 + 1), 1), order=1) if False else ndimage.map_coordinates(small[..., k], np.meshgrid(np.arange(RISE + 1) / 4, np.arange(COLS + 1) / 4, indexing='ij'), order=1) for k in range(3)], -1); big[0], big[-1], big[:, 0], big[:, -1] = P[0], P[-1], P[:, 0], P[:, -1]; G[:RISE + 1] = settle(big, lv, 70)
    m = G.copy()
    for _ in range(2):                       # takes the steps of the distance grid out again, seams and rims stay
        q = np.concatenate([m[RISE:, -9:-1], m[RISE:], m[RISE:, 1:9]], 1); m[RISE + 1:] = ndimage.gaussian_filter(q, (2.6, 2.6, 0), mode='nearest')[1:, 8:-8]; m[RISE:, -1] = m[RISE:, 0]; q = m[:RISE + 12]; f = np.array([1, 1, -1]); t = ndimage.gaussian_filter(np.concatenate([q[:, 9:0:-1] * f, q, q[:, -2:-11:-1] * f], 1), (2.6, 3.2, 0), mode='nearest')[:RISE + 1, 9:-9]; e = np.minimum(np.arange(COLS + 1), COLS - np.arange(COLS + 1)); k = np.maximum(smooth(RISE, RISE - 7, np.arange(RISE + 1))[:, None], smooth(1, 6, e)[None])[..., None]; m[1:RISE + 1] += ((t - m[:RISE + 1]) * k)[1:]; m[:, :, 2] = np.maximum(m[:, :, 2], .0016 * (np.arange(COLS + 1) % COLS > 0))
    m[:, :, 1] = np.where(np.arange(ROWS + 1)[:, None] > RISE + 40, G[:, :, 1], m[:, :, 1]); return m * flip, S


def index(step=1):
    """Vertex numbers of both panels, with the shared ones (rise, inside leg, crotch) counted once."""
    R_, C = ROWS // step, COLS // step; rise = RISE // step; I = np.arange(2 * (R_ + 1) * (C + 1)).reshape(2, R_ + 1, C + 1)
    I[:, rise:, C] = I[:, rise:, 0]; I[1, :rise + 1, 0] = I[0, :rise + 1, 0]; I[1, :rise, C] = I[0, :rise, C]; I[:, rise, 0] = I[0, rise, 0]; I[:, rise, C] = I[0, rise, 0]
    u, inv = np.unique(I, return_inverse=True); return inv.reshape(I.shape), u


# ---- the cloth solver: many small steps, one pass each (extended position based dynamics)
@nb.njit(cache=True)
def paint(a, b, n):
    """Groups the links so that no two of one group touch the same point."""
    seen = np.zeros(n, np.int64); out = np.zeros(len(a), np.int64)
    for k in range(len(a)):
        m = seen[a[k]] | seen[b[k]]; c = 0
        while (m >> c) & 1: c += 1
        out[k] = c; seen[a[k]] |= 1 << c; seen[b[k]] |= 1 << c
    return out


@nb.njit(parallel=True, fastmath=True, cache=True)
def run(x, inv, a, b, rest, soft, start, sdf, lo, cell, gap, gravity, frames, sub, drag, rub, thick, grid_id, far):
    n = len(x); C = grid_id[:, 2].max(); v = np.zeros_like(x); h = 1. / 60 / sub; shape = np.array(sdf.shape); p = x.copy(); size = thick * 1.6
    for frame in range(frames):
        for s in range(sub):
            for i in nb.prange(n):
                if inv[i] > 0:
                    v[i, 1] -= gravity * h
                    for k in range(3): v[i, k] *= drag; p[i, k] = x[i, k]; x[i, k] += v[i, k] * h
                else:
                    for k in range(3): p[i, k] = x[i, k]
            for g in range(len(start) - 1):
                for l in nb.prange(start[g], start[g + 1]):
                    i, j = a[l], b[l]; wi, wj = inv[i], inv[j]
                    if wi + wj == 0: continue
                    d0, d1, d2 = x[i, 0] - x[j, 0], x[i, 1] - x[j, 1], x[i, 2] - x[j, 2]; le = np.sqrt(d0 * d0 + d1 * d1 + d2 * d2) + 1e-12
                    al = soft[l]; c = le - rest[l]
                    if al < 0:                      # a stiff fold: only pushes apart
                        if c > 0: continue
                        al = -al
                    k = -c / (wi + wj + al / (h * h)) / le
                    x[i, 0] += wi * k * d0; x[i, 1] += wi * k * d1; x[i, 2] += wi * k * d2; x[j, 0] -= wj * k * d0; x[j, 1] -= wj * k * d1; x[j, 2] -= wj * k * d2
            for i in nb.prange(n):
                if inv[i] == 0: continue
                gx, gy, gz = (x[i, 0] - lo[0]) / cell, (x[i, 1] - lo[1]) / cell, (x[i, 2] - lo[2]) / cell; ix, iy, iz = int(gx), int(gy), int(gz)
                if ix < 1 or iy < 1 or iz < 1 or ix >= shape[0] - 2 or iy >= shape[1] - 2 or iz >= shape[2] - 2: continue
                fx, fy, fz = gx - ix, gy - iy, gz - iz; d = 0.; nx = 0.; ny = 0.; nz = 0.
                for q in range(8):
                    qx, qy, qz = q & 1, (q >> 1) & 1, q >> 2; s0 = sdf[ix + qx, iy + qy, iz + qz]; wx, wy, wz = (fx if qx else 1 - fx), (fy if qy else 1 - fy), (fz if qz else 1 - fz)
                    d += s0 * wx * wy * wz; nx += s0 * (1. if qx else -1.) * wy * wz; ny += s0 * (1. if qy else -1.) * wx * wz; nz += s0 * (1. if qz else -1.) * wx * wy
                if d > far[i]:                      # held close by the waistband and the cut
                    le = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-9; push = min((d - far[i]) * .25, .003) / le; x[i, 0] -= nx * push; x[i, 1] -= ny * push; x[i, 2] -= nz * push
                if d < gap[i]:
                    le = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-9; nx /= le; ny /= le; nz /= le; push = min(gap[i] - d, .01); x[i, 0] += nx * push; x[i, 1] += ny * push; x[i, 2] += nz * push
                    m0, m1, m2 = x[i, 0] - p[i, 0], x[i, 1] - p[i, 1], x[i, 2] - p[i, 2]; mn = m0 * nx + m1 * ny + m2 * nz; m0 -= mn * nx; m1 -= mn * ny; m2 -= mn * nz; lt = np.sqrt(m0 * m0 + m1 * m1 + m2 * m2) + 1e-12
                    k = min(1., rub * push / lt); x[i, 0] -= m0 * k; x[i, 1] -= m1 * k; x[i, 2] -= m2 * k
            for i in nb.prange(n):
                for k in range(3): v[i, k] = (x[i, k] - p[i, k]) / h
        # the cloth keeps clear of itself, once per picture
        if thick > 0:
            key = np.empty(n, np.int64)
            for i in nb.prange(n): key[i] = ((int(np.floor(x[i, 0] / size)) * 73856093) ^ (int(np.floor(x[i, 1] / size)) * 19349663) ^ (int(np.floor(x[i, 2] / size)) * 83492791)) & 262143
            order = np.argsort(key); first = np.full(262145, n, np.int64)
            for r in range(n - 1, -1, -1): first[key[order[r]]] = r
            move = np.zeros_like(x)
            for i in nb.prange(n):
                if inv[i] == 0: continue
                c0, c1, c2 = int(np.floor(x[i, 0] / size)), int(np.floor(x[i, 1] / size)), int(np.floor(x[i, 2] / size)); m = 0
                for q in range(27):
                    kk = (((c0 + q % 3 - 1) * 73856093) ^ ((c1 + (q // 3) % 3 - 1) * 19349663) ^ ((c2 + q // 9 - 1) * 83492791)) & 262143; r = first[kk]
                    while r < n and key[order[r]] == kk:
                        j = order[r]; r += 1
                        if j == i: continue
                        if abs(grid_id[i, 1] - grid_id[j, 1]) < 5:
                            ci, cj = grid_id[i, 2], grid_id[j, 2]; dc = abs(ci - cj) if grid_id[i, 0] == grid_id[j, 0] else 999; dc = min(dc, ci + cj, 2 * C - ci - cj)
                            if grid_id[i, 0] == grid_id[j, 0]: dc = min(dc, C - abs(ci - cj))
                            if dc < 5: continue
                        e0, e1, e2 = x[i, 0] - x[j, 0], x[i, 1] - x[j, 1], x[i, 2] - x[j, 2]; le = np.sqrt(e0 * e0 + e1 * e1 + e2 * e2) + 1e-9
                        if le < thick: k = (thick - le) / le * .35; move[i, 0] += e0 * k; move[i, 1] += e1 * k; move[i, 2] += e2 * k; m += 1
                if m:
                    for k in range(3): x[i, k] += move[i, k] / m; v[i, k] *= .6
    return x


def field(v, tri, cell=.005, pad=.05):
    """Signed distance to a closed mesh on a grid."""
    lo, hi = v.min(0) - pad, v.max(0) + pad; n = np.ceil((hi - lo) / cell).astype(int); inside = np.zeros(n, np.int16); _fill(v[tri], lo, cell, inside); solid = inside != 0
    d = ndimage.gaussian_filter(ndimage.distance_transform_edt(~solid) - ndimage.distance_transform_edt(solid), .8) * cell; lo = lo + cell / 2; near = np.argwhere(np.abs(d) < .022); p = lo + near * cell; s, j = cKDTree(v).query(p, 4, workers=-1); n = normals(v, tri).astype(float); q = 1 / (s * s + 1e-6)      # exact next to the skin
    d[tuple(near.T)] = (((p[:, None] - v[j]) * n[j]).sum(-1) * q).sum(1) / q.sum(1); return d.astype(np.float64), lo
@nb.njit(cache=True)
def _fill(t, lo, cell, out):
    nx, ny, nz = out.shape
    for k in range(len(t)):
        a, b, c = t[k, 0], t[k, 1], t[k, 2]; ar = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2])
        if abs(ar) < 1e-14: continue
        sg = -1 if ar > 0 else 1                     # leaving on faces that look along +x
        y0, y1 = min(a[1], b[1], c[1]), max(a[1], b[1], c[1]); z0, z1 = min(a[2], b[2], c[2]), max(a[2], b[2], c[2])
        for j in range(max(0, int(np.ceil((y0 - lo[1]) / cell - .5))), min(ny - 1, int(np.floor((y1 - lo[1]) / cell - .5))) + 1):
            y = lo[1] + (j + .50013) * cell
            for l in range(max(0, int(np.ceil((z0 - lo[2]) / cell - .5))), min(nz - 1, int(np.floor((z1 - lo[2]) / cell - .5))) + 1):
                z = lo[2] + (l + .50017) * cell; w0 = ((b[1] - y) * (c[2] - z) - (c[1] - y) * (b[2] - z)) / ar; w1 = ((c[1] - y) * (a[2] - z) - (a[1] - y) * (c[2] - z)) / ar; w2 = 1 - w0 - w1
                if w0 < 0 or w1 < 0 or w2 < 0: continue
                x = w0 * a[0] + w1 * b[0] + w2 * c[0]; i = int(np.ceil((x - lo[0]) / cell - .5)); i = min(max(i, 0), nx - 1); out[i, j, l] += sg
    for j in range(ny):
        for l in range(nz):
            s = 0
            for i in range(nx): s += out[i, j, l]; out[i, j, l] = -s


SLACK_AT, SLACK = [0, 22, 60, 96, 112, 126, 146, 164, 175, 180, ROWS], [1.0, 1.01, 1.03, 1.04, 1.05, 1.05, 1.04, 1.07, 1.07, 1.0, 1.0]   # how much longer the cloth is than the leg, by row: that is what makes folds


def links(I, X, stiff):
    """All links of the cloth with their rest lengths. stiff: 0..1 per point, for the leather on the knee."""
    out = []
    def add(a, b, soft, long=1., k=None): a, b = a.ravel(), b.ravel(); ok = a != b; r = np.linalg.norm(X[a] - X[b], axis=1); out.append((a[ok], b[ok], (r * (np.broadcast_to(long, a.shape) if np.ndim(long) == 0 else long.ravel()))[ok], (np.full(len(a), soft) if k is None else k.ravel() * soft)[ok]))
    for g in (0, 1):
        J = I[g]; R_, C = J.shape[0] - 1, J.shape[1] - 1; rows = np.arange(R_)[:, None] / R_; slack = np.interp(rows * ROWS, SLACK_AT, SLACK) * np.ones((1, C + 1))
        add(J[:, :-1], J[:, 1:], 2e-8); add(J[:-1], J[1:], 2e-8, slack); add(J[:-1, :-1], J[1:, 1:], 6e-7, slack[:, :-1] ** .7); add(J[:-1, 1:], J[1:, :-1], 6e-7, slack[:, :-1] ** .7)
        w2 = lambda a: 1 / (1 + 14 * stiff[a])
        ring = J[RISE * R_ // ROWS + 1:, :-1]; add(ring, np.roll(ring, -2, 1), -1.2e-5, 1., w2(ring)); top = J[:RISE * R_ // ROWS + 1]; add(top[:, :-2], top[:, 2:], -1.2e-5, 1., w2(top[:, :-2])); add(J[:-2], J[2:], -1.6e-5, slack[:-1], w2(J[:-2]))
        ring4 = ring; add(ring4, np.roll(ring4, -5, 1), -7e-5, 1., w2(ring4)); add(J[:-5], J[5:], -1.1e-4, slack[:-4], w2(J[:-5]))
    a, b, r, s = (np.concatenate([o[k] for o in out]) for k in range(4)); key = np.minimum(a, b) * 10000000 + np.maximum(a, b) + (np.abs(s) > 1e-6) * int(1e14); _, u = np.unique(key, return_index=True); return a[u], b[u], r[u], s[u]


def solve(x, pinned, I, X, sdf, lo, cell, gap, far, stiff, frames, sub, thick, gravity=9.8, drag=.9985):
    n = len(x); a, b, r, s = links(I, X, stiff); g = paint(a, b, n); o = np.argsort(g, kind='stable'); start = np.r_[np.searchsorted(g[o], np.arange(g.max() + 1)), len(a)]
    ident = np.zeros((n, 3), np.int64)
    for k in (0, 1): rr, cc = np.meshgrid(np.arange(I.shape[1]), np.arange(I.shape[2]), indexing='ij'); ident[I[k].ravel()] = np.stack([np.full(rr.size, k), rr.ravel(), cc.ravel()], 1)
    return run(x.copy(), np.where(pinned, 0., 1.), a[o], b[o], r[o], s[o], start, sdf, lo, cell, gap, gravity, frames, sub, drag, .9, thick, ident, far)


class Hoop:
    """Weights of the skin around the waist by direction and height, evened out. Belt, buckle and waistband all read them here, so they move as one and stay on the body."""
    def __init__(s, man):
        v, w = man.v, man.w; p = v[np.abs(v[:, 1] - man.belt) < .02]; s.c = np.array([(p[:, 0].min() + p[:, 0].max()) / 2, 0]); s.y = np.linspace(man.belt - .10, man.belt + .16, 27); s.man = man; s.a = np.linspace(-np.pi, np.pi, 73); on = (v[:, 1] > s.y[0] - .05) & (v[:, 1] < s.y[-1] + .05); v, w = v[on], w[on]
        a = np.arctan2(v[:, 2], v[:, 0] - s.c[0]); y, d = np.meshgrid(s.y, s.a, indexing='ij'); t = (d.reshape(-1, 1) - a + np.pi) % (2 * np.pi) - np.pi; K = np.exp(-((y.reshape(-1, 1) - v[:, 1]) / .024) ** 2 - (t * .19 / .05) ** 2); t = K @ w / K.sum(1, keepdims=True); legs = [IX['thigh_r'], IX['thigh_l']]; t[:, IX['pelvis']] += t[:, legs].sum(1) * .20; t[:, legs] *= .80; s.t = t.reshape(27, 73, NB); s.mid = man.belt
        s.on = np.flatnonzero(s.t.max((0, 1)) > .002)
    def at(s, p):
        a = np.arctan2(p[..., 2], p[..., 0] - s.c[0]); m = s.mid + s.man.climb(p); q = [np.clip((m + (p[..., 1] - m) * .58 - s.y[0]) / (s.y[1] - s.y[0]), 0, 26), (a + np.pi) / (2 * np.pi) * 72]; out = np.zeros(p.shape[:-1] + (NB,))
        for b in s.on: out[..., b] = ndimage.map_coordinates(s.t[..., b], q, order=1)
        return out / out.sum(-1, keepdims=True)


def covered(man):
    """The points of the body that lie under trousers and belt for good: the packer leaves the skin there out, so it can never come through."""
    p = np.asarray(load('body')['v'], float); return p[:, 1] < man.belt + .004 + man.climb(p)


def four(w):
    """At most four joints per point, as in the game."""
    w = w.copy(); k = np.sort(w, 1)[:, -4][:, None]; w[(w < k) | (w < .004)] = 0; return w / w.sum(1, keepdims=True)


def cloth_weights(G, u, man):
    """Weights of the skin underneath, evened out, every leg only from its own side."""
    X = np.concatenate([G[0].reshape(-1, 3), G[1].reshape(-1, 3)]); n = len(X); out = np.zeros((n, NB))
    for s, k in (('r', 0), ('l', 1)):
        ok = [IX[b] for b in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'thigh_' + s, 'calf_' + s, 'foot_' + s, 'ball_' + s)]; ww = np.zeros_like(man.w); ww[:, ok] = man.w[:, ok]; near = ww.sum(1) > .5; t = cKDTree(man.v[near]); sel = np.arange(k * n // 2, (k + 1) * n // 2); d, j = t.query(X[sel], 12); q = 1 / (d + .01) ** 2; out[sel] = (ww[near][j] * q[..., None]).sum(1) / q.sum(1)[:, None]
    W = out.reshape(2, ROWS + 1, COLS + 1, NB); W = W / W.sum(-1, keepdims=True)
    for k in (0, 1):
        q = np.concatenate([W[k, RISE:, -25:-1], W[k, RISE:], W[k, RISE:, 1:25]], 1); W[k, RISE:] = ndimage.gaussian_filter(q, (5, 6, 0), mode='nearest')[:, 24:-24]; W[k, RISE:, -1] = W[k, RISE:, 0]; W[k, :RISE] = ndimage.gaussian_filter(W[k, :RISE + 10], (5, 6, 0), mode='nearest')[:RISE]
    for c in (0, -1): W[:, :RISE + 1, c] = W[:, :RISE + 1, c].mean(0)
    for _ in range(14): W[:, 1:-1, 1:-1] = W[:, 1:-1, 1:-1] * .5 + (W[:, :-2, 1:-1] + W[:, 2:, 1:-1] + W[:, 1:-1, :-2] + W[:, 1:-1, 2:]) * .125
    stiff = smooth(22, 8, np.arange(ROWS + 1))[None, :, None, None]; W = W + (Hoop(man).at(G) - W) * stiff; return four(W.reshape(-1, NB))[u]


def drape(sim=True):
    """The panels in the bind pose with their folds. With sim the solver settles them on the body in the stance; the result is turned back into the bind pose."""
    man = Man(); say('surface'); G = np.stack([surface(man, s)[0] for s in (1, -1)]); I, u = index(); X = G.reshape(-1, 3)[u]; say('weights'); W = cloth_weights(G, u, man); M = stance(); rows, cols = np.zeros(len(X)), np.zeros(len(X))
    for k in (0, 1): rows[I[k].ravel()] = np.repeat(np.arange(ROWS + 1), COLS + 1); cols[I[k].ravel()] = np.tile(np.arange(COLS + 1), ROWS + 1)
    knee = patch_mask(rows, cols); x0 = skin(X, W, M); x = x0
    if sim:
        say('field'); pb = skin(man.v, man.w, M); sdf, lo = field(pb, man.f, CELL, .05); base = np.zeros(len(X)); base[I.ravel()] = np.stack([offsets()] * 2).ravel(); pin = (rows <= 9) | (rows >= BOOT + 5)
        gap = np.minimum(np.interp(rows, [0, 10, 30, BOOT, ROWS], [.004, .0055, .0065, .006, .004]), base); far = base + np.interp(rows, [0, 12, 30, RISE + 20, KNEE - 16, KNEE + 14, BOOT - 26, BOOT - 10, BOOT, ROWS], [.001, .002, .007, .009, .0075, .0075, .007, .008, .006, .002])
        wob = np.stack([noise(X, .045, 3, seed=k) for k in range(3)], 1) * .004 * (smooth(8, 26, rows) * smooth(BOOT + 4, BOOT - 6, rows))[:, None]; nx = normals(x0, tris(quads(I))); nx *= np.sign((nx[I[0][100, 80]] * (x0[I[0][100, 80]] - x0[I[0][100]].mean(0))).sum()); wob += nx * drawn(rows, cols, X)[:, None] * 1.2; s = 2; rowk = I[:, ::s, ::s]; uc, inv = np.unique(rowk, return_inverse=True); Ic = inv.reshape(rowk.shape)
        x = x0 + wob; say('coarse', sdf.shape); xc = solve(x[uc], pin[uc], Ic, X[uc], sdf, lo, CELL, gap[uc], far[uc], knee[uc], 40, 14, .009); say('fine'); x = np.zeros_like(X)
        for k in (0, 1):
            g = xc[Ic[k]]; fine = np.zeros((ROWS + 1, COLS + 1, 3)); fine[::2, ::2] = g; fine[1::2, ::2] = (g[:-1] + g[1:]) / 2; fine[:, 1::2] = (fine[:, :-1:2] + fine[:, 2::2]) / 2; x[I[k].ravel()] = fine.reshape(-1, 3)
        x[pin] = x0[pin]; x = solve(x, pin, I, X, sdf, lo, CELL, gap, far, knee, 24, 14, .006); say('settled')
        for _ in range(3):
            for k in (0, 1): g = x[I[k]]; x[I[k][1:-1, 1:-1].ravel()] = (g[1:-1, 1:-1] * .6 + (g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:]) * .1).reshape(-1, 3)
        for k in (0, 1):                      # the roll behind the knee, a little softer
            g = x[I[k]]; q = np.concatenate([g[:, -25:-1], g, g[:, 1:25]], 1); soft_ = (np.exp(-((np.arange(ROWS + 1) - KNEE - 1) / 13.) ** 2)[:, None] * np.exp(-((np.arange(COLS + 1) / COLS - .75) / .20) ** 2)[None])[..., None]; g = g + (ndimage.gaussian_filter(q, (2.6, 1.2, 0), mode='nearest')[:, 24:-24] - g) * soft_ * .75; x[I[k].ravel()] = g.reshape(-1, 3)
        m_, r_ = 22, np.arange(RISE + 1); a = np.abs(np.arange(-m_, m_ + 1)); part = (np.exp(-(a / 9.) ** 2) * smooth(RISE + 1, RISE - 7, r_)[:, None] * smooth(6, 14, r_)[:, None])[..., None]      # one smooth sheet across the middle seams
        for end in (0, 1):
            cs = np.arange(m_, -1, -1) if end == 0 else np.arange(COLS - m_, COLS + 1); A = np.concatenate([I[0][:RISE + 1, cs], I[1][:RISE + 1, cs[::-1][1:]]], 1); g = x[A]
            for _ in range(4): g = g + (ndimage.gaussian_filter(g, (1.5, 3, 0), mode='nearest') - g) * part
            x[A.ravel()] = g.reshape(-1, 3)
    n = normals(x, tris(quads(I))); n *= np.sign((n[I[0][100, 80]] * (x[I[0][100, 80]] - x[I[0][100]].mean(0))).sum()); x = x + n * (drawn(rows, cols, X) * (.70 if sim else 1.) * (1 - .8 * knee) * smooth(10, 18, rows) * smooth(BOOT + 3, BOOT - 3, rows))[:, None]
    save('trousers_sim', x=x, X=X, W=W, I=I, bind=unskin(x, W, M), rows=rows, cols=cols, knee=knee); say('saved')


FOLDS = [   # drawn creases: way as (column 0..1, row) points, height and half width in mm. They start the solver off and stay in the cloth where it is taut
    (((.03, 19), (.13, 23), (.24, 20)), 3.2, 9), (((.03, 29), (.14, 31), (.30, 25)), 4.2, 9), (((.04, 38), (.15, 41), (.29, 37)), 4.6, 9), (((.05, 47), (.16, 52), (.28, 52)), 4.2, 10), (((.07, 56), (.15, 65), (.24, 70)), 3.2, 11), (((.10, 66), (.17, 79), (.21, 90)), 2.6, 12), (((.30, 22), (.38, 30), (.44, 42)), 2.6, 11), (((.32, 34), (.38, 48), (.41, 64)), 2.2, 13), (((.46, 60), (.52, 74), (.56, 90)), 2.2, 13),
    (((.95, 40), (.84, 45), (.70, 42)), 3.0, 11), (((.96, 49), (.86, 55), (.72, 54)), 3.2, 11), (((.95, 59), (.86, 66), (.75, 68)), 2.4, 11), (((.60, 30), (.70, 35), (.80, 36)), 2.0, 12),
    (((.52, 98), (.62, 104), (.76, 106), (.92, 101)), 3.6, 8), (((.50, 108), (.64, 112), (.78, 111), (.95, 109)), 4.6, 8), (((.52, 117), (.66, 119), (.80, 120), (.97, 116)), 4.8, 8), (((.55, 127), (.68, 127), (.82, 129), (.95, 125)), 4.2, 8), (((.58, 137), (.72, 135), (.88, 137)), 3.0, 9),
    (((.43, 110), (.35, 96), (.26, 78)), 3.0, 12), (((.08, 116), (.13, 102), (.18, 88)), 2.8, 11), (((.40, 98), (.30, 84), (.20, 68)), 2.2, 13), (((.44, 130), (.40, 144), (.33, 156)), 2.6, 11), (((.08, 130), (.13, 143), (.20, 153)), 2.4, 11),
    (((.02, 160), (.20, 163), (.38, 159)), 3.4, 8), (((.34, 167), (.52, 164), (.70, 167)), 3.8, 8), (((.62, 158), (.78, 161), (.97, 157)), 3.6, 8), (((.10, 170), (.28, 171), (.44, 169)), 3.4, 7), (((.66, 171), (.82, 170), (.98, 172)), 3.4, 7), (((.45, 152), (.58, 154), (.72, 150)), 2.6, 9)]


def drawn(rows, cols, X):
    """Height of the drawn creases at every point of the fine grid, bent and broken up by noise."""
    h = np.zeros(len(rows)); left = X[:, 2] < 0; c, r = cols / COLS, rows.astype(float); r = r + 4.5 * noise(X, .10, 3, seed=71); c = c + .020 * noise(X, .09, 3, seed=72); wide = .0028 * COLS; q = np.stack([c * wide * 1000, r * 4.7], 1); rng = np.random.default_rng(8)
    for side in (False, True):
        on = left == side
        for way, high, half in FOLDS:
            p = np.array(way) + rng.normal(0, 1, (len(way), 2)) * [.012, 1.8]; k = np.linspace(0, len(p) - 1, 25); p = np.stack([ndimage.gaussian_filter1d(np.interp(k, np.arange(len(p)), p[:, i]), 3, mode='nearest') for i in (0, 1)], 1) * [wide * 1000, 4.7]
            a, d = p[:-1], p[1:] - p[:-1]; t = np.clip(((q[on][:, None] - a) * d).sum(-1) / (d * d).sum(-1), 0, 1); e = q[on][:, None] - a - d * t[..., None]; l = np.sqrt((e * e).sum(-1)); j = l.argmin(1); i = np.arange(len(j)); far = l[i, j] * np.sign(e[i, j, 1]); along = (j + t[i, j]) / len(d); half_ = half * (.75 + .5 * along) * rng.uniform(.85, 1.2)
            h[on] += high * rng.uniform(.75, 1.2) * np.sin(np.pi * np.clip(along, .02, .98)) ** .7 * (np.exp(-(far / half_) ** 2) - .55 * np.exp(-((far - 1.55 * half_) / (.8 * half_)) ** 2) - .40 * np.exp(-((far + 1.6 * half_) / (.9 * half_)) ** 2))
    return h * .001


ROLL = .60      # how high the drawn folds behind the knee stand
SHARP = [   # creases that the grid is too coarse for, drawn into the pictures: way, height and half width in mm
    (((.015, 41), (.10, 33), (.22, 24), (.36, 17)), 2.8, 6), (((.02, 45), (.12, 40), (.25, 33), (.42, 25)), 3.4, 6), (((.02, 49), (.13, 48), (.27, 44), (.40, 37)), 3.4, 6.5), (((.03, 54), (.14, 57), (.26, 56), (.36, 51)), 3.0, 6), (((.03, 60), (.12, 67), (.20, 70), (.27, 70)), 2.6, 6), (((.04, 67), (.09, 75), (.14, 82), (.18, 87)), 2.0, 6), (((.10, 27), (.24, 22), (.36, 23), (.47, 30)), 2.6, 7),      # from the crotch to the hip
    (((.985, 45), (.90, 50), (.78, 52), (.64, 46)), 3.4, 6), (((.98, 51), (.89, 58), (.77, 61), (.66, 57)), 3.0, 6), (((.97, 58), (.91, 64), (.84, 69), (.78, 72)), 2.4, 6), (((.60, 24), (.68, 28), (.76, 31), (.84, 31)), 2.0, 7), (((.50, 22), (.48, 30), (.46, 39), (.44, 48)), 2.0, 7),      # under the seat and down the side
    (((.54, 101), (.68, 105), (.82, 104), (.93, 99)), 3.2, 5), (((.57, 106), (.70, 109), (.86, 108), (.97, 104)), 3.6, 4.5), (((.52, 112), (.66, 114.5), (.80, 114), (.95, 111)), 4.0, 4.5), (((.58, 117), (.68, 118), (.78, 118.5), (.88, 118)), 4.0, 4.5), (((.53, 122), (.67, 123), (.81, 124), (.96, 121)), 3.6, 4.5), (((.59, 128), (.69, 128), (.80, 129), (.90, 129)), 3.2, 5), (((.55, 134), (.66, 133), (.76, 134), (.86, 135)), 2.6, 5.5), (((.50, 108), (.44, 104), (.39, 98), (.35, 92)), 2.4, 6), (((.04, 110), (.08, 104), (.12, 97), (.15, 90)), 2.2, 6),      # behind the knee
    (((.02, 150), (.11, 153), (.20, 153), (.30, 151)), 2.6, 5.5), (((.38, 153), (.47, 150), (.57, 151), (.66, 153)), 2.8, 5), (((.60, 157), (.71, 160), (.83, 160), (.94, 157)), 3.2, 5), (((.05, 158), (.15, 161), (.26, 161), (.36, 159)), 3.2, 5), (((.30, 164), (.40, 162), (.51, 163), (.62, 165)), 3.6, 4.5), (((.70, 166), (.79, 164), (.89, 165), (.99, 167)), 3.4, 4.5), (((.02, 166), (.10, 168), (.19, 168), (.28, 167)), 3.6, 4.5), (((.42, 170), (.52, 171), (.62, 171), (.72, 170)), 3.4, 4.5), (((.12, 173), (.23, 172), (.34, 172), (.45, 174)), 3.0, 4.5), (((.76, 173), (.84, 172), (.92, 172), (.99, 173)), 3.0, 4.5)]      # above the boot


@nb.njit(parallel=True, fastmath=True, cache=True)
def creases(x, y, closed, way, high, half, period):
    """Height in metres at (x, y) in mm: a crest with one steep and one soft side, and a narrow valley under the steep one."""
    out = np.zeros(len(x)); n, m = way.shape[0], way.shape[1]
    for i in nb.prange(len(x)):
        total = 0.
        for l in range(n):
            px = x[i]
            if closed[i]: px -= np.round((px - way[l, m // 2, 0]) / period) * period
            reach = half[l] * 4; lo, hi = 1e9, -1e9; y0, y1 = 1e9, -1e9
            for s in range(m): lo = min(lo, way[l, s, 0]); hi = max(hi, way[l, s, 0]); y0 = min(y0, way[l, s, 1]); y1 = max(y1, way[l, s, 1])
            if px < lo - reach or px > hi + reach or y[i] < y0 - reach or y[i] > y1 + reach: continue
            best, side, at = 1e18, 1., 0.
            for s in range(m - 1):
                ax, ay = way[l, s, 0], way[l, s, 1]; bx, by = way[l, s + 1, 0] - ax, way[l, s + 1, 1] - ay; k = ((px - ax) * bx + (y[i] - ay) * by) / (bx * bx + by * by); k = min(1., max(0., k)); dx, dy = px - ax - k * bx, y[i] - ay - k * by; d = dx * dx + dy * dy
                if d < best: best = d; at = (s + k) / (m - 1); side = 1. if bx * dy - by * dx > 0 else -1.
            d = np.sqrt(best) * side; w = half[l]; fade = np.sin(np.pi * min(1., max(0., at))) ** .55; u = d / (w * .50) if d > 0 else -d / (w * 1.25); v = (d - w * 1.05) / (w * .50); total += high[l] * fade * (np.exp(-u ** 1.35) - .42 * np.exp(-v * v))
        out[i] = total * .001
    return out


def sharp(c, row, k, P):
    """The creases of SHARP on both legs, each a little different, bent by noise."""
    size = np.array([.0028 * COLS * 1000, 4.7]); r = row + 2.6 * noise(P, .09, 3, seed=81); q = c + .013 * noise(P, .08, 3, seed=82); h = np.zeros(len(c)); rng = np.random.default_rng(12)
    for side in (0, 1):
        on = np.where(k == side)[0]; ways = []
        for way, _, _ in SHARP: p = np.array(way) + rng.normal(0, 1, (4, 2)) * [.008, 1.1]; s = np.linspace(0, 3, 17); ways.append(np.stack([ndimage.gaussian_filter1d(np.interp(s, np.arange(4), p[:, i]), 2, mode='nearest') for i in (0, 1)], 1) * size)
        high = np.array([f[1] for f in SHARP]) * rng.uniform(.75, 1.15, len(SHARP)); h[on] = creases(q[on] * size[0], r[on] * size[1], row[on] > RISE, np.array(ways), high, np.array([f[2] for f in SHARP], float), size[0])
    return h * (.80 + .45 * noise(P, .05, 3, seed=83))


def gusset(W, rows, cols):
    """Between the legs the cloth goes over from one thigh to the other over a hand's width, so that it is not torn wide in one place."""
    e = np.minimum(cols, COLS - cols) * .0036; down = np.maximum(rows - RISE, 0) * .0050; t = .5 * smooth(.075, .0, np.hypot(e, down)) * smooth(14, 26, rows); r, l = IX['thigh_r'], IX['thigh_l']; both = W[:, r] + W[:, l]; a = np.minimum(W[:, r], W[:, l]) / np.maximum(both, 1e-9); a = np.maximum(a, t); own = W[:, r] >= W[:, l]
    W = W.copy(); W[:, r], W[:, l] = both * np.where(own, 1 - a, a), both * np.where(own, a, 1 - a); return four(W)


def back(n, W, M): return unit(np.linalg.solve(np.einsum('nb,bij->nij', W, M[0]), n[..., None])[..., 0])      # a direction in the stance, turned back into the bind pose


def flatten(p, x, I):
    """The settled cloth x as a height over the bare surface p. So it cannot lie double anywhere, and every seam stays where it was cut."""
    q = quads(I); f = tris(q); n = normals(p, f); a = I[0][100]; s = np.sign((n[a[80]] * (p[a[80]] - p[a].mean(0))).sum()); n = n * s; m = normals(x, f) * s
    spots = np.concatenate([x, x[q].mean(1)]); way = np.concatenate([m, unit(m[q].mean(1))]); tree = cKDTree(spots); h = np.full(len(p), .016)
    for k in range(9): j = tree.query(p + n * h[:, None])[1]; c = np.einsum('ij,ij->i', n, way[j]); go = np.einsum('ij,ij->i', spots[j] - p, way[j]) / np.where(c > .25, c, 1e9); h = np.clip(np.where(c > .25, go, h * .7), -.012, .022)
    H = h[I]; g = p[I]; N = n[I]; bend = np.zeros_like(H); step = np.linalg.norm(g[:, 2:] - g[:, :-2], axis=-1) / 2; bend[:, 1:-1] = np.einsum('krci,krci->krc', g[:, 2:] + g[:, :-2] - 2 * g[:, 1:-1], N[:, 1:-1]) / np.maximum(step, 1e-4) ** 2
    room = np.clip(.20 / np.maximum(ndimage.gaussian_filter(ndimage.maximum_filter(bend, (1, 9, 7)), (0, 1.5, 1.5)), 1.), .0005, .03)                    # in a tight hollow there is little room
    H = np.minimum(H, room)
    for k in (0, 1): w = np.concatenate([H[k][:, -9:-1], H[k], H[k][:, 1:9]], 1); H[k, RISE:] = ndimage.gaussian_filter(ndimage.median_filter(w, 3), (.8, .8), mode='nearest')[RISE:, 8:-8]
    out = p.copy(); out[I.ravel()] = (g + N * H[..., None]).reshape(-1, 3); free = np.ones(len(p)); free[I.ravel()] = np.clip(room / .012, 0, 1).ravel(); return out, free


def finish(d, W, M):
    """What the solver leaves behind: the cloth between the thighs is made smooth again, and the drawn creases become a little deeper."""
    I, x, rows, cols = d['I'], d['x'], d['rows'], d['cols']; q = quads(I); e = np.concatenate([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 3]], q[:, [3, 0]]]); e = np.concatenate([e, e[:, ::-1]]); n = len(x); L = sparse.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)); L = sparse.diags(1 / np.maximum(np.asarray(L.sum(1)).ravel(), 1)) @ L
    inner = np.minimum(cols, COLS - cols); m = smooth(26, 10, inner) * smooth(RISE - 12, RISE - 3, rows) * smooth(RISE + 30, RISE + 10, rows); on = m > 0; y, free = flatten(skin(d['X'], W, M), x, I)
    for _ in range(90): y[on] += ((L @ y - y) * (m * .85)[:, None])[on]
    c = cols / COLS; pit = np.exp(-(np.maximum(np.abs(rows - KNEE) - 8, 0) / 9.) ** 2) * np.clip(smooth(.46, .58, c) + smooth(.12, .02, c), 0, 1) * smooth(1.06, .97, c)
    nn = normals(y, tris(q)); a = I[0][100]; nn *= np.sign((nn[a[80]] * (y[a[80]] - y[a].mean(0))).sum()); y = y + nn * (free * drawn(rows, cols, d['X']) * (.35 + ROLL * pit + .45 * np.exp(-((rows - BOOT + 12) / 10.) ** 2)) * (1 - .8 * d['knee']) * (1 - m) * smooth(12, 20, rows) * smooth(BOOT + 3, BOOT - 3, rows))[:, None]
    return y, d['bind'] + unskin(y, W, M) - unskin(x, W, M)


def patch_mask(rows, cols):
    """1 on the leather over the knee and the top of the shin, 0 elsewhere."""
    a = np.maximum(np.abs(rows - PATCH[0]) / PATCH[1], np.abs(cols - PATCH[2]) / PATCH[3]); return smooth(1.06, .96, a)
PATCH = (KNEE + 4, 28., COLS * .265, COLS * .19)          # middle row, half height, middle column, half width


# ---- the game mesh and its pictures
def quads(I): return np.concatenate([np.stack([I[k][:-1, :-1], I[k][1:, :-1], I[k][1:, 1:], I[k][:-1, 1:]], -1).reshape(-1, 4)[:, ::1 if k == 0 else -1] for k in (0, 1)])
def stitch(along, across, period=.0042, wide=.0011):
    """A row of thread: 0..1. along: metres down the seam, across: metres off it."""
    return smooth(wide, wide * .35, np.abs(across)) * smooth(.40, .28, np.abs((along / period) % 1 - .5))
def seam(across, half, high): return high * smooth(half + .001, half - .0022, np.abs(across))


LINES = np.r_[np.arange(0, RISE + 1, 4), 49:92:6, 97:110:3, 111:124:2, 126, 129, 133, 137, 142, 147, 152:177:3, 182, ROWS]      # the rows of the fine grid that the game gets: close together where the cloth is stacked


def build():
    d = load('trousers_sim'); I, bind, x, X = (d[k] for k in ('I', 'bind', 'x', 'X')); man = Man(); W = cloth_weights(X[I], index()[1], man); M = stance(); x, bind = finish(d, W, M); x = skin(bind, W, M); W = d['W'] = gusset(W, d['rows'], d['cols']); bind = unskin(x, W, M); d['x'], d['bind'] = x, bind; f = tris(quads(I)); nb_, ns = normals(bind, f), normals(x, f)
    out = np.sign((nb_[I[0][100, 80]] * (bind[I[0][100, 80]] - bind[I[0][100]].mean(0))).sum()); f = f if out > 0 else f[:, ::-1]; nb_, ns = nb_ * out, ns * out; nb_ = back(ns, W, M)      # light and folds as they are in the stance, not in the T-pose
    say('open sky'); ao = sky(x, ns, np.concatenate([x, skin(man.v, man.w, M)]), np.concatenate([f, man.f + len(x)]), reach=.16, rays=110, size=800); ao = np.clip(ao * 1.08, 0, 1)
    Gb, Gn, Ga, Gx = bind[I], nb_[I], ao[I], x[I]
    soft = np.stack([ndimage.gaussian_filter(Gx[k], (5, 5, 0), mode='nearest') for k in (0, 1)]); ridge = ((Gx - soft) * ns[I]).sum(-1)                 # + on folds, - in creases
    low = np.stack([ndimage.gaussian_filter(Gb[k], (.9, .9, 0), mode='nearest') for k in (0, 1)]); low[:, :, [0, -1]] = Gb[:, :, [0, -1]]; low = low[:, LINES][:, :, ::STEP]
    Il = np.unique(I[:, LINES][:, :, ::STEP], return_inverse=True)[1].reshape(2, len(LINES), -1); nl_, R_, C = Il.max() + 1, len(LINES) - 1, COLS // STEP; vl = np.zeros((nl_, 3)); vl[Il.ravel()] = low.reshape(-1, 3); wl = np.zeros((nl_, NB)); wl[Il.ravel()] = W[I][:, LINES][:, :, ::STEP].reshape(-1, NB)
    fl = tris(quads(Il)); fl = fl if out > 0 else fl[:, ::-1]; nl = back(normals(skin(vl, wl, M), fl), wl, M)
    # every panel keeps its own corners, because it has its own place in the picture
    V, N, U, WW, T = [], [], [], [], []; rows_v = lambda r: .004 + r / ROWS * .992
    for k in (0, 1):
        p, n, w_ = vl[Il[k]], nl[Il[k]], wl[Il[k]]
        cu = np.arange(C + 1) / C; u = .004 + cu * .490 if k == 0 else .996 - cu * .490; vv = rows_v(LINES)
        J = np.arange((R_ + 1) * (C + 1)).reshape(R_ + 1, C + 1) + sum(len(a) for a in V); qd = np.stack([J[:-1, :-1], J[1:, :-1], J[1:, 1:], J[:-1, 1:]], -1).reshape(-1, 4)
        V.append(p.reshape(-1, 3)); N.append(n.reshape(-1, 3)); U.append(np.stack(np.broadcast_arrays(u[None], vv[:, None]), -1).reshape(-1, 2)); WW.append(w_.reshape(-1, NB)); T.append(tris(qd[:, ::(1 if k == 0 else -1) * int(out)]))
    V, N, U, WW, T = (np.concatenate(a) for a in (V, N, U, WW, T)); say('trousers', len(T), 'triangles'); save('part_trousers', v=V, tri=T, uv=U, n=N, w=WW, material='cloth_trousers', hides=covered(man))
    S = Sheet(V, T, U, N, 2048); uv = np.stack(np.meshgrid((np.arange(2048) + .5) / 2048, (np.arange(2048) + .5) / 2048), -1)[S.mask]; k = (uv[:, 0] > .5).astype(int); c = np.clip(np.where(k == 0, uv[:, 0] - .004, .996 - uv[:, 0]) / .490, 0, 1); r = np.clip((uv[:, 1] - .004) / .992, 0, 1); row = r * ROWS
    def at(G, order=1): G = G if G.ndim == 4 else G[..., None]; return np.stack([ndimage.map_coordinates(G[..., i], [k, r * ROWS, c * COLS], order=order, mode='nearest') for i in range(G.shape[-1])], -1)
    n_hi = unit(at(Gn)); oc = at(Ga)[:, 0]; rg = at(ridge)[:, 0]; say('height')
    # distances in metres on the flat panel
    girth = np.linalg.norm(np.diff(X[I], axis=2), axis=-1).sum(2); g_at = ndimage.map_coordinates(girth, [k, r * ROWS], order=1, mode='nearest'); fall = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X[I], axis=1), axis=-1).mean((0, 2)))]; down = np.interp(row, np.arange(ROWS + 1), fall); hz = c * g_at
    P = np.stack([hz + k * 3, down, np.zeros_like(hz)], 1)                       # flat cloth coordinates, for weave and stains
    h = sharp(c, row, k, P); rg = rg + 1.1 * h; thread = np.zeros(len(c)); edge = np.zeros(len(c)); lap = np.zeros(len(c))      # lap: the shadow beside a free edge
    off = (c - .5) * g_at; h += seam(off, .0075, .0016); thread += stitch(down, off - .0052) + stitch(down + .001, off + .0052); edge += np.exp(-(off / .012) ** 2)      # flat felled outside seam
    ins = np.minimum(c, 1 - c) * g_at; h -= .0009 * np.exp(-(ins / .0022) ** 2); thread += stitch(down, ins - .006); edge += .7 * np.exp(-(ins / .010) ** 2)
    band = down - .048;                    # its seam lies under the belt
    h += .0010 * smooth(.001, -.001, band); thread += stitch(hz, band + .003)
    fly = (k == 1) & (down < .185); fx = c * g_at - .036 * smooth(.190, .150, down); thread += fly * stitch(down, fx) + fly * stitch(down, fx - .006); y = c * g_at; h += (k == 1) * (.0024 * smooth(-.0004, .0016, y) * smooth(.052, .038, y) * smooth(.187, .176, down) + .0007 * np.sin(down * 2 * np.pi / .021 + 2.5 * noise(P, .05, 2, seed=7)) * np.exp(-((y - .017) / .013) ** 2) * smooth(.180, .150, down)); lap += (k == 0) * smooth(.0048, .0004, y) * smooth(.190, .178, down)      # the fly: his left side lies over his right
    # back pockets: a stitched-on square with a pointed foot; front pockets: a slanted opening
    a, b = (c - .765) * g_at, down - .160; foot = b - .070 + np.abs(a) * .28; box = np.maximum(np.maximum(np.abs(a) - .066, -b - .066), foot); h += .0023 * smooth(.0011, -.0011, box) + .0009 * (box < 0) * smooth(.0012, -.0012, np.abs(b + .057) - .009); lap += .9 * np.exp(-((box - .0017) / .0017) ** 2); thread += (box < 0) * (stitch(np.where(np.abs(np.abs(a) - .066) < .012, b, a), box + .004) + stitch(np.where(np.abs(np.abs(a) - .066) < .012, b, a), box + .010)); thread += (box < 0) * (stitch(a, b + .048)); edge += .8 * np.exp(-(box / .005) ** 2); pocket = smooth(.002, -.02, box)
    a, b = (c - .335) * g_at, down - .065; line = a - b * .42; on = smooth(-.004, .006, b) * smooth(.168, .155, b); h += on * (.0026 * smooth(.0012, -.0010, line) * smooth(-.036, -.018, line)); lap += on * np.exp(-((line - .0024) / .0019) ** 2); h -= on * .0016 * np.exp(-((line - .0020) / .0026) ** 2); thread += on * (stitch(b, line + .006) + stitch(b, line + .012)); edge += on * .9 * np.exp(-(line / .006) ** 2)
    pucker = np.exp(-np.abs(off) / .014) * np.sin(down * 2 * np.pi / .017 + 3 * noise(P, .06, 2, seed=4)) * .00045 
    crumple = -np.abs(noise(P * [1, 1.5, 1], .055, 4, .55, 11)) * .0017 - np.abs(noise(P * [1.6, 1, 1], .020, 3, .5, 12)) * .0006
    h += pucker + crumple * (.55 + .8 * smooth(.002, -.004, rg)) + thread * .0006
    texture('cloth_trousers_normal', S.normal(S.bend(h, n_hi))); say('colour')
    big, mid, fine = noise(P, .30, 4, seed=21), noise(P, .07, 4, seed=22), noise(P, .006, 3, seed=23)
    front = np.exp(-((c - .27) / .13) ** 2); seat = np.exp(-((c - .78) / .14) ** 2) * smooth(RISE + 16, RISE - 8, row); thigh = front * smooth(KNEE + 4, KNEE - 24, row) * smooth(RISE - 26, RISE + 10, row)
    worn = np.clip(.42 * smooth(.0011, .0048, rg) + .58 * thigh ** 1.8 + .48 * seat ** 1.8 + .25 * mid - .13, 0, 1) * (.86 + .16 * mid + .08 * fine)
    base = linear(np.array([[[52, 46, 42]]], np.uint8))[0, 0]; light = linear(np.array([[[90, 80, 70]]], np.uint8))[0, 0]; pale = linear(np.array([[[98, 87, 76]]], np.uint8))[0, 0]; soot = linear(np.array([[[25, 20, 16]]], np.uint8))[0, 0]; dust = linear(np.array([[[58, 50, 42]]], np.uint8))[0, 0]; rust = linear(np.array([[[78, 40, 21]]], np.uint8))[0, 0]
    col = base * (1 + .15 * big + .09 * mid + .05 * fine)[:, None]; col += (light - col) * (.78 * worn)[:, None]; hipk = np.exp(-((row - 34) / 20.) ** 2) + np.exp(-((row - KNEE) / 24.) ** 2) + .6 * np.exp(-((row - BOOT + 12) / 12.) ** 2); rub = smooth(.0011, .0042, rg) * (.30 + .70 * np.clip(hipk, 0, 1)); col += (pale - col) * (.55 * rub)[:, None]
    wipe = np.exp(-((c - .36) / .10) ** 2) * np.exp(-((row - RISE - 26) / 18.) ** 2); grease = .75 * smooth(.22, .80, noise(P, .15, 3, .5, 31) + .28 * wipe + .10 * thigh - .06); col += (soot - col) * (.62 * grease)[:, None]
    col += (dust - col) * (.50 * smooth(KNEE + 20, BOOT, row - 22 * mid) * (.5 + .5 * smooth(-.8, .8, fine)))[:, None]; col += (rust - col) * (.42 * smooth(.34, .85, noise(P, .12, 4, .6, 41)))[:, None]; dark = np.clip(np.clip(edge, 0, 1) ** 1.5 + smooth(BOOT - 6, BOOT + 6, row), 0, 1); col += (linear(np.array([[[34, 30, 27]]], np.uint8))[0, 0] - col) * (.80 * dark)[:, None]
    crease = smooth(.0002, -.0032, rg); col *= (1 - .55 * smooth(16, 5, np.minimum(c, 1 - c) * COLS) * smooth(RISE - 9, RISE - 1, row) * smooth(RISE + 24, RISE + 9, row))[:, None]; col *= ((1 - .46 * crease) * (1 - .60 * np.clip(lap, 0, 1)))[:, None]; 
    col += (linear(np.array([[[72, 55, 38]]], np.uint8))[0, 0] - col) * (.70 * np.clip(thread, 0, 1))[:, None]; col *= (.45 + .55 * smooth(.0, .55, oc))[:, None] ** .5
    col = np.minimum(np.maximum(col, .004), linear(np.array([[[94, 84, 74]]], np.uint8))[0, 0]); texture('cloth_trousers_colour', S.colour(col))
    rough = np.clip(.93 - .13 * worn - .24 * grease + .04 * fine + .04 * crease, .52, 1); o = np.clip(oc, 0, 1) ** 1.1 * (1 - .30 * crease) * (1 - .45 * np.clip(lap, 0, 1))
    texture('cloth_trousers_orm', S.colour(np.stack([o, rough, np.zeros_like(o)], 1), linear=False)); say('knees'); knees(d, out, Gb, Gn, Ga, vl, nl, Il)


def knees(d, out, Gb, Gn, Ga, vl, nl, Il):
    """Thick leather sewn over the knee and the top of the shin: three panels, so that it bends."""
    r0, r1, mid, half = PATCH[0] - PATCH[1], PATCH[0] + PATCH[1], PATCH[2], PATCH[3]; A, C = 15, 11; a, b = np.meshgrid(np.linspace(-1, 1, A + 1), np.linspace(-1, 1, C + 1), indexing='ij')
    cut = np.maximum(0, np.abs(a) ** 3 + np.abs(b) ** 3 - 1.25) * .16; aa, bb = a * (1 - cut), b * (1 - cut) * (1 - .10 * np.maximum(a, 0)); V, N, U, WW, T, base = [], [], [], [], [], 0; W = d['W'][d['I']]
    for k in (0, 1):
        r, c = (r0 + r1) / 2 + aa * (r1 - r0) / 2, mid + bb * half; read = lambda G: np.stack([ndimage.map_coordinates(G[k][..., i], [r, c], order=1) for i in range(G.shape[-1])], -1)
        soft = np.stack([ndimage.gaussian_filter(Gb[k], (3, 3, 0), mode='nearest')] * 2); n = unit(ndimage.gaussian_filter(read(Gn), (1.2, 1.2, 0), mode='nearest')); p = read(soft); L = vl[Il[k]]; floor = np.stack([ndimage.map_coordinates(L[..., i], [np.interp(r, LINES, np.arange(len(LINES))), c / STEP], order=1) for i in range(3)], -1)
        lift = np.maximum(((floor - p) * n).sum(-1), 0); lift = np.maximum(ndimage.maximum_filter(lift, 3), 0); p = p + n * (lift + .0042)[..., None]; w_ = read(W); w_ /= w_.sum(-1, keepdims=True)
        J = np.arange((A + 1) * (C + 1)).reshape(A + 1, C + 1) + base; qd = np.stack([J[:-1, :-1], J[1:, :-1], J[1:, 1:], J[:-1, 1:]], -1).reshape(-1, 4)[:, ::(1 if k == 0 else -1) * int(out)]; t = tris(qd); m = normals(p.reshape(-1, 3), t - base)
        u = np.stack([(.5 + b * .46) * .5 + .5 * k if k == 0 else 1 - (.5 + b * .46) * .5, .5 + a * .47], -1)
        rim = np.r_[J[0, :], J[1:, -1], J[-1, -2::-1], J[-2:0:-1, 0]] - base; pr, mr, ur = p.reshape(-1, 3)[rim], m[rim], u.reshape(-1, 2)[rim]; mid_uv = np.array([.25 if k == 0 else .75, .5]); q = pr - mr * .0075
        j0 = base + (A + 1) * (C + 1); n1 = len(rim); i0 = np.arange(n1); i1 = (i0 + 1) % n1; side = np.concatenate([np.stack([rim[i0] + base, i0 + j0, i1 + j0], 1), np.stack([rim[i0] + base, i1 + j0, rim[i1] + base], 1)]); e = np.cross(q[1] - pr[0], pr[1] - pr[0]); face = np.cross(p.reshape(-1, 3)[rim[i1]] - pr, q - pr); outward = pr - pr.mean(0)
        if (face * outward).sum() > 0: side = side[:, ::-1]
        side = side if (np.cross(np.concatenate([p.reshape(-1, 3), q])[side[:, 1] - base] - np.concatenate([p.reshape(-1, 3), q])[side[:, 0] - base], np.concatenate([p.reshape(-1, 3), q])[side[:, 2] - base] - np.concatenate([p.reshape(-1, 3), q])[side[:, 0] - base]) * outward[np.r_[i0, i0]]).sum() > 0 else side[:, ::-1]
        V += [p.reshape(-1, 3), q]; N += [m, unit(mr * .35 + unit(outward - (outward * mr).sum(1, keepdims=True) * mr))]; U += [u.reshape(-1, 2), ur + (ur - mid_uv) * [.050, .045]]; WW += [w_.reshape(-1, NB), w_.reshape(-1, NB)[rim]]; T += [t, side]; base = j0 + n1
    V, N, U, WW, T = (np.concatenate(z) for z in (V, N, U, WW, T)); say('knees', len(T), 'triangles'); save('part_knees', v=V, tri=T, uv=U, n=N, w=WW, material='leather_knees')
    S = Sheet(V, T, U, N, 1024); uv = np.stack(np.meshgrid((np.arange(1024) + .5) / 1024, (np.arange(1024) + .5) / 1024), -1)[S.mask]; k = uv[:, 0] > .5; b = np.where(k, 1 - uv[:, 0], uv[:, 0]) * 2; b = (b - .5) / .46; a = (uv[:, 1] - .5) / .47; XX = d['X'][d['I']][0]; hx, hy = np.linalg.norm(np.diff(XX[KNEE], axis=0), axis=1).sum() * half / COLS, np.linalg.norm(np.diff(XX[int(r0):int(r1) + 1, int(mid)], axis=0), axis=1).sum() / 2; x, y = b * hx, a * hy; P = np.stack([x + k * 2, y, np.zeros_like(x)], 1)
    cut = np.maximum(0, np.abs(a) ** 3 + np.abs(b) ** 3 - 1.25); rim = np.minimum((1 - np.abs(b)) * hx, (1 - np.abs(a)) * hy) - cut * .03; along = np.where((1 - np.abs(b)) * hx < (1 - np.abs(a)) * hy, y, x)
    h = -.0016 * smooth(.006, 0, rim) ; thread = stitch(along, rim - .0085, .0052, .0014) + stitch(along + .002, rim - .0150, .0052, .0014); h -= .0006 * (np.exp(-((rim - .0085) / .002) ** 2) + np.exp(-((rim - .0150) / .002) ** 2)); wear = np.zeros_like(h)
    for y0 in (-.040, .046):
        z = y - y0 - .004 * np.cos(x / .035); h += -.0016 * np.exp(-(z / .0022) ** 2) + .0012 * smooth(.012, .002, np.abs(z)); thread += (rim > .017) * (stitch(x, z - .0075, .0052, .0014) + stitch(x, z + .0075, .0052, .0014)); wear += np.exp(-((np.abs(z) - .004) / .004) ** 2)
    big, mid_, fine = noise(P, .10, 4, seed=51), noise(P, .025, 4, seed=52), noise(P, .003, 2, seed=53); ce = cells(P + .004 * np.stack([noise(P, .01, 2, seed=k_) for k_ in range(3)], 1), .0075, 5); crack = smooth(.10, .02, ce[:, 1] - ce[:, 0]); hit = np.exp(-(x / .055) ** 2 - ((y + .002) / .050) ** 2)
    pad = .0040 * np.cos(np.clip((y + .040) / .086 + .5, 0, 1) * np.pi - np.pi / 2) * smooth(1, .6, np.abs(b)); h += pad - .00030 * crack * smooth(-.2, .5, mid_ + hit) + .0008 * mid_ + thread * .0007
    rng = np.random.default_rng(3); scr = np.zeros_like(h)
    for _ in range(26): x0, y0, an, ln = rng.uniform(-.09, .09), rng.normal(0, .045), rng.normal(.1, .4), rng.uniform(.008, .030); kk = rng.random() > .5; q = (x - x0) * np.cos(an) + (y - y0) * np.sin(an); z = -(x - x0) * np.sin(an) + (y - y0) * np.cos(an) + .02 * q * q / .06; scr = np.maximum(scr, (k == kk) * smooth(.0034, .0004, np.abs(z)) * smooth(ln, ln * .3, np.abs(q)) * rng.uniform(.3, .8))
    h -= scr * .00035; nn = S.bend(h); texture('leather_knees_normal', S.normal(nn)); hexc = lambda *z: linear(np.array([[z]], np.uint8))[0, 0]
    worn = np.clip(.75 * hit * (.6 + mid_) + .7 * np.clip(wear, 0, 1) + .8 * smooth(.006, .0, rim) + .25 * mid_, 0, 1); col = hexc(74, 40, 30) * (1 + .30 * big + .25 * mid_ + .12 * fine)[:, None]; col += (hexc(138, 92, 70) - col) * (.55 * worn * smooth(-.5, .4, fine + mid_))[:, None]; col += (hexc(32, 18, 14) - col) * np.clip(.55 * crack + .6 * smooth(.2, .6, noise(P, .05, 4, seed=61)), 0, 1)[:, None] * .7; col += (hexc(150, 108, 82) - col) * (.34 * scr)[:, None]; col += (hexc(108, 82, 50) - col) * (.75 * np.clip(thread, 0, 1))[:, None]
    texture('leather_knees_colour', S.colour(np.clip(col, .004, 1))); rough = np.clip(.60 - .16 * hit + .18 * crack + .14 * scr + .10 * mid_ - .1 * smooth(.2, .6, noise(P, .05, 4, seed=61)), .32, .95); o = np.clip(1 - .55 * smooth(.010, 0, np.abs(rim)) * (rim < .004) - .25 * crack - .35 * np.clip(-pad * 0, 0, 1), .3, 1); texture('leather_knees_orm', S.colour(np.stack([o, rough, 0 * o], 1), linear=False)); say('done')


if __name__ == '__main__':
    if 'bake' not in sys.argv: drape('sim' in sys.argv)
    build()
