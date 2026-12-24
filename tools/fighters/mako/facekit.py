"""Reads the MIT-licensed ICT-FaceKit once: a scanned average head, 100 shapes of identity, 53 of expression."""
from concurrent.futures import ProcessPoolExecutor
from kit import *

SRC = os.environ.get('FACEKIT', os.path.join(CACHE, 'facekit'))
# rows of q (polygons, not points) of every piece, from the table in FaceKit's README
PARTS = {'face': (0, 9230), 'headneck': (9230, 11144), 'socket': (11144, 13226), 'eyesockL': (13226, 13630), 'eyesockR': (13630, 14034), 'gums': (14034, 17006), 'teeth': (17006, 21496), 'eyeL': (21496, 23094), 'eyeR': (23094, 24692), 'tearL': (24692, 24855), 'tearR': (24855, 25018), 'lashL': (25304, 25844), 'lashR': (25844, 26384)}
SHAPES = ['eyeBlink_L', 'eyeBlink_R', 'eyeSquint_L', 'eyeSquint_R', 'eyeWide_L', 'eyeWide_R', 'jawOpen', 'jawForward', 'mouthSmile_L', 'mouthSmile_R', 'noseSneer_L', 'noseSneer_R', 'mouthUpperUp_L', 'mouthUpperUp_R', 'mouthLowerDown_L', 'mouthLowerDown_R',
          'browInnerUp_L', 'browInnerUp_R', 'browOuterUp_L', 'browOuterUp_R', 'browDown_L', 'browDown_R', 'cheekPuff_L', 'cheekPuff_R', 'cheekSquint_L', 'cheekSquint_R', 'cheekRaiser_L', 'cheekRaiser_R', 'mouthStretch_L', 'mouthStretch_R', 'mouthPress_L', 'mouthPress_R', 'mouthRollLower', 'mouthRollUpper',
          'mouthClose', 'mouthFrown_L', 'mouthFrown_R', 'mouthDimple_L', 'mouthDimple_R', 'mouthShrugLower', 'mouthShrugUpper', 'mouthFunnel', 'mouthPucker']


def points(name): return np.array([l.split()[1:4] for l in open(os.path.join(SRC, 'FaceXModel', name + '.obj')) if l.startswith('v ')], F)
def space(v): return np.stack([v[..., 2], v[..., 1], -v[..., 0]], -1) * .01      # metres, facing +x, his right at +z


def read():
    path = os.path.join(CACHE, 'facekit.npz')
    if os.path.exists(path): return dict(np.load(path))
    vt, q, t = [], [], []
    for l in open(os.path.join(SRC, 'FaceXModel/generic_neutral_mesh.obj')):
        if l.startswith('vt '): vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('f '): c = [x.split('/') for x in l.split()[1:]]; c = (c if len(c) == 4 else c + [c[2]]); q.append([int(x[0]) - 1 for x in c]); t.append([int(x[1]) - 1 for x in c])
    names = ['generic_neutral_mesh'] + [f'identity{i:03d}' for i in range(100)] + SHAPES
    with ProcessPoolExecutor(4) as ex: all_ = np.stack(list(ex.map(points, names)))
    base = all_[0]; d = {'v': space(base), 'identity': space(all_[1:101] - base), 'express': space(all_[101:] - base), 'vt': np.array(vt, F), 'q': np.array(q), 't': np.array(t)}
    np.savez(path, **d); return d


if __name__ == '__main__':
    d = read(); say({k: x.shape for k, x in d.items()})
    f = tris(np.concatenate([d['q'][:11144], d['q'][21496:24692]])); ims = []
    for seed in range(28):
        c = np.random.default_rng(seed).normal(0, 1.0, 100); v = d['v'] + np.tensordot(c, d['identity'], 1); ims.append(clay(v, f, yaw=28, pitch=2, at=[.03, -.01, 0], tall=.34, size=(300, 380)))
    sheet(ims, os.path.join(REPO, 'shots/faces.jpg'), 7)
