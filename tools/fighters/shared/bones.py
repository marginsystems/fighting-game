"""The skeleton inside the fighters, for the look into the body. Fits real bones to our joints and writes public/fighters/shared/bones.glb.

Source: BodyParts3D, (c) The Database Center for Life Science, licensed under CC Attribution 4.0 International.
Licence:  https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html
Download: https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/ (partof_BP3D_4.0_obj_99.zip, and isa_BP3D_4.0_obj_99.zip for the teeth)

  node -e "import('./src/fighter/mako/skeleton.js').then(m => console.log(JSON.stringify(m.skeleton.bones)))" > joints.json
  python tools/fighters/shared/bones.py <folder with the unpacked .obj files> joints.json [out.glb]      (needs numpy, scipy and bpy)

Every place comes from the joints in joints.json. The skull rests on the spine at the `head` joint and is made for a head 0.235 m high.

One node per bone of our skeleton (and `jaw`, which turns around its own hinge), each mesh in the bone's own space: joint at the origin,
limbs along -y, spine and head along +y, feet along +x. COLOR_0: red = open to the light, green = how porous, blue = 1 on teeth, alpha = 1 bone, .5 cartilage.
"""
import glob, json, os, struct, sys
import numpy as np
from scipy.interpolate import PchipInterpolator

SRC, JOINTS = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/fighters/shared/bones.glb')
FILES = {os.path.basename(p)[:-4]: p for p in glob.glob(os.path.join(SRC, '**/*.obj'), recursive=True)}
v3 = lambda *a: np.array(a, float)
unit = lambda a: np.asarray(a, float) / np.linalg.norm(a)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))


def load(n):
    """A bone of the source in our axes: x front, y up, z the figure's right. Metres."""
    V, F = [], []
    for l in open(FILES[f'FJ{n}']):
        if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('f '):
            q = [int(x.split('/')[0]) - 1 for x in l.split()[1:]]
            F += [[q[0], q[i], q[i + 1]] for i in range(1, len(q) - 1)]
    V = np.array(V) / 1000
    return np.stack([-V[:, 1], V[:, 2], -V[:, 0]], 1), np.array(F)


# ---------------------------------------------------------------- our joints
J = {}
for b in json.load(open(JOINTS)): J[b['name']] = v3(*b['at']) + (J[b['parent']] if b['parent'] else 0)
AT = {b['name']: v3(*b['at']) for b in json.load(open(JOINTS))}
THUMB = next(np.array(b['rest'], float).reshape(3, 3) for b in json.load(open(JOINTS)) if b['name'] == 'thumb1R')


# ---------------------------------------------------------------- ways to carry a bone over
def frame(down, side, axis='z'):
    """Columns x, y, z of a limb that hangs along `down`; `side` gives the direction of its local z (or x)."""
    y = -unit(down); s = unit(side - y * (np.asarray(side) @ y))
    return np.stack([np.cross(y, s), y, s], 1) if axis == 'z' else np.stack([s, y, np.cross(s, y)], 1)

def limb(V, A, B, side, L, s, axis='z', twist=0., ends=(.2, .8)):
    """Joint A goes to the origin, joint B to (0, -L, 0). The ends keep their shape, only the shaft is made longer. twist: degrees at the far end."""
    p = (V - A) @ frame(B - A, side, axis) * s
    l = np.linalg.norm(B - A) * (s if np.isscalar(s) else s[1]); u = -p[:, 1] / l
    p[:, 1] -= (L - l) * smooth(*ends, u)
    if twist: a = np.radians(twist) * smooth(.1, .9, u); c, n = np.cos(a), np.sin(a); p[:, 0], p[:, 2] = p[:, 0] * c + p[:, 2] * n, -p[:, 0] * n + p[:, 2] * c
    return p

def spin(V, P, Q, deg):
    """Turn around the line from P to Q."""
    k = unit(Q - P); a = np.radians(deg); d = V - P
    return P + d * np.cos(a) + np.cross(k, d) * np.sin(a) + np.outer(d @ k, k) * (1 - np.cos(a))


# ---------------------------------------------------------------- places in the source (right side)
S, E, W = v3(.0760, 1.3147, .1630), v3(.0690, 1.0440, .2075), v3(.1165, .8085, .2560)      # shoulder, elbow, wrist
HIP, KNEE, ANKLE = v3(.0788, .8115, .0870), v3(.0705, .3912, .0729), v3(.0735, -.0145, .0715)
KNEE_AXIS = v3(.0727, .3931, .0967) - v3(.0682, .3894, .0491)
SEAT, SIZE = v3(.0670, 1.4835, 0), 1.02      # where the skull rests on the spine; 219 mm from chin to top
HINGE = v3(.0950, 1.5000, 0)      # of the jaw
pchip = lambda *t: PchipInterpolator([x[0] for x in t], [x[1] for x in t])

