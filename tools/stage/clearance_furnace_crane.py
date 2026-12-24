"""Does anything cut through anything while the furnace door and the crane move? Needs numpy only, no Blender:
  python3 tools/stage/clearance_furnace_crane.py
Straight travel is not sampled: every triangle is pulled out to the whole body it sweeps on its way and the distance to that body is measured, so no position is skipped.
1. Door: closed to fully open (and the little that it shoots over), leaning from -sway to +sway, against guides, frame, bricks, sill and pipes.
2. Counterweight and chains: the same against their guides and everything near them. Chains and shaft on the wheels: as rings around the shaft, so every angle counts.
3. Crane: bridge along z, trolley along x and z, hook block and ropes over the whole range of move(x, y, z) with their swing, against girders, trolley, roof trusses, lamps, pipes and barriers.
Prints the smallest gap with its place, pose and parts. Ends with an error if a gap is below its limit."""
import math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import kit as K, furnace as F, crane as C, hall
from clearance_gears_hammer import tri_tri

D, E = F.D, C.D; LIFT = K.LAYOUT['furnace']['door'][1]; bad = []


def report(what, gap, limit, where):
    print('%-52s smallest gap %7.1f mm  (limit %.0f)  %s' % (what, gap * 1000, limit * 1000, where))
    if gap < limit: bad.append(what)


T0 = time.time()


def clock(): print('%4.0f s ' % (time.time() - T0), end='') if '-t' in sys.argv else None


def scene(*makers):
    S = K.Scene(); S.node('static'); K.rng = np.random.default_rng(5)
    for m in makers: m(S)
    return S


def triangles(S, node, frame=None, world=False):
    """All triangles of a node and the material of each. frame: (place, turn) to look from, world: put the node where it stands."""
    nd = S.nodes[node]; P, M = [], []
    for mat, parts in nd['parts'].items():
        for m, _ in parts: P.append(m.p[m.f]); M += [mat] * len(m.f)
    P = np.concatenate(P); M = np.array(M)
    if world and nd.get('at') is not None: P = P @ np.asarray(nd['turn']).T + nd['at']
    if frame is not None: P = (P - frame[0]) @ frame[1]
    return P, M


def swept(T, way):
    """The skin of the bodies that triangles sweep along a straight way: (n, 8, 3, 3)."""
    U = T + way; q = [T, U]
    for i in range(3): a, b = T[:, i], T[:, (i + 1) % 3]; q += [np.stack([a, b, b + way], 1), np.stack([a, b + way, a + way], 1)]
    return np.stack(q, 1)


def inside(p, T, way):
    """Does a point lie in the body that a triangle sweeps?"""
    l = np.linalg.norm(way)
    if l < 1e-9: return np.zeros(len(p), bool)
    w = way / l; a = np.array([1., 0, 0]) if abs(w[0]) < .9 else np.array([0, 1., 0]); u = np.cross(w, a); u /= np.linalg.norm(u); v = np.cross(w, u); f = lambda x: np.stack([x @ u, x @ v], -1); q, A = f(p), f(T); e = np.roll(A, -1, 1) - A; d = q[:, None] - A; c = e[..., 0] * d[..., 1] - e[..., 1] * d[..., 0]; flat = np.abs(e[:, 0, 0] * e[:, 1, 1] - e[:, 0, 1] * e[:, 1, 0]) < 1e-9
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); k = n @ w; k = np.where(np.abs(k) < 1e-12, 1e-12, k); t = ((p - T[:, 0]) * n).sum(1) / k; return ((c > 0).all(1) | (c < 0).all(1)) & (t > 0) & (t < l) & ~flat


