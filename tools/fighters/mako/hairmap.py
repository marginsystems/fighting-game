"""Where Mako grows hair: density 0..1 for any points of his skin. Used to paint stubble and to plant the strands.
All functions: f(P, uv). P (n,3) metres in the bind pose, uv (n,2) place in the skin picture (face: u < .5, scalp and neck: u >= .5, both v < .5).
The numbers were measured on the scan's first place; skull() of head.py leads there from wherever the head stands now."""
import functools
from head import skull
from kit import *


@functools.lru_cache(1)
def frame():
    """skull() taken apart into turn, scale and shift, so that it can also be undone."""
    o = skull(np.zeros((1, 3)))[0]; M = (skull(np.eye(3)) - o).T; k = np.cbrt(np.linalg.det(M)); return M / k, k, o


def home(P): return skull(P).astype(F)
def back(P): R, k, t = frame(); return ((P - t) @ R / k).astype(F)


def here(f):
    """f is measured on the reference head; callers give points of his own head, or say ready=True."""
    @functools.wraps(f)
    def g(P, uv, ready=False): return f(P if ready else home(P), uv)
    return g


# lines on the face, for his right half (u .. .25), mirrored for the left
CHEEK = np.array([[.040, .140], [.070, .138], [.080, .150], [.089, .204], [.101, .231], [.120, .2475], [.145, .2585], [.166, .2585], [.186, .2490], [.199, .2370], [.211, .2312], [.225, .2290], [.250, .2288]])   # above it the cheek is bare
THROAT = np.array([[.040, .345], [.075, .378], [.110, .398], [.150, .414], [.200, .425], [.250, .430]])                                                                       # below it the throat is bare
LIP_UP = np.array([[.1925, .2790], [.2020, .2650], [.2120, .2537], [.2230, .2478], [.2343, .2451], [.2430, .2442], [.2500, .2449]])
LIP_LOW = np.array([[.1925, .2790], [.2029, .3076], [.2220, .3183], [.2360, .3202], [.2500, .3205]])
BROW = np.array([[.1170, .1050, .0022], [.1300, .0972, .0040], [.1489, .0925, .0058], [.1766, .0915, .0070], [.2073, .0945, .0078], [.2240, .0985, .0072], [.2330, .1010, .0045]])      # u, middle v, half height
SCAR_BROW = (.154, .0042, .30)              # his right brow: middle u, half width, lean of the gap
SCAR_CHIN = ((.2615, .3370), (.2735, .3630))   # a line across the chin, left of the middle


def _half(uv): return .25 - np.abs(uv[:, 0] - .25)
def _line(a, u): return np.interp(u, a[:, 0], a[:, 1])
def _in(uv): return (uv[:, 0] < .5) & (uv[:, 1] < .5)
def _put(ok, x): out = np.zeros(len(ok), F); out[ok] = x; return out
def _rag(P, size, amount, seed): return noise(P, size, 3, .6, seed) * amount


def lips(uv):
    """How far a point lies outside the red of the lips, in layout units (negative inside)."""
    u, v = _half(uv), uv[:, 1]; up, low = _line(LIP_UP, u), _line(LIP_LOW, u); out = np.maximum(up - v, v - low); side = LIP_UP[0, 0] - u
    return np.where(side > 0, np.maximum(out, np.hypot(side, v - .279)), out)


def scar(uv, line=SCAR_CHIN):
    """Distance to the chin scar, in layout units."""
    a, b = np.array(line[0]), np.array(line[1]); d = b - a; t = np.clip(((uv - a) @ d) / (d @ d), 0, 1); return np.hypot(*(uv - a - t[:, None] * d).T)


@here
def beard(P, uv):
    ok = _in(uv) & (uv[:, 1] > .13) & (uv[:, 0] > .03) & (uv[:, 0] < .47); P, uv = P[ok], uv[ok]
    if not len(P): return _put(ok, 0)
    u, v = _half(uv), uv[:, 1]; r1, r2 = _rag(P, .010, .0055, 11), _rag(P, .022, .010, 12)
    mo = smooth(.196, .214, u); k = smooth(-.013 + .009 * mo, .013 - .0095 * mo, v - _line(CHEEK, u) + r1 * (1.5 - 1.25 * mo))
    k = k * (1 - smooth(-.030, .012, v - _line(THROAT, u) + r2 * 1.4)) * smooth(.050, .064, u + r1 * .6)          # throat fades out, clean edge behind the jaw
    burn = smooth(.112, .088, u); k = k * (1 - burn * (1 - (.10 + .90 * smooth(.142, .222, v + r2 * 1.5))))                      # the sideburn thins out upward into the clipped sides
    k = k * smooth(.0004, .0036, lips(uv) + r1 * .25)
    below = np.exp(-((v - .3305) / .0085) ** 2); side = smooth(.012, .022, np.abs(uv[:, 0] - .25)) * (1 - smooth(.040, .056, np.abs(uv[:, 0] - .25))); k = k * (1 - .28 * below * side)      # bare spots beside the soul patch
    phil = np.exp(-((uv[:, 0] - .25) / .0055) ** 2) * (v < .25); k = k * (1 - .32 * phil)                             # the groove under the nose
    cheek = smooth(.0, .028, v - _line(CHEEK, u)); k = k * (.72 + .28 * np.maximum(cheek, smooth(.17, .20, u)))      # thinner toward the cheek line
    patch = smooth(.35, .75, noise(P, .016, 2, .5, 15) + .35 * (u < .13)); k = k * (1 - .15 * patch); k = k * (.30 + .70 * smooth(.0008, .0030, scar(uv) + r1 * .2))
    return _put(ok, np.clip(k, 0, 1))


