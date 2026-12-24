"""Her short hair: a thin sheet over the skin that shows the game where to grow it (src/fighter/shared/hair.js). It covers the shaved side, and as a narrow band the end of the long hair at her neck, where fine short hairs stand
below it. The sheet is never drawn itself, low quality shows the painted hair on the skin. The loader reads two things: hair grows where the picture is solid, and the middle size of the separate pieces gives its length.
One sheet alone would get the hair of a whole head, so a few specks lie beside it and bring it down to three to five millimetres. Run after head.py and hair.py."""
import trimesh
from numba import njit
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
from trimesh.ray.ray_pyembree import RayMeshIntersector
import pack as body
from common import *
from head import lighter, unit, back, place, unspin
from head_skin import HAIR, PART, Paint, border, fade, hair_area, long_hair

SPECKS, S = 14, 512                                  # the loader looks at the picture in 512 x 512
STEP, RING, REACH = .0045, .007, .033                # as in the loader: how close together it looks at the skin, how far to the sides, and how far along the normal
MID, SIDES = np.array([-.005, 1.640, 0]), [unit(np.array([-.12, .22, z])) for z in (-1., 1.)]


class At:                                            # places as the functions of head_skin.py want them
    def __init__(self, p): self.p = p.astype(F32); self.x, self.y, self.z = self.p.T


def flat(p, side):
    """half of the head laid flat: angle and distance from the middle of that side, radians"""
    d = unit(p - MID); u = unit(np.cross([0, 1., 0], side)); w = np.cross(side, u); a = np.arctan2(d @ w, d @ u); r = np.arccos(np.clip(d @ side, -1, 1)); return np.stack([r * np.cos(a), -r * np.sin(a)], 1)


def sheet():
    """the skin under all short hair, lighter and a millimetre higher. Also the whole head, to test it against"""
    D = load('head'); v, n = back(D['v']), unspin(D['n']); _, first, weld = np.unique(np.round(v * 1e6).astype(np.int64), axis=0, return_index=True, return_inverse=True); f = weld.reshape(-1)[D['f']]; v, n = v[first], unit(n[first]); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]
    deep, _ = long_hair(At(v)); turn = np.degrees(np.arctan2(v[:, 2], v[:, 0] - .010)); crop = (hair_area(*v.T.astype(F32)) > -.004) & (v[:, 2] < border(v[:, 0]) + .008) & (deep < .016); band = (deep > -.011) & (deep < .017) & ~((v[:, 1] < 1.6250) & (turn > 66) & (turn < 103))          # not on her right ear
    on = (crop | band) & ((n * unit(v - MID)).sum(1) > .30); t = f[on[f].all(1)]; m = trimesh.Trimesh(v, t, process=False); part = max(trimesh.graph.connected_components(m.face_adjacency, nodes=np.arange(len(t))), key=len); t = t[part]
    use, t = np.unique(t, return_inverse=True); t = t.reshape(-1, 3).astype(np.int32); p, q = v[use], n[use]; t = lighter(p, t, np.zeros(len(p), bool), 700, q, error=.5); use, t = np.unique(t, return_inverse=True); return v, n, f, p[use] + q[use] * .0012, q[use], t.reshape(-1, 3).astype(np.int32)


def charts(p, q, f):
    """her left half and her right half side by side in the picture, the left one larger. Returns places, normals, faces, uv"""
    half = (p[f].mean(1)[:, 2] > PART + .022).astype(int); P, N, F, U = [], [], [], []; at = 7; k = 0; two = [flat(p, s) for s in SIDES]; box = [np.ptp(two[i][f[half == i]].reshape(-1, 2), axis=0) for i in (0, 1)]; z = [min((S - 21) * w / b[0], (S - 14) / b[1]) for w, b in zip((.64, .36), box)]
    for i in (0, 1): use, g = np.unique(f[half == i], return_inverse=True); u = two[i][use]; u = (u - u.min(0)) * z[i] + (at, 7); at += box[i][0] * z[i] + 7; P.append(p[use]); N.append(q[use]); F.append(g.reshape(-1, 3) + k); U.append(u / S); k += len(use)
    return np.concatenate(P), np.concatenate(N), np.concatenate(F).astype(np.int32), np.concatenate(U).astype(F32)