def closest(A, way, B, reach=.06):
    """Smallest distance between triangles A on their straight way and resting triangles B, with the numbers of both. Pairs that cannot beat the best one yet are left out:
    first by their boxes, then by their shadows along the way (the shadows of two bodies are never farther apart than the bodies)."""
    lo, hi = np.minimum(A.min(1), A.min(1) + way), np.maximum(A.max(1), A.max(1) + way); l2, h2 = B.min(1), B.max(1); ib = np.flatnonzero(((l2 < hi.max(0) + reach) & (h2 > lo.min(0) - reach)).all(1)); none = (reach, None, None)
    if not len(ib): return none
    B, l2, h2 = B[ib], l2[ib], h2[ib]; ia = np.flatnonzero(((lo < h2.max(0) + reach) & (hi > l2.min(0) - reach)).all(1)); I, J, G = [], [], []
    for i in ia:
        j = np.flatnonzero((l2[:, 0] < hi[i, 0] + reach) & (h2[:, 0] > lo[i, 0] - reach) & (l2[:, 2] < hi[i, 2] + reach) & (h2[:, 2] > lo[i, 2] - reach) & (l2[:, 1] < hi[i, 1] + reach) & (h2[:, 1] > lo[i, 1] - reach))
        if len(j): g = np.linalg.norm(np.maximum(np.maximum(l2[j] - hi[i], lo[i] - h2[j]), 0), axis=1); I.append(np.full(len(j), i)); J.append(j); G.append(g)
    if not I: return none
    I, J, G = np.concatenate(I), np.concatenate(J), np.concatenate(G); o = np.argsort(G, kind='stable'); I, J, G = I[o], J[o], G[o]; best = none; k, n = 0, 2000; w = way / (np.linalg.norm(way) + 1e-12); flat = lambda T: T - (T @ w)[..., None] * w
    while k < len(I) and G[k] < best[0]:
        i, j = I[k:k + n], J[k:k + n]; k += n; n = min(n * 2, 60000); f = tri_tri(flat(A[i]), flat(B[j])) < best[0]; i, j = i[f], j[f]
        if not len(i): continue
        q = swept(A[i], way); t = B[j]; d = np.full(len(i), 9.)
        for m in range(8): d = np.minimum(d, tri_tri(q[:, m], t))
        d[inside(t.mean(1), A[i], way)] = 0; m = d.argmin()
        if d[m] < best[0]: best = (d[m], i[m], ib[j[m]])
        if best[0] == 0: break
    return best


def place(p): return 'x %.2f y %.2f z %.2f' % tuple(p)


# ---- 1. the door, everything in the furnace's own frame

