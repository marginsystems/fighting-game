"""Her neck and collar bones: the two long muscles from behind the ears to the breastbone, the pit between them, the bones, and the hollows above them.
One shape for the head piece and the body piece, so that the muscles run through where the two meet. Heights in metres over the smooth skin, places at rest in the pack's space."""
import numpy as np
from pack import *

# the line of the muscle: height, angle around the neck (0 = throat, 90 degrees = side), how far it stands out, half width
CORD = np.array([(1.446, .16, 0, .0046), (1.455, .17, .0012, .0046), (1.463, .21, .0026, .0046), (1.475, .31, .0027, .0050), (1.490, .44, .0025, .0060), (1.5243, .66, .0022, .0074), (1.5496, .86, .0020, .0078), (1.5779, 1.18, .0020, .0078), (1.6123, 1.78, .0020, .0078)])
# the collar bone from the pit to the end of the shoulder: distance from the middle, height, and in mm: the bone, the hollow above it, the hollow below it
BONE = np.array([(.0125, 1.4572, .8, .0, .0), (.0190, 1.4562, 4.4, .0, .2), (.0300, 1.4538, 4.4, .4, .3), (.0450, 1.4522, 4.6, 2.0, .5), (.0600, 1.4525, 4.8, 3.6, .7), (.0750, 1.4545, 4.6, 4.2, .8), (.0900, 1.4578, 4.2, 3.6, 1.0), (.1050, 1.4612, 3.6, 2.2, .9), (.1200, 1.4645, 3.2, 1.0, .4), (.1350, 1.4670, 3.2, .2, .0), (.1480, 1.4680, .5, .0, .0)])
bell = lambda x, w: np.exp(-(x / w) ** 2)


def bone(cache={}):
    """the line of the bone on the skin of her left side (+x): places, directions along it, across it (up) and out of the skin, the three heights, and the way between two places"""
    if 'c' not in cache:
        import trimesh
        from scipy.interpolate import CubicSpline
        from trimesh.ray.ray_pyembree import RayMeshIntersector
        b = fine(1); R = RayMeshIntersector(trimesh.Trimesh(b['v'], b['tri'], process=False)); x = np.linspace(BONE[0, 0], BONE[-1, 0], 240); y = CubicSpline(BONE[:, 0], BONE[:, 1])(x); o = np.stack([x, y, 0 * x + .4], 1); z = np.zeros(len(x)); at, ray, tri = R.intersects_location(o, np.tile([0., 0, -1], (len(x), 1)), multiple_hits=False); z[ray] = at[:, 2]
        soft = lambda q, w: np.convolve(np.pad(q, w, 'reflect', reflect_type='odd'), np.hanning(2 * w + 3)[1:-1] / np.hanning(2 * w + 3).sum(), 'valid'); c = np.stack([x, y, soft(z, 12)], 1); t = np.gradient(c, axis=0); gap = np.linalg.norm(t, axis=1); t /= gap[:, None]
        n = np.zeros((len(x), 3)); n[ray] = b['n'][b['tri'][tri]].mean(1); n = np.stack([soft(n[:, k], 24) for k in range(3)], 1); n -= t * (n * t).sum(1, keepdims=True); n /= np.linalg.norm(n, axis=1, keepdims=True); cache['c'] = c, t, np.cross(n, t), n, np.stack([np.interp(x, BONE[:, 0], BONE[:, k]) for k in (2, 3, 4)], 1) * .001, gap
    return cache['c']


def around(P):
    """angle around the neck (0 = throat, both sides positive) and distance from its middle"""
    z = P[..., 2] + .0319 - (P[..., 1] - 1.52) * .30; x = np.abs(P[..., 0]); return np.arctan2(x, z), np.hypot(x, z)


