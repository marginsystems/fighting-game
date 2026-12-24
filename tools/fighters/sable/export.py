"""Packs all pieces and textures into public/fighters/sable/sable.glb: the 65 joints of the pack body as they are, everything worn hanging on them,
and the joints of the braid (sim_braid_<row>_0) under the head. A material's mask picture (red: thin flesh, green: sweat, blue: veins) hangs on `extras.mask` as a texture number.
Tangents of the hair pieces run along the strands. The game works out the normals of the face shapes by itself."""
import io, json, os, struct, sys, time
import numpy as np
from PIL import Image
from common import *
import pack as body

OUT = os.environ.get('OUT') or os.path.join(ROOT, 'public/fighters/sable/sable.glb')
ORDER = ['head', 'skin', 'eyes', 'teeth', 'brows', 'hair_cap', 'hair', 'hair_braid', 'hair_ring', 'top', 'leggings', 'wraps', 'gloves', 'strap', 'blades', 'boots', 'guards', 'guards_metal']
# material: [longest side in pixels of colour, normal, orm, mask, webp quality of colour, normal]
SIZES = {'skin_head': (4096, 4096, 2048, 1024, 95, 95), 'skin_body': (4096, 4096, 2048, 1024, 92, 93), 'eyes': (2048, 2048, 2048, 0, 86, 84), 'teeth': (1024, 1024, 1024, 0, 84, 82), 'hair_cards': (2048, 1024, 1024, 0, 84, 82), 'hair_cap': (1024, 1024, 1024, 0, 80, 78), 'hair_braid': (2048, 2048, 2048, 0, 78, 76), 'hair_brows': (1024, 1024, 1024, 0, 84, 82), 'metal_ring': (1024, 1024, 1024, 0, 84, 82)}
MASKED, TWO = {'hair_cards'}, {'hair_cards', 'hair_brows', 'hair_cap'}


class Glb:
    def __init__(self): self.bin = bytearray(); self.j = {'asset': {'version': '2.0', 'generator': 'tools/fighters/sable'}, 'bufferViews': [], 'accessors': [], 'extensionsUsed': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'extensionsRequired': ['KHR_mesh_quantization', 'EXT_texture_webp']}
    def view(self, data, target=None, stride=None):
        while len(self.bin) % 4: self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        self.bin += data; self.j['bufferViews'].append(v); return len(self.j['bufferViews']) - 1
    def acc(self, a, kind, normalized=False, target=34962, bounds=False):
        a = np.ascontiguousarray(a); ct = {np.dtype('f4'): 5126, np.dtype('u4'): 5125, np.dtype('u2'): 5123, np.dtype('u1'): 5121, np.dtype('i1'): 5120, np.dtype('i2'): 5122}[a.dtype]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[kind]
        row = a.itemsize * k; stride = None; flat = a.reshape(len(a), -1)
        if row % 4 and kind != 'SCALAR': pad = np.zeros((len(a), (4 - row % 4) // a.itemsize), a.dtype); flat = np.concatenate([flat, pad], 1); stride = flat.shape[1] * a.itemsize
        d = {'bufferView': self.view(flat.tobytes(), target, stride), 'componentType': ct, 'count': len(a), 'type': kind}
        if normalized: d['normalized'] = True
        if bounds: q = a.reshape(len(a), -1).astype(float); d['min'], d['max'] = q.min(0).tolist(), q.max(0).tolist()
        self.j['accessors'].append(d); return len(self.j['accessors']) - 1
    def few(self, a):
        """a face shape: only the points that move, as whole numbers of 1/32767 m"""
        at = np.nonzero(np.abs(a).max(1) > 0)[0]; d = {'componentType': 5122, 'count': len(a), 'type': 'VEC3', 'normalized': True, 'min': a.min(0).astype(float).tolist(), 'max': a.max(0).astype(float).tolist()}
        if len(at): d['sparse'] = {'count': len(at), 'indices': {'bufferView': self.view(at.astype(np.uint16).tobytes()), 'componentType': 5123}, 'values': {'bufferView': self.view(np.ascontiguousarray(a[at]).tobytes())}}
        self.j['accessors'].append(d); return len(self.j['accessors']) - 1
    def save(self, path):
        while len(self.bin) % 4: self.bin.append(0)
        self.j['buffers'] = [{'byteLength': len(self.bin)}]; js = json.dumps(self.j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(self.bin)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))


def quat(R):
    m = R; t = np.trace(m); q = np.zeros(4)
    if t > 0: s = np.sqrt(t + 1) * 2; q[:] = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(max(1 + m[i, i] - m[j, j] - m[k, k], 1e-12)) * 2; q[i] = s / 4; q[j] = (m[j, i] + m[i, j]) / s; q[k] = (m[k, i] + m[i, k]) / s; q[3] = (m[k, j] - m[j, k]) / s
    return (q / np.linalg.norm(q)).tolist()


def picture(g, path, size, quality, alpha=False):
    im = Image.open(path); im = im.convert('RGBA' if alpha and im.mode == 'RGBA' else 'RGB')
    if max(im.size) > size: im = im.resize((im.width * size // max(im.size), im.height * size // max(im.size)), Image.LANCZOS)
    if min(im.size) < 1024: im = im.resize((max(1024, im.width), max(1024, im.height)), Image.BICUBIC)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=quality, method=4, exact=alpha); g.j.setdefault('images', []).append({'mimeType': 'image/webp', 'bufferView': g.view(b.getvalue()), 'name': os.path.basename(path)[:-4]})
    g.j.setdefault('textures', []).append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(g.j['images']) - 1}}}); return len(g.j['textures']) - 1, b.tell()


