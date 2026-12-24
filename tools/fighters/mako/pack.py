"""Last step. Collects all finished parts and pictures into one GLB: skinned meshes named by material on the pack's 65 joints (names, parents, places and rest pose untouched),
in the pack's own size and direction, with small number types and WebP pictures.
   python pack.py                          everything into public/fighters/mako/mako.glb
   python pack.py --only boots,chain --out x.glb   a few parts, to look at them"""
import argparse, glob, io, struct
from PIL import Image
from kit import *
from body import read, TURN

TEX = os.path.join(CACHE, 'tex')
BONES, IX = joints()
# picture quality (WebP) and largest size, by material and kind
QUALITY = {'colour': 84, 'normal': 86, 'orm': 80, 'mask': 74, 'skin_colour': 88, 'skin_normal': 87, 'skin_head_colour': 88, 'skin_head_normal': 87}
SIZE = {'skin_orm': 2048, 'skin_mask': 1024, 'skin_head_orm': 2048, 'skin_head_mask': 1024, 'leather_boots_orm': 1024, 'cloth_trousers_orm': 1024}          # 1024 is the least that check_glb.py takes; the game makes the small ones smaller still, see src/fighter/mako/index.js
SHINE = {'skin': dict(roughness=1, metal=0), 'eyes': dict(roughness=1, metal=0), 'teeth': dict(roughness=1, metal=0)}
CUTOUT = ('hair_',)          # materials whose colour picture carries an outline


