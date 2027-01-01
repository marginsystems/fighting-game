"""Loose things in the hall, from free Poly Haven models (CC0): thinned out, put on one texture sheet, merged into one part."""
import ctypes, json, math, os
import numpy as np
from PIL import Image
import bpy, bmesh
import kit as K
from ladle import noise
LOW = K.LAYOUT['low']; FIRE = K.LAYOUT['barrel']['at']; CELL, COLS, ROWS = 512, 5, 5
# model: triangles to keep, height to scale to (metres, None = as is)
SET = dict(Barrel_01=(560, None), barrel_stove=(2500, None), portable_welding_cart=(3800, None), utility_box_01=(400, None), utility_box_02=(500, None), metal_tool_chest=(3200, None), tool_cart=(1700, None), old_military_compressor=(1000, None),
           small_lpg_tank=(900, None), drill_press_01=(1300, None), worn_metal_rack=(500, None), old_tyre=(560, None), wooden_crate_01=(500, None), crowbar_01=(700, None), sledgehammer_01=(1300, None), oil_tin=(1400, None), rusted_wheel_rim_01=(800, None), metal_jerrycan=(3600, None), concrete_road_barrier=(400, None), hand_truck=(3400, None), bench_vice_01=(1100, None), metal_stool_01=(1000, None), industrial_wall_lamp=(900, None), power_box_01=(1400, None))
# they stand close to the fight: thinned out with whole seams (slim). The others lose far more, and Blender's way keeps their shape better, but it pulls the picture across a seam here and there
NEAR = {'barrel_stove', 'portable_welding_cart', 'metal_tool_chest', 'oil_tin', 'metal_jerrycan', 'crowbar_01', 'sledgehammer_01', 'metal_stool_01', 'hand_truck'}
# name, x, z, turn, ground, and triangles where this copy keeps another number than the others
PLACE = [
    ('barrel_stove', *FIRE, 20, LOW), ('Barrel_01', 10.32, -7.5, 40, LOW), ('Barrel_01', 8.16, -9.38, 200, LOW, 200), ('Barrel_01', 7.74, -8.95, 310, LOW, 200), ('portable_welding_cart', -2.75, -7.15, 25, LOW), ('small_lpg_tank', -3.38, -6.94, 0, LOW, 1300), ('small_lpg_tank', -3.55, -7.35, 80, LOW), ('small_lpg_tank', 6.6, -7.3, 30, LOW),
    ('utility_box_01', -9.2, -7.35, 0, LOW), ('utility_box_02', 8.92, -9.0, -20, LOW), ('utility_box_01', 9.2, -7.35, 0, LOW), ('old_military_compressor', 10.5, -8.5, -40, LOW), ('drill_press_01', -8.36, -7.6, 25, LOW), ('worn_metal_rack', -8.7, -16.9, 0, LOW), ('worn_metal_rack', 8.8, -16.9, 0, LOW, 300), ('tool_cart', -7.1, -7.1, -70, LOW),
    ('metal_tool_chest', 4.75, -4.2, -25, 0), ('sledgehammer_01', -4.95, -4.28, 0, 0), ('oil_tin', 4.2, -4.3, 30, 0), ('metal_jerrycan', -4.4, -4.25, 100, 0), ('oil_tin', -3.95, -4.3, 60, 0), ('rusted_wheel_rim_01', 5.0, 3.9, 0, 0), ('Barrel_01', -5.0, 3.95, 0, 0, 1000), ('crowbar_01', 4.45, -4.1, 70, 0), ('hand_truck', -6.0, -7.0, 160, LOW),
    ('old_tyre', 9.0, -5.9, 0, LOW), ('old_tyre', 9.05, -5.85, 40, LOW + .21), ('old_tyre', 9.0, -5.92, 90, LOW + .42), ('wooden_crate_01', -9.9, -6.4, 15, LOW), ('wooden_crate_01', -9.85, -6.5, 40, LOW + .36), ('wooden_crate_01', 10.2, -6.6, -10, LOW, 250), ('Barrel_01', -10.6, -7.3, 0, LOW, 400), ('Barrel_01', -10.9, -6.7, 90, LOW, 400), ('Barrel_01', 10.9, -7.6, 60, LOW, 300),
    ('concrete_road_barrier', -4.6, -16.6, 5, LOW), ('concrete_road_barrier', 1.6, -17.0, -4, LOW), ('concrete_road_barrier', 4.9, -16.5, 8, LOW), ('metal_stool_01', -1.82, -7.0, 0, LOW), ('Barrel_01', -6.6, -15.2, 0, LOW, 300), ('Barrel_01', -6.0, -15.4, 70, LOW, 200), ('Barrel_01', 6.4, -15.6, 200, LOW, 200),
    ('Barrel_01', -7.9, 3.3, 0, 0), ('Barrel_01', 7.9, 3.4, 90, 0), ('utility_box_02', -12.6, 6, 90, LOW), ('wooden_crate_01', 9, 9.5, 20, LOW, 250), ('wooden_crate_01', 8.2, 9.9, 70, LOW, 250), ('Barrel_01', 10, 8.7, 0, LOW, 400), ('utility_box_01', -9.8, 9.6, 150, LOW), ('utility_box_02', -8.4, 10.6, 190, LOW),
]


