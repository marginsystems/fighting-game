"""Loose things in the hall, from free Poly Haven models (CC0): thinned out, put on one texture sheet, merged into one part."""
import json, math, os
import numpy as np
from PIL import Image
import bpy
import kit as K
from ladle import noise
LOW = K.LAYOUT['low']; FIRE = K.LAYOUT['barrel']['at']; CELL, COLS, ROWS = 512, 5, 5
# model: triangles to keep, height to scale to (metres, None = as is)
SET = dict(Barrel_01=(560, None), barrel_stove=(1500, None), portable_welding_cart=(2600, None), utility_box_01=(800, None), utility_box_02=(1000, None), metal_tool_chest=(1500, None), tool_cart=(1700, None), old_military_compressor=(2200, None),
           small_lpg_tank=(900, None), drill_press_01=(1800, None), worn_metal_rack=(1000, None), old_tyre=(560, None), wooden_crate_01=(500, None), crowbar_01=(300, None), sledgehammer_01=(700, None), oil_tin=(600, None), rusted_wheel_rim_01=(800, None), metal_jerrycan=(1100, None), concrete_road_barrier=(700, None), hand_truck=(1500, None), bench_vice_01=(1100, None), metal_stool_01=(1300, None), industrial_wall_lamp=(900, None), power_box_01=(1400, None))
# name, x, z, turn, ground, scale
PLACE = [
    ('barrel_stove', *FIRE, 20, LOW), ('Barrel_01', 10.32, -7.5, 40, LOW), ('Barrel_01', 8.16, -9.38, 200, LOW), ('Barrel_01', 7.74, -8.95, 310, LOW), ('portable_welding_cart', -2.75, -7.15, 25, LOW), ('small_lpg_tank', -3.38, -6.94, 0, LOW), ('small_lpg_tank', -3.55, -7.35, 80, LOW), ('small_lpg_tank', 6.6, -7.3, 30, LOW),
    ('utility_box_01', -9.2, -7.35, 0, LOW), ('utility_box_02', 8.92, -9.0, -20, LOW), ('utility_box_01', 9.2, -7.35, 0, LOW), ('old_military_compressor', 10.5, -8.5, -40, LOW), ('drill_press_01', -8.36, -7.6, 25, LOW), ('worn_metal_rack', -8.7, -16.9, 0, LOW), ('worn_metal_rack', 8.8, -16.9, 0, LOW), ('tool_cart', -7.1, -7.1, -70, LOW),
    ('metal_tool_chest', 4.75, -4.2, -25, 0), ('sledgehammer_01', -4.95, -4.28, 0, 0), ('oil_tin', 4.2, -4.3, 30, 0), ('metal_jerrycan', -4.4, -4.25, 100, 0), ('oil_tin', -3.95, -4.3, 60, 0), ('rusted_wheel_rim_01', 5.0, 3.9, 0, 0), ('Barrel_01', -5.0, 3.95, 0, 0), ('crowbar_01', 4.45, -4.1, 70, 0), ('hand_truck', -6.0, -7.0, 160, LOW),
    ('old_tyre', 9.0, -5.9, 0, LOW), ('old_tyre', 9.05, -5.85, 40, LOW + .21), ('old_tyre', 9.0, -5.92, 90, LOW + .42), ('wooden_crate_01', -9.9, -6.4, 15, LOW), ('wooden_crate_01', -9.85, -6.5, 40, LOW + .36), ('wooden_crate_01', 10.2, -6.6, -10, LOW), ('Barrel_01', -10.6, -7.3, 0, LOW), ('Barrel_01', -10.9, -6.7, 90, LOW), ('Barrel_01', 10.9, -7.6, 60, LOW),
    ('concrete_road_barrier', -4.6, -16.6, 5, LOW), ('concrete_road_barrier', 1.6, -17.0, -4, LOW), ('concrete_road_barrier', 4.9, -16.5, 8, LOW), ('metal_stool_01', -1.82, -7.0, 0, LOW), ('Barrel_01', -6.6, -15.2, 0, LOW), ('Barrel_01', -6.0, -15.4, 70, LOW), ('Barrel_01', 6.4, -15.6, 200, LOW),
    ('Barrel_01', -7.9, 3.3, 0, 0), ('Barrel_01', 7.9, 3.4, 90, 0), ('utility_box_02', -12.6, 6, 90, LOW), ('wooden_crate_01', 9, 9.5, 20, LOW), ('wooden_crate_01', 8.2, 9.9, 70, LOW), ('Barrel_01', 10, 8.7, 0, LOW), ('utility_box_01', -9.8, 9.6, 150, LOW), ('utility_box_02', -8.4, 10.6, 190, LOW),
]


