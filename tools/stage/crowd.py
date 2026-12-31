"""Builds the workers who watch the fight from the free character packs (Quaternius, CC0: bodies, outfits, movements).
   bash tools/fighters/shared/fetch.sh     loads the packs once
   python3 tools/stage/crowd.py            everything (about 3 minutes on 4 cores), writes public/stage/crowd.bin and crowd_*.webp
   python3 tools/stage/crowd.py paint      only the last step (colours, movements, files) from the kept working files (folder: CROWD_TMP)
   python3 tools/stage/crowd.py moves      only the movements (10 seconds): bodies and pictures stay as they are in public/stage
   python3 tools/stage/crowd.py colours    only the three pictures, from the kept working files
   python3 tools/stage/crowd.py bodies     only the light bodies, from the kept working files: movements and pictures stay as they are
   python3 tools/stage/crowd.py near       only the finer bodies of the side rows, from the kept working files
   python3 tools/stage/crowd.py check      counts triangles, measures sliding feet
Needs bpy, numpy, scipy, Pillow. Metres, y up, people look along +z with their left hand at +x, arms out to the sides (rest pose of the packs)."""
import json, os, struct, subprocess, sys, tempfile, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PACKS = os.path.join(ROOT, 'tools/fighters/shared/packs')
TMP = os.environ.get('CROWD_TMP') or os.path.join(tempfile.gettempdir(), 'crowd')
OUT = os.path.join(ROOT, 'public/stage')
F = np.float32

FINGERS = [f'{f}_{k:02d}_{s}' for s in 'lr' for f in ('index', 'middle', 'ring', 'pinky', 'thumb') for k in (1, 2, 3)]
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'] + [f'{b}_{s}' for s in 'lr' for b in ('clavicle', 'upperarm', 'lowerarm', 'hand')] + [f'{b}_{s}' for s in 'lr' for b in ('thigh', 'calf', 'foot', 'ball')] + FINGERS
IB = {n: i for i, n in enumerate(BONES)}
UP = [{'pelvis': -1}.get(n, IB[{'spine_01': 'pelvis', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'neck_01': 'spine_03', 'Head': 'neck_01'}.get(n) or {'clavicle': 'spine_03', 'upperarm': 'clavicle' + n[-2:], 'lowerarm': 'upperarm' + n[-2:], 'hand': 'lowerarm' + n[-2:], 'thigh': 'pelvis', 'calf': 'thigh' + n[-2:], 'foot': 'calf' + n[-2:], 'ball': 'foot' + n[-2:]}.get(n[:-2]) or ('hand' + n[-2:] if '_01_' in n else n.replace('_02_', '_01_') if '_02_' in n else n.replace('_03_', '_02_'))]) if n != 'pelvis' else -1 for n in BONES]
PARTS = ['head', 'hair', 'hand', 'top', 'legs', 'boot', 'helmet', 'mask', 'stick', 'scarf', 'skin', 'lamp', 'goggles', 'vest', 'collar', 'hood']
IP = {n: i for i, n in enumerate(PARTS)}


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


# ---- the packs -----------------------------------------------------------------------------------------------------------------

KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Gltf:
    def __init__(self, name):
        self.path = os.path.join(PACKS, name); raw = open(self.path, 'rb').read()
        if raw[:4] == b'glTF': n = struct.unpack('<I', raw[12:16])[0]; self.j = json.loads(raw[20:20 + n]); self.buffers = [raw[28 + n:]]
        else: self.j = json.loads(raw); self.buffers = [open(os.path.join(os.path.dirname(self.path), b['uri']), 'rb').read() for b in self.j['buffers']]
        nodes = self.j['nodes']; self.up = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; self.names = [n.get('name', '') for n in nodes]; self.skin = self.j['skins'][0]['joints']

    def read(self, i):
        a = self.j['accessors'][i]; b = self.j['bufferViews'][a['bufferView']]; t = np.dtype(KIND[a['componentType']]); w = WIDE[a['type']]; o = b.get('byteOffset', 0) + a.get('byteOffset', 0); st = b.get('byteStride') or t.itemsize * w; n = a['count']; buf = self.buffers[b['buffer']]
        x = np.lib.stride_tricks.as_strided(np.frombuffer(buf, np.uint8, offset=o)[:max(0, (n - 1) * st + t.itemsize * w)], (n, t.itemsize * w), (st, 1)).copy().view(t).reshape(n, w)
        return x.astype(np.float64) / np.iinfo(t).max if a.get('normalized') else x

    def pieces(self):
        """Every mesh piece: points, triangles, normals, picture coordinates, weights on BONES, material."""
        for node in self.j['nodes']:
            if 'mesh' not in node or 'skin' not in node: continue
            for p in self.j['meshes'][node['mesh']]['primitives']:
                a = p['attributes']; v = self.read(a['POSITION']).astype(np.float64); jo, we = self.read(a['JOINTS_0']).astype(int), self.read(a['WEIGHTS_0']).astype(np.float64); w = np.zeros((len(v), len(BONES)))
                for k in range(4):
                    for joint in np.unique(jo[:, k]):
                        n = self.names[self.skin[joint]]
                        while n not in IB: n = {'root': 'pelvis'}.get(n) or self.names[self.up[self.names.index(n)]]
                        m = jo[:, k] == joint; w[m, IB[n]] += we[m, k]
                w /= np.maximum(w.sum(1, keepdims=True), 1e-9); m = self.j['materials'][p['material']]; tex = lambda t: None if t is None else os.path.join(os.path.dirname(self.path), self.j['images'][self.j['textures'][t['index']]['source']]['uri'])
                yield dict(name=node.get('name', ''), v=v, t=self.read(p['indices']).astype(int).reshape(-1, 3), n=self.read(a['NORMAL']).astype(np.float64), uv=self.read(a['TEXCOORD_0']).astype(np.float64), w=w, mat=m['name'], colour=tex(m.get('pbrMetallicRoughness', {}).get('baseColorTexture')), normal=tex(m.get('normalTexture')))

    def bind(self):
        """Where every joint sits and how it is turned in the rest pose (matrices of the whole)."""
        m = self.read(self.j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(np.float64); return {self.names[n]: np.linalg.inv(x) for n, x in zip(self.skin, m)}


# ---- turns ---------------------------------------------------------------------------------------------------------------------

def qmul(a, b): ax, ay, az, aw = np.moveaxis(np.asarray(a), -1, 0); bx, by, bz, bw = np.moveaxis(np.asarray(b), -1, 0); return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)
def qinv(a): return np.asarray(a) * [-1, -1, -1, 1]
def qrot(q, v): u = np.asarray(q)[..., :3]; t = 2 * np.cross(u, v); return v + np.asarray(q)[..., 3:] * t + np.cross(u, t)
def qaxis(n, deg): h = np.radians(deg) / 2; return np.array([*(np.asarray(n, float) * np.sin(h)), np.cos(h)])
def qarc(a, b): a, b = (np.asarray(x, float) / np.linalg.norm(x) for x in (a, b)); q = np.array([*np.cross(a, b), 1 + a @ b]); return q / np.linalg.norm(q)
def slerp(a, b, k):
    a, b = np.asarray(a, float), np.asarray(b, float); k = np.asarray(k, float)[..., None] if np.ndim(k) else k; d = (a * b).sum(-1, keepdims=True); b = np.where(d < 0, -b, b); d = np.clip(np.abs(d), 0, 1); th = np.arccos(d); s = np.sin(th); near = s < 1e-4
    q = np.where(near, a * (1 - k) + b * k, (np.sin((1 - k) * th) * a + np.sin(k * th) * b) / np.where(near, 1, s)); return q / np.linalg.norm(q, axis=-1, keepdims=True)
def qmat(m):
    from scipy.spatial.transform import Rotation
    u, _, vt = np.linalg.svd(np.asarray(m)[..., :3, :3]); return Rotation.from_matrix(u @ vt).as_quat()


class Library:
    """Both animation libraries as poses: for every bone its turn away from the rest pose, measured against its parent, in the axes of the whole body. That form fits every body with the same rest pose."""
    def __init__(self):
        self.clips = {}
        for f in ('clips/UAL1_Standard.glb', 'clips/UAL2_Standard.glb'):
            g = Gltf(f); bind = g.bind(); self.bindp = np.array([bind[b][:3, 3] for b in BONES]); self.bindq = np.array([qmat(bind[b]) for b in BONES]); rest = {}
            for i, n in enumerate(g.j['nodes']): rest[i] = (np.array(n.get('translation', [0, 0, 0]), float), np.array(n.get('rotation', [0, 0, 0, 1]), float), np.array(n.get('scale', [1, 1, 1]), float))
            for a in g.j['animations']:
                tr = {}
                for c in a['channels']: s = a['samplers'][c['sampler']]; tr[(c['target']['node'], c['target']['path'])] = (g.read(s['input'])[:, 0].astype(float), g.read(s['output']).astype(float), s.get('interpolation', 'LINEAR'))
                self.clips.setdefault(a['name'], (g, rest, tr, max(x[0][-1] for x in tr.values())))

    def long(self, name): return self.clips[name][3]

    def at(self, name, t):
        """One pose: (turns, place of the hips)."""
        g, rest, tr, T = self.clips[name]; seen = {}
        def val(i, path, k):
            if (i, path) not in tr: return rest[i][k]
            ts, v, how = tr[(i, path)]; j = int(np.clip(np.searchsorted(ts, t, 'right') - 1, 0, len(ts) - 1)); n = min(j + 1, len(ts) - 1); u = 0 if ts[n] <= ts[j] or how == 'STEP' else np.clip((t - ts[j]) / (ts[n] - ts[j]), 0, 1); return slerp(v[j], v[n], u) if path == 'rotation' else v[j] * (1 - u) + v[n] * u
        def world(i):
            if i in seen: return seen[i]
            p, q, s = val(i, 'translation', 0), val(i, 'rotation', 1), rest[i][2]
            if i in g.up: P, Q, S = world(g.up[i]); p, q, s = P + qrot(Q, p * S), qmul(Q, q), S * s
            seen[i] = (p, q, s); return seen[i]
        W = [world(g.names.index(b)) for b in BONES]; D = np.array([qmul(w[1], qinv(b)) for w, b in zip(W, self.bindq)]); L = np.array([D[i] if UP[i] < 0 else qmul(qinv(D[UP[i]]), D[i]) for i in range(len(BONES))]); return L, np.asarray(W[0][0], float)


def flip(pose): q, p = pose; o = [IB[b[:-2] + ('_r' if b.endswith('_l') else '_l')] if b[-2:] in ('_l', '_r') else IB[b] for b in BONES]; return q[o] * [1, -1, -1, 1], p * [-1, 1, 1]


# ---- meshes ----------------------------------------------------------------------------------------------------------------------

def noise(p):
    """Smooth random numbers in space, about -1..1, for many points at once."""
    p = np.asarray(p, np.float64); i = np.floor(p).astype(np.int64); f = p - i; f = f * f * f * (f * (f * 6 - 15) + 10); out = np.zeros(p.shape[:-1])
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); q = i + o; h = (q[..., 0] * 374761393 + q[..., 1] * 668265263 + q[..., 2] * 2147483647) & 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; h = (h ^ (h >> 16)) & 0xffff
        out += (h / 32767.5 - 1) * np.prod(np.where(o, f, 1 - f), -1)
    return out * 1.6


def fbm(p, n=4, k=.5): return sum(noise(np.asarray(p) * 2 ** i + i * 17.3) * k ** i for i in range(n)) / sum(k ** i for i in range(n))


ramp = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(ramp(a, b, x))
box = lambda x, a, b, s=.002: step(a - s, a + s, x) * step(b + s, b - s, x)          # 1 between a and b, soft edges
line = lambda x, w: np.exp(-(x / w) ** 2)


def weld(v, t, attrs):
    """Joins points that sit on the same place (the packs split them at picture seams)."""
    _, first, inv = np.unique(np.round(v * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True); t = inv.reshape(-1)[t]; ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0]); return v[first], t[ok], attrs[first]


def join(v, t): _, first, inv = np.unique(np.round(v * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); q = inv[t]; ok = (q[:, 0] != q[:, 1]) & (q[:, 1] != q[:, 2]) & (q[:, 2] != q[:, 0]); return v[first], q[ok], inv


def cut(v, t, attrs, keep):
    q = t[keep]; used, inv = np.unique(q, return_inverse=True); return v[used], inv.reshape(q.shape), attrs[used]


def normals(v, t):
    n = np.zeros_like(v); k = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for i in range(3): np.add.at(n, t[:, i], k)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def edges(t): return np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1), axis=0)


def smooth(v, t, times, k=.5, keep=None):
    e = edges(t); d = np.zeros(len(v)); np.add.at(d, e[:, 0], 1); np.add.at(d, e[:, 1], 1); d = np.maximum(d, 1)[:, None]
    for _ in range(times):
        s = np.zeros_like(v); np.add.at(s, e[:, 0], v[e[:, 1]]); np.add.at(s, e[:, 1], v[e[:, 0]]); dv = (s / d - v) * k; v = v + (dv if keep is None else dv * keep[:, None])
    return v


def subdivide(v, t, attrs, times=1):
    """Loop subdivision; attrs follow linearly."""
    for _ in range(times):
        n = len(v); h = np.concatenate([t[:, [0, 1, 2]], t[:, [1, 2, 0]], t[:, [2, 0, 1]]]); e = np.sort(h[:, :2], 1); keys, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True); inv = inv.reshape(-1); opp = np.zeros((len(keys), v.shape[1])); np.add.at(opp, inv, v[h[:, 2]]); inner = cnt == 2; mid = v[keys].mean(1)
        ep = np.where(inner[:, None], .75 * mid + .125 * opp, mid); ea = attrs[keys].mean(1); deg = np.zeros(n); nb = np.zeros_like(v); bd = np.zeros(n); bs = np.zeros_like(v)
        for a, b in ((0, 1), (1, 0)): np.add.at(deg, keys[:, a], 1); np.add.at(nb, keys[:, a], v[keys[:, b]]); np.add.at(bd, keys[~inner][:, a], 1); np.add.at(bs, keys[~inner][:, a], v[keys[~inner][:, b]])
        beta = np.where(deg == 3, 3 / 16, 3 / (8 * np.maximum(deg, 1)))[:, None]; vp = v * (1 - deg[:, None] * beta) + nb * beta; rim = bd == 2; vp[rim] = .75 * v[rim] + .125 * bs[rim]; vp[bd > 2] = v[bd > 2]
        m = len(t); a, b, c = n + inv[:m], n + inv[m:2 * m], n + inv[2 * m:]; t = np.concatenate([np.stack([t[:, 0], a, c], 1), np.stack([t[:, 1], b, a], 1), np.stack([t[:, 2], c, b], 1), np.stack([a, b, c], 1)]); v = np.concatenate([vp, ep]); attrs = np.concatenate([attrs, ea])
    return v, t, attrs


# ---- step 1: bodies of different build, and work jackets hung on them by a cloth simulation --------------------------------------------------

O = 'outfits/'
TYPES = {   # build: belly, how wide the trunk is, how thick the limbs are, jaw width
    'big': dict(size=1.045, seed=3, sex='Male', build=(.03, 1.02, 1.02, 1.05), extra='hair goggles scarf collar', jacket=dict(loose=.038, sleeve=.20, body=.10, band=.9), feet=O + 'Male_Peasant_Feet'),
    'shirt': dict(size=1.0, seed=11, sex='Male', build=(.0, .97, .92, 1.0), extra='hair stick mask goggles', jacket=dict(loose=.026, sleeve=.12, body=.10, band=.8, upto=1.06), feet=O + 'Male_Peasant_Feet'),
    'old': dict(size=.975, seed=23, sex='Male', build=(.105, 1.03, .90, 1.07), extra='hair lamp scarf collar', jacket=dict(loose=.034, sleeve=.18, body=.07, band=.6), feet=O + 'Male_Peasant_Feet'),
    'woman': dict(size=.965, seed=31, sex='Female', build=(.0, 1.0, .98, 1.0), extra='lamp goggles scarf collar', jacket=dict(loose=.032, sleeve=.22, body=.10, band=.9), feet=O + 'Female_Peasant_Feet'),
    'thin': dict(size=1.01, seed=47, sex='Male', build=(-.01, .90, .82, .93), extra='hair stick mask scarf collar hood', jacket=dict(loose=.038, sleeve=.26, body=.12, band=.9), feet=O + 'Male_Peasant_Feet'),
}


