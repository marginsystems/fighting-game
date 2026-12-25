"""Builds the foundry: python3 tools/stage/fetch.py once, then python3 tools/stage/build.py
Writes public/stage/stage.glb, the texture sheets in public/stage/tex and tools/stage/.cache/stage.blend (for bake.py). --size 1024 sets the texture size, --no-tex skips the pictures, --words paints only the words on the walls."""
import importlib, json, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
import kit as K, blend as B, lights
T0 = time.time(); arg = lambda n, d: type(d)(sys.argv[sys.argv.index(n) + 1]) if n in sys.argv else d
SIZE = arg('--size', 1024); PARTS = ['hall', 'ladle', 'furnace', 'crane', 'gears', 'hammer', 'props', 'pits']


def noise(n, cells, seed, octaves=5, stretch=(1, 1)):
    """Tileable cloud noise 0..1."""
    r = np.random.default_rng(seed); out = np.zeros((n, n)); amp = 1
    for o in range(octaves):
        c = (max(1, int(cells * stretch[0])) * 2 ** o, max(1, int(cells * stretch[1])) * 2 ** o); g = r.random((min(c[0], n), min(c[1], n))); out += amp * nd.zoom(np.pad(g, 3, 'wrap'), (n / g.shape[0], n / g.shape[1]), order=3, mode='grid-wrap', grid_mode=True)[int(3 * n / g.shape[0]):, int(3 * n / g.shape[1]):][:n, :n]; amp *= .55
    return (out - out.min()) / (out.max() - out.min())


def save(a, path, q=86, size=None):
    im = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8)); im = im.resize(size, Image.LANCZOS) if size and im.size != size else im; im.save(path, quality=q, method=5); return os.path.getsize(path)


def channels(n, sz, raw):
    """(occlusion, roughness, metal) of a scan, from one picture or from three."""
    if os.path.exists(f'{K.CACHE}/tex/{n}_arm.jpg'): return raw(n, 'arm').convert('RGB').resize(sz, Image.LANCZOS)
    g = lambda k, d: raw(n, k).convert('L').resize(sz, Image.LANCZOS) if os.path.exists(f'{K.CACHE}/tex/{n}_{k}.jpg') else Image.new('L', sz, d)
    return Image.merge('RGB', (g('alpha' if n == 'mesh' else 'ao', 255), g('rough', 150), g('metal', 0)))


def surface(n, out, raw):
    px = SIZE // 2 if n in ('mesh', 'sheet') else SIZE; sz = (px, px); c, m = raw(n, 'colour').convert('RGB').resize(sz, Image.LANCZOS), channels(n, sz, raw)
    return save(c, f'{out}/{n}_c.webp', 82) + save(raw(n, 'normal').convert('RGB'), f'{out}/{n}_n.webp', 84, sz) + save(m, f'{out}/{n}_m.webp', 76)


def enamel(raw):
    """Green machine paint after forty years: the scan of the green sheet, with the rust, the chips and the runs of the yellow one knocked into it, in patches, as tools and bolts do it. Returns colour, normal, (occlusion, roughness, metal)."""
    n = SIZE; f = lambda s, k: np.asarray(channels(s, (n, n), raw) if k == 'arm' else raw(s, k).convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255.; g, y, st, gn, yn, gm, ym = f('green', 'colour') ** 2.2, f('yellow', 'colour') ** 2.2, f('steel', 'colour') ** 2.2, f('green', 'normal'), f('yellow', 'normal'), f('green', 'arm'), f('yellow', 'arm')
    soft = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); blur = lambda x, s: nd.gaussian_filter(x, s, mode='wrap'); light = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)
    ratio = y[..., 1] / np.maximum(y[..., 0], .004); rust = soft(-ratio, -.36, -.20); where, stain, fine = noise(n, 4, 41, 4), noise(n, 3, 43, 5, (1, .5)), noise(n, 90, 42, 3)       # yellow paint holds twice the green of its rust
    chip = soft(rust - .62 * soft(-where, -.62, -.40) + .20 * (fine - .5), .38, .52); sl = light(st); bare = chip * soft(blur(chip, 3.5) + .9 * (fine - .5) + .5 * (stain - .5), .80, .98)            # paint gone; here and there in a chip the steel itself
    rim = np.clip(blur(chip, 1.6) * 2 - .1, 0, 1) * (1 - chip); run = np.zeros((n, n), np.float32); v = blur(chip, .8) * (fine > .42)
    for i in range(1, 80): run = np.maximum(run, np.roll(v, i, 0) * (1 - i / 80) ** 1.4)                                         # rust that ran down from it
    run = blur(run, .7) * (1 - chip); drip = np.clip(noise(n, 26, 44, 4, (.07, 1)) * 1.5 - .62, 0, 1); l = light(g); base = (g * .55 + l[..., None] * .45) * ((1 + 1.5 * (l / np.median(l) - 1)).clip(.4, 2.2) * (.74 + .52 * stain) * (1 - .42 * drip))[..., None]
    old = y * .46 + light(y)[..., None] * .20; steel = np.array([.105, .104, .100], np.float32) * (sl / np.median(sl)).clip(.3, 2.2)[..., None]; mix = lambda a, b, k: a + (b - a) * k[..., None]
    col = mix(base * (1 + .5 * rim[..., None]), np.array([.070, .038, .020], np.float32), .55 * run); col = mix(mix(col, old, chip), steel, .75 * bare); dy, dx = np.gradient(blur(-chip * .0011, .8)); k = chip[..., None]
    nor = (gn * 2 - 1) * np.array([1.6, 1.6, 1], np.float32) * (1 - k) + (yn * 2 - 1) * np.array([1.5, 1.5, 1], np.float32) * k + np.stack([-dx * n / 2., dy * n / 2., np.zeros((n, n))], -1); nor /= np.linalg.norm(nor, axis=2, keepdims=True)
    rough = (gm[..., 1] + .16 * (stain - .5) - .22 * drip + .15 * run) * (1 - chip) + np.clip(ym[..., 1] + .08 - .22 * bare, 0, 1) * chip; return np.clip(col, 0, 1) ** (1 / 2.2), nor * .5 + .5, np.clip(np.stack([gm[..., 0] * (1 - .25 * chip), rough, np.maximum(gm[..., 2] * (1 - chip), .8 * bare)], -1), 0, 1)


