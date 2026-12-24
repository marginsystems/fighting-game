"""Works out the flames of the stage: a small fluid simulation of burning gas, drawn as a flip-book that runs in a loop.
  python3 tools/stage/fire.py [out=public/stage/tex/fire.webp] [only=wide,tongue] [cells=1.0] [look=folder]     needs numpy, scipy, numba, pillow. Ten minutes on four cores; cells=.5 is a quick look
Two fires: wide (a bed of burning gas, 1.1 m across, in a picture of 1.5 m) and tongue (one flame over a vent). The numbers of the book stand in src/stage/fire.json, which this program writes and src/stage/fire.js reads.
The picture is grey: how bright the fire is, stored as a square root. Under the pictures of a fire stand small ones that say how far the fire moves until the next picture, to the right and up, so that slow motion stays smooth."""
import json, os, sys, time
import numpy as np
from scipy import ndimage
from PIL import Image
from flow import Flow, sheet, small

ARG = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCALE = float(ARG.get('cells', 1)); FPS, FRAMES, BLEND, SUB = 24, int(ARG.get('frames', 54)), 14, 5
# size in metres (x, y, z), cell in metres, seconds before the first picture, half width and depth of the vent, speed of the gas, seconds that it burns, how much the air moves it, small whirls, picture in metres and pixels, pictures in a row (fire, movement)
FIRES = {
    'wide':   dict(size=(2.10, 2.30, .72), cell=.0094, warm=1.8, vent=(.56, .13), gas=.50, burn=.56, gust=.10, swirl=6., view=(1.50, 1.50), pic=(208, 208), cols=(9, 19), seed=5),
    'tongue': dict(size=(.72, 1.44, .48), cell=.0060, warm=1.4, vent=(.045, .045), gas=.75, burn=.40, gust=.035, swirl=.8, view=(.44, .806), pic=(96, 176), cols=(21, 42), seed=11),
}
LIFT, COOL, WIDTH, LOW = 11.5, 1.5, 2048, .035      # LOW: metres of picture under the vent


def run(name, o):
    """Burns one fire and returns its pictures and how far they move."""
    A = Flow(o['size'], o['cell'] / SCALE, 2); F, dx, shape = A.F, A.dx, A.shape; X = shape[0]; g = np.random.default_rng(o['seed']); t0 = time.time(); x, y, z = A.x, A.y, A.z; vx, vz = o['vent']      # it carries: gas that still burns (1 at the vent, 0 burnt out), heat
    wild, beds, gust = A.noise(g, (.035, .035), 5), A.noise(g, (.10, .2), 9), A.noise(g, (.09, .09), 7, (2,))
    edge = np.clip((1 - np.maximum(np.abs(x) / vx, np.abs(z) / vz)) * 5, 0, 1) if vx > .2 else np.clip((1 - np.hypot(x / vx, z / vz)) * 3, 0, 1); bed = edge * np.exp(-(y / .022) ** 2); roof = np.clip((y - (o['size'][1] - .42)) / .22, 0, 1); floor = np.clip((-.03 - y) / .03, 0, 1); calm = np.exp(-(roof + floor) * 40 / (FPS * SUB)).astype(np.float32)
    h = 1 / (FPS * SUB); warm = int(o['warm'] * FPS * SUB); total = warm + (FRAMES + BLEND) * SUB; pics, moves = [], []; w, ph = o['view']; pw = o['pic'][0]; cut = A.window(o['view'], o['pic'], LOW)
    for n in range(total):
        t = n * h * 34 % 256; a = int(t); f = t - a; noise = (wild[:, a] * (1 - f) + wild[:, (a + 1) % 256] * f)[:, None, :]; patch = (beds[:, a] * (1 - f) + beds[:, (a + 1) % 256] * f)[:, None, :]; wind = (gust[:, a] * (1 - f) + gust[:, (a + 1) % 256] * f)[:, None, :, :]
        s = np.clip(bed * (.85 + .60 * noise + .45 * patch), 0, 1); F[..., 3] = np.maximum(F[..., 3], s); F[..., 4] = np.maximum(F[..., 4], s * .55); F[..., 1] += s * np.maximum(o['gas'] / dx - F[..., 1], 0) * .5; F[..., 0] += s * wind[..., 0] * o['gust'] / dx; F[..., 2] += s * wind[..., 1] * o['gust'] * .6 / dx
        # burning: gas is used up, faster where it is already mixed with air; it heats, and heat fades faster the hotter it is
        q = F[..., 3]; rate = h / o['burn'] * (.55 + 1.5 * (1 - q)); burnt = np.minimum(q, rate); q -= burnt; T = F[..., 4]; T += burnt * 2.6 * (T < 1.15); T -= h * COOL * T * (.35 + T ** 2); np.clip(T, 0, 1.3, out=T)
        A.whirl(h * o['swirl']); F[..., 1] += h * LIFT / dx * T; F[..., :3] *= calm[..., None]; A.press(burnt * 1.1 / h); F[..., 1] -= F[..., 1][:, -3:, :].mean() * .5; v = A.move(h); F[..., 3:] *= (1 - roof)[..., None]
        if n >= warm and (n - warm) % SUB == 0:
            q, T = F[..., 3], F[..., 4]; soot = np.clip(q / .10, 0, 1) * np.clip((1.02 - q) / .22, 0, 1); glow = np.clip(q / .06, 0, 1) * (.12 + np.exp(-q / .16)) * np.clip(T, 0, 1.25) ** 3 * np.clip((1.02 - q) / .3, 0, 1)      # gas shines where it is nearly burnt out: thin skins with a darker inside
            thick = soot * dx * 3.5; part = np.exp(-(np.flip(np.cumsum(np.flip(thick, 2), 2), 2) - thick * .5)) * glow * dx; img = part.sum(2)
            pics.append(cut(img, w / pw / dx * .40)); q = .03 / dx; m = [cut((part * v[..., i]).sum(2), q) / (cut(img, q) + img.max() * 1e-4) * dx / FPS for i in (0, 1)]; moves.append(np.stack([m[0] / w, m[1] / ph], -1))
        if n % 60 == 0: print(f'  {name} {n}/{total} {shape} {time.time() - t0:.0f} s, fastest {np.abs(F[..., 1]).max() * dx:.1f} m/s, tallest {(np.nonzero((F[..., 3] > .1).any((0, 2)))[0].max(initial=0)) * dx - .12:.2f} m', flush=True)
    pics, moves = np.array(pics), np.array(moves)
    for i in range(BLEND): f = (i + .5) / BLEND; f = f * f * (3 - 2 * f); pics[i] = pics[i] * f + pics[FRAMES + i] * (1 - f); moves[i] = moves[i] * f + moves[FRAMES + i] * (1 - f)      # the end runs over into the start
    return pics[:FRAMES], moves[:FRAMES]


