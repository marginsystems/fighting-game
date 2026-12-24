"""Builds the foundry: python3 tools/stage/fetch.py once, then python3 tools/stage/build.py
Writes public/stage/stage.glb, the texture sheets in public/stage/tex and tools/stage/.cache/stage.blend (for bake.py). --size 1024 sets the texture size, --no-tex skips the pictures."""
import importlib, json, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
import kit as K, blend as B, lights
T0 = time.time(); arg = lambda n, d: type(d)(sys.argv[sys.argv.index(n) + 1]) if n in sys.argv else d
SIZE = arg('--size', 1024); PARTS = ['hall', 'ladle', 'furnace', 'crane', 'gears', 'hammer', 'props']


def noise(n, cells, seed, octaves=5, stretch=(1, 1)):
    """Tileable cloud noise 0..1."""
    r = np.random.default_rng(seed); out = np.zeros((n, n)); amp = 1
    for o in range(octaves):
        c = (max(1, int(cells * stretch[0])) * 2 ** o, max(1, int(cells * stretch[1])) * 2 ** o); g = r.random((min(c[0], n), min(c[1], n))); out += amp * nd.zoom(np.pad(g, 3, 'wrap'), (n / g.shape[0], n / g.shape[1]), order=3, mode='grid-wrap', grid_mode=True)[int(3 * n / g.shape[0]):, int(3 * n / g.shape[1]):][:n, :n]; amp *= .55
    return (out - out.min()) / (out.max() - out.min())


def save(a, path, q=86, size=None):
    im = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8)); im = im.resize(size, Image.LANCZOS) if size and im.size != size else im; im.save(path, quality=q, method=5); return os.path.getsize(path)


def surface(n, out, raw):
    s = 'plate' if n == 'floor' else n; px = SIZE * 2 if n == 'floor' else SIZE // 2 if n in ('mesh', 'sheet') else SIZE; sz = (px, px); c = raw(s, 'colour').convert('RGB').resize(sz, Image.LANCZOS)
    if os.path.exists(f'{K.CACHE}/tex/{s}_arm.jpg'): m = raw(s, 'arm').convert('RGB').resize(sz, Image.LANCZOS)
    else:
        g = lambda k, d: raw(s, k).convert('L').resize(sz, Image.LANCZOS) if os.path.exists(f'{K.CACHE}/tex/{s}_{k}.jpg') else Image.new('L', sz, d)
        m = Image.merge('RGB', (g('alpha' if n == 'mesh' else 'ao', 255), g('rough', 150), g('metal', 0)))
    return save(c, f'{out}/{n}_c.webp', 82) + save(raw(s, 'normal').convert('RGB'), f'{out}/{n}_n.webp', 84, sz) + save(m, f'{out}/{n}_m.webp', 76)


