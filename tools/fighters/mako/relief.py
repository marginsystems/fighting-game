"""Step 2b. The pack's body comes with a sculpted normal map. This turns it back into height (metres over the skin), so that its muscles can be raised, deepened and pressed into the mesh."""
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import cg
from PIL import Image
from kit import *
from body import PACK


def solve(gx, gy, mask, keep):
    """The height whose steps to the right and down are gx and gy. keep: how strongly it is held near zero, so that only shapes up to a certain size stay."""
    n = mask.sum(); at = np.full(mask.shape, -1); at[mask] = np.arange(n); r, c, d, b, dia = [], [], [], np.zeros(n), np.full(n, keep)
    for a, k, g in ((at[:, :-1], at[:, 1:], gx[:, :-1]), (at[:-1], at[1:], gy[:-1])):
        m = (a >= 0) & (k >= 0); i, j, s = a[m], k[m], g[m]; r += [i, j]; c += [j, i]; d += [-np.ones(len(i)), -np.ones(len(i))]; dia += np.bincount(i, minlength=n) + np.bincount(j, minlength=n); b += np.bincount(j, s, n) - np.bincount(i, s, n)
    A = coo_matrix((np.concatenate(d), (np.concatenate(r), np.concatenate(c))), (n, n)).tocsr() + diags(dia); x, info = cg(A, b, rtol=2e-4, maxiter=1500, M=diags(1 / dia)); say('solved', n, 'points', info); return x


def stitch(h, m, ids, bu, bv, g, f, vt, size):
    """Every island of the picture was solved alone. This bends them softly until they meet at the same height along their edges."""
    from scipy.ndimage import map_coordinates
    i = distance_transform_edt(~m, return_distances=False, return_indices=True); at = map_coordinates(h[tuple(i)], [vt[:, 1] * size - .5, vt[:, 0] * size - .5], order=1, mode='nearest'); pair = np.unique(np.stack([f.ravel(), g.ravel()], 1), axis=0); n = pair[:, 0].max() + 1; mean = np.bincount(pair[:, 0], at[pair[:, 1]], n) / np.maximum(np.bincount(pair[:, 0], minlength=n), 1); many = np.bincount(pair[:, 0], minlength=n)[pair[:, 0]] > 1
    x = np.zeros(len(vt)); hold = np.zeros(len(vt), bool); hold[pair[many, 1]] = True; x[pair[many, 1]] = mean[pair[many, 0]] - at[pair[many, 1]]; say('edges were apart by', np.abs(x[hold]).mean().round(5), 'at most', np.abs(x[hold]).max().round(5))
    e = np.unique(np.sort(np.concatenate([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0); c = np.maximum(np.bincount(e.ravel(), minlength=len(vt)), 1); keep = x.copy()
    for _ in range(4000): a = np.bincount(e[:, 0], x[e[:, 1]], len(vt)) + np.bincount(e[:, 1], x[e[:, 0]], len(vt)); x = np.where(hold, keep, a / c)
    out = np.zeros((size, size)); out[m] = pick(x, g, ids, bu, bv, m)[:, 0]; return out


def main(size=1024):
    d = load('body'); t = d['t']; q = d['q']; vt = d['vt']; f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); g = np.concatenate([t[:, [0, 1, 2]], t[:, [0, 2, 3]]]); ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); f, g = f[ok], g[ok]
    _, ids, bu, bv = raster(vt[:, 0] * size, vt[:, 1] * size, np.zeros(len(vt)), g, size, size); m = ids >= 0; v = d['v0']; a, b, c = f.T; e1, e2 = v[b] - v[a], v[c] - v[a]; d1, d2 = vt[g[:, 1]] - vt[g[:, 0]], vt[g[:, 2]] - vt[g[:, 0]]; k = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; k = np.where(np.abs(k) < 1e-12, 1e-12, k)[:, None]
    lu, lv = np.linalg.norm((e1 * d2[:, 1:] - e2 * d1[:, 1:]) / k, axis=1), np.linalg.norm((e2 * d1[:, :1] - e1 * d2[:, :1]) / k, axis=1); T = np.zeros((size, size)); B = np.zeros((size, size)); T[m], B[m] = lu[ids[m]], lv[ids[m]]
    n = np.asarray(Image.open(os.path.join(PACK, 'T_Superhero_Male_Normal.png')).convert('RGB').resize((size, size), Image.BOX), float) / 127.5 - 1; z = np.maximum(n[..., 2], .25); gx, gy = -n[..., 0] / z * T / size, n[..., 1] / z * B / size
    h = np.zeros((size, size), F); h[m] = solve(gx, gy, m, 1.2e-4); h[m] += stitch(h, m, ids, bu, bv, g, f, vt, size)[m]; i = distance_transform_edt(~m, return_distances=False, return_indices=True); h = h[tuple(i)]; say('height', np.percentile(h[m], [1, 10, 50, 90, 99]).round(5)); np.save(os.path.join(CACHE, 'relief.npy'), h.astype(F))
    x = np.clip(h / .008 + .5, 0, 1); Image.fromarray((x * m * 255).astype(np.uint8)).save(os.path.join(REPO, 'shots/relief.png'))


if __name__ == '__main__': main()
