"""Turns a kit scene into a Blender scene (Cycles): meshes with both UV sets, simple materials from the source textures, all lamps."""
import math, os
import numpy as np
import bpy
from mathutils import Matrix
import kit as K

TURN = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)          # game (y up) to Blender (z up)


def clean(threads=0, samples=32, device='CPU'):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 4; s.cycles.diffuse_bounces = 4; s.cycles.glossy_bounces = 3; s.cycles.sample_clamp_indirect = 8; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    if threads: s.render.threads_mode = 'FIXED'; s.render.threads = threads
    s.view_settings.view_transform = 'Standard'; night(s); return s


def night(s):
    """The real night sky from Poly Haven as the world, turned so that the moon stands behind the hall on the right."""
    w = bpy.data.worlds.new('night'); s.world = w; w.use_nodes = True; t = w.node_tree; b = t.nodes['Background']; k = K.LAYOUT['sky']; path = f"{K.CACHE}/sky/{k['file']}_4k.hdr"; b.inputs[0].default_value = (.30, .33, .38, 1); b.inputs[1].default_value = k['gain']
    if not os.path.exists(path): return
    e, m, c = t.nodes.new('ShaderNodeTexEnvironment'), t.nodes.new('ShaderNodeMapping'), t.nodes.new('ShaderNodeTexCoord'); e.image = bpy.data.images.load(path, check_existing=True); m.inputs['Rotation'].default_value = (0, 0, -k['turn'] * 2 * math.pi); t.links.new(c.outputs['Generated'], m.inputs['Vector']); t.links.new(m.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], b.inputs[0])


def picture(path, raw=False):
    im = bpy.data.images.load(path, check_existing=True); im.colorspace_settings.name = 'Non-Color' if raw else 'sRGB'; return im


def material(name, textures=True):
    """A plain material for the bake and for previews. Emission of molten steel, lamps and glass follows the glow colour of each vertex."""
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; d = K.MATERIALS.get(name, dict(tile=1, mean=(.2, .2, .2))); b.inputs['Base Color'].default_value = (*d['mean'], 1); b.inputs['Roughness'].default_value = .6; tex = f'{K.CACHE}/tex/' + dict(floor='plate').get(name, name)
    if name in ('molten', 'lamp', 'glass'):
        a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(a.outputs[0], sp.inputs[0]); mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; t.links.new(sp.outputs['Blue'], mu.inputs[0]); mu.inputs[1].default_value = dict(molten=9, lamp=14, glass=.30)[name]
        t.links.new(mu.outputs[0], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = dict(molten=(1, .44, .12, 1), lamp=(1, .94, .85, 1), glass=(.72, .84, 1.0, 1))[name]; return m
    if textures and os.path.exists(tex + '_colour.jpg'):
        uv = t.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'uv'; mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / d['tile'],) * 3; t.links.new(uv.outputs[0], mp.inputs[0])
        def im(kind, raw=True): n = t.nodes.new('ShaderNodeTexImage'); n.image = picture(f'{tex}_{kind}.jpg', raw); t.links.new(mp.outputs[0], n.inputs[0]); return n
        hs = t.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = d.get('sat', 1); t.links.new(im('colour', False).outputs[0], hs.inputs['Color']); t.links.new(hs.outputs[0], b.inputs['Base Color']); nm = t.nodes.new('ShaderNodeNormalMap'); nm.uv_map = 'uv'; t.links.new(im('normal').outputs[0], nm.inputs[1]); t.links.new(nm.outputs[0], b.inputs['Normal'])
        if os.path.exists(tex + '_arm.jpg'): sp = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(im('arm').outputs[0], sp.inputs[0]); t.links.new(sp.outputs['Green'], b.inputs['Roughness']); t.links.new(sp.outputs['Blue'], b.inputs['Metallic'])
        elif os.path.exists(tex + '_rough.jpg'): t.links.new(im('rough').outputs[0], b.inputs['Roughness'])
        if os.path.exists(tex + '_metal.jpg'): t.links.new(im('metal').outputs[0], b.inputs['Metallic'])
        if os.path.exists(tex + '_alpha.jpg'): t.links.new(im('alpha').outputs[0], b.inputs['Alpha'])
    return m