def build(p, J, how):
    """Changes the build of a body and of everything worn on it: a smooth bend of space, the joints stay."""
    belly, wide, limb, jaw = how; p = p.copy(); at = dict(zip(BONES, J)); y = p[:, 1]; arm_y, arm_z = at['upperarm_l'][1], at['upperarm_l'][2]; out = step(at['upperarm_l'][0] - .03, at['upperarm_l'][0] + .06, np.abs(p[:, 0])); p[:, 1] += (p[:, 1] - arm_y) * (limb - 1) * out; p[:, 2] += (p[:, 2] - arm_z) * (limb - 1) * out
    trunk = (1 - out) * step(at['thigh_l'][1] - .12, at['thigh_l'][1] + .02, y) * step(at['neck_01'][1] + .06, at['neck_01'][1] - .04, y); zc = np.interp(y, [at['pelvis'][1], at['spine_02'][1], at['spine_03'][1], at['neck_01'][1]], [at['pelvis'][2], at['spine_02'][2] - .01, at['spine_03'][2] - .02, at['neck_01'][2]]); p[:, 0] *= 1 + (wide - 1) * trunk; p[:, 2] = p[:, 2] + (p[:, 2] - zc) * (wide - 1) * trunk
    f = np.clip((p[:, 2] - zc) / .13, -1, 1.2); fat = np.exp(-((y - at['spine_01'][1] - .02) / np.where(y > at['spine_01'][1] + .02, .19, .11)) ** 2) * (1 - out); p[:, 2] += belly * fat * np.maximum(f, 0) ** .8 * np.exp(-(p[:, 0] / .17) ** 2); p[:, 0] += np.sign(p[:, 0]) * abs(belly) * .32 * fat * step(.04, .12, np.abs(p[:, 0])) * np.sign(belly + 1e-9)
    legs = step(at['thigh_l'][1] - .02, at['thigh_l'][1] - .16, y) * step(.30, .5, y); lx = np.sign(p[:, 0]) * at['thigh_l'][0]; p[:, 0] += (p[:, 0] - lx) * (limb - 1) * legs * .8; p[:, 2] += (p[:, 2] - at['calf_l'][2]) * (limb - 1) * legs * .8
    hd = step(at['Head'][1] - .06, at['Head'][1] + .0, y) * (1 - out); low = step(at['Head'][1] + .13, at['Head'][1] + .02, y); p[:, 0] *= 1 + (jaw - 1) * hd * (.35 + .65 * low); nk = step(at['Head'][1] + .01, at['neck_01'][1] + .01, y) * step(at['neck_01'][1] - .05, at['neck_01'][1] + .01, y) * (1 - out); p[:, 0] *= 1 + (jaw - 1) * nk; p[:, 2] += max(0, jaw - 1) * .25 * hd * low * step(.02, .07, p[:, 2]) * .3
    return p


def links(t):
    """Edges (the long side that only splits a square counts little) and points across from each other, which keep the cloth from creasing too sharply."""
    h = np.concatenate([t[:, [0, 1, 2]], t[:, [1, 2, 0]], t[:, [2, 0, 1]]]); lo, hi = np.minimum(h[:, 0], h[:, 1]), np.maximum(h[:, 0], h[:, 1]); key = lo.astype(np.int64) * (t.max() + 1) + hi; o = np.argsort(key, kind='stable'); key, lo, hi, op = key[o], lo[o], hi[o], h[o, 2]; i = np.nonzero(key[1:] == key[:-1])[0]; return edges(t), np.stack([lo[i], hi[i]], 1), np.stack([op[i], op[i + 1]], 1)


def hang(v, t, pin, rest, inner, steps=1500, bend=.10, thick=.004, heavy=.2, cling=.02, seed=0, name='cloth'):
    """Lets a garment fall on the body (position based cloth, many tiny steps). pin 0..1 per point; rest: the same points as the cloth was cut, longer than the limb, so it bunches up."""
    from scipy.sparse import csr_matrix
    from scipy.spatial import cKDTree
    t0 = time.time(); n = len(v); E, S2, B = links(t); d = lambda q, a, b: np.linalg.norm(q[a] - q[b], axis=1); long_ = np.zeros(len(E), bool); ln = d(v, E[:, 0], E[:, 1]); cross_ = {(a, b): l for (a, b), l in zip(map(tuple, S2), d(v, B[:, 0], B[:, 1]))}; long_ = np.array([cross_.get((a, b), 9) < l * 1.12 for (a, b), l in zip(map(tuple, E), ln)])
    C = np.concatenate([E, B]); L = d(rest, C[:, 0], C[:, 1]).astype(F); k = np.concatenate([np.where(long_, .25, 1.), np.full(len(B), bend)]).astype(F); fold = np.concatenate([np.zeros(len(E), bool), np.ones(len(B), bool)]); L = np.where(fold, L * .95, L)
    m = np.arange(len(C)); S = csr_matrix((np.concatenate([np.ones(len(C)), -np.ones(len(C))]).astype(F), (np.concatenate([C[:, 0], C[:, 1]]), np.concatenate([m, m]))), shape=(n, len(C))); free = (1 - pin).astype(F)[:, None]; W = np.asarray(np.abs(S) @ k).ravel(); W = (1.5 / np.maximum(W, 1e-6)).astype(F)[:, None] * free
    iv, it = inner; hit, hn = iv.astype(F), normals(iv, it).astype(F); tree = cKDTree(hit); x = v.astype(F).copy(); old = x.copy(); home = x.copy(); spots = noise(v * 9 + seed) * .5 + noise(v * 21 + seed) * .5; p = np.maximum(pin * .06, cling * step(-.15, .35, spots)).astype(F)[:, None]; g = np.array([0, -9.81 * heavy, 0], F) / 400 ** 2; a, b = C[:, 0], C[:, 1]
    for st in range(steps):
        if st % 10 == 0: _, j = tree.query(x, workers=2); hj, nj = hit[j], hn[j]
        vel = (x - old) * (.997 if st < steps * .7 else .97); old = x.copy(); x = x + vel + g * free; r = x[a] - x[b]; l = np.sqrt((r * r).sum(1)) + 1e-9; c = (L - l) / l * k * .5; c[fold & (c < 0)] = 0
        x += (S @ (r * c[:, None])) * W; x += (home - x) * p; deep = thick - ((x - hj) * nj).sum(1); push = np.clip(deep, 0, .02)[:, None] * nj; x += push; old += np.where(deep[:, None] > 0, (x - old) * .25 + push * .75, 0)      # rubbing on the body, and no bounce
    log(name, n, 'points hung in', round(time.time() - t0, 1), 's'); return smooth(x.astype(np.float64), t, 1, .35)


def person(kind):
    """The pack body of a type in its build: joints and pieces."""
    t = TYPES[kind]; g = Gltf(f"bodies/body/Superhero_{t['sex']}_FullBody.gltf"); b = g.bind(); J = np.array([b[n][:3, 3] for n in BONES]); P = {p['name'].split('_')[0].lower(): p for p in g.pieces()}
    for p in P.values(): p['v'] = build(p['v'], J, t['build'])
    return t, J, P


def sew_legs(kind):
    """Long work trousers: wide, too long, so they bunch up above the boots."""
    t, J, P = person(kind); at = dict(zip(BONES, J)); body = P['superhero']; v, tri, w = weld(body['v'], body['t'], body['w']); y = v[:, 1]; crotch = at['thigh_l'][1] - .155; waist, ankle = crotch + .16, at['foot_l'][1] - .012; legs = np.abs(v[:, 0]) < at['upperarm_l'][0] + .06
    soft = smooth(v, tri, 10); soft[:, 0] += np.sign(soft[:, 0]) * .012 * step(crotch + .02, crotch - .10, soft[:, 1]); inner = subdivide(soft + normals(soft, tri) * .012, tri, w[:, :1], 1)[:2]; keep = (y[tri].max(1) < waist) & (y[tri].min(1) > ankle - .04) & legs[tri].all(1); q, tr, at_ = cut(soft, tri, w, keep); q, tr, at_ = subdivide(q, tr, at_, 1 if len(tr) > 3000 else 2); q = smooth(q, tr, 3); n = normals(q, tr); yy = q[:, 1]; low = step(at['calf_l'][1] + .1, ankle, yy)
    q = q + n * (.026 + .013 * low + .010 * step(crotch, crotch - .2, yy))[:, None]; q[:, 1] = np.maximum(q[:, 1], ankle); inl = q[:, 1] < crotch - .03; q[inl, 0] = np.sign(q[inl, 0]) * np.maximum(np.abs(q[inl, 0]), .004); q = q + n * (np.sin(q @ np.array([31., 17., 23.]) + t['seed']) * np.sin(q @ np.array([-19., 37., 11.])) * .006)[:, None]; cutv = q.copy(); top = crotch + .04; long_ = np.minimum(q[:, 1] - top, 0); cutv[:, 1] += .07 * long_ - .16 * np.maximum(at['calf_l'][1] - .12 - q[:, 1], 0)
    pin = np.maximum(step(crotch + .07, crotch + .12, q[:, 1]), .55 * step(ankle + .018, ankle + .004, q[:, 1])); r = q.copy(); q = hang(q, tr, pin, cutv, inner, seed=t['seed'] + 5, steps=1300, name=kind + ' trousers'); q, tr, at_ = subdivide(q, tr, np.concatenate([at_, r], 1), 1); nb = len(BONES); np.savez(os.path.join(TMP, f'legs_{kind}.npz'), v=q, t=tr, w=at_[:, :nb], rest=at_[:, -3:])


def sew(kind):
    sew_legs(kind); t, J, P = person(kind); c = t.get('jacket'); at = dict(zip(BONES, J))
    if not c: return
    body = P['superhero']; v, tri, w = weld(body['v'], body['t'], body['w']); W = lambda *b: w[:, [IB[x] for x in b]].sum(1); y = v[:, 1]; ax = np.abs(v[:, 0]); crotch = at['thigh_l'][1] - .155; hem = crotch + .045; upto = c.get('upto', 1.97)
    arm = W('upperarm_l', 'upperarm_r'); fore = W('lowerarm_l', 'lowerarm_r'); hand = 1 - np.minimum(1, W(*[n for n in BONES if not n.startswith(('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))])); sleeve = (ax > at['upperarm_l'][0] - .015) & (y > at['upperarm_l'][1] - .22); l1, l2 = at['lowerarm_l'][0] - at['upperarm_l'][0], at['hand_l'][0] - at['lowerarm_l'][0]
    along = np.where(sleeve, np.where(ax < at['lowerarm_l'][0], np.maximum(0, (ax - at['upperarm_l'][0]) / l1), 1 + (ax - at['lowerarm_l'][0]) / l2), 0); neck = step(at['neck_01'][1] - .055, at['neck_01'][1] + .005, y) * (ax < .12); keep = np.where(sleeve[tri].all(1), along[tri].min(1) < upto, (y[tri].max(1) > hem + .012) & (y[tri].min(1) < at['neck_01'][1] + .045))
    log(kind, 'height', round(v[:, 1].max() * t['size'], 3), 'crotch', round(float(crotch), 3)); soft = smooth(v, tri, 14); soft = smooth(soft, tri, 30, keep=np.where(sleeve, 0, step(at['spine_02'][1] + .04, at['spine_01'][1], y))); body_n = normals(soft, tri); inner = subdivide(soft + body_n * .022, tri, w[:, :1], 1)[:2]
    q, tr, at_ = cut(soft, tri, np.concatenate([w, v, neck[:, None], along[:, None]], 1), keep); q, tr, at_ = subdivide(q, tr, at_, 1 if len(tr) > 5000 else 2); q = smooth(q, tr, 3); n = normals(q, tr); yy, nk, al = q[:, 1].copy(), at_[:, -2], at_[:, -1]; sl = al > .02
    out = c['loose'] * (1 + .30 * (1 - sl) * step(at['spine_02'][1], hem, yy) + .12 * step(.9, 1.3, al)) * (1 - .40 * nk) + .010 + (.007 * step(upto - .22, upto - .17, al) if upto < 1.5 else 0); q = q + n * out[:, None]; low = ~sl & (q[:, 1] < hem); q[low, 1] = hem; tipx = at['lowerarm_l'][0] + (upto - 1.03) * l2; far = np.abs(q[:, 0]) > tipx; q[far, 0] = np.sign(q[far, 0]) * tipx
    rough = np.sin(q @ np.array([31., 17., 23.]) + t['seed']) * np.sin(q @ np.array([-19., 37., 11.])) * .006; q = q + n * (rough * (1 - nk))[:, None]; cutv = q.copy(); cutv[:, 0] += np.sign(q[:, 0]) * c['sleeve'] * (np.minimum(al, 1) * l1 * .7 + np.maximum(al - 1, 0) * l2 * 1.35); top = at['spine_03'][1] + .06; cutv[:, 1] += np.where(sl, 0, c['body'] * (np.minimum(yy, top) - top))
    pin = np.maximum(step(.25, .8, nk), step(upto - .11, upto - .02, al)); pin = np.maximum(pin, c['band'] * step(hem + .03, hem + .008, q[:, 1]) * (~sl)); r = q.copy(); q = hang(q, tr, pin, cutv, inner, seed=t['seed'], name=kind + ' jacket'); q, tr, at_ = subdivide(q, tr, np.concatenate([at_, r], 1), 1); nb = len(BONES)
    np.savez(os.path.join(TMP, f'sewn_{kind}.npz'), v=q, t=tr, w=at_[:, :nb], rest=at_[:, -3:], along=at_[:, nb + 4], hem=hem)


# ---- step 2: every piece, the light mesh, and one ray per texel from the light mesh to the fine one -------------------------------------------

CELL = (682, 1024)                                                               # room of one person in the atlas
SHARE = dict(head=232, hair=50, hand=160, top=540, legs=250, boot=100, scarf=60, skin=48)         # triangles
SCALE = dict(head=2.1, hair=1.5, hand=1.15, top=1.0, legs=.78, boot=.8, helmet=1.25, mask=.9, stick=1.0, scarf=1.0, skin=1.0, lamp=1.2, goggles=1.5, collar=1.0, hood=.8)   # texels per metre against the jacket


def grid(fn, nu, nv, loop=False, down=False):
    """A sheet from fn(u, v) with u, v in 0..1. loop: the sheet closes along u. down: v runs downwards, the triangles are turned so that the outside stays outside."""
    u = np.linspace(0, 1, nu + 1)[:nu if loop else nu + 1]; v = np.linspace(0, 1, nv + 1) if np.isscalar(nv) else np.asarray(nv); k = len(u); V = np.repeat(v, k); U = np.tile(u, len(v)); P = fn(U, V); i = np.arange(len(v) - 1)[:, None] * k + np.arange(nu)[None]; j = np.arange(len(v) - 1)[:, None] * k + (np.arange(nu)[None] + 1) % k
    q = np.stack([i, j, j + k, i + k], -1).reshape(-1, 4); t = np.stack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]], 1).reshape(-1, 3); ok = np.linalg.norm(np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]), axis=1) > 1e-9; return P, t[ok][:, ::-1] if down else t[ok], np.stack([U, V], 1)


def rigid(n, bone): w = np.zeros((n, len(BONES))); w[:, IB[bone]] = 1; return w
def turnx(p, deg, c): a = np.radians(deg); y, z = p[:, 1] - c[1], p[:, 2] - c[2]; return np.stack([p[:, 0], c[1] + y * np.cos(a) - z * np.sin(a), c[2] + y * np.sin(a) + z * np.cos(a)], 1)


def big_ones(v, t, least=.07):
    """Without the small loose bits (laces, buckles): they are painted, not modelled, on the light mesh."""
    from scipy.sparse import csr_matrix; from scipy.sparse.csgraph import connected_components
    c = connected_components(csr_matrix((np.ones(len(t) * 2), (np.concatenate([t[:, 0], t[:, 0]]), np.concatenate([t[:, 1], t[:, 2]]))), shape=(len(v), len(v))), directed=False)[1][t[:, 0]]; size = np.zeros(c.max() + 1)
    for i in np.unique(c): size[i] = np.ptp(v[np.unique(t[c == i])], axis=0).max()
    return size[c] > least


