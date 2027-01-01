"""Bakes the light of the foundry with Cycles, from the blend file that build.py wrote. One command does everything.

  python3 tools/stage/bake.py                                                              quick, on the processor
  python3 tools/stage/bake.py --size 4096 --floor 4096 --samples 128 --probes 512 --env 256 --resume   the final light. Add --device METAL on a Mac graphics card

--resume keeps every finished pass of the two light maps, which take most of the time. The light field and the dots run in one go after them (the dots alone: an hour at 128 samples on four cores of a processor).
--only light --tone cool makes one of the two pictures of the light maps, --tone hot the other one: with --only floor in the same way four machines share the work of three and a half hours.

Writes into public/stage:
  light_cool.webp, light_hot.webp   light maps of the static parts. cool: moon, lamps and the bounce of the key light. hot: pour, moulds, furnace, grates
  floor_cool.webp, floor_hot.webp   the same for the casting floor, seen from above. Key and pour shine live there, so only their bounce is in it
  dots.bin                          the two layers per vertex for small static things, and occlusion for the parts that move. The light is measured on the faces and the
                                    vertices are worked out from it, because the vertices of a post or a rail often sit hidden inside the next part
  field.bin                         the light field: what arrives from six sides (+x -x +y -y +z -z), red green blue, cool then hot = 36 bytes per point. First the fine volume over
                                    the fight, then the wide one of the hall (layout.json: probes, hall_probes). Key, pour and furnace shine live on the fighters, so only their
                                    bounce is in it. Then one such entry for every moving machine part, for every worker of the crowd and for points on the ways of those
                                    who walk (here with all direct light but the key)
  grid.json                         where the floor map lies
  env.webp                          a panorama of the place for reflections
  bake.json                         sizes, ranges and the list of what lies where in the .bin files. field.share: how much of the bounce at the fight belongs to key, pour and furnace, so that it goes out with its lamp
Options: --blend file, --size 1024 (light map), --floor 1024 (floor map), --samples 48, --probes 64 (samples per probe direction), --env 96 (samples),
  --device CPU|METAL|CUDA|OPTIX|HIP|ONEAPI, --threads 0 (all), --only light,floor,dots,probes,people,env (people: what stands behind the volumes in field.bin, a minute), --out folder,
  --resume (keeps every finished pass in the cache and goes on from there after a stop), --only dots --fresh (measures only parts that are new or have another number of points: minutes instead of an hour. A part that was moved keeps its number of points, so name it: --fresh static__rust,static_pits_left__paint)"""
import json, math, os, sys, time
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy import ndimage as nd
import bpy
from mathutils import Matrix
import kit as K, blend as B
T0 = time.time(); arg = lambda n, d: type(d)(sys.argv[sys.argv.index(n) + 1]) if n in sys.argv else d
SIZE, FLOOR, SPP, PSPP, ESPP, DEV, THREADS, OUT = arg('--size', 1024), arg('--floor', 1024), arg('--samples', 48), arg('--probes', 64), arg('--env', 96), arg('--device', 'CPU'), arg('--threads', 0), arg('--out', K.OUT)
os.makedirs(OUT, exist_ok=True); ONLY = arg('--only', 'light,floor,dots,probes,env').split(','); BLEND, RESUME = arg('--blend', f'{K.CACHE}/stage.blend'), '--resume' in sys.argv; TONES = arg('--tone', 'cool,hot').split(',')
if not TONES or set(TONES) - {'cool', 'hot'}: sys.exit(f'--tone takes cool, hot or cool,hot, not {",".join(TONES)}')
POWER, RANGE = 2.5, dict(cool=5.0, hot=24.0, env=24.0, probe=24.0)                         # 8 bits per colour: light = (value / 255) ^ POWER * RANGE
L = K.LAYOUT; HEAT = ('hot', 'pour', 'furnace')
say = lambda *a: print('[bake %6.1fs]' % (time.time() - T0), *a, flush=True)
code = lambda a, layer: np.clip(np.round((np.clip(a, 0, RANGE[layer]) / RANGE[layer]) ** (1 / POWER) * 255), 0, 255).astype(np.uint8)