def look(name, pics, folder):
    """A sheet of the loop in the colours of the game, to judge it by eye."""
    os.makedirs(folder, exist_ok=True); p = np.clip(pics, 0, 1) ** .5; t = p * 1.05; r = 4.6 * t ** 2.4; c = np.stack([r, np.minimum(2.2 * t ** 3.6 + 1.35 * t ** 9, r * .96), np.minimum(.3 * t ** 5 + 1.75 * t ** 10, r * .9)], -1) + .012; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = (np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
    n = 8; rows = [np.hstack(c[i:i + n]) for i in range(0, len(c) - n + 1, n)]; Image.fromarray(np.vstack(rows)).save(os.path.join(folder, name + '.png'))


if __name__ == '__main__':
    done, out = {}, ARG.get('out', os.path.join(ROOT, 'public', 'stage', 'tex', 'fire.webp'))
    for name in ARG.get('only', 'wide,tongue').split(','):
        pics, moves = run(name, FIRES[name]); pics = np.clip(pics / (np.quantile(pics.max((1, 2)), .5) * .9), 0, 1); step = np.abs(np.diff(np.concatenate([pics, pics[:1]]), axis=0)).mean((1, 2)); print(f'{name}: mean {pics.mean():.3f}, steps between pictures {step[:-1].min():.4f} to {step[:-1].max():.4f}, last to first {step[-1]:.4f}, largest move {np.abs(moves).max((0, 1, 2)).round(3)}'); done[name] = pics, moves
        if 'look' in ARG: look(name, pics, ARG['look'])
    if len(done) < len(FIRES): sys.exit()
    # all pictures of a fire, then its small pictures of the movement (right | up)
    rows, book, y = [], {'about': 'Written by tools/stage/fire.py. Places in the flip-book public/stage/tex/fire.webp in pixels: at, pic and cols of the pictures, then of the pictures of the movement. view: size in metres. low: metres of picture under the vent. move: the largest movement, as a share of the picture', 'fps': FPS, 'frames': FRAMES, 'size': [WIDTH, 0], 'low': LOW}, 0
    for name, (pics, moves) in done.items():
        o = FIRES[name]; k = 4; m, top = small(moves, k); a, b = sheet(pics ** .5, o['cols'][0], WIDTH), sheet(np.concatenate([m[..., 0], m[..., 1]], 2), o['cols'][1], WIDTH)
        book[name] = {'at': y, 'pic': list(o['pic']), 'cols': o['cols'][0], 'view': list(o['view']), 'moveAt': y + len(a), 'movePic': [o['pic'][0] // k, o['pic'][1] // k], 'moveCols': o['cols'][1], 'move': round(top, 4)}; rows += [a, b]; y += len(a) + len(b)
    book['size'][1] = y; img = Image.fromarray((np.vstack(rows) * 255 + .5).astype(np.uint8)); img.convert('RGB').save(out, quality=int(ARG.get('quality', 84)), method=6); json.dump(book, open(os.path.join(ROOT, 'src', 'stage', 'fire.json'), 'w'), indent=1); print(out, img.size, os.path.getsize(out))