def thickness(K):
    """how thick the short hair stands, 0 to 1"""
    N1, N2, N3 = noise(K.p, .026, 1, 2), noise(K.p, .0072, 2, 3), noise(K.p, .0021, 3, 2); edge = hair_area(K.x, K.y, K.z) + N3 * .0010 + N2 * .0024 + N1 * .0024; deep, _ = long_hair(K); d = deep + N2 * .0014 + N3 * .0008
    crop = np.clip(edge / fade(K.x, K.z) * .92 + .06, 0, 1) * np.interp(d, [0, .004, .012], [1, .75, 0]) * (K.z < border(K.x) + .010); return np.maximum(crop, np.interp(d, [-.0065, -.002, .002, .007, .012], [0, .42, .66, .48, 0]) * (K.z > PART - .012) * smooth(-.030, -.050, K.x))          # and the fine short ones at her neck. In front the game would lay them down over her forehead, across the combed hair


def share(thick):
    """how much of the sheet has to be solid. The loader makes a smooth step out of the solid share between .12 and .92, this undoes it"""
    return np.where(thick > .97, 1, np.where(thick > .004, .12 + .80 * (.5 - np.sin(np.arcsin(1 - 2 * np.clip(thick, 0, 1)) / 3)), 0))


def spots(v, n, f):
    """all points at which the loader looks: it cuts every triangle of the skin into steps, and neighbours share the points on their edge"""
    k = np.clip(np.ceil(np.linalg.norm(v[f] - v[np.roll(f, -1, 1)], axis=2).max(1) / STEP), 1, 14).astype(int); least, out, up = {}, set(), lambda x, m: int(x * m + .5) / m; name = lambda a, b: (min(a, b), max(a, b))
    for t, m in zip(f.tolist(), k.tolist()):
        for q in (name(t[0], t[1]), name(t[0], t[2]), name(t[1], t[2])): least[q] = min(least.get(q, 99), m)
    P, N = [], []
    for t, m in zip(f.tolist(), k.tolist()):
        w = []
        for a in range(m + 1):
            for b in range(m + 1 - a):
                x, y = a / m, b / m
                if b == 0: x = up(x, least[name(t[0], t[1])])
                elif a == 0: y = up(y, least[name(t[0], t[2])])
                elif a + b == m: y = up(y, least[name(t[1], t[2])]); x = 1 - y
                w.append((1 - x - y, x, y))
        P.append(np.array(w) @ v[t]); N.append(np.array(w) @ n[t])
    P, N = np.concatenate(P), unit(np.concatenate(N)); _, one = np.unique(np.round(P * 2e5).astype(np.int64), axis=0, return_index=True); return P[one], N[one]


def looks(P, N, p, f, uv):
    """where the seven rays of each spot meet the sheet. Returns spot, weight and dot of the picture for every hit. All in the space of the game, like the loader"""
    R = RayMeshIntersector(trimesh.Trimesh(p, f, process=False)); x = unit(np.cross(N, np.where(np.abs(N[:, 1:2]) < .9, [[0., 1, 0]], [[1., 0, 0]]))); y = np.cross(N, x); I, W, J = [], [], []
    for i in range(-1, 6):
        r = 0 if i < 0 else RING * (1 if i % 2 else .55); o = P - N * .003 + (x * np.cos(i * 1.0472 + .3) + y * np.sin(i * 1.0472 + .3)) * r; tri, ray, loc = R.intersects_id(o, N, multiple_hits=True, return_locations=True)
        near = np.linalg.norm(loc - o[ray], axis=1) < REACH; tri, ray, loc = tri[near], ray[near], loc[near]; b = trimesh.triangles.points_to_barycentric(p[f[tri]], loc); c = np.floor((uv[f[tri]] * b[..., None]).sum(1) * S).astype(int).clip(0, S - 1); I.append(ray); W.append(np.full(len(ray), 2 if i < 0 else 1)); J.append(c[:, 1] * S + c[:, 0])
    return tuple(np.concatenate(q) for q in (I, W, J))


@njit(cache=True)
def _settle(ptr, row, w, on, off, use, rounds):
    np.random.seed(3)
    for r in range(rounds):
        heat = 6. * (1 - r / (rounds - 1)) ** 2
        for j in use[np.random.permutation(len(use))]:
            d = 1 - 2 * on[j]; cost = 0.
            for k in range(ptr[j], ptr[j + 1]): cost += w[k] * (2 * off[row[k]] * d + w[k])
            if cost < 0 or (heat > .01 and np.random.random() < np.exp(-cost / heat)):
                on[j] += d
                for k in range(ptr[j], ptr[j + 1]): off[row[k]] += w[k] * d


