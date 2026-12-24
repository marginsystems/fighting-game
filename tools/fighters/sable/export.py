"""Packs all pieces and textures into public/fighters/sable/sable.glb: the 65 joints of the pack body as they are, everything worn hanging on them,
and the joints of the braid (sim_braid_<row>_0) under the head. A material's mask picture (red: thin flesh, green: sweat, blue: veins) hangs on `extras.mask` as a texture number.
Tangents of the hair pieces run along the strands. The game works out the normals of the face shapes by itself."""
import io, json, os, struct, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from common import *
import pack as body

OUT = os.environ.get('OUT') or os.path.join(ROOT, 'public/fighters/sable/sable.glb')
ORDER = ['head', 'skin', 'nails', 'eyes', 'teeth', 'hair_cap', 'stubble', 'brows', 'lashes', 'hair', 'hair_braid', 'hair_ring', 'top', 'leggings', 'wraps', 'gloves', 'strap', 'blades', 'boots', 'soles', 'guards', 'guards_metal']
# material: (longest side in pixels of colour, normal, orm, mask, webp quality of colour, normal). Body and eyes are twice as wide as tall, the braid twice as tall as wide. As large as somebody can see it on her: src/fighter/sable/index.js makes the smallest ones smaller still, but under 1024 check_glb.py complains
SIZES = {
    'skin_head': (4096, 4096, 2048, 1024, 93, 88), 'skin_body': (2048, 4096, 2048, 1024, 92, 90), 'skin_nails': (1024, 1024, 1024, 0, 86, 84), 'eyes': (2048, 2048, 2048, 0, 86, 84), 'teeth': (1024, 1024, 1024, 0, 84, 82),
    'hair_cards': (2048, 1024, 1024, 0, 84, 82), 'hair_cap': (1024, 1024, 1024, 0, 80, 78), 'hair_shaved': (1024, 1024, 1024, 0, 60, 78), 'hair_braid': (2048, 2048, 2048, 0, 80, 78), 'metal_ring': (1024, 1024, 1024, 0, 84, 82),
    'cloth_top': (2048, 2048, 1024, 0, 90, 91), 'cloth_leggings': (3072, 3072, 1024, 0, 88, 88), 'cloth_wraps': (1024, 2048, 1024, 0, 88, 80), 'leather_gloves': (2048, 2048, 1024, 0, 88, 86), 'leather_strap': (1024, 1024, 1024, 0, 90, 90),
    'leather_boots': (2048, 2048, 1024, 0, 88, 86), 'leather_guards': (2048, 2048, 1024, 0, 84, 88), 'metal_guards': (1024, 1024, 1024, 0, 90, 90), 'metal_blades': (1024, 1024, 1024, 0, 86, 84),
}
MASKED, TWO = {'hair_cards': .4, 'hair_shaved': .5}, {'hair_cards', 'hair_cap', 'hair_brow', 'hair_lash'}
SAME = {'hair_shaved': 'hair_cap', 'hair_brow': 'hair_cap', 'hair_lash': 'hair_cap', 'leather_soles': 'leather_boots'}          # whose pictures a material uses when it has none of its own. The first three are stencils: they only show the game where to grow hairs. The soles lie in the pictures of the boots


class Glb:
    def __init__(self): self.made = {}; self.bin = bytearray(); self.j = {'asset': {'version': '2.0', 'generator': 'tools/fighters/sable'}, 'bufferViews': [], 'accessors': [], 'extensionsUsed': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'extensionsRequired': ['KHR_mesh_quantization', 'EXT_texture_webp']}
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


def covered(laid, w, h):
    """the dots of a picture that lie under a triangle. laid: [(uv, triangles)]"""
    from scipy.ndimage import binary_dilation
    im = Image.new('L', (w, h)); d = ImageDraw.Draw(im)
    for uv, tri in laid:
        for a, b, c in uv[tri] * (w, h) - .5: d.polygon([tuple(a), tuple(b), tuple(c)], fill=255, outline=255)
    return binary_dilation(np.asarray(im) > 0)


