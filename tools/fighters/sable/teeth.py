"""her teeth: twenty-eight crowns, built one by one, without roots and wisdom teeth, which nobody ever sees. Place, direction and width come from the scan, whose own crowns are square
blocks. The shapes follow the anatomy: a biting edge with a sharp inner and a round outer corner, faces that curve both ways, necks that narrow, cusps with grooves between them"""
from scipy.interpolate import PchipInterpolator
from common import *

unit = lambda x: x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-20)
# From the middle of the mouth outwards, millimetres and degrees, her right side; the left one is its mirror. Middle of the outer face (forward, sideways), height of the edge, where the
# face looks (0 is straight ahead), width, height from the edge to the gum, thickness, kind
UPPER = ((117.50, 4.45, 1554.2, 10.5, 8.70, 10.3, 6.6, 'incisor'), (113.65, 12.35, 1555.0, 32., 7.20, 8.9, 6.0, 'incisor'), (108.60, 18.65, 1555.0, 49., 7.95, 10.2, 7.6, 'canine'),
         (100.10, 23.10, 1556.0, 77., 7.10, 8.6, 8.8, 'two'), (93.70, 25.20, 1556.4, 80., 6.70, 8.0, 8.8, 'two'), (86.60, 27.30, 1556.8, 80., 9.90, 7.4, 10.4, 'four'), (77.40, 29.10, 1557.8, 84., 9.10, 7.0, 10.0, 'four'))
LOWER = ((115.50, 3.70, 1555.3, 11., 7.00, 9.0, 5.6, 'low'), (112.40, 10.65, 1555.9, 38., 7.10, 9.0, 5.8, 'low'), (107.00, 16.40, 1556.6, 56., 7.60, 10.2, 7.0, 'lowcanine'),
         (99.80, 20.90, 1556.9, 73., 7.10, 8.6, 7.4, 'lowtwo'), (93.60, 23.50, 1557.0, 77., 6.80, 8.0, 7.8, 'lowtwo'), (86.00, 26.30, 1558.2, 80., 9.60, 7.2, 9.4, 'lowfour'), (77.20, 27.40, 1559.2, 84., 9.00, 6.8, 9.0, 'lowfour'))
MIDDLE = -.45                                                                         # her arch sits that much to her left
SEAT, BACK = (-2.2, 1.2), .8                                                          # In the scan a relaxed upper lip hides the whole upper row, and the lower lip the lower one whatever she does. On people of her age two or three millimetres of the upper teeth show: both rows move this much, and a little back from the lips
H9 = (0, .15, .3, .5, .7, .85, 1., 1.15, 1.4)                                         # heights: 0 the edge, 1 the gum
WIDE = dict(incisor=(.95, .985, 1, .97, .90, .83, .76, .71, .67), canine=(.93, .97, 1, .975, .90, .83, .77, .72, .68), low=(.99, 1, .975, .91, .82, .75, .69, .65, .60), lowcanine=(.94, .99, 1, .95, .87, .80, .73, .68, .63))
FACE = dict(incisor=(-.70, -.38, -.14, 0, -.10, -.20, -.32, -.46, -.90), canine=(-1.7, -.95, -.38, 0, 0, -.10, -.32, -.75, -1.9), low=(0, .08, .06, -.25, -.70, -1.1, -1.6, -2.2, -3.2), lowcanine=(-.8, -.25, 0, 0, -.18, -.40, -.70, -1.1, -1.9))        # how far the middle of the face stands forward
SAG = dict(incisor=(1.9, 2.6), canine=(2.9, 2.0), low=(1.5, 2.6), lowcanine=(2.7, 2.0))      # how far its sides fall back, and how square it is
CUSPS = dict(two=((0, .24, 0), (.03, .76, .8)), four=((-.24, .22, 0), (.23, .22, .3), (-.20, .74, .2), (.25, .77, .9)), lowtwo=((0, .30, 0), (0, .78, 1.1)), lowfour=((-.30, .24, .2), (.04, .21, .1), (.34, .30, .7), (-.24, .77, 0), (.20, .77, .1)))
SIDE = (.80, .90, .97, 1, .97, .92, .86, .82, .78)                                    # width of a back tooth over its height