class Glb:
    def __init__(s): s.bin, s.views, s.access, s.j = bytearray(), [], [], {}
    def view(s, data, target=None):
        while len(s.bin) % 4: s.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(s.bin), 'byteLength': len(data)}; s.bin += data
        if target: v['target'] = target
        s.views.append(v); return len(s.views) - 1
    def add(s, a, kind, norm=False, target=34962, bounds=False):
        ct = {np.dtype('int8'): 5120, np.dtype('uint8'): 5121, np.dtype('int16'): 5122, np.dtype('uint16'): 5123, np.dtype('uint32'): 5125, np.dtype('float32'): 5126}[a.dtype]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[kind]; b = a.reshape(len(a), -1); row = b.dtype.itemsize * b.shape[1]; pad = -row % 4 if target == 34962 else 0
        if pad: b = np.concatenate([b, np.zeros((len(b), pad // b.dtype.itemsize), b.dtype)], 1)
        v = s.view(b.tobytes(), target)
        if pad: s.views[v]['byteStride'] = row + pad
        d = {'bufferView': v, 'componentType': ct, 'count': len(a), 'type': kind}
        if norm: d['normalized'] = True
        if bounds: q = a.reshape(len(a), -1); d['min'], d['max'] = [float(x) for x in q.min(0)], [float(x) for x in q.max(0)]
        assert b.shape[1] >= n; s.access.append(d); return len(s.access) - 1


def close(at):
    """Head and body meet at the neck. Both sides get the same places, directions and weights to the last digit, or the loader rounds them in two ways and a slit opens. Stops when the ring does not fit."""
    if not ('head' in at and 'torso' in at): return
    from scipy.spatial import cKDTree
    a, b = at['head'], at['torso']; ring = []
    for d in (a, b):          # the open edges of each mesh around the neck
        one, inv = np.unique(np.round(d['v'] * 1e5).astype(int), axis=0, return_inverse=True); t = inv.reshape(-1)[d['tri']]; e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); e = e[e[:, 0] != e[:, 1]]; e, n = np.unique(e, axis=0, return_counts=True)
        open_ = np.zeros(len(one), bool); open_[e[n == 1].ravel()] = True; ring.append(np.nonzero(open_[inv.reshape(-1)] & (d['v'][:, 1] > 1.55) & (np.abs(d['v'][:, 2]) < .16))[0])
    i, j = ring; i = i[cKDTree(b['v'][j]).query(a['v'][i])[0] < .03]          # the head has open edges at the lips as well, they are no part of the ring
    to_body, to_head, places = cKDTree(b['v'][j]), cKDTree(a['v'][i]), [len(np.unique(np.round(d['v'][x] * 1e5).astype(int), axis=0)) for d, x in ((a, i), (b, j))]
    far, k = to_head.query(b['v'][j]); worst = max(far.max(), to_body.query(a['v'][i])[0].max())          # every point of either side needs its own partner on the other
    if worst > 1e-4 or places[0] != places[1]: raise SystemExit(f'the neck is open: {places[0]} places on the head, {places[1]} on the body, {worst * 1000:.1f} mm apart. After head.py both skin.py skin and skin.py skin_head have to run')
    for name in ('v', 'n', 'w'):
        if name in a and name in b: b[name] = np.array(b[name]); b[name][j] = a[name][i[k]]
    say('neck closed,', len(j), 'points, moved by', round(far.max() * 1e6), 'thousandths of a millimetre at most')


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--only', default=''); ap.add_argument('--out', default=os.environ.get('MAKO_OUT') or os.path.join(REPO, 'public/fighters/mako/mako.glb')); ap.add_argument('--half', type=int, default=0); o = ap.parse_args()
    names = o.only.split(',') if o.only else sorted(os.path.basename(p)[5:-4] for p in glob.glob(os.path.join(CACHE, 'part_*.npz')))
    parts = []
    for n in names:
        if not os.path.exists(os.path.join(CACHE, f'part_{n}.npz')): say('no part', n); continue
        parts.append((n, load('part_' + n)))
    hides = [p['hides'] for _, p in parts if 'hides' in p]          # skin that lies fully under wraps and boots is left out, so that it can never come through
    for i, (n, p) in enumerate(parts):
        if n == 'torso' and hides:
            from scipy.spatial import cKDTree
            under = np.any(hides, 0)[cKDTree(load('body')['v']).query(p['v'], k=4)[1]].all(1); t = p['tri'][~under[p['tri']].all(1)]; used, inv = np.unique(t, return_inverse=True); say('skin under cloth left out:', len(p['tri']) - len(t), 'triangles'); parts[i] = (n, {k: (inv.reshape(-1, 3) if k == 'tri' else x[used] if k in ('v', 'uv', 'n', 'w') else x) for k, x in p.items()})
    close(dict(parts))
    body = load('body'); g = Glb(); size = float(body['size']); home = lambda x: np.asarray(x) @ TURN; rest = [m for m in body['rest']]; bones = [dict(b) for b in BONES]; extra = {}
    for n, p in parts:                      # pieces that swing bring their own joints: names, parents, places in the bind pose
        if 'bone_name' in p:
            for name, up, at in zip(p['bone_name'], p['bone_up'], p['bone_at']):
                extra[(n, str(name))] = len(bones); k = [b['name'] for b in bones].index(str(up)) if str(up) not in IX else IX[str(up)]; m = rest[k].copy(); m[:3, 3] = home(at) / size; bones.append({'name': str(name), 'parent': bones[k]['name']}); rest.append(m)
    pack, get = read()[0], read()[1]; own = {n['name']: n for n in pack['nodes']}; nodes = []; ix = {b['name']: i for i, b in enumerate(bones)}
    for b, m in zip(bones, rest):
        d = {'name': b['name']}
        if b['name'] in own: d.update({k: own[b['name']][k] for k in ('translation', 'rotation', 'scale') if k in own[b['name']]})
        else: d['translation'] = [float(x) for x in (np.linalg.inv(rest[ix[b['parent']]]) @ m)[:3, 3]]
        kids = [i for i, c in enumerate(bones) if c['parent'] == b['name']]
        if kids: d['children'] = kids
        nodes.append(d)
    inv = np.concatenate([get(pack['skins'][0]['inverseBindMatrices']).reshape(-1, 16), np.array([np.linalg.inv(m).T.ravel() for m in rest[65:]], F).reshape(-1, 16)]).astype(F)
    skin = {'joints': list(range(len(bones))), 'skeleton': 0, 'inverseBindMatrices': g.add(inv, 'MAT4', target=None)}
    images, textures, materials, mats, meshes, sizes, card = [], [], [], {}, [], {}, []
    def picture(key):
        path = os.path.join(TEX, key + '.png')
        if not os.path.exists(path): return None
        im = Image.open(path); kind = key.rsplit('_', 1)[1]; big = SIZE.get(key, 9999) >> o.half if o.half else SIZE.get(key, 9999)
        if o.half: big = min(big, im.width >> o.half)
        if im.width > big: im = im.resize((big, big * im.height // im.width), Image.LANCZOS)
        f = io.BytesIO(); im = im.convert('RGBA' if im.mode in ('RGBA', 'LA') else 'RGB'); im.save(f, 'WEBP', quality=QUALITY.get(key) or QUALITY[kind], method=4, exact=False); card.append(im.width * im.height * 16 / 3); sizes[key] = len(f.getvalue())
        images.append({'bufferView': g.view(f.getvalue()), 'mimeType': 'image/webp', 'name': key}); textures.append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(images) - 1}}}); return len(textures) - 1
    def material(m):
        if m in mats: return mats[m]
        s = SHINE.get(m, {}); pbr = {'metallicFactor': 1, 'roughnessFactor': 1}; d = {'name': m, 'pbrMetallicRoughness': pbr}
        t = picture(m + '_colour');  pbr.update({'baseColorTexture': {'index': t}} if t is not None else {'baseColorFactor': [.4, .4, .4, 1]})
        t = picture(m + '_normal'); d.update({'normalTexture': {'index': t}} if t is not None else {})
        t = picture(m + '_orm')
        if t is not None: pbr['metallicRoughnessTexture'] = {'index': t}; d['occlusionTexture'] = {'index': t}
        else: pbr['metallicFactor'] = s.get('metal', 1 if m.startswith('metal') else 0); pbr['roughnessFactor'] = .5
        t = picture(m + '_mask')
        if t is not None: d['extras'] = {'mask': t}
        if m.startswith(CUTOUT): d['alphaMode'] = 'MASK'; d['alphaCutoff'] = .4; d['doubleSided'] = True
        materials.append(d); mats[m] = len(materials) - 1; return mats[m]
    count = 0
    for n, p in parts:
        v, tri, uv = (home(p['v']) / size).astype(F), p['tri'], p['uv']; nn = home(p['n'] if 'n' in p else normals(p['v'], tri)); w = p['w']; m = str(p['material'])
        if (n, str(p['bone_name'][0]) if 'bone_name' in p else '') in extra: full = np.zeros((len(v), len(bones))); full[:, :len(BONES)] = w[:, :len(BONES)]; full[:, [extra[(n, str(b))] for b in p['bone_name']]] = w[:, len(BONES):]; w = full
        j = np.argsort(-w, 1)[:, :4]; a = np.take_along_axis(w, j, 1); a = a / np.maximum(a.sum(1, keepdims=True), 1e-9); b = np.floor(a * 255 + .5).astype(int); b[:, 0] += 255 - b.sum(1); j = np.where(b > 0, j, 0)
        at = {'POSITION': g.add(v, 'VEC3', bounds=True), 'NORMAL': g.add(np.round(unit(nn) * 32767).astype(np.int16), 'VEC3', True), 'TEXCOORD_0': g.add(np.clip(np.round(uv * 65535), 0, 65535).astype(np.uint16), 'VEC2', True),
              'JOINTS_0': g.add(j.astype(np.uint8), 'VEC4'), 'WEIGHTS_0': g.add(b.astype(np.uint8), 'VEC4', True)}
        prim = {'attributes': at, 'material': material(m), 'indices': g.add(tri.astype(np.uint32 if len(v) > 65535 else np.uint16).ravel(), 'SCALAR', target=34963)}; mesh = {'name': n, 'primitives': [prim]}
        if 'morph' in p:                    # face shapes: how far every point moves, and the direction it then faces
            prim['targets'] = []
            for k, d in enumerate(home(p['morph']) / size):
                prim['targets'].append({'POSITION': g.add(np.round(np.clip(d, -1, 1) * 32767).astype(np.int16), 'VEC3', True)})
                if 'morph_n' in p: prim['targets'][-1]['NORMAL'] = g.add(np.round(np.clip(home(p['morph_n'][k]), -1, 1) * 127).astype(np.int8), 'VEC3', True)
            for t in prim['targets']: q = g.access[t['POSITION']]; q['min'], q['max'] = [-1.] * 3, [1.] * 3
            mesh['extras'] = {'targetNames': [str(x) for x in p['morph_name']]}; mesh['weights'] = [0.] * len(prim['targets'])
        meshes.append(mesh); nodes.append({'name': n, 'mesh': len(meshes) - 1, 'skin': 0}); count += len(tri); say(f'{n:12s} {m:16s} {len(v):6d} points {len(tri):6d} triangles')
    j = {'asset': {'version': '2.0', 'generator': 'tools/fighters/mako'}, 'scene': 0, 'scenes': [{'name': 'mako', 'nodes': [0] + list(range(len(bones), len(nodes)))}], 'nodes': nodes, 'skins': [skin], 'meshes': meshes, 'materials': materials, 'accessors': g.access, 'bufferViews': g.views,
         'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
    if images: j.update(images=images, textures=textures); j['extensionsUsed'].append('EXT_texture_webp'); j['extensionsRequired'].append('EXT_texture_webp')
    while len(g.bin) % 4: g.bin.append(0)
    j['buffers'] = [{'byteLength': len(g.bin)}]; t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    os.makedirs(os.path.dirname(os.path.abspath(o.out)), exist_ok=True)
    with open(o.out, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(g.bin)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(g.bin), 0x004E4942) + g.bin)
    say('triangles', count, 'size', round(os.path.getsize(o.out) / 1e6, 2), 'MB;', round(sum(card) / 1e6), 'MB on the graphics card; pictures', {k: round(x / 1e6, 2) for k, x in sorted(sizes.items(), key=lambda x: -x[1])[:14]})


main()