def wash(a, inside, near=4):
    """Outside of the covered dots nobody looks. Right beside them their nearest neighbour goes on, further out follows a soft wash: hard stripes there would cost as much room in the file as the cloth itself, and shine through from far away"""
    from scipy.ndimage import distance_transform_edt
    dist, (iy, ix) = distance_transform_edt(~inside, return_indices=True); close = dist <= near; out = a[iy, ix].astype(F32) * close[..., None]; steps = [(out, close.astype(F32))]
    while min(steps[-1][1].shape) > 1: c, m = steps[-1]; H, W = m.shape[0] // 2 * 2, m.shape[1] // 2 * 2; s = lambda x: (x[:H:2, :W:2] + x[1:H:2, :W:2] + x[:H:2, 1:W:2] + x[1:H:2, 1:W:2]) / 4; steps.append((s(c), s(m)))
    c, m = steps[-1]; low = c / np.maximum(m, 1e-9)[..., None]
    for c, m in steps[-2::-1]: up = np.stack([np.asarray(Image.fromarray(low[..., k]).resize(m.shape[::-1], Image.BILINEAR)) for k in range(low.shape[2])], -1); k = np.minimum(m * 4, 1)[..., None]; low = up * (1 - k) + c / np.maximum(m, 1e-9)[..., None] * k
    return np.where(close[..., None], out, low)


def squeeze(path, size, quality, alpha, laid):
    """a picture as WebP, as large as asked for"""
    im = Image.open(path); im = im.convert('RGBA' if alpha and im.mode == 'RGBA' else 'RGB')
    if max(im.size) > size: im = im.resize((im.width * size // max(im.size), im.height * size // max(im.size)), Image.LANCZOS)
    if min(im.size) < 1024: im = im.resize((max(1024, im.width), max(1024, im.height)), Image.BICUBIC)
    if laid and im.mode == 'RGB': im = Image.fromarray(np.clip(wash(np.asarray(im), covered(laid, *im.size)) + .5, 0, 255).astype(np.uint8))
    b = io.BytesIO(); im.save(b, 'WEBP', quality=quality, method=6, exact=alpha); return b.getvalue()


def picture(g, path, data):
    g.j.setdefault('images', []).append({'mimeType': 'image/webp', 'bufferView': g.view(data), 'name': os.path.basename(path)[:-4]}); g.j.setdefault('textures', []).append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(g.j['images']) - 1}}}); return len(g.j['textures']) - 1


def rig(pieces):
    """names, parents and resting places of all joints: the pack's own in their order, then the swinging ones"""
    names, parent, rest = body.joints(); names = list(names); parent = dict(parent); world = {n: np.array(rest[n], float) for n in names}
    for d in pieces.values():
        if 'bn' not in d: continue
        for n, p, m in zip(d['bn'].tolist(), d['bp'].tolist(), d['bm']):
            if n not in world: names.append(n); parent[n] = p; world[n] = np.array(m, float)
    return names, parent, world


def source(mat, s): return next((q for q in (os.path.join(TEX, f'{x}_{s}.png') for x in (mat, SAME.get(mat, mat))) if os.path.exists(q)), '')


def wanted(P):
    """every picture of the pieces P once, with everything squeeze() needs. The stencils of the hair and the hair itself are used up to the edge and stay as they are"""
    W = {}
    for mat in dict.fromkeys(str(d['mat']) for d in P.values()):
        c, nn, o, k, qc, qn = SIZES.get(mat, SIZES.get(SAME.get(mat))); laid = None if mat.startswith('hair') else [(d['uv'].astype(float), d['f']) for d in P.values() if SAME.get(str(d['mat']), str(d['mat'])) == SAME.get(mat, mat)]
        for s, size, q in (('color', c, qc), ('normal', nn, qn), ('orm', o, 80), ('mask', k, 80)):
            if size and source(mat, s): W.setdefault(source(mat, s), (source(mat, s), size, q, s == 'color' and Image.open(source(mat, s)).mode == 'RGBA', laid))
    return W


