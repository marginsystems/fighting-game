"""Does anything cut through anything while the machines run? Needs numpy only, no Blender:
  python3 tools/stage/clearance_gears_hammer.py
1. Teeth: one full tooth pitch of every gear pair in fine steps, distance between the real tooth lines.
2. Turning parts: the ring that every bolt, rib and tooth sweeps in a full turn, against everything that stands still and against the other gears.
3. Ram: the whole drop against guides, frame, billet, anvil and stuffing box. Each pair of triangles jumps ahead by its own distance, so no height is skipped.
4. Shimmer: faces of different parts that look the same way and lie less than 1 mm behind each other.
Prints the smallest gap with its place and parts. Ends with an error if a gap is below the limit in src/stage/gears.json or hammer.json."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import kit as K, gears as G, hammer as H

bad = []


def report(what, gap, limit, where):
    print('%-46s smallest gap %7.2f mm  (limit %.1f)  %s' % (what, gap * 1000, limit * 1000, where))
    if gap < limit: bad.append(what)


# ---- distances

def point_tri(p, a, b, c):
    """Distance from points to triangles, row by row."""
    ab, ac, ap = b - a, c - a, p - a; d1, d2 = (ab * ap).sum(1), (ac * ap).sum(1); bp = p - b; d3, d4 = (ab * bp).sum(1), (ac * bp).sum(1); cp = p - c; d5, d6 = (ab * cp).sum(1), (ac * cp).sum(1); vc, vb, va = d1 * d4 - d3 * d2, d5 * d2 - d1 * d6, d3 * d6 - d5 * d4; s = va + vb + vc; s = np.where(np.abs(s) < 1e-18, 1e-18, s); v, w = vb / s, vc / s
    e = lambda x, y: np.clip(x / np.where(np.abs(y) < 1e-18, 1e-18, y), 0, 1); inside = (va >= 0) & (vb >= 0) & (vc >= 0); q = a + ab * v[:, None] + ac * w[:, None]; best = np.where(inside, np.linalg.norm(p - q, axis=1), 1e9)
    for o, d, t in ((a, ab, e(d1, d1 - d3)), (a, ac, e(d2, d2 - d6)), (b, c - b, e(d4 - d3, (d4 - d3) + (d5 - d6)))): best = np.minimum(best, np.linalg.norm(p - o - d * t[:, None], axis=1))
    return best


def seg_seg(p, u, q, v):
    """Distance between two edges, row by row."""
    w = p - q; a, b, c, d, e = (u * u).sum(1), (u * v).sum(1), (v * v).sum(1), (u * w).sum(1), (v * w).sum(1); D = a * c - b * b; s = np.clip(np.where(D > 1e-14, (b * e - c * d) / np.where(D > 1e-14, D, 1), 0), 0, 1); t = np.clip((b * s + e) / np.maximum(c, 1e-18), 0, 1); s = np.clip((b * t - d) / np.maximum(a, 1e-18), 0, 1); return np.linalg.norm(w + u * s[:, None] - v * t[:, None], axis=1)


def pierces(p, d, a, b, c):
    """Does the edge p..p+d go through the triangle?"""
    e1, e2 = b - a, c - a; h = np.cross(d, e2); k = (e1 * h).sum(1); ok = np.abs(k) > 1e-16; f = 1 / np.where(ok, k, 1); s = p - a; u = f * (s * h).sum(1); q = np.cross(s, e1); v = f * (d * q).sum(1); t = f * (e2 * q).sum(1); return ok & (u > 0) & (v > 0) & (u + v < 1) & (t > 0) & (t < 1)


def tri_tri(S, T):
    """Distance between triangles S and T (n, 3, 3), 0 where they cut."""
    d = np.full(len(S), 1e9); cut = np.zeros(len(S), bool)
    for i in range(3):
        d = np.minimum(d, point_tri(S[:, i], T[:, 0], T[:, 1], T[:, 2])); d = np.minimum(d, point_tri(T[:, i], S[:, 0], S[:, 1], S[:, 2])); u = S[:, (i + 1) % 3] - S[:, i]; v = T[:, (i + 1) % 3] - T[:, i]; cut |= pierces(S[:, i], u, T[:, 0], T[:, 1], T[:, 2]) | pierces(T[:, i], v, S[:, 0], S[:, 1], S[:, 2])
        for j in range(3): d = np.minimum(d, seg_seg(S[:, i], u, T[:, j], T[:, (j + 1) % 3] - T[:, j]))
    return np.where(cut, 0, d)


def triangles(S, node, world=False):
    """All triangles of a node with their material and the number of the part they belong to."""
    P, M, k = [], [], 0; nd = S.nodes[node]
    for mat, parts in nd['parts'].items():
        for m, _ in parts:
            t = m.p[m.f]; P.append(t); M += [(mat, k)] * len(t); k += 1
    P = np.concatenate(P); return (P @ nd['turn'].T + nd['at'] if world else P), M


# ---- 1. teeth

def line_gap(p, q):
    """Smallest distance between two closed lines, negative if they cross."""
    a, u, b, v = p, np.roll(p, -1, 0) - p, q, np.roll(q, -1, 0) - q; i, j = np.meshgrid(np.arange(len(a)), np.arange(len(b)), indexing='ij'); i, j = i.ravel(), j.ravel(); cr = lambda x, y: x[:, 0] * y[:, 1] - x[:, 1] * y[:, 0]; w = b[j] - a[i]; D = cr(u[i], v[j]); ok = np.abs(D) > 1e-15; D = np.where(ok, D, 1); s, t = cr(w, v[j]) / D, cr(w, u[i]) / D
    if (ok & (s > 0) & (s < 1) & (t > 0) & (t < 1)).any(): return -1., (0, 0)
    z = lambda x: np.concatenate([x, np.zeros((len(x), 1))], 1); d = seg_seg(z(a[i]), z(u[i]), z(b[j]), z(v[j])); k = d.argmin(); return d[k], tuple(a[i][k])


def overhang(S, n, line):
    """How far anything on a gear sticks out over its own tooth line, seen along the shaft."""
    parts = [m.p for q in S.nodes[n]['parts'].values() for m, _ in q]; ring = S.nodes[n]['parts']['steel'][0][0].p; P = np.concatenate([p for p in parts if p is not ring])[:, :2]; low = np.hypot(*line.T).min(); P = np.unique(np.round(P[np.hypot(*P.T) > low - .002], 4), axis=0); a, u = line, np.roll(line, -1, 0) - line; worst = 0
    for q in np.array_split(P, max(1, len(P) // 500)):
        if not len(q): continue
        w = q[:, None] - a; t = np.clip((w * u).sum(2) / np.maximum((u * u).sum(1), 1e-18), 0, 1); d = np.linalg.norm(w - u * t[..., None], axis=2).min(1); y0, y1 = a[:, 1], a[:, 1] + u[:, 1]; hit = (y0 <= q[:, 1:]) != (y1 <= q[:, 1:]); x = a[:, 0] + (q[:, 1:] - y0) * u[:, 0] / np.where(np.abs(u[:, 1]) < 1e-15, 1, u[:, 1]); inside = (hit & (x > q[:, :1])).sum(1) % 2 == 1; worst = max(worst, np.where(inside, 0, d).max())
    return worst


def teeth(S, steps=400):
    ph = G.phases(); lines = {n: G.outline(G.LIST[n]['teeth'], G.profile(n), ph[n])[0] for n in G.LIST}; over = {n: overhang(S, n, lines[n]) for n in lines}; turn = lambda p, a, o: p @ np.array([[math.cos(a), math.sin(a)], [-math.sin(a), math.cos(a)]]) + o; za = G.LIST['gear_a']['teeth']
    for n in ('gear_b', 'gear_c'):
        z = G.LIST[n]['teeth']; best = (9, 0, None); A, B = G.LIST['gear_a']['at'][:2], G.LIST[n]['at'][:2]; mid = np.array(A) + (np.array(B) - A) * za / (za + z)
        for t in np.linspace(0, 2 * math.pi / za, steps, endpoint=False):
            p, q = turn(lines['gear_a'], t, A), turn(lines[n], -t * za / z, B); near = lambda x: np.hypot(*(x - mid).T) < .62; gap, at = line_gap(p, q) if t == 0 else line_gap_near(p, q, near)
            if gap < best[0]: best = (gap, math.degrees(t), at)
        rattle = G.DIM['run']['rattle'] * za * G.MOD / 2 * math.cos(math.radians(G.DIM['tooth']['pressure'])); report(f'teeth gear_a / {n}, {steps} steps of one pitch', best[0] - rattle - over['gear_a'] - over[n], G.DIM['gap']['flank'], 'gear_a at %.2f degrees, x %.2f y %.2f (steel to steel %.2f, less %.2f rattle in a jam, less %.2f and %.2f grease)' % (best[1], *best[2], best[0] * 1000, rattle * 1000, over['gear_a'] * 1000, over[n] * 1000))


def line_gap_near(p, q, near):
    """The same, only for the pieces close to the meeting place."""
    def cut(x): k = near(x); i = np.flatnonzero(k); s = i[np.argmax(np.diff(np.append(i, i[0] + len(x))) > 1)] + 1 if len(i) < len(x) else 0; y = np.roll(x, -s, 0); return y[near(y)]
    a, b = cut(p), cut(q); u, v = a[1:] - a[:-1], b[1:] - b[:-1]; a, b = a[:-1], b[:-1]; i, j = [m.ravel() for m in np.meshgrid(np.arange(len(a)), np.arange(len(b)), indexing='ij')]; cr = lambda x, y: x[:, 0] * y[:, 1] - x[:, 1] * y[:, 0]; w = b[j] - a[i]; D = cr(u[i], v[j]); ok = np.abs(D) > 1e-15; D = np.where(ok, D, 1); s, t = cr(w, v[j]) / D, cr(w, u[i]) / D
    if (ok & (s > 0) & (s < 1) & (t > 0) & (t < 1)).any(): return -1., (0, 0)
    z = lambda x: np.concatenate([x, np.zeros((len(x), 1))], 1); d = seg_seg(z(a[i]), z(u[i]), z(b[j]), z(v[j])); k = d.argmin(); return d[k], tuple(a[i][k])


# ---- 2. full turns: everything as (radius, z) around the axis

def samples(T, step):
    """Points on triangles in rows along the longest edge, no farther apart than step. Returns the points and the number of their triangle."""
    e = np.stack([np.linalg.norm(T[:, (i + 1) % 3] - T[:, i], axis=1) for i in range(3)], 1); k = e.argmax(1); r = np.arange(len(T)); a, b, c = T[r, k], T[r, (k + 1) % 3], T[r, (k + 2) % 3]; long = np.maximum(e.max(1), 1e-9); high = np.linalg.norm(np.cross(b - a, c - a), axis=1) / long
    n, m = np.maximum(1, np.ceil(long / step)).astype(int), np.maximum(1, np.ceil(high / step)).astype(int); count = (n + 1) * (m + 1); own = np.repeat(r, count); i = np.arange(count.sum()) - np.repeat(np.cumsum(count) - count, count); u, v = (i % (n + 1)[own] / n[own])[:, None], (i // (n + 1)[own] / m[own])[:, None]
    return (a[own] + (c - a)[own] * v) * (1 - u) + (b[own] + (c - b)[own] * v) * u, own


def around(grid, w):
    """For every cell the distance in cells to the nearest filled one, exact up to w cells."""
    flat = np.where(grid, 0, 99.); d = flat.copy()
    for k in range(1, w + 1): d[:, k:] = np.minimum(d[:, k:], flat[:, :-k] + k); d[:, :-k] = np.minimum(d[:, :-k], flat[:, k:] + k)
    d = d * d; out = d.copy()
    for k in range(1, w + 1): out[k:] = np.minimum(out[k:], d[:-k] + k * k); out[:-k] = np.minimum(out[:-k], d[k:] + k * k)
    return np.sqrt(out)


def spins(S, cell=.002, w=30):
    still, mat = triangles(S, 'static'); names = ['gear_a', 'gear_b', 'gear_c', 'wheel']; swept = {}
    for n in names: p, own = samples(triangles(S, n)[0], .004); swept[n] = np.stack([np.hypot(p[:, 0], p[:, 1]), p[:, 2]], 1); swept[n] = swept[n][swept[n][:, 0].argsort()]
    for n in names:
        at, m = S.nodes[n]['at'], swept[n]; reach, lo, hi = m[:, 0].max() + w * cell, m[:, 1].min() - w * cell, m[:, 1].max() + w * cell; t = still - at; r = np.hypot(t[..., 0], t[..., 1]); size = np.linalg.norm(t - np.roll(t, 1, 1), axis=2).max(1)
        i = np.flatnonzero((r.min(1) - size < reach) & (t[..., 2].max(1) > lo) & (t[..., 2].min(1) < hi) & ~np.array([n == 'wheel' and k[0] == 'black' for k in mat])); q, own = samples(t[i], .004); q = np.stack([np.hypot(q[:, 0], q[:, 1]), q[:, 2]], 1); ok = (q[:, 0] < reach) & (q[:, 1] > lo) & (q[:, 1] < hi); q, own = q[ok], own[ok]
        if not len(q): print('%-46s nothing nearer than %d mm' % (f'{n}, full turn / everything fixed', w * cell * 1000)); continue
        grid = np.zeros((int(reach / cell) + 3, int((hi - lo) / cell) + 3), bool); f = lambda x: tuple(np.round((x - (0, lo)) / cell).astype(int).T); grid[f(m)] = True; d = around(grid, w)[f(q)] * cell; best = (9, 0)
        for k in np.argsort(d)[:4000:8]:                              # the map finds the places, the real points give the number
            if d[k] - 1.5 * cell > best[0] or d[k] > w * cell: break
            r = d[k] + 2 * cell; near = m[slice(*np.searchsorted(m[:, 0], (q[k, 0] - r, q[k, 0] + r)))]; g = np.hypot(*(near - q[k]).T).min(initial=9); best = min(best, (g, k))
        inside = d.min() <= 0 and best[0] < .0015; g = 0 if inside else best[0]; k = best[1]
        report(f'{n}, full turn / everything fixed', min(g, w * cell), G.DIM['gap']['turning'], 'at %s, x %.2f y %.2f z %.2f, radius %.3f' % (mat[i[own[k]]][0], *still[i[own[k]]].mean(0), q[k, 0]) if best[0] < 9 else 'nothing nearer')
    for n in ('gear_a', 'gear_b'):                                    # the belt wheel and the other turning parts pass each other at different depths. The gears among themselves are covered by the tooth lines
        for o in ('wheel',):
            at, m = S.nodes[n]['at'], swept[n]
            D = np.hypot(*(S.nodes[o]['at'] - at)[:2]); lay = lambda z: np.floor(z / .01).astype(int) + 2000; ra, rb = np.zeros(4000), np.zeros(4000); np.maximum.at(ra, lay(m[:, 1] + at[2]), m[:, 0]); np.maximum.at(rb, lay(swept[o][:, 1] + S.nodes[o]['at'][2]), swept[o][:, 0]);
            wide = np.maximum(ra, np.maximum(np.roll(ra, 1), np.roll(ra, -1))); free = np.where((wide > 0) & (rb > 0), D - wide - rb, 9); z = free.argmin(); between = max((swept[o][:, 1] + S.nodes[o]['at'][2]).min() - (m[:, 1] + at[2]).max(), (m[:, 1] + at[2]).min() - (swept[o][:, 1] + S.nodes[o]['at'][2]).max())
            report(f'{n} / {o}', free[z] if free[z] < 9 else between, G.DIM['gap']['turning'], 'side by side at z %.2f' % ((z - 2000) * .01) if free[z] < 9 else 'one behind the other')


# ---- 3. the ram

def ram(S):
    R, rm = triangles(S, 'hammer_ram', True); T, tm = triangles(S, 'static', True); turn, at = S.nodes['hammer_ram']['turn'], S.nodes['hammer_ram']['at']; R, T = (R - at) @ turn, (T - at) @ turn; keep = (np.abs(T[..., 0]).min(1) < .8) & (np.abs(T[..., 2]).min(1) < .8); T = T[keep]; tm = [m for m, k in zip(tm, keep) if k]
    lo, hi = T.min(1), T.max(1); a, b, m = R.min(1), R.max(1), .10; I, J = [], []                              # pairs whose shadows on the floor come closer than 10 cm
    for i in range(len(R)): j = np.flatnonzero((lo[:, 0] < b[i, 0] + m) & (hi[:, 0] > a[i, 0] - m) & (lo[:, 2] < b[i, 2] + m) & (hi[:, 2] > a[i, 2] - m) & (lo[:, 1] < b[i, 1] + H.DROP + m) & (hi[:, 1] > a[i, 1] - m)); I.append(np.full(len(j), i)); J.append(j)
    I, J = np.concatenate(I), np.concatenate(J); y = np.zeros(len(I)); kinds = {}; glow = np.array([tm[j][0] == 'molten' for j in J]); side = np.abs(T[J][..., 0]).max(1) ; guide = np.array([tm[j][0] == 'steel' for j in J]) & (np.abs(np.abs(T[J][..., 0]).min(1) - H.GUIDE['face']) < .012) & (np.abs(T[J][..., 2]).max(1) < .2)
    names = np.where(glow, 0, np.where(guide, 1, 2)); best = [[9, 0, 0] for _ in range(3)]; rounds = 0; alive = np.ones(len(I), bool)
    while alive.any():
        k = np.flatnonzero(alive)[:400000]; s = R[I[k]].copy(); s[..., 1] += y[k, None]; d = tri_tri(s, T[J[k]]); rounds += len(k)
        for n in range(3):
            f = names[k] == n
            if f.any(): q = np.flatnonzero(f)[d[f].argmin()]; best[n] = min(best[n], [d[q], y[k[q]], int(k[q])])
        y[k] += np.maximum(d - np.array([b[0] for b in best])[names[k]] * .98, .0005); alive[k] = y[k] <= H.DROP + .003
    where = lambda q: 'ram raised %.3f m, %s against %s at x %.2f y %.2f z %.2f' % (q[1], rm[I[q[2]]][0], tm[J[q[2]]][0], *(T[J[q[2]]].mean(0) + (0, H.LOW, 0)))
    report('ram / guides, whole drop', best[1][0], H.DIM['gap']['guide'], where(best[1])); report('ram / frame, anvil, stuffing box, whole drop', best[2][0], H.DIM['gap']['free'], where(best[2])); print('%-46s %7.2f mm  (they are meant to meet)  %s' % ('ram / billet at rest', best[0][0] * 1000, where(best[0]))); print('  %d pairs of triangles, %d distances' % (len(I), rounds))
    if best[0][0] > .012: bad.append('the ram does not reach the billet')


# ---- 4. faces in the same plane

def clip(P, Q):
    """Area that two triangles in one plane share (2D, both counter-clockwise)."""
    out = [tuple(p) for p in P]
    for i in range(3):
        a, b = Q[i], Q[(i + 1) % 3]; side = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); new = []
        for j in range(len(out)):
            p, q = out[j], out[(j + 1) % len(out)]; s, t = side(p), side(q)
            if s >= 0: new.append(p)
            if (s >= 0) != (t >= 0): k = s / (s - t); new.append((p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k))
        out = new
        if len(out) < 3: return 0.
    return abs(sum(out[i][0] * out[(i + 1) % len(out)][1] - out[(i + 1) % len(out)][0] * out[i][1] for i in range(len(out)))) / 2


def shimmer(S, limit=.001, small=2e-4):
    found = []
    for name in S.nodes:
        T, own = triangles(S, name); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); area = np.linalg.norm(n, axis=1) / 2; ok = np.flatnonzero((area > 5e-6) & ~((n[:, 1] < -1.99 * area) & (T[..., 1].max(1) + S.nodes[name]['at'][1] < K.LAYOUT['low'] + .17)));                  # undersides on the floor are never seen
        T, n = T[ok], n[ok] / (2 * area[ok, None]); own = [own[i] for i in ok]; d = (n * T[:, 0]).sum(1); lo, hi = T.min(1), T.max(1); seen = set()
        for shift in (0, .5):                                         # two ways of rounding, so that no pair is lost at a border
            key = np.round(n * 60 + shift).astype(int); order = np.lexsort((d, key[:, 2], key[:, 1], key[:, 0])); k = key[order]; e = d[order]; cuts = np.flatnonzero((np.diff(k, axis=0) != 0).any(1)) + 1
            for g in np.split(np.arange(len(order)), cuts):
                for u in range(1, len(g)):
                    a, b = order[g[u:]], order[g[:-u]]; near = np.abs(d[a] - d[b]) < limit
                    if not near.any(): break
                    near &= ((lo[a] < hi[b] + 1e-6) & (hi[a] > lo[b] - 1e-6)).all(1) & ((n[a] * n[b]).sum(1) > .9998)
                    for i, j in zip(a[near], b[near]):
                        if (i, j) in seen or own[i] == own[j]: continue
                        seen.add((i, j)); x = np.cross(n[i], (0, 1, 0) if abs(n[i][1]) < .9 else (1, 0, 0)); x /= np.linalg.norm(x); y = np.cross(n[i], x); f = lambda t: [(p @ x, p @ y) for p in t]; shared = clip(f(T[i]), f(T[j]))
                        if shared > small: found.append((shared, name, own[i], own[j], T[i].mean(0) + S.nodes[name]['at']))
    by = {}
    for s, name, a, b, at in found: q = by.setdefault((name, *sorted((a, b))), [0, at]); q[0] += s
    print('%-46s %d pairs of parts with faces in one plane' % ('shimmer', len(by)))
    for k, (s, at) in sorted(by.items(), key=lambda q: -q[1][0])[:24]: print('  %-10s %s %d on %s %d, %.0f cm2 at x %.2f y %.2f z %.2f' % (k[0], *k[1], *k[2], s * 1e4, *at))
    if by: bad.append('faces in one plane')


if __name__ == '__main__':
    S = K.Scene(); S.node('static'); G.build(S); teeth(S); spins(S); shimmer(S); S = K.Scene(); S.node('static'); H.build(S); ram(S); shimmer(S); print('CUTS THROUGH: ' + ', '.join(bad) if bad else 'all clear'); sys.exit(1 if bad else 0)
