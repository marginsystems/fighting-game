"""Step 1. The body of the pack: Quaternius' Superhero_Male_FullBody (CC0) with its mesh, layout, weights and 65 joints as they are.
Only turned to look along +x and brought to his size, so that all steps work in metres of the real man. The last step turns it back into the pack's own size."""
import sys
from kit import *

PACK = os.path.join(REPO, 'tools/fighters/shared/packs/bodies/body')
TALL = 1.90          # his height without boots and hair
TURN = np.array([[0, 0, 1.], [0, 1, 0], [-1, 0, 0]])      # pack: looks along +z, his left at +x. Here: looks along +x, his right at +z


def read(name='Superhero_Male_FullBody'):
    g = json.load(open(os.path.join(PACK, name + '.gltf'))); raw = open(os.path.join(PACK, g['buffers'][0]['uri']), 'rb').read()
    def get(i):
        a, v = g['accessors'][i], g['bufferViews'][g['accessors'][i]['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]; t = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]
        return np.frombuffer(raw, t, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
    return g, get


def bones(g, get):
    """Names, parents and rest places (place, turn) of the 65 joints, in the pack's own space."""
    sk = g['skins'][0]; up = {c: i for i, n in enumerate(g['nodes']) for c in n.get('children', [])}; names = [g['nodes'][j]['name'] for j in sk['joints']]; inv = get(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); M = np.linalg.inv(inv)
    return names, [names.index(g['nodes'][up[j]]['name']) if up.get(j) in sk['joints'] else -1 for j in sk['joints']], M


def quads(tri):
    """The exporter cut every square into two neighbours in the list: joins them again. A lone triangle repeats its last corner."""
    out, i = [], 0
    while i < len(tri):
        a = list(tri[i]); b = list(tri[i + 1]) if i + 1 < len(tri) else []; both = [x for x in a if x in b]
        if len(both) == 2 and len(set(a + b)) == 4:
            k = [x for x in a if x not in both][0]; j = a.index(k); far = [x for x in b if x not in both][0]; out.append([a[j], a[(j + 1) % 3], far, a[(j + 2) % 3]]); i += 2
        else: out.append(a + [a[2]]); i += 1
    return np.array(out)


def frames(names, P, J):
    """Directions of every joint the way our steps think: -y runs along the limb, x is its front (for the hand: the thumb's side), z = x cross y. The joints themselves stay as the pack has them."""
    ix = {n: i for i, n in enumerate(names)}; R = np.repeat(np.eye(3)[None], len(names), 0); X = np.array([1., 0, 0]); at = lambda n: P[ix[n]]
    def put(n, to, front): y = -unit(at(to) - at(n)); x = unit(front - y * (front @ y)); R[ix[n]] = np.stack([x, y, np.cross(x, y)], 1)
    for s in 'lr':
        put(f'upperarm_{s}', f'lowerarm_{s}', X); put(f'lowerarm_{s}', f'hand_{s}', X); wide = at(f'index_01_{s}') - at(f'pinky_01_{s}'); put(f'hand_{s}', f'middle_01_{s}', wide)
        for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
            side = J[ix[f'{f}_01_{s}']][:, 0]; side = side * np.sign(side @ (wide if f != 'thumb' else at(f'thumb_01_{s}') - at(f'index_01_{s}') + 1e-3))
            for j, k in (('01', '02'), ('02', '03'), ('03', '04_leaf')): put(f'{f}_{j}_{s}', f'{f}_{k}_{s}', side)
            R[ix[f'{f}_04_leaf_{s}']] = R[ix[f'{f}_03_{s}']]
        put(f'thigh_{s}', f'calf_{s}', X); put(f'calf_{s}', f'foot_{s}', X)
    return R


# how much thicker than the pack's man: front to back and sideways, at the start and the end of each joint's stretch
THICK = {'pelvis': (1.26, 1.18, 1.36, 1.26), 'spine_01': (1.42, 1.32, 1.42, 1.32), 'spine_02': (1.38, 1.28, 1.27, 1.20), 'spine_03': (1.24, 1.17, 1.16, 1.10), 'clavicle': (1.16, 1.12, 1.16, 1.12), 'neck_01': (1.24, 1.34, 1.16, 1.30), 'Head': (1.06, 1.12, 1., 1.),
         'upperarm': (1.26, 1.28, 1.30, 1.28), 'lowerarm': (1.24, 1.24, 1.26, 1.22), 'hand': (1.10, 1.22, 1.08, 1.16), 'finger': (1.14, 1.14, 1.12, 1.12), 'thumb': (1.14, 1.14, 1.12, 1.12), 'thigh': (1.24, 1.22, 1.20, 1.20), 'calf': (1.14, 1.14, 1.16, 1.16), 'foot': (1.05, 1.12, 1.05, 1.12), 'ball': (1.05, 1.12, 1.05, 1.12)}


def heavier(v, w, names, up, P, R):
    """The same man, 40 kilos heavier: every joint's flesh grows around the axis of its bone, blended by the skin weights. Joints and points along the bones stay."""
    ix = {n: i for i, n in enumerate(names)}; out = np.zeros_like(v); kid = {}
    for i, u in enumerate(up):
        if u >= 0 and names[i] != 'clavicle_r' and names[i] != 'clavicle_l': kid.setdefault(names[u], i)
    for i, n in enumerate(names):
        m = w[:, i] > 0
        if not m.any(): continue
        base = n[:-2] if n[-2:] in ('_l', '_r') else n; f = base.split('_')[0]; k = THICK.get(base) or THICK.get(f) or THICK['finger']; trunk = base.split('_')[0] in ('pelvis', 'spine', 'neck', 'Head', 'root', 'clavicle')
        if trunk:            # around an upright axis through the middle of the trunk
            q = v[m].copy(); axis = np.interp(q[:, 1], [.95, 1.12, 1.25, 1.36, 1.50, 1.60, 1.70, 1.80], [-.020, .000, .002, -.012, -.030, -.040, -.018, .0]); lo = P[i][1]; hi = {'pelvis': 1.12, 'spine_01': 1.26, 'spine_02': 1.37, 'spine_03': 1.56, 'neck_01': 1.68, 'Head': 1.78}.get(base, lo + .1); t = smooth(0, 1, (q[:, 1] - lo) / (hi - lo))
            q[:, 0] = axis + (q[:, 0] - axis) * (k[0] + (k[2] - k[0]) * t); q[:, 2] *= k[1] + (k[3] - k[1]) * t
        else:
            q = (v[m] - P[i]) @ R[i]; L = np.linalg.norm(P[kid[n]] - P[i]) if n in kid else .1; t = np.clip(-q[:, 1] / L, 0, 1); q[:, 0] *= k[0] + (k[2] - k[0]) * t; q[:, 2] *= k[1] + (k[3] - k[1]) * t; q = q @ R[i].T + P[i]
        out[m] += w[m, i:i + 1] * q
    return out


def girths(v, w, names, P):
    ix = {n: i for i, n in enumerate(names)}; from scipy.spatial import ConvexHull
    def ring(o, d, dom):
        o, d = np.array(o, float), unit(np.array(d, float)); m = np.isin(w.argmax(1), [ix[x] for x in dom]) & (np.abs((v - o) @ d) < .014); a = unit(np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0])); b = np.cross(d, a); p = np.stack([(v[m] - o) @ a, (v[m] - o) @ b], 1); return f'{np.ptp(p[:, 0]):.3f} x {np.ptp(p[:, 1]):.3f} around {ConvexHull(p).area:.2f}'
    U = [0, 1., 0]; T = ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r', 'thigh_l', 'thigh_r'); A, E, H, K, L, N = (P[ix[x + '_r']] for x in ('upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot')); mid = lambda a, b, t: a * (1 - t) + b * t
    for n, o, d, dom in (('chest', [0, 1.42, 0], U, T), ('belly', [0, 1.18, 0], U, T), ('hips', [0, 1.0, 0], U, T), ('neck', [0, 1.645, 0], U, ('neck_01', 'Head')), ('upper arm', mid(A, E, .5), E - A, ('upperarm_r',)), ('forearm', mid(E, H, .25), H - E, ('lowerarm_r',)), ('wrist', mid(E, H, .95), H - E, ('lowerarm_r', 'hand_r')), ('thigh', mid(K, L, .35), L - K, ('thigh_r',)), ('calf', mid(L, N, .3), N - L, ('calf_r',))): print(f'  {n:10s}', ring(o, d, dom))


def main():
    g, get = read(); names, up, M = bones(g, get); p = g['meshes'][[m['name'].startswith('Sphere') for m in g['meshes']].index(True)]['primitives'][0]; A = p['attributes']
    v, uv, tri = get(A['POSITION']).astype(float), get(A['TEXCOORD_0']).astype(float), get(p['indices']).reshape(-1, 3).astype(int); ji, jw = get(A['JOINTS_0']), get(A['WEIGHTS_0']); w = np.zeros((len(v), len(names))); np.add.at(w, (np.arange(len(v))[:, None], ji), jw); w /= w.sum(1, keepdims=True)
    size = TALL / v[:, 1].max(); say('pack height', v[:, 1].max().round(4), 'scale', round(size, 5), 'points', len(v), 'triangles', len(tri))
    _, one, inv = np.unique(np.round(v, 5), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); _, t1, tinv = np.unique(np.round(uv, 6), axis=0, return_index=True, return_inverse=True); tinv = tinv.reshape(-1)
    Q = quads(tri); q, t = inv[Q], tinv[Q]; v, w = v[one] @ TURN.T * size, w[one]; P = M[:, :3, 3] @ TURN.T * size; J = np.array([TURN @ (m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0)) for m in M]); R = frames(names, P, J)
    big = heavier(v, w, names, up, P, R); girths(v, w, names, P); print(' heavier'); girths(big, w, names, P)
    json.dump([{'name': n, 'parent': names[u] if u >= 0 else None} for n, u in zip(names, up)], open(os.path.join(CACHE, 'bones.json'), 'w')); save('body', v=big, v0=v, vt=uv[t1], q=q, t=t, w=w, P=P, R=R, J=J, size=size, rest=M)
    f = tris(q); sheet([clay(x, f, yaw=y, at=[0, .97, 0], tall=2.05, size=(760, 900)) for x in (v, big) for y in (0, 50, 90, 180)] + [clay(big, f, yaw=y, pitch=p_, at=[.0, 1.40, 0], tall=.95, size=(760, 760)) for y, p_ in ((0, 0), (45, 5), (180, 0), (90, 0))], os.path.join(REPO, 'shots/pack.jpg'), 4)


if __name__ == '__main__': main()