def ready():
    bpy.ops.wm.open_mainfile(filepath=BLEND); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.use_adaptive_sampling = False; c.max_bounces = 4; c.diffuse_bounces = 4; c.sample_clamp_indirect = 6; c.use_denoising = False; s.render.bake.use_pass_color = False; s.render.use_persistent_data = True
    lost = [i.name for i in bpy.data.images if i.source == 'FILE' and i.users and not i.packed_file and not os.path.exists(bpy.path.abspath(i.filepath))]          # Blender goes on without them, and every surface sends pink light on
    if lost: sys.exit('no bake: %s does not find %d of its pictures (%s ...). They are looked for beside it: leave it where build.py wrote it' % (BLEND, len(lost), ', '.join(lost[:3])))
    if THREADS: s.render.threads_mode = 'FIXED'; s.render.threads = THREADS
    if DEV != 'CPU':
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = DEV; p.get_devices()
        for d in p.devices: d.use = d.type == DEV
        c.device = 'GPU'; say('graphics card:', [d.name for d in p.devices if d.use])
    for o in bpy.data.objects:
        if o.type == 'LIGHT': o.visible_camera = False
        if o.name.startswith('lamp_') or '__lamp' in o.name: o.visible_shadow = o.visible_diffuse = o.visible_glossy = False
        if '__mesh' in o.name: o.visible_shadow = o.visible_diffuse = False   # wire mesh has no thickness here
    return s


def burn(*names):
    """Which lamps burn. The night sky belongs to cool. No name: only the world as it is."""
    for o in bpy.data.objects:
        if o.type == 'LIGHT': o.hide_render = o.get('layer') not in names
    if names: bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = L['sky']['gain'] if 'cool' in names else 0.0


def still(on):
    """Machines that move are left out of the light. The side barriers only shake, so they stay."""
    for n in json.loads(bpy.context.scene['labels']):
        if not n.startswith(('static', 'barrier')) and n in bpy.data.objects: bpy.data.objects[n].hide_render = on


def glow(on):
    """Glowing surfaces do not light the bake, lamps stand in for them: less noise."""
    for m in bpy.data.materials:
        for n in (m.node_tree.nodes if m.node_tree else []):
            if n.type == 'BSDF_PRINCIPLED':
                e = n.inputs['Emission Strength']
                if on: e.default_value = m.get('was', e.default_value); [setattr(l, 'is_muted', False) for l in e.links]
                else:
                    m['was'] = e.default_value; e.default_value = 0; [setattr(l, 'is_muted', True) for l in e.links]


def pick(objs):
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in objs: o.hide_render = False; o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def bake(objs, kind='DIFFUSE', passes=('DIRECT', 'INDIRECT'), target='IMAGE_TEXTURES', samples=None):
    pick(objs); bpy.context.scene.cycles.samples = samples or SPP; kw = dict(pass_filter=set(passes)) if kind == 'DIFFUSE' else {}
    bpy.ops.object.bake(type=kind, target=target, margin=0, use_clear=True, **kw)


def denoise(a, name):
    """Photographs the noisy light map with a flat camera, so that the denoiser of Cycles cleans it (the compositor is not reliable in the Python package)."""
    h, w = a.shape[:2]; im = bpy.data.images.new('noisy_' + name, w, h, float_buffer=True, is_data=True); im.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1))], 2).astype(np.float32)[::-1].ravel()); s = bpy.data.scenes.new('denoise'); s.render.engine = 'CYCLES'; c = s.cycles; c.samples = 1; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB'; c.pixel_filter_type = 'BOX'; c.filter_width = .01; c.device = bpy.context.scene.cycles.device
    me = bpy.data.meshes.new('sheet'); me.from_pydata([(-.5, -.5, 0), (.5, -.5, 0), (.5, .5, 0), (-.5, .5, 0)], [], [(0, 1, 2, 3)]); u = me.uv_layers.new(name='uv'); u.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); m = bpy.data.materials.new('sheet'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); i, e, o = t.nodes.new('ShaderNodeTexImage'), t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial'); i.image = im; i.interpolation = 'Closest'; t.links.new(i.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], o.inputs[0]); me.materials.append(m); s.collection.objects.link(bpy.data.objects.new('sheet', me))
    d = bpy.data.cameras.new('flat'); d.type = 'ORTHO'; d.ortho_scale = 1; k = bpy.data.objects.new('flat', d); k.location = (0, 0, 1); s.collection.objects.link(k); s.camera = k; r = s.render; r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = f'{K.CACHE}/clean_{name}.exr'; bpy.ops.render.render(write_still=True, scene=s.name)
    q = bpy.data.images.load(r.filepath); out = np.empty(w * h * 4, np.float32); q.pixels.foreach_get(out); bpy.data.images.remove(q); bpy.data.scenes.remove(s); out = np.maximum(out.reshape(h, w, 4)[::-1, :, :3], 0); say('denoised', name, 'mean before %.4f after %.4f' % (a.mean(), out.mean())); return out


