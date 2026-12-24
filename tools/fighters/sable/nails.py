"""Her finger nails: ten thin plates with a picture of their own, because in the pack's UVs a whole nail gets no more than sixteen pixels. Each one is fitted to the skin of its finger,
sinks into the fold at the sides and the root and ends in a short free edge. Short, matt and a little dirty: she climbs and fights with these hands. Runs after skin.py."""
import sys
from skin import *

ACROSS, ALONG, SIZE = [-1, -.9, -.7, -.36, 0, .36, .7, .9, 1], [0, .07, .18, .34, .5, .66, .82, .93, 1], 1024                    # closer together at the rim, where the nail dives under the skin
CELL = (.25, 1 / 3)                                     # every nail has its own field in the picture


def plate(fn, S, B, hit, skin):
    """points (rows from the root to the free edge, then the edge once more a little lower), faces, their place on the nail (-1..1 across, 0..1 along) and the skin weights below them"""
    a, long, cx, end = NAIL[fn]; sg = 1. if S == 'r' else -1.; M = B[f'{fn}_03_{S}']; s, t = np.meshgrid(ACROSS, ALONG); x, y = outline(fn, s, t)
    def back(x, y): o = np.stack([x * sg, y, np.full(x.shape, -.03)], -1).reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; _, ray, at = hit.intersects_id(o, np.tile(M[:3, 2], (len(o), 1)), multiple_hits=False, return_locations=True); z = np.full(len(o), np.nan); z[ray] = np.linalg.norm(at - o[ray], axis=1) - .03; return z.reshape(x.shape)
    # a smooth shell through the back of the finger. Where the finger stands out of it, the nail follows the finger
    z = np.nanmin([back(x + i * .00055, y + j * .0007) for i in (-1, 0, 1) for j in (-1, 0, 1)], 0); m = np.isfinite(z) & (np.abs(s) < .85) & (t < .9) & (t > .05); base = lambda x, y: np.stack([np.ones_like(x), y - end, (y - end) ** 2, x - cx, (x - cx) ** 2, (x - cx) * (y - end)], -1); k = np.linalg.lstsq(base(x[m], y[m]), z[m], rcond=None)[0]
    k[2] = max(k[2], 4.); shell = base(x, y) @ k; shell = np.where(np.isfinite(z), np.minimum(shell, z), shell)
    for _ in range(3): q = np.pad(shell, 1, mode='reflect', reflect_type='odd'); shell = np.minimum(.5 * shell + .125 * (q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]), np.where(np.isfinite(z), z, 9))
    shell += -.00014 + .00075 * smooth(.82, 1, np.abs(s)) * smooth(1.10, .92, t) + .00065 * smooth(.10, 0, t)
    v = np.stack([x * sg, y, shell], -1); rim = v[-1].copy(); rim[:, 1] -= .00025; rim[:, 2] += .00045; P = np.concatenate([v.reshape(-1, 3), v[-1], rim]) @ M[:3, :3].T + M[:3, 3]; w = len(ACROSS); f = grid_faces(len(ALONG), w); low = grid_faces(2, w) + len(ALONG) * w; f = np.concatenate([f, low]); st = np.concatenate([np.stack([s, t], -1).reshape(-1, 2), np.stack([s[-1], np.full(w, 1.)], -1), np.stack([s[-1], np.full(w, 1.04)], -1)])
    n = normals(P, f)
    if ((n[:len(ALONG) * w] * -M[:3, 2]).sum(1)).mean() < 0: f = f[:, ::-1]; n = normals(P, f)
    from scipy.spatial import cKDTree
    d, i = cKDTree(skin['v']).query(P, k=4); q = 1 / np.maximum(d, 1e-5) ** 2; W = (skin['w'][i] * (q / q.sum(1, keepdims=True))[..., None]).sum(1); return P, f, n, st, W