def rig(pieces):
    """names, parents and resting places of all joints: the pack's own in their order, then the swinging ones"""
    names, parent, rest = body.joints(); names = list(names); parent = dict(parent); world = {n: np.array(rest[n], float) for n in names}
    for d in pieces.values():
        if 'bn' not in d: continue
        for n, p, m in zip(d['bn'].tolist(), d['bp'].tolist(), d['bm']):
            if n not in world: names.append(n); parent[n] = p; world[n] = np.array(m, float)
    return names, parent, world


def strand(mat):
    """a round hair across the picture, for brows and lashes: normal and occlusion-roughness-metal"""
    u = (np.arange(1024) + .5) / 512 - 1; x = np.repeat(np.sin(u * 1.35)[None], 1024, 0); r = noise(np.stack(np.meshgrid(np.arange(1024) / 1024, np.arange(1024) / 1024 * .15, [.5], indexing='ij'), -1)[:, :, 0].astype(F32), .02, 5, 2).T
    write(os.path.join(TEX, f'{mat}_normal.png'), np.stack([x * .5 + .5, np.full_like(x, .5), np.sqrt(1 - x * x) * .5 + .5], -1)); write(os.path.join(TEX, f'{mat}_orm.png'), np.stack([np.ones_like(r), np.clip(.46 + .08 * r, 0, 1), np.zeros_like(r)], -1))


def material(g, mat):
    c, nn, o, k, qc, qn = SIZES.get(mat, (2048, 2048, 1024, 0, 78, 76)); pbr = {}; m = {'name': mat, 'pbrMetallicRoughness': pbr}; T = lambda s: os.path.join(TEX, f'{mat}_{s}.png'); sizes = []
    if mat == 'hair_brows' and not os.path.exists(T('normal')): strand(mat)
    t, b = picture(g, T('color'), c, qc, Image.open(T('color')).mode == 'RGBA'); pbr['baseColorTexture'] = {'index': t}; sizes.append(b)
    t, b = picture(g, T('normal'), nn, qn); m['normalTexture'] = {'index': t}; sizes.append(b)
    t, b = picture(g, T('orm'), o, 80); pbr['metallicRoughnessTexture'] = {'index': t}; m['occlusionTexture'] = {'index': t}; sizes.append(b)
    if k and os.path.exists(T('mask')): t, b = picture(g, T('mask'), k, 80); m['extras'] = {'mask': t}; sizes.append(b)
    if mat in MASKED: m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .4
    if mat in TWO or mat.startswith('cloth'): m['doubleSided'] = True
    g.j['materials'].append(m); print(f'  {mat}: textures {[round(x / 1e6, 2) for x in sizes]} MB'); return len(g.j['materials']) - 1