# the trunk. SPINE: the middle of the vertebrae in the source by height. LINE and HEIGHT carry it over so that the discs meet our joints
SPINE = pchip((.70, .060), (.910, .0725), (.943, .0835), (.972, .094), (1.007, .097), (1.041, .0935), (1.0705, .0855), (1.1, .077), (1.1275, .069), (1.155, .062), (1.182, .056), (1.207, .051), (1.233, .0485), (1.2595, .0495), (1.2845, .0525), (1.307, .059), (1.3285, .0665), (1.3485, .074), (1.366, .079), (1.382, .082), (1.414, .0825), (1.446, .078), (1.480, .070), (1.51, .069))
# DEEP: how much bigger our joints are than the source from hip to neck; every bone is made thicker by it
DEEP, MEET = 1.10, [(.924, 'waist'), (1.0705, 'chest'), (1.366, 'neck')]
LINE = lambda y: DEEP * SPINE(y) + np.interp(y, [m[0] for m in MEET], [J[m[1]][0] - DEEP * SPINE(m[0]) for m in MEET])
HEIGHT = pchip((.70, J['waist'][1] - .221), (.910, J['waist'][1] - .014), (1.0705, J['chest'][1]), (1.366, J['neck'][1] + .002), (1.42, J['neck'][1] + .065))
def trunk(p): y = p[:, 1]; return np.stack([LINE(y) + DEEP * (p[:, 0] - SPINE(y)), HEIGHT(y), DEEP * p[:, 2]], 1)
# the pelvis stays stiff: sockets where our thighs begin, tipped forward until the sacrum meets the last disc
WIDE = pchip((0, 0), (.012, .0125), (.03, .0340), (.0870, .1100), (.145, .1700), (.2, .227))
GAP = min(np.abs(load(n)[0][:, 2]).min() for n in (3152, 3288)); HIPS = pchip((0, -.0020), (GAP, .0010), (.016, .0120), (.03, .0330), (.0870, .1100), (.145, .1700), (.2, .227))
GROW = v3(1.06, 1.10, 1); TOP_ = (v3(SPINE(.905), .905, 0) - HIP) * GROW
TILT = min(np.radians(np.arange(0, 25, .1)), key=lambda a: abs(J['thighR'][0] + TOP_[0] * np.cos(a) + TOP_[1] * np.sin(a) - LINE(.905)))
def pelvis(p, wide=WIDE):
    d = (p - HIP) * GROW; c, n = np.cos(TILT), np.sin(TILT); return np.stack([J['thighR'][0] + d[:, 0] * c + d[:, 1] * n, J['thighR'][1] - d[:, 0] * n + d[:, 1] * c, np.sign(p[:, 2]) * wide(np.abs(p[:, 2]))], 1)

# the skull rests on our head joint, the neck is carried along a curve from the first rib up to it
skull = lambda p: (p - SEAT) * SIZE + J['head']
def neck(p):
    y0, y1 = 1.366, 1.480; u = (p[:, 1] - y0) / (y1 - y0); c = np.clip(u, -.12, 1.12)
    P0, P3 = v3(LINE(y0), HEIGHT(y0), 0), skull(v3(.0690, y1 + .001, 0)[None])[0]; l = np.linalg.norm(P3 - P0) / 3; P1, P2 = P0 + v3(.423, .906, 0) * l, P3 - v3(.204, .979, 0) * l
    q = lambda t: ((1 - t) ** 3)[:, None] * P0 + (3 * (1 - t) ** 2 * t)[:, None] * P1 + (3 * (1 - t) * t * t)[:, None] * P2 + (t ** 3)[:, None] * P3
    d = q(c + .01) - q(c - .01); slope = np.arctan2(d[:, 0], d[:, 1]) - np.arctan2(SPINE(p[:, 1] + .004) - SPINE(p[:, 1] - .004), .008)
    long = np.linalg.norm(P3 - P0) / (y1 - y0); g = DEEP + (SIZE - DEEP) * np.clip(u, 0, 1); off = np.stack([(p[:, 0] - SPINE(p[:, 1])) * g, (u - c) * (y1 - y0) * long], 1); cs, sn = np.cos(slope), np.sin(slope); o = q(c)
    o[:, 0] += off[:, 0] * cs + off[:, 1] * sn; o[:, 1] += -off[:, 0] * sn + off[:, 1] * cs; return np.stack([o[:, 0], o[:, 1], g * p[:, 2]], 1)