def _angle(P): return np.degrees(np.arctan2(P[:, 1] - 1.800, P[:, 0] - .045))      # 0 = forehead, 90 = crown, 180 = back of the head
def _hairline(z):          # how far up the forehead the hair begins, as that angle: a slight peak in the middle, corners drawn back
    a = np.abs(z); return 32.0 + 8.5 * smooth(.012, .045, a) - 3.0 * smooth(.050, .066, a)
def _ridge(P):             # the height where the clipped sides begin
    return np.interp(P[:, 0], [-.07, -.03, .02, .08, .115, .14], [1.845, 1.854, 1.860, 1.860, 1.858, 1.857])


@here
def top(P, uv):
    ok = (P[:, 1] > 1.835) & (uv[:, 1] < .5); P = P[ok]
    if not len(P): return _put(ok, 0)
    k = smooth(-1.8, 3.2, _angle(P) - _hairline(P[:, 2]) + _rag(P, .012, 2.6, 21)) * smooth(-.007, .009, P[:, 1] - _ridge(P) + _rag(P, .016, .004, 22)); return _put(ok, np.clip(k, 0, 1))


@here
def shaved(P, uv):
    ok = (P[:, 1] > 1.69) & (uv[:, 1] < .5) & (P[:, 0] < .16); P = P[ok]
    if not len(P): return _put(ok, 0)
    x, y, a = P[:, 0], P[:, 1], np.abs(P[:, 2]); r = _rag(P, .010, .0035, 31)
    front = np.interp(y, [1.75, 1.780, 1.796, 1.815, 1.838, 1.852, 1.866, 1.90], [.092, .0905, .092, .098, .1125, .1165, .1215, .150])          # temple, then the sideburn
    k = 1 - smooth(-.011, .003, x - front + r * 1.3)
    nape = np.interp(x, [-.08, -.03, .0, .03, .06, .075, .09], [1.716, 1.716, 1.722, 1.738, 1.745, 1.752, 1.752]); k = k * smooth(-.006, .020, y - nape + r * 2)                                   # neck line
    ear = np.hypot((x - .047) / .0275, (y - 1.7645) / .0385) + r * 14; k = k * np.where(a > .055, smooth(1.02, 1.24, ear), 1)                                                                # free around the ear
    k = k * np.where((x > .068) & (y < 1.80), smooth(.0, .006, x - .066), 1)
    fade = .34 + .66 * smooth(1.735, 1.846, y + r); return _put(ok, np.clip(k * fade, 0, 1))


@here
def brow(P, uv):
    ok = _in(uv) & (uv[:, 1] > .07) & (uv[:, 1] < .125); P, uv = P[ok], uv[ok]
    if not len(P): return _put(ok, 0)
    u, v = _half(uv), uv[:, 1]; r = _rag(P, .006, .0016, 41); mid, h = np.interp(u, BROW[:, 0], BROW[:, 1]), np.interp(u, BROW[:, 0], BROW[:, 2]); left = uv[:, 0] > .25; mid = mid - .0012 * left
    k = 1 - smooth(.62, 1.18, np.abs(v - mid + r) / h); k = k * smooth(.1155, .1235, u + r) * (1 - smooth(.2300, .2355, u + r))
    c, w, lean = SCAR_BROW; gap = np.abs(uv[:, 0] - c - (v - .0925) * lean) + r * .5; k = k * smooth(w * .62, w * 1.12, gap); return _put(ok, np.clip(k * (.72 + .28 * smooth(.13, .20, u)), 0, 1))



WHORL = np.array([-.018, 1.900, .014])      # the crown, a little to his right


def lip_hair(uv): return (uv[:, 1] < .262) & (_half(uv) > .185)