def parts(kind):
    t, J, P = person(kind); at = dict(zip(BONES, J)); out = []; bend = lambda v: build(v, J, t['build'])
    def add(part, v, tr, w, n=None, rest=None, low=None, tag=None, piece=None, base=None): out.append(dict(part=part, v=v, t=tr, w=w, n=normals(v, tr) if n is None else n, rest=v if rest is None else rest, low=low, tag=np.zeros(len(v)) if tag is None else tag, uv=None if piece is None else piece['uv'], tex=None if piece is None else (piece['colour'], piece['normal']), base=base))
    def from_pack(part, piece, keep=None, tag=None, least=.07):
        v, tr = piece['v'], piece['t']; tr = tr if keep is None else tr[keep(v[tr])]; wv, wt, ww = weld(v, tr, piece['w']); used = big_ones(wv, wt, least); base = cut(wv, wt, ww, used); n = normals(wv, wt); key = {tuple(k): i for i, k in enumerate(np.round(wv * 2e4).astype(np.int64))}; ix = np.array([key.get(tuple(k), 0) for k in np.round(v * 2e4).astype(np.int64)]); add(part, v, tr, piece['w'], n=n[ix], piece=piece, tag=np.full(len(v), tag or 0.), base=base)
    body, eyes = P['superhero'], P['eyes']; W = lambda *b: body['w'][:, [IB[x] for x in b]].sum(1); bv, bt = body['v'], body['t']; hw = W('Head', 'neck_01'); low_neck = at['neck_01'][1] - .035
    from_pack('head', body, lambda q: (q[:, :, 1].min(1) > low_neck) & (np.abs(q[:, :, 0]).max(1) < .14)); from_pack('head', eyes, tag=1, least=9); out[-1]['base'] = None
    skull = bv[hw > .95]; skull = skull[np.abs(skull[:, 0]) < .12]; e = eyes['v'][eyes['v'][:, 0] > 0].mean(0); e[2] = eyes['v'][:, 2].max(); top = skull[:, 1].max(); up = skull[skull[:, 1] > e[1] + .03]; ax, zf, zb = np.abs(up[:, 0]).max(), up[:, 2].max(), up[:, 2].min(); zc = (zf + zb) / 2; brow = e[1] + .026; S = (top - at['Head'][1]) / .213
    jaw = skull[(skull[:, 2] > zc + .05) & (np.abs(skull[:, 0]) < .01)]; pro = jaw[(jaw[:, 1] < e[1] - .045) & (jaw[:, 1] > e[1] - .095)]; face = dict(eye=e, top=top, ax=ax, zf=zf, zb=zb, zc=zc, brow=brow, mouth=e[1] - .068 * S, scale=S)
    # beard of the pack, grown a little
    if t['sex'] == 'Male':
        for p in Gltf('bodies/hair/Hair_Beard.gltf').pieces(): p['v'] = bend(p['v']); p['v'] = p['v'] + p['n'] * .003; from_pack('hair', p, least=0)
    # gloves: the hand itself, thicker, with a cuff
    along = (np.abs(bv[:, 0]) - at['lowerarm_l'][0]) / (at['hand_l'][0] - at['lowerarm_l'][0]); wv, wt, wa = weld(bv, bt, np.concatenate([body['w'], along[:, None]], 1))
    for sd, sg in (('l', 1), ('r', -1)):
        keep = (wa[wt][:, :, -1].min(1) > .80) & ((wv[wt][:, :, 0] * sg).min(1) > .2); gv, gt, ga = cut(wv, wt, wa, keep); gv, gt, ga = subdivide(gv, gt, ga, 1); cuff = step(1.03, .90, ga[:, -1]); gv = smooth(gv, gt, 1); gv = gv + normals(gv, gt) * (.0035 + .010 * cuff)[:, None]; add('hand', gv, gt, ga[:, :-1], tag=cuff)
    # clothes
    d = np.load(os.path.join(TMP, f'sewn_{kind}.npz')); hem = float(d['hem']); add('top', d['v'], d['t'], d['w'], rest=d['rest'], tag=d['along'])
    if t['jacket'].get('upto'): from_pack('skin', body, lambda q: (np.abs(q[:, :, 0]).min(1) > at['lowerarm_l'][0] - .05) & (np.abs(q[:, :, 0]).max(1) < at['hand_l'][0] - .02))
    d = np.load(os.path.join(TMP, f'legs_{kind}.npz')); lv = d['v'].copy(); ln = normals(lv, d['t']); lv -= ln * (.030 * step(hem + .005, hem + .05, lv[:, 1]))[:, None]; under = lv[d['t']][:, :, 1].min(1) < hem + .09; add('legs', lv, d['t'][under], d['w'], n=ln, rest=d['rest'])
    for p in Gltf(t['feet'] + '.gltf').pieces(): p['v'] = bend(p['v']); from_pack('boot', p, lambda q: q[:, :, 1].max(1) < .17)
    # hard hat: high crown with ribs, a small brim all round and a peak in front
    A, C, y0, H = ax + .021, (zf - zb) / 2 + .023, brow + .012 * S, top + .028 - brow - .012 * S; tilt = (0, y0, zc)
    def hat(u, k, fine=True):
        a = u * 2 * np.pi; sx, cz = np.sin(a), np.cos(a); peak = np.maximum(cz, 0) ** 2.2; o = np.zeros_like(u); r = np.zeros_like(u); y = np.zeros_like(u)
        dome = k >= .3; h = np.clip((k - .3) / .7, 0, 1); r = np.where(dome, np.cos(h * np.pi / 2) ** .70, r); y = np.where(dome, H * np.sin(h * np.pi / 2) ** 1.12, y); wide = .010 + .034 * peak + .006 * np.maximum(-cz, 0)
        b = (k >= .1) & (k < .3); f = np.clip((k - .1) / .2, 0, 1); o = np.where(b, wide * (1 - f) ** .8, o); y = np.where(b, -.007 * (1 - f) - .010 * peak * (1 - f) ** 1.5, y); r = np.where(b, 1, r); c = k < .1; g = np.clip(k / .1, 0, 1); o = np.where(c, wide * g - .016 * (1 - g), o); y = np.where(c, -.0085 - .010 * peak * g + .012 * (1 - g), y); r = np.where(c, 1, r); x, z = sx * (A * r + o), cz * (C * r + o)
        if fine: on = dome & (h > .08); rib = np.maximum(step(.017, .011, np.abs(x)), .7 * step(.007, .003, np.abs(np.abs(x) - .042))) * step(.10, .24, h) * step(-.10, -.02, z + .5 * C); y = y + np.where(on, rib * .0065, 0); gut = np.exp(-((k - .335) / .02) ** 2) * .0035; x, z = x * (1 + gut * 6), z * (1 + gut * 6)
        return turnx(np.stack([x, y0 + y, zc + .004 + z], 1), -6, tilt)
    hv, ht, hu = grid(hat, 120, 60, True); lv, lt, _ = grid(lambda u, k: hat(u, k, False), 13, [0, .1, .3, .47, .66, .84, 1.], True); add('helmet', hv, ht, rigid(len(hv), 'Head'), low=(lv, lt), tag=hu[:, 1])
    # the gold visor of the furnace workers, down over the face: its upper edge sits under the brim of the hat, the lower corners are cut round
    def shield(u, k): a = (u - .5) * 2.7; o = .008 + .034 * np.maximum(np.cos(a), 0) ** 2.2; k = k * (1 - .30 * step(.70, 1.35, np.abs(a))); x = np.sin(a) * (A + o) * (1 - .13 * k ** 1.6); z = np.cos(a) * (C + o) - .020 * k ** 1.6; return turnx(np.stack([x, y0 - .006 - k * .205 * S, zc + .004 + z], 1), -6, tilt)
    hv, ht, hu = grid(shield, 48, 48, down=True); lv, lt, _ = grid(shield, 6, [0, .45, .75, 1.], down=True); add('mask', hv, ht, rigid(len(hv), 'Head'), low=(lv, lt), tag=hu[:, 1])
    def lamp(u, k): a = u * 2 * np.pi; r = np.where(k < .15, .001, np.where(k < .8, .021, .017)); z = np.where(k < .15, .030, np.where(k < .8, .028 * (1 - (k - .15) / .65 * .2), 0.)); return turnx(np.stack([np.cos(a) * r, y0 + H * .52 + np.sin(a) * r, zc + C * .90 + z], 1), -6, tilt)
    hv, ht, hu = grid(lamp, 24, 20, True); lv, lt, _ = grid(lamp, 6, [0, .16, .79, 1.], True); add('lamp', hv, ht, rigid(len(hv), 'Head'), low=(lv, lt), tag=hu[:, 1])
    # goggles pushed up on the hat: a band and two round glasses
    def band(u, k): a = (u - .5) * 4.6; r = 1.035 + .012 * np.sin(k * np.pi); gl_ = np.exp(-(((np.abs(np.sin(a) * A) - .034) / .025) ** 4)) * (np.cos(a) > .5); y = y0 + .030 + (k - .5) * (.024 + .026 * gl_); return turnx(np.stack([np.sin(a) * (A * r + .016 * gl_), y, zc + .004 + np.cos(a) * (C * r + .020 * gl_ * np.sin(np.clip(k, .001, .999) * np.pi) ** .3)], 1), -6, tilt)
    hv, ht, hu = grid(band, 160, 24); lv, lt, _ = grid(band, 11, [0, .5, 1.]); add('goggles', hv, ht, rigid(len(hv), 'Head'), low=(lv, lt), tag=hu[:, 0] + 10 * hu[:, 1])
    # stick of a flare in the right fist: across the palm, out at the thumb
    mid = at['hand_r'] * .30 + at['middle_01_r'] * .70 + np.array([0, -.026, 0])
    def stick(u, k): a = u * 2 * np.pi; r = np.where((k < .02) | (k > .98), .001, .0135 + .003 * (k > .80)); return mid + np.stack([np.cos(a) * r, np.sin(a) * r, k * .30 - .08], 1)
    hv, ht, hu = grid(stick, 16, 40, True); lv, lt, _ = grid(stick, 4, [0, .03, .97, 1.], True); add('stick', hv, ht, rigid(len(hv), 'hand_r'), low=(lv, lt), tag=hu[:, 1])
    nk = skull[(skull[:, 1] < at['neck_01'][1] + .05)]; c0 = np.array([0, at['neck_01'][1] + .012, at['neck_01'][2] + .012]); fat = t['build'][3] * (.9 if t['sex'] == 'Female' else 1)
    def scarf(u, k): a, b = u * 2 * np.pi, k * 2 * np.pi; f = np.maximum(np.cos(a), 0); thick = .024 + .007 * np.sin(a * 3 + 1) + .006 * np.sin(b * 3 + a * 2) + .004 * np.sin(b * 5 - a * 5); return c0 + np.stack([np.sin(a) * (.080 * fat + np.cos(b) * thick), np.sin(b) * thick * 1.35 - .030 * f - .012 * np.cos(a), np.cos(a) * (.088 * fat + np.cos(b) * thick) + .014 * f], 1)
    hv, ht, hu = grid(scarf, 96, 40, True); lv, lt, _ = grid(scarf, 9, 3, True); add('scarf', hv, ht, rigid(len(hv), 'neck_01') * .5 + rigid(len(hv), 'spine_03') * .5, low=(lv, lt), tag=hu[:, 1])
    if 'collar' in t['extra']:
        import bpy
        from mathutils.bvhtree import BVHTree
        from scipy.ndimage import gaussian_filter, map_coordinates
        from scipy.spatial import cKDTree
        d = np.load(os.path.join(TMP, f'sewn_{kind}.npz')); coat = BVHTree.FromPolygons(d['v'].tolist(), d['t'].tolist()); near_ = cKDTree(d['v']); in_ = at['neck_01'] + [0, -.05, .012]; way = lambda a, h: np.stack([np.sin(a) * np.cos(h), np.sin(h), np.cos(a) * np.cos(h)], -1)
        far_ = lambda q: (lambda h: np.nan if h[0] is None else h[3])(coat.ray_cast(in_.tolist(), q.tolist(), .6)); round_ = np.linspace(-np.pi, np.pi, 73); top_ = np.array([next((h for h in np.radians(np.arange(84, 10, -1.)) if far_(way(a, h)) < .16), .8) for a in round_]); top_ = gaussian_filter(top_[:-1], 2, mode='wrap'); top_ = np.append(top_, top_[0]) - .03; brink = lambda a: np.interp((a + np.pi) % (2 * np.pi) - np.pi, round_, top_)
        def lay(a, h, off, soft, loop):          # a sheet over the jacket: a round the neck (0 in front), h how high, off metres above the cloth, stiffer than the cloth below
            r = np.array([far_(q) for q in way(a, h).reshape(-1, 3)]).reshape(a.shape); r = np.where(np.isfinite(r), r, np.nanmedian(r)); r = gaussian_filter(r, soft, mode=('nearest', 'wrap' if loop else 'nearest')); P_ = in_ + way(a, h) * r[..., None]; n_ = np.cross(np.gradient(P_, axis=1), np.gradient(P_, axis=0)); n_ *= np.sign((n_ * way(a, h)).sum(-1, keepdims=True)); return P_ + n_ / np.maximum(np.linalg.norm(n_, axis=-1, keepdims=True), 1e-9) * off[..., None]
        worn_ = lambda v: (lambda dd, j: (d['w'][j] * (1 / (dd + .004))[..., None]).sum(1) / (1 / (dd + .004)).sum(1)[:, None])(*near_.query(v, k=4)); pick_ = lambda G, u, k: np.stack([map_coordinates(G[..., i], [k * (G.shape[0] - 1), u * (G.shape[1] - 1)], order=1, mode='nearest') for i in range(3)], 1)
        # collar: a short lip inside, the fold, then the leaf down to its two points in front
        U_, K_ = np.meshgrid(np.linspace(0, 1, 97), np.linspace(0, 1, 25)); s_ = np.clip((K_ - .2) / .8, 0, 1); lip = np.clip(1 - K_ / .2, 0, 1); b = (U_ - .5) * 2; front = step(.62, 1., np.abs(b)); a = np.pi + b * (np.pi - .10 - .30 * s_ * front); long_ = .34 + .30 * front
        G = lay(a, brink(a) - .10 * lip - s_ * long_, .013 * (1 - lip) - .005 * lip - .004 * s_, (1.5, 3), False); G[..., 1] += .008 * np.exp(-((K_ - .2) / .12) ** 2); hv, ht, hu = grid(lambda u, k: pick_(G, u, k), 96, 24, down=True); lv, lt, _ = grid(lambda u, k: pick_(G, u, k), 8, [0, .2, .55, 1.], down=True); add('collar', hv, ht, worn_(hv), low=(lv, lt), tag=hu[:, 1])
        if 'hood' in t['extra']:          # hood of a heat suit: a soft box round head and hat with a flat front, and a cape that lies on the shoulders
            U_, K_ = np.meshgrid(np.linspace(0, 1, 113), np.linspace(0, 1, 57)); a = U_ * 2 * np.pi; pw = lambda v: np.sign(v) * np.abs(v) ** .72; wide = np.interp(K_, [0, .05, .11, .18, .34, .58, .76], [0, .45, .74, .92, 1., .97, .78]); high_ = np.interp(K_, [0, .05, .11, .18, .34, .58, .76], [top + .068, top + .064, top + .050, top + .022, brow + .012, face['mouth'] - .040, at['neck_01'][1] + .052])
            G = np.stack([pw(np.sin(a)) * wide * (ax + .046), high_, zc + .014 + pw(np.cos(a)) * wide * ((zf - zb) / 2 + .050)], -1); s_ = np.clip((K_ - .70) / .30, 0, 1); cape = lay(a, brink(a) + .05 - s_ * (.62 + .20 * np.cos(a) ** 2), .030 - .008 * s_, (2, 4), True); k_ = step(.02, .40, s_)[..., None]; G = G * (1 - k_) + cape * k_; G = gaussian_filter(G, (1.2, 0, 0), mode='nearest'); G[0] = G[0].mean(0)
            hv, ht, hu = grid(lambda u, k: pick_(G, u, k), 112, 56, True, True); lv, lt, _ = grid(lambda u, k: pick_(G, np.interp(u, np.arange(9) / 8, np.array([34, 76, 118, 160, 200, 242, 284, 326, 394]) / 360) % 1, k), 8, [0, .11, .24, .52, .76, 1.], True, True); hw_ = step(.48, .80, hu[:, 1])[:, None]; add('hood', hv, ht, rigid(len(hv), 'Head') * (1 - hw_) + worn_(hv) * hw_, low=(lv, lt), tag=hu[:, 1])
    ok = set('head hand top legs boot helmet skin'.split()) | set(t['extra'].split()); return [p for p in out if p['part'] in ok], at, face, hem


def put(name, v, f):
    import bpy
    me = bpy.data.meshes.new(name); f = np.asarray(f); me.vertices.add(len(v)); me.vertices.foreach_set('co', np.asarray(v, F).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32)); me.update(calc_edges=True); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def thin_out(v, t, count):
    """Fewer triangles by collapsing edges in Blender."""
    import bpy
    ob = put('x', v, t); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, count / len(t)); m.use_collapse_triangulate = True; me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', v); f = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', f); bpy.data.objects.remove(ob); return v.reshape(-1, 3).astype(np.float64), f.reshape(-1, 3)


