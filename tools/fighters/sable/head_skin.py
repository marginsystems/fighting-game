"""Paints Sable's head: skin colour from melanin and blood in thin layers, pores and lines as height, plus eyes and mouth.
Toward the neck ring everything fades into tone.field(), which the body is painted with. Run after head.py and hair.py (for the line where the long hair begins).
`--size 2048` is quicker for a look."""
import pack as body
import tone
from common import *
from head import Head, LM, EYE, BALL, IRIS, AMAX, APOW, BROW_UP, BROW_H, SIZE, ball, SCAR, unit, NH, back, place, unspin, self_border

def skin_colour(melanin, blood, yellow):
    """sRGB colour of skin from amounts where 1, 1, 1 is her normal tone. The same as tone.skin with its own numbers"""
    return srgb(tone.skin(*amounts(melanin, blood, yellow))).astype(F32)


def amounts(m, b, y): return .5 + .62 * (m - 1), .46 + .49 * (b - 1), .12 + .5 * (y - 1)


half = lambda im: im.reshape(im.shape[0] // 2, 2, im.shape[1] // 2, 2, -1).mean((1, 3))


class Paint:
    """every inside pixel of the picture as a place on the skin"""
    def __init__(self, v, f, uv, n, size):
        self.S = size; a, self.mask = raster(uv, f, np.concatenate([v, n], 1), size); self.P2, self.N2 = a[..., :3], unit(a[..., 3:]).astype(F32); self.p, self.n = self.P2[self.mask], self.N2[self.mask]; self.uv, self.f = uv, f
        self.x, self.y, self.z = self.p.T; self.a = np.abs(self.z)
    def of(self, attr): return raster(self.uv, self.f, attr, self.S)[0][self.mask][..., 0]
    def full(self, k, fill=0.): out = np.full((self.S, self.S) + k.shape[1:], fill, F32); out[self.mask] = k; return out
    def spot(self, at, r, both=1., power=2.):
        """a soft patch around a place, on both sides of the face if it is not in the middle"""
        d = lambda s: ((self.x - at[0]) ** 2 + (self.y - at[1]) ** 2 + (self.z - at[2] * s) ** 2) / r ** 2
        g = lambda s: np.exp(-d(s) ** (power / 2)); return g(1) if at[2] == 0 else np.maximum(g(1), g(-1) * both)
    def line(self, pts, w, taper=True):
        """1 on a drawn line through space, falling to 0 at about its width"""
        from scipy.interpolate import PchipInterpolator
        from scipy.spatial import cKDTree
        pts = np.array(pts, float); t = np.linspace(0, 1, len(pts)); s = np.linspace(0, 1, 160); q = PchipInterpolator(t, pts)(s); lo, hi = q.min(0) - w * 3, q.max(0) + w * 3
        m = np.where(((self.p > lo) & (self.p < hi)).all(1))[0]; out = np.zeros(len(self.p), F32)
        if len(m): d, i = cKDTree(q).query(self.p[m], workers=2); out[m] = np.exp(-(d / w) ** 2) * (np.sin(np.pi * np.clip(s[i], .02, .98)) ** .5 if taper else 1)
        return out


# where the hair ends, as angle round the head (0 in front, 90 at the ear, 180 behind) and height: a round arch over the forehead down to the temple, the sideburn, tight round the ear and down behind it to the nape
EDGE = [(0, 1.6975), (9, 1.6970), (19, 1.6945), (28, 1.6888), (35.5, 1.6805), (42, 1.6702), (48, 1.6590), (52.5, 1.6495), (55.5, 1.6410), (58, 1.6300), (60.5, 1.6150), (63, 1.6035), (67, 1.6000), (70, 1.6055), (73, 1.6215), (77, 1.6285), (85, 1.6310), (93, 1.6305), (98.5, 1.6255), (101.5, 1.6130), (104, 1.5985), (107, 1.5870), (112, 1.5775), (120, 1.5690), (131, 1.5605), (143, 1.5525), (160, 1.5460), (180, 1.5430)]


def hair_area(x, y, z):
    """how far inside the hairline a place is, metres. Above 0 there is hair"""
    from scipy.interpolate import PchipInterpolator
    from scipy.spatial import cKDTree
    deg, high = np.array(EDGE).T; line = PchipInterpolator(deg, high); d = np.arange(0, 180.01, .1); phi = np.degrees(np.arctan2(np.abs(z), x - .010)); k = np.radians(1) * .076
    far, _ = cKDTree(np.stack([d * k, line(d)], 1)).query(np.stack([phi * k, y], -1), workers=2, distance_upper_bound=.06); return (np.minimum(far, .06) * np.sign(y - line(phi))).astype(F32)


def lips(q, lm):
    """signed distance to the red of the lips in the front view, metres, above 0 inside"""
    from scipy.interpolate import PchipInterpolator
    from scipy.spatial import cKDTree
    t = np.linspace(0, 1, 7); s = np.linspace(0, 1, 60); a, b = (PchipInterpolator(t, c[:, [2, 1]])(s) for c in (lm[48:55], lm[[54, 55, 56, 57, 58, 59, 48]])); poly = np.concatenate([a, b[1:-1]])
    near = np.where((q[:, 0] > .095) & (np.abs(q[:, 2]) < .040) & (np.abs(q[:, 1] - 1.557) < .028))[0]; pt = q[near][:, [2, 1]]; ins = np.zeros(len(pt), bool)
    for u, w in zip(poly, np.roll(poly, -1, 0)):                                        # count crossings to know what lies inside
        if u[1] != w[1]: ins ^= ((u[1] > pt[:, 1]) != (w[1] > pt[:, 1])) & (pt[:, 0] < (w[0] - u[0]) * (pt[:, 1] - u[1]) / (w[1] - u[1]) + u[0])
    dense = np.concatenate([np.linspace(u, w, 8, endpoint=False) for u, w in zip(poly, np.roll(poly, -1, 0))]); dist, _ = cKDTree(dense).query(pt, workers=2); d = np.full(len(q), -.05, F32); d[near] = np.where(ins, dist, -dist); return d


def occlusion(parts, v, n, rays=160, far=.12, only=False):
    """share of the sky every vertex sees. only: a ray counts when nothing stops it on the way far, and else not at all"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    off, V, F = 0, [], []
    for a, b in parts: V.append(a); F.append(b + off); off += len(a)
    R = RayMeshIntersector(trimesh.Trimesh(np.concatenate(V), np.concatenate(F), process=False)); i = np.arange(rays) + .5; ph = np.pi * (1 + 5 ** .5) * i; ct = np.sqrt(1 - i / rays); st = np.sqrt(1 - ct ** 2)
    t = unit(np.cross(n, np.where(np.abs(n[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]]))); b = np.cross(n, t); out = np.zeros(len(v))
    for k in range(rays):
        d = t * (st[k] * np.cos(ph[k])) + b * (st[k] * np.sin(ph[k])) + n * ct[k]; tri, ray, loc = R.intersects_id(v + n * 4e-4, d, multiple_hits=False, return_locations=True); dist = np.full(len(v), 9.); dist[ray] = np.linalg.norm(loc - v[ray], axis=1); out += dist > far if only else np.clip(dist / far, 0, 1) ** .6
    return (out / rays).astype(F32)


def shelter(parts, v, n, rays=96):
    """how much of the light from above gets to every vertex. Only what hangs close over it counts, 13 mm and less in full, 30 mm not at all: the upper lid, the upper lip, the rim of a nostril.
    Phones draw without her own fine shadows: there the edge of the lower lid would shine like a white wire under every lamp"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    off, V, F = 0, [], []
    for a, b in parts: V.append(a); F.append(b + off); off += len(a)
    R = RayMeshIntersector(trimesh.Trimesh(np.concatenate(V), np.concatenate(F), process=False)); i = np.arange(rays) + .5; ph = np.pi * (1 + 5 ** .5) * i; ct = 1 - i / rays * (1 - np.cos(np.radians(52))); st = np.sqrt(1 - ct ** 2)
    got, all_ = np.zeros(len(v)), np.zeros(len(v))
    for d in np.stack([st * np.cos(ph), ct, st * np.sin(ph)], 1):
        w = n @ d; k = np.where(w > .02)[0]; o = (v + n * 3e-4)[k]; tri, ray, loc = R.intersects_id(o, np.repeat(d[None], len(k), 0), multiple_hits=False, return_locations=True); dist = np.full(len(k), 9.); dist[ray] = np.linalg.norm(loc - o[ray], axis=1); got[k] += w[k] * smooth(.013, .030, dist); all_[k] += w[k]
    return np.where(all_ > rays * .05, got / np.maximum(all_, 1e-9), 1).astype(F32)


MOLES = [((.1115, 1.5700, .0335), .0011, 1.5), ((.0990, 1.5520, -.0390), .0008, 1.2), ((.0830, 1.5890, .0615), .0007, 1.0), ((.1165, 1.6610, -.0190), .0009, 1.1), ((.0700, 1.5450, .0560), .0013, 1.6), ((.0560, 1.5000, .0420), .0012, 1.3), ((.0960, 1.6050, -.0520), .0006, .9)]
MARKS = [((.1130, 1.5290, .0190), .0022), ((.0890, 1.5560, .0480), .0019), ((.1000, 1.5450, -.0330), .0024), ((.1130, 1.6760, .0240), .0017), ((.0790, 1.5700, -.0590), .0021)]


def head(size):
    from time import time; t0 = time(); D = load('head'); full = dict(np.load(os.path.join(CACHE, 'head_full.npz')).items()); f, uv, src, lm = D['f'], D['uv'], full['src'], full['lm']; v, n = back(D['v']).astype(F32), unspin(D['n']).astype(F32)
    E = load('eyes'); T = load('teeth'); B = body.fine(1); bt = B['tri'][(B['v'][B['tri']][:, :, 1].max(1) < 1.516) & (B['v'][B['tri']][:, :, 1].min(1) > 1.25)]; round_ = [(v, f), (back(E['v']), E['f']), (back(T['v']), T['f']), (back(B['v']), bt)]; ao, top = occlusion(round_, v, n), shelter(round_, v, n); K = Paint(v, f, uv, n, size); p, x, y, z, a = K.p, K.x, K.y, K.z, K.a; dist = K.of(full['d'].astype(F32)); own = smooth(.002, .032, dist); low = np.where(own < 1)[0]; P = place(p[low]).astype(F32); plain = tone.field(P); plain['h'] = plain['h'] * .6;          # the body's picture is coarser and shows less of the fine relief
    AO = np.clip(K.of(ao), 0, 1); G = K.spot; print('ready', round(time() - t0, 1), len(p))
    N1, N2, N3, N4 = noise(p, .026, 1, 2), noise(p, .0072, 2, 3), noise(p, .0021, 3, 2), noise(p, .0006, 4, 1); taut = K.of(stretched(D, v, f)); N3, N4 = N3 * (1 - .85 * taut), N4 * (1 - .85 * taut)
    L = lips(p, lm); below = smooth(1.560, 1.553, y); lip = smooth(-.0005 - .0005 * below, .0007 + .0003 * below, L + N3 * .0006 + N4 * .0002); hair = hair_area(x, y, z); front = smooth(.045, .085, x)
    # which zone: nose, cheeks, forehead, chin, lids, bags, neck, ears
    nose = np.maximum(G((.139, 1.597, .001), .016), np.maximum(G((.127, 1.590, .013), .010), G((.129, 1.612, 0), .014) * .8)); cheek = G((.098, 1.594, .045), .026, .95); brow_h = G((.108, 1.678, 0), .034) + G((.098, 1.676, .034), .030); brow_h = np.minimum(brow_h, 1); chin = G((.115, 1.526, 0), .016)
    lid = G((.1075, 1.6315, .031), .0135) * smooth(1.6215, 1.627, y); bag = G((.1035, 1.6105, .033), .0135) * (1 - smooth(1.612, 1.620, y)); corner = G((.1035, 1.6195, .0165), .0062); neck = np.maximum(1 - smooth(1.505, 1.545, y - (x - .02) * .25), 1 - smooth(.02, .05, dist)); ear = smooth(.0745, .083, a) * smooth(1.575, 1.585, y) * (1 - smooth(1.640, 1.648, y)) * (1 - smooth(.046, .056, x)); under = 1 - smooth(-.55, .05, K.n[:, 1])
    # ---- blood
    b = 1 + .17 * cheek * (1 + 1.2 * N2 + .8 * N3) + .36 * G((.1405, 1.5955, .001), .0110) + .46 * G((.1240, 1.5865, .0145), .0070) + .14 * chin + .80 * ear + .12 * lid + .05 * bag + .45 * corner + .10 * G((.119, 1.640, 0), .013) - .16 * brow_h - .14 * neck - .13 * G((.1215, 1.5745, 0), .012) - .08 * G((.104, 1.5450, .026), .012)
    b += .16 * N1 + .17 * N2 + .12 * N3 + .12 * own * (1 - AO) ** 1.4; r = 1 - np.abs(noise(p + noise(p, .004, 9)[:, None] * .0016, .0034, 8, 2)) * 2.6; b += smooth(.72, 1., r) * .55 * np.maximum(G((.123, 1.590, .0170), .0085), cheek * .42)          # tiny vessels beside the nose and on the cheeks
    for at, rad in MARKS: q = G(at, rad, 0); b += q * .75
    # ---- melanin
    m = 1 + .10 * N1 + .085 * N2 + .06 * N3 + .03 * N4 + .09 * lid + .09 * bag * (.8 + .4 * N2) + .08 * nose + .09 * cheek + .05 * brow_h - .10 * neck - .12 * G((.1235, 1.5745, 0), .010) - .12 * under * (1 - ear)
    fr = np.zeros(len(p), F32); where = np.clip(cheek * 1.05 + G((.127, 1.606, 0), .019) * 1.25 + brow_h * .30 + G((.083, 1.615, .057), .020) * .5 + chin * .2, 0, 1)
    for s, lo, hi, seed, amt in ((.0052, .13, .36, 21, .74), (.0031, .13, .36, 22, .66), (.0018, .12, .34, 23, .50)):
        c = cells(p + N3[:, None] * s * .10, s, seed); rad = lo + (hi - lo) * ((c[:, 2] * 7.13) % 1) ** 2; keep = c[:, 2] < where * .62 + .05; fr = np.maximum(fr, keep * smooth(rad, rad * .35, c[:, 0]) * amt * (.35 + .65 * ((c[:, 2] * 31.7) % 1)))
    m += fr
    for at, rad, amt in MOLES: d = np.linalg.norm(p - np.array(at, F32), axis=1) + N4 * rad * .25 + N3 * rad * .3; m += smooth(rad * 1.25, rad * .55, d) * amt; b += smooth(rad * 1.4, rad * .5, d) * .4
    yl = 1 + .30 * brow_h + .12 * chin - .15 * cheek + .18 * N1 + .12 * N2 + .10 * G((.1235, 1.5745, 0), .012) + .3 * neck
    # ---- lips: more blood, thinner skin, paler middle, darker inner line
    inner = smooth(.0024, .0046, L); crease = np.zeros(len(p), F32); on = np.where(lip > .01)[0]; s_ = z[on] * (1 + .10 * np.sign(y[on] - 1.557)) + noise(p[on], .0042, 35, 2) * .0011
    for w_, dep, seed in ((.00132, 1., .37), (.00061, .45, .71)): k = np.floor(s_ / w_); r_ = (np.sin(k * 127.1 + seed) * 43758.5453) % 1; pos = (s_ / w_ - k - .5 - (r_ - .5) * .5); crease[on] = np.maximum(crease[on], np.exp(-(pos / .21) ** 2) * dep * (.25 + .75 * ((r_ * 7.7) % 1)))
    crease *= smooth(.0, .0018, L) * (.55 + .45 * smooth(.012, .004, a)); red = smooth(-.0008 - .0007 * below, .0012 + .0005 * below, L + N3 * .0007 + N4 * .0003); m = m * (1 - red * .24) + red * .24; b = b * (1 - red) + red * (1.58 + .30 * N2 + .14 * N3 + .30 * crease + .36 * inner); yl = yl * (1 - red * .62); m -= .16 * np.exp(-((L + .0016) / .0011) ** 2) * (1 - lip)
    inside = K.of(mouth_edge(v, src)); b = b * (1 - inside) + inside * 2.5; yl *= 1 - inside * .5; groove = K.line(full['groove'][::4], .00060, False); roof = .18 + .82 * smooth(.25, -.15, K.n[:, 1]); groove *= roof * (1 - .8 * smooth(.016, .021, a))
    scar = scar_mask(K, lm); m -= scar * .62; b += scar * .26; yl -= scar * .4
    cut = np.maximum.reduce([K.line([on_face(K, *q) for q in way], w) * k for way, w, k in CUTS]); m -= cut * .50 * (1 - lip); b += cut * .16 * (1 + N3); yl -= cut * .3
    m, b, yl = amounts(np.maximum(m, .15), np.maximum(b, .1), np.maximum(yl, 0)); mix = lambda q, k: q.__setitem__(low, q[low] * own[low] + plain[k] * (1 - own[low])); mix(m, 'melanin'); mix(b, 'blood'); mix(yl, 'yellow')
    tan, warm, _ = tone.weather(place(p).astype(F32), np.stack([-K.n[:, 2], K.n[:, 1], K.n[:, 0]], 1)); m += tan * (1 - .7 * red) * (1 - inside); b += warm * (1 - .5 * red) * (1 - inside); col = tone.skin(m, b, yl)          # sun and blood of the whole body, lips take less of it
    # ---- blue of veins and of thin skin under the eyes
    vein = veins(K); blue = np.clip(vein * .50 + bag * .12 + lid * .07 + G((.1055, 1.6165, .0205), .0055) * .25, 0, 1)[:, None] * own[:, None]; col *= 1 - blue * np.array([.24, .11, .02], F32)
    # ---- the underside of the fold over the eye faces the floor and only got dim blue light, like eye shadow. In life the cheek and the skin beside it send warm light there
    rim = np.zeros(len(p), F32)
    for q, s_ in ((full['lids'][0], 1), (full['lids'][2], -1)): o = np.argsort(q[:, 2] * s_); rim = np.where(z * s_ > 0, np.interp(a, q[o, 2] * s_, q[o, 1]), rim)
    fold = smooth(-.05, -.85, K.n[:, 1]) * smooth(.0014, .0030, y - rim) * smooth(1.6440, 1.6400, y) * smooth(.098, .103, x) * smooth(.012, .017, a) * smooth(.054, .047, a); col *= 1 + fold[:, None] * np.array([.62, .36, .22], F32)
    # ---- shaved side, hairline, brows
    shade, dots, cover, crop_ = crop(K, hair, N1, N2, N3); grey = (crop_ * .72)[:, None]; col = col * (1 - grey) + (col @ np.array([.30, .56, .14], F32))[:, None] * np.array([1.06, 1.0, .97], F32) * grey          # hairs that end in the skin make it grey
    col = linear(srgb(np.clip(col, 0, 1)) * (1 - shade[:, None]) + srgb(HAIR) * shade[:, None]).astype(F32)
    br = np.maximum(brow_shade(K, lm, N3) * .76, brow_paint(K, full) * .95) * (1 - .85 * smooth(.20, .65, scar)); col = col * (1 - br[:, None] * (.92 + .08 * N4[:, None]) * np.array([.85, .895, .915], F32))
    lids = full['lids']; lash = np.maximum.reduce([K.line(lids[i][2:-1:3], .00078, False) * k for i, k in ((0, 1.), (1, .34), (2, 1.), (3, .34))]); halo = np.maximum(K.line(lids[0][2:-1:3], .0021, False), K.line(lids[2][2:-1:3], .0021, False)); tip = smooth(.0015, .0075, np.min([np.linalg.norm(p - lids[i][0], axis=1) for i in (0, 2)], 0)); lash, halo = lash * tip, halo * tip          # none in the inner corner
    col *= 1 - np.maximum(lash * .93, halo * .15)[:, None] * np.array([.92, .97, .985], F32)
    hollow = np.maximum(G((.1035, 1.6120, .0205), .0070), G((.1040, 1.6250, .0190), .0060) * .6); col *= 1 - (hollow * .08 * (1 + .3 * N3))[:, None] * np.array([.85, 1.05, .95], F32)          # tired: dark beside the nose, under the inner corner
    col *= (1 + (N4 * .035 + N3 * .03) * own)[:, None]
    flesh, pale = np.zeros(len(p), F32), np.zeros(len(p), F32)                         # the flesh in the inner corner of the eyes, where the lining of the lids runs down to the ball: red at the edge of the lids, paler toward the ball
    for s_ in (1, -1): o_ = p - EYE * (1, 1, s_); d_ = np.linalg.norm(o_, axis=1); k_ = smooth(.0170, .0163, d_) * smooth(-.50, -.60, np.arctan2(o_[:, 2] * s_, o_[:, 0])); flesh = np.maximum(flesh, k_); pale = np.maximum(pale, k_ * smooth(.0163, .0152, d_))
    col += ((np.array([.47, .195, .155], F32) + np.array([.0, .070, .065], F32) * pale[:, None]) * (1 + .12 * N3 + .06 * N4)[:, None] - col) * flesh[:, None]; print('flesh in the corners', int((flesh > .5).sum()), 'pixels')
    col *= 1 - (groove * .40)[:, None] * np.array([.80, 1.08, 1.12], F32)
    end = smooth(.72, .98, inside) * smooth(.0165, .0200, a); col *= 1 - .42 * end[:, None] * np.array([.62, 1., 1.], F32)                              # the corners of the mouth, dark red when it opens
    wall = G((.1364, 1.5880, .0041), .0034) * smooth(.22, .52, np.abs(K.n[:, 2])); col *= 1 - .38 * wall[:, None] * np.array([.62, 1., 1.], F32)          # the wall between the nostrils: lamps from behind shine on it through the wing
    notch = G((.0235, 1.5868, -.0708), .0078, 0, 4.) * smooth(-.1, .4, K.n[:, 1]); cave = np.maximum(ear * smooth(.45, .25, AO), notch); col *= 1 - cave[:, None] * np.array([.72, .82, .85], F32)          # the ear is too thin for the game's shadows
    way = K.of(inward(v, f, (ao < .52) & (v[:, 0] > .100) & (v[:, 1] < 1.600) & (v[:, 1] > 1.572))); hole, lining = own * smooth(.0002, .0080, way), own * smooth(0, .0018, way); col *= 1 - lining[:, None] * np.array([.38, .62, .65], F32); col *= 1 - hole[:, None] * np.array([.86, .92, .925], F32)          # nostrils: their first millimetres are dull red skin, the dark only begins deeper inside
    # ---- height, metres
    pz = {'nose': (nose, .00066, .000058), 'cheek': (np.clip(cheek * 1.2 + G((.110, 1.578, .026), .014), 0, 1), .00088, .000050), 'fore': (brow_h, .00062, .000030), 'chin': (chin, .00080, .000046)}; h = np.zeros(len(p), F32); tot = np.zeros(len(p), F32)
    for i, (w, s, dep) in enumerate(pz.values()):
        c = cells(p + N3[:, None] * s * .25, s, 40 + i); pit = smooth(.44, .08, c[:, 0]) * (.25 + .75 * c[:, 2]); h -= pit * w * dep; tot += w; col *= 1 - (pit * w * (.20 if i < 2 else .10) * own)[:, None] * np.array([.7, 1., 1.05], F32)
    c = cells(p, .00074, 47); h -= smooth(.42, .10, c[:, 0]) * np.clip(1 - tot, .0, 1) * .000020 * (1 - lip); c = cells(p * (1, .8, 1) + N3[:, None] * .0001, .00042, 48); h -= smooth(.16, .0, c[:, 1] - c[:, 0]) * .0000065 * (1 - lip)          # fine net of lines over all skin
    h += N2 * .000040 + N3 * .000020 + N4 * .000006 + noise(p, .011, 51, 2) * .00009 * front; h *= 1 - .7 * taut
    wander = noise(p, .017, 71, 2) * .0034 + N2 * .0006
    for i, (yy, dep, mid, wide) in enumerate(((1.6700, .000040, .012, .020), (1.6768, .000075, -.006, .034), (1.6846, .000066, .010, .030), (1.6931, .000038, -.012, .022))): h -= np.exp(-((y - yy + (a / .05) ** 2 * .005 + (z - mid) * .05 * (-1) ** i + wander) / (.00062 + .00025 * N1)) ** 2) * dep * np.exp(-((z - mid) / wide) ** 4) * smooth(.08, .09, x) * np.clip(.55 + 1.1 * noise(p * (1, .3, 1), .012, 72 + i, 2), 0, 1.2)
    for s_, sg in ((1, 1), (-1, .85)):
        c0 = lm[36 if s_ > 0 else 45]; o = [np.array([-.0035, dy, .0032 * s_]) for dy in (.0030, .0006, -.0018, -.0040)]
        for i, d in enumerate(o): h -= K.line([c0 + d * .6, c0 + d * 1.7 + (0, -.0002, 0), c0 + d * 3.0 + (-.0012, -.0008 * (i - 1), 0)], .00042) * (.000115 - .000016 * i) * sg
        q = lm[[39, 40, 41, 36] if s_ > 0 else [42, 47, 46, 45]]
        for i, (dd, dep) in enumerate(((.0030, .00006), (.0052, .00009), (.0085, .00010))): h -= K.line([q[0] + (0, -dd * .8, 0), q[1] + (0, -dd * 1.1, 0), q[2] + (0, -dd, 0), q[3] + (-.001, -dd * .55, 0)], .00050 + .0002 * i) * dep
        al = np.array([.1185, 1.5850, .0170 * s_]); mc = np.array([.1075, 1.5545, .0290 * s_]); h -= K.line([al + (0, .003, 0), al * .6 + mc * .4 + (0, .002, .0015 * s_), mc + (0, .003, .0015 * s_)], .0018) * .00042; h -= K.line([lm[48 if s_ > 0 else 54] + (0, .0006, .0006 * s_), lm[48 if s_ > 0 else 54] + (-.002, -.0025, .0030 * s_)], .0010) * .00016
    h -= bag * (smooth(.22, .0, np.abs(noise(p * (1, 1.6, 1), .0011, 61, 1))) * .000018); h -= K.line([on_face(K, lm[21][1] + d, lm[21][2] + e) for d, e in ((-.0050, -.0042), (.0010, -.0050), (.0075, -.0044))], .00085) * .00020 + K.line([on_face(K, lm[22][1] + d, lm[22][2] + e) for d, e in ((-.0050, .0036), (.0005, .0046), (.0050, .0042))], .00075) * .00014          # the brows have drawn two short lines between them
    ang = np.arctan2(z, x - .01)
    for yy, dep, a0, wide in ((1.4960, .00020, .4, 1.3), (1.5130, .00018, -.4, 1.1), (1.5060, .00008, -1.0, .6), (1.5010, .00008, 1.2, .6)): h -= np.exp(-((y - yy + np.cos(ang) * .005 + N1 * .0030 + N2 * .0016) / .0026) ** 2) * dep * neck * np.exp(-((ang - a0) / wide) ** 2) * (.75 + .5 * N2)
    h += noise(p * (1, .35, 1), .0016, 53, 2) * .000028 * neck
    h += lip * (-crease * .000095 + N3 * .000026) + np.exp(-((L + .0001) / .00085) ** 2) * .00019 * smooth(.100, .108, x)          # creases and the raised edge of the lips
    h += vein * .00016 + scar * (.00013 + N3 * .00005) + cut * (.00009 + N3 * .00004) + dots * .000052
    for at, rad, amt in MOLES: d = np.linalg.norm(p - np.array(at, F32), axis=1); h += smooth(rad * 1.2, 0, d) * rad * .22
    mix(h, 'h'); N = bump(K.P2, K.N2, K.full(h / 1.0112), K.mask); nm = normal_map(v, f, uv, n, N, K.mask)
    # ---- roughness, occlusion, masks
    oil = np.clip(nose * .9 + G((.118, 1.655, 0), .022) * .7 + brow_h * .5 + chin * .4 + G((.099, 1.606, .050), .012) * .35, 0, 1); ro = .66 - .17 * oil + .045 * N2 + .055 * N3 + .035 * N4 - lip * (.215 + .10 * smooth(.0004, .0030, L) - .10 * crease) - .06 * lid - .12 * corner + .05 * scar; ro = ro + (.90 - ro) * np.clip(shade * 1.45, 0, 1)
    pits = np.clip(-h / .00005, 0, 1); ro += pits * .07; nook = np.maximum(ear * smooth(.86, .50, AO), notch); ro += lining * .35 + .13 * ear + .12 * nook; mix(ro, 'rough'); ear_hole = ear * smooth(.45, .25, AO); occ = np.maximum(.72, np.clip(.62 + .42 * AO, 0, 1) * (1 - pits * .10)) * (1 - .66 * np.maximum(np.maximum(np.maximum(hole, lining * .5), ear_hole), nook * .8)) * (1 - np.clip(shade * 1.4, 0, 1) * (.42 - .20 * dots)) * (1 - .45 * inside) * (1 - .35 * end) * (1 - .62 * wall); ro = ro + (.72 - ro) * np.maximum(end, wall); ro = ro + (.20 - ro) * flesh          # the flesh in the inner corner is wet. The game draws the wet edge of the lids itself
    edge = np.maximum(K.line(lids[1][2:-1:3], .0040, False), K.line(lids[3][2:-1:3], .0040, False)); most = .20 + .68 * edge + .22 * lip          # how much of the light it may take: most of it on the edge of the lower lids, less between the lips, because the mouth can open, and little elsewhere
    occ *= 1 - np.minimum(most, .88) * (1 - np.clip(K.of(top), 0, 1) ** 3) * smooth(.05, .45, K.n[:, 1])
    thin = np.clip(.02 + .85 * ear + .55 * G((.1240, 1.5865, .0160), .0060) + .28 * G((.142, 1.595, 0), .010) + .42 * lip + .5 * lid + .4 * flesh, 0, 1) * (1 - np.clip(shade * 1.2, 0, 1)) * (1 - lining)
    sweat = np.clip(brow_h * .9 + G((.080, 1.660, .062), .022) * .9 + G((.1235, 1.5745, 0), .012) * .9 + nose * .7 + cheek * .45 + neck * .6 + bag * .5 + chin * .5 + .15, 0, 1) * (1 - np.clip(shade * 1.5, 0, 1)); veinmap = np.clip(vein + .25 * smooth(.6, 1., r) * neck, 0, 1)
    write('skin_head_color.png', bleed(K.full(srgb(np.clip(col, 0, 1))), K.mask)); write('skin_head_normal.png', nm)
    for q, k in ((thin, .16), (sweat, np.clip(.45 + .35 * noise(P, .03, 71, 2) + .3 * smooth(.02, 0, np.abs(P[:, 0])), 0, 1)), (veinmap, 0)): q[low] = q[low] * own[low] + k * (1 - own[low])          # as skin.py has them
    orm = bleed(K.full(np.stack([occ, np.clip(ro, .22, .97), 0 * ro], 1)), K.mask); mk = bleed(K.full(np.stack([thin, sweat, veinmap], 1)), K.mask); write('skin_head_orm.png', half(orm)); write('skin_head_mask.png', half(half(mk)) if size >= 4096 else half(mk)); print('skin', round(time() - t0, 1), 's')


# old thin cuts, healed pale: places seen from the front (height, side), width, strength
CUTS = [(((1.6030, -.0480), (1.5975, -.0520), (1.5900, -.0540), (1.5840, -.0545)), .00062, .9), (((1.5745, .0085), (1.5705, .0100), (1.5665, .0108)), .00055, .8), (((1.5300, -.0150), (1.5265, -.0125), (1.5240, -.0090)), .00060, .7)]


def inward(v, f, inside):
    """how far the places inside a hollow lie from its rim, along the skin, metres. 0 outside"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    one, to = np.unique(np.round(v * 1e6).astype(int), axis=0, return_inverse=True); to = to.reshape(-1); e = to[np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])]; e = np.unique(np.sort(e[e[:, 0] != e[:, 1]], 1), axis=0); out = np.ones(len(one), bool); out[to[inside]] = False; near = (~out[e]).any(1); e = e[near]
    d = dijkstra(coo_matrix((np.linalg.norm(one[e[:, 0]] - one[e[:, 1]], axis=1) / 1e6, (e[:, 0], e[:, 1])), (len(one),) * 2).tocsr(), False, np.unique(e[out[e]]), min_only=True); return np.where(out | ~np.isfinite(d), 0, d)[to].astype(F32)


def stretched(D, v, f):
    """1 where a closing lid pulls the skin to more than twice its length. Fine marks would turn into streaks there"""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); was = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1); most = np.ones(len(v)); names = [str(k) for k in D['mk']]
    for k in ('blinkL', 'blinkR'): w = D['v'] + D['md'][names.index(k)]; r = np.linalg.norm(w[e[:, 0]] - w[e[:, 1]], axis=1) / np.maximum(was * SIZE, 1e-6); [np.maximum.at(most, e[:, i], r) for i in (0, 1)]
    return smooth(1.25, 2.2, most).astype(F32)


def on_face(K, y, z):
    """the place on the skin that lies in front of a height and a side"""
    m = np.where((np.abs(K.y - y) < .0012) & (np.abs(K.z - z) < .0012) & (K.x > .05))[0]; return K.p[m[((K.y[m] - y) ** 2 + (K.z[m] - z) ** 2).argmin()]].astype(float)


def scar_mask(K, lm):
    c = lm[22:27]; t = SCAR[0] * 4; i = int(t); at = c[i] * (1 - t + i) + c[i + 1] * (t - i) + (0, -.0018, 0)
    return np.clip(K.line([at + (-.0012, .0105, .0030), at + (.0, .0040, .0010), at + (.0008, -.0030, -.0006), at + (-.0012, -.0085, -.0026)], .00105) * 1.25, 0, 1)


def veins(K):
    out = np.zeros(len(K.p), F32); path = [((.0905, 1.6570, .0560), (.0830, 1.6640, .0610), (.0760, 1.6760, .0625), (.0700, 1.6880, .0600)), ((.0830, 1.6640, .0610), (.0740, 1.6660, .0655), (.0640, 1.6730, .0672)), ((.0760, 1.6760, .0625), (.0790, 1.6850, .0580), (.0800, 1.6960, .0520)), ((.0560, 1.5380, .0480), (.0480, 1.5200, .0480), (.0420, 1.5000, .0490), (.0380, 1.4700, .0500)), ((.1090, 1.6760, .0120), (.1040, 1.6870, .0150), (.0980, 1.6980, .0140))]
    for i, q in enumerate(path):
        for s, k in ((1, 1.), (-1, .8)): q2 = [np.array(a) * (1, 1, s) + (0, .0015 * (s < 0) * (j % 2), 0) for j, a in enumerate(q)]; out = np.maximum(out, K.line(q2, .0015 if i < 3 else .0019) * k * (.55 if i == 4 else .8))
    return out


HAIR = np.array([.0082, .0066, .0059], F32)                                             # linear, the dark brown of hair.py, a little cooler because the light in skin turns everything on it red


def long_hair(K):
    """how far a place lies behind the line where the long hair begins, metres (below 0 it is bare or cropped), and the way the hair lies there"""
    from scipy.spatial import cKDTree
    q = np.load(os.path.join(CACHE, 'hairline.npz')); line, grow = back(q['line']), back(q['covered']); go = unit(np.gradient(grow, axis=1)); d, i = cKDTree(line).query(K.p, workers=2); at = line[i]; _, j = cKDTree(grow[:, 0]).query(line, workers=2); inward = go[j, 0]
    along = unit(np.roll(line, -4, 0) - np.roll(line, 4, 0)); inward = unit(inward - along * (inward * along).sum(1, keepdims=True)); _, k = cKDTree(grow.reshape(-1, 3)).query(K.p, workers=2)
    return (d * np.sign(((K.p - at) * inward[i]).sum(1))).astype(F32), go.reshape(-1, 3)[k].astype(F32)


def crop(K, hair, N1, N2, N3):
    """hair cut to two or three millimetres on her left, the dark ground under the long hair, and the fine long hairs its line begins with.
    Returns how far the skin turns into hair colour (0..1, as the eye sees it), the single hairs, and the part under the long hair"""
    p, z = K.p, K.z; edge = hair + N3 * .0016 + N2 * .0012 + N1 * .0012; t = np.clip((edge + .0045) / fade(K.x, z), 0, 1); soft = (t * (1.6 - .6 * t)).astype(F32); deep, lie = long_hair(K)
    front = smooth(.020, .004, edge); left = smooth(-.0005 - .0075 * front, .0015 + .0035 * front, border(K.x) + .0030 * front + (N2 * .0022 + N3 * .0010) * front - z) * (1 - smooth(.0, .003, deep)); left = np.maximum(left, (1 - front) * smooth(.0010, -.0010, deep) * (z < border(K.x) + .014))          # along the parting it reaches the long hair. Over the forehead it thins out before that, or bare skin would show there as a wedge with a hard edge
    under = np.interp(deep + N3 * .0007 + N2 * .0006, [-.0070, -.0030, .0, .008, .015], [.0, .08, .34, .74, .96]).astype(F32) * (1 - left); cover = smooth(.002, .014, deep)
    # the hairs leave a whorl at the crown, run down and a little back on the side; before the long hair they lie the way it does
    crown = np.array([-.045, 1.722, -.012], F32); d = p - crown; far = np.linalg.norm(d, axis=1); flat = lambda q: unit(q - K.n * (q * K.n).sum(1, keepdims=True)); ray = flat(d); ring = np.cross(K.n, ray); near = smooth(.050, .012, far)[:, None]; ray = ray * (1 - .55 * near) + ring * .75 * near; side = smooth(.035, .085, far)[:, None]
    will = np.stack([noise(p, .019, 81 + i, 2) for i in range(3)], 1); way = flat(ray * (1 - side * .75) + np.array([-.42, -1., 0], F32) * side * .75 + will * .34 + will[:, 1:2] * ring * .22); comb = flat(lie + will * .16).astype(F32); way = np.where((left > .5)[:, None], way, comb).astype(F32)          # short hairs are straight: their way changes over two centimetres, not over two millimetres
    hairs = strokes(K, np.maximum(t ** 1.7 * left, (1 - left) * smooth(-.0065, .003, deep) * .42), way)
    seam = np.exp(-(np.maximum(-deep, 0) / .0065) ** 2) * left * smooth(.004, .016, edge); up = smooth(1.600, 1.690, K.y); shade = soft * (.69 + .07 * soft ** 3 + .05 * up + .04 * N1 + .04 * N2 + .10 * seam); shade = (shade + (.94 - shade) * hairs * (.42 + .58 * soft)) * np.maximum(left, smooth(.0, .004, border(K.x) + .016 - z) * np.maximum(smooth(-.001, .001, deep), smooth(-.010, -.035, K.x))); bare = under + (.94 - under) * hairs * (1 - left) * (.55 + .45 * smooth(-.006, .004, deep))
    fine = strokes(K, smooth(-.0115, -.0005, deep + N2 * .0016) ** 1.6 * smooth(.014, .004, deep) * (1 - left), comb, ((.0080, 2.6e5), (.0130, 2.2e5), (.0190, 1.4e5)), .55, 2.1); bare = bare + (.94 - bare) * fine * .72
    return np.clip(np.maximum(shade, bare), 0, .96), hairs * (1 - cover), cover, soft * left


def strokes(K, dense, way, sets=((.0018, 4.2e5), (.0024, 5.0e5), (.0030, 4.0e5)), soft=.85, gain=4.1):
    """single hairs: dots at the roots, drawn out along the way they grow, in the picture itself. sets: length in metres and how many on a square metre where dense is 1. soft and gain: how wide and how dark a hair is"""
    import cv2
    S = K.S; out = np.zeros((S, S), F32); D, W = K.full(dense), K.full(way); rng = np.random.default_rng(71)
    for a, b in ((0, int(S * .69)), (int(S * .69), S)):
        rows, cols = np.nonzero(D[a:b].max(1) > .01)[0], np.nonzero(D[a:b].max(0) > .01)[0]
        if not len(rows): continue
        box = (slice(max(a + rows[0] - 30, a), min(a + rows[-1] + 30, b)), slice(max(cols[0] - 30, 0), min(cols[-1] + 30, S))); P, w, dn = K.P2[box], W[box], D[box]; ok = K.mask[box]; h_, w_ = ok.shape; Pu, Pv = np.zeros_like(P), np.zeros_like(P); Pu[:, 1:-1] = (P[:, 2:] - P[:, :-2]) / 2; Pv[1:-1] = (P[2:] - P[:-2]) / 2
        g11, g12, g22 = (Pu * Pu).sum(-1), (Pu * Pv).sum(-1), (Pv * Pv).sum(-1); det = g11 * g22 - g12 ** 2; r1, r2 = (w * Pu).sum(-1), (w * Pv).sum(-1); good = ok & (det > 1e-20) & (g11 < 2.5e-7) & (g22 < 2.5e-7); det = np.where(good, det, 1); fx, fy = np.where(good, (g22 * r1 - g12 * r2) / det, 0).astype(F32), np.where(good, (g11 * r2 - g12 * r1) / det, 0).astype(F32); area = np.sqrt(np.where(good, det, 0)); acc = np.zeros((h_, w_), F32); xs, ys = np.meshgrid(np.arange(w_, dtype=F32), np.arange(h_, dtype=F32)); px = np.sqrt(np.median(area[good]))
        for L, n in sets:
            dots = ((rng.random((h_, w_)) < area * n * dn) * rng.uniform(.55, 1., (h_, w_))).astype(F32); dots = np.clip(cv2.GaussianBlur(dots, (0, 0), soft) * gain, 0, 1); step = px * .8
            for t in np.arange(0, L, step).tolist(): acc = np.maximum(acc, cv2.remap(dots, xs - fx * t, ys - fy * t, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT) * (1 - .75 * (t / L) ** 1.6))
        out[box] = np.maximum(out[box], acc * ok)
    return out[K.mask]


def border(x):
    """her left ends here: along the parting, and behind the neck where the long hair begins"""
    return PART + .004 + .019 * smooth(.005, -.035, x)


def fade(x, z):
    """over how many metres the short hair begins: quickly at the forehead, slowly round the ear and at the nape, where the clippers went lower"""
    return .0150 + .0170 * smooth(52, 68, np.degrees(np.arctan2(np.abs(z), x - .010)))


PART = -.035                                                                           # the parting: long hair starts right of it


def brow_shade(K, lm, N3):
    from scipy.interpolate import PchipInterpolator
    from scipy.spatial import cKDTree
    out = np.zeros(len(K.p), F32)
    for side in (1, -1):
        c = (lm[17:22][::-1] if side > 0 else lm[22:27]).copy(); c[:, 1] += np.array(BROW_UP) + (.0006 if side < 0 else 0); c[-1, 1] -= .0012; s = np.linspace(0, 1, 140); q = PchipInterpolator(np.linspace(0, 1, 5), c)(s); hh = np.interp(s, np.linspace(0, 1, 5), BROW_H)
        m = np.where((np.abs(K.p - q.mean(0)) < .036).all(1))[0]; d, i = cKDTree(q).query(K.p[m], workers=2); a = smooth(1.35, .45, d / hh[i] + N3[m] * .3) * smooth(0, .16, s[i]) * smooth(1.0, .93, s[i])
        if side < 0: a *= 1 - .9 * np.exp(-((s[i] - SCAR[0] - (K.p[m, 1] - q[i, 1]) * 6) / .013) ** 2)
        out[m] = np.maximum(out[m], a)
    return out * .97


def brow_paint(K, full):
    """the fine hairs of the eyebrows, drawn on the skin between the real ones"""
    from scipy.spatial import cKDTree
    from head import brows, onto, QF
    H = Head(); H.v = full['v']; f, _ = H.tri(np.arange(QF)); lines, widths, *_ = brows(H, np.random.default_rng(77), 620, 0.); out = np.zeros(len(K.p), F32); s = np.linspace(0, 1, 64)
    for line in lines:
        a, b, c = line[:, 0], line[:, 1], line[:, 2]; q = (a[:, None] * ((1 - s) * (1 - 2 * s))[None, :, None] + b[:, None] * (4 * s * (1 - s))[None, :, None] + c[:, None] * (s * (2 * s - 1))[None, :, None]).reshape(-1, 3); q, _ = onto(H.v[:9409], f, q, q * (0, 1, 1) + (.02, 0, 0)); t = np.tile(s, len(line)); k = np.repeat(np.random.default_rng(5).uniform(.55, 1., len(line)), len(s))
        m = np.where(((K.p > q.min(0) - .001) & (K.p < q.max(0) + .001)).all(1))[0]; d, i = cKDTree(q).query(K.p[m], workers=2, distance_upper_bound=.0004); ok = np.isfinite(d); m, d, i = m[ok], d[ok], i[ok]; w = max(.000100, .36 / K.S) * (1 - t[i] ** 1.5 * .6); out[m] = np.maximum(out[m], smooth(w * 1.5, w * .30, d) * k[i])
    return out


def mouth_edge(v, src):
    """1 on the rim of the face that turns into the mouth, per vertex"""
    from head import self_border
    H = Head(); f = H.fq[:9230]; cur = set(self_border(H.v0)); w = np.zeros(NH, F32); q = f[(f >= 0).all(1)]
    for a in (1., .75, .30, .06):
        w[list(cur)] = np.maximum(w[list(cur)], a); m = np.isin(q, list(cur)).any(1); cur = set(np.unique(q[m]))
    return w[np.minimum(src, NH - 1)] * (src < NH)


# ---- eyes: two pictures side by side, seen from the front
def eye_pictures(size=1024):
    """iris, white, vessels and the shade under the lids"""
    W, Hh = size * 2, size; ys, xs = np.mgrid[0:Hh, 0:W].astype(F32); cols, nrm, orm, mask = [], [], [], []; E, D = ({**q, 'v': back(q['v']).astype(F32), 'n': unspin(q['n']).astype(F32)} for q in (load('eyes'), load('head'))); rng = np.random.default_rng(3)
    ao = occlusion([(D['v'], D['f'])], E['v'], E['n'], 200, .020); aoi, ok = raster(E['uv'], E['f'], np.concatenate([ao[:, None], E['n']], 1), W, Hh, 2.); aoi = bleed(aoi, ok)
    out = np.zeros((Hh, W, 3), F32); want = np.zeros((Hh, W, 3), F32); rough = np.zeros((Hh, W), F32); wet = np.zeros((Hh, W), F32)
    for i, side in enumerate((1, -1)):
        s = slice(i * size, (i + 1) * size); X, Y = (xs[:, :size] + .5) / size - .5, .5 - (ys[:, :size] + .5) / size; r = np.hypot(X, Y) / .492; ph = np.arctan2(Y, X); ang = r ** (1 / APOW) * AMAX; d = np.sin(np.minimum(ang, np.pi / 2)) * ball(ang); u = d / IRIS                # u: 1 at the edge of the iris
        cu, su = np.cos(ph), np.sin(ph); P = np.stack([cu * 1.0, su * 1.0, u * .10 + side * 3.], -1); wob = noise(P, .55, 5 + i, 2) * .035; pr = .36
        fib = noise(np.stack([cu * 9, su * 9, u * .9 + side], -1), .42, 7 + i, 3); fib2 = noise(np.stack([cu * 22, su * 22, u * 1.6 + side], -1), .5, 17 + i, 2); t = np.clip((u - pr) / (1 - pr), 0, 1)
        base = np.stack([np.interp(t, [0, .14, .34, .7, 1], q) for q in ([.070, .098, .070, .054, .022], [.040, .066, .076, .062, .025], [.016, .026, .054, .053, .025])], -1); iris = base * (1 + .75 * fib + .45 * fib2)[..., None] * (1 + .35 * smooth(.30, .05, np.abs(t - .30 + fib * .10)))[..., None]          # grey green with a brown ring round the pupil
        cr = cells(np.stack([cu * 3, su * 3, u * 2.4 + side * 5], -1), .62, 3 + i); iris *= (1 - .45 * smooth(.30, .05, cr[..., 0]) * smooth(.1, .4, t) * smooth(.95, .6, t))[..., None]
        iris *= smooth(pr - .025, pr + .045, u + wob * .3)[..., None] * (1 - .84 * smooth(.76, .98, u + wob * .4))[..., None]; iris += np.array([.0010, .0010, .0012])
        # white of the eye: warm, redder toward the corners, thin vessels that branch
        sc = np.array([.500, .435, .370], F32) * (1 + noise(np.stack([X, Y, 0 * X + side], -1), .16, 9, 3) * .07)[..., None]; far = smooth(1.15, 3.0, u); inner = smooth(.2, 1., X * side * 2.4) * far; redd = np.clip(.10 + .55 * far * np.abs(cu) ** 2 + .35 * inner, 0, 1); sc = sc * (1 - redd[..., None] * np.array([.04, .24, .26]))
        vs = np.zeros_like(X)
        for _ in range(34):
            th = rng.choice([0, np.pi]) + rng.normal(0, .55); rr = 2.75; wd = rng.uniform(.9, 2.0) * size / 1024; a0 = rng.uniform(.25, .75); pts = []
            for _ in range(46): pts.append((rr, th)); rr -= rng.uniform(.012, .042); th += rng.normal(0, .036)
            import cv2
            q = np.array([((.492 * (np.arcsin(min(a_ * IRIS / BALL, .97)) / AMAX) ** APOW * np.cos(b_) + .5) * size, (.5 - .492 * (np.arcsin(min(a_ * IRIS / BALL, .97)) / AMAX) ** APOW * np.sin(b_)) * size) for a_, b_ in pts if a_ > 1.12]); layer = np.zeros((size, size), np.uint8)
            if len(q) > 3: cv2.polylines(layer, [np.round(q * 16).astype(np.int32)], False, 255, max(1, int(round(wd))), cv2.LINE_AA, 4); vs = np.maximum(vs, layer.astype(F32) / 255 * a0 * (.5 + .5 * smooth(1.2, 2.4, u)))
        vs = cv2.GaussianBlur(vs, (0, 0), .7 * size / 1024); sc = sc * (1 - vs[..., None] * np.array([.10, .62, .62]))
        edge = smooth(.930, 1.13, u + wob * .5); c = iris * (1 - edge[..., None]) + sc * edge[..., None]; o = aoi[:, s, 0]; c = c * (np.clip(o * 1.15, 0, 1) ** 1.25)[..., None] ** np.array([.85, 1.05, 1.1]); lidsh = 1 - .30 * smooth(.02, .20, Y - .02) * smooth(3, .6, u); out[:, s] = c * lidsh[..., None]
        an_ = np.minimum(ang, 1.5); nn = np.stack([np.cos(an_), np.sin(an_) * su, -np.sin(an_) * cu], -1); tilt = np.where(u < 1.05, .19 * smooth(.32, .75, u), 0) * (1 - edge); radial = np.stack([0 * X, su, -cu], -1); flat = np.stack([1 - tilt, 0 * X, 0 * X], -1) - radial * tilt[..., None]; flat += (np.stack([0 * X, -cu * 0 - su * 0, 0 * X], -1) + np.stack([0 * X, cu, su], -1) * (fib * .22 + fib2 * .12)[..., None]) * ((1 - edge) * smooth(pr - .01, pr + .10, u))[..., None]
        want[:, s] = unit(unit(flat) * (1 - edge[..., None]) + unit(nn + np.stack([0 * X, noise(np.stack([X, Y, 0 * X], -1), .035, 12, 2), noise(np.stack([X, Y, 0 * X + 3], -1), .035, 13, 2)], -1) * .035) * edge[..., None]); rough[:, s] = (.38 + .6 * smooth(pr + .03, pr - .02, u)) * (1 - edge) + .17 * edge; wet[:, s] = 1
    nm = normal_map(E['v'], E['f'], E['uv'], E['n'], want); o = np.clip(aoi[..., 0] * 1.1, 0, 1); write('eyes_color.png', srgb(np.clip(out, 0, 1))); write('eyes_normal.png', nm); write('eyes_orm.png', half(np.stack([o, rough, 0 * o], -1))); write('eyes_mask.png', half(np.stack([0 * o + .3, wet, 0 * o], -1)))


def wet_skin(K, m, what, parts, pose, rim):
    """tongue (2), roof and throat (3) and the inside of cheeks and lips (4) at the places m, in the workshop's space. The game lights them like the teeth: with an ivory tint and less light toward the throat. The colours are chosen by eye under that tint, so they are redder than wet skin is. How little light finds its way in is painted.
    parts: head and mouth with the jaw down, pose: places and directions of all points there, rim: places, colours, shade and roughness where the lips end. Returns colour, roughness, height, shade"""
    from scipy.spatial import cKDTree; import cv2
    p, n, w = K.p[m], K.n[m], what[m]; rgb = lambda *c: np.array(c, F32); mix3 = lambda q, c, k: q + (c - q) * np.asarray(k)[..., None]; x, y, z = p[:, 0], p[:, 1], p[:, 2] + .00045; a = np.abs(z); n1, n2, n3 = noise(p, .006, 1, 3), noise(p, .0016, 2, 2), noise(p, .014, 3, 2)
    # light: the share of rays that leave the open mouth, every fourth dot. What the red walls give back to each other comes on top
    A, N = (np.stack([K.full(raster(K.uv, K.f, q[:, c], K.S)[0][K.mask][..., 0]) for c in range(3)], -1)[::4, ::4] for q in pose); g = K.full(m.astype(F32))[::4, ::4] > .5; got = np.zeros(g.shape, F32); got[g] = occlusion(parts, A[g].astype(F32), unit(N[g]).astype(F32), 200, .09, True)
    blur = lambda q: cv2.GaussianBlur(q, (0, 0), 1.6); sky = cv2.resize(blur(got) / np.maximum(blur(g.astype(F32)), 1e-3), (K.S, K.S), interpolation=cv2.INTER_CUBIC)[K.mask][m].clip(0, 1); light = .30 + .74 * np.exp(-np.maximum(.103 - x, 0) / .036) + 1.8 * sky
    vessel = smooth(.90, .995, 1 - np.abs(noise(p * rgb(1, .5, 1), .0048, 21, 2)) * 2.0) + .6 * smooth(.93, .995, 1 - np.abs(noise(p, .0021, 22, 2)) * 2.0); col = rgb(.52, .150, .122) * (1 + .10 * n1 + .05 * n2 + .10 * n3)[:, None] * (1 - vessel[:, None] * rgb(.06, .28, .26)); rough = .36 + .05 * n1; h = n1 * .00016 + n2 * .00004
    # the roof: firm and pale in front with folds that run to the sides, a seam along the middle, behind it soft and red
    roof = (w == 3) & (n[:, 1] < .15) & (a < .024); q, b, s, t = x[roof], a[roof], z[roof], y[roof]; soft = smooth(.066, .054, q + n3[roof] * .003); fold = np.zeros(len(q), F32)
    for k, (at, long, high) in enumerate(((.0972, .0085, .8), (.0925, .0125, 1.), (.0872, .0140, 1.), (.0818, .0120, .9), (.0768, .0090, .7), (.0726, .0060, .5))):
        for side in (1, -1): u = np.random.default_rng(40 + k * 2 + (side > 0)).uniform(-1, 1, 6); on = s * side > 0; mid = at + .0013 * u[0] + (.10 * u[1] - .22) * b + (.0010 + .0004 * u[2]) * np.sin(b / (.0030 + .0008 * u[3]) + 3 * u[4]) + n2[roof] * .0002; fold += on * high * (.8 + .4 * noise(p[roof], .004, 60 + k)) * np.exp(-((q - mid) / (.00105 + .00025 * u[5])) ** 2) * smooth(.0008, .0030, b) * smooth(long * (1 + .15 * u[5]), long * .55, b)
    bead = np.exp(-((q - .1008) / .0030) ** 2 - (s / .0018) ** 2); seam = np.exp(-(s / .00075) ** 2) * smooth(.100, .096, q) * smooth(.036, .046, q)
    c = mix3(rgb(.62, .300, .262) * (1 + .07 * n1[roof] + .05 * n2[roof])[:, None], col[roof] * 1.10, soft); c = mix3(c, rgb(.70, .400, .355), np.clip(fold * .55 + bead * .6 + seam * .45, 0, .8)); gland = smooth(.24, .12, cells(p[roof], .0026, 7)[:, 0]) * smooth(.074, .066, q) * smooth(.034, .044, q); c *= 1 - gland[:, None] * rgb(.10, .38, .36)
    col[roof] = c; rough[roof] = .34 - .06 * soft; h[roof] = fold * .00060 + bead * .0010 + seam * .00018 + n1[roof] * .00010 - gland * .00010
    # the throat behind it: dark, between two pillars, and in front of it the uvula
    back_ = (w == 3) & (x < .0300) & (a < .020); q, b, t = x[back_], a[back_], y[back_]; long = np.clip((1.5585 - t) / .0095, 0, 1.3); drop = smooth(.0002, -.0004, b - (.0017 + .0010 * long - 1.9 * np.maximum(long - .86, 0) ** 2 * .02) + .0035 * smooth(.98, 1.12, long)) * (t < 1.5600); post = np.exp(-((b - (.0128 - .0085 * smooth(1.5445, 1.5585, t))) / .0021) ** 2)
    c = mix3(rgb(.50, .090, .070) * (1 + .16 * n1[back_])[:, None], col[back_], np.clip(post * .8, 0, 1)); col[back_] = mix3(c, rgb(.62, .215, .180), drop); light[back_] *= .75 + .5 * post + .6 * drop; h[back_] = post * .0014 + drop * .0022 * np.sqrt(np.clip(1 - (b / .0030) ** 2, 0, 1)) + n1[back_] * .0002
    # the tongue: a pale rough coat on top, red sides and tip, single red knobs between fine buds, a soft furrow in the middle
    r = w == 2; q, s, b = x[r], z[r], a[r]; top = smooth(-.1, .5, n[r, 1]); bud = smooth(.46, .10, cells(p[r], .00095, 5)[:, 0]); knob = smooth(.15, .06, cells(p[r], .0040, 6)[:, 0]) * top * smooth(.004, .012, b + np.maximum(q - .092, 0)); line = np.exp(-((s + n1[r] * .0007) / .0017) ** 2) * top * smooth(.108, .098, q); coat = smooth(.0150, .0040, b + .0015 * n1[r]) * smooth(.112, .092, q) * top
    c = mix3(rgb(.74, .195, .165) * (1 + .09 * n1[r])[:, None], rgb(.80, .360, .315), coat * (.55 + .20 * n1[r]).clip(0, 1)) * (1 + .16 * (bud - .35) * top)[:, None] * (1 - .20 * line)[:, None]; col[r] = mix3(c, rgb(.70, .170, .140), knob * .45); rough[r] = .42 + .06 * coat; h[r] = bud * top * .00008 + knob * .00010 - line * .00050 + n1[r] * .00020
    # the inside of lips and cheeks: at the rim it is the lip itself, then wet and red, with a pale line where the teeth close
    i = w == 4; near, who = cKDTree(rim[0]).query(p[i], 4); k = 1 / np.maximum(near, 1e-4) ** 2; k /= k.sum(1, keepdims=True); lip = smooth(.0046, .0006, near[:, 0]); bite = np.exp(-((y[i] - 1.5535 + .0008 * n1[i]) / .0011) ** 2) * smooth(.100, .090, x[i]); own = lambda v: (v[who] * (k[..., None] if v.ndim > 1 else k)).sum(1)
    col[i] = mix3(mix3(col[i], rgb(.60, .270, .235), bite * .45), own(rim[1]), lip); rough[i] = rough[i] * (1 - lip) + own(rim[3]) * lip; h[i] = h[i] * (1 - lip) + bite * .00015
    # the game takes only a part of the shade in this picture. What it does not take goes into the colour
    lips = np.zeros(len(x), F32); lips[i] = lip; ao = np.clip(.26 + .74 * light, 0, 1); less = np.clip(light / (.38 + .62 * ao), 0, 1)
    dim = less[:, None] ** rgb(.80, 1.10, 1.12); ao[i] = ao[i] * (1 - lip) + own(rim[2]) * lip; return np.clip(col * mix3(dim, rgb(1, 1, 1), lips), 0, 1), rough, h, ao          # what light is left in there has been from one red wall to the other


def teeth_pictures(S=1024):
    """teeth, gums and all the wet skin inside the mouth, painted by place like the skin of her face. The loader darkens teeth and gums toward the throat and paints the glassy edge of the upper front teeth, so there is little of both in here"""
    from scipy.spatial import cKDTree
    import teeth
    D, A = load('teeth'), load('head'); full = dict(np.load(os.path.join(CACHE, 'head_full.npz')).items()); f, uv = D['f'], D['uv']; v, n = back(D['v']).astype(F32), unspin(D['n']).astype(F32); K = Paint(v, f, uv, n, S); p = K.p; k = D['mk'].tolist().index('jaw'); rgb = lambda *c: np.array(c, F32); mix3 = lambda q, c, w: q + (c - q) * w[:, None]
    pose = lambda q: back(q['v'] + q['md'][k] * .6).astype(F32); a, b = pose(A), pose(D); ao = np.clip(K.of(occlusion([(a, A['f']), (b, f)], b, normals(b, f), 160, .030)), 0, 1); what = np.round(K.of(full['what'])); n1, n2 = noise(p, .006, 1, 3), noise(p, .0016, 2, 2)
    deep = np.maximum(.103 - K.x, 0); dark = np.exp(-deep / .034); col, ro, h = np.zeros((len(p), 3), F32), np.full(len(p), .4, F32), np.zeros(len(p), F32); T = teeth.crowns(); q = [t['v'][t['high'] < teeth.gum_line(t['kind'], t['across'])] for t in T]; near, own = cKDTree(np.concatenate(q)), np.repeat(np.arange(len(T)), [len(x) for x in q])
    def flesh(m, d):
        """gums at the places m, d metres from the teeth: a pale firm band with the dimples of an orange, beyond it red and wet with fine vessels. Returns colour, height"""
        q, a, b = p[m], n1[m], n2[m]; band = smooth(.0070, .0036, d + a * .0008); pit = smooth(.40, .10, cells(q, .00075, 9)[:, 0]) * band * smooth(.0008, .002, d); vein = smooth(.93, .995, 1 - np.abs(noise(q * rgb(1, .40, 1), .0042, 21, 2)) * 2.0) * smooth(.0060, .0095, d + a * .001)
        e = mix3(rgb(.56, .190, .185) * np.ones((len(q), 1), F32), rgb(.68, .345, .335), band) * (1 + .11 * a + .06 * b)[:, None] * (1 - vein[:, None] * rgb(.10, .30, .28)) * (1 - (pit * .06)[:, None]); e = mix3(e, rgb(.62, .24, .225), smooth(.0011, .0001, d) * .25); return e, b * .00003 + a * .00008 - pit * .000045 + vein * .00004
    # teeth. s: -1 to 1 across a tooth, t: 0 at its edge, 1 at the gum. Every one has a tone of its own, the canines are the yellowest. Cooler than ivory: the lamps of the hall, lips and gums make them warm
    m = what == 0; j = np.round(K.of(full['num'])[m]).astype(int); s, t = K.of(full['across'])[m], K.of(full['high'])[m]; kind, up, tall = full['kind'][j], full['up'][j], full['tall'][j] / 1000; rng = np.random.default_rng(8); front = (kind < 2) * 1.; y = p[m]
    e = np.array([(.92, .925, .945), (.90, .885, .860), (.87, .895, .925)], F32)[kind] * (1 + .030 * rng.normal(0, 1, len(T)))[j][:, None] * (1 + rng.normal(0, .010, (len(T), 3)))[j] * (1 + .03 * n1[m] + .025 * n2[m])[:, None]
    e = e * (1 - smooth(.42, 1.0, t)[:, None] * rgb(.05, .11, .21)) * (1 - (smooth(.60, 1.0, np.abs(s)) * .15)[:, None])        # the root shines yellow through the neck, the sides let light through
    glass = smooth(.30, .04, t) * (kind == 0) * (1 - .5 * (.5 + .5 * np.cos(s * 9.4 + rng.uniform(-.5, .5, len(T))[j]))) * np.where(up, .15, .55); e = mix3(e, rgb(.50, .54, .57), glass); e = mix3(e, rgb(.88, .87, .83), smooth(.040, .012, t) * front * .5)        # the edge of a front tooth is glass over dark, with a pale line at the very end
    crack = np.abs(((s * 2.1 + rng.random(len(T))[j] * 7 + n1[m] * .10) % 1) - .5); e *= (1 - .09 * smooth(.030, .006, crack) * smooth(.95, .5, t) * front)[:, None]
    dent = np.zeros(len(y))
    for i in range(len(T)): w = j == i; dent[w] = teeth.grooves(T[i], y[w])
    e *= 1 - dent[:, None] * rgb(.34, .46, .58); far, ii = near.query(y, 40); far = np.where((own[ii] == j[:, None]) | (full['up'][own[ii]] != up[:, None]), 9, far).min(1); touch = np.exp(-(far / .0008) ** 2); e *= 1 - touch[:, None] * rgb(.40, .48, .52)        # brown in the grooves, shadow where two teeth meet
    line = teeth.gum_line(kind, s) + n1[m] * .008; over = (t - line) * tall; e *= 1 - np.exp(-(np.minimum(over, 0) / .00030) ** 2)[:, None] * rgb(.24, .42, .46); e2, h2 = flesh(m, np.maximum(over, 0) * .85); e2 = e2 * (.84 + .16 * np.clip(ao[m] * 1.6, 0, 1))[:, None] * (1 - smooth(.008, .026, deep[m])[:, None] * rgb(.18, .42, .46)); g = smooth(-.00010, .00010, over)
    e *= 1 - smooth(.006, .026, deep[m])[:, None] * rgb(.02, .13, .27)          # what light reaches the back teeth comes from gums and cheeks
    e *= ((.45 + .55 * np.exp(-np.maximum(deep[m] - .008, 0) / .022)) * np.clip(ao[m] * 2.4 + .25, 0, 1) ** (.20 + .40 * smooth(.010, .028, deep[m])))[:, None]; col[m] = e * (1 - g[:, None]) + e2 * g[:, None]
    ro[m] = (.24 + .36 * np.clip(deep[m] / .026, 0, 1) + .10 * dent) * (1 - g) + .32 * g; h[m] = ((np.cos(s * 9.4) * .000028 * smooth(.95, .65, t) * smooth(1., .6, np.abs(s)) + n1[m] * .000020) * front + n2[m] * .000010 - dent * .00020) * (1 - g) + (h2 + .00024 * smooth(-.00005, .00040, over)) * g        # the flesh stands on the tooth like a small rounded step
    m = what == 1; e, z = flesh(m, near.query(p[m])[0]); col[m] = e * (dark[m] ** .5 * (.84 + .16 * np.clip(ao[m] * 1.6, 0, 1)))[:, None] * (1 - smooth(.008, .026, deep[m])[:, None] * rgb(.18, .42, .46)); ro[m] = .30 + .26 * smooth(.006, .022, deep[m]); h[m] = z + .00024
    # the rest is wet skin. Colour, shade and roughness of the lips where it begins come from the picture of her face
    m = what >= 2; at = np.isin(full['src'], self_border(full['v'])); take = lambda name: (lambda q: q[(A['uv'][at, 1] * q.shape[0]).astype(int).clip(0, q.shape[0] - 1), (A['uv'][at, 0] * q.shape[1]).astype(int).clip(0, q.shape[1] - 1), :3])(read(os.path.join(TEX, name)).astype(F32)); lips = take('skin_head_orm.png')
    col[m], ro[m], h[m], inner = wet_skin(K, m, what, [(a, A['f']), (b, f)], (b, normals(b, f)), (back(A['v'][at]).astype(F32), linear(take('skin_head_color.png')), lips[:, 0], lips[:, 1]))
    nm = normal_map(v, f, uv, n, bump(K.P2, K.N2, K.full(h), K.mask), K.mask); ao = (.25 + .75 * np.clip(ao * 1.7, 0, 1)) * (.22 + .78 * dark ** .8); ao = np.where(what == 0, np.maximum(ao, 1 - .40 * np.clip(deep / .045, 0, 1)), np.maximum(ao, .92 - .55 * np.clip(deep / .040, 0, 1))); ao[m] = inner; write('teeth_color.png', bleed(K.full(srgb(np.clip(col + .0012, 0, 1))), K.mask)); write('teeth_normal.png', nm); write('teeth_orm.png', half(bleed(K.full(np.stack([ao, ro, 0 * ro], 1)), K.mask))); write('teeth_mask.png', half(np.stack([0 * K.mask + .4, 0 * K.mask + 1., 0. * K.mask], -1).astype(F32)))

if __name__ == '__main__':
    S = int(sys.argv[sys.argv.index('--size') + 1]) if '--size' in sys.argv else 4096
    if '--eyes' not in sys.argv and '--mouth' not in sys.argv: head(S)
    if '--skin' not in sys.argv and '--mouth' not in sys.argv: eye_pictures()
    if '--skin' not in sys.argv: teeth_pictures()