def calm(a, b, charts, reach=4, k=.7):
    """Cleans a light map made of many small charts from two independent halves (non-local means). A texel is averaged with texels of its own chart whose surroundings look the same beyond the noise.
    The noise is what the halves disagree on, and each half gets its weights from the other one. So shadows keep their edge and nothing leaks from chart to chart."""
    on = charts > 0; fit = 1 / np.maximum(nd.uniform_filter(on.astype(np.float32), 5), .02); grey = [np.where(on, q.mean(2), 0).astype(np.float32) for q in (a, b)]; var = np.where(on, nd.uniform_filter((grey[0] - grey[1]) ** 2 / 2, 5) * fit, 0); h, w = on.shape
    num = [np.where(on[..., None], q, 0).astype(np.float32) for q in (a, b)]; src = [q.copy() for q in num]; den = [on.astype(np.float32).copy() for _ in (a, b)]
    for dy in range(0, reach + 1):
        for dx in range(-reach, reach + 1):
            if (dy == 0 and dx <= 0) or dx * dx + dy * dy > reach * reach + 1: continue
            P = (slice(0, h - dy), slice(max(0, -dx), w - max(0, dx))); Q = (slice(dy, h), slice(max(0, dx), w - max(0, -dx))); same = (charts[P] == charts[Q]) & on[P]; two = var[P] + var[Q]
            for i in (0, 1):
                g = grey[1 - i]; d = np.where(same, ((g[P] - g[Q]) ** 2 - var[P] - np.minimum(var[P], var[Q])) / (1e-5 + k * k * two), 0); m = np.exp(-np.maximum(nd.uniform_filter(d, 3), 0)) * same
                num[i][P] += m[..., None] * src[i][Q]; den[i][P] += m; num[i][Q] += m[..., None] * src[i][P]; den[i][Q] += m
    out = sum(n / np.maximum(d, 1e-6)[..., None] for n, d in zip(num, den)) / 2; say('calmed, noise before %.3f, mean before %.4f after %.4f' % (np.sqrt(var[on].mean()), (a[on].mean() + b[on].mean()) / 2, out[on].mean())); return out


def spread(a, full):
    """Fills the empty texels between the charts with the nearest light."""
    idx = nd.distance_transform_edt(~full, return_distances=False, return_indices=True); return np.nan_to_num(a)[idx[0], idx[1]]


def paper(one, size, uv):
    """An empty picture for the light, tied to all materials of the object. Returns (bake it, clean up)."""
    u = one.data.uv_layers; u[uv].active = True; u['uv'].active_render = True; im = bpy.data.images.new('light', size, size, float_buffer=True, alpha=True, is_data=True)
    for m in one.data.materials: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; n.name = 'BAKE'; m.node_tree.nodes.active = n
    def run(names, passes=('DIRECT', 'INDIRECT'), samples=None, seed=0):
        kept = f'{K.CACHE}/pass_{"_".join([uv, str(size), str(samples or SPP), *names, *passes, str(seed), str(int(os.path.getmtime(BLEND)))])}.npy'      # with --resume every finished pass stays, and a bake that was stopped goes on with the next one
        if RESUME and os.path.exists(kept): say('kept', *names, *passes); return np.load(kept).astype(np.float32)
        bpy.context.scene.cycles.seed = seed; burn(*names); bake([one], passes=passes, samples=samples); a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); say('baked', *names, *passes); a = a.reshape(size, size, 4)[::-1].copy()
        if RESUME: np.save(kept + '.part.npy', a.astype(np.float16)); os.replace(kept + '.part.npy', kept)
        return a
    def done():
        for m in one.data.materials: m.node_tree.nodes.remove(m.node_tree.nodes['BAKE'])
        bpy.data.images.remove(im)
    return run, done


