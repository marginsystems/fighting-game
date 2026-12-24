"""Poses from the pack's own movement library, to check the pieces in Python: turn(clip, seconds) gives one matrix per joint that takes bind pose points (our frame) into the pose."""
import struct
from kit import *

DIR = os.path.join(REPO, 'tools/fighters/shared/packs/clips')
_seen = {}


def read(path):
    raw = open(path, 'rb').read(); n = struct.unpack_from('<I', raw, 12)[0]; g = json.loads(raw[20:20 + n]); b = raw[28 + n:]
    def get(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]; t = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(b, t, a['count'] * k, o).reshape(-1, k)
    return g, get


def library():
    if not _seen:
        for f in ('UAL1_Standard.glb', 'UAL2_Standard.glb'):
            g, get = read(os.path.join(DIR, f))
            for a in g['animations']: _seen[a['name']] = (g, get, a)
    return _seen


def quat(q): x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def turn(clip, t=0.):
    g, get, a = library()[clip]; nodes = g['nodes']; pose = {i: [np.array(n.get('translation', [0, 0, 0]), float), np.array(n.get('rotation', [0, 0, 0, 1]), float), np.array(n.get('scale', [1, 1, 1]), float)] for i, n in enumerate(nodes)}
    for c in a['channels']:
        s = a['samplers'][c['sampler']]; k, y = get(s['input'])[:, 0], get(s['output']).astype(float); i = int(np.clip(np.searchsorted(k, t) - 1, 0, max(len(k) - 2, 0))); j = min(i + 1, len(k) - 1); u = 0 if j == i else np.clip((t - k[i]) / (k[j] - k[i]), 0, 1); p, q = y[i], y[j]
        if c['target']['path'] == 'rotation' and p @ q < 0: q = -q
        r = p + (q - p) * u; slot = {'translation': 0, 'rotation': 1, 'scale': 2}[c['target']['path']]; pose[c['target']['node']][slot] = r / np.linalg.norm(r) if slot == 1 else r
    up = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}; world = {}
    def at(i):
        if i not in world: T, q, s = pose[i]; m = np.eye(4); m[:3, :3] = quat(q) * s; m[:3, 3] = T; world[i] = at(up[i]) @ m if i in up else m
        return world[i]
    ix = {n.get('name'): i for i, n in enumerate(nodes)}; d = load('body'); C = np.eye(4); from body import TURN; C[:3, :3] = TURN * d['size']; back = np.linalg.inv(C); names = [b['name'] for b in joints()[0]]
    return np.array([C @ at(ix[n]) @ np.linalg.inv(rest) @ back for n, rest in zip(names, d['rest'])])


def move(v, w, M): return np.einsum('ij,jkl,il->ik', w, M[:, :3], np.c_[v, np.ones(len(v))], optimize=True)


if __name__ == '__main__':
    L = library(); print(len(L), 'clips'); print({n: round(float(max(get(a['samplers'][c['sampler']]['input'])[-1, 0] for c in a['channels'])), 2) for n, (g, get, a) in L.items()})
    d = load('body'); f = tris(d['q']); ims = []
    for n, t in (('Idle_Loop', 0), ('Punch_Jab', .25), ('Punch_Cross', .3), ('Crouch_Idle_Loop', 0), ('Sword_Attack', .5), ('Roll', .5), ('Sprint_Loop', .2), ('Death01', 1.2)):
        if n in L: ims.append(clay(move(d['v'], d['w'], turn(n, t)), f, yaw=60, at=[0, .9, 0], tall=2.3, size=(560, 640)))
        else: print('none', n)
    sheet(ims, os.path.join(REPO, 'shots/clips.jpg'), 4)
