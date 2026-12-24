"""The body Sable is built on: Quaternius' Superhero_Female_FullBody (CC0), its mesh, UVs, skin weights and 65 joints exactly as in the pack.
Space of everything here: the pack's own, metres, y up, she looks along +z, her right side is at -x."""
import json, os
import numpy as np
from common import *

FILE = os.path.join(ROOT, 'tools/fighters/shared/packs/bodies/body/Superhero_Female_FullBody.gltf')
TYPE = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def gltf(path=FILE):
    g = json.load(open(path)); raw = open(os.path.join(os.path.dirname(path), g['buffers'][0]['uri']), 'rb').read()
    def acc(i):
        a = g['accessors'][i]; b = g['bufferViews'][a['bufferView']]
        return np.frombuffer(raw, TYPE[a['componentType']], a['count'] * SIZE[a['type']], b.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1)
    return g, acc


def joints(g=None):
    """names in the order of the skin, name -> parent, name -> 4x4 at rest in the world"""
    g = g or gltf()[0]; nodes = g['nodes']; up = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
    def local(n):
        x, y, z, w = n.get('rotation', [0, 0, 0, 1]); m = np.eye(4)
        m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(n.get('scale', [1, 1, 1]))
        m[:3, 3] = n.get('translation', [0, 0, 0]); return m
    def world(i): return (world(up[i]) if i in up else np.eye(4)) @ local(nodes[i])
    ids = g['skins'][0]['joints']; name = lambda i: nodes[i]['name']
    return [name(i) for i in ids], {name(i): name(up[i]) if up.get(i) in ids else None for i in ids}, {name(i): world(i) for i in ids}


def body(part='Superhero_Female'):
    """dict of the mesh as it is in the pack: v, f, uv, n, w (n x 65) and names, up, rest"""
    g, acc = gltf(); m = next(m for m in g['meshes'] if m['name'] == part)['primitives'][0]; a = m['attributes']; names, up, rest = joints(g)
    v, f, uv, n = acc(a['POSITION']), acc(m['indices']).reshape(-1, 3).astype(np.int32), acc(a['TEXCOORD_0']), acc(a['NORMAL']); j, w = acc(a['JOINTS_0']).astype(int), acc(a['WEIGHTS_0']).astype(float)
    if acc(a['WEIGHTS_0']).dtype != np.float32: w = w / np.iinfo(acc(a['WEIGHTS_0']).dtype).max
    W = np.zeros((len(v), len(names)), F32); np.add.at(W, (np.repeat(np.arange(len(v)), 4), j.ravel()), w.ravel()); W /= W.sum(1, keepdims=True)
    return dict(v=v.astype(float), f=f, uv=uv.astype(float), n=n.astype(float), w=W, names=names, up=up, rest=rest)


def fine(levels=1, keep=None, cache=True):
    """The body with every face split `levels` times (Catmull-Clark, UV borders kept). keep: function(middle of face, weights) -> bool to work on a part only.
    dict: v (places), quads (m,4), uv (m,4,2) per corner, w (n x 65), n, names, up, rest, tri/tuv: the same as triangles"""
    tag = os.path.join(CACHE, f'pack_{levels}.npz'); b = body()
    if not (cache and keep is None and os.path.exists(tag)):
        import bpy
        bpy.ops.wm.read_factory_settings(use_empty=True)
        key = np.round(b['v'] * 1e5).astype(np.int64); _, first, weld = np.unique(key, axis=0, return_index=True, return_inverse=True); f = weld[b['f']]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); f = f[ok]; uv = b['uv'][b['f'][ok]]
        if keep is not None: k = keep(b['v'][first][f].mean(1), b['w'][first][f].mean(1)); f, uv = f[k], uv[k]
        me = bpy.data.meshes.new('b'); me.from_pydata(b['v'][first].tolist(), [], f.tolist()); lay = me.uv_layers.new(name='uv'); lay.data.foreach_set('uv', uv.reshape(-1).astype(F32)); ob = bpy.data.objects.new('b', me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        for i, nm in enumerate(b['names']):
            g = ob.vertex_groups.new(name=nm); w = b['w'][first][:, i]
            for x in np.nonzero(w > 0)[0]: g.add([int(x)], float(w[x]), 'REPLACE')
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.delete_loose(); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.tris_convert_to_quads(face_threshold=1.2, shape_threshold=1.2, uvs=True); bpy.ops.object.mode_set(mode='OBJECT')
        if levels: s = ob.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = levels; s.uv_smooth = 'PRESERVE_BOUNDARIES'; s.boundary_smooth = 'PRESERVE_CORNERS'
        e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); nv, nl, nf = len(m.vertices), len(m.loops), len(m.polygons)
        V, U, li, ls, lt = np.empty(nv * 3, F32), np.empty(nl * 2, F32), np.empty(nl, np.int32), np.empty(nf, np.int32), np.empty(nf, np.int32)
        m.vertices.foreach_get('co', V); m.uv_layers[0].data.foreach_get('uv', U); m.loops.foreach_get('vertex_index', li); m.polygons.foreach_get('loop_start', ls); m.polygons.foreach_get('loop_total', lt); W = np.zeros((nv, len(b['names'])), F32)
        for i, vv in enumerate(m.vertices):
            for g in vv.groups: W[i, g.group] = g.weight
        c = ls[:, None] + np.arange(4)[None]; c[lt == 3, 3] = c[lt == 3, 0]; out = dict(v=V.reshape(-1, 3).astype(float), quads=li[c], uv=U.reshape(-1, 2)[c].astype(float), w=W / np.maximum(W.sum(1, keepdims=True), 1e-9))
        if levels > 1 and keep is None: out['own'], out['uv'] = align(out['uv'], fine(1)['uv'], levels)
        if keep is None and cache: np.savez(tag, **out)
    else: z = np.load(tag); out = {k: z[k] for k in z.files}
    q, u = out['quads'], out['uv']; t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); tu = np.concatenate([u[:, [0, 1, 2]], u[:, [0, 2, 3]]]); ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    out.update(tri=t[ok], tuv=tu[ok], names=b['names'], up=b['up'], rest=b['rest']); out['n'] = normals(out['v'], out['tri']).astype(float); return out