def edge(kind, p, w):
    """height of the biting edge in millimetres. p: -1 at the side toward the middle of the mouth, 1 at the outer side"""
    corner = lambda d, r: r - np.sqrt(np.maximum(r * r - np.maximum(r - d, 0) ** 2, 0)); a, b = (1 + p) * w * .475, (1 - p) * w * .475
    if kind == 'incisor': r1, r2, rise = (.9, 2.0, .30) if w > 8 else (1.3, 2.5, .45); return corner(a, r1) + corner(b, r2) + rise * ((p + 1) / 2) ** 2
    if kind == 'low': return corner(a, .7) + corner(b, 1.0) + .12 * p * p
    s1, s2 = (1.5, 2.4) if kind == 'canine' else (1.3, 2.3); t = np.where(p < -.05, (p + .05) / .95, (p + .05) / 1.05); return np.where(p < -.05, s1, s2) * (np.sqrt(t * t + .02) - .1414) / .8686 + corner(a, .8) + corner(b, 1.3)


def outside(kind, w, tall, p, c, y):
    """how far forward the outer side of a tooth with an edge stands, millimetres: curved from edge to gum, falling back to both sides, round where the edge begins. p: across, c: 1 in its middle to 0 at its sides, y: millimetres up from the lowest place of the edge. Also gives how far it has come round the edge, 0 to 1"""
    r = np.sqrt(1 - (1 - np.clip((y - edge(kind, p.clip(-1, 1), w)) / .75, 0, 1)) ** 2); return PchipInterpolator(H9, FACE[kind])((y / tall).clip(0, 1.4)) - SAG[kind][0] * (1 - c) * (.55 + .45 * smooth(.0, .5, y / tall)) - .55 * (1 - r), r


def front_tooth(kind, w, tall, thick, na=17, nb=8, ny=15):
    """a tooth with an edge. Returns places (out to the side, up from the edge, forward), across -1..1, height 0..1.4, tile places, faces"""
    wide, n = PchipInterpolator(H9, WIDE[kind]), SAG[kind][1]
    a = np.linspace(-90, 90, na); b = np.linspace(90, 270, nb); sn = lambda t: np.sign(np.sin(np.radians(t))) * np.abs(np.sin(np.radians(t))) ** (2 / n); cs = lambda t: np.abs(np.cos(np.radians(t))) ** (2 / n)
    q = np.array([0, .10, .28, .55, 1.0, 1.8, 2.8, 4.0, 5.2, 6.4, 7.6, 8.8, 10.0, 11.4, 13.4])[:ny] / 13.4 * tall * 1.32; P, S, Y, U = [], [], [], []
    for t, back, u0, u1 in ((a, False, .02, .70), (b, True, .70, .98)):
        p, lean = np.meshgrid(sn(t), q); c = np.meshgrid(cs(t), q)[0]; e = edge(kind, p, w); y = e + lean * (1 - e / (tall * 1.32)); h = y / tall; z, r = outside(kind, w, tall, p, c, y)
        if back: z -= thick * np.interp(h, (0, .1, .2, .35, .6, .85, 1.4), (.16, .28, .38, .55, .82, 1, 1)) * r * (1 - np.abs(p) ** 3) ** (1 / 3)
        P.append(np.stack([p * w / 2 * wide(h.clip(0, 1.4)), y, z], -1)); S.append(p); Y.append(h); U.append(np.stack(np.meshgrid(np.linspace(u0, u1, len(t)), .02 + .96 * np.sqrt(q / q[-1])), -1))
    P, S, Y, U = (np.concatenate(x, 1) for x in (P, S, Y, U)); f = grid_faces(ny, na + nb); col = f % (na + nb); keep = ~((col == na - 1).any(1) & (col == na).any(1)); return P.reshape(-1, 3), S.reshape(-1), Y.reshape(-1), U.reshape(-1, 2), f[keep]