def door():
    frame = (F.AT, F.YAW); parts = {'front plates and buckstays': F.front, 'bricks and sill': F.bricks, 'chamber': F.chamber, 'pipes and platform': F.pipes}; S = scene(F.door, F.lift); A, am = triangles(S, 'furnace_door'); up = np.array([0, D['door']['over'] * LIFT, 0]); still = {k: triangles(scene(f), 'static', frame) for k, f in parts.items()}
    L_, lm = triangles(S, 'static', frame); g = (np.abs(np.abs(L_[..., 0]).mean(1) - D['guide']['web']) < .09) & (L_[..., 1].max(1) < F.SHAFT); still['guides'] = (L_[g], lm[g]); still['bearings, guards, weight guides, winch'] = (L_[~g], lm[~g])
    W, wm = triangles(S, 'furnace_weight'); still['chain of the weight'] = triangles(S, 'furnace_chain_b'); still['shaft and wheels'] = (triangles(S, 'furnace_shaft')[0] + (0, F.SHAFT, F.SZ), triangles(S, 'furnace_shaft')[1]); n = 5; far = np.hypot(A[..., 0], A[..., 1]).max(); miss = far * D['door']['sway'] / (n - 1)      # miss: how far a point can be from the nearest checked lean
    for k, (B, bm) in still.items():
        best = (9., None, None, 0)
        for t in np.linspace(-1, 1, n) * D['door']['sway']: c, s = math.cos(t), math.sin(t); q = A @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]); d, i, j = closest(q, up, B, min(.06, best[0])); best = (d, i, j, t) if d < best[0] else best
        d, i, j, t = best; clock(); report('door / ' + k + ', whole travel', max(d - miss, 0) if i is not None else d, .003 if k == 'guides' else .006, 'more than 60 mm everywhere' if i is None else 'door at %.2f m in the frame, lean %+.1f mrad, %s against %s at %s' % (np.clip(B[j].mean(0)[1] - A[i].mean(0)[1], 0, up[1]), t * 1000, am[i], bm[j], place(B[j].mean(0))))
    # the weight goes the other way
    down = -up; at = np.array([F.WX, D['weight']['y'], D['weight']['z']]); W = W + at; del still['chain of the weight']; still['door, both on their way'] = (np.concatenate([A, A + up]), np.concatenate([am, am]))
    for k, (B, bm) in still.items():
        d, i, j = closest(W, down, B); clock(); report('counterweight / ' + k + ', whole travel', d, .003, 'more than 60 mm everywhere' if i is None else '%s against %s at %s' % (wm[i], bm[j], place(B[j].mean(0))))
    # chains: they hang still in shape. In the game both meshes only ever move up, by 0 to 2 links, and start again (run() in src/stage/furnace.js folds every travel, up or down, into that range):
    # so both are swept upwards, and `way` only names the chain in the report
    for name, way in (('furnace_chain', 1), ('furnace_chain_b', -1)):
        q = links(S, name)
        for k in ('front plates and buckstays', 'bricks and sill', 'pipes and platform', 'guides', 'bearings, guards, weight guides, winch'): B, bm = still[k]; d, i, j = min((closest(Q, np.array([0, F.PITCH, 0]), B) for Q in q), key=lambda x: x[0]); report(('door chains' if way > 0 else 'chain of the weight') + ' / ' + k, d, .003, 'more than 60 mm everywhere' if i is None else 'at ' + place(B[j].mean(0)))
    Q, _ = triangles(S, 'furnace_chain'); Q = Q[Q[..., 1].min(1) > D['door']['pin'] + .02]; d, i, j = closest(Q, np.zeros(3), A); report('door chains above their pins / door', d, .003, 'more than 60 mm everywhere' if i is None else 'at ' + place(A[j].mean(0)))
    rings(S, still, frame)


def points(T, step):
    """Points on triangles, no farther apart than step."""
    e = np.stack([np.linalg.norm(T[:, (i + 1) % 3] - T[:, i], axis=1) for i in range(3)], 1); n = np.maximum(1, np.ceil(e.max(1) / step)).astype(int); out = []
    for k in np.unique(n): q = T[n == k]; a, b = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); ok = a + b <= k; a, b = a[ok] / k, b[ok] / k; out.append((q[:, None, 0] * (1 - a - b)[None, :, None] + q[:, None, 1] * a[None, :, None] + q[:, None, 2] * b[None, :, None]).reshape(-1, 3))
    return np.concatenate(out)