def keep(a, name, layer):
    np.save(f'{K.CACHE}/{name}.npy', a.astype(np.float16)); Image.fromarray(code(a, layer)).save(f'{OUT}/{name}.webp', quality=93, method=6); say(name, 'mean %.3f, 99%% below %.2f, %d kB' % (a.mean(), np.percentile(a, 99), os.path.getsize(f'{OUT}/{name}.webp') // 1000))


def white(name):
    """Pure white that only scatters: what lands on it is the light itself."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); d, o = t.nodes.new('ShaderNodeBsdfDiffuse'), t.nodes.new('ShaderNodeOutputMaterial'); d.inputs['Color'].default_value = (1, 1, 1, 1); t.links.new(d.outputs[0], o.inputs['Surface']); return m


def receiver(objs, lift=.0015):
    """A white copy just in front of the surfaces. It takes light and no ray sees it (only rays in fog could, and there is none: Blender 4.4 leaves out what nothing can see): so metal, colour and relief of the surface itself never get into the light, and the bounced light still comes from the real materials."""
    copies = []
    for o in objs: c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); c.parent = None; c.matrix_world = o.matrix_world; copies.append(c)
    pick(copies); bpy.ops.object.join() if len(copies) > 1 else None; one = bpy.context.view_layer.objects.active; me = one.data; n = len(me.vertices); p = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', p); q = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', q); i = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', i)
    d = np.zeros((n, 3), np.float32); np.add.at(d, i, q.reshape(-1, 3)); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); me.vertices.foreach_set('co', (p.reshape(-1, 3) + d * lift).ravel()); me.materials.clear(); me.materials.append(white('paper')); me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), np.int32)); me.update()
    one.visible_camera = one.visible_diffuse = one.visible_glossy = one.visible_transmission = one.visible_shadow = False; return one


def light(meta):
    """The light map of everything that stands still, except the floor."""
    one = receiver([o for o in bpy.data.objects if o.name.startswith('static__') and '__dots' not in o.name and '__floor' not in o.name and o.type == 'MESH']); say('light maps:', len(one.data.polygons), 'triangles'); run, done = paper(one, SIZE, 'light')
    # many lamps and one lamp per sample: direct light needs four times the samples and costs a quarter. Two independent halves, so that calm() can tell noise from shadow
    half = lambda n: max(1, n // 2); mix = lambda names, k, both=True: run(names, ('INDIRECT',), half(SPP), k) + (run(names, ('DIRECT',), half(SPP) * 4, k + 10) if both else 0); halves = {}
    if 'cool' in TONES: halves['cool'] = [mix(['cool'], k) + mix(['key'], k + 4, False) for k in (1, 2)]
    if 'hot' in TONES: halves['hot'] = [mix(HEAT, k) for k in (3, 4)]
    full = next(iter(halves.values()))[0][..., 3] > .5; charts = nd.label(full)[0]; say('texels used: %.0f%%, %d charts' % (full.mean() * 100, charts.max()))
    with ThreadPoolExecutor(2) as pool: clean = list(pool.map(lambda q: calm(q[0][..., :3], q[1][..., :3], charts), halves.values()))
    for name, a in zip(halves, clean): keep(spread(a, full), f'light_{name}', name)
    done(); bpy.data.objects.remove(one, do_unlink=True); meta['light'] = dict(size=SIZE, samples=SPP)


def floor(meta):
    """The casting floor from above, [middle x, middle z, width, depth] as in grid.json. Holes over the grates stay holes."""
    x, z, w, d = L['atlas']; one = receiver([bpy.data.objects['static__floor']]); me = one.data; u = me.uv_layers.new(name='plan'); v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); i = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', i); v = v.reshape(-1, 3)[i]
    u.data.foreach_set('uv', np.stack([(v[:, 0] - x) / w + .5, (v[:, 1] + z) / d + .5], 1).astype(np.float32).ravel()); run, done = paper(one, FLOOR, 'plan')
    for name, (lamps, more) in dict(cool=(['cool'], ['key']), hot=(['hot', 'furnace'], ['pour'])).items():
        if name not in TONES: continue
        a = run(lamps); full = a[..., 3] > .5; a = a[..., :3] + run(more, ('INDIRECT',))[..., :3]; a = denoise(spread(a, full), 'floor_' + name); keep(spread(a, full), f'floor_{name}', name)
    done(); bpy.data.objects.remove(one, do_unlink=True); meta['floor'] = dict(size=FLOOR, samples=SPP)


def corners(objs):
    """Places and directions of all vertices, in the game's axes."""
    p, n = [], []
    for o in objs:
        me = o.data; a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a); m = np.array(o.matrix_world); p.append((a.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]) @ B.TURN); q = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', q); i = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', i); d = np.zeros((len(me.vertices), 3)); d[i] = q.reshape(-1, 3); n.append(d @ m[:3, :3].T @ B.TURN)
    return np.concatenate(p), np.concatenate(n)