def chart(part, c, at, face):
    """Which piece of the pattern a triangle belongs to, by its middle point."""
    x, y, z = c.T; sleeve = np.abs(x) > at['upperarm_l'][0] - .01
    if part in ('head', 'hood'): return (z < face['zc'] - .01).astype(int)
    if part in ('top', 'hand', 'skin'): return np.where(sleeve & (y > at['upperarm_l'][1] - .25), 2 + (x > 0) * 2 + (z < at['lowerarm_l'][2]), (z < at['spine_03'][2] - .035).astype(int))
    if part == 'legs': return (x > 0) * 2 + (z < np.interp(y, [at['foot_l'][1], at['calf_l'][1], at['thigh_l'][1]], [at['foot_l'][2] - .005, at['calf_l'][2] - .01, at['thigh_l'][2] - .01]))
    if part == 'boot': return (x > 0) * 2 + (np.abs(x) > at['foot_l'][0])
    return np.zeros(len(c), int)


def shape(kind):
    import bpy
    from mathutils.bvhtree import BVHTree
    from scipy.spatial import cKDTree
    from scipy.sparse import csr_matrix; from scipy.sparse.csgraph import connected_components
    bpy.ops.wm.read_factory_settings(use_empty=True); P, at, face, hem = parts(kind); V, T, WW, part, chartid = [], [], [], [], []; n0 = 0
    for name in dict.fromkeys(p['part'] for p in P):                                # one light mesh for all pieces of a part
        mine = [p for p in P if p['part'] == name]
        if mine[0]['low'] is not None: lv, lt = mine[0]['low']; k0 = np.where(np.arange(len(lt)) < 26, 0, 1) if name == 'helmet' else chart(name, lv[lt].mean(1), at, face); src, sw = mine[0]['v'], mine[0]['w']
        else:
            bases = [p['base'] if p['base'] is not None else (p['v'], p['t'], p['w']) for p in mine if not (p['base'] is None and p['uv'] is not None)]; src = np.concatenate([b[0] for b in bases]); sw = np.concatenate([b[2] for b in bases]); tt = np.concatenate([b[1] + o for b, o in zip(bases, np.cumsum([0] + [len(b[0]) for b in bases[:-1]]))]); lv, lt = thin_out(src, tt, SHARE[name]); k0 = chart(name, lv[lt].mean(1), at, face)
        used, inv = np.unique(lt, return_inverse=True); lv, lt = lv[used], inv.reshape(-1, 3); dd, j = cKDTree(src).query(lv, k=3); iw = 1 / (dd + 1e-5); V.append(lv); T.append(lt + n0); WW.append((sw[j] * iw[..., None]).sum(1) / iw.sum(1)[:, None]); part.append(np.full(len(lt), IP[name])); chartid.append(k0 + 16 * len(part)); n0 += len(lv)
    V, T, WW, part, chartid = np.concatenate(V), np.concatenate(T), np.concatenate(WW), np.concatenate(part), np.concatenate(chartid)
    # patterns: seams between the charts, flat pieces, upright, packed
    ob = put('low', V, T); me = ob.data; me.uv_layers.new(name='uv'); le = np.empty(len(me.loops), np.int32); me.loops.foreach_get('edge_index', le); le = le.reshape(-1, 3); lo = np.full(len(me.edges), 1 << 30); hi = np.full(len(me.edges), -1)
    for c in range(3): np.minimum.at(lo, le[:, c], chartid); np.maximum.at(hi, le[:, c], chartid)
    me.edges.foreach_set('use_seam', lo != hi); bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.0); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(me.loops) * 2, F); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2).astype(np.float64); r = np.round(uv.reshape(-1, 2) * 1e5).astype(np.int64); u_, inv = np.unique(np.concatenate([T.reshape(-1, 1), r], 1), axis=0, return_inverse=True); inv = inv.reshape(-1, 3); isl = connected_components(csr_matrix((np.ones(len(T) * 2), (np.concatenate([inv[:, 0], inv[:, 0]]), np.concatenate([inv[:, 1], inv[:, 2]]))), shape=(len(u_), len(u_))), directed=False)[1][inv[:, 0]]
    for i in np.unique(isl):
        m = isl == i; q = uv[m].reshape(-1, 2); q = q - q.mean(0); at3 = V[T[m]].reshape(-1, 3); side = np.abs(at3[:, 0]).min() > .2; ys = -np.abs(at3[:, 0]) if side else at3[:, 1]; dirv = np.linalg.lstsq(q, ys - ys.mean(), rcond=None)[0] if np.ptp(ys) > .02 else np.linalg.svd(q, full_matrices=False)[2][0]; dirv = dirv / max(np.linalg.norm(dirv), 1e-9); q = np.stack([q @ np.array([dirv[1], -dirv[0]]), q @ dirv], 1) * SCALE[PARTS[part[m][0]]]; q[:, 0] *= CELL[1] / CELL[0]; uv[m] = q.reshape(-1, 3, 2) + np.array([i % 20 * 3, i // 20 * 3])
    me.uv_layers[0].data.foreach_set('uv', uv.astype(F).ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=False, margin_method='FRACTION', margin=.005, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); uvf = np.empty(len(T) * 6, F); me.uv_layers[0].data.foreach_get('uv', uvf); uv = uvf.reshape(-1, 3, 2)
    log(kind, 'triangles', len(T), {PARTS[i]: int((part == i).sum()) for i in range(len(PARTS)) if (part == i).any()}, 'pieces', len(np.unique(isl)))
    # which texel lies on which triangle
    w_, h_ = CELL; tri = np.full((h_, w_), -1); bary = np.zeros((h_, w_, 3), F); px = uv * np.array([w_, h_])
    for i, q in enumerate(px):
        x0, y0 = np.maximum(np.floor(q.min(0) - 1).astype(int), 0); x1, y1 = np.minimum(np.ceil(q.max(0) + 1).astype(int), [w_, h_]); X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); a, b, c = q; det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9: continue
        l1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / det; l2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / det; l0 = 1 - l1 - l2; m = (np.minimum(np.minimum(l0, l1), l2) > -.0001) & (tri[y0:y1, x0:x1] < 0); tri[y0:y1, x0:x1][m] = i; bary[y0:y1, x0:x1][m] = np.stack([l0, l1, l2], -1)[m]
    ys, xs = np.nonzero(tri >= 0); ti = tri[ys, xs]; bc = bary[ys, xs].astype(np.float64); ln = normals(V, T); pos = (V[T[ti]] * bc[..., None]).sum(1); nor = (ln[T[ti]] * bc[..., None]).sum(1); nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9); tp = part[ti]; log(kind, 'texels', len(ti), round(len(ti) / (w_ * h_), 2))
    # light that reaches every point of the fine mesh: from all sides (ao) and from above (top). The arms hang in life, so they do not shade here
    block = [p for p in P if p['part'] not in ('mask', 'stick', 'lamp', 'scarf', 'hair', 'goggles', 'collar', 'hood')]; off = np.cumsum([0] + [len(p['v']) for p in block[:-1]]); scene = BVHTree.FromPolygons(np.concatenate([p['v'] for p in block]).tolist(), np.concatenate([p['t'] + o for p, o in zip(block, off)]).tolist()); rng = np.random.default_rng(5)
    def light(p, n, cnt=20):
        z = rng.random((len(p), cnt)); a = rng.random((len(p), cnt)) * 2 * np.pi; r = np.sqrt(z); loc = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - z)], -1); t1 = np.cross(n, np.where(np.abs(n[:, :1]) > .8, [[0, 1, 0]], [[1, 0, 0]])); t1 /= np.maximum(np.linalg.norm(t1, axis=1, keepdims=True), 1e-9); t2 = np.cross(n, t1); dr = loc[..., :1] * t1[:, None] + loc[..., 1:2] * t2[:, None] + loc[..., 2:] * n[:, None]
        lim = np.abs(p[:, :1]) > .22; upv = np.where(lim, [[0, 0, 1.]], [[0, 1., .15]]); upv = np.where(lim & (p[:, 1:2] < 1.2), [[0, 1., .15]], upv); up = upv[:, None] + (rng.random((len(p), 10, 3)) - .5) * .9; up /= np.linalg.norm(up, axis=-1, keepdims=True); o = p + n * .006; ao, tp_ = np.zeros(len(p)), np.zeros(len(p)); cast = scene.ray_cast
        for i in range(len(p)): oi = o[i].tolist(); ao[i] = sum(1 if (h := cast(oi, d_, .7)[3]) is None else min(h / .7, 1) ** .6 for d_ in dr[i].tolist()) / cnt; tp_[i] = 1 if lim[i] else sum(cast(oi, d_, .8)[0] is None for d_ in up[i].tolist()) / 10
        return ao, tp_
    k = len(ti); N, R, AO, TOP, TAG, SRC = np.zeros((k, 3)), np.zeros((k, 3)), np.zeros(k), np.zeros(k), np.zeros(k), np.full(k, 1.); COL = np.full((k, 3), .5); TN = np.full((k, 3), .5); TN[:, 2] = 1; TT = np.zeros((k, 3)); TB = np.zeros((k, 3)); pics = {}
    def pic(path):
        from PIL import Image
        if path not in pics: im = Image.open(path).convert('RGB'); im.thumbnail((2048, 2048)); pics[path] = np.asarray(im, F) / 255
        return pics[path]
    for name in dict.fromkeys(p['part'] for p in P):
        m = np.nonzero(tp == IP[name])[0]; mine = [p for p in P if p['part'] == name]; off = np.cumsum([0] + [len(p['v']) for p in mine[:-1]]); pt = np.concatenate([p['t'] + o for p, o in zip(mine, off)]); owner = np.concatenate([np.full(len(p['t']), i) for i, p in enumerate(mine)]); pa = []
        for p in mine:
            s_ = np.arange(len(p['v'])); lim = 3500 if name in ('top', 'legs', 'head') else 900; pick = rng.choice(len(s_), lim, False) if len(s_) > lim else s_; jv, jt, ji = join(p['v'], p['t']); deep = ((smooth(jv, jt, 8)[ji] - p['v']) * p['n']).sum(1) / dict(top=.0034, legs=.0034, scarf=.003, head=.0016, hand=.002).get(name, 9.); fold = 1 - .55 * step(0, 1.2, deep) + .12 * step(0, 1.2, -deep); al = np.stack(light(p['v'][pick], p['n'][pick]), 1); dd, j = cKDTree(p['v'][pick]).query(p['v'], k=min(6, len(pick))); iw = 1 / (dd + .002) ** 2; pa.append((al[j] * iw[..., None]).sum(1) / iw.sum(1)[:, None] * np.stack([fold, np.ones(len(fold))], 1))
        pv, pn, pr, pg, pa = (np.concatenate(x) for x in ([p['v'] for p in mine], [p['n'] for p in mine], [p['rest'] for p in mine], [p['tag'] for p in mine], pa)); pu = np.concatenate([p['uv'] if p['uv'] is not None else np.zeros((len(p['v']), 2)) for p in mine]); ok = np.linalg.norm(np.cross(pv[pt[:, 1]] - pv[pt[:, 0]], pv[pt[:, 2]] - pv[pt[:, 0]]), axis=1) > 1e-10; pt, owner = pt[ok], owner[ok]; tree = BVHTree.FromPolygons(pv.tolist(), pt.tolist()); far = .03 if name in ('top', 'legs') else .02
        o = (pos[m] + nor[m] * far).tolist(); dr = (-nor[m]).tolist(); f = np.zeros(len(m), int); at_ = np.zeros((len(m), 3)); ps = pos[m].tolist(); rc, fn = tree.ray_cast, tree.find_nearest
        for i in range(len(m)):
            h = rc(o[i], dr[i], far * 2)
            if h[0] is None: h = fn(ps[i])
            at_[i] = h[0]; f[i] = h[2]
        q = pt[f]; a, b, c = pv[q[:, 0]], pv[q[:, 1]], pv[q[:, 2]]; n = np.cross(b - a, c - a); nn = (n * n).sum(1); l1 = (np.cross(c - b, at_ - b) * n).sum(1) / nn; l2 = (np.cross(a - c, at_ - c) * n).sum(1) / nn; bb = np.clip(np.stack([l1, l2, 1 - l1 - l2], 1), 0, 1); mixed = lambda x: (x[q] * (bb[..., None] if x.ndim > 1 else bb)).sum(1)
        nm = mixed(pn); back = ((nm * nor[m]).sum(1) < -.2); nm[back] *= -1; N[m] = nm; R[m] = mixed(pr); al = mixed(pa); AO[m], TOP[m], TAG[m] = al[:, 0], al[:, 1], mixed(pg); tuv = mixed(pu); du1, du2 = pu[q[:, 1]] - pu[q[:, 0]], pu[q[:, 2]] - pu[q[:, 0]]; dt = du1[:, 0] * du2[:, 1] - du2[:, 0] * du1[:, 1]; sg = np.where(np.abs(dt) < 1e-14, 1, dt); tang = ((b - a) * du2[:, 1:2] - (c - a) * du1[:, 1:2]) / sg[:, None]; bita = ((c - a) * du1[:, 0:1] - (b - a) * du2[:, 0:1]) / sg[:, None]
        for i, p in enumerate(mine):                                                 # colour and fine relief of the pack's own pictures
            if p['tex'] is None: continue
            w = owner[f] == i; mm = m[w]; uvw = tuv[w] % 1
            for path, to in ((p['tex'][0], COL), (p['tex'][1], TN)):
                if path is None: continue
                im = pic(path); x_, y_ = uvw[:, 0] * im.shape[1] - .5, uvw[:, 1] * im.shape[0] - .5; ix, iy = np.floor(x_).astype(int), np.floor(y_).astype(int); fx, fy = (x_ - ix)[:, None], (y_ - iy)[:, None]; g = lambda a_, b_: im[np.clip(b_, 0, im.shape[0] - 1), np.clip(a_, 0, im.shape[1] - 1)]; to[mm] = (g(ix, iy) * (1 - fx) + g(ix + 1, iy) * fx) * (1 - fy) + (g(ix, iy + 1) * (1 - fx) + g(ix + 1, iy + 1) * fx) * fy
            tn = TN[mm] * 2 - 1; TN[mm] = [.5, .5, 1]; tv, bv_ = tang[w], bita[w]; nn_ = N[mm] / np.maximum(np.linalg.norm(N[mm], axis=1, keepdims=True), 1e-9); tv = tv - (tv * nn_).sum(1)[:, None] * nn_; tv /= np.maximum(np.linalg.norm(tv, axis=1, keepdims=True), 1e-9); bs = np.sign((np.cross(nn_, tv) * bv_).sum(1))[:, None]; bv_ = np.cross(nn_, tv) * np.where(bs == 0, 1, bs); N[mm] = tv * tn[:, :1] - bv_ * tn[:, 1:2] + nn_ * tn[:, 2:]; SRC[mm] = 2 if name != 'head' else 1
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); keep4 = np.argsort(-WW, 1)[:, :4]; kw = np.take_along_axis(WW, keep4, 1); kw /= kw.sum(1, keepdims=True)
    np.savez(os.path.join(TMP, f'low_{kind}.npz'), V=V, T=T, uv=uv, part=part, bones=keep4, weights=kw, J=np.array([at[b] for b in BONES]), xs=xs, ys=ys, tp=tp, pos=pos, N=N, R=R, AO=AO, TOP=TOP, TAG=TAG, COL=COL, SRC=SRC, hem=hem, face=json.dumps({k: np.asarray(x).tolist() for k, x in face.items()})); log(kind, 'baked')


# ---- step 2b: finer bodies for those who stand close to the camera -----------------------------------------------------------------------------

CARE = dict(head=1.9, helmet=4.2, hand=2.4, skin=1.3, scarf=1.2, legs=.42, boot=.35, hair=.5, mask=.8, stick=.8, lamp=.5, goggles=.8, collar=1.0, hood=.6)         # what the eye looks at gets more
MORE = dict(hand=200)          # triangles that the light body gets on top, only in these pieces: a fist of 80 triangles was an open tube
MOST = dict(head=1500, scarf=360)         # and no piece more triangles than this: the folds of a scarf would take them all from the face