def facing(p, vi, tr, fine):
    """Which way the corners of the thinned model look: the way the full model looks at the same place. Its own few faces would give soft dents where the full one is smooth and round edges where that one is sharp."""
    from mathutils.bvhtree import BVHTree
    P, N, T = fine; tree = BVHTree.FromPolygons(P[T].reshape(-1, 3).tolist(), np.arange(T.size).reshape(-1, 3).tolist()); a = P[T]; flat = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); flat /= np.linalg.norm(flat, axis=1, keepdims=True) + 1e-20
    out = np.zeros((tr.max() + 1, 3)); reach = .02 * np.ptp(P, axis=0).max()
    for f in tr:
        c = p[f]; n = np.cross(c[1] - c[0], c[2] - c[0]); l = np.linalg.norm(n); n = n / l if l > 1e-14 else np.array([0, 1., 0]); m = c.mean(0)
        for i, q in zip(f, c):          # a little inside the face, so that a corner on a sharp edge belongs to its own side
            q = q + (m - q) * .08; hits = [h for h in tree.find_nearest_range(q.tolist(), reach) if flat[h[2]] @ n > .35]; at = min(hits, key=lambda h: h[3]) if hits else None
            if at is None: out[i] = n; continue
            u, v, w = a[at[2]]; e0, e1, e2 = v - u, w - u, np.asarray(at[0]) - u; d = np.array([e0 @ e0, e0 @ e1, e1 @ e1, e2 @ e0, e2 @ e1]); s = d[0] * d[2] - d[1] ** 2 + 1e-24; b1, b2 = (d[2] * d[3] - d[1] * d[4]) / s, (d[0] * d[4] - d[1] * d[3]) / s; g = np.array([1 - b1 - b2, b1, b2]) @ N[T[at[2]]]; out[i] = g / (np.linalg.norm(g) + 1e-12)
    # corners that meet in one point and look nearly the same way look exactly the same way, the others stay apart: a sharp edge
    for c in np.split(np.argsort(vi, kind='stable'), np.cumsum(np.bincount(vi))[:-1]):
        groups = []
        for i in c:
            for g in groups:
                if out[g[0]] @ out[i] > .87: g.append(i); break
            else: groups.append([i])
        for g in groups: m = out[g].mean(0); out[g] = m / (np.linalg.norm(m) + 1e-12)
    return out