# ---------------------------------------------------------------- the list: our bone -> [(source, how to carry it, triangles, kind)]
P = {}
def put(bone, n, f, tris, kind='bone', mirror=False):
    P.setdefault(bone, []).append((n, f, tris, kind, mirror))

at = lambda bone, f: (lambda p: f(p) - J[bone])

# skull and jaw. Crowns: how far a tooth stands out of the bone (mm)
LOW = dict(zip((1258, 1259, 1260, 1255, 1257, 1254, 1256), (8.6, 9.0, 10.5, 8.4, 8.0, 7.4, 7.0))); LOW |= dict(zip((1272, 1273, 1274, 1269, 1271, 1268, 1270), list(LOW.values())))
TOP = dict(zip((1265, 1266, 1267, 1262, 1264, 1261, 1263), (10.4, 9.4, 10.2, 8.6, 8.2, 7.6, 7.2))); TOP |= dict(zip((1279, 1280, 1281, 1277, 1278, 1276, 1275), list(TOP.values())))
J['jaw'] = skull(HINGE[None])[0]
for n, t in ((3200, 1500), (3274, 1000), (3380, 1000), (3309, 1050), (3281, 820), (3386, 820)): put('head', n, at('head', skull), t, 'vault')
for n, t in ((3394, 560), (3199, 200), (3395, 90), (3263, 80), (3369, 80), (3265, 50), (3371, 50), (3273, 80), (3379, 80), (3272, 80), (3378, 80), (3287, 430), (3392, 430)): put('head', n, at('head', skull), t, 'face')
put('head', ('sockets', 3269, [n for n in TOP if n < 1270], 1), at('head', skull), 1350, 'face'); put('head', ('sockets', 3375, [n for n in TOP if n > 1270], 1), at('head', skull), 1350, 'face')
for n in TOP: put('head', n, at('head', skull), 86, 'tooth')
put('jaw', ('sockets', 3289, list(LOW), -1), at('jaw', skull), 2350, 'face')
for n in LOW: put('jaw', n, at('jaw', skull), 86, 'tooth')

# neck, trunk, pelvis
for n, t in ((3176, 460), (3177, 520), (3161, 460), (3164, 460), (3167, 460), (3170, 460), (3172, 480), (3202, 50), (3213, 50), (3218, 50), (3219, 50), (3220, 50)):
    put('neck', n, at('neck', neck), t, 'spine' if t > 50 else 'disc')
put('neck', 3201, at('neck', neck), 100, 'small')
for n in (3158, 3160, 3163, 3166, 3169, 3171, 3173, 3174, 3175, 3154, 3155, 3156): put('chest', n, at('chest', trunk), 290, 'spine')
for n in (3221, 3222, 3223, 3224, 3203, 3204, 3205, 3206, 3207, 3208, 3209, 3210): put('chest', n, at('chest', trunk), 44, 'disc')
for right, left, t in ((3334, 3228, 200), (3336, 3229, 240), (3338, 3230, 260), (3340, 3231, 270), (3342, 3232, 280), (3344, 3233, 280), (3346, 3234, 280), (3347, 3235, 260), (3348, 3236, 250), (3330, 3225, 230), (3331, 3226, 180), (3332, 3227, 120)):
    for n in (right, left): put('chest', n, at('chest', trunk), t, 'rib')
for n, t in ((3333, 70), (3335, 70), (3337, 70), (3339, 80), (3341, 96), (3343, 110), (3345, 180), (3239, 70), (3242, 70), (3245, 70), (3248, 80), (3251, 96), (3254, 110), (3255, 180)): put('chest', n, at('chest', trunk), t, 'cartilage')
for n, t in ((3290, 260), (3178, 320), (3153, 80)): put('chest', n, at('chest', trunk), t, 'flat')
for n in (3157, 3159, 3162, 3165, 3168): put('waist', n, at('waist', trunk), 400, 'spine')
for n in (3211, 3212, 3214, 3215, 3216): put('waist', n, at('waist', trunk), 56, 'disc')
put('root', 3217, at('root', trunk), 56, 'disc'); put('root', 3393, at('root', pelvis), 860, 'flat')
for n in (3152, 3288): put('root', n, at('root', lambda p: pelvis(p, HIPS)), 1050, 'flat')

# shoulders: the blades sit further out and a little further round the ribs than in the source
def blade(p):
    d = (p - S) * DEEP; a = np.radians(7); return np.stack([d[:, 0] * np.cos(a) - d[:, 2] * np.sin(a), d[:, 1], d[:, 0] * np.sin(a) + d[:, 2] * np.cos(a)], 1) + J['armR']