def finer(kind, goal=5190, more=None):
    """The light body again, split where it strays most from the fine one and where it bends most (knuckles, elbows). Every new point lies on the fine surface, on the ray that also took its colour, and keeps its place in the pictures. more: only these pieces, by so many triangles, and all others stay as they are (no two pieces share a corner, so a split never leaves its piece)."""
    import bpy, heapq
    from mathutils.bvhtree import BVHTree
    from scipy.spatial import cKDTree
    d = np.load(os.path.join(TMP, f'low_{kind}.npz')); P = parts(kind)[0]; V = [v for v in d['V'].astype(float)]; T = d['T']; part = d['part']; own = np.zeros(len(V), int); own[T.ravel()] = np.repeat(part, 3); N = [n for n in normals(d['V'].astype(float), T)]; tree, src = {}, {}
    for name in dict.fromkeys(p['part'] for p in P): mine = [p for p in P if p['part'] == name]; off = np.cumsum([0] + [len(p['v']) for p in mine[:-1]]); pv = np.concatenate([p['v'] for p in mine]); pt = np.concatenate([p['t'] + o for p, o in zip(mine, off)]); pt = pt[np.linalg.norm(np.cross(pv[pt[:, 1]] - pv[pt[:, 0]], pv[pt[:, 2]] - pv[pt[:, 0]]), axis=1) > 1e-10]; tree[IP[name]] = BVHTree.FromPolygons(pv.tolist(), pt.tolist()); src[IP[name]] = (cKDTree(pv), np.concatenate([p['w'] for p in mine]))
    def settle(p, n, k, most):
        for far in ((.03,) if PARTS[k] in ('top', 'legs') else (.006, .012) if PARTS[k] == 'hand' else (.02,)):          # fingers lie side by side: a long ray would end on the wrong one
            h = tree[k].ray_cast((p + n * far).tolist(), (-n).tolist(), far * 2)
            if h[0] is not None and np.dot(h[1], n) > .1 and np.linalg.norm(np.array(h[0]) - p) < most: return np.array(h[0])
        h = tree[k].find_nearest(p.tolist(), most) if PARTS[k] == 'hand' else (None, None); return np.array(h[0]) if h[0] is not None and np.dot(h[1], n) > .1 else p
    rim = np.full(len(V), 255.); hair = T[part == IP['hair']]
    if len(hair): e, c = np.unique(np.sort(np.concatenate([hair[:, [0, 1]], hair[:, [1, 2]], hair[:, [2, 0]]]), 1), axis=0, return_counts=True); rim[np.unique(e[c == 1])] = 0
    rim = list(rim); bent = np.zeros((len(V), len(BONES))); np.put_along_axis(bent, d['bones'], d['weights'], 1); bent = [w for w in bent]; mine = {IP[n] for n in more or PARTS}; V = [settle(p, n, k, .008) if k in mine else p for p, n, k in zip(V, N, own)]; own = list(own); tris = [list(t) for t in T]; uvs = [u for u in d['uv'].astype(float)]; kind_of = list(part); at = {}; heap = []; count = 0
    for i, t in enumerate(tris):
        for a in range(3): at.setdefault(tuple(sorted((t[a], t[a - 2]))), set()).add(i)
    def middle(e): a, b = e; n = N[a] + N[b]; n = n / max(np.linalg.norm(n), 1e-9); m = (V[a] + V[b]) / 2; l = np.linalg.norm(V[a] - V[b]); return m, settle(m, n, own[a], l * .45), n, l
    def ask(e): m, q, n, l = middle(e); turn = np.abs(bent[e[0]] - bent[e[1]]).sum() / 2; heapq.heappush(heap, (-(np.linalg.norm(q - m) + (.012 + .20 * turn) * l) * CARE.get(PARTS[own[e[0]]], 1.) * (l > .008), e))
    longest = lambda t: max((np.linalg.norm(V[t[a]] - V[t[a - 2]]), tuple(sorted((t[a], t[a - 2])))) for a in range(3))
    for e in list(at):
        if own[e[0]] in mine: ask(e)
    start = len(tris); worn = [int((part == i).sum()) for i in range(len(PARTS))]; most = {n: worn[IP[n]] + k for n, k in more.items()} if more else MOST; goal = start + sum(more.values()) if more else goal
    while len(tris) < goal and heap:
        e = heapq.heappop(heap)[1]
        if e not in at or not at[e] or worn[own[e[0]]] >= most.get(PARTS[own[e[0]]], goal): continue
        while True:                                                                    # never cut a short side while a much longer one is there: no slivers
            l = np.linalg.norm(V[e[0]] - V[e[1]]); other = max(longest(tris[i]) for i in at[e])
            if l > .7 * other[0]: break
            e = other[1]
        m, q, n, _ = middle(e); k = len(V); V.append(q); N.append(n); bent.append((bent[e[0]] + bent[e[1]]) / 2); own.append(own[e[0]]); rim.append((rim[e[0]] + rim[e[1]]) / 2)
        for i in list(at.pop(e)):
            t, u = tris[i], uvs[i]; a = next(j for j in range(3) if t[j] not in e); b, c = (a + 1) % 3, (a + 2) % 3; mid = (u[b] + u[c]) / 2; j = len(tris)
            tris.append([t[a], k, t[c]]); uvs.append(np.stack([u[a], mid, u[c]])); kind_of.append(kind_of[i]); worn[kind_of[i]] += 1; s = tuple(sorted((t[a], t[c]))); at[s].discard(i); at[s].add(j); at.setdefault(tuple(sorted((k, t[c]))), set()).add(j)
            tris[i] = [t[a], t[b], k]; uvs[i] = np.stack([u[a], u[b], mid]); at.setdefault(tuple(sorted((k, t[b]))), set()).add(i); at.setdefault((min(t[a], k), max(t[a], k)), set()).update((i, j))
            for x in (t[a], t[b], t[c]): ask(tuple(sorted((x, k))))
            for x in ((t[a], t[c]), (t[a], t[b])): ask(tuple(sorted(x)))
    V, T, own = np.array(V), np.array(tris), np.array(own); W = np.array(bent); fresh = np.arange(len(V)) >= (len(d['V']) if more else 0)
    for k in np.unique(own[fresh]): m = (own == k) & fresh; dd, j = src[k][0].query(V[m], k=3); iw = 1 / (dd + 1e-5); W[m] = (src[k][1][j] * iw[..., None]).sum(1) / iw.sum(1)[:, None]
    keep4 = np.argsort(-W, 1)[:, :4]; kw = np.take_along_axis(W, keep4, 1); kw /= kw.sum(1, keepdims=True); left = [-h[0] for h in heap if h[1] in at]; log(kind, 'finer', start, '->', len(T), 'triangles, strays at most', round(max(left) * 1000, 1), 'mm'); return dict(V=V, T=T, uv=np.array(uvs), part=np.array(kind_of), bones=keep4, weights=kw, J=d['J'], rim=np.array(rim))


def near():
    """Writes crowd_near.bin: the finer bodies. The game does without them when they are missing."""
    blob, info = [], []
    def store(x): at = sum(map(len, blob)); b = np.ascontiguousarray(x).tobytes(); blob.append(b + b'\0' * (-len(b) % 4)); return at
    for i, k in enumerate(TYPES): d = finer(k); info.append(dict(name=k, **body(store, d, i), rim=store(np.round(d['rim'][d['order']]).astype(np.uint8))))
    head = json.dumps(dict(types=info), separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    with open(os.path.join(OUT, 'crowd_near.bin'), 'wb') as f: f.write(struct.pack('<I', len(head)) + head + b''.join(blob))
    log('crowd_near.bin', os.path.getsize(os.path.join(OUT, 'crowd_near.bin')), 'bytes', {t['name']: t['triangles'] for t in info})


# ---- step 3: movements, all of them put together from the pack's library ----------------------------------------------------------------------

FPS = 30
REST = np.array([0, 0, 0, 1.])
LEGS = [IB[b] for b in BONES if b == 'pelvis' or b.startswith(('thigh', 'calf', 'foot', 'ball'))]; TRUNK = [IB[b] for b in ('spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head')]
def arm(s): return [IB[f'{b}_{s}'] for b in ('clavicle', 'upperarm', 'lowerarm')]
def hand(s): return [IB[f'hand_{s}']] + [IB[f] for f in FINGERS if f.endswith('_' + s)]


def chain(q):
    D = np.zeros_like(q)
    for i in range(len(BONES)): D[..., i, :] = q[..., i, :] if UP[i] < 0 else qmul(D[..., UP[i], :], q[..., i, :])
    return D


def mix(a, b, bones, k, space=False):
    """Pose a with these bones taken over from pose b by k. Where the lowest of them hangs on a bone that stays, it keeps b's direction in space."""
    q, p = a[0].copy(), a[1].copy(); bones = list(bones); src = b[0].copy(); Da, Db = chain(a[0]), chain(b[0])
    for i in bones:
        if UP[i] >= 0 and UP[i] not in bones and (i in TRUNK or space): src[i] = qmul(qinv(Da[UP[i]]), Db[i])
    q[bones] = slerp(q[bones], src[bones], k)
    if 0 in bones: p = p * (1 - k) + b[1] * k
    return q, p


def moves(lib):
    """name -> (seconds, once, function of time -> (pose, height above the ground, open mouth))"""
    still = (np.tile(REST, (len(BONES), 1)), lib.bindp[0] * [1, 1, 1]); at = lib.at; wave = lambda t, T: .5 - .5 * np.cos(2 * np.pi * t / T)
    calm = lambda pose, k=.55: mix(pose, still, LEGS, k); relax = lambda pose, d=6: (np.array([qmul(qmul(qinv(D[UP[i]]), qmul(qaxis([0, 0, 1], (-d if i == IB['upperarm_l'] else d)), D[UP[i]])), q) if i in (IB['upperarm_l'], IB['upperarm_r']) else q for i, q in enumerate(pose[0])]), pose[1]) if (D := chain(pose[0])) is not None else pose; idle = lambda t: relax(calm(at('Idle_Loop', t % 2.5))); guard, aimup, aim, point = at('Punch_Jab', 0), at('Pistol_Aim_Up', 0), at('Pistol_Aim_Neutral', 0), flip(at('Spell_Simple_Idle_Loop', .4)); phone = at('Idle_TalkingPhone_Loop', .6); crouch, hang_ = at('Jump_Start', 0), at('Jump_Loop', .5)
    def up(pose, s, k, out, open_=False):
        """One arm from the guard to straight up, leaning out by some degrees (less than 0: to the middle); closed fist or open hand."""
        g = -1 if s == 'r' else 1; c, u, w = arm(s); pose = mix(pose, guard, arm(s), 1)
        for C_, U_, W_, m in ((qaxis([0, 0, 1], g * 8), qarc([g, 0, 0], [g * .60, .16, .78]), qarc([g, 0, 0], [g * .12, .97, .20]), min(k * 2, 1)), (qaxis([0, 0, 1], g * 20), qmul(qaxis([1, 0, 0], 14), qaxis([0, 0, 1], g * (90 - out))), qmul(qaxis([1, 0, 0], 22), qaxis([0, 0, 1], g * (90 - out * .35))), max(k * 2 - 1, 0))): f = still[0].copy(); f[c], f[u], f[w] = C_, qmul(qinv(C_), U_), qmul(qinv(U_), W_); pose = mix(pose, (f, still[1]), arm(s), m, True)      # first the fist beside the head, then up
        return mix(pose, still if open_ else guard, hand(s), 1)
    def fist(t): u = wave(t, .97); p = idle(t * 1.29); c = at('TreeChopping_Loop', (t + .06) % .966); p = mix(p, c, TRUNK[:3], .42); p = mix(p, c, arm('l') + hand('l'), .55); return up(p, 'r', .48 + .52 * u ** .8, 12), 0, .35 + .6 * u
    def both(t): p = mix(idle(t * 1.25), guard, TRUNK[:3], .4); p = up(p, 'r', .58 + .42 * wave(t, 1.), 22); return up(p, 'l', .56 + .44 * wave(t - .09, 1.), 18), 0, .55 + .4 * wave(t, 1.)
    def clap(t): k = wave(t, .4) ** 1.4; p = mix(idle(t * 1.25), guard, TRUNK[:3], .3); f = mix(mix(guard, aim, arm('l') + arm('r'), .52), still, arm('l') + arm('r'), .02 + .20 * k); p = mix(p, f, arm('l') + arm('r'), 1); return mix(p, still, hand('l') + hand('r'), 1), 0, .3 + .3 * wave(t, 2.)
    def clapup(t): k = wave(t, .5) ** 1.3; p = mix(idle(t * 1.25), guard, TRUNK[:3], .25); p = up(p, 'r', .95, -13 + 26 * k, True); return up(p, 'l', .95, -13 + 26 * k, True), 0, .7
    def jump(t):
        u = (t % .667) / .667; air = np.clip((u - .26) / .50, 0, 1); high = .20 * 4 * air * (1 - air); low = np.exp(-((u - .10) / .13) ** 2) + np.exp(-((u - .90) / .10) ** 2) * .8 + np.exp(-((u - 1.10) / .13) ** 2); fly = np.sin(np.pi * air); p = mix(at('Idle_Loop', t * 1.25 % 2.5), still, LEGS, .5); p = mix(p, crouch, LEGS, .34 * min(low, 1)); p = mix(p, hang_, LEGS, .42 * fly); p = mix(p, guard, TRUNK[:3], .4); p = up(p, 'r', .82 + .18 * fly, 20); return up(p, 'l', .78 + .22 * fly, 24), high, .6 + .4 * fly
    def box_(t): return mix(at('Punch_Jab', t) if t < .867 else at('Punch_Cross', t - .867), idle(t), LEGS, .5), 0, .35 + .4 * float(.12 < t < .45 or 1.1 < t < 1.6)
    def shout(t): k = wave(t, .5); p = idle(t * 1.25); p = mix(p, point, TRUNK[:3], .7); p = mix(p, mix(guard, point, arm('r'), .62 + .38 * k), arm('r'), 1); return mix(p, at('Idle_Talking_Loop', .7), hand('r'), .5), 0, .55 + .45 * k
    def wave_(t): k = wave(t, .7); p = idle(t * 1.19); return up(p, 'r', .95, 4 + 30 * k, True), 0, .5 + .4 * wave(t, 1.05)
    def gasp(t):
        k = step(0, .22, t) * step(2.5, 1.75, t); p = idle(t); h = mix(phone, flip(phone), arm('l') + hand('l'), 1); p = mix(p, at('Hit_Head', min(t, .43)), TRUNK[:3], .8 * step(.5, .1, t)); p = mix(p, at('Hit_Chest', .12), TRUNK[:3], .5 * k); p = mix(p, h, arm('l') + arm('r'), k); return mix(p, still, hand('l') + hand('r'), .7 * k), 0, .75 * k
    def reach(pose, s, to, elbow, along, palm, lift=14, curl=14):
        """One hand laid on a place near the head: `to` in metres from the joint of the head, `elbow` where the elbow points, `along` where the fingers point, `palm` where the palm looks, all in the axes of the chest."""
        g = -1 if s == 'r' else 1; c, u, w = arm(s); h = IB[f'hand_{s}']; q = pose[0].copy(); q[c] = qaxis([0, 0, 1], g * lift); D = chain(q); J = lib.bindp; P = np.zeros((len(BONES), 3)); chest = D[IB['spine_03']]; to, elbow, along, palm = (qrot(chest, np.asarray(v, float)) for v in (to, elbow, along, palm))
        for i in range(1, len(BONES)): P[i] = P[UP[i]] + qrot(D[UP[i]], J[i] - J[UP[i]])
        l1, l2 = np.linalg.norm(J[w] - J[u]), np.linalg.norm(J[h] - J[w]); way = P[IB['Head']] + to - P[u]; far = min(np.linalg.norm(way), (l1 + l2) * .985); way /= np.linalg.norm(way); side = elbow - way * (elbow @ way); side /= np.linalg.norm(side); ca = (l1 * l1 + far * far - l2 * l2) / (2 * l1 * far); up_ = way * ca + side * np.sqrt(max(1 - ca * ca, 0)); low_ = way * far - up_ * l1; low_ /= np.linalg.norm(low_)
        def turn(x0, y0, x1, y1): f0, f1 = (np.stack([x, y - x * (x @ y), np.cross(x, y)], 1) for x, y in ((np.asarray(x0, float), np.asarray(y0, float)), (x1, y1))); f0, f1 = f0 / np.linalg.norm(f0, axis=0), f1 / np.linalg.norm(f1, axis=0); return qmat(f1 @ f0.T)
        out, axis = np.array([g, 0, 0.]), np.cross(up_, low_); U_ = slerp(qarc(out, up_), turn(out, [0, -g, 0], up_, axis), .55); W_ = turn(out, [0, -g, 0], low_, axis); H_ = turn(out, [0, -1, 0], along / np.linalg.norm(along), palm)          # the elbow is a hinge; the shoulder and the elbow share the twist
        q[u], q[w], q[h] = qmul(qinv(D[c]), U_), qmul(qinv(U_), W_), qmul(qinv(W_), H_)
        for f in FINGERS:
            if f.endswith('_' + s): q[IB[f]] = qaxis([0, 0, -g], 0 if f.startswith('thumb') else curl)
        return q, pose[1]
    def lay(pose, s, k, *to, **more): return mix(mix(pose, guard, arm(s) + hand(s), min(k * 2, 1)), reach(pose, s, *to, **more), arm(s) + hand(s), max(k * 2 - 1, 0))          # first the hand beside the chin, then to its place
    def bend(pose, x, y=0, z=0): q = pose[0].copy(); t = qmul(qaxis([0, 1, 0], y / 3), qmul(qaxis([1, 0, 0], x / 3), qaxis([0, 0, 1], z / 3))); q[TRUNK[:3]] = qmul(t, q[TRUNK[:3]]); return q, pose[1]
    def jerk(t, k): p = mix(idle(t), at('Hit_Head', min(t, .43)), TRUNK[:3], .8 * step(.5, .1, t)); return mix(p, at('Hit_Chest', .12), TRUNK[:3], .4 * k)
    def helm(t):          # both hands on the helmet, elbows wide: how could that happen
        k = step(.02, .48, t) * step(2.55, 1.95, t); p = bend(jerk(t, k * .5), k * (-7 + 5 * np.sin(t * 5.2)), k * 5 * np.sin(t * 3.1 + 1)); p = lay(p, 'l', k, [.158, .176, .045], [.9, -.1, .45], [-.60, .66, -.42], [-.72, -.62, 0]); return lay(p, 'r', step(.06, .55, t) * step(2.6, 1.9, t), [-.158, .170, .035], [-.9, -.15, .40], [.60, .66, -.42], [.72, -.62, 0]), 0, .85 * k
    def ward(t):          # turned away, one arm before the eyes, the other hand pushes it all off
        k = step(0, .26, t) * step(2.45, 1.45, t); p = bend(jerk(t, k), -13 * k, -26 * k, 6 * k); p = lay(p, 'l', k, [-.055, .125, .235], [.75, -.45, .5], [-.80, .58, .05], [.05, .12, 1], lift=22); return lay(p, 'r', step(.05, .36, t) * step(2.3, 1.3, t), [-.24, -.21, .34], [-.6, -.8, 0], [.10, .95, .22], [.05, -.22, 1], curl=8), 0, .45 * k
    COVER = ([.080, .000, .178], [.35, -.9, .30], [-.86, .40, -.24], [-.10, -.10, -1])
    def mouth(t):          # one hand over the mouth, the other arm round the belly
        k = step(.03, .40, t) * step(2.6, 1.9, t); p = bend(jerk(t, k * .6), k * (5 + 2 * np.sin(t * 4)), 8 * k); p = lay(p, 'l', k, *COVER); return lay(p, 'r', step(.1, .55, t) * step(2.5, 1.8, t), [.030, -.37, .285], [-.7, -.6, .2], [.97, .05, -.12], [-.10, 0, -1]), 0, .5 * k
    def flare(t):          # whoever holds a burning torch keeps it away from the face
        k = step(.03, .36, t) * step(2.5, 1.7, t); q = calm(flip(at('Idle_Torch_Loop', t % 1.2667))); p = mix(q, jerk(t, k), TRUNK[:3], .8 * k); return lay(bend(p, -4 * k), 'l', k, *COVER), 0, .5 * k
    def back(t):
        u = min(t, 1.06); p = at('Idle_Shield_Break', u); p = mix(idle(t), p, range(len(BONES)), step(0, .06, t) * step(1.6, 1.0, t)); return p, 0, .7 * step(.05, .15, t) * step(1.2, .7, t)
    def chant(t): u = (t % .75) / .75; k = np.interp(u, [0, .16, .34, .62, 1], [1, .96, .46, .32, 1]); p = mix(idle(t * 2.5 / 3.), guard, TRUNK[:3], .35 + .15 * k); return up(p, 'r', k, 12), .0, np.interp(u, [0, .12, .4, .5, .85, 1], [1, 1, .5, .1, .3, 1])
    def pair(t): u = (t % 1.5) / 1.5; k = np.interp(u, [0, .1, .3, .5, .6, .8, 1], [1, .96, .46, 1, .96, .46, 1]); p = mix(idle(t * 2.5 / 3.), guard, TRUNK[:3], .4); p = up(p, 'r', k, 20); return up(p, 'l', np.interp((u - .02) % 1, [0, .1, .3, .5, .6, .8, 1], [1, .96, .46, 1, .96, .46, 1]), 20), 0, np.interp((u * 2) % 1, [0, .2, .7, 1], [1, .6, .1, 1])
    lamp_ = lambda name, T, side: (lambda t: (calm(flip(at(name, t % T)) if side else at(name, t % T)), 0, .12 + .2 * wave(t, T)))
    return dict(stand=(2.5, 0, lambda t: (idle(t), 0, .05)), fold=(2.5, 0, lambda t: (calm(at('Idle_FoldArms_Loop', t % 2.5), .88), 0, .0)), talk=(2.933, 0, lambda t: (calm(at('Idle_Talking_Loop', t % 2.933), .7), 0, .15 + .3 * wave(t, .4888) * wave(t, 2.933))), no=(2.5, 0, lambda t: (calm(at('Idle_No_Loop', t % 2.5), .42), 0, .25 * wave(t, 1.25))), rail=(2.5, 0, lambda t: (at('Idle_Rail_Loop', t % 2.5), 0, .05)), call=(2.5, 0, lambda t: (at('Idle_Rail_Call', t % 2.5), 0, .9 * wave(t, 2.5) ** .5)),
        torch=(2.533, 0, lamp_('Idle_Torch_Loop', 1.2667, 1)), lantern=(2.5, 0, lamp_('Idle_Lantern_Loop', 2.5, 0)), fist=(1.94, 0, fist), both=(2., 0, both), clap=(2., 0, clap), clapup=(2., 0, clapup), jump=(2., 0, jump), box=(1.867, 0, box_), shout=(2., 0, shout), wave=(2.1, 0, wave_), chant=(3., 0, chant), pair=(3., 0, pair), gasp=(2.6, 1, gasp), back=(1.7, 1, back), helm=(2.7, 1, helm), ward=(2.6, 1, ward), mouth=(2.7, 1, mouth), flare=(2.533, 1, flare), walk=(4 / 3, 0, lambda t: (at('Walk_Loop', t % (4 / 3)), 0, .05)))


def movement(lib, low):
    """All movements as tables: turns of all bones, and for every type the place of the hips so that the soles stand on the ground and stay where they are. low: joints, points of the soles and their weights for every type."""
    out = []; anchor = {}
    for name, (T, once, fn) in moves(lib).items():
        n = int(round(T * FPS)); fr = [fn(min(i / n * T, T - (0 if once else 1e-6)) if i < n or once else 0.) for i in range(n + 1)]; q = np.array([f[0][0] for f in fr]); p = np.array([f[0][1] for f in fr]); air = np.array([f[1] for f in fr], float); mouth = np.array([f[2] for f in fr], float); D = chain(q); place, arms, ways = {}, {}, {}
        for i in range(1, n + 1): s = (q[i] * q[i - 1]).sum(-1, keepdims=True) < 0; q[i] = np.where(s, -q[i], q[i])
        for k, (J, sole, W) in low.items():
            size = (J[IB['thigh_l']][1] - J[IB['foot_l']][1]) / (lib.bindp[IB['thigh_l']][1] - lib.bindp[IB['foot_l']][1]); hip = J[0] + (p - lib.bindp[0]) * size; P = np.zeros((n + 1, len(BONES), 3)); P[:, 0] = hip
            for i in range(1, len(BONES)): P[:, i] = P[:, UP[i]] + qrot(D[:, UP[i]], J[i] - J[UP[i]])
            pts = np.zeros((n + 1, len(sole), 3))
            for i in np.nonzero(W.sum(0) > 0)[0]: pts += W[None, :, i, None] * (qrot(D[:, None, i], sole[None] - J[i]) + P[:, None, i])
            feet = (P[:, IB['foot_l']] + P[:, IB['foot_r']]) / 2; hip = hip.copy(); hip[:, 1] += air - pts[:, :, 1].min(1) + .002
            if name in ('rail', 'call'): c = (P[0, IB['lowerarm_l'], 2] + P[0, IB['hand_l'], 2]) / 2; hip[:, 2] -= c; arms[k] = float((P[0, IB['lowerarm_l'], 1] + P[0, IB['hand_l'], 1]) / 2 + hip[0, 1] - P[0, 0, 1])                # z = 0 is the rail
            elif name == 'walk':          # what stands on the ground stays there: the body goes on as fast as the flat sole goes back under it
                w = np.exp((pts[:, :, 1].min(1, keepdims=True) - pts[:, :, 1]) / .006); w = np.minimum(w[1:], w[:-1]); ways[k] = float(np.median(-((pts[1:, :, 2] - pts[:-1, :, 2]) * w).sum(1) / w.sum(1))) * n; hip[:, 2] += np.linspace(0, ways[k], n + 1); hip[:, [0, 2]] += anchor[k][[0, 2]] - feet[:, [0, 2]].mean(0)
            else: anchor.setdefault(k, feet[0]); hip[:, [0, 2]] += anchor[k][[0, 2]] - feet[:, [0, 2]]
            place[k] = np.concatenate([hip, mouth[:, None]], 1).astype(F)
        out.append(dict(name=name, frames=n, time=T, once=bool(once), q=q, place=place, arms=arms, ways=ways))
    return out


# ---- step 4: colours ----------------------------------------------------------------------------------------------------------------------------

def lin(c): return np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4)
def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
def spots(p, size, share):
    """Stains with soft, wandering edges; the grid of the random numbers is turned and bent so that no squares show."""
    p = np.asarray(p, float) / size @ np.array([[.36, .48, -.80], [-.80, .60, 0], [.48, .64, .60]]); p = p + .5 * np.stack([fbm(p * 1.3 + k, 2) for k in (3.1, 17.7, 42.3)], 1)
    return step(1 - share * 2 - .14, 1 - share * 2 + .32, fbm(p, 4) * 1.5)