def slim(p, q, uv, f, keep):
    """Thins a model out and leaves its seams whole: both sides of a seam move together, and every corner that stays is a corner of the full model, with its direction and its place in the picture."""
    from meshoptimizer.simplifier import lib          # its own wrapper forgets to name the types and stops at the first broken number
    c = ctypes; size, ints, floats = c.c_size_t, c.POINTER(c.c_uint), c.POINTER(c.c_float); go = lib.meshopt_simplifyWithAttributes; go.restype = size; go.argtypes = [ints, ints, size, floats, size, size, floats, size, floats, size, c.POINTER(c.c_ubyte), size, c.c_float, c.c_uint, floats]
    i, v, a, w = f.astype(np.uint32).ravel(), p.astype(np.float32), np.concatenate([q, uv], 1).astype(np.float32), np.array([.1] * 3 + [.25] * 2, np.float32); out = np.zeros_like(i); at = lambda x, kind: x.ctypes.data_as(kind)
    n = go(at(out, ints), at(i, ints), len(i), at(v, floats), len(v), 12, at(a, floats), 20, at(w, floats), 5, None, keep * 3, 1., 0, None); used, f = np.unique(out[:n], return_inverse=True)
    if n > keep * 3.03: raise ValueError(f'{n // 3} triangles instead of {keep}: its seams do not let it go lower')
    return p[used], q[used], uv[used], f.reshape(-1, 3)