def brow_way(uv, side):
    """Brow hairs stand up at the inner end and lie outward along the brow further on; the lower ones lean up, the upper ones down. Second result: is this place at a brow?"""
    u, v = _half(uv), uv[:, 1]; mid, h = np.interp(u, BROW[:, 0], BROW[:, 1]), np.interp(u, BROW[:, 0], BROW[:, 2]); low = np.clip((v - mid) / h, -1, 1); inner = smooth(.175, .228, u)
    return np.stack([-.45 + .1 * inner, .16 + .92 * inner + .36 * low * (1 - inner), side * (1 - .55 * inner)], 1), _in(uv) & (np.abs(v - mid) < 2.2 * h) & (v < .13) & (u > BROW[0, 0] - .012)


def way(P, uv, n=None):
    """The way hair grows at a point of the reference head (not laid onto the skin unless normals are given)."""
    side = np.sign(P[:, 2]); a = np.abs(P[:, 2]); d = P - WHORL; d = d - n * (d * n).sum(1, keepdims=True) if n is not None else d; far = np.linalg.norm(d, axis=1, keepdims=True); d = d / np.maximum(far, 1e-6); up = n if n is not None else unit(P - [.045, 1.80, 0])
    head = d + np.cross(up, d) * (.25 + .9 * np.exp(-(far / .035) ** 2)) + smooth(.02, .09, P[:, 0])[:, None] * np.array([.75, 0, -.42])          # out of the crown, brushed forward and to his left
    under = smooth(1.672, 1.655, P[:, 1] - .12 * (P[:, 0] - .12))[:, None]; low = (smooth(.250, .345, uv[:, 1]) * smooth(.004, .030, a))[:, None]; f = np.stack([np.full(len(P), .34), np.full(len(P), -1.), -side * .12], 1) * (1 - low) + np.stack([np.full(len(P), .80), np.full(len(P), -.62), -side * .55], 1) * low          # down the cheek, then along the jaw toward the chin
    f = f * (1 - under) + np.stack([np.full(len(P), .85), np.full(len(P), -.32), -side * .25 * smooth(.004, .030, a)], 1) * under
    f = np.where(lip_hair(uv)[:, None], np.stack([np.full(len(P), .10), np.full(len(P), -.85), side * (.30 + 45 * a)], 1), f); b, at = brow_way(uv, side); return np.where(at[:, None], b, np.where((_in(uv) & (uv[:, 1] > .13))[:, None], f, head))


@here
def streaks(P, uv):
    """Fine lines along the growth, 0..1, for painting short hair onto the skin: noise smeared over five millimetres."""
    f = unit(way(P, uv)); s = sum(noise(P + f * k, .00085, 1, .7, 51) for k in np.linspace(-.0030, .0030, 9)) / 9; return smooth(-.20, .20, s)


@here
def under(P, uv):
    """How dark the skin has to be under and between the strands (0..1), with fine lines in it, so that no light skin shines through.
    Mix the colour toward a very dark brown (sRGB 40, 28, 21) and make the skin matt by the same amount (roughness toward .95, occlusion toward .45), or the scalp shines grey."""
    out = np.zeros(len(P), F); ok = uv[:, 1] < .5; P, uv = P[ok], uv[ok]; s, y = streaks(P, uv, True), P[:, 1]
    fill = lambda d: smooth(-.10, .70, 1.45 * d - .95 * (1 - s))           # where hair is thin only the finest lines are left, so every edge ends in hairs and not in a shade
    k = np.maximum.reduce([fill(np.clip(top(P, uv, True) * 1.12 - .12, 0, 1)) * (.86 + .11 * s), fill(beard(P, uv, True)) * (.58 + .34 * s), fill(brow(P, uv + np.array([0, .0016], F), True)) * (.18 + .50 * s), shaved(P, uv, True) * (.17 + .62 * smooth(1.782, 1.862, y) ** 1.4 + .26 * smooth(1.812, 1.785, y) * smooth(.052, .066, P[:, 0])) * (.55 + .60 * s)]); out[ok] = np.clip(k, 0, 1); return out


if __name__ == '__main__':
    s = load('skin'); hd, v, uv = s['head'], s['v'], s['uv']; t = time.time(); k = np.zeros(len(v), F); k[hd] = under(v[hd], uv[hd])[..., None][:, 0]; say('head stands', np.round(frame()[2], 4), 'scale', round(float(frame()[1]), 4)); n = normals(v, s['tri']); mid = v[hd].mean(0)
    C = np.array([.55, .34, .24]) * (1 - k[:, None]) + np.array([.02, .014, .011]) * k[:, None]; sheet([clay(v, s['tri'], yaw=y, pitch=p, at=mid + [0, .03, 0], tall=.36, size=(640, 700), normal=n, colour=C) for y, p in ((0, 0), (45, 0), (90, 0), (180, 5), (-45, 0), (20, -35), (0, 55), (140, 10))], REPO + '/shots/c_map3d.jpg')