def patch(u, v, cu, cv, w, h, s=.0018): return box(u, cu - w / 2, cu + w / 2, s) * box(v, cv - h / 2, cv + h / 2, s)
def rim(u, v, cu, cv, w, h, t=.0022): return np.clip(patch(u, v, cu, cv, w, h) - patch(u, v, cu, cv, w - 2 * t, h - 2 * t), 0, 1)
def stitch(d, along, w=.0011): return line(d, w) * step(-.2, .3, np.sin(along * 2 * np.pi / .0075))


def drops(p, count, small, large, seed, share=.5):
    """Oil drops and the burn marks of sparks: round, small, in loose groups."""
    from scipy.spatial import cKDTree
    g = np.random.default_rng(seed); first = p[g.integers(0, len(p), max(int(count * share), 1))]; c = np.concatenate([first, first[g.integers(0, len(first), count - len(first))] + g.normal(0, .035, (count - len(first), 3))]); size = small + (large - small) * g.random(len(c)) ** 3; d, i = cKDTree(c).query(p, k=2); return np.max(step(size[i] * 1.25 + .0012, size[i] * .6, d) * (.55 + .45 * g.random(len(c)))[i], axis=1)


def crests(N, P, near=(2, 5), far=.02):
    """How much the surface bends outward (+) or inward (-) at every texel, from the turn of the normals between neighbours. Pictures of one atlas cell; P is nan where nothing is."""
    out = 0
    for r_ in near:
        k = np.zeros(P.shape[:2]); cnt = np.zeros(P.shape[:2])
        for ax in (0, 1):
            dp = np.roll(P, -r_, ax) - np.roll(P, r_, ax); dn = np.roll(N, -r_, ax) - np.roll(N, r_, ax); l = np.linalg.norm(dp, axis=-1); ok = np.nan_to_num(l, nan=9.) < far * r_; ok &= np.nan_to_num(l) > 1e-5; k[ok] += ((dn * dp).sum(-1)[ok] / l[ok]); cnt += ok
        out = out + k / np.maximum(cnt, 1) / len(near)
    return out


def second(kind, x, y, z, at, hem):
    """The area of the second colour on a jacket, 0 to 1, and its border: bib overalls, leather apron, shoulders, sleeves, cuffs and hem."""
    ax = np.abs(x); ua, la, ha = at['upperarm_l'], at['lowerarm_l'], at['hand_l']; chest, nk = at['spine_03'][1], at['neck_01'][1]; f = z > at['spine_03'][2] - .02; sl = (ax > ua[0] + .005) & (y > ua[1] - .22); al = np.where(ax < la[0], (ax - ua[0]) / (la[0] - ua[0]), 1 + (ax - la[0]) / (ha[0] - la[0])); far = np.full(len(x), 9.)          # far: metres outside of the border, below 0 inside
    if kind == 'shirt':          # bib in front, a narrower piece at the back, two straps, and all round below the waist
        low = np.where(f, chest - .10, chest - .16); wide = np.where(f, .118, .085) + np.maximum(low - y, 0) * 1.5; body = np.maximum(ax - wide, y - np.where(f, chest + .085, chest + .050)); strap = np.maximum(np.abs(ax - np.interp(y, [chest + .05, nk], [.094, .078])) - .019, chest + .02 - y); far = np.where(sl, .05, np.minimum(body, strap))
    elif kind == 'old':          # apron with a strap round the neck and one round the waist
        wide = np.interp(y, [chest - .16, chest - .05, chest + .095], [.24, .165, .105]); apron = np.where(f, np.maximum(ax - wide, y - chest - .095), .05); strap = np.maximum(np.abs(ax - np.interp(y, [chest + .08, nk], [.096, .070])) - .011, chest + .07 - y); waist = np.abs(y - chest + .17) - .010; far = np.where(sl, .05, np.minimum(np.minimum(apron, strap), np.where(f, .05, waist)))
    elif kind == 'big': far = np.where(sl, (al - .46) * (la[0] - ua[0]), np.where(f, chest + .080, chest + .060) - y)          # shoulders
    elif kind == 'woman': far = np.where(sl, .05, -(ax - ua[0] - .005)) * np.where(sl, -1, 1)          # sleeves
    elif kind == 'thin': far = np.where(sl, (1.10 - al) * (ha[0] - la[0]), y - hem - .105)          # lower sleeves and hem
    return step(.0022, -.0022, far), far