def load(name, keep):
    """Reads the model with Blender, thins it out and returns arrays in game space, standing on y = 0 around x = z = 0."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{K.CACHE}/models/{name}/{name}.gltf'); new = [o for o in bpy.data.objects if o not in before]; ms = [o for o in new if o.type == 'MESH']
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True) if not o.parent else None
    me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); turned = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1).astype(float)
    few, keep = keep, 10 ** 9 if name in NEAR else keep          # slim() thins these at the end
    def read(me, what, on, k, kind=np.float32): a = np.empty(len(on) * k, kind); on.foreach_get(what, a); return a.reshape(-1, k) if k > 1 else a
    if n > keep: W = np.array(o.matrix_world); v = read(me, 'co', me.vertices, 3) @ W[:3, :3].T + W[:3, 3]; fine = turned(v[read(me, 'vertex_index', me.loops, 1, np.int32)]), turned(read(me, 'vector', me.corner_normals, 3) @ W[:3, :3].T), read(me, 'loops', me.loop_triangles, 3, np.int32)
    # the file splits corners at every seam of the picture and at every sharp edge: joined again first, or thinning pulls the seams open
    if n > keep: b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); b.to_mesh(me); b.free(); me.calc_loop_triangles(); n = len(me.loop_triangles)
    if n > keep: d = o.modifiers.new('thin', 'DECIMATE'); d.ratio = keep / n; d.use_collapse_triangulate = True
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); me.calc_loop_triangles(); W = np.array(o.matrix_world)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ W[:3, :3].T + W[:3, 3]; nl = len(me.loops); vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi); no = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3) @ W[:3, :3].T
    uv = np.empty(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); tr = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tr); mats = [m.name for m in o.data.materials]; mi = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('material_index', mi)
    p = np.stack([co[vi][:, 0], co[vi][:, 2], -co[vi][:, 1]], 1).astype(float); q = np.stack([no[:, 0], no[:, 2], -no[:, 1]], 1).astype(float); q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9; q = facing(p, vi, tr.reshape(-1, 3), fine) if n > keep else q
    key = np.round(np.concatenate([p * 2e4, q * 100, uv * 8192], 1)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); p, q, uv, f = p[first], q[first], uv[first], inv.ravel()[tr].reshape(-1, 3)
    lo, hi = p.min(0), p.max(0); p -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]; del me; ev.to_mesh_clear()          # the thinned mesh belongs to the object: gone before the object goes
    for x in new:
        try: bpy.data.objects.remove(x, do_unlink=True)
        except ReferenceError: pass
    # gauge glasses are a second material: the dial below them is what one sees. Any other second material would need a picture of its own
    main = sheet_of(name)[1]; other = np.array([m.split('.')[0] != main for m in mats])
    if any(o and 'glass' not in m for o, m in zip(other, mats)): raise ValueError(f'{name}: more than one material {mats}')
    if uv.min() < -.01 or uv.max() > 1.01: raise ValueError(f'{name}: its picture repeats, one sheet cannot do that')
    a = np.round(p[f] * 1e5); same = lambda i, j: (a[:, i] == a[:, j]).all(1); f = f[~(other[mi] | same(0, 1) | same(1, 2) | same(0, 2))]          # a triangle with two corners in one place draws nothing, and one with the same corner twice crashes Blender
    return slim(p, q, uv, f, few) if name in NEAR and len(f) > few else (p, q, uv, f)


def sheet_of(name):
    """The three pictures of the main material of a model."""
    g = json.load(open(f'{K.CACHE}/models/{name}/{name}.gltf')); m = max(range(len(g['materials'])), key=lambda i: sum(g['accessors'][p['indices']]['count'] for me in g['meshes'] for p in me['primitives'] if p['material'] == i)); d = g['materials'][m]; src = lambda t: f"{K.CACHE}/models/{name}/{g['images'][g['textures'][t['index']]['source']]['uri']}"; b = d['pbrMetallicRoughness']
    return m, d['name'], src(b['baseColorTexture']), src(d['normalTexture']), src(b['metallicRoughnessTexture'])


def seen_from_axis(m, x, z):
    """The corners of a barrel that its fire shines on: they look at its upright axis and nothing stands in between. The dents and the seam on the outside look inwards too, but behind the wall."""
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(m.p.tolist(), m.f.tolist()); d = np.stack([m.p[:, 0] - x, m.p[:, 2] - z], 1); far = np.hypot(*d.T); out = np.zeros(len(m.p), bool)
    for i in np.flatnonzero((far > .02) & ((d * m.n[:, [0, 2]]).sum(1) < -.1 * far)): hit = tree.ray_cast((x, m.p[i, 1], z), (d[i, 0] / far[i], 0, d[i, 1] / far[i])); out[i] = hit[3] is not None and hit[3] > far[i] - .004
    return out


kept = lambda c: c[5] if len(c) > 5 else SET[c[0]][0]


def build(S, sheets=True):
    names = list(dict.fromkeys(p[0] for p in PLACE)); lib = {}; W, H = CELL * COLS, CELL * ROWS; pics = [Image.new('RGB', (W, H), c) for c in ((60, 50, 45), (128, 128, 255), (255, 160, 0))]
    for i, n in enumerate(names):
        files = sheet_of(n)[2:]; cx, cy = i % COLS, i // COLS; pad = 3
        if sheets:
            for k, (im, path) in enumerate(zip(pics, files)):
                cell = Image.open(path).convert('RGB').resize((CELL, CELL), Image.LANCZOS); r, g, b = cell.split()
                if k == 2 and n == 'barrel_stove': cell = Image.merge('RGB', (Image.new('L', r.size, 255), g, b))          # this model comes without contact shadows, their channel is empty. Taken as shadow it made the barrel pitch black
                im.paste(cell, (cx * CELL, cy * CELL))
        for keep in sorted({kept(c) for c in PLACE if c[0] == n}): p, q, uv, f = load(n, keep); u = np.clip(uv, 0, 1); u = (u * (CELL - 2 * pad) + pad) / CELL; u = np.stack([(cx + u[:, 0]) / COLS, (cy + (1 - u[:, 1])) / ROWS], 1); lib[n, keep] = K.Mesh(p, q, f, u); lib[n, keep].e[:] = (0, 0, K.FAR, K.FAR)
    out = []
    for c in PLACE:
        n, x, z, t, y = c[:5]; m = lib[n, kept(c)].move((x, y, z), K.rot(y=t)); m.c[:, 1] = K.rng.random(); h = m.p[:, 1] - y; m.c[:, 0] = np.clip(.5 - h * 1.2, 0, .5); out.append(m)
        if n == 'barrel_stove': inside = seen_from_axis(m, x, z); m.c[inside, 2] = np.clip((.80 - h[inside]) * 1.1, 0, .46); m.c[:, 0] = np.clip(.62 + .9 * np.clip(h - .60, 0, .26) + .6 * noise(m.p, 5.), 0, .95)          # the fire in it (flames.ts) keeps its wall red and has blackened the rest
    S.add('props', *out)
    if sheets: os.makedirs(f'{K.CACHE}/tex', exist_ok=True); [im.save(f'{K.CACHE}/tex/props_{k}.png') for im, k in zip(pics, ('colour', 'normal', 'arm'))]
    S.lamp('fire', 'point', (FIRE[0], LOW + 1.05, FIRE[1]), (1, .42, .12), 130, 'hot', size=.15); return {f'{n} {keep}': len(m.f) for (n, keep), m in lib.items()}