def collar(p):
    A, B = v3(.1340, 1.3215, .0170), v3(.0655, 1.3495, .1370); A2, B2 = trunk(A[None])[0], blade(B[None])[0]
    q = limb(p, A, B, v3(0, 1, 0), np.linalg.norm(B2 - A2), 1.15); return q @ frame(B2 - A2, v3(0, 1, 0)).T + A2
for mirror in (False, True):
    put('chest', 3384, at('chest', blade), 640, 'flat', mirror); put('chest', 3362, at('chest', collar), 280, 'long', mirror)

# arm. In the source the palm looks forward; ours looks at the thigh, so the radius is turned around the ulna
ELBOW_AXIS = v3(.0640, 1.0480, .2390) - v3(.0660, 1.0500, .1780)
L = lambda a, b: np.linalg.norm(AT[b])
put('armR', 3368, lambda p: limb(p, S, E, ELBOW_AXIS, L('armR', 'foreR'), DEEP), 720, 'long')
RADIAL, ULNAR, TURN = v3(.0738, 1.0290, .2308), v3(.1135, .8160, .2380), 82
W2 = spin(W[None], RADIAL, ULNAR, -TURN)[0] if spin(W[None], RADIAL, ULNAR, -TURN)[0][0] > W[0] else spin(W[None], RADIAL, ULNAR, TURN)[0]
SGN = -1 if spin(W[None], RADIAL, ULNAR, -TURN)[0][0] > W[0] else 1
def fore(p): q = limb(p, E, W2, ELBOW_AXIS, L('foreR', 'handR'), DEEP); q[:, 1] += .0052 * (1 - smooth(0, .4, -q[:, 1] / L('foreR', 'handR'))); return q      # close to the upper arm
put('foreR', 3391, fore, 540, 'long')
put('foreR', 3349, lambda p: fore(spin(p, RADIAL, ULNAR, SGN * TURN)), 540, 'long')

# hand: joints of the source, from the wrist out
KN = {2: v3(.1383, .7222, .2863), 3: v3(.1380, .7232, .2655), 4: v3(.1375, .7272, .2473), 5: v3(.1415, .7345, .2305)}                  # knuckles
MID = {2: v3(.1545, .6882, .2991), 3: v3(.1615, .6862, .2725), 4: v3(.1600, .6920, .2481), 5: v3(.1573, .7048, .2260)}
END = {2: v3(.1713, .6733, .3056), 3: v3(.1798, .6640, .2758), 4: v3(.1796, .6718, .2496), 5: v3(.1703, .6883, .2228)}
TIP = {2: v3(.1870, .6622, .3090), 3: v3(.1955, .6535, .2776), 4: v3(.1945, .6648, .2508), 5: v3(.1822, .6765, .2212)}
THUMBSIDE = KN[2] - KN[5]; HAND = frame(KN[3] - W, THUMBSIDE, 'x'); HS = 1.22; HP = v3(1.22, 1.36, 1.22)
CMC = v3(.1290, .7935, .2755)
def palm(p, k=0.):
    """k: how much of the way to our thumb joint a bone goes along."""
    o = (p - W) @ HAND * HP; return o + k * (AT['thumb1R'] - (CMC - W) @ HAND * HP)
NAME = {2: 'index', 3: 'middle', 4: 'ring', 5: 'pinky'}
for n, k in ((3383, .36), (3374, .10), (3390, 0), (3388, .80), (3389, .50), (3361, .22), (3367, .06)): put('handR', n, lambda p, k=k: palm(p, k), 100, 'small')
put('handR', 3382, palm, 50, 'small')
def meta(k, base, w):
    a2, b2 = palm(base[None], w)[0], AT[NAME[k] + '1R']
    def f(p): q = limb(p, base, KN[k], THUMBSIDE, np.linalg.norm(b2 - a2), HS, 'x'); return q @ frame(b2 - a2, v3(1, 0, 0), 'x').T + a2
    return f
for k, n, base, w in ((2, 3352, v3(.1246, .7850, .2690), .44), (3, 3354, v3(.1191, .7840, .2585), .22), (4, 3356, v3(.1212, .7830, .2492), .08), (5, 3358, v3(.1255, .7855, .2400), .04)): put('handR', n, meta(k, base, w), 150, 'long')
PH = {2: (3322, 3303, 3193), 3: (3325, 3306, 3196), 4: (3326, 3292, 3197), 5: (3323, 3304, 3194)}
def phal(A, B, l, s, side=THUMBSIDE): return lambda p: limb(p, A, B, side, l, s, 'x')
for k in PH:
    a, b, c = PH[k]; n = NAME[k]; l1, l2 = L('', n + '2R'), L('', n + '3R')
    put(n + '1R', a, phal(KN[k], MID[k], l1, 1.18), 140, 'long'); put(n + '2R', b, phal(MID[k], END[k], l2, 1.18), 110, 'long')
    put(n + '3R', c, phal(END[k], TIP[k], np.linalg.norm(TIP[k] - END[k]) * 1.2, 1.18), 90, 'long')