def paint(part, r, p, tag, col, src, ao, top, n, at, face, hem, seed, sex, kind):
    """Colour (linear; where tinted: half the multiple of the tint), how much the tint counts (on the jacket it always counts fully: there 0 is the area of the second colour), mark, how far inside the border of a safety vest (.5 = on it, 0 and 1 = 12 mm from it), and the height of seams, pockets and wrinkles as a function of place."""
    x, y, z = r.T; ax = np.abs(x); k = len(r); c = np.full((k, 3), .5); t = np.ones(k); mark = np.zeros(k); vest = np.zeros(k); high = None; q = r + seed * .37; grey = lambda v: np.repeat(np.asarray(v, float)[:, None], 3, 1); up = np.clip(n[:, 1], 0, 1)
    if part in ('head', 'skin'):
        L = lin(col); skin = tag < .5; base = np.clip(L / np.maximum(np.median(L[skin], axis=0), 1e-4), .25, 2.2); c = .5 * base ** .9 * grey(1 + .08 * fbm(q * 60, 3) + .035 * fbm(q * 240, 2)); high = lambda r: .00012 * fbm(r * 420, 2)
        if part == 'head':
            e, zc, s = face['eye'], face['zc'], face['scale']; mo = face['mouth']; f = step(zc + .005, zc + .045, z); men = sex == 'Male'; mul = lambda m, col_: c.__imul__(1 - np.clip(m, 0, 1)[:, None] * (1 - np.array(col_)))
            mul(.95 * np.exp(-((ax - e[0]) / .020) ** 2 - ((y - e[1] - .003) / .0125) ** 2) * f, (.60, .54, .52)); mul(.7 * np.exp(-((ax - e[0] + .004) / .017) ** 2 - ((y - e[1] + .013) / .006) ** 2) * f, (.70, .60, .60)); mul(.5 * line(x, .010) * box(y, mo + .012, mo + .024, .004) * f, (.55, .48, .46))
            brow = box(ax, .011, .050, .005) * line(y - e[1] - .0185 * s - .003 * np.sin(np.clip((ax - .011) / .039, 0, 1) * np.pi), .0052) * f; mul(brow * (.95 if men else .7) * (1 + .4 * fbm(q * 300, 2)), (.16, .13, .11)); mul(.7 * line(y - mo, .0022) * box(ax, 0, .025, .004) * f, (.20, .12, .11)); mul(.55 * np.exp(-(x / .022) ** 4 - ((y - mo) / .0085) ** 2) * f, (.78, .52, .50)); mul(.45 * np.exp(-((ax - .042) / .02) ** 2 - ((y - e[1] + .042) / .02) ** 2) * f + .6 * np.exp(-(x / .014) ** 2 - ((y - e[1] + .043) / .012) ** 2) * f, (1.10, .84, .80)); mul(.45 * line(ax - .024 - .25 * (e[1] - .042 - y), .0035) * box(y, mo - .006, e[1] - .040, .006) * f, (.55, .47, .45))
            if men: beard = step(mo + .016, mo + .002, y + .10 * np.maximum(ax - .03, 0) * -4) * step(face['mouth'] - .085, face['mouth'] - .055, y) * step(zc - .03, zc + .02, z) * (1 - .8 * np.exp(-(x / .02) ** 4 - ((y - mo) / .006) ** 2)); mul(.62 * beard * (.9 + .15 * fbm(q * 420, 2)), (.52, .52, .55))
            mul(step(face['brow'] + .016, face['brow'] + .034, y + .25 * np.maximum(zc - z, 0)) * .8 + step(zc - .02, zc - .05, z) * step(at['neck_01'][1] + .045, at['neck_01'][1] + .07, y) * .75 * (1 - .8 * np.exp(-((ax - .078) / .012) ** 2)), (.22, .19, .17)); soot = spots(q * [1, 1.6, 1], .06, .26) * .42 + spots(q, .022, .12) * .28; mul(soot, (.42, .39, .37)); mul(.6 * step(at['neck_01'][1] + .055, at['neck_01'][1] + .01, y), (.55, .5, .48))
            mark = np.exp(-(x / .021) ** 4 - ((y - mo + .007) / .0155) ** 4) * f; eye = tag > .5; c[eye] = L[eye] * [.85, .85, .85] + [.004, .004, .004]; t[eye] = 0; mark[eye] = 0
        else: mul = lambda m, col_: c.__imul__(1 - np.clip(m, 0, 1)[:, None] * (1 - np.array(col_))); mul(spots(q, .05, .4) * .42 + .35 * step(at['hand_l'][0] - .12, at['hand_l'][0] - .04, ax), (.40, .37, .35))
    elif part == 'hair': s = fbm(q * [420, 90, 420], 3); c = grey(.5 * (.72 + .55 * s)); high = lambda r: .0016 * fbm(r * [420, 90, 420], 2)
    elif part in ('hand',): d = spots(q, .035, .45); c = grey(.5 * (.92 + .30 * fbm(q * 45, 4)) * (1 - .55 * d) * (1 - .25 * line(tag - .5, .06))); high = lambda r: .0011 * fbm(r * 120, 3)
    elif part == 'top':
        ua, la, ha = at['upperarm_l'], at['lowerarm_l'], at['hand_l']; chest, nk = at['spine_03'][1], at['neck_01'][1]; zf = z > at['spine_03'][2] - .02; sl = (ax > ua[0] + .005) & (y > ua[1] - .22); body = ~sl; al = np.where(ax < la[0], (ax - ua[0]) / (la[0] - ua[0]), 1 + (ax - la[0]) / (ha[0] - la[0])); worn = fbm(q * 7, 4)
        def high(r):
            X, Y, Z = r.T; A = np.abs(X); fr = Z > at['spine_03'][2] - .02; b = ~((A > ua[0] + .005) & (Y > ua[1] - .22)); a = np.where(A < la[0], (A - ua[0]) / (la[0] - ua[0]), 1 + (A - la[0]) / (ha[0] - la[0])); h = .0005 * fbm(r * [70, 70, 70] + seed, 3) + .0013 * fbm(r * [22, 34, 22] + seed, 3); far = second(kind, X, Y, Z, at, hem)[1]; h += .0016 * step(.003, -.003, far) - .0016 * line(far + .008, .0016)
            if kind == 'shirt': return h + np.where(b & fr, .0018 * patch(X, Y, 0, chest, .150, .120) + .0030 * patch(A, Y, .094, chest + .062, .040, .034), 0)
            h += np.where(b & fr, .0022 * box(X, -.026, .030, .0015) * (Y < nk - .02) + .0022 * patch(A, Y, .098, chest + .035, .108, .125) + .0020 * patch(A, Y, .098, chest + .080, .114, .040) + .0020 * patch(A, Y, .110, hem + .125, .120, .150), 0); h -= np.where(b, .0022 * line(Y - chest - .125, .0022) * (A < ua[0] - .01) + .0020 * line(A - .165, .002) * (Y < ua[1] - .10), 0); h += np.where(b, .0028 * box(Y, hem - .1, hem + .045, .002), 0) - .0026 * line(A - ua[0] - .012, .0026) * (Y > ua[1] - .16)
            return h + np.where(b, 0, .0024 * box(a, 1.74, 2.2, .01) + .0020 * patch(a, Y, 1.02, la[1], .46, .13, .012) * (Z < la[2]) - .0018 * line(Y - ua[1] + .055, .002)) + .0025 * (Y > nk - .025) * b
        v = 1 + .10 * worn + .05 * fbm(q * 40, 3) + .10 * fbm(q * [420, 150, 420], 2); rub = .62 + .38 * step(-.35, .45, fbm(q * [9, 7, 9] + 5, 4)); dirt = np.clip((step(-.1, .75, fbm(q * [6, 4.5, 6] + 9, 5)) * .34 + step(hem + .20, hem, y) * body * .30 + step(1.35, 1.95, al) * sl * .42 + .34 * np.exp(-((y - hem - .20) / .12) ** 2) * body * zf) * rub + spots(q * [1, .8, 1], .055, .055) * .55 + drops(r, 46, .0022, .011, seed) * .85, 0, 1)
        area, far = second(kind, x, y, z, at, hem); t = 1 - area; v = v * (1 - .55 * line(far, .0030)) * (1 - .30 * step(.022, .0, far) * step(-.001, .001, far)) * (1 - .30 * line(far + .009, .0014))          # its border: a dark edge, a shadow on the cloth beside it, a seam inside
        if kind == 'shirt': v = v * (1 - .45 * np.where(body & zf, rim(x, y, 0, chest, .150, .120, .0028) + line(y - chest - .040, .0022) * (ax < .075), 0)); buckle = np.where(body & zf, patch(ax, y, .094, chest + .062, .034, .028), 0)
        else:
            seams = np.where(body & zf, rim(ax, y, .098, chest + .035, .108, .125) + rim(ax, y, .098, chest + .080, .114, .040) + rim(ax, y, .110, hem + .125, .120, .150) + line(x - .030, .0018) + line(x + .026, .0018), 0) + np.where(body, line(y - chest - .125, .002) + line(y - hem - .045, .002), 0) + line(ax - ua[0] - .012, .0022) + np.where(sl, line(al - 1.74, .009), 0); v = v * (1 - .45 * np.clip(seams, 0, 1)) * (1 + .16 * np.exp(-((ax - .098) / .05) ** 2 - ((y - chest - .06) / .012) ** 2) * zf * body); nails = np.where(body & zf, sum(np.exp(-((x - .006) ** 2 + (y - yy) ** 2) / .0052 ** 2) for yy in np.arange(hem + .02, nk - .03, .098)) + np.exp(-((ax - .098) ** 2 + (y - chest - .066) ** 2) / .0045 ** 2), 0); v = v * (1 - .5 * np.clip(nails, 0, 1))
        c = grey(.5 * v) * (1 - dirt[:, None] * np.array([.52, .55, .60])); dust = up * .10 * step(-.2, .5, fbm(q * 9, 3)); c = c * (1 - dust[:, None]) + dust[:, None] * [.20, .18, .16]
        m = np.zeros(k)
        if kind == 'shirt': c = c * (1 - buckle[:, None]) + buckle[:, None] * .75
        else: b1 = body & (np.abs(y - chest + .070) < .026); b2 = sl & (np.abs(al - .60) < .095); m = np.where(b1, box(y, chest - .096, chest - .044, .0015), np.where(b2, box(al, .505, .695, .006), 0)); mark = m * (.85 + .3 * worn) * (1 - .55 * dirt)
        rim_ = safety(p, at, hem); vest = np.clip(.5 + rim_ / .024, 0, 1); bands = np.where(body, np.maximum(np.maximum(box(y, chest - .096, chest - .044, .0015), box(y, hem + .150, hem + .202, .0015)), box(ax, .104, .146, .0015) * (y > chest - .07)), 0) * step(.002, .006, rim_)
        mark = np.maximum(.54 * m + .46 * np.minimum(mark, 1), .46 * np.minimum(bands * (.85 + .3 * worn) * (1 - .55 * dirt), 1))          # one picture for people with and without a vest. .54 to 1: bands of the jacket itself. 0 to .46: bands that only a vest has
    elif part == 'legs':
        g = lin(col) @ [.3, .6, .1]; base = np.clip(g / max(np.median(g), 1e-5), .7, 1.35) ** .5; kn = at['calf_l'][1]; lx = at['thigh_l'][0]; dirt = np.clip((step(-.1, .75, fbm(q * [7, 5, 7] + 9, 5)) * .34 + .55 * step(.62, .28, y) + .45 * np.exp(-((y - kn - .02) / .07) ** 2) * step(-.02, .05, z)) * (.62 + .38 * step(-.35, .45, fbm(q * 10 + 5, 4))) + spots(q, .05, .06) * .5 + drops(r, 30, .0025, .012, seed + 1) * .8, 0, 1); v = base * (1 + .08 * fbm(q * 9, 4) + .05 * fbm(q * 60, 2) + .10 * fbm(q * [420, 150, 420], 2)); side = line(z - at['calf_l'][2] + .005, .003) * (ax > lx); v *= 1 - .4 * side; v *= 1 + .22 * np.exp(-((y - kn - .02) / .06) ** 2) * step(0, .06, z); c = grey(.5 * v) * (1 - dirt[:, None] * np.array([.42, .47, .54])); high = lambda r: .0010 * fbm(r * [26, 40, 26] + seed, 3) - .0018 * line(r[:, 2] - at['calf_l'][2] + .005, .002) * (np.abs(r[:, 0]) > lx)
    elif part == 'boot': g = lin(col) @ [.3, .6, .1]; base = np.clip(g / max(np.median(g), 1e-5), .4, 2.2) ** .8; d = np.clip(.65 * step(.10, .0, y) + .5 * up + .4 * spots(q, .03, .4), 0, 1) * .55; c = grey(.5 * base * (1 + .3 * fbm(q * 40, 3))) * (1 - d[:, None]) + d[:, None] * np.array([.055, .046, .038]); t = 1 - d * .7
    elif part == 'helmet':
        s = np.clip(sum(line(fbm(q * [30, 55, 30] * f + f * 9, 2) - .05, .010) for f in (1., 1.9)), 0, 1) * step(.0, .35, fbm(q * 13, 2)); d = np.clip(.50 * step(.58, .30, tag) * (.55 + .45 * step(-.4, .5, fbm(q * 22, 4))) + .16 * step(-.1, .6, fbm(q * [14, 9, 14], 4)) + .45 * spots(q * [1, .6, 1], .030, .05) + .7 * drops(r, 26, .0016, .006, seed + 2), 0, 1); c = grey(.5 * (1 + .035 * fbm(q * 14, 3) + .02 * fbm(q * 300, 2))) * (1 - d[:, None] * np.array([.55, .58, .61])); dust = up[:, None] * .16 * step(-.5, .5, fbm(q * 11, 3))[:, None]; c = c * (1 - dust) + dust * np.array([.30, .28, .25]); c = c * (1 - .35 * s[:, None]) + .13 * s[:, None]; under = step(.115, .095, tag); c = c * (1 - under[:, None]) + under[:, None] * .02; t = 1 - under; high = lambda r: .0003 * fbm(r * 60, 2)
    elif part == 'mask': side = (1.35 - np.abs(np.arctan2(x, z - face['zc']))) * .13; edge = np.minimum(np.minimum(side, (1 - tag) * .205), tag * .205 + .001); mark = step(.0075, .0105, edge); s = fbm(q * [30, 90, 30], 3); c = np.array([.86, .52, .16]) * grey(1 + .10 * s) * (1 - .35 * spots(q, .03, .25)[:, None]) * mark[:, None] + grey(.035 * (1 + .4 * s)) * (1 - mark[:, None]); t[:] = 0; high = lambda r: .0004 * fbm(r * [9, 5, 9] + seed, 2)
    elif part == 'collar': v = 1 + .10 * fbm(q * 12, 3) + .10 * fbm(q * [420, 150, 420], 2); d = spots(q, .05, .06) * .5 + .30 * step(-.1, .7, fbm(q * [9, 7, 9], 4)); leaf = (tag - .2) / .8; seam = line(leaf - .90, .022); v = v * (1 - .40 * seam) * (1 - .35 * step(.985, 1., leaf)); c = grey(.5 * v) * (1 - d[:, None] * np.array([.52, .55, .60])) * np.where(leaf < 0, .55, 1)[:, None]; high = lambda r: .0010 * fbm(r * [30, 40, 30] + seed, 3)
    elif part == 'hood':
        ey = face['eye'][1]; w = np.maximum(np.abs(x) - .080, np.abs(y - ey + .010) - .052); f = z > face['zc'] + .05; mark = np.where(f, step(.0015, -.0015, w), 0); fr = np.where(f, step(.017, .014, w), 0) - mark; glass = lambda r: np.where(r[:, 2] > face['zc'] + .05, np.maximum(np.abs(r[:, 0]) - .080, np.abs(r[:, 1] - ey + .010) - .052), .1); high = lambda r: (.0042 * fbm(r * [15, 11, 15] + seed, 3) + .0014 * fbm(r * [52, 40, 52] + seed, 3)) * step(.0, .006, glass(r)) + .003 * step(.017, .013, glass(r)) * step(.0, .003, glass(r))
        c = grey(.5 * (1 + .12 * fbm(q * 14, 3))) * (1 - .45 * spots(q, .05, .10)[:, None] - .25 * line(tag - .60, .006)[:, None]) * (1 - .45 * np.clip(fr, 0, 1)[:, None]); c = c * (1 - mark[:, None]) + mark[:, None] * np.array([.86, .52, .16]) * (1 - .3 * spots(q, .03, .25)[:, None]); t = 1 - mark
    elif part == 'lamp': c = grey(np.where(tag < .16, .55, .035)); mark = step(.17, .14, tag); t[:] = 0
    elif part == 'goggles': y0 = face['brow'] + .012 * face['scale']; w = turnx(r, 6, (0, y0, face['zc'])); g = np.exp(-(((np.abs(w[:, 0]) - .034) / .020) ** 4) - ((w[:, 1] - y0 - .030) / .017) ** 4) * (w[:, 2] > face['zc'] + .04); c = grey(.030 * (1 + .4 * fbm(q * 60, 2))) * (1 - g[:, None]) + g[:, None] * [.012, .010, .006]; t[:] = 0
    elif part == 'stick': c = grey(.5 * (1 + .2 * fbm(q * 80, 2)) * (1 - .8 * step(.74, .82, tag))); mark = step(.80, .84, tag); t = 1 - mark
    elif part == 'scarf': v = .82 + .42 * fbm(q * [70, 30, 70], 3); c = grey(.5 * v) * (1 - .4 * spots(q, .04, .35)[:, None]); high = lambda r: .0030 * fbm(r * [55, 26, 55] + seed, 3)
    if high is not None: e = .0011; h0 = high(r); g = np.stack([high(r + e * np.eye(3)[i]) - h0 for i in range(3)], 1) / e; g = np.clip(g, -1.6, 1.6); g -= (g * n).sum(1)[:, None] * n; n = n - g * .9; n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    return np.clip(c, 0, 1), np.clip(t, 0, 1), np.clip(mark, 0, 1), np.clip(vest, 0, 1), n


def acts(store, low): return [dict(name=m['name'], frames=m['frames'], time=m['time'], once=m['once'], turn=store(np.round(m['q'] * 32767).astype(np.int16)), place=[store(m['place'][k]) for k in low], **({'arm': [round(m['arms'][k], 4) for k in low]} if m['arms'] else {}), **({'way': [round(m['ways'][k], 4) for k in low]} if m['ways'] else {})) for m in movement(Library(), low)]