def picture_of(st, seed):
    """colour (linear), height in metres and roughness of one nail at the places st"""
    s, t = st[..., 0], st[..., 1]; p = np.stack([s * .005, t * .011, np.full(s.shape, seed * .13)], -1); root = t - .10 * (1 - s ** 2); free = smooth(.925, .950, t + .035 * s ** 2 + .012 * noise(p, .0016, 3)); moon = smooth(.24, .17, t + .16 * s ** 2) * smooth(.95, .5, np.abs(s)); line_ = np.exp(-((t + .035 * s ** 2 - .905) / .024) ** 2); side = smooth(.70, 1, np.abs(s)); fold = smooth(.13, .02, root + .02 * noise(p, .0012, 9))
    bed, white, pale = np.array([.52, .285, .215]), np.array([.49, .375, .265]), np.array([.61, .41, .325]); ridge = noise(p * np.array([1, .04, 1]), .00055, 4 + seed, 2); c = bed * (1 + .09 * noise(p, .003, 7 + seed) + .035 * ridge)[..., None]; c = c + (pale - c) * (.55 * moon)[..., None]; c = c * (1 - line_[..., None] * np.array([.08, .20, .22])); c = c + (white - c) * free[..., None]
    c = c * (1 - side[..., None] * np.array([.20, .34, .36])) * (1 - fold[..., None] * np.array([.24, .40, .42])); dirt = smooth(.35, .9, noise(p, .0022, 21 + seed, 3) + 1.05 * free + .55 * side + .5 * fold - .35); c = c * (1 - .34 * dirt[..., None]) + np.array([.045, .036, .028]) * .10 * dirt[..., None]; grime = smooth(.985, 1.02, t); c = c * (1 - .72 * grime[..., None])
    return c, ridge * .000014 + noise(p, .0025, 5 + seed) * .00003, .40 + .07 * noise(p, .0012, 31 + seed) + .16 * dirt + .10 * free, 1 - .55 * np.maximum(fold, side ** 2) - .3 * grime


def main():
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    skin = load('skin'); b = fine(1); hit = RayMeshIntersector(trimesh.Trimesh(skin['v'], skin['f'], process=False)); V, F, N, U, W_ = [], [], [], [], []; col, orm, bumps = np.zeros((SIZE, SIZE, 3), F32), np.ones((SIZE, SIZE, 3), F32), np.zeros((SIZE, SIZE, 3), F32) + (.5, .5, 1); pad = .1; c = 0
    for i, (S, fn) in enumerate((S, fn) for S in 'rl' for fn in FINGERS):
        P, f, n, st, w = plate(fn, S, b['rest'], hit, skin); x0, y0 = (i % 4) * CELL[0], (i // 4) * CELL[1]; q = np.stack([(st[:, 0] * .5 + .5) * (1 - 2 * pad) + pad, st[:, 1] * (1 - 2 * pad) + pad], -1); V.append(P); F.append(f + c); N.append(n); U.append(q * CELL + (x0, y0)); W_.append(w); c += len(P)
        xa, xb, ya, yb = round(x0 * SIZE), round((x0 + CELL[0]) * SIZE), round(y0 * SIZE), round((y0 + CELL[1]) * SIZE); py, px = np.mgrid[ya:yb, xa:xb]; g = np.stack([((px + .5) / SIZE - x0) / CELL[0], ((py + .5) / SIZE - y0) / CELL[1]], -1); g = (g - pad) / (1 - 2 * pad); g[..., 0] = g[..., 0].clip(-.05, 1.05) * 2 - 1; g[..., 1] = g[..., 1].clip(-.05, 1.05)
        col[ya:yb, xa:xb], h, r, o = picture_of(g, i); dot = np.array([2 * NAIL[fn][0] / CELL[0], NAIL[fn][1] / CELL[1]]) / SIZE / (1 - 2 * pad); hy, hx = np.gradient(h); hx[(g[..., 0] <= -1.1) | (g[..., 0] >= 1.1)] = 0; k = np.stack([-hx / dot[0], hy / dot[1], np.ones_like(h)], -1); bumps[ya:yb, xa:xb] = k / np.linalg.norm(k, axis=-1, keepdims=True) * .5 + .5; orm[ya:yb, xa:xb] = np.stack([o, r, np.zeros_like(r)], -1)
    v, f, n, uv, w = np.concatenate(V).astype(F32), np.concatenate(F).astype(np.int32), np.concatenate(N).astype(F32), np.concatenate(U).astype(F32), np.concatenate(W_).astype(F32); write('skin_nails_color.png', srgb(col.clip(0, 1))); write('skin_nails_orm.png', orm.clip(0, 1)); write('skin_nails_normal.png', bumps)
    save('nails', v=v, f=f, n=n, uv=uv, mat='skin_nails', jn=np.array(b['names']), w=w); z = skin; read_ = lambda s: {'color': read(os.path.join(TEX, s + '_color.png'))[..., :3], 'normal': read(os.path.join(TEX, s + '_normal.png'))[..., :3]}; mid = z['v'][z['f']].mean(1)
    for S in 'lr':
        A = b['rest'][f'middle_03_{S}'][:3, 3]; p = np.linalg.norm(mid - A, axis=1) < .09; view([(z['v'], z['f'][p], None, z['uv'], read_('skin_body')), (v, f, None, uv, read_('skin_nails'))], f'nails_{S}.png', views=((0, 80), (0, 40)), size=(1100, 900), zoom=.045, center=A)


if __name__ == '__main__': main()