def load(name, keep):
    """Reads the model with Blender, thins it out and returns arrays in game space, standing on y = 0 around x = z = 0."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{K.CACHE}/models/{name}/{name}.gltf'); new = [o for o in bpy.data.objects if o not in before]; ms = [o for o in new if o.type == 'MESH']
    for o in bpy.context.selected_objects: o.select_set(False)
    if name == 'metal_tool_chest': pass
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True) if not o.parent else None
    me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles)
    if n > keep: d = o.modifiers.new('thin', 'DECIMATE'); d.ratio = keep / n; d.use_collapse_triangulate = True
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ev.to_mesh(); me.calc_loop_triangles(); W = np.array(o.matrix_world)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ W[:3, :3].T + W[:3, 3]; nl = len(me.loops); vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi); no = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3) @ W[:3, :3].T
    uv = np.empty(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); tr = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tr); mats = [m.name for m in o.data.materials]; mi = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('material_index', mi)
    p = np.stack([co[vi][:, 0], co[vi][:, 2], -co[vi][:, 1]], 1).astype(float); q = np.stack([no[:, 0], no[:, 2], -no[:, 1]], 1).astype(float); q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9
    key = np.round(np.concatenate([p * 2e4, q * 100, uv * 8192], 1)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); p, q, uv, f = p[first], q[first], uv[first], inv.ravel()[tr].reshape(-1, 3)
    lo, hi = p.min(0), p.max(0); p -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    for x in new:
        try: bpy.data.objects.remove(x, do_unlink=True)
        except ReferenceError: pass
    # gauge glasses are a second material: the dial below them is what one sees. Any other second material would need a picture of its own
    main = sheet_of(name)[1]; other = np.array([m.split('.')[0] != main for m in mats])
    if any(o and 'glass' not in m for o, m in zip(other, mats)): raise ValueError(f'{name}: more than one material {mats}')
    if uv.min() < -.01 or uv.max() > 1.01: raise ValueError(f'{name}: its picture repeats, one sheet cannot do that')
    return p, q, uv, f[~other[mi]]


def sheet_of(name):
    """The three pictures of the main material of a model."""
    g = json.load(open(f'{K.CACHE}/models/{name}/{name}.gltf')); m = max(range(len(g['materials'])), key=lambda i: sum(g['accessors'][p['indices']]['count'] for me in g['meshes'] for p in me['primitives'] if p['material'] == i)); d = g['materials'][m]; src = lambda t: f"{K.CACHE}/models/{name}/{g['images'][g['textures'][t['index']]['source']]['uri']}"; b = d['pbrMetallicRoughness']
    return m, d['name'], src(b['baseColorTexture']), src(d['normalTexture']), src(b['metallicRoughnessTexture'])


def build(S, sheets=True):
    names = list(dict.fromkeys(p[0] for p in PLACE)); lib = {}; W, H = CELL * COLS, CELL * ROWS; pics = [Image.new('RGB', (W, H), c) for c in ((60, 50, 45), (128, 128, 255), (255, 160, 0))]
    for i, n in enumerate(names):
        p, q, uv, f = load(n, SET[n][0]); files = sheet_of(n)[2:]; cx, cy = i % COLS, i // COLS; pad = 3
        if sheets:
            for k, (im, path) in enumerate(zip(pics, files)):
                cell = Image.open(path).convert('RGB').resize((CELL, CELL), Image.LANCZOS); r, g, b = cell.split()
                if k == 2 and n == 'barrel_stove': cell = Image.merge('RGB', (Image.new('L', r.size, 255), g, b))          # this model comes without contact shadows, their channel is empty. Taken as shadow it made the barrel pitch black
                im.paste(cell, (cx * CELL, cy * CELL))
        u = np.clip(uv, 0, 1); u = (u * (CELL - 2 * pad) + pad) / CELL; u = np.stack([(cx + u[:, 0]) / COLS, (cy + (1 - u[:, 1])) / ROWS], 1); lib[n] = K.Mesh(p, q, f, u); lib[n].e[:] = (0, 0, K.FAR, K.FAR)
    out = []
    for n, x, z, t, y in PLACE:
        m = lib[n].move((x, y, z), K.rot(y=t)); m.c[:, 1] = K.rng.random(); h = m.p[:, 1] - y; m.c[:, 0] = np.clip(.5 - h * 1.2, 0, .5); out.append(m)
        if n == 'barrel_stove': m.c[:, 0] = np.clip(.62 + .9 * np.clip(h - .60, 0, .26) + .6 * noise(m.p, 5.), 0, .95)          # blackened by the fire in it (flames.js)
    S.add('props', *out)
    if sheets: os.makedirs(f'{K.CACHE}/tex', exist_ok=True); [im.save(f'{K.CACHE}/tex/props_{k}.png') for im, k in zip(pics, ('colour', 'normal', 'arm'))]
    S.lamp('fire', 'point', (FIRE[0], LOW + 1.05, FIRE[1]), (1, .42, .12), 130, 'hot', size=.15); return {n: len(m.f) for n, m in lib.items()}