def links(S, name):
    """A chain as src/stage/furnace.js moves it: up by one link, then the same without the link that has reached the wheel."""
    Q, _ = triangles(S, name); n = round((D['chain']['top'] - D['chain']['doorEnd' if name == 'furnace_chain' else 'weightEnd']) / F.PITCH); return [Q, Q[len(Q) // n:] + [0, F.PITCH, 0]]


def rims(T, step):
    """Points on the edges of triangles: where a turning body reaches farthest out is always on an edge."""
    out = []
    for i in range(3):
        a, d = T[:, i], T[:, (i + 1) % 3] - T[:, i]; n = np.maximum(1, np.ceil(np.linalg.norm(d, axis=1) / step)).astype(int)
        for k in np.unique(n): m = n == k; out.append((a[m][:, None] + d[m][:, None] * (np.arange(k + 1) / k)[None, :, None]).reshape(-1, 3))
    return np.concatenate(out)


def rings(S, still, frame):
    """Shaft and wheels in a full turn: everything as (place along the shaft, distance from it), in cells of a millimetre."""
    step, cell = .004, .001; f = lambda p: np.unique(np.round(np.stack([p[:, 0], np.hypot(p[:, 1], p[:, 2])], 1) / cell).astype(int), axis=0) * cell; near = lambda T, r: T[np.hypot(T[..., 1], T[..., 2]).min(1) < r]; ax = np.array([0, F.SHAFT, F.SZ]); turning = f(rims(triangles(S, 'furnace_shaft')[0], step))
    things = {'its bearings, guards, winch': still['bearings, guards, weight guides, winch'][0], 'front plates and buckstays': still['front plates and buckstays'][0], 'door chains': links(S, 'furnace_chain'), 'chain of the weight': links(S, 'furnace_chain_b')}
    for k, T in things.items():
        T = np.concatenate([near(Q - ax + [0, q * F.PITCH / 5, 0], .40) for Q in T for q in range(5)]) if 'chain' in k else T - ax; T = near(small(T, .08), .42); best = (9, None)
        if len(T):
            q = f(points(T, step))
            for c in np.array_split(q, max(1, len(q) // 400)):
                b = turning[(turning[:, 0] > c[:, 0].min() - .05) & (turning[:, 0] < c[:, 0].max() + .05)]
                if len(b): d = np.sqrt(((c[:, None] - b[None]) ** 2).sum(2)).min(1); m = d.argmin(); best = (d[m], c[m]) if d[m] < best[0] else best
        clock(); report('shaft and wheels, every angle / ' + k, max(best[0] - step * .58 - cell, 0) if best[0] < .05 else .05, .001, 'x %.2f, %.3f m from the middle of the shaft' % tuple(best[1]) if best[0] < .05 else 'more than 50 mm everywhere')


# ---- 3. the crane

def crane():
    S = scene(C.bridge, C.trolley, C.hook); R, sw, zs = E['range'], E['swing']['most'], C.PARK[2]; house = {k: triangles(scene(f), 'static') for k, f in (('roof trusses', hall.roof), ('pipes, columns, cables', hall.pipes), ('barriers', hall.barriers), ('its own runway', C.runway))}
    H = scene(hall.hanging_lamps); q = [triangles(H, n, None, True) for n in H.nodes if n.startswith('lamp_')]; house['hanging lamps'] = (np.concatenate([a for a, _ in q]), np.concatenate([b for _, b in q])); H = scene(hall.barriers); q = [triangles(H, n, None, True) for n in ('barrier_l', 'barrier_r')]; house['barriers'] = (np.concatenate([house['barriers'][0]] + [a for a, _ in q]), np.concatenate([house['barriers'][1]] + [b for _, b in q]))
    B, bm = triangles(S, 'crane_bridge'); T, tm = triangles(S, 'crane_trolley'); Hk, hm = triangles(S, 'crane_hook')
    way = np.array([0, 0, R['z'][1] - R['z'][0]]); start = np.array([0, 0, R['z'][0]])
    for k, (Q, qm) in house.items(): d, i, j = closest(B + start, way, Q, .25); report('bridge / ' + k + ', whole way along z', d, .001 if 'runway' in k else .05, 'more than 250 mm everywhere' if i is None else '%s against %s at %s' % (bm[i], qm[j], place(Q[j].mean(0))))
    d, i, j = closest(T + [R['x'][0], E['trolley']['y'], 0], np.array([R['x'][1] - R['x'][0], 0, 0]), B, .06); report('trolley / bridge, whole way along x', d, .001, '%s against %s at %s' % (tm[i], bm[j], place(B[j].mean(0))) if i is not None else 'more than 60 mm everywhere')

    def boxes(P, lo, hi, Q, reach=.6):                                          # bodies that move in more than one direction: their whole box against small pieces of what stands still
        g = np.linalg.norm(np.maximum(np.maximum(Q.min(1) - hi, lo - Q.max(1)), 0), axis=1); return g.min(), g.argmin()
    lo, hi = T.reshape(-1, 3).min(0), T.reshape(-1, 3).max(0); lo, hi = lo + [R['x'][0], E['trolley']['y'], R['z'][0]], hi + [R['x'][1], E['trolley']['y'], R['z'][1]]
    for k, (Q, qm) in house.items(): d, j = boxes(T, lo, hi, small(Q)); report('trolley / ' + k + ', whole range', d, .05, 'within the box x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f' % (lo[0], hi[0], lo[1], hi[1], lo[2], hi[2]))
    # the hook block: it leans with the ropes and turns around its own axis, so its reach is a ring; swing as far as crane.js allows at each height
    r = np.hypot(Hk[..., 0], Hk[..., 2]).max(); y0, y1 = Hk[..., 1].min(), Hk[..., 1].max(); piv = E['trolley']['y'] + E['trolley']['sheave']; worst = {}
    still = {k: small(q[0]) for k, q in house.items() if k != 'its own runway'}; mine = {'bridge with its cable': small(B), 'trolley': small(T + [0, E['trolley']['y'], 0])}; steps = np.linspace(*R['y'], 28)
    for y, y2 in zip(steps[:-1], steps[1:]):
        ln = piv - y; s = min(sw, ln * E['swing']['part']); lean = math.asin(min(sw / (piv - y2), E['swing']['part'])); up = [y - .03 + y0 - r * math.sin(lean), y2 + .03 + y1 + ln * (1 - math.cos(lean)) + r * math.sin(lean)]; f = lambda a, i: (max(R[a][0] - s, E['reach'][a][0]) if i < 0 else min(R[a][1] + s, E['reach'][a][1])) + i * r
        for k, Q in still.items(): d, _ = boxes(Hk, np.array([f('x', -1), up[0], f('z', -1)]), np.array([f('x', 1), up[1], f('z', 1)]), Q); worst[k] = min(worst.get(k, (9, 0)), (d, y))
        for k, Q in mine.items(): w = s + r; x = [f('x', -1), f('x', 1)] if 'bridge' in k else [-w, w]; d, _ = boxes(Hk, np.array([x[0], up[0], -w]), np.array([x[1], up[1], w]), Q); worst[k] = min(worst.get(k, (9, 0)), (d, y))
    for k, (d, y) in worst.items(): report('hook block / ' + k + ', whole range with swing', d, .03, 'hook at height %.2f' % y)
    # ropes: they run between the girders and the cheeks of the upper sheaves, slanted by the swing
    g = B[(np.abs(B[..., 0]) < 7.7).all(1)]; inner = np.abs(g[..., 2]).min(); low = g[..., 1].min(); far = 9
    for y in np.linspace(*R['y'], 200):
        ln = piv - y; s = min(sw, ln * E['swing']['part']); a = np.array([E['rope']['top'][0][2], piv]); b = np.array([E['rope']['block'][0][2] + s * (ln - .8) / ln, y + .8]); f = np.clip((piv - low) / max(piv - b[1], 1e-6), 0, 1); far = min(far, inner - (a[0] + (b[0] - a[0]) * f) - E['rope']['r'])
    report('ropes / girders, whole range with swing', far, .03, 'girders %.2f m from the middle' % inner)
    q = T[(np.abs(T[..., 0]) < .4).all(1) & (T[..., 1].max(1) < .3)]; q = q[(np.abs(q[..., 0]).min(1) > .19)]; report('ropes / cheeks of the upper sheaves', np.abs(q[..., 0]).min() - .125 - E['rope']['r'] - sw * .0, .01, 'ropes at x +-0.125 beside the sheaves')


def small(Q, most=.30):
    """Cuts long triangles into pieces, so that their boxes say something."""
    Q = Q.copy()
    for _ in range(12):
        e = np.stack([np.linalg.norm(Q[:, (i + 1) % 3] - Q[:, i], axis=1) for i in range(3)], 1); m = e.max(1) > most
        if not m.any(): break
        k = e[m].argmax(1); q = Q[m]; n = np.arange(len(q)); a, b, c = q[n, k], q[n, (k + 1) % 3], q[n, (k + 2) % 3]; h = (a + b) / 2; Q = np.concatenate([Q[~m], np.stack([a, h, c], 1), np.stack([h, b, c], 1)])
    return Q


if __name__ == '__main__':
    door(); crane(); print('CUTS THROUGH OR TOO CLOSE: ' + '; '.join(bad) if bad else 'all clear'); sys.exit(1 if bad else 0)