def material(g, mat, data):
    pbr = {}; m = {'name': mat, 'pbrMetallicRoughness': pbr}; sizes = []
    def add(s):
        q = source(mat, s)
        if q not in g.made: g.made[q] = picture(g, q, data[q]); sizes.append(len(data[q]))
        return g.made[q]
    pbr['baseColorTexture'] = {'index': add('color')}; m['normalTexture'] = {'index': add('normal')}
    t = add('orm'); pbr['metallicRoughnessTexture'] = {'index': t}; m['occlusionTexture'] = {'index': t}
    if source(mat, 'mask') in data: m['extras'] = {'mask': add('mask')}
    if mat in MASKED: m['alphaMode'] = 'MASK'; m['alphaCutoff'] = MASKED[mat]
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
    known = set(body.joints()[0]); P = {}; gone = [f for f in ORDER if (not only or f in only) and not os.path.exists(os.path.join(PIECES, f + '.npz'))]
    if gone: sys.exit('not built yet: ' + ', '.join(gone))
    for f in ORDER:
        if only and f not in only: continue
        d = whole(f); own = set(d['bn'].tolist()) if 'bn' in d else set()
        if not set(d['jn'].tolist()) <= known | own: sys.exit(f'{f} hangs on other bones than the pack has')
        P[f] = d
    names, parent, world = rig(P); ix = {n: i for i, n in enumerate(names)}; g = Glb(); g.j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]; nodes = []
    for n in names: m = np.linalg.inv(world[parent[n]]) @ world[n] if parent[n] else world[n]; nodes.append({'name': n, 'translation': m[:3, 3].tolist(), 'rotation': quat(m[:3, :3])})
    for n in names:
        if parent[n]: nodes[ix[parent[n]]].setdefault('children', []).append(ix[n])
    roots = [i for i, n in enumerate(names) if not parent[n]]; ibm = np.stack([np.linalg.inv(world[n]).T for n in names]).astype(F32); g.j['skins'] = [{'joints': list(range(len(names))), 'skeleton': roots[0], 'inverseBindMatrices': g.acc(ibm, 'MAT4', target=None)}]
    mats = {}; g.j['materials'], g.j['meshes'] = [], []; total = 0; W = wanted(P)
    with ProcessPoolExecutor(3) as pool: data = dict(zip(W, pool.map(squeeze, *zip(*W.values()))))
    for f, d in P.items():
        mat = str(d['mat']); v, n, uv, tri = d['v'].astype(F32), d['n'], d['uv'], d['f']
        if mat not in mats: mats[mat] = material(g, mat, data)
        jt, ww = four(d['w'], d['jn'].tolist(), ix); short = lambda a: np.round(np.clip(a, -1, 1) * 32767).astype(np.int16)
        a = {'POSITION': g.acc(v, 'VEC3', bounds=True), 'NORMAL': g.acc(short(n), 'VEC3', True), 'TEXCOORD_0': g.acc(np.round(uv * 65535).astype(np.uint16), 'VEC2', True) if uv.min() >= 0 and uv.max() <= 1 else g.acc(uv.astype(F32), 'VEC2'), 'JOINTS_0': g.acc(jt, 'VEC4'), 'WEIGHTS_0': g.acc(ww, 'VEC4', True)}
        if 'tan' in d: a['TANGENT'] = g.acc(short(d['tan']), 'VEC4', True)
        pr = {'attributes': a, 'indices': g.acc(tri.reshape(-1).astype(np.uint32 if len(v) > 65535 else np.uint16), 'SCALAR', target=34963), 'material': mats[mat]}; me = {'name': f, 'primitives': [pr]}
        if 'mk' in d: pr['targets'] = [{'POSITION': g.few(short(x))} for x in d['md']]; me['extras'] = {'targetNames': d['mk'].tolist()}; me['weights'] = [0] * len(d['mk'])
        g.j['meshes'].append(me); nodes.append({'name': f'{mat}__{f}' if f in names or mat == f else f, 'mesh': len(g.j['meshes']) - 1, 'skin': 0}); roots.append(len(nodes) - 1); total += len(tri); print(f'  {f}: {len(tri)} triangles, {len(v)} points, {mat}')
    g.j['nodes'] = nodes; g.j['scenes'] = [{'nodes': roots}]; g.j['scene'] = 0; g.save(OUT); print('wrote', OUT, round(os.path.getsize(OUT) / 1e6, 2), 'MB', total, 'triangles', len(names), 'joints')


if __name__ == '__main__': export(sys.argv[1:] or None)