def save(info, mv, blob):
    head = json.dumps(dict(bones=BONES, up=UP, parts=PARTS, fps=FPS, types=info, moves=mv), separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    with open(os.path.join(OUT, 'crowd.bin'), 'wb') as f: f.write(struct.pack('<I', len(head)) + head + b''.join(blob))


def only_moves():
    """Makes the movements anew and puts them behind the bodies that are already in the file. The soles come from the rounded numbers in there: the turns are the same as with `paint`, the hips lie within .01 mm."""
    raw = open(os.path.join(OUT, 'crowd.bin'), 'rb').read(); n = struct.unpack('<I', raw[:4])[0]; H = json.loads(raw[4:4 + n]); base = 4 + n; blob = [raw[base:base + H['moves'][0]['turn']]]; low = {}; read = lambda kind, at, count, w: np.frombuffer(raw, kind, count * w, base + at).reshape(count, w)
    def store(x): at = sum(map(len, blob)); b = np.ascontiguousarray(x).tobytes(); blob.append(b + b'\0' * (-len(b) % 4)); return at
    for t in H['types']: k = t['points']; V = read(F, t['place'], k, 3); ix = np.nonzero((read(np.uint8, t['part'], k, 1)[:, 0] == IP['boot']) & (V[:, 1] < .05))[0]; W = np.zeros((len(ix), len(BONES))); np.put_along_axis(W, read(np.uint8, t['bones'], k, 4)[ix].astype(int), read(np.uint8, t['weights'], k, 4)[ix] / 255., 1); low[t['name']] = (np.array(t['joints']), V[ix], W)
    save(H['types'], acts(store, low), blob)


def only_bodies():
    """Makes the light bodies anew and puts the movements that are in the file behind them, bit by bit as they were."""
    raw = open(os.path.join(OUT, 'crowd.bin'), 'rb').read(); n = struct.unpack('<I', raw[:4])[0]; H = json.loads(raw[4:4 + n]); was = H['moves'][0]['turn']; blob = []
    def store(x): at = sum(map(len, blob)); b = np.ascontiguousarray(x).tobytes(); blob.append(b + b'\0' * (-len(b) % 4)); return at
    info = [dict(t, **body(store, finer(t['name'], more=MORE), i)) for i, t in enumerate(H['types'])]; on = sum(map(len, blob)) - was; blob.append(raw[4 + n + was:])
    save(info, [dict(m, turn=m['turn'] + on, place=[p + on for p in m['place']]) for m in H['moves']], blob)


def tuck(d):
    """The skin below the collar lies deeper than it was: it came through the jacket when somebody bent over the rail and looked up."""
    V = d['V'].astype(float).copy(); y = d['J'][IB['neck_01']][1]; m = np.unique(d['T'][d['part'] == IP['head']]); V[m] -= normals(V, d['T'])[m] * (.032 * step(y + .050, y - .010, V[m][:, 1]))[:, None]; return V


def drape(d):
    """The scarf lies on the jacket, all round, and moves with it: as a plain ring it went into the chest and came out again."""
    import bpy
    from mathutils.bvhtree import BVHTree
    T, part = d['T'], d['part']; mine, top = np.unique(T[part == IP['scarf']]), T[part == IP['top']]
    if not len(mine): return
    V = d['V'].astype(float).copy(); W = np.zeros((len(V), len(BONES))); np.put_along_axis(W, d['bones'], d['weights'], 1); tree = BVHTree.FromPolygons(V.tolist(), top.tolist()); n = normals(V, T); jacket = normals(V, top); high = V[top][:, :, 1].max()
    for i in mine:
        at, _, f, _ = tree.find_nearest(V[i].tolist()); at = np.array(at); m = jacket[top[f]].mean(0); m /= max(np.linalg.norm(m), 1e-9); over = (V[i] - at) @ m; want = .007 + .017 * step(-.6, .8, n[i] @ m); near = step(high + .012, high - .012, V[i][1])
        if over < want: V[i] += ((at + m * want) - V[i]) * near
        k = near * step(.06, .01, abs(over - want)); W[i] = W[i] * (1 - k) + W[top[f]].mean(0) * k
    b = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, b, 1); d['V'], d['bones'], d['weights'] = V, b, w / w.sum(1, keepdims=True)


def body(store, d, i, S=2048):
    """One body as tables. d['order'] tells afterwards which point of the mesh each entry is."""
    d['V'] = tuck(d); drape(d)
    x0, y0 = i % 3 * CELL[0], i // 3 * CELL[1]; T, uv, part = d['T'], d['uv'], d['part']; u = np.round(np.stack([(x0 + uv[..., 0] * CELL[0]) / S, (y0 + (1 - uv[..., 1]) * CELL[1]) / S], -1) * 65535).astype(int); key = np.concatenate([T.reshape(-1, 1), u.reshape(-1, 2), np.repeat(part, 3)[:, None]], 1); un, inv = np.unique(key, axis=0, return_inverse=True); w = np.round(d['weights'][un[:, 0]] * 255).astype(int); w[:, 0] += 255 - w.sum(1); d['order'] = un[:, 0]
    return dict(points=len(un), triangles=len(T), place=store(d['V'][un[:, 0]].astype(F)), uv=store(un[:, 1:3].astype(np.uint16)), bones=store(d['bones'][un[:, 0]].astype(np.uint8)), weights=store(w.astype(np.uint8)), part=store(un[:, 3].astype(np.uint8)), index=store(inv.reshape(-1).astype(np.uint16)))


DEEP = dict(top=.0034, legs=.0034, scarf=.003, head=.0016, hand=.002)          # how far a crease lies under the smoothed surface when it is fully dark


def calm(kind, d):
    """The light at every texel without the grain of its few rays: the wide shade is made smooth inside each piece of the pattern, the sharp shade of the folds is taken off before and put back after."""
    from scipy.ndimage import gaussian_filter, label, find_objects
    from scipy.spatial import cKDTree
    fold = np.ones(len(d['tp']))
    for name, deep in DEEP.items():
        m = d['tp'] == IP[name]; mine = [p for p in parts(kind)[0] if p['part'] == name] if m.any() else []; at, val = [], []
        for p in mine: jv, jt, ji = join(p['v'], p['t']); low = ((smooth(jv, jt, 8)[ji] - p['v']) * p['n']).sum(1) / deep; at.append(p['v']); val.append(1 - .55 * step(0, 1.2, low) + .12 * step(0, 1.2, -low))
        if mine: dd, j = cKDTree(np.concatenate(at)).query(d['pos'][m], k=3); iw = 1 / (dd + 1e-4); fold[m] = (np.concatenate(val)[j] * iw).sum(1) / iw.sum(1)
    w, h = CELL; grid_ = np.zeros((2, h, w)); full = np.zeros((h, w), bool); ys, xs = d['ys'], d['xs']; grid_[:, ys, xs] = d['AO'] / np.maximum(fold, .3), d['TOP']; full[ys, xs] = True; whose = np.zeros((h, w), int); whose[ys, xs] = d['tp']; isl, n = label(full); done = np.zeros_like(grid_)
    for i, box_ in enumerate(find_objects(isl)):
        m = (isl[box_] == i + 1).astype(float); k = 1. if PARTS[np.bincount(whose[box_][m > 0]).argmax()] in ('top', 'legs', 'scarf', 'helmet', 'collar', 'hood') else .28          # small pieces and faces keep their finer shade
        for a, wide in ((0, 5. * k), (1, 8. * k)): q = gaussian_filter(m, wide); done[a][box_] += np.where(m > 0, gaussian_filter(grid_[a][box_] * m, wide) / np.maximum(q, 1e-6), 0)
    ao, top = done[0][ys, xs] * fold, done[1][ys, xs]; m = d['tp'] == IP['scarf']          # the scarf was measured half inside the jacket: its shade follows from where it faces
    if m.any(): p, n = d['pos'][m], d['N'][m]; way = p - d['J'][IB['neck_01']] - [0, 0, .012]; way[:, 1] = 0; way /= np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-9); out = step(-.7, .5, (n * way).sum(1) + .5 * n[:, 1]); ao[m] = (.30 + .70 * out) * fold[m]; top[m] = step(-.3, .7, n[:, 1]) * .8
    return np.clip(ao, 0, 1), np.clip(top, 0, 1)


def safety(p, at, hem):
    """How far inside the border of a safety vest a place lies, in metres: a V in front that runs out in the closed front, a round neck at the back, wide holes for the arms, closed at the sides. Measured where the cloth is and not along it, so that its folds do not tear the border."""
    x, y, z = p.T; ax = np.abs(x); chest, nk, ua, zc = at['spine_03'][1], at['neck_01'][1], at['upperarm_l'], at['spine_03'][2] - .02; w = step(zc - .03, zc + .03, z)
    front = .894 * (ax - np.clip((y - chest - .02) * .5, -.0045, .078)); back = .05 * (np.hypot(ax / .082, np.minimum(y - nk - .012, 0) / .045) - 1); under = np.clip(ua[1] - .10 - y, 0, .2); arm = (ua[0] - .010 + 1.5 * under - ax) * np.where(under > 0, .555, 1); return np.minimum(np.minimum(front * w + back * (1 - w), arm), y - hem - .023)


def brim(d):
    """The dark underside of a helmet is the underside of the light body itself, its first 26 triangles. Asked for by a ray to the fine helmet it was torn: between its 13 corners the light brim lies inside the round one. What was read on the wrong side takes its light and direction from the nearest place that was read on the right one."""
    from scipy.spatial import cKDTree
    m = np.flatnonzero(d['tp'] == IP['helmet']); w, h = CELL; where = np.full((h, w), -1); where[d['ys'][m], d['xs'][m]] = np.arange(len(m)); low = np.zeros(len(m), bool)
    for a, b, c in d['uv'][np.flatnonzero(d['part'] == IP['helmet'])[:26]] * [w, h]:
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int); X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9: continue
        l1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / det; l2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / det; i = where[y0:y1, x0:x1][np.minimum(np.minimum(l1, l2), 1 - l1 - l2) > -.0001]; low[i[i >= 0]] = True
    read = d['TAG'][m] < .105
    for side in (True, False):
        ok, bad = m[(low == side) & (read == side)], m[(low == side) & (read != side)]
        if len(ok) and len(bad): near = cKDTree(d['pos'][ok]).query(d['pos'][bad])[1]; [d[k].__setitem__(bad, d[k][ok][near]) for k in ('N', 'AO', 'TOP')]
    d['TAG'][m] = np.where(low, 0, np.maximum(d['TAG'][m], .12))


def files(only=False):
    from PIL import Image
    from scipy.ndimage import distance_transform_edt
    types = [k for k in TYPES if os.path.exists(os.path.join(TMP, f'low_{k}.npz'))]; S = 2048; C, M, NM = np.zeros((S, S, 4), F), np.zeros((S, S, 4), F), np.full((S, S, 3), .5, F); NM[..., 2] = 1; full = np.zeros((S, S), bool); blob, info = [], []; pos_ = 0
    def store(x):
        nonlocal pos_
        b = np.ascontiguousarray(x).tobytes(); at = pos_; blob.append(b + b'\0' * (-len(b) % 4)); pos_ += len(blob[-1]); return at
    for i, k in enumerate(types):
        d = dict(np.load(os.path.join(TMP, f'low_{k}.npz'))); brim(d); d['AO'], d['TOP'] = calm(k, d); at = dict(zip(BONES, d['J'])); face = json.loads(str(d['face'])); hem = float(d['hem']); tp = d['tp']; x0, y0 = i % 3 * CELL[0], i // 3 * CELL[1]; row, col = y0 + CELL[1] - 1 - d['ys'], x0 + d['xs']
        for j, name in enumerate(PARTS):
            m = tp == j
            if not m.any(): continue
            c, t, mk, vs, n = paint(name, d['R'][m], d['pos'][m], d['TAG'][m], d['COL'][m], d['SRC'][m], d['AO'][m], d['TOP'][m], d['N'][m], at, face, hem, TYPES[k]['seed'], TYPES[k]['sex'], k); C[row[m], col[m], :3] = srgb(c); C[row[m], col[m], 3] = t; M[row[m], col[m]] = np.stack([d['AO'][m], d['TOP'][m], mk, vs], 1); NM[row[m], col[m]] = n * .5 + .5
        cell = (slice(y0, y0 + CELL[1]), slice(x0, x0 + CELL[0])); at3 = np.full((CELL[1], CELL[0], 3), np.nan); at3[row - y0, col - x0] = d['pos']; bend = crests(NM[cell] * 2 - 1, at3)[row - y0, col - x0]; hard = np.isin(tp, [IP[p] for p in ('top', 'legs', 'hand', 'scarf', 'boot', 'helmet', 'collar', 'hood')]); k_ = np.where(hard, bend, 0) * np.where(tp == IP['helmet'], .4, 1); light_ = 1 + .26 * np.clip(k_, 0, .55) - .38 * np.clip(-k_, 0, .60); C[row, col, :3] = srgb(lin(C[row, col, :3]) * light_[:, None])
        full[row, col] = True; info.append(dict(name=k, size=TYPES[k]['size'], **body(store, finer(k, more=MORE), i), joints=np.round(d['J'], 5).tolist())); log(k, 'painted')
    near = distance_transform_edt(~full, return_distances=False, return_indices=True); C, M, NM = (a[near[0], near[1]] for a in (C, M, NM)); os.makedirs(OUT, exist_ok=True); im = lambda a: Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)); im(C).save(os.path.join(OUT, 'crowd_color.webp'), quality=88, alpha_quality=60, method=4, exact=True); im(NM).save(os.path.join(OUT, 'crowd_normal.webp'), quality=90, method=4); im(M).save(os.path.join(OUT, 'crowd_mask.webp'), quality=88, alpha_quality=90, method=4, exact=True)
    if only: log('pictures', {n: os.path.getsize(os.path.join(OUT, n)) for n in ('crowd_color.webp', 'crowd_normal.webp', 'crowd_mask.webp')}); return
    low = {}
    for k in types: d = np.load(os.path.join(TMP, f'low_{k}.npz')); m = (d['part'] == IP['boot']); ix = np.unique(d['T'][m]); ix = ix[d['V'][ix][:, 1] < .05]; W = np.zeros((len(ix), len(BONES))); np.put_along_axis(W, d['bones'][ix], d['weights'][ix], 1); low[k] = (d['J'], d['V'][ix], W)
    mv = acts(store, low); save(info, mv, blob); log('files', {n: os.path.getsize(os.path.join(OUT, n)) for n in ('crowd.bin', 'crowd_color.webp', 'crowd_normal.webp', 'crowd_mask.webp')}, 'moves', len(mv), 'pictures', sum(m['frames'] for m in mv))


def check():
    """Counts triangles and bytes, and measures how far the feet slide and how fast the hands are in every movement."""
    raw = open(os.path.join(OUT, 'crowd.bin'), 'rb').read(); n = struct.unpack('<I', raw[:4])[0]; H = json.loads(raw[4:4 + n]); base = 4 + n; each = [t['triangles'] for t in H['types']]; B = len(BONES)
    print({t['name']: t['triangles'] for t in H['types']}, 'triangles, 82 people about', round(82 * sum(each) / len(each)), '| bytes', sum(os.path.getsize(os.path.join(OUT, f)) for f in ('crowd.bin', 'crowd_color.webp', 'crowd_normal.webp', 'crowd_mask.webp')))
    for m in H['moves']:
        q = np.frombuffer(raw, np.int16, (m['frames'] + 1) * B * 4, base + m['turn']).reshape(-1, B, 4) / 32767; D = chain(q / np.linalg.norm(q, axis=-1, keepdims=True)); slide = fast = 0
        for k, t in enumerate(H['types']):
            J = np.array(t['joints']); P = np.zeros((len(q), B, 3)); P[:, 0] = np.frombuffer(raw, np.float32, (m['frames'] + 1) * 4, base + m['place'][k]).reshape(-1, 4)[:, :3]
            for i in range(1, B): P[:, i] = P[:, UP[i]] + qrot(D[:, UP[i]], J[i] - J[UP[i]])
            for b in ('foot_l', 'foot_r', 'ball_l', 'ball_r'): f = P[:, IB[b]]; slide = max(slide, np.linalg.norm((f - f.mean(0))[:, [0, 2]], axis=1).max())
            for b in ('hand_l', 'hand_r'): fast = max(fast, np.linalg.norm(np.diff(P[:, IB[b]], axis=0), axis=1).max() * m['frames'] / m['time'])
        print('%-8s %.2f s  feet slide %3.0f mm  fastest hand %.1f m/s' % (m['name'], m['time'], slide * 1000, fast))


def everything():
    """All five bodies, two at a time, each step in its own process because of Blender; then the files."""
    from concurrent.futures import ThreadPoolExecutor
    def one(k): [subprocess.run([sys.executable, os.path.abspath(__file__), job, k], check=True) for job in ('sew', 'shape')]
    with ThreadPoolExecutor(2) as pool: list(pool.map(one, TYPES))
    files(); check()


if __name__ == '__main__':
    os.makedirs(TMP, exist_ok=True); a = sys.argv[1:]
    if not a: everything()
    elif a[0] in ('sew', 'shape'): dict(sew=sew, shape=shape)[a[0]](a[1])
    elif a[0] == 'paint': files(); check()
    elif a[0] == 'moves': only_moves(); check()
    elif a[0] == 'bodies': only_bodies(); check()
    elif a[0] == 'near': near()
    elif a[0] == 'colours': files(True)
    elif a[0] == 'check': check()
    else: sys.exit(__doc__)