def textures():
    """All pictures. A missing source costs its own surface: the others are written, and the build ends with an error that names it."""
    out = f'{K.OUT}/tex'; os.makedirs(out, exist_ok=True); total = 0; lost = []; raw = lambda n, k: Image.open(f'{K.CACHE}/tex/{n}_{k}.jpg')
    for n in ('steel', 'rust', 'paint', 'yellow', 'green', 'brick', 'concrete', 'sheet', 'mesh', 'floor'):          # tread plate comes out of the picture of the floor
        try: total += plates(out) if n == 'floor' else sum(save(a, f'{out}/green_{k}.webp', q) for a, k, q in zip(enamel(raw), 'cnm', (82, 84, 76))) if n == 'green' else surface(n, out, raw)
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
    for name, paint in ('words', lambda: words(out)), ('sky', lambda: night(f'{K.OUT}/sky.webp')):
        try: total += paint()
        except Exception as e: lost.append(name); print('WITHOUT', name, repr(e)[:200])       # whatever goes wrong with one of them, the others are painted, and main() stops at the end and names it
    print('textures: %.2f MB' % (total / 1e6)); return lost


def plates(out):
    """The casting floor, 5 x 2.5 m: four steel plates of 2.5 x 1.25 m, one of them tread plate. Scanned steel, cut to plates: open joints along, weld beads across, countersunk screws.
    floor.js shifts, tilts and tones every plate by its own number, so the pattern never repeats on the whole floor."""
    w, h = SIZE * 4, SIZE * 2; px = w / 5.; r = np.random.default_rng(21); f32 = np.float32; raw = lambda n, k, m: np.asarray(Image.open(f'{K.CACHE}/tex/{n}_{k}.jpg').convert(m).resize((big[n], big[n]), Image.LANCZOS), f32) / 255.; big = dict(steel=int(round(1.2 * px)), tread=int(round(1.0 * px)))
    grey = lambda a: (a ** 2.2) @ np.array([.2126, .7152, .0722], f32); src = {}
    for n in big:
        c = raw(n, 'colour', 'RGB'); arm = raw(n, 'arm', 'RGB') if os.path.exists(f'{K.CACHE}/tex/{n}_arm.jpg') else np.stack([np.ones(c.shape[:2], f32), raw(n, 'rough', 'L'), raw(n, 'metal', 'L')], -1); y = grey(c); rust = np.clip((c[..., 0] - c[..., 2] - (.06 if n == 'steel' else .10)) * 5, 0, 1); src[n] = dict(y=np.clip(y / np.median(y), .3, 2.2) ** .8, rust=rust * (1 if n == 'steel' else .3), n=raw(n, 'normal', 'RGB') * 2 - 1, rough=arm[..., 1], ao=arm[..., 0])
    Y, X = np.mgrid[0:h, 0:w].astype(f32) / px; col = np.zeros((h, w, 3), f32); nor = np.zeros((h, w, 2), f32); arm = np.zeros((h, w, 3), f32); H = np.zeros((h, w), f32)       # H: height in metres
    slow = np.tile(noise(SIZE * 2, 3, 31, 5), (1, 2)).astype(f32); fine = np.tile(noise(SIZE * 2, 40, 32, 4), (1, 2)).astype(f32); LX, LZ = 2.5, 1.25
    for row, x0, kind, tone in ((0, 0., 'steel', 1.0), (0, 2.5, 'steel', .86), (1, 1.25, 'steel', 1.08), (1, 3.75, 'tread', .92)):
        a = src[kind]; x = (X - x0) % 5.; z = Y - row * LZ; m = (x < LX) & (z >= 0) & (z < LZ); iy, ix = np.nonzero(m); n = big[kind]; u = ((x[m] * px + r.integers(n)).astype(int)) % n; v = ((z[m] * px + r.integers(n)).astype(int)) % n; flip = r.random() < .5 and kind == 'steel'; u = n - 1 - u if flip else u
        y = a['y'][v, u] * tone; rust = a['rust'][v, u] * .55; col[iy, ix] = y[:, None] * (np.array([.205, .207, .212], f32) * (1 - rust[:, None]) + np.array([.20, .125, .080], f32) * rust[:, None]); q = a['n'][v, u, :2] * (1.0 if kind == 'steel' else 1.15); q[:, 0] *= -1 if flip else 1; nor[iy, ix] = q; ro = a['rough'][v, u]; ro = (ro - ro.mean()) / max(ro.std(), .01); arm[iy, ix] = np.stack([a['ao'][v, u], np.clip((.43 if kind == 'steel' else .47) + .07 * ro + .30 * rust, .2, .95), 1 - .85 * rust], -1)
        dx = np.minimum(x, LX - x); dz = np.minimum(z, LZ - z); long_, short = np.where(m, dz, 9), np.where(m, dx, 9); wob = (fine - .5) * .004
        H += np.where(m, -.0035 * np.clip(1 - (long_ - .0025 + wob * .3) / .0030, 0, 1) ** .7, 0)                                     # open joint, its edge rounded by feet and wheels
        bead = np.clip(1 - (short / (.0105 + wob)) ** 2, 0, 1); H += np.where(m, .0016 * np.sqrt(bead) * (1 + .22 * np.sin(z * 2 * math.pi / .0075 + 9 * bead)), 0)          # weld bead with its ripples
        col *= (1 - .42 * np.where(m, np.exp(-(short / .030) ** 2) * (1 - bead * .5), 0))[..., None]; col *= (1 - .75 * np.where(m, np.clip(1 - long_ / .0045, 0, 1), 0) - .22 * np.where(m, np.exp(-(long_ / .035) ** 2) * slow, 0))[..., None]; arm[..., 0] *= 1 - .8 * np.where(m, np.clip(1 - long_ / .005, 0, 1), 0); arm[..., 1] += np.where(m, .12 * bead + .20 * np.exp(-(long_ / .02) ** 2), 0)
        for sx, sz in [(i, j) for i in (.10, .56, 1.02, 1.48, 1.94, 2.40) for j in (.085, LZ - .085)]:                     # countersunk screws with a slot, some full of dirt
            cx, cz = (x0 + sx) % 5., row * LZ + sz; i0, j0 = int(cx * px), int(cz * px); k = int(.03 * px); yy, xx = np.mgrid[-k:k + 1, -k:k + 1].astype(f32) / px; d = np.hypot(xx, yy); t = r.random() * math.pi; slot = np.abs(xx * math.cos(t) + yy * math.sin(t)); full = r.random(); sl = (np.s_[(np.arange(-k, k + 1) + j0) % h][:, None], np.s_[(np.arange(-k, k + 1) + i0) % w][None])
            H[sl] += -.0012 * np.exp(-((d - .0145) / .0014) ** 2) - .0014 * (1 - .8 * full) * np.clip((.0016 - slot) / .0008 + .5, 0, 1) * (d < .0125) + .0003 * (d < .0135); g = 1 - .55 * np.exp(-((d - .0145) / .0022) ** 2) - .45 * full * np.exp(-(slot / .002) ** 2) * (d < .0125); col[sl] *= g[..., None] * np.where(d < .0135, 1.18, 1)[..., None]; arm[sl[0], sl[1], 1] += np.where(d < .0135, -.06, 0)
    gy, gx = np.gradient(nd.gaussian_filter(H, .7, mode='wrap')); nx, ny = nor[..., 0] - gx * px, nor[..., 1] + gy * px; k = 1 / np.sqrt(1 + nx ** 2 + ny ** 2); nrm = np.stack([nx * k, ny * k, k], -1) * .5 + .5
    col *= (.90 + .20 * slow)[..., None]; col = np.clip(col, 0, 1) ** (1 / 2.2); arm = np.clip(arm, 0, 1)
    return save(col, f'{out}/floor_c.webp', 82) + save(nrm, f'{out}/floor_n.webp', 86) + save(arm, f'{out}/floor_m.webp', 78)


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


def words(out):
    """Old words on the long walls and over the gallery, white on black: a row for each wall, 10 x 1.25 m, a word for each of its two bays."""
    k = 4; im = Image.new('L', (1024 * k, 384 * k), 0); d = ImageDraw.Draw(im); f = ImageFont.truetype(f'{K.OUT}/../fonts/big-shoulders-display.woff2', 128 * k); f.set_variation_by_axes([800])
    for i, word in enumerate(('SAFETY', 'FIRST', 'CASTING', 'BAY 4', 'HOT', 'METAL')): d.text(((256 + 512 * (i % 2)) * k, (64 + 128 * (i // 2)) * k), word, fill=255, font=f, anchor='mm')
    return save(im.resize((1024, 384), Image.LANCZOS).filter(ImageFilter.GaussianBlur(.8)), f'{out}/words_mask.webp', 80)


def main():
    if '--words' in sys.argv: os.makedirs(f'{K.OUT}/tex', exist_ok=True); return print('words', words(f'{K.OUT}/tex'))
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