def textures():
    """All pictures. A missing source costs its own surface: the others are written, and the build ends with an error that names it."""
    out = f'{K.OUT}/tex'; os.makedirs(out, exist_ok=True); total = 0; lost = []; raw = lambda n, k: Image.open(f'{K.CACHE}/tex/{n}_{k}.jpg')
    for n in ('floor', 'steel', 'rust', 'paint', 'yellow', 'green', 'brick', 'concrete', 'sheet', 'tread', 'mesh'):
        try: total += surface(n, out, raw)
        except OSError as e: lost.append(n); print('WITHOUT', n, repr(e)[:200])
    try:
        for k, o, q in (('colour', 'c', 82), ('normal', 'n', 84), ('arm', 'm', 76)): total += save(Image.open(f'{K.CACHE}/tex/props_{k}.png'), f'{out}/props_{o}.webp', q)
    except OSError as e: lost.append('props'); print('WITHOUT', 'props', repr(e)[:200])       # props.build() writes them, and it may have been skipped
    n = 512                                                                 # shared dirt: r cloud, g drips, b scratches, a fine speckle
    cloud = noise(n, 4, 1); drips = np.clip(noise(n, 22, 2, 4, (.09, 1)) * 1.25 - .15, 0, 1); im = Image.new('L', (n * 2, n * 2), 0); d = ImageDraw.Draw(im); r = np.random.default_rng(5)
    for i in range(900):
        x, y, a, l = r.random() * n * 2, r.random() * n * 2, r.normal(0, .5) + (0 if r.random() < .6 else 1.5), r.exponential(70) + 8
        for ox in (-n * 2, 0, n * 2):
            for oy in (-n * 2, 0, n * 2): d.line([(x + ox, y + oy), (x + ox + math.cos(a) * l, y + oy + math.sin(a) * l)], fill=int(r.uniform(60, 255)), width=1 if r.random() < .85 else 2)
    scr = np.asarray(im.resize((n, n), Image.LANCZOS)) / 255.; total += save(np.stack([cloud, drips, np.clip(scr * 1.6, 0, 1)], -1), f'{out}/dirt.webp', 90)
    total += floor_mask(out)
    try: total += night(f'{K.OUT}/sky.webp')
    except (OSError, RuntimeError) as e: lost.append('sky'); print('WITHOUT', 'sky', repr(e)[:200])       # Blender says RuntimeError when the file is not there
    print('textures: %.2f MB' % (total / 1e6)); return lost


def night(path):
    """The sky of the game: the same picture as in Blender, already turned. The shader undoes the curve: light = -ln(1 - c * c * (.9 * c + .1)) / 1.1."""
    import bpy
    k = K.LAYOUT['sky']; im = bpy.data.images.load(f"{K.CACHE}/sky/{k['file']}_4k.hdr"); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); a = np.roll(a.reshape(h, w, 4)[::-1, :, :3], -int(round(k['turn'] * w)), 1)
    x = np.linspace(0, 1, 4096); return save(np.interp(1 - np.exp(-1.1 * a), x * x * (.9 * x + .1), x), path, 90)