T0, T1, T2, T3 = CMC, v3(.1490, .7650, .3042), v3(.1612, .7394, .3146), v3(.1722, .7195, .3230)
BEND = -np.cross(T1 - T0, T2 - T1)
put('thumb1R', 3350, phal(T0, T1, L('', 'thumb2R'), 1.20, BEND), 160, 'long'); put('thumb2R', 3327, phal(T1, T2, L('', 'thumb3R'), 1.18, BEND), 140, 'long')
put('thumb3R', 3198, phal(T2, T3, np.linalg.norm(T3 - T2) * 1.25, 1.18, BEND), 110, 'long')

# leg. The source stands with its feet turned out; ours point straight ahead, so the shin is turned back along its length
put('thighR', 3365, lambda p: limb(p, HIP, KNEE, KNEE_AXIS, L('thighR', 'shinR'), DEEP), 840, 'long')
BALL = v3(.1825, -.0600, .1125); OUT_TURN = np.degrees(np.arctan2(BALL[2] - ANKLE[2], BALL[0] - ANKLE[0])); KNEE_TURN = np.degrees(np.arctan2(-KNEE_AXIS[0], KNEE_AXIS[2]))
shin = lambda p: limb(p, KNEE, ANKLE, KNEE_AXIS, L('shinR', 'footR'), DEEP, twist=OUT_TURN - KNEE_TURN)
put('shinR', 3387, shin, 760, 'long'); put('shinR', 3366, shin, 400, 'long')
put('shinR', 3381, lambda p: limb(p, KNEE, ANKLE, KNEE_AXIS, L('shinR', 'footR'), DEEP) + v3(.001, .008, 0), 180, 'small')
def foot(p):
    a = np.radians(OUT_TURN); d = p - ANKLE; q = np.stack([(d[:, 0] * np.cos(a) + d[:, 2] * np.sin(a)), d[:, 1], -d[:, 0] * np.sin(a) + d[:, 2] * np.cos(a)], 1)
    far = np.hypot(BALL[0] - ANKLE[0], BALL[2] - ANKLE[2]); t = AT['toeR']; q = q * np.stack([np.where(q[:, 0] > 0, t[0] / far, DEEP), np.full(len(q), 1.32), np.full(len(q), DEEP)], 1)
    q[:, 1] += (t[1] - (BALL[1] - ANKLE[1]) * 1.32) * smooth(0, 1, q[:, 0] / t[0]); return q
for n, t in ((3385, 260), (3360, 290), (3308, 140), (3364, 150), (3377, 130), (3370, 90), (3373, 100)): put('footR', n, foot, t, 'small')
for n, t in ((3351, 160), (3353, 120), (3355, 120), (3357, 120), (3359, 130)): put('footR', n, foot, t, 'long')
toes = lambda p: foot(p) - AT['toeR']
for n, t in ((3310, 120), (3319, 72), (3320, 72), (3321, 72), (3324, 72), (3192, 90), (3300, 48), (3301, 48), (3302, 48), (3305, 40), (3189, 40), (3190, 40), (3191, 40), (3195, 40), (3372, 24), (3376, 24)): put('toeR', n, toes, t, 'small')


# ---------------------------------------------------------------- reduce, smooth normals from the full bone, colours
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def thing(V, F):
    me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], F.tolist()); bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(ob); return ob