def four(w, jn, ix):
    """the four strongest joints of every point"""
    top = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, top, 1).astype(float); z = 4 - top.shape[1]
    if z > 0: top = np.pad(top, ((0, 0), (0, z))); ww = np.pad(ww, ((0, 0), (0, z)))
    ww /= np.maximum(ww.sum(1, keepdims=True), 1e-9); q = np.floor(ww * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1); jt = np.array([ix[a] for a in jn])[top]; jt[q == 0] = 0
    return jt.astype(np.uint8), q.astype(np.uint8)


def whole(f):
    """a piece from the disk, read again if somebody is just saving it"""
    for k in range(20):
        try: d = load(f); return {n: d[n] for n in d}
        except Exception as e: time.sleep(.5); bad = e
    raise bad


def export(only=None):
    known = set(body.joints()[0]); P = {}
    for f in ORDER:
        if (only and f not in only) or not os.path.exists(os.path.join(PIECES, f + '.npz')): continue
        d = whole(f); own = set(d['bn'].tolist()) if 'bn' in d else set()
        if not set(d['jn'].tolist()) <= known | own: print(f'  {f}: hangs on other bones than the pack has, left out'); continue
        P[f] = d
    names, parent, world = rig(P); ix = {n: i for i, n in enumerate(names)}; g = Glb(); g.j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]; nodes = []
    for n in names: m = np.linalg.inv(world[parent[n]]) @ world[n] if parent[n] else world[n]; nodes.append({'name': n, 'translation': m[:3, 3].tolist(), 'rotation': quat(m[:3, :3])})
    for n in names:
        if parent[n]: nodes[ix[parent[n]]].setdefault('children', []).append(ix[n])
    roots = [i for i, n in enumerate(names) if not parent[n]]; ibm = np.stack([np.linalg.inv(world[n]).T for n in names]).astype(F32); g.j['skins'] = [{'joints': list(range(len(names))), 'skeleton': roots[0], 'inverseBindMatrices': g.acc(ibm, 'MAT4', target=None)}]
    mats = {}; g.j['materials'], g.j['meshes'] = [], []; total = 0
    for f, d in P.items():
        mat = str(d['mat']); v, n, uv, tri = d['v'].astype(F32), d['n'], d['uv'], d['f']
        if mat not in mats: mats[mat] = material(g, mat)
        jt, ww = four(d['w'], d['jn'].tolist(), ix); short = lambda a: np.round(np.clip(a, -1, 1) * 32767).astype(np.int16)
        a = {'POSITION': g.acc(v, 'VEC3', bounds=True), 'NORMAL': g.acc(short(n), 'VEC3', True), 'TEXCOORD_0': g.acc(np.round(uv * 65535).astype(np.uint16), 'VEC2', True) if uv.min() >= 0 and uv.max() <= 1 else g.acc(uv.astype(F32), 'VEC2'), 'JOINTS_0': g.acc(jt, 'VEC4'), 'WEIGHTS_0': g.acc(ww, 'VEC4', True)}
        if 'tan' in d: a['TANGENT'] = g.acc(short(d['tan']), 'VEC4', True)
        pr = {'attributes': a, 'indices': g.acc(tri.reshape(-1).astype(np.uint32 if len(v) > 65535 else np.uint16), 'SCALAR', target=34963), 'material': mats[mat]}; me = {'name': f, 'primitives': [pr]}
        if 'mk' in d: pr['targets'] = [{'POSITION': g.few(short(x))} for x in d['md']]; me['extras'] = {'targetNames': d['mk'].tolist()}; me['weights'] = [0] * len(d['mk'])
        g.j['meshes'].append(me); nodes.append({'name': f'{mat}__{f}' if f in names or mat == f else f, 'mesh': len(g.j['meshes']) - 1, 'skin': 0}); roots.append(len(nodes) - 1); total += len(tri); print(f'  {f}: {len(tri)} triangles, {len(v)} points, {mat}')
    g.j['nodes'] = nodes; g.j['scenes'] = [{'nodes': roots}]; g.j['scene'] = 0; g.save(OUT); print('wrote', OUT, round(os.path.getsize(OUT) / 1e6, 2), 'MB', total, 'triangles', len(names), 'joints')


if __name__ == '__main__': export(sys.argv[1:] or None)