def inside(quad, p, steps=10):
    """where the places p (n, k, 2) lie in the quads (n, 4, 2): 0..1 along both sides"""
    a, b, c, d = (quad[:, None, i] for i in range(4)); st = np.full(p.shape, .5)
    for _ in range(steps):
        x, y = st[..., :1], st[..., 1:]; e = p - (a * (1 - x) * (1 - y) + b * x * (1 - y) + c * x * y + d * (1 - x) * y); ds = (b - a) * (1 - y) + (c - d) * y; dt = (d - a) * (1 - x) + (c - b) * x; det = ds[..., 0] * dt[..., 1] - ds[..., 1] * dt[..., 0]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)
        st = np.clip(st + np.stack([e[..., 0] * dt[..., 1] - e[..., 1] * dt[..., 0], ds[..., 0] * e[..., 1] - ds[..., 1] * e[..., 0]], -1) / det[..., None], -1, 2)
    return st


def align(uv, coarse, levels):
    """The quad of fine(1) every finer quad lies in, and its UVs put exactly where the straight quad of fine(1) has them, so that a picture baked from a fine mesh sits on the game mesh without a step"""
    from scipy.spatial import cKDTree
    n = 2 ** (levels - 1); mid = uv.mean(1); _, cand = cKDTree(coarse.mean(1)).query(mid, k=10, workers=4); far = np.full(len(uv), 9.); own = cand[:, 0].copy()
    for k in range(cand.shape[1]):
        i = np.nonzero(far > .51)[0]
        if len(i): d = np.abs(inside(coarse[cand[i, k]], mid[i][:, None])[:, 0] - .5).max(1); m = d < far[i]; far[i[m]] = d[m]; own[i[m]] = cand[i[m], k]
    q = coarse[own]; st = inside(q, uv); cell = np.clip(np.floor(st.mean(1) * n), 0, n - 1); g = np.round(st * n - cell[:, None]).clip(0, 1); good = (np.sort(g[..., 0] * 2 + g[..., 1], 1) == np.arange(4)).all(1); g = (g + cell[:, None]) / n; x, y = g[..., :1], g[..., 1:]
    out = q[:, None, 0] * (1 - x) * (1 - y) + q[:, None, 1] * x * (1 - y) + q[:, None, 2] * x * y + q[:, None, 3] * (1 - x) * y; out[~good] = uv[~good]
    print('level', levels, 'faces per quad', np.bincount(own, minlength=len(coarse)).min(), 'to', np.bincount(own).max(), 'left as they were', (~good).sum(), 'moved by', np.abs(out - uv).max().round(5)); return own, out


def loop(b, start, way=(-1, 0, 0)):
    """the closed line of edges that runs around the body through place `start` of a fine() mesh, beginning into the direction `way`"""
    q, v = b['quads'], b['v']; side, near = {}, {}
    for i, f in enumerate(q):
        for k in range(4): a, c = int(f[k]), int(f[(k + 1) % 4]); side.setdefault((min(a, c), max(a, c)), []).append(i); near.setdefault(a, set()).add(c); near.setdefault(c, set()).add(a)
    c = max(near[start], key=lambda j: (v[j] - v[start]) @ np.array(way) / max(np.linalg.norm(v[j] - v[start]), 1e-9)); out = [start]
    while c != start:
        out.append(c); a = out[-2]; beside = set()
        for i in side[min(a, c), max(a, c)]: f = [int(x) for x in q[i]]; k = f.index(c); beside |= {f[(k + 1) % 4], f[(k - 1) % 4]}
        rest = near[c] - beside - {a}; assert len(rest) == 1, 'the line ends'; c = rest.pop()
    return np.array(out)


def neck_ring(b=None):
    """The line on the neck where the head piece begins: 72 places of fine(1), from the throat over her right side and the nape back. dict: index (into fine(1)), v, n, w (72 x 65).
    The body piece ends here, the head piece starts at exactly these places with these normals and weights."""
    b = b or fine(1); m = np.nonzero((np.abs(b['v'][:, 0]) < 1e-4) & (b['v'][:, 2] > 0) & (np.abs(b['v'][:, 1] - 1.5208) < .001))[0]; i = loop(b, int(m[0])); return dict(index=i, v=b['v'][i], n=b['n'][i], w=b['w'][i])


def turn(v):
    """from the first space of these scripts (she looks along +x) to the pack's"""
    v = np.asarray(v); return np.stack([-v[..., 2], v[..., 1], v[..., 0]], -1)


if __name__ == '__main__':
    b = body(); print({k: getattr(x, 'shape', len(x)) for k, x in b.items()})
    for k in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'middle_01_r', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'): print(k, b['rest'][k][:3, 3].round(4), 'y axis', b['rest'][k][:3, 1].round(2), 'z axis', b['rest'][k][:3, 2].round(2), 'up', b['up'][k])
    r = neck_ring(); print('neck ring', len(r['v']), r['v'].min(0).round(4), r['v'].max(0).round(4), {b['names'][i]: x.round(2) for i, x in enumerate(r['w'].mean(0)) if x > .01})
    for l in (1, 3): x = fine(l); print(l, len(x['tri']), 'triangles', len(x['quads']), 'faces', (x['quads'][:, 3] == x['quads'][:, 0]).sum(), 'of them triangles')