def floor_mask(out):
    """Picture of the whole casting floor: r water, g worn paint, b chalk, 96 pixels per metre and more."""
    x0, x1, z0, z1 = -5.4, 5.4, -4.7, 4.5; w = 2048; h = int(w * (z1 - z0) / (x1 - x0) / 4) * 4; px = w / (x1 - x0); X, Z = np.meshgrid(np.linspace(x0, x1, w), np.linspace(z0, z1, h)); fit = lambda a: a[:h, :w]
    big = np.tile(noise(1024, 3, 11, 6), (2, 2)); fine = np.tile(noise(1024, 24, 12, 4), (2, 2)); low = fit(big) * .8 + fit(fine) * .2
    # water collects along the rails, by the back edge and in a few dents
    dent = sum(.42 * np.exp(-1.6 * (((X - cx) / rx) ** 2 + ((Z - cz) / rz) ** 2)) for cx, cz, rx, rz in K.LAYOUT['pools'])
    water = np.clip((low + dent - .70) / .11, 0, 1); water = nd.gaussian_filter(water, 1.2); damp = np.clip((low + dent - .47) / .30, 0, 1) * .42; wet = np.maximum(water, damp)
    S = 2; im = Image.new('L', (w, h), 0); d = ImageDraw.Draw(im); P = lambda x, z: ((x - x0) * px, (z - z0) * px); wear = fit(np.tile(noise(1024, 10, 13, 5), (2, 2)))
    for k in np.arange(-5.4, 5.4, .36):                                      # hazard stripes along the back edge and at both sides
        for za, zb in ((-4.56, -4.32), (4.16, 4.4)): d.polygon([P(k, zb), P(k + .18, zb), P(k + .36, za), P(k + .18, za)], fill=255)
    for k in np.arange(-4.3, 4.2, .36):
        for xa, xb in ((-5.32, -5.08), (5.08, 5.32)): d.polygon([P(xa, k + .36), P(xa, k + .18), P(xb, k), P(xb, k + .18)], fill=255)
    for a, b, c, e in ((-4.95, -3.05, 4.95, -3.05), (-4.95, 3.0, 4.95, 3.0), (-4.95, -3.05, -4.95, 3.0), (4.95, -3.05, 4.95, 3.0)): d.line([P(a, b), P(c, e)], fill=200, width=int(.07 * px))
    paint = np.asarray(im) / 255. * np.clip((wear - .36) / .16, 0, 1) * (1 - .55 * fit(np.tile(noise(1024, 90, 14, 2), (2, 2))))
    ch = Image.new('L', (w, h), 0); d = ImageDraw.Draw(ch); r = np.random.default_rng(3); wob = lambda pts, wd, f=210: d.line([(P(x + r.normal(0, .004), z + r.normal(0, .004))) for x, z in pts], fill=f, width=wd, joint='curve')
    circle = lambda cx, cz, rad: wob([(cx + rad * math.cos(t) * (1 + .02 * math.sin(3 * t)), cz + rad * math.sin(t)) for t in np.linspace(-.2, 6.35, 60)], 3); circle(-3.1, -.9, .42); circle(-3.1, -.9, .05); wob([(-3.7, -.9), (-2.5, -.9)], 2); wob([(-3.1, -1.5), (-3.1, -.3)], 2)
    for i in range(5): wob([(2.75 + i * .085, .55), (2.73 + i * .085, .85)], 3)
    wob([(2.68, .82), (3.2, .60)], 3); wob([(-1.7, 2.25), (-.5, 2.3)], 3); wob([(-.72, 2.18), (-.5, 2.3), (-.74, 2.42)], 3); wob([(3.4, -2.3), (3.9, -1.8)], 4); wob([(3.9, -2.3), (3.4, -1.8)], 4)
    for s, x, z, sz, tr in (('7', 1.35, -1.9, .55, 6), ('HEAT 12', -4.4, 1.55, .30, -4), ('B 3', 3.5, 2.3, .42, 8), ('1540', -2.3, -2.45, .26, 3)):
        f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf' if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf') else 'DejaVuSans.ttf', int(sz * px)); t = Image.new('L', (int(len(s) * sz * px), int(sz * px * 1.4)), 0); ImageDraw.Draw(t).text((8, 0), s, fill=190, font=f); t = t.rotate(tr, expand=True); q = P(x, z); ch.paste(255, (int(q[0]), int(q[1])), t.point(lambda v: v))
    chalk = np.asarray(ch) / 255. * np.clip((fit(np.tile(noise(1024, 160, 15, 2), (2, 2))) - .25) / .35, 0, 1) * np.clip(1.15 - water * 1.2, 0, 1)
    return save(np.stack([wet, paint, chalk], -1), f'{out}/floor_mask.webp', 88)


def main():
    S = K.Scene(); S.node('static'); B.clean(); used = []
    for n in PARTS:
        if os.path.exists(f'{K.HERE}/{n}.py'):
            t = time.time()
            try: importlib.import_module(n).build(S); used.append(n)
            except Exception as e:
                if '--strict' in sys.argv: raise
                print('SKIPPED', n, repr(e)[:300])
            print(n, round(time.time() - t, 1), 's')
    lights.build(S); S.finish(2048); os.makedirs(K.OUT, exist_ok=True); order = K.write_glb(f'{K.OUT}/stage.glb', S, dict(parts=used))
    B.clean(); B.objects(S); B.lamps(S); import bpy; bpy.context.scene['labels'] = json.dumps(order); os.makedirs(K.CACHE, exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=f'{K.CACHE}/stage.blend', compress=True); print('blend saved', round(time.time() - T0, 1), 's'); by = {}
    for (node, mat), m in S.res.items(): by[node] = by.get(node, 0) + len(m.f)
    print(by)
    if '--no-tex' not in sys.argv:
        lost = textures(); print(round(time.time() - T0, 1), 's')
        if lost: raise SystemExit('pictures without a source, run fetch.py again: ' + ', '.join(lost))


main()
