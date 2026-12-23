"""Reads the Quaternius bodies and clips and writes what the game needs from them:
  src/fighter/<who>/skeleton.js   where every joint sits in the rest pose, at the fighter's real size
  src/anim/hands.js               the hands (fist, grip, pinch, loose ...) taken from the clips
Run: uv run --with numpy python tools/anim/pack.py"""
import json, os, struct
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../..'); PACKS = os.path.join(ROOT, 'tools/fighters/shared/packs')
KIND = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1', 5122: '<i2', 5120: 'i1'}


def glb(path): d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; return json.loads(d[20:20 + n]), d[28 + n:]
def gltf(path): j = json.load(open(path)); return j, open(os.path.join(os.path.dirname(path), j['buffers'][0]['uri']), 'rb').read()
def read(j, b, i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; return np.frombuffer(b, KIND[a['componentType']], a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n).astype(float)


def mul(a, b): (x, y, z, w), (X, Y, Z, W) = a, b; return np.array([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z])
def inv(q): return np.array([-q[0], -q[1], -q[2], q[3]])
def turn(q, v): u = np.asarray(q[:3]); v = np.asarray(v, float); return v + 2 * np.cross(u, np.cross(u, v) + q[3] * v)
def basis(x, y, z):
    m = np.stack([x, y, z], 1); K = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0], [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0], [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], m.trace()]]) / 3; w, v = np.linalg.eigh(K); return v[:, -1]
def limb(down, z): y = -np.asarray(down) / np.linalg.norm(down); x = np.cross(y, z); x /= np.linalg.norm(x); return basis(x, y, np.cross(x, y))      # the same as qlimb in src/math.js


# the pack looks along +z with its right hand at -x; a fighter looks along +x with the right hand at +z
FACE = np.array([0, np.sin(np.pi / 4), 0, np.cos(np.pi / 4)])


def rest(j):
    N = j['nodes']; up = {c: i for i, n in enumerate(N) for c in n.get('children', [])}; seen = {}
    def at(i):
        if i not in seen:
            n = N[i]; t, r = np.array(n.get('translation', [0, 0, 0]), float), np.array(n.get('rotation', [0, 0, 0, 1]), float)
            if i in up: p, q = at(up[i]); seen[i] = (p + turn(q, t), mul(q, r))
            else: seen[i] = (t, r)
        return seen[i]
    return {n['name']: (turn(FACE, at(i)[0]), mul(FACE, at(i)[1])) for i, n in enumerate(N) if 'name' in n}


FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']; UP = np.array([0, 1., 0]); SIDE = np.array([0, 0, 1.])
num = lambda v, n=4: '[' + ', '.join(('%.*f' % (n, x)).rstrip('0').rstrip('.').replace('-0.', '-.').replace('0.', '.', 1) if abs(x) < 1 else ('%.*f' % (n, x)).rstrip('0').rstrip('.') for x in (np.round(np.asarray(v, float), n) + 0.)) + ']'


