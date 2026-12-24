"""Rounds the outline of the bare skin: edges that cut straight across a curve get one point more, on the curve. Only there, so that the triangles go where the eye sees corners."""
from kit import *


def worth(mid):
    """How much a place is seen: nothing under wraps and belt, arms and shoulders most."""
    from scipy.spatial import cKDTree
    from hands import base, hidden          # the mask comes from the plain body, so it is the same before and after the wraps are made; boots, trousers and belt lie below 1.13 m
    d, H = base(); under = hidden(d, H)[cKDTree(d['v']).query(mid, k=4)[1]].all(1)
    return np.where(under | (mid[:, 1] < 1.13), 0, 1 + .5 * smooth(.16, .24, np.abs(mid[:, 2])))


def rounder(V, T, UV, W, M, head, same, more=7000, most=.0025, worth=worth):
    """V points, T triangles, same: one number per place (points on a layout seam share it). Adds about `more` triangles to the body, none to the head."""
    count = 0
    for _ in range(3):
        n = normals(V[np.unique(same, return_index=True)[1]], same[T]); e3 = np.stack([T, np.roll(T, -1, 1)], 2); s3 = np.sort(same[e3], 2); places = same.max() + 1; key = s3[..., 0].astype(np.int64) * places + s3[..., 1]
        ids, first, inv = np.unique(key, return_index=True, return_inverse=True); inv = inv.reshape(-1, 3); a, b = ids // places, ids % places; at = np.zeros((places, 3)); at[same] = V; d = at[b] - at[a]
        o = -((d * n[a]).sum(1, keepdims=True) * n[a] - (d * n[b]).sum(1, keepdims=True) * n[b]) / 8; far = np.linalg.norm(o, axis=1); o *= np.minimum(1, most / np.maximum(far, 1e-9))[:, None]; far = np.linalg.norm(o, axis=1); mid = (at[a] + at[b]) / 2
        body = ~head[T].any(1); sides = np.bincount(inv.ravel(), minlength=len(ids)); free = (np.bincount(inv[body].ravel(), minlength=len(ids)) == sides) & (sides == 2); far = far * free * worth(mid) * (np.linalg.norm(d, axis=1) > .004)
        cost = lambda lim: int((far > lim)[inv].sum()); lo, hi = 0., .01; want = more * (.62 if _ == 0 else 1.) - count if _ < 2 else more - count
        if want < 40: break
        for _k in range(40): m = (lo + hi) / 2; lo, hi = (m, hi) if cost(m) > want else (lo, m)
        cutm = far > hi; count += cost(hi); say('rounder: edges cut', int(cutm.sum()), 'off the curve by more than', round(hi * 1000, 2), 'mm')
        # one new point per cut edge and side of a layout seam
        ek = np.sort(e3, 2); vk = ek[..., 0].astype(np.int64) * len(V) + ek[..., 1]; cut3 = cutm[inv]; u, fi, ui = np.unique(vk[cut3], return_index=True, return_inverse=True); A, B = u // len(V), u % len(V); edge = inv[cut3][fi]
        new = np.full(T.shape, -1); new[cut3] = len(V) + ui.reshape(-1); V = np.concatenate([V, mid[edge] + o[edge]]); UV = np.concatenate([UV, (UV[A] + UV[B]) / 2]); W = np.concatenate([W, (W[A] + W[B]) / 2]); M = np.concatenate([M, (M[:, A] + M[:, B]) / 2], 1); head = np.concatenate([head, np.zeros(len(u), bool)])
        order = np.unique(edge); same = np.concatenate([same, places + np.searchsorted(order, edge)]); out = [T[(new < 0).all(1)]]; k = (new >= 0).sum(1)
        for r in range(3):               # turned so that the cut edges come first
            t, m = np.roll(T, -r, 1), np.roll(new, -r, 1); one = (k == 1) & (m[:, 0] >= 0); x, y = t[one], m[one]; out += [np.stack([x[:, 0], y[:, 0], x[:, 2]], 1), np.stack([y[:, 0], x[:, 1], x[:, 2]], 1)]
            two = (k == 2) & (m[:, 0] >= 0) & (m[:, 1] >= 0); x, y = t[two], m[two]; out += [np.stack([y[:, 0], x[:, 1], y[:, 1]], 1)]; short = np.linalg.norm(V[x[:, 0]] - V[y[:, 1]], axis=1) < np.linalg.norm(V[y[:, 0]] - V[x[:, 2]], axis=1); p, q = x[short], y[short]; out += [np.stack([p[:, 0], q[:, 0], q[:, 1]], 1), np.stack([p[:, 0], q[:, 1], p[:, 2]], 1)]; p, q = x[~short], y[~short]; out += [np.stack([p[:, 0], q[:, 0], p[:, 2]], 1), np.stack([q[:, 0], q[:, 1], p[:, 2]], 1)]
        x, y = T[k == 3], new[k == 3]; out += [np.stack([x[:, 0], y[:, 0], y[:, 2]], 1), np.stack([y[:, 0], x[:, 1], y[:, 1]], 1), np.stack([y[:, 2], y[:, 1], x[:, 2]], 1), y]; T = np.concatenate(out)
    return V, T, UV, W, M, head, same