def faces(objs, step=.11, most=14):
    """Places on the faces, more of them on long ones: vertices of each place, its share of them, how much face it stands for, where it is and where it looks."""
    p, n = corners(objs); t, at = [], 0
    for o in objs:
        q = np.empty(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', q); assert len(q) == len(o.data.polygons) * 3, o.name; t.append(q.reshape(-1, 3) + at); at += len(o.data.vertices)
    t = np.concatenate(t); a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]; area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2; long = np.maximum(np.linalg.norm(b - a, axis=1), np.maximum(np.linalg.norm(c - b, axis=1), np.linalg.norm(a - c, axis=1)))
    k = np.clip(np.ceil(long / step), 1, most).astype(int); f = np.repeat(np.arange(len(t)), k); i = np.arange(len(f)) - np.repeat(np.cumsum(k) - k, k); u = (i + .5) / k[f]; v = (.5 + i * .754877666 + f * .569840291) % 1; v = np.where(k[f] == 1, .5, v); r = np.where(k[f] == 1, 2 / 3, np.sqrt(u)); w = np.stack([1 - r, r * (1 - v), r * v], 1)
    # the row of places runs from a corner to the side across from it: start at the corner with the longest way
    far = np.argmin(np.stack([np.linalg.norm(c - b, axis=1), np.linalg.norm(a - c, axis=1), np.linalg.norm(b - a, axis=1)], 1), 1)[f]; w = np.take_along_axis(w, (np.arange(3)[None] - far[:, None]) % 3, 1); t = t[f]
    d = (n[t] * w[..., None]).sum(1); return t, w, area[f] / k[f] + 1e-9, (p[t] * w[..., None]).sum(1), d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9), len(p)


def fit(y, t, w, share, n, seen):
    """The light at the vertices that comes closest to what was measured on the faces (least squares, a little stiff, so that noise does not swing). Places nobody can see do not count:
    a vertex inside another part takes the light its faces have where they come out."""
    from scipy.sparse import coo_matrix, diags; from scipy.sparse.linalg import splu
    g = share * seen; m = len(t); B = coo_matrix((w.ravel(), (np.repeat(np.arange(m), 3), t.ravel())), (m, n)).tocsr(); d = np.asarray(B.T @ g).ravel(); e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); part = np.zeros(n); np.add.at(part, t.ravel(), np.repeat(share, 3) / 3)
    s = .06 * np.minimum(part[e[:, 0]], part[e[:, 1]]) / 3 + 1e-12; E = coo_matrix((np.concatenate([-s, -s]), (np.concatenate([e[:, 0], e[:, 1]]), np.concatenate([e[:, 1], e[:, 0]]))), (n, n)).tocsr(); E = E - diags(np.asarray(E.sum(1)).ravel()); N = (B.T @ diags(g) @ B + E + diags(np.full(n, 1e-14))).tocsc(); x = splu(N).solve(B.T @ (y * g[:, None]))
    on = seen > 0; lo, hi = np.full((n, y.shape[1]), np.inf), np.full((n, y.shape[1]), -np.inf)          # never brighter or darker than what lies around the vertex
    for i in range(3): np.minimum.at(lo, t[on, i], y[on]); np.maximum.at(hi, t[on, i], y[on])
    has = np.isfinite(lo[:, 0]); x[has] = np.clip(x[has], lo[has] * .8, hi[has] * 1.25); return np.maximum(x, 0), int((~has).sum())


def shared(y, p, d, seen, reach=.09, k=14):
    """Bounced light is faint and full of noise, but it changes slowly: places close together that look the same way take the mean of what all of them measured. Places inside other parts are left out."""
    from scipy.spatial import cKDTree; f = np.concatenate([p / reach, d * 3], 1); r, i = cKDTree(f).query(f, k, workers=-1); w = np.exp(-r * r) * seen[i]; return (y[i] * w[..., None]).sum(1) / np.maximum(w.sum(1, keepdims=True), 1e-9)