def back_tooth(kind, w, tall, thick, na=28):
    """a tooth with cusps: walls around, on top hills with grooves between them"""
    hills = [(x * w, -z * thick, y) for x, z, y in CUSPS[kind]]; side = PchipInterpolator(H9, SIDE); n = 2.4 if 'two' in kind else 3.0; t = np.linspace(0, 360, na); sn, cs = np.sin(np.radians(t)), np.cos(np.radians(t)); X, Z = (np.sign(k) * np.abs(k) ** (2 / n) for k in (sn, cs)); X, Z = X * w / 2, (Z - 1) * thick / 2
    top = lambda x, z: -np.log(sum(np.exp(-2.6 * (y + .66 * (np.sqrt((x - a) ** 2 + (z - b) ** 2 + .30) - .55))) for a, b, y in hills)) / 2.6; mid = -thick / 2; s = np.full(na, .85)
    for _ in range(12): s = side((top(X * s, mid + (Z - mid) * s) / tall).clip(0, 1.4))
    rim = top(X * s, mid + (Z - mid) * s); q = np.array([0, .035, .09, .17, .28, .42, .57, .72, .86, 1.])[:, None]; y = rim + q * (tall * 1.32 - rim); k = side((y / tall).clip(0, 1.4)); k = np.where(q < .03, s, k); wall = np.stack([X * k, y, mid + (Z - mid) * k], -1)
    ring = np.array([1, .86, .68, .48, .26, .0])[:, None]; x, z = X * s * ring, mid + (Z - mid) * s * ring; y2 = top(x, z); y2[0] = rim; lid = np.stack([x, y2, z], -1)
    U1 = np.stack(np.meshgrid(np.linspace(.02, .98, na), .02 + .52 * q[:, 0]), -1); U2 = np.stack([.5 + x / w * .94, .78 + (z - mid) / thick * .40], -1); f1, f2 = grid_faces(len(q), na), grid_faces(len(ring), na)[:, ::-1] + wall.shape[0] * na
    P = np.concatenate([wall.reshape(-1, 3), lid.reshape(-1, 3)]); return P, np.concatenate([np.tile(np.where(cs > 0, X / (w / 2), np.sign(X + 1e-9)), len(q)), np.zeros(x.size)]), P[:, 1] / tall, np.concatenate([U1.reshape(-1, 2), U2.reshape(-1, 2)]), np.concatenate([f1, f2])


