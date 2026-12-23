"""Packs the two plain pack bodies (Quaternius, CC0) with hair into small GLB files, public/fighters/base/<who>.glb.
They stand in until the finished fighters land. Run: uv run --with numpy --with pillow python tools/fighters/shared/base.py"""
import io, json, os, struct
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); BODY, HAIR, OUT = f'{HERE}/packs/bodies/body', f'{HERE}/packs/bodies/hair', f'{HERE}/../../../public/fighters/base'
KIND = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def load(path): j = json.load(open(path)); return j, open(os.path.join(os.path.dirname(path), j['buffers'][0]['uri']), 'rb').read(), os.path.dirname(path)
def read(j, b, i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; n = WIDE[a['type']]; return np.frombuffer(b, KIND[a['componentType']], a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)


def pack(who, body, skin, hair):
    j, b, at = load(f'{BODY}/{body}.gltf'); blob = bytearray(); out = {'asset': {'version': '2.0', 'copyright': 'Quaternius, CC0'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'materials': [], 'textures': [], 'images': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'skins': []}
    def view(data, target=None): blob.extend(b'\0' * (-len(blob) % 4)); out['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **({'target': target} if target else {})}); blob.extend(data); return len(out['bufferViews']) - 1
    def accessor(x, kind, target=None, box=False): x = np.ascontiguousarray(x); c = {'float32': 5126, 'uint16': 5123, 'uint32': 5125, 'uint8': 5121}[x.dtype.name]; out['accessors'].append({'bufferView': view(x.tobytes(), target), 'componentType': c, 'count': len(x), 'type': kind, **({'min': x.min(0).tolist(), 'max': x.max(0).tolist()} if box else {})}); return len(out['accessors']) - 1
    def picture(path, size):
        im = Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS); f = io.BytesIO(); im.save(f, 'JPEG', quality=90); out['images'].append({'bufferView': view(f.getvalue()), 'mimeType': 'image/jpeg'}); out['textures'].append({'sampler': 0, 'source': len(out['images']) - 1}); return {'index': len(out['textures']) - 1}
    def material(name, colour, normal, rough=None, factor=1., size=1024): out['materials'].append({'name': name, 'normalTexture': picture(normal, size), 'pbrMetallicRoughness': {'baseColorTexture': picture(colour, size), 'metallicFactor': 0, 'roughnessFactor': factor, **({'metallicRoughnessTexture': picture(rough, size)} if rough else {})}}); return len(out['materials']) - 1
    names = [n.get('name') for n in j['nodes']]; joints = j['skins'][0]['joints']; out['nodes'] = [{k: v for k, v in n.items() if k not in ('mesh', 'skin')} for n in j['nodes']]; out['scenes'][0]['nodes'] = [names.index('Armature')]
    out['skins'].append({'joints': joints, 'inverseBindMatrices': accessor(read(j, b, j['skins'][0]['inverseBindMatrices']), 'MAT4')}); head = joints.index(names.index('Head'))
    def mesh(name, g, mat): p = {k: accessor(v, t, 34962, k == 'POSITION') for k, v, t in g[:-1]}; out['meshes'].append({'name': name, 'primitives': [{'attributes': p, 'indices': accessor(g[-1], 'SCALAR', 34963), 'material': mat}]}); out['nodes'].append({'name': name, 'mesh': len(out['meshes']) - 1, 'skin': 0}); out['scenes'][0]['nodes'].append(len(out['nodes']) - 1)
    def parts(j, b, prim, ride=None):
        a = prim['attributes']; P = read(j, b, a['POSITION']); n = len(P); J, W = (read(j, b, a['JOINTS_0']).astype('u2'), read(j, b, a['WEIGHTS_0'])) if ride is None else (np.tile(np.array([ride, 0, 0, 0], 'u2'), (n, 1)), np.tile(np.array([1, 0, 0, 0], '<f4'), (n, 1)))
        return [('POSITION', P.astype('<f4'), 'VEC3'), ('NORMAL', read(j, b, a['NORMAL']).astype('<f4'), 'VEC3'), ('TEXCOORD_0', read(j, b, a['TEXCOORD_0']).astype('<f4'), 'VEC2'), ('JOINTS_0', J, 'VEC4'), ('WEIGHTS_0', W.astype('<f4'), 'VEC4'), read(j, b, prim['indices']).astype('u2')]
    n = 'Hair_1' if who == 'mako' else 'Hair_2'; mats = [material('hair', f'{BODY}/T_{n}_BaseColor.png', f"{BODY}/T_{n}_Normal{'_png' if who == 'mako' else ''}.png", factor=.6, size=512), material('eyes', f'{BODY}/T_Eye_Brown.png', f'{BODY}/T_Eye_Normal_png.png', factor=.12, size=256), material('skin', f'{BODY}/{skin}.png', f'{BODY}/{body[:-9]}_Normal.png'.replace('Superhero', 'T_Superhero'), f'{BODY}/{body[:-9]}_Roughness.png'.replace('Superhero', 'T_Superhero'))]
    for m, name in zip(j['meshes'], ('brows', 'eyes', 'skin')): p = m['primitives'][0]; mesh(name, parts(j, b, p), mats[p['material']])
    for h in hair:
        k, c, _ = load(f'{HAIR}/{h}.gltf')
        for m in k['meshes']: mesh(h.lower(), parts(k, c, m['primitives'][0], head), mats[0])
    out['buffers'] = [{'byteLength': len(blob)}]; js = json.dumps(out, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); blob.extend(b'\0' * (-len(blob) % 4)); os.makedirs(OUT, exist_ok=True)
    open(f'{OUT}/{who}.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob); print(who, os.path.getsize(f'{OUT}/{who}.glb') // 1024, 'KB')


pack('mako', 'Superhero_Male_FullBody', 'T_Superhero_Male_Light', ['Hair_Buzzed', 'Hair_Beard']); pack('sable', 'Superhero_Female_FullBody', 'T_Superhero_Female_Light_BaseColor', ['Hair_BuzzedFemale'])