def result(ob, drop=False):
    g = bpy.context.evaluated_depsgraph_get(); e = ob.evaluated_get(g).to_mesh(preserve_all_data_layers=False, depsgraph=g); e.calc_loop_triangles()
    v = np.empty(len(e.vertices) * 3); e.vertices.foreach_get('co', v); f = np.empty(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('vertices', f)
    if drop: me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return v.reshape(-1, 3), f.reshape(-1, 3)

def rounded(V, F, size, times):
    """One closed surface, its edges worn smooth. size: mm."""
    ob = thing(V * 100, F); m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = size / 10; m = ob.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = times
    v, f = result(ob, True); return v / 100, f

def crown(t, way):
    """A tooth, and the height where it leaves the bone. way: 1 = its root points up, -1 = down."""
    v, f = result(thing(*load(t)), True); tip = v[:, 1].min() if way > 0 else v[:, 1].max(); return v, f, tip + way * ({**LOW, **TOP}[t] / 1000)

def sockets(n, teeth, way):
    """The source jaws end far below the crowns. Grow the bone up around the roots, as it is in life."""
    V, F = load(n); vs, fs, o = [V], [F], len(V)
    for t in teeth:
        v, f, edge = crown(t, way); v = v + normals(v, f) * v3(.00095, .0002, .00075); v[:, 1] = np.maximum(v[:, 1], edge) if way > 0 else np.minimum(v[:, 1], edge); vs.append(v); fs.append(f + o); o += len(v)
    return rounded(np.concatenate(vs), np.concatenate(fs), .55, 5)

def dome_():
    """The outside of the whole brain case in one piece, so that the plates are shaded as one round head."""
    vs, fs, o = [], [], 0
    for n in (3200, 3274, 3380, 3309, 3281, 3386, 3394, 3287, 3392): v, f = load(n); vs.append(v); fs.append(f + o); o += len(v)
    v, f = rounded(np.concatenate(vs), np.concatenate(fs), 1.7, 6); v = skull(v) - J['head']; return BVHTree.FromPolygons(v.tolist(), f.tolist()), v, f, normals(v, f)

def reduce(V, F, tris, even=0):
    """Fewer triangles where the bone is flat. Coarse source bones are rounded first. Then long thin triangles are turned into better ones.
    even: no edge longer than this, so that the outline of a round bone stays round."""
    ob = thing(V, F); size = len(ob.data.polygons)
    if size < tris * 3.2: m = ob.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 2 if size < tris * 1.3 else 1
    full = result(ob); m = ob.modifiers.new('t', 'TRIANGULATE'); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / len(full[1])); m.use_collapse_triangulate = True
    v, f = result(ob, True); bm = bmesh.new(); vs = [bm.verts.new(p) for p in v.tolist()]
    for q in f.tolist():
        try: bm.faces.new([vs[i] for i in q])
        except ValueError: pass
    def better():
        bm.normal_update(); bmesh.ops.beautify_fill(bm, faces=bm.faces, edges=[e for e in bm.edges if e.is_manifold and e.calc_face_angle(3) < .30], method='ANGLE'); bmesh.ops.triangulate(bm, faces=bm.faces)
    better(); tree = BVHTree.FromPolygons(full[0].tolist(), full[1].tolist()) if even else None
    for _ in range(4 if even else 0):
        far = [e for e in bm.edges if e.calc_length() > even]
        if not far: break
        old = set(bm.verts); bmesh.ops.subdivide_edges(bm, edges=far, cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces)
        for x in bm.verts:
            if x not in old: x.co = tree.find_nearest(x.co)[0]
        better()
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5); bmesh.ops.triangulate(bm, faces=bm.faces); bm.verts.index_update()
    out = np.array([p.co for p in bm.verts], float), np.array([[p.index for p in q.verts] for q in bm.faces], int); bm.free(); return full, out

def vault(V, F, tree):
    """Splits a skull bone into its outer and its inner face; the inner one needs little."""
    m = V[F].mean(1); n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); c = v3(.075, 1.558, 0); inner = np.zeros(len(F), bool)
    for i in np.nonzero(((c - m) * n).sum(1) > 0)[0]: d = c - m[i]; l = np.linalg.norm(d); inner[i] = tree.ray_cast(Vector(m[i] + d / l * .0015), Vector(d / l), l)[0] is None
    def part(k): f = F[k]; u, i = np.unique(f, return_inverse=True); return V[u], i.reshape(-1, 3)
    return part(~inner), part(inner)

def normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); o = np.zeros_like(V)
    for i in range(3): np.add.at(o, F[:, i], n)
    return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-12)