def skeleton(who, body, tall, sole, line):
    j, b = gltf(f'{PACKS}/bodies/body/{body}.gltf'); R = rest(j); top = max(read(j, b, p['attributes']['POSITION'])[:, 1].max() for m in j['meshes'] for p in m['primitives']); k = tall / top; P = lambda n: R[n][0]; d = lambda a, c: (P(a) - P(c)) * k
    hand = limb(turn(R['hand_r'][1], UP), UP); out = [f'// {line}', "import { human } from '../skeleton.js'", '// Made by tools/anim/pack.py from the pack body: metres at real size, right side. size: real size over pack size. sole: thickness of the sole under the bare foot.', 'export const skeleton = human({']
    size = lambda a, c: float(np.linalg.norm(d(a, c)))
    out.append(f"  size: {k:.5f}, sole: {sole}, root: {P('pelvis')[1] * k:.4f}, ankle: {P('foot_r')[1] * k:.4f},")
    out.append('  ' + ', '.join(f'{n}: {num(d(a, c))}' for n, a, c in (('waist', 'spine_01', 'pelvis'), ('spine', 'spine_02', 'spine_01'), ('chest', 'spine_03', 'spine_02'), ('neck', 'neck_01', 'spine_03'), ('head', 'Head', 'neck_01'))) + ',')
    out.append(f"  collar: {num(d('clavicle_r', 'spine_03'))}, shoulder: {num(d('upperarm_r', 'clavicle_r'))}, arm: {size('lowerarm_r', 'upperarm_r'):.4f}, fore: {size('hand_r', 'lowerarm_r'):.4f},")
    out.append(f"  hip: {num(d('thigh_r', 'pelvis'))}, thigh: {size('calf_r', 'thigh_r'):.4f}, shin: {size('foot_r', 'calf_r'):.4f}, toe: {num(d('ball_r', 'foot_r'))},")
    out.append('  hand: { ' + ', '.join(f"{f}: [{', '.join(num(turn(inv(hand), d(f'{f}_0{i}_r', 'hand_r' if i == 1 else f'{f}_0{i - 1}_r'))) for i in (1, 2, 3))}]" for f in FINGERS) + ' },'); out.append('})')
    open(f'{ROOT}/src/fighter/{who}/skeleton.js', 'w').write('\n'.join(out) + '\n')
    even = max(np.abs(P(n) * [1, 1, -1] - P(n[:-2] + '_l')).max() for n in R if n.endswith('_r')); print(who, 'size %.4f' % k, 'left and right differ by %.4f' % even); return R


# name of the hand: clip library, clip, hand, part of the clip
HANDS = {'open': (1, 'Sword_Attack', 'l', .5), 'flat': (2, 'Sword_Heavy_Combo', 'l', .5), 'relax': (1, 'Sword_Idle', 'l', .5), 'fist': (1, 'Punch_Jab', 'r', .5), 'claw': (2, 'Zombie_Scratch', 'l', .5), 'point': (1, 'Interact', 'l', .5), 'grip': (1, 'Idle_Torch_Loop', 'l', .5), 'pinch': (2, 'Farm_PlantSeed', 'r', .5), 'half': (2, 'Hit_Knockback', 'r', .5), 'spread': (1, 'A_TPose', 'r', 0)}


def hands(R):
    lib = {n: glb(f'{PACKS}/clips/UAL{n}_Standard.glb') for n in (1, 2)}; rows = []
    for name, (n, clip, s, part) in HANDS.items():
        j, b = lib[n]; names = [x.get('name') for x in j['nodes']]
        def track(c, joint): a = next(a for a in j['animations'] if a['name'] == c); ch = next(h for h in a['channels'] if h['target']['path'] == 'rotation' and names[h['target']['node']] == joint); return read(j, b, a['samplers'][ch['sampler']]['output'])
        qs = []
        for f in FINGERS:
            for i in (1, 2, 3):
                joint = f'{f}_0{i}_{s}'; t = track(clip, joint); q = t[min(len(t) - 1, int(len(t) * part))]; base = track('A_TPose', joint)[0]; bend = mul(inv(base), q)      # how far the joint is bent, in its own frame
                palm = limb(turn(R[f'hand_{s}'][1], UP), UP if s == 'r' else -UP); C = mul(inv(palm), R[joint][1]); r = mul(mul(C, bend), inv(C)); r = r if s == 'r' else r * [-1, -1, 1, 1]      # the same, seen from the hand; a left hand is mirrored
                qs.append(r / np.linalg.norm(r) * (1 if r[3] >= 0 else -1))
        rows.append(f"  {name}: [{', '.join(num(q) for q in qs)}],")
    open(f'{ROOT}/src/anim/hands.js', 'w').write('// Hands from the Universal Animation Library (Quaternius, CC0). Made by tools/anim/pack.py.\n// Per hand 15 turns against the open rest hand, seen from the right hand: thumb, index, middle, ring, pinky, three joints each.\nexport const SHAPES = {\n' + '\n'.join(rows) + '\n}\n'); print('hands', list(HANDS))


if __name__ == '__main__':
    R = skeleton('mako', 'Superhero_Male_FullBody', 1.96, .022, 'Mako: 1.96 m, 118 kg.'); skeleton('sable', 'Superhero_Female_FullBody', 1.74, .012, 'Sable: 1.74 m, 64 kg.'); hands(R)