def settle(solid, fixed, spot, weight, dot, want):
    """turns dots of the picture on and off until every spot counts what it should, eight for full hair: first with some that make it worse, then fewer and fewer. Returns the picture and how far off the spots still are"""
    M = coo_matrix((weight, (spot, dot)), (len(want), S * S)).tocsc(); on = solid.reshape(-1).astype(np.int64).copy(); off = M @ on - want; use = np.unique(dot); _settle(M.indptr, M.indices, M.data.astype(np.int64), on, off, use[~fixed.reshape(-1)[use]], 160); return on.reshape(S, S).astype(bool), off


def main():
    v, n, skin, p, q, f = sheet(); p, q, f, uv = charts(p, q, f); K = Paint(p.astype(F32), f, uv, q.astype(F32), S); G = place(p)
    near = cKDTree(p).query(v)[0] < .045; P, N = spots(place(v), body.turn(n), skin[near[skin].any(1)]); W = back(P); spot, weight, dot = looks(P, N, G, f, uv)
    # skin without hair whose view outward meets the sheet: the back of the ears stands across from the scalp. No hair may grow on it
    far = np.minimum(cKDTree(p[f].mean(1)).query(W)[0], cKDTree(p).query(W)[0]) > .011; bare = np.zeros(S * S, bool); bare[dot[far[spot]]] = True; bare = bare.reshape(S, S); at = np.full((S, S, 3), 9., F32); at[K.mask] = K.p; away = cKDTree(at[bare]).query(at.reshape(-1, 3), workers=2)[0].reshape(S, S) < .0035
    # solid inside, more and more holes toward the edge: fewer hairs grow there and the skin shines through. First by chance, then so that the points of the loader see the right number of holes
    thick = thickness(K); part = share(thick); solid = K.full((np.argsort(np.argsort(noise(K.p, .0017, 61, 1))) / len(K.p) < part).astype(F32)) > .5; want = np.where(far, 0, share(thickness(At(W)))) * 8; seen = np.unique(spot[~far[spot]]); solid &= ~away; before = (coo_matrix((weight, (spot, dot)), (len(P), S * S)).tocsr() @ solid.reshape(-1).astype(int) - want)[seen]; solid, off = settle(solid, away, spot, weight, dot, want)
    rows = noise(K.p * (1, .12, 1), .0007, 62, 2); col = srgb(HAIR[None] * (1.6 + 1.1 * rows[:, None])); A = np.where(solid, .43, .37).astype(F32)          # hair grows above .40. Low quality draws the sheet itself and shows what is above one half, at hard edges also a little less, so the picture has no hard edges and stays below
    write('hair_shaved_color.png', np.dstack([K.full(np.clip(col, 0, 1).astype(F32), .12), A]).repeat(2, 0).repeat(2, 1))          # twice as large with hard dots: made small again it is exactly what was set here
    # specks, spread over the shaved side
    rng = np.random.default_rng(5); mid = p[f].mean(1); inside = np.nonzero((hair_area(*mid.T.astype(F32)) > .02) & (long_hair(At(mid))[0] < -.01))[0]; pick = rng.choice(inside, SPECKS, replace=False); V, F, N, U = [p], [f], [q], [uv]; k = len(p)
    for t in pick: c = mid[t]; m = unit(q[f[t]].mean(0)); e = unit(np.cross(m, [0, 1, .1])); V.append(np.stack([c, c + e * .002, c + np.cross(m, e) * .002]) + m * .0003); F.append(np.arange(3)[None] + k); N.append(np.repeat(m[None], 3, 0)); U.append(np.repeat(uv[f[t]].mean(0)[None], 3, 0) + np.array([[0, 0], [1, 0], [0, 1]]) / S); k += 3
    V, F, N, U = (np.concatenate(z) for z in (V, F, N, U)); g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); turn = (g * N[F].sum(1)).sum(1) < 0; F[turn] = F[turn][:, ::-1]
    save('stubble', v=place(V).astype(F32), f=F.astype(np.int32), n=body.turn(N).astype(F32), uv=U.astype(F32), mat='hair_shaved', jn=['Head'], w=np.ones((len(V), 1), F32)); print('stubble', len(F), 'triangles,', len(seen), 'points of the loader, off by', round(float(np.sqrt((before ** 2).mean()) / 8), 3), 'by chance and', round(float(np.sqrt((off[seen] ** 2).mean()) / 8), 3), 'now, kept free for the ears', int((away & K.full(np.ones(len(K.p), F32)).astype(bool)).sum()), 'dots')


if __name__ == '__main__': main()