def dress(small, full, hull=None):
    """Normals of the full bone on the reduced one, so that it still looks round and carved. Points are doubled where the bone has a real edge."""
    V, F = small; fv, ff = full; n = np.cross(fv[ff[:, 1]] - fv[ff[:, 0]], fv[ff[:, 2]] - fv[ff[:, 0]]); area = np.linalg.norm(n, axis=1); n = n / np.maximum(area, 1e-14)[:, None]; tree = BVHTree.FromPolygons(fv.tolist(), ff.tolist())
    g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-14)
    e = np.linalg.norm(V[F] - V[np.roll(F, 1, 1)], axis=2).mean(1); reach = np.zeros(len(V)); count = np.zeros(len(V)); around = [[] for _ in V]
    for j, q in enumerate(F.tolist()):
        for k, i in enumerate(q): around[i].append((j, k)); reach[i] += e[j]; count[i] += 1
    reach = np.clip(reach / np.maximum(count, 1) * .42, .0007, .0040); vo, no, fo, at_ = [], [], F.copy(), 0
    for i, p in enumerate(V):
        if not around[i]: continue
        near = tree.find_nearest_range(Vector(p), reach[i]) or [tree.find_nearest(Vector(p))]; k = np.array([h[2] for h in near]); w = area[k] * (1.02 - np.array([h[3] for h in near]) / max(reach[i], 1e-9)).clip(.02); groups = []; hn = None
        if hull:
            q = hull[0].find_nearest(Vector(p))
            if q[3] < .003: t = hull[2][q[2]]; hn = unit((hull[3][t] / (np.linalg.norm(hull[1][t] - q[0], axis=1) + 1e-5)[:, None]).sum(0))
        for j, c in around[i]:
            d = n[k] @ g[j]; m = ((w * (d > .45) * d)[:, None] * n[k]).sum(0); l = np.linalg.norm(m); m = m / l if l > 1e-16 else g[j]
            if hn is not None and g[j] @ hn > .35: m = hn
            if not m.any(): m = n[tree.find_nearest(Vector(p))[2]]
            hit = next((x for x in groups if x[0] @ m / np.linalg.norm(x[0]) > .40), None)
            if hit: hit[0] += m; hit[1].append((j, c))
            else: groups.append([m.copy(), [(j, c)]])
        for m, who in groups:
            for j, c in who: fo[j, c] = at_
            vo.append(p); no.append(m / np.linalg.norm(m)); at_ += 1
    return np.array(vo), fo, np.array(no)

def porous(kind, V, F, N):
    """Bone ends are spongy, shafts are hard and smooth."""
    if kind == 'tooth' or kind in ('cartilage', 'disc'): return np.zeros(len(V))
    if kind == 'long':
        m = V.mean(0); a = np.linalg.svd(V - m, full_matrices=False)[2][0]; t = (V - m) @ a; u = (t - t.min()) / (t.max() - t.min()); return .08 + .87 * (1 - smooth(.04, .24, u) * (1 - smooth(.76, .96, u)))
    base = {'vault': .10, 'face': .32, 'spine': .55, 'rib': .22, 'flat': .34, 'small': .72}[kind]
    if kind == 'rib' : return np.full(len(V), base)
    return np.full(len(V), base)

def dome(n):
    k = np.arange(n) + .5; z = np.sqrt(1 - k / n); r = np.sqrt(k / n); a = np.pi * (1 + 5 ** .5) * k; return np.stack([r * np.cos(a), r * np.sin(a), z], 1)