def mesh(name, q, mat):
    me = bpy.data.meshes.new(name); me.vertices.add(len(q.p)); me.vertices.foreach_set('co', (q.p @ TURN.T).astype(np.float32).ravel()); n = len(q.f); me.loops.add(n * 3); me.loops.foreach_set('vertex_index', q.f.astype(np.int32).ravel()); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(n, 3, np.int32)); me.update(calc_edges=True)
    i = q.f.ravel()
    for key, a in (('uv', q.uv), ('light', q.l)): u = me.uv_layers.new(name=key); u.data.foreach_set('uv', a[i].astype(np.float32).ravel())
    c = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', q.c.astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(n, bool)); me.normals_split_custom_set_from_vertices((q.n @ TURN.T).astype(np.float32)); me.materials.append(mat); return me


def objects(scene, textures=True):
    """Builds all nodes. Returns {name: object}; mesh objects are named as in the GLB."""
    out = {}; col = bpy.context.scene.collection
    for name, nd in scene.nodes.items():
        e = bpy.data.objects.new(name, None); col.objects.link(e); M = np.eye(4); M[:3, :3] = TURN @ nd['turn'] @ TURN.T; M[:3, 3] = TURN @ nd['at']; e.matrix_local = Matrix(M.tolist()); out[name] = e
    for name, nd in scene.nodes.items():
        if nd['parent']: out[name].parent = out[nd['parent']]
    for (name, mat), m in scene.res.items():
        for tag, q in zip(('', '__dots'), K.split(m)):
            if q is None: continue
            label = f'{name}__{mat}{tag}'; o = bpy.data.objects.new(label, mesh(label, q, material(mat, textures))); o.parent = out[name]; col.objects.link(o); out[label] = o
    bpy.context.view_layer.update(); return out


def lamps(scene, gain=1):
    """The lamps, with their layer as a custom value for the bake."""
    for l in scene.lights:
        d = bpy.data.lights.new(l['name'], l['kind'].upper()); d.color = l['colour']; d.energy = l['watts'] * gain
        if l['kind'] in ('point', 'spot'): d.shadow_soft_size = l['size']
        if l['kind'] == 'spot': d.spot_size = math.radians(l['angle'] or 60); d.spot_blend = l['blend']
        if l['kind'] == 'area': d.shape = 'RECTANGLE'; d.size, d.size_y = l['wide']; d.spread = math.radians(l['angle'] or 180)
        if l['kind'] == 'sun': d.angle = l['size']
        o = bpy.data.objects.new(l['name'], d); bpy.context.scene.collection.objects.link(o); o.location = TURN @ np.array(l['at']); o['layer'] = l['layer']
        if l['aim'] is not None: v = Matrix(np.eye(3).tolist()); dr = TURN @ (np.array(l['aim'], float) - np.array(l['at'], float)); from mathutils import Vector; o.rotation_euler = Vector(dr.tolist()).to_track_quat('-Z', 'Y').to_euler()


def camera(eye, at, fov=24, size=(960, 540)):
    """fov: vertical, as in the game."""
    from mathutils import Vector
    s = bpy.context.scene; c = bpy.data.cameras.new('cam'); c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); o = bpy.data.objects.new('cam', c); s.collection.objects.link(o); e, a = TURN @ np.array(eye, float), TURN @ np.array(at, float); o.location = e; o.rotation_euler = Vector((a - e).tolist()).to_track_quat('-Z', 'Y').to_euler(); s.camera = o; s.render.resolution_x, s.render.resolution_y = size; s.render.resolution_percentage = 100; return o


def shoot(path, eye, at, fov=24, size=(960, 540), samples=24, exposure=0):
    s = bpy.context.scene; camera(eye, at, fov, size); s.cycles.samples = samples; s.view_settings.exposure = exposure; s.render.image_settings.file_format = 'JPEG'; s.render.filepath = path; bpy.ops.render.render(write_still=True); return path