def rise(P):
    """how far the skin at places P (..., 3) lies above the smooth neck and shoulders; below 0 it is a hollow"""
    from scipy.spatial import cKDTree
    P = np.asarray(P, float); out = np.zeros(P.shape[:-1]); m = (np.abs(P[..., 0]) < .175) & (P[..., 1] > 1.385) & (P[..., 1] < 1.625) & (P[..., 2] > -.09)
    if not m.any(): return out
    p = P[m]; left = smooth(-.005, .005, p[:, 0]); y = p[:, 1]; a, r = around(p); front = smooth(-.010, .004, r * np.cos(a) + (y - 1.529) * .25)
    # the muscle, the hollow toward the throat and the one behind it
    mid, high, wide = (np.interp(y, CORD[:, 0], CORD[:, k]) for k in (1, 2, 3)); s = (a - mid) * r; up = smooth(1.6224, 1.5961, y); low = smooth(1.545, 1.500, y); h = high * bell(s, wide) - np.interp(y, (1.462, 1.480, 1.524), (0, .0010, .0014)) * bell(s + .0145 - .003 * low, .0070) - .0010 * (1 - low) * bell(s - .0150, .0090)
    # its second, flat head goes to the bone
    way = np.interp(y, (1.458, 1.475, 1.500, 1.535), (.0290, .0235, .0165, .0090)); h += .0013 * bell(s - way, .0075) * smooth(1.452, 1.466, y) * smooth(1.545, 1.515, y) - .0007 * bell(s - way * .52, .0042) * smooth(1.456, 1.466, y) * smooth(1.505, 1.480, y); h = h * up * front * (1 - .10 * left)
    # the bone, the hollow above it where the skin sinks in, and a shallow one below it
    c, t, u, n, H, gap = bone(); q = p.copy(); q[:, 0] = np.abs(q[:, 0]); d, i = cKDTree(c).query(q, workers=4); e = q - c[i]; s = (e * u[i]).sum(1); w = (e * n[i]).sum(1); way = (e * t[i]).sum(1); over = np.where((i == 0) | (i == len(c) - 1), np.abs(way), 0); k = np.clip(i + way / gap[i], 0, len(c) - 1.001); j = k.astype(int); far = np.sign(s) * np.hypot(s, w); H = (H[j] + (H[j + 1] - H[j]) * (k - j)[:, None]) * (1 - .06 * left)[:, None]
    h += (H[:, 0] * np.where(far > 0, bell(far, .0068), bell(far, .0092)) - H[:, 1] * bell(far - .0165, .0088) - H[:, 2] * bell(far + .0200, .0110)) * bell(over, .006)
    # the pit between the ends of the bones, the flat bone below it, and the wind pipe
    x = p[:, 0]; h -= .0034 * bell(x, .0098) * bell(y - 1.4665, .0105) * front + .0007 * bell(x, .0080) * smooth(1.452, 1.440, y) * smooth(1.385, 1.410, y); h += (.0011 * bell(y - 1.5425, .0091) + .0006 * bell(y - 1.5180, .0060)) * bell(x, .0086) * front
    out[m] = h; return out


def bend(P, N, e=.0008):
    """the normals of the skin after rise()"""
    t = np.cross(N, [0., 1, 0]); t /= np.linalg.norm(t, axis=-1, keepdims=True); q = np.cross(N, t); g = [(rise(P + k * e) - rise(P - k * e))[..., None] / (2 * e) for k in (t, q)]; n = N - t * g[0] - q * g[1]; return n / np.linalg.norm(n, axis=-1, keepdims=True)


def zone(P):
    """1 where rise() has drawn everything itself"""
    return smooth(1.40, 1.43, P[..., 1]) * smooth(-.085, -.05, P[..., 2]) * smooth(.160, .135, np.abs(P[..., 0]))


def ring(b=None):
    """the line where head and body meet, with the muscles on it: like neck_ring()"""
    r = neck_ring(b); return dict(r, v=r['v'] + r['n'] * rise(r['v'])[:, None], n=bend(r['v'], r['n']))