def openness(V, N, tree, reach, rays=72):
    d = dome(rays); out = np.zeros(len(V))
    for i, (p, n) in enumerate(zip(V, N)):
        t = unit(np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0))); b = np.cross(n, t); o = Vector(p + n * .0006); s = 0.
        for q in d @ np.stack([t, b, n]):
            h = tree.ray_cast(o, Vector(q), reach)[3]; s += 1 if h is None else (h / reach) ** 1.4 * .85
        out[i] = s / rays
    return out


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts = {}; vs, fs, o = [], [], 0
    for n in (3200, 3274, 3380, 3309, 3281, 3386, 3394, 3199): v, f = load(n); vs += v.tolist(); fs += (f + o).tolist(); o += len(v)
    brain = BVHTree.FromPolygons(vs, fs); HULL = dome_()
    for bone, items in P.items():
        for n, f, tris, kind, mirror in items:
            if isinstance(n, tuple): V, F = sockets(*n[1:])
            elif kind == 'tooth': way = 1 if n in TOP else -1; V, F, edge = crown(n, way); F = F[((V[F][:, :, 1] - edge) * way < .0016).any(1)]
            else: V, F = load(n)
            if kind in ('spine', 'small'): V, F = rounded(V, F, .7 if kind == 'spine' else .5, 4)
            pieces = [(V, F, tris)]
            if kind == 'vault': V, F = result(thing(V, F), True); out, inn = vault(V, F, brain); pieces = [(*out, int(tris * .58)), (*inn, int(tris * .10))]
            for V, F, t in pieces:
                V = f(V)
                if mirror: V = (V + J[bone]) * v3(1, 1, -1) - J[bone]; F = F[:, ::-1]
                outer = kind == 'vault' and t > tris * .5; full, small = reduce(V, F, t, .0140 if outer else 0); V, F, N = dress(small, full, HULL if outer else None); g = porous(kind, V, F, N)
                c = np.stack([np.ones(len(g)), g, np.full(len(g), float(kind == 'tooth')), np.full(len(g), .5 if kind in ('cartilage', 'disc') else 1.)], 1)
                parts.setdefault(bone, []).append((V, F, N, c))
    def join(ps):
        o = 0; V, F, N, C = [], [], [], []
        for v, f, n, c in ps: V.append(v); F.append(f + o); N.append(n); C.append(c); o += len(v)
        return [np.concatenate(x) for x in (V, F, N, C)]
    mesh = {b: join(p) for b, p in parts.items()}
    # shade each bone by what moves with it
    group = {'head': ('head', 'jaw'), 'jaw': ('head', 'jaw')}
    for b, (V, F, N, C) in mesh.items():
        vs, fs, o = [], [], 0
        for g in group.get(b, (b,)): w = mesh[g][0] + (J[g] - J[b]); vs += w.tolist(); fs += (mesh[g][1] + o).tolist(); o += len(w)
        C[:, 0] = np.clip(openness(V, N, BVHTree.FromPolygons(vs, fs), {'chest': .10, 'head': .07, 'jaw': .07, 'root': .10}.get(b, .035)), 0, 1)
    for b in [x for x in mesh if x.endswith('R')]:
        V, F, N, C = mesh[b]; k = v3(1, 1, -1); mesh[b[:-1] + 'L'] = [V * k, F[:, ::-1], N * k, C]

    # ---- write the file
    order = ['root', 'waist', 'chest', 'neck', 'head', 'jaw'] + [b for b in J if b in mesh and b not in ('root', 'waist', 'chest', 'neck', 'head', 'jaw')]
    blob, views, acc, meshes, nodes, tris = b'', [], [], [], [], 0
    def push(a, comp, typ, target, norm=False, box=False):
        global blob
        while len(blob) % 4: blob += b'\0'
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes, 'target': target}); blob += a.tobytes()
        d = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a), 'type': typ}
        if norm: d['normalized'] = True
        if box: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(d); return len(acc) - 1
    def turnq(m):
        t = np.trace(m); q = np.array([m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], 1 + t])
        if 1 + t < 1e-3: i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3; q = np.zeros(4); q[i] = 1 + m[i, i] - m[j, j] - m[k, k]; q[j] = m[j, i] + m[i, j]; q[k] = m[k, i] + m[i, k]; q[3] = m[k, j] - m[j, k]
        return (q / np.linalg.norm(q)).tolist()
    # where each joint really sits, thumbs turned
    KIDS = {b['name']: b for b in json.load(open(JOINTS))}; place = {}
    for b in KIDS.values():
        up = place.get(b['parent'], (np.zeros(3), np.eye(3))); r = np.array(b['rest'], float).reshape(3, 3) if b['rest'] else np.eye(3); place[b['name']] = (up[0] + up[1] @ v3(*b['at']), up[1] @ r)
    place['jaw'] = (J['jaw'], np.eye(3))
    spot = lambda *p: np.round(skull(v3(*p)[None])[0] - J['head'], 4).tolist()
    EXTRA = {'head': {'eyes': [spot(.1511, 1.5181, -.0291), spot(.1511, 1.5181, .0291)], 'bite': spot(.1800, 1.4530, 0), 'top': spot(.0800, 1.6362, 0), 'chin': spot(.1735, 1.4250, 0), 'seat': [0, 0, 0]}}
    for b in order:
        V, F, N, C = mesh[b]; tris += len(F)
        a = {'POSITION': push(V.astype('<f4'), 5126, 'VEC3', 34962, box=True), 'NORMAL': push(N.astype('<f4'), 5126, 'VEC3', 34962), 'COLOR_0': push(np.round(np.clip(C, 0, 1) * 255).astype('u1'), 5121, 'VEC4', 34962, True)}
        meshes.append({'name': b, 'primitives': [{'attributes': a, 'indices': push(F.astype('<u2').ravel(), 5123, 'SCALAR', 34963), 'material': 0}]})
        t, r = place[b]; nodes.append({'name': b, **({'extras': EXTRA[b]} if b in EXTRA else {}), 'mesh': len(meshes) - 1, 'translation': np.round(t, 6).tolist(), **({} if np.allclose(r, np.eye(3)) else {'rotation': turnq(r)})})
    head = {'asset': {'version': '2.0', 'generator': 'tools/fighters/shared/bones.py', 'copyright': 'BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution 4.0 International. Changed: fitted to our joints, reduced, coloured.'},
            'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': [{'name': 'bone', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .55}}],
            'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob) + (-len(blob) % 4)}]}
    blob += b'\0' * (-len(blob) % 4); j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    open(OUT, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob)
    print('wrote', os.path.normpath(OUT), f'{os.path.getsize(OUT) / 1e6:.2f} MB', tris, 'triangles', sum(len(m[0]) for m in mesh.values()), 'points', len(order), 'bones')