def dots(meta):
    """Light per vertex: cool and hot (3 bytes each) for the small static things, occlusion (1 byte) for the moving parts. With --fresh every part that is already in the file with this number of points keeps its light, unless its name begins with one of the names given after --fresh."""
    labels = json.loads(bpy.context.scene['labels']); path = f'{OUT}/dots.bin'; done = {}; fixed = [n for n in labels if n.startswith('static') and n.endswith('__dots')]; loose = [n for n in labels if not n.startswith('static')]
    if '--fresh' in sys.argv and os.path.exists(path): q = (sys.argv + [''])[sys.argv.index('--fresh') + 1]; again = tuple(q.split(',')) if q and q[0] != '-' else (); old = open(path, 'rb').read(); done = {n: old[a:a + k * b] for n, (a, k, b) in meta.get('dots', {}).items() if labels.get(n) == k and not n.startswith(again)}; say('kept:', len(done), 'of', len(fixed + loose), 'parts')
    small, move = [[bpy.data.objects[n] for n in q if n not in done] for q in (fixed, loose)]; n = max(SPP, 16)
    if small: arriving(small, n, done)
    if move: hidden(move, n, done)
    blob, where = bytearray(), {}
    for q, b in ((fixed, 6), (loose, 1)):
        for k in q: where[k] = [len(blob), labels[k], b]; blob += done[k]
    open(path, 'wb').write(blob); meta['dots'] = where; say('dots.bin %d kB' % (len(blob) // 1000))


def arriving(small, n, done):
    """Cool and hot light on small static things."""
    t, w, share, p, d, many = faces(small)
    # a sample looks at one lamp only, so direct light needs many of them (128 left 13 per cent of noise, 1024 leave 3), and what bounces even more (128 left 45)
    cool, soft, key, hot, back = measure(p, d, [(['cool'], ('DIRECT',), n * 8), (['cool'], ('INDIRECT',), n * 8), (['key'], ('INDIRECT',), n * 2), (HEAT, ('DIRECT',), n * 4), (HEAT, ('INDIRECT',), n * 8)], gap=.003); seen = ((cool + soft + key + hot + back).sum(1) > 1e-5).astype(float); y = np.concatenate([cool + shared(soft + key, p, d, seen), hot + shared(back, p, d, seen)], 1); x, lost = fit(y, t, w, share, many, seen); say('light on', len(t), 'places for', many, 'vertices,', lost, 'of them out of sight'); both, at = np.concatenate([code(x[:, :3], 'cool'), code(x[:, 3:], 'hot')], 1), 0
    for o in small: k = len(o.data.vertices); done[o.name] = both[at:at + k].tobytes(); at += k


def hidden(move, n, done):
    """How open the places on moving parts are: a white sky of its own, with all parts in place."""
    still(False); night = bpy.context.scene.world; mine = bpy.data.worlds.new('white'); mine.use_nodes = True; mine.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); near = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('static')]
    for o in near: o.hide_render = True
    bpy.context.scene.world = mine; t, w, share, p, d, many = faces(move); q = bpy.context.scene.cycles.max_bounces; c = bpy.context.scene.cycles; c.max_bounces = c.diffuse_bounces = 1
    ao, at = measure(p, d, [([], ('DIRECT', 'INDIRECT'))], gap=.003, samples=max(n, 32))[0][:, 1:2], 0; ao, lost = fit(ao, t, w, share, many, (ao[:, 0] > 2e-3).astype(float)); ao = ao[:, 0]; c.max_bounces = c.diffuse_bounces = q; bpy.context.scene.world = night
    for o in near: o.hide_render = False
    for o in move: k = len(o.data.vertices); done[o.name] = np.round(np.clip(ao[at:at + k] * 1.05, 0, 1) * 255).astype(np.uint8).tobytes(); at += k
    still(True); say('occlusion middle %.2f' % ao.mean())