def crowns(seed=4):
    """all teeth in the workshop's space. Returns a list of dicts: v places, f faces, n directions, uv in the picture of the mouth, up (upper row), kind (0 edge, 1 canine, 2 with cusps), across, high, and the frame of the tooth"""
    rng, out, tiles = np.random.default_rng(seed), [], [0, 0]
    for up, row in ((True, UPPER), (False, LOWER)):
        for k, (x, z, y, turn, w, tall, thick, kind) in enumerate(row):
            for side in (1, -1):                                                      # 1 her right side
                P, across, high, uv, f = (front_tooth if kind in SAG else back_tooth)(kind, w, tall, thick)
                a = np.radians(turn + rng.normal(0, 1.3)); lean = np.radians(rng.normal(0, 1.2)); go, out_ = np.array([np.cos(a), 0, np.sin(a) * side]), np.array([-np.sin(a), 0, np.cos(a) * side]); rise = np.array([0, 1. if up else -1., 0]); at = np.array([x - BACK + rng.normal(0, .10), y + SEAT[0 if up else 1] + rng.normal(0, .10), z * side + MIDDLE])         # nobody's teeth stand like soldiers
                axis = rise * np.cos(lean) + out_ * np.sin(lean); v = at + P[:, :1] * out_ + P[:, 1:2] * axis + P[:, 2:] * go; f = f.copy(); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); f = f[np.linalg.norm(g, axis=1) > 1e-9]
                n = round_normals(v.astype(F32), f); g = (n * (v - v.mean(0)) * (1, 0, 1)).sum(1)
                if np.median(g) < 0: f, n = f[:, ::-1], -n
                sort = 0 if kind in ('incisor', 'low') else 1 if 'canine' in kind else 2; q = .75 * smooth(-.06, .10, high - gum_line(sort, across))[:, None] * (n @ go > 0)[:, None]; n = unit(n * (1 - q) + q * go)          # where a crown is painted as flesh it is lit like the flesh around it, not like a tooth
                b = int(kind not in SAG); i = tiles[b]; tiles[b] += 1; many = np.array([4, 4 if b else 3]); uv = ((np.array([i % 4, i // 4]) + .02 + uv * .96) / many * .496 + .002 + .5 * b).astype(F32)          # front teeth in the first quarter of the picture, back teeth in the last
                out.append(dict(v=(v / 1000).astype(F32), f=f.astype(np.int32), n=n.astype(F32), uv=uv, up=up, kind=sort, across=across.astype(F32), high=high.astype(F32), at=at / 1000, go=go, out=out_, axis=axis, w=w, tall=tall, thick=thick, name=kind))
    return out


def skin_of(t, q):
    """where places q stand to a tooth: across (-1..1 is on its face), height (0 the edge, 1 the gum), how far they stand in front of its face and in front of the middle of its face (metres), and the direction of the face there"""
    d = (q - t['at']) * 1000; x, y, z = d @ t['out'], d @ t['axis'], d @ t['go']; kind = t['name']
    def face(x, y):
        h = (y / t['tall']).clip(0, 1.4)
        if kind in SAG: n = SAG[kind][1]; p = x / (t['w'] / 2 * PchipInterpolator(H9, WIDE[kind])(h)); return p, h, outside(kind, t['w'], t['tall'], p, (1 - np.minimum(np.abs(p), 1) ** n) ** (1 / n), y)[0]
        k = PchipInterpolator(H9, SIDE)(h); n = 2.4 if 'two' in kind else 3.0; p = x / (t['w'] / 2 * k); return p, h, -t['thick'] / 2 * (1 - k * (1 - np.minimum(np.abs(p), 1) ** n) ** (1 / n))
    p, _, s = face(x, y); e = .05; dx, dy = (face(x + e, y)[2] - face(x - e, y)[2]) / (2 * e), (face(x, y + e)[2] - face(x, y - e)[2]) / (2 * e); return p, y / t['tall'], (z - s) / 1000, (z - face(0 * x, y)[2]) / 1000, unit(t['go'] - dx.clip(-3, 3)[:, None] * t['out'] - dy.clip(-3, 3)[:, None] * t['axis'])



def grooves(t, q):
    """0 to 1: how much places q lie in a groove of the chewing side of a back tooth"""
    if t['name'] not in CUSPS: return np.zeros(len(q))
    d = (q - t['at']) * 1000; x, z = d @ t['out'], d @ t['go']; y = np.sort([y + .66 * np.sqrt((x - a * t['w']) ** 2 + (z + b * t['thick']) ** 2 + .30) for a, b, y in CUSPS[t['name']]], 0); return np.exp(-((y[1] - y[0]) / .22) ** 2) * smooth(.62, .40, d @ t['axis'] / t['tall'])


def gum_line(kind, across):
    """height at which the flesh begins: an arc over every tooth, between two teeth it comes down in a point"""
    return 1 - np.array([.44, .38, .30])[kind] * np.abs(across).clip(0, 1) ** 2.3


if __name__ == '__main__':
    import sys
    T = crowns(); parts = [(t['v'] * (-1, 1, 1), t['f'][:, ::-1], (.62, .57, .48)) for t in T]; parts = [(np.stack([-p[0][:, 2], p[0][:, 1] + (0 if t['up'] else -.006), -p[0][:, 0]], 1).astype(F32), p[1], p[2]) for p, t in zip(parts, T)]
    print(len(T), 'teeth', sum(len(t['f']) for t in T), 'triangles'); view(parts, 'teeth.png', views=((0, 0), (40, 0), (0, 55), (0, -55)), size=(640, 480), zoom=.018, center=(0, 1.553, .105))