def measure(places, ways, runs, tile=1, gap=.001, samples=None):
    """Light that arrives on tiny white faces (2 mm) in front of the given places, turned the given ways (game axes), one run per set of lamps: (lamps, passes) or (lamps, passes, samples). tile: pixels across per face.
    The receivers follow blender/probes.py of threejs-skills, MIT License, (c) 2026 Margin Systems."""
    c, n = np.asarray(places, float) @ B.TURN.T, np.asarray(ways, float) @ B.TURN.T; n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); u = np.where(np.abs(n[:, 2:]) < .9, np.array([[0, 0, 1.]]), np.array([[1., 0, 0]])); a = np.cross(u, n); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(n, a); cor = np.array([(0, 0), (1, 0), (1, 1), (0, 1)], float)
    v = (c[:, None] + n[:, None] * gap + (a[:, None] * (2 * cor[None, :, :1] - 1) + b[:, None] * (2 * cor[None, :, 1:] - 1)) * .001).reshape(-1, 3); m = len(c); cols = min(512, m); rows = -(-m // cols); k = np.arange(m); uv = (np.stack([k % cols, k // cols], 1)[:, None] + cor[None]) / (cols, rows)
    me = bpy.data.meshes.new('receivers'); me.vertices.add(m * 4); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(m * 4); me.loops.foreach_set('vertex_index', np.arange(m * 4, dtype=np.int32)); me.polygons.add(m); me.polygons.foreach_set('loop_start', np.arange(0, m * 4, 4, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(m, 4, np.int32)); me.update(calc_edges=True); me.uv_layers.new(name='uv').data.foreach_set('uv', uv.astype(np.float32).ravel())
    o = bpy.data.objects.new('receivers', me); bpy.context.scene.collection.objects.link(o); o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_transmission = o.visible_shadow = False; mt = white('receiver'); me.materials.append(mt); im = bpy.data.images.new('receivers', cols * tile, rows * tile, float_buffer=True, is_data=True); t = mt.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; mt.node_tree.nodes.active = t; out = []
    for lamps, passes, *own in runs: burn(*lamps); bake([o], passes=passes, samples=own[0] if own else samples or PSPP); q = np.empty(cols * rows * tile * tile * 4, np.float32); im.pixels.foreach_get(q); out.append(np.nan_to_num(q.reshape(rows, tile, cols, tile, 4).mean((1, 3)).reshape(-1, 4)[:m, :3])); say(m, 'faces', *lamps, *passes)
    bpy.data.objects.remove(o, do_unlink=True); bpy.data.images.remove(im); return out


def people():
    """Where the chest of every worker is, in the order of the rows in layout.json; then points along the ways of those who walk."""
    return [[a + (b - a) * (.5 if n == 1 else i / (n - 1)) + (1.35 if k == 1 else 0) for k, (a, b) in enumerate(zip(r['from'], r['to']))] for r in L['crowd'] + L['patrol'] for n in [r.get('n') or r['lit']] for i in range(n)]


def machines():
    """One point in front of every moving part."""
    box = {}
    for n in json.loads(bpy.context.scene['labels']):
        if n.startswith('static'): continue
        o = bpy.data.objects[n]; c = np.array([o.matrix_world @ v.co for v in o.data.vertices]) @ B.TURN; k = n.split('__')[0]; a, b = c.min(0), c.max(0); q = box.get(k); box[k] = (a, b) if q is None else (np.minimum(a, q[0]), np.maximum(b, q[1]))
    return {k: [float((a[0] + b[0]) / 2), float((a[1] + b[1]) / 2), float(b[2] + .22)] for k, (a, b) in box.items()}


def tight(a):
    """Light in one byte per colour, every step 3 per cent of the value: byte = 255 * log2(1 + light * 200) / log2(1 + most * 200)."""
    q = RANGE['probe']; return np.clip(np.round(np.log2(1 + np.clip(a, 0, q) * 200) / np.log2(1 + q * 200) * 255), 0, 255).astype(np.uint8)


def arrive(places, samples=None, apart=None):
    """What arrives from six sides at places: cold with the bounce of the key light, hot with the bounce of pour and furnace, and the direct light of those two.
    apart: a dictionary that also gets the bounce of the key, the pour and the furnace alone, because the game turns these three lamps up and down."""
    six = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float); cool, key, hot, sun, back, fire = [a.reshape(-1, 6, 3) for a in measure(np.repeat(places, 6, 0), np.tile(six, (len(places), 1)), [(['cool'], ('DIRECT', 'INDIRECT')), (['key'], ('INDIRECT',)), (['hot'], ('DIRECT', 'INDIRECT')), (['pour', 'furnace'], ('DIRECT',)), (['pour'], ('INDIRECT',)), (['furnace'], ('INDIRECT',))], tile=2, samples=samples)]
    if apart is not None: apart.update(key=key, pour=back, furnace=fire)
    return cool + key, hot + back + fire, sun


def people_only(meta, volumes=None):
    """What stands behind the volumes in field.bin: one entry for every moving part, every worker and every point on the ways, here with all direct light but the key. Alone (--only people, a minute) it keeps the volumes that are in the file."""
    f = meta['field']; path = f'{OUT}/field.bin'; n = sum(int(np.prod(v['counts'])) for v in f['volumes']); volumes = volumes or open(path, 'rb').read()[:n * 36]; parts, crowd = machines(), people(); cool, hot, sun = arrive(np.array([*parts.values(), *crowd]), PSPP * 4)
    open(path, 'wb').write(volumes + tight(np.concatenate([cool, hot + sun], 1)).tobytes()); f.update(parts=list(parts), people=len(crowd)); assert os.path.getsize(path) == (n + len(parts) + len(crowd)) * 36; say('field.bin %d kB' % (os.path.getsize(path) // 1000), '| parts', len(parts), 'workers and points on their ways', len(crowd))


def probes(meta):
    """The light field: what arrives from six sides at every point of two volumes, a fine one over the fight and a wide one for the whole hall."""
    vols = [dict(L[n]) for n in ('probes', 'hall_probes')]; sets = []
    for g in vols: nx, ny, nz = g['counts']; z, y, x = np.meshgrid(np.arange(nz), np.arange(ny), np.arange(nx), indexing='ij'); sets.append(np.array(g['origin']) + np.stack([x, y, z], -1).reshape(-1, 3) * np.array(g['spacing']))
    apart = {}; places = np.concatenate(sets); cool, hot, _ = arrive(places, apart=apart); out, at = [], 0
    # how much of the light on the fighters is the bounce of a lamp that changes by itself: the game gives this share the strength of its lamp (src/stage/index.ts)
    near = np.arange(len(places)) < len(sets[0]); near &= (np.abs(places[:, 0]) < 4) & (places[:, 1] > .2) & (places[:, 1] < 1.9) & (np.abs(places[:, 2]) < .5); lum = np.array([.2126, .7152, .0722]); part = lambda a, b: round(float((a[near] @ lum).sum() / (b[near] @ lum).sum()), 4); share = dict(key=part(apart['key'], cool), pour=part(apart['pour'], hot), furnace=part(apart['furnace'], hot)); say('bounce of the key in the cold light, of the pour and the furnace in the hot:', share)
    for g, p in zip(vols, sets):
        # a point inside a post or a pipe sees nothing: it takes the light of its neighbours
        nx, ny, nz = g['counts']; k = len(p); vol = np.concatenate([cool[at:at + k], hot[at:at + k]], 1).reshape(nz, ny, nx, 12, 3); at += k; bright = vol.sum((3, 4)); bad = bright < nd.median_filter(bright, 3, mode='nearest') * .25
        if bad.any(): idx = nd.distance_transform_edt(bad, return_distances=False, return_indices=True); vol = vol[idx[0], idx[1], idx[2]]; say('points inside things:', int(bad.sum()), 'of', k)
        out.append(vol.reshape(k, 12, 3)); mid = vol[nz // 2, min(5, ny - 1), nx // 2].mean(-1); say('%d x %d x %d points, brightest %.2f of %.0f, in the middle from +x -x +y -y +z -z: cool' % (nx, ny, nz, vol.max(), RANGE['probe']), mid[:6].round(3), 'hot', mid[6:].round(3))
    meta['field'] = dict(volumes=[{k: g[k] for k in ('origin', 'spacing', 'counts')} for g in vols], range=RANGE['probe'], samples=PSPP, share=share); json.dump(dict(atlas=L['atlas'], range=RANGE['cool'], height=0), open(f'{OUT}/grid.json', 'w'), indent=1); people_only(meta, tight(np.concatenate(out)).tobytes())


def env(meta):
    """What a polished thing in the middle of the fight reflects. u and v as in three.js equirectUv."""
    s = bpy.context.scene; glow(True); p = K.LAYOUT['pour']; q = B.mesh('stream', K.tube([p['lip'], p['hit']], p['radius'], 10), None); m = bpy.data.materials.new('stream'); m.use_nodes = True; e = m.node_tree.nodes['Principled BSDF']; e.inputs['Emission Color'].default_value = (1, .76, .46, 1); e.inputs['Emission Strength'].default_value = 26; q.materials.clear(); q.materials.append(m); st = bpy.data.objects.new('stream', q); s.collection.objects.link(st); st.visible_diffuse = st.visible_shadow = False
    for o in bpy.data.objects:
        if o.type == 'LIGHT': o.hide_render = False
    s.world.node_tree.nodes['Background'].inputs[1].default_value = L['sky']['gain']; still(False); c = B.camera((0, 1.25, 0), (5, 1.25, 0), 60, (2048, 1024)); c.data.type = 'PANO'; c.data.panorama_type = 'EQUIRECTANGULAR'; s.cycles.samples = ESPP; s.cycles.use_denoising = True; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.filepath = f'{K.CACHE}/env.exr'; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f'{K.CACHE}/env.exr'); a = np.empty(2048 * 1024 * 4, np.float32); im.pixels.foreach_get(a); a = np.nan_to_num(a.reshape(1024, 2048, 4)[::-1, :, :3]); Image.fromarray(code(a, 'env')).save(f'{OUT}/env.webp', quality=92, method=6); meta['env'] = dict(at=[0, 1.25, 0]); bpy.data.objects.remove(st, do_unlink=True); glow(False); say('env mean %.3f' % a.mean())


if __name__ == '__main__':
    path = f'{OUT}/bake.json'; meta = json.load(open(path)) if os.path.exists(path) else {}; meta.pop('probes', None); meta.pop('layers', None); ready(); glow(False); still(True)
    for n in ONLY: dict(light=light, floor=floor, dots=dots, probes=probes, people=people_only, env=env)[n](meta)
    meta.update(power=POWER, range=RANGE, labels=json.loads(bpy.context.scene['labels'])); json.dump(meta, open(path, 'w'), separators=(',', ':')); say('done')
