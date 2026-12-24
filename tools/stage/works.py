"""The works at night outside the hall: what stands behind the windows and the broken panes, out to the horizon. Own models from the building blocks of kit.py, lit by their own lamps,
the night sky and the moon behind them.
  python3 tools/stage/works.py                                        public/stage/works.webp, 8 minutes on four processor cores
  python3 tools/stage/works.py --wide 1024 --samples 16 --out x.jpg   a quick look. --clear: without steam, --window x0,x1,y0,y1: only this part, in degrees
  python3 tools/stage/works.py --air                                  mist, glow and sky once more, over the light that was rendered last
The picture covers 90 degrees from left to right and 25.3 degrees upwards from 3 below the horizon, seen from the middle of the fight. Everything in it is so far away that it may stay
where it is when the camera moves. The light is stored as in sky.webp (see night() in build.py)."""
import argparse, math, os, sys, time
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K
import blend as B
import bpy
from mathutils import Vector
from kit import rot, box, lathe, cyl, tube, quad, extrude, join, aim

a = argparse.ArgumentParser(); a.add_argument('--wide', type=int, default=4096); a.add_argument('--samples', type=int, default=48); a.add_argument('--out', default=f'{K.OUT}/works.webp'); a.add_argument('--threads', type=int, default=0); a.add_argument('--clear', action='store_true'); a.add_argument('--air', action='store_true'); a.add_argument('--window', default=''); ARG = a.parse_args()
SPAN, LOW, HIGH = 45, -3.0, 22.3; TALL = int(round(ARG.wide * (HIGH - LOW) / (2 * SPAN) / 4)) * 4; T0 = time.time(); say = lambda *x: print('[works %5.1fs]' % (time.time() - T0), *x, flush=True)
rng = np.random.default_rng(11); parts, lights, CLOUDS = {}, [], []; NIGHT, BRIGHT, ROOM = .42, 1.8, 2.5          # how much of the sky picture is left over the works; how much brighter the works stand in the window; the picture holds light up to so many times more than sky.webp (uWorks in sky.js)
WARM, SODIUM, WHITE, RED = (1, .74, .46), (1, .60, .26), (.92, .96, 1), (1, .05, .02)


def add(m, *q): parts.setdefault(m, []).extend(x for x in q if x is not None)
def far(az, d, y=0): r = math.radians(az); return np.array([d * math.sin(r), y, -d * math.cos(r)])


class Site:
    """A place in the works with its own zero point. Its +z looks at the hall."""
    def __init__(s, az, d, turn=0, size=1): s.o, s.T, s.k = far(az, d), rot(y=turn - az), size
    def p(s, q): return s.o + s.T @ (np.array(q, float) * s.k)
    def add(s, m, *q): add(m, *[x.move(s.o, s.T, s.k) for x in q if x is not None])
    def lamp(s, q, watts=500, colour=WARM, r=.16):
        """A lamp in the open: a bright bulb and its light."""
        c = np.array(colour) * (.9 + .2 * rng.random()); at = s.p(q); add('bulb', dye(cyl(r * 1.6, r * 1.6, 8, .02, at), c)); lights.append((at, c, watts * s.k ** 2, r))


def dye(q, c, g=1.): q.c[:, :3] = np.array(c) * g; return q
def ring(r, y, w=.1, n=36, at=(0, 0)): return tube([(at[0] + r * math.cos(t), y, at[1] + r * math.sin(t)) for t in np.linspace(0, 2 * math.pi, n + 1)], w, 6)
def bar(p, q, w=.3): p, q = np.array(p, float), np.array(q, float); return box(w, np.linalg.norm(q - p), w, 0, (p + q) / 2, aim(q - p))


def fence(s, pts, h=1.1, post=2.2, w=.05):
    """A railing along points: posts and three bars."""
    for p, q in zip(pts[:-1], pts[1:]):
        p, q = np.array(p, float), np.array(q, float); L = np.linalg.norm(q - p); n = max(1, int(L / post)); up = np.array([0, h, 0]); s.add('steel', *[bar(p + up * k, q + up * k, w) for k in (.35, .68, 1)], *[bar(p + (q - p) * i / n, p + (q - p) * i / n + up, w * 1.2) for i in range(n + 1)])


def deck(s, x, y, z, w, d, hole=0, lamps=4, watts=600, colour=WARM):
    """A platform with railing and lamps on posts."""
    g = hole
    if g: s.add('steel', box(w, .22, (d - g) / 2, 0, (x, y, z + (d + g) / 4)), box(w, .22, (d - g) / 2, 0, (x, y, z - (d + g) / 4)), box((w - g) / 2, .22, g, 0, (x + (w + g) / 4, y, z)), box((w - g) / 2, .22, g, 0, (x - (w + g) / 4, y, z)))
    else: s.add('steel', box(w, .22, d, 0, (x, y, z)))
    a, b = w / 2 - .1, d / 2 - .1; fence(s, [(x - a, y + .1, z + b), (x + a, y + .1, z + b), (x + a, y + .1, z - b), (x - a, y + .1, z - b), (x - a, y + .1, z + b)]); s.add('steel', *[bar((x + i * w / 6, y - .3, z - b), (x + i * w / 6, y - .3, z + b), .25) for i in (-3, -1, 1, 3)])
    for i in range(lamps):
        t = (i + .5 + .3 * (rng.random() - .5)) / lamps * 2 - 1; q = (x + a * t, y + 2.6, z + (b if i % 3 else -b)); s.add('steel', bar((q[0], y, q[2]), q, .07)); s.lamp(q, watts * (.7 + .6 * rng.random()), colour if rng.random() < .8 else WHITE)


def stairs(s, x, z, y0, y1, w=5, turn=0):
    """Flights that go to and fro."""
    y, k, T = y0, 1, rot(y=turn)
    while y < y1 - .5: h = min(3.2, y1 - y); a, b = T @ (-w / 2 * k, 0, 0), T @ (w / 2 * k, 0, 0); p, q = np.array([x, y, z]) + a, np.array([x, y + h, z]) + b; s.add('steel', bar(p, q, .28), box(1.4, .15, 1.4, 0, q)); fence(s, [p, q], 1.0, 1.6); y += h; k = -k


def truss(s, p, q, w=3.2, h=3.4, n=12, c=.38):
    """A bridge of four chords with crossed bars between them. Returns the place at a share of its length, side and height."""
    p, q = np.array(p, float), np.array(q, float); d = (q - p) / np.linalg.norm(q - p); side = np.cross((0, 1, 0), d); side /= np.linalg.norm(side); up = np.cross(d, side); at = lambda t, i, j: p + (q - p) * t + side * w / 2 * i + up * h * j
    for i in (-1, 1):
        for j in (0, 1): s.add('steel', bar(at(0, i, j), at(1, i, j), c))
        for k in range(n): s.add('steel', bar(at(k / n, i, k % 2), at((k + 1) / n, i, 1 - k % 2), c * .55), bar(at(k / n, i, 0), at(k / n, i, 1), c * .5))
    for k in range(n + 1): s.add('steel', bar(at(k / n, -1, 0), at(k / n, 1, 0), c * .6), bar(at(k / n, -1, 1), at(k / n, 1, 1), c * .5))
    s.add('steel', box(w, .2, np.linalg.norm(q - p), 0, (p + q) / 2, np.stack([side, up, d], 1))); return at


def panes(s, x, y, z, w, h, nx, ny, glow=1., colour=WARM, lit=.75):
    """A lit window with its bars. Some panes stay dark."""
    pw, ph = w / nx, h / ny
    for i in range(nx):
        for j in range(ny): g = glow * rng.choice([.25, .55, .8, 1.15], p=[.15, .3, .35, .2]) if rng.random() < lit else .012; s.add('window', dye(quad(*[(x - w / 2 + (i + u) * pw, y + (j + v) * ph, z) for u, v in ((.04, .04), (.96, .04), (.96, .96), (.04, .96))], lit=False), colour, g))
    s.add('steel', *[box(.14, h, .14, 0, (x - w / 2 + i * pw, y + h / 2, z + .03)) for i in range(nx + 1)], *[box(w, .12, .12, 0, (x, y + j * ph, z + .03)) for j in range(ny + 1)])


def blast_furnace(s, lamps=1.):
    """The heart of the works: shaft with cooling pipes, tower of platforms, four gas pipes that meet above the top, the great pipe down to the dust catcher, the skip hoist, the cast house."""
    shape = [(5.2, 0), (5.2, 9), (4.8, 11), (5.7, 15), (5.7, 18), (3.9, 36), (3.5, 39), (3.5, 42), (2.3, 44), (2.3, 47), (3.0, 48), (3.0, 51), (1.6, 53), (.01, 53)]; s.add('rust', lathe(shape, 44, smooth=35)); r_at = lambda y: np.interp(y, [p[1] for p in shape], [p[0] for p in shape]); turn = np.arange(0, 6.28, math.pi / 9)
    s.add('steel', *[ring(r_at(y) + .16, y, .13) for y in np.arange(12, 41, 1.15)], *[bar((r_at(12) * math.cos(t), 12, r_at(12) * math.sin(t)), (r_at(39) * math.cos(t), 39, r_at(39) * math.sin(t)), .16) for t in turn])
    s.add('light', ring(7.4, 12.5, .95, 40), *[tube([(7.4 * math.cos(t), 12, 7.4 * math.sin(t)), (6.4 * math.cos(t), 9.6, 6.4 * math.sin(t)), (5.2 * math.cos(t), 8.6, 5.2 * math.sin(t))], .32, 8) for t in turn])
    half = lambda y: 9.4 - y * .045; levels = [10, 16.5, 22, 27.5, 33, 38.5, 44]; s.add('steel', *[bar((i * half(0), 0, j * half(0)), (i * half(48), 48, j * half(48)), .95) for i in (-1, 1) for j in (-1, 1)])
    for y0, y1 in zip([0] + levels[:-1], levels):
        for i, j, u, v in ((-1, 1, 1, 1), (1, 1, 1, -1), (1, -1, -1, -1), (-1, -1, -1, 1)): s.add('steel', bar((i * half(y0), y0, j * half(y0)), (u * half(y1), y1, v * half(y1)), .32), bar((u * half(y0), y0, v * half(y0)), (i * half(y1), y1, j * half(y1)), .32), bar((i * half(y1), y1, j * half(y1)), (u * half(y1), y1, v * half(y1)), .6))
    for n, y in enumerate(levels):
        w = 2 * half(y) + 3.2; deck(s, 0, y, 0, w, w, 2 * r_at(y) + 1.2, 0)
        # lamps hang close to the shell: it shines and the bars stand dark before it. Out on the railing they would sit where the bars cross and draw stars
        for t in np.arange(5) * 1.257 + .35 + n * .8: q = r_at(y + 3) + 1.5; s.lamp((q * math.cos(t), y + 3.4 + .5 * rng.random(), q * math.sin(t)), 620 * lamps * (.7 + .6 * rng.random()), WARM if rng.random() < .8 else WHITE, .13)
        stairs(s, half(y) + 1.0, half(y) - 2.5, y, (levels + [50])[n + 1], 5, 90 if n % 2 else 0)
    # the top: working platform, hoist frame, gas pipes
    deck(s, 0, 50, 0, 13, 13, 6.4, 6, 700 * lamps); s.add('steel', *[bar((i * 5.5, 50, j * 5.5), (i * 1.5, 63, j * 1.5), .5) for i in (-1, 1) for j in (-1, 1)], bar((-7, 63, 0), (7, 63, 0), .9), box(3.4, 2.2, 3.4, .1, (0, 64, 0))); s.lamp((0, 66.2, 0), 260, RED, .22)
    for i in (-1, 1): s.add('light', *[tube([(i * 2.2, 45, j * 2.2), (i * 4.4, 50, j * 3.2), (i * 4.4, 58, j * 2.0), (i * 3.4, 62, 0)], .92, 14, round_=2.5, seg=5) for j in (-1, 1)], tube([(i * 3.4, 61, 0), (i * 3.4, 69, 0)], .62, 12), cyl(1.0, .9, 12, .05, (i * 3.4, 69.2, 0))); s.lamp((i * 4.6, 63.6, 1.2), 420 * lamps)
    s.add('light', tube([(-3.4, 62, 0), (3.4, 62, 0), (12, 61, 0), (27, 36, 2), (27, 31, 2)], 1.45, 18, round_=5, seg=7))
    # dust catcher
    s.add('rust', lathe([(1.3, 6), (1.3, 8), (5.4, 15), (5.4, 27), (1.7, 31), (1.5, 32)], 36, (27, 0, 2), smooth=35), *[bar((27 + 5.2 * math.cos(t), 0, 2 + 5.2 * math.sin(t)), (27 + 5.2 * math.cos(t), 17, 2 + 5.2 * math.sin(t)), .5) for t in np.arange(.4, 6.28, math.pi / 3)]); s.add('steel', *[ring(5.5, y, .16, at=(27, 2)) for y in (16, 19.5, 23, 26.5)]); deck(s, 27, 27.6, 2, 13.6, 13.6, 11, 4, 480 * lamps); deck(s, 27, 13.5, 2, 13.6, 13.6, 9, 3, 420 * lamps)
    # skip hoist: an inclined bridge, a lit house for the winch at its foot
    at = truss(s, (-46, 1, 10), (-3.4, 53, 1.5), 3.6, 3.6, 22, .42); s.add('rust', box(2.6, 2.2, 4, .1, at(.62, 0, .45), aim(np.cross((42.6, 52, -8.5), (0, 0, 1))))); [s.lamp(at(t, 1, 1.12), 300 * lamps, SODIUM) for t in np.arange(.1, 1, .13)]
    s.add('steel', *[bar((-46 + 42.6 * t, 0, 10 - 8.5 * t + j * 2.6), at(t, j, 0), .55) for t in (.32, .6) for j in (-1, 1)]); s.add('sheet', box(14, 9, 12, .1, (-52, 4.5, 11))); panes(s, -52, 4.4, 17.1, 10, 2.6, 7, 2, .8)
    # cast house: glows from inside
    s.add('sheet', extrude([(-17, 0), (17, 0), (17, 10.5), (7, 14.5), (7, 16.5), (-7, 16.5), (-7, 14.5), (-17, 10.5)], 20, .05, (0, 0, 19))); panes(s, -10.5, 6.4, 29.2, 10, 2.6, 8, 2, .9, (1, .55, .22)); panes(s, 10.5, 6.4, 29.2, 10, 2.6, 8, 2, .9, (1, .55, .22)); s.add('window', dye(quad((-4.6, 0, 29.15), (4.6, 0, 29.15), (4.6, 8, 29.15), (-4.6, 8, 29.15), lit=False), (1, .42, .12), 2.2))
    lights.append((s.p((0, 4, 33)), np.array((1, .42, .14)), 9000 * s.k ** 2, 2.5)); [s.lamp((x, 12.6, 29.8), 520 * lamps, SODIUM) for x in (-15, 0, 15)]


def stoves(s, n=4, r=4.3, h=33, step=11):
    """Hot blast stoves: tall drums with round heads, a bridge along their shoulders, pipes at their feet."""
    x0 = -(n - 1) * step / 2; dome = [(r * math.cos(t), h + r * .92 * math.sin(t)) for t in np.linspace(0, math.pi / 2, 9)]; w = (n - 1) * step + 2 * r + 4
    for i in range(n):
        x = x0 + i * step; s.add('light', lathe([(r + .5, 0), (r + .5, 1.2), (r, 1.6), (r, h)] + dome[1:-1] + [(.5, h + r * .92), (.5, h + r * .92 + 1.4), (.01, h + r * .92 + 1.4)], 40, (x, 0, 0), smooth=40)); s.add('steel', *[ring(r + .05, y, .10, 40, (x, 0)) for y in np.arange(5, h, 4.1)], *[bar((x + r + .4, y, 0), (x + r + .4, y + 1.4, 0), .08) for y in np.arange(2, h, 1.4)])
        s.add('light', tube([(x + 1.5, 9, 2), (x + 1.5, 9, r + 2.4), (x + 1.5, 4, r + 3.2)], .75, 12, round_=1.2), tube([(x - 2, 5, 2), (x - 2, 5, r + 1.6), (x - 2, 0, r + 1.6)], .55, 10, round_=1)); s.lamp((x + rng.uniform(-1.5, 1.5), 13.5, r + 1.6), 640)
    deck(s, 0, h - 1, 0, w, 2 * r + 5, 0, 0); [s.lamp((-w / 2 + (i + .5) * w / n / 2, h + 1.6, r + 2.1), 520, WARM if i % 3 else WHITE) for i in range(n * 2)]
    s.add('light', tube([(x0 - 8, 4, r + 3.4), (-x0 + 6, 4, r + 3.4)], 1.1, 14), tube([(x0 - 14, 9, r + 1.2), (-x0 + 6, 9, r + 1.2)], .8, 12)); stairs(s, x0 - r - 2.6, 1, 0, h - 1, 5, 0); s.add('steel', *[bar((x0 - r - 2.6 + i * 3, 0, 1 + j * 1.6), (x0 - r - 2.6 + i * 3, h + 1, 1 + j * 1.6), .25) for i in (-1, 1) for j in (-1, 1)])


def chimney(s, h=85, r=3.2, x=0, z=0, m='concrete'):
    s.add(m, lathe([(r, 0), (r * .62, h), (r * .72, h), (r * .72, h + 1.2), (r * .5, h + 1.2), (r * .5, h - 3)], 32, (x, 0, z), smooth=40)); at = lambda y: np.interp(y, [0, h], [r, r * .62]); s.add('steel', *[ring(at(y) + .05, y, .12, 28, (x, z)) for y in np.arange(6, h, 7.5)])
    for y in (h * .97, h * .62): q = at(y) + .9; s.add('steel', ring(q, y, .3, 28, (x, z)), ring(q, y + 1.1, .06, 28, (x, z))); [s.lamp((x + q * math.cos(t), y + 1.6, z + q * math.sin(t)), 200, RED, .24) for t in (.5, 2.6, 4.7)]


def hall(s, w, d, h, bays=1, ridge=3, glow=.8, rows=1, lit=.7, saw=False, colour=(1, .66, .34)):
    """A works hall seen from its gable side: ribbed sheets, a band of lit windows, a gate, roof lights, pipes and lamps on the wall."""
    bw = w / bays; roof = (bw / 2 - .4 if saw else 0, h + ridge)
    for i in range(bays):
        x = -w / 2 + (i + .5) * bw; s.add('sheet', extrude([(-bw / 2, 0), (bw / 2, 0), (bw / 2, h), roof, (-bw / 2, h)], d, .02, (x, 0, -d / 2)), *[box(.10, h * .985, .12, 0, (x - bw / 2 + k, h * .49, .06)) for k in np.arange(.4, bw, .8)]); top = lambda k: h + ridge * (k / (bw - .4) if saw else 1 - abs(2 * k / bw - 1))
        s.add('light', *[bar((x - bw / 2 + k0, top(k0) + .12, .25), (x - bw / 2 + k1, top(k1) + .12, .25), .34) for k0, k1 in (((0, bw - .4),) if saw else ((0, bw / 2), (bw / 2, bw)))], tube([(x - bw / 2 + .5, h, .3), (x - bw / 2 + .5, 0, .3)], .16, 8)); [panes(s, x, h * (.52 if rows == 1 else .22 + .36 * k), .16, bw * .70, h * .22, max(3, int(bw / 1.3)), 2, glow * (.35 + .8 * rng.random()), colour, lit) for k in range(rows)]
        if rng.random() < .55: g = min(4.2, bw * .4); s.add('window', dye(quad((x - g / 2, 0, .15), (x + g / 2, 0, .15), (x + g / 2, h * .42, .15), (x - g / 2, h * .42, .15), lit=False), (1, .62, .30), glow * .8)); s.add('steel', *[bar((x + k * g / 2, 0, .3), (x + k * g / 2, h * .44, .3), .3) for k in (-1, 1)], bar((x - g / 2, h * .44, .3), (x + g / 2, h * .44, .3), .4), box(2.2, 2.6, 5, .05, (x + rng.uniform(-1, 1), 1.3, 3)))
        s.lamp((x + bw * .5 - .6, h * .90, 1.1), 700, SODIUM); s.add('steel', bar((x + bw * .5 - .6, h * .94, 0), (x + bw * .5 - .6, h * .94, 1.1), .08)); s.add('rust', *[tube([(x + k, h + ridge * .5, -d * .25), (x + k, h + ridge + 2.2, -d * .25)], .45, 12) for k in rng.uniform(-bw * .3, bw * .3, 2)], *[lathe([(.01, h + ridge + 3.3), (.8, h + ridge + 2.5), (.8, h + ridge + 2.2), (.3, h + ridge + 2.2)][::-1], 14, (x + k, 0, -d * .25)) for k in (0,)])
        s.add('light', tube([(x - bw * .3, 0, .6), (x - bw * .3, h * .46, .6), (x + bw * .42, h * .46, .6)], .22, 10, round_=.6)); s.add('window', *[dye(quad((x + k, h + .55, .22), (x + k + 1.1, h + .55, .22), (x + k + 1.1, h + 1.3, .22), (x + k, h + 1.3, .22), lit=False), colour, glow * .5) for k in ((-1.2, .1) if not saw else (bw * .1, bw * .25))])


def gallery(s, p, q, w=3, h=3, legs=3):
    """A closed conveyor bridge with a row of small lit windows."""
    p, q = np.array(p, float), np.array(q, float); L = np.linalg.norm(q - p); d = (q - p) / L; side = np.cross((0, 1, 0), d); side /= np.linalg.norm(side); up = np.cross(d, side); s.add('sheet', box(w, h, L, .03, (p + q) / 2, np.stack([side, up, d], 1))); f = 1 if (s.T @ side)[2] > 0 else -1
    for t in np.arange(3, L - 2, 4.2): c = p + d * t + side * (w / 2 + .03) * f + up * .35; e, u = d * .7, up * .5; s.add('window', dye(quad(c - e - u, c + e - u, c + e + u, c - e + u, lit=False), WARM, .9 if rng.random() < .8 else .05))
    for i in range(1, legs + 1): c = p + (q - p) * i / (legs + 1); s.add('steel', *[bar((c[0] + side[0] * j * w * .9, 0, c[2] + side[2] * j * w * .9), c + side * j * w * .4 - up * h / 2, .5) for j in (-1, 1)], *[bar((c[0] - side[0] * w * .8, y, c[2] - side[2] * w * .8), (c[0] + side[0] * w * .8, y, c[2] + side[2] * w * .8), .25) for y in np.arange(4, c[1] - 2, 5)])


def gasholder(s, r=17, h=42):
    turn = np.arange(0, 6.28, math.pi / 9); s.add('light', lathe([(r, 0), (r, h * .72), (r * .7, h * .78), (.01, h * .80)], 56, smooth=30)); s.add('steel', *[bar((1.06 * r * math.cos(t), 0, 1.06 * r * math.sin(t)), (1.06 * r * math.cos(t), h, 1.06 * r * math.sin(t)), .6) for t in turn], *[ring(1.06 * r, y, .28, 36) for y in np.linspace(h * .25, h, 4)], *[ring(r + .05, y, .16, 48) for y in np.arange(4, h * .7, 5)])
    for t in np.arange(.3, 3.1, .56): s.lamp((1.1 * r * math.cos(t), h + 1, 1.1 * r * math.sin(t)), 460, WARM)


def crane(s, h=34, span=58):
    """An ore bridge: two legs, a long girder with a cabin."""
    truss(s, (-span * .7, h, 0), (span * .7, h, 0), 5, 5, 26, .55); s.add('steel', *[bar((x + i * 4, 0, j * 6), (x + i, h, j * 2.4), .9) for x in (-span * .36, span * .36) for i in (-1, 1) for j in (-1, 1)]); s.add('sheet', box(5, 3, 4, .1, (span * .1, h - 2.4, 0))); panes(s, span * .1, h - 3.2, 2.1, 4, 1.6, 4, 1, 1.); [s.lamp((x, h - 1.2, 2.8), 760, WHITE) for x in np.linspace(-span * .62, span * .62, 6)]


def pylon(s, h=38):
    legs = lambda y: 3.6 * (1 - y / h) + .5; Y = np.linspace(0, h, 9)
    for y0, y1 in zip(Y[:-1], Y[1:]):
        for i, j, u, v in ((-1, 1, 1, 1), (1, 1, 1, -1), (1, -1, -1, -1), (-1, -1, -1, 1)): a0, a1 = legs(y0), legs(y1); s.add('steel', bar((i * a0, y0, j * a0), (i * a1, y1, j * a1), .2), bar((i * a0, y0, j * a0), (u * a1, y1, v * a1), .12), bar((u * a0, y0, v * a0), (i * a1, y1, j * a1), .12))
    s.add('steel', *[bar((-w, y, 0), (w, y, 0), .3) for y, w in ((h * .72, 8), (h * .86, 6), (h * .98, 4))])


def build():
    blast_furnace(Site(3.3, 268, -14)); s = Site(12.2, 258, -8); stoves(s); chimney(s, 72, 2.6, 27, -6)
    blast_furnace(Site(-19.5, 372, 24, .95), 1.6); stoves(Site(-13.6, 380, 10), 3)
    for az, d, h, r in ((-7.2, 410, 96, 4), (-5.4, 425, 96, 4), (7.4, 460, 104, 4.2), (18.6, 350, 80, 3.4), (-26.5, 300, 78, 3.2), (32.5, 390, 70, 3)): chimney(Site(az, d), h, r)
    gasholder(Site(25.5, 285)); crane(Site(-34, 250, -18)); pylon(Site(36, 210, 30)); pylon(Site(43, 330, 30))
    for az, d in ((-39.5, 420), (-43.4, 470)): s = Site(az, d); wide = lambda v: 17 + 12 * abs((v - 50) / 50) ** 1.7; y = np.linspace(0, 70, 20); s.add('concrete', lathe([(wide(v), v) for v in y] + [(wide(v) - .6, v) for v in y[::-1]], 64, smooth=40)); [s.lamp((25 * math.cos(t), 8, 25 * math.sin(t)), 900, SODIUM) for t in (.6, 1.5, 2.4)]
    # flare: a pipe in a lattice mast
    s = Site(-10.3, 300); s.add('steel', *[bar((i * 1.8, 0, j * 1.8), (i * .7, 50, j * .7), .22) for i in (-1, 1) for j in (-1, 1)], *[bar((i * (1.8 - y * .022), y, 1.8 - y * .022), (-i * (1.7 - y * .022), y + 4, 1.7 - y * .022), .12) for y in np.arange(0, 48, 4) for i in (-1, 1)]); s.add('rust', tube([(0, 0, 0), (0, 55, 0)], .55, 10), cyl(.9, 1.6, 12, .1, (0, 55, 0))); s.lamp((0, 30, 2), 240, RED, .22)
    # halls in front
    hall(Site(-27, 170, 6), 66, 40, 13, 3, 4.5, .9); hall(Site(-1.5, 150, -4), 44, 30, 8.5, 5, 2.6, .8, saw=True); hall(Site(20.5, 150, 8), 50, 36, 12, 2, 5, 1.0, 2, colour=(1, .66, .34)); hall(Site(35, 120, -10), 46, 30, 10, 4, 3, .7, saw=True); hall(Site(-41, 130, 12), 44, 30, 10, 2, 4, .7)
    hall(Site(-14.5, 118, 2), 30, 24, 7.5, 2, 2.6, .7, lit=.5); hall(Site(9.8, 112, -3), 26, 20, 6.2, 2, 2.2, .75, lit=.6)
    # conveyor bridges to a junction tower and on to the furnace
    s = Site(19.5, 205, 0); s.add('sheet', box(9, 30, 9, .05, (0, 15, 0))); [panes(s, 0, y, 4.6, 6.4, 1.8, 5, 1, .9) for y in (8, 15, 22)]; s.lamp((-4, 31, 4.9), 520); s.lamp((4, 31, 4.9), 520); gallery(s, (-5, 24, 0), (-38, 9, 14), legs=2); gallery(s, (5, 26, 0), (52, 6, 26), legs=3)
    # great gas pipes on trestles, lamp posts along the works road
    for az0, az1, d, y, r, m in ((-46, -4.5, 92, 7.4, 1.15, 'light'), (-46, -4.5, 93, 9.4, .7, 'rust'), (14, 46, 100, 8.2, 1.0, 'rust')):
        pts = [far(z, d + 10 * math.sin(z * .09), y) for z in np.linspace(az0, az1, 40)] + ([far(-3.2, d + 14, y), far(-2.8, d + 40, y)] if az1 < 0 else []); add(m, tube(pts, r, 14), *[cyl(r * 1.16, .22, 16, .02, p, aim(q - p)) for p, q in zip(pts[1::2], pts[2::2])])
        if y < 9: add('steel', *[bar(p * (1, 0, 1) + (i * 1.8, 0, 0), p * (1, 0, 1) + (i * 1.2, y - r, 0), .4) for p in pts[1::3] for i in (-1, 1)], *[bar(p + (-2, -r - .1, 0), p + (2, -r - .1, 0), .4) for p in pts[1::3]])
    for z in np.linspace(-44, 44, 15): s = Site(z + rng.uniform(-1.4, 1.4), 84 + 12 * math.sin(z * .3)); s.add('steel', bar((0, 0, 0), (0, 9.4, 0), .18), bar((0, 9.4, 0), (1.5, 9.7, 0), .12)); s.lamp((1.5, 9.5, 0), 1500, SODIUM, .2)
    add('ground', quad((-700, -.6, -30), (700, -.6, -30), (700, -.6, -1500), (-700, -.6, -1500), lit=False))


def cloud(s, name, at, width, grow, lean, high, thick, size, seed, flame=0):
    """A body of steam or a flame: a box around it, filled by works.osl."""
    x = (high / lean) ** 1.5; w = width * 2.2 + grow * high * 1.45; lo, hi = np.array(at) + (-w, 0, -w), np.array(at) + (x + w, high, x * .25 + w); q = box(*(hi - lo), 0, (lo + hi) / 2); m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o, n, v = t.nodes.new('ShaderNodeOutputMaterial'), t.nodes.new('ShaderNodeScript'), t.nodes.new('ShaderNodeVolumePrincipled')
    # Blender's Python package cannot ask a script for its inputs, so they are made here
    import _cycles; code = f'{K.CACHE}/works.oso'; assert _cycles.osl_compile(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'works.osl'), code); n.bytecode = open(code).read(); n.bytecode_hash = str(hash(n.bytecode)); e = B.TURN @ np.array(at, float)
    for k, x_ in dict(Flame=flame, From=tuple(e), Width=width, Grow=grow, Lean=lean, High=high, Thick=thick, Size=size, Seed=seed).items(): n.inputs.new(type='NodeSocketVector' if k == 'From' else 'NodeSocketInt' if k == 'Flame' else 'NodeSocketFloat', name=k, identifier=k).default_value = x_
    n.outputs.new(type='NodeSocketFloat', name='Density', identifier='Density'); n.outputs.new(type='NodeSocketColor', name='Glow', identifier='Glow')
    v.inputs['Color'].default_value = (.93, .93, .93, 1); v.inputs['Anisotropy'].default_value = .3; t.links.new(n.outputs['Density'], v.inputs['Density']); t.links.new(v.outputs[0], o.inputs['Volume'])
    if flame: t.links.new(n.outputs['Glow'], v.inputs['Emission Color']); v.inputs['Emission Strength'].default_value = 3.2
    o = bpy.data.objects.new(name, B.mesh(name, q, m)); s.collection.objects.link(o); CLOUDS.append(o)


def material(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; N, L = t.nodes.new, t.links.new
    if name in ('bulb', 'window'): c = N('ShaderNodeVertexColor'); c.layer_name = 'c'; e = N('ShaderNodeEmission'); L(c.outputs[0], e.inputs[0]); e.inputs[1].default_value = dict(bulb=26, window=.8)[name]; L(e.outputs[0], t.nodes['Material Output'].inputs[0]); return m
    colour, rough, metal, rust = dict(rust=((.085, .050, .034), .75, .2, .7), steel=((.075, .074, .072), .6, .3, .5), light=((.21, .205, .195), .5, .3, .45), concrete=((.20, .19, .175), .85, 0, .15), sheet=((.105, .106, .104), .6, .2, .4), ground=((.045, .043, .041), .35, 0, .1))[name]
    # dirt that runs down the walls: noise that is long in the upright direction, and large clouds of rust
    def noise(at, scale, detail): n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; L(at, n.inputs[0]); return n.outputs[0]
    def ramp(x, a, b, ca, cb): r = N('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position, e[1].position = a, b; e[0].color, e[1].color = (*ca, 1), (*cb, 1); L(x, r.inputs[0]); return r.outputs[0]
    g = N('ShaderNodeNewGeometry'); s = N('ShaderNodeMapping'); s.inputs['Scale'].default_value = (.9, .9, .10); L(g.outputs['Position'], s.inputs[0]); x = N('ShaderNodeMixRGB'); L(ramp(noise(g.outputs['Position'], .16, 8), .46, .66, (0, 0, 0), (rust,) * 3), x.inputs[0]); L(ramp(noise(s.outputs[0], 1, 6), .36, .68, [c * .42 for c in colour], [c * 1.25 for c in colour]), x.inputs[1]); x.inputs[2].default_value = (.075, .040, .024, 1)
    L(x.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m


def scene():
    build(); s = B.clean(ARG.threads, ARG.samples); s.world.node_tree.nodes['Background'].inputs[1].default_value *= NIGHT; n = 0; s.cycles.shading_system = True; s.cycles.volume_step_rate = 1.0; s.cycles.volume_max_steps = 256; s.cycles.volume_bounces = 1
    if not ARG.clear:
        for name, az, d, y, width, grow, lean, high, thick, size, watts, colour in (('steam_big', -.6, 330, 4, 11, .30, 11, 100, .10, 19, 90000, (1, .56, .25)), ('steam_left', -17.5, 345, 4, 8, .30, 12, 92, .09, 16, 60000, (1, .62, .32)), ('steam_right', 19.5, 320, 4, 7, .28, 11, 74, .09, 14, 40000, (1, .66, .36)), ('steam_far', -8.6, 440, 4, 9, .32, 13, 84, .08, 17, 50000, (1, .50, .20))):
            cloud(s, name, far(az, d, y), width, grow, lean, high, thick, size, len(CLOUDS) + 1); [lights.append((far(az + k, d - 34, 7), np.array(colour), watts, 3)) for k in (-1.6, 2.6)]
    cloud(s, 'flare', far(-10.3, 300, 55.6), 1.7, 0, 9, 17, .02, 1, 4, 1); lights.append((far(-10.3, 297, 62), np.array((1, .45, .14)), 26000, 2))
    for name, q in parts.items(): q = join(q); n += len(q.f); s.collection.objects.link(bpy.data.objects.new(name, B.mesh(name, q, material(name))))
    for i, (at, c, w, r) in enumerate(lights): d = bpy.data.lights.new(f'l{i}', 'POINT'); d.color = np.clip(c, 0, 1); d.energy = w; d.shadow_soft_size = r * 1.8; o = bpy.data.objects.new(d.name, d); o.location = B.TURN @ (at + (0, -.1, .5)); s.collection.objects.link(o)
    d = bpy.data.lights.new('moon', 'SUN'); d.energy = .55; d.color = (.84, .92, 1); d.angle = .01; o = bpy.data.objects.new('moon', d); s.collection.objects.link(o); o.rotation_euler = Vector((B.TURN @ -np.array([-.46, .50, -.55])).tolist()).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.cameras.new('eye'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.longitude_min, c.longitude_max, c.latitude_min, c.latitude_max = [math.radians(x) for x in (-SPAN, SPAN, LOW, HIGH)]; c.clip_end = 5000; o = bpy.data.objects.new('eye', c); s.collection.objects.link(o); o.location = B.TURN @ np.array([0, 1.5, 0.]); o.rotation_euler = (math.pi / 2, 0, 0); s.camera = o
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = ARG.wide, TALL, 100; s.render.film_transparent = True
    if ARG.window: x0, x1, y0, y1 = map(float, ARG.window.split(',')); r = s.render; r.use_border = True; r.use_crop_to_border = False; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = (x0 + SPAN) / 2 / SPAN, (x1 + SPAN) / 2 / SPAN, (y0 - LOW) / (HIGH - LOW), (y1 - LOW) / (HIGH - LOW)
    s.cycles.use_light_tree = True; s.cycles.sample_clamp_direct = 30; say(n, 'triangles', len(lights), 'lamps', ARG.wide, 'x', TALL); return s


def render(s, name, samples, clean=True):
    path = f'{K.CACHE}/works_{name}.exr'; s.cycles.samples = samples; s.cycles.use_denoising = clean; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '32'; s.render.filepath = path; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); say('rendered', name); return a.reshape(h, w, 4)[::-1].copy()


def distance(s):
    """How far away everything is, in metres: every material gives its distance as light."""
    m = bpy.data.materials.new('far'); m.use_nodes = True; t = m.node_tree; c, e = t.nodes.new('ShaderNodeCameraData'), t.nodes.new('ShaderNodeEmission'); t.links.new(c.outputs['View Distance'], e.inputs[1]); t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0]); v = s.view_layers[0]; v.material_override = m; [setattr(o, 'hide_render', True) for o in CLOUDS]; old = s.cycles.sample_clamp_direct; s.cycles.sample_clamp_direct = 0; a = render(s, 'far', 16, False); s.cycles.sample_clamp_direct = old; v.material_override = None; [setattr(o, 'hide_render', False) for o in CLOUDS]; return a


def flame(s):
    """The flare alone, with many samples: a thin glowing body is all noise otherwise."""
    r = s.render; old = (r.use_border, r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y); r.use_border, r.use_crop_to_border = True, False; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = (-12.5 + SPAN) / 2 / SPAN, (-8 + SPAN) / 2 / SPAN, (9.5 - LOW) / (HIGH - LOW), (15 - LOW) / (HIGH - LOW)
    hide = [o for o in s.objects if o.name != 'flare' and not o.hide_render and o.type != 'CAMERA']; [setattr(o, 'hide_render', True) for o in hide]; bpy.data.objects['flare'].hide_render = False; world = s.world.node_tree.nodes['Background'].inputs[1]; w = world.default_value; world.default_value = 0; a = render(s, 'flare', max(ARG.samples * 12, 256)); world.default_value = w
    [setattr(o, 'hide_render', False) for o in hide]; bpy.data.objects['flare'].hide_render = True; r.use_border, r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = old; return a


def heaven():
    """The night sky behind it, from the same picture as sky.webp."""
    k = K.LAYOUT['sky']; im = bpy.data.images.load(f"{K.CACHE}/sky/{k['file']}_4k.hdr"); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = np.roll(a.reshape(h, w, 4)[::-1, :, :3], -int(round(k['turn'] * w)), 1); a = a[:int(h * .56)]; a = np.minimum(a, nd.median_filter(a, (5, 5, 1), mode='nearest') * 1.04)          # no stars: one dot there would be a blot here
    az = np.radians(np.linspace(-SPAN, SPAN, ARG.wide, endpoint=False) + SPAN / ARG.wide); el = np.radians(HIGH - (np.arange(TALL) + .5) / TALL * (HIGH - LOW)); u = (np.arctan2(-np.cos(az), np.sin(az)) / (2 * math.pi) + .5) * w - .5; v = (.5 - np.maximum(el, math.radians(.4)) / math.pi) * h - .5; V, U = np.meshgrid(v, u, indexing='ij')
    return np.stack([nd.map_coordinates(a[..., i], [V, U], order=3, mode='nearest') for i in range(3)], -1).clip(0) * k['gain']


def finish(a, far_, sky):
    """Night sky behind, mist between the layers, glow around the lamps. Gives light in the measure of the stage."""
    h, w, k = TALL, ARG.wide, ARG.wide / 4096; el = (HIGH - (np.arange(h) + .5) / h * (HIGH - LOW))[:, None, None]; az = ((np.arange(w) + .5) / w * 2 * SPAN - SPAN)[None, :, None]; lum = lambda c: (c @ np.array([.2126, .7152, .0722]))[..., None]; blur = lambda c, r: nd.gaussian_filter(c, (r * k, r * k, 0), mode='nearest')
    # the sky fades into the one of sky.webp at the edges of this picture
    edge = np.clip((el - 13) / 8.5, 0, 1); edge = np.maximum(edge * edge * (3 - 2 * edge), np.clip((abs(az) - 35) / 9, 0, 1)); sky = lum(sky) * .4 + sky * .6; night = sky * (NIGHT + (1 - NIGHT) * edge)          # the same grey as in sky.js
    cover = a[..., 3:]; c = a[..., :3]; metres = np.where(cover > .01, far_[..., :1] / np.maximum(far_[..., 3:], .02), 2000); spill = blur(np.minimum(c, 6), 120) * .55 + blur(np.minimum(c, 6), 300) * .75
    mist = .030 * np.array([1.0, .93, .84]) * np.exp(-np.maximum(el, 0) / 6) + spill; thin = lambda m: np.exp(-m * .0021 * np.exp(-np.maximum(el, 0) / 9)); t = thin(metres); out = c * t + mist * (1 - t) * cover + (1 - cover) * (night * thin(900) + mist * (1 - thin(900)))
    hot = np.maximum(np.minimum(c, 24) - .9, 0) * t; out = out + blur(hot, 2.2) * .10 + blur(hot, 7) * .11 + blur(hot, 22) * .10 + blur(hot, 64) * .07; edge = np.clip(np.maximum((el - 14) / 8, (abs(az) - 38) / 6.5), 0, 1); edge = edge * edge * (3 - 2 * edge)
    # a bulb is a few points wide: hard and much brighter than white it would twinkle, and on the screen it would be a little square. So it is held near white, melts into a round soft light and shines into the mist
    # around it. Whatever is wider than seven points (windows, gates, slag) stays as it is
    out = out * BRIGHT; top = lum(out); n = 2 * round(3 * k) + 1; wide = np.maximum(nd.grey_opening(top, (n, n, 1)), .8); over = np.maximum(top - wide, 0); bulb = out * over / np.maximum(top, 1e-6); soft = bulb * 1.6 * (1 - np.exp(-over / 1.6)) / np.maximum(over, 1e-6); out = out - bulb + blur(soft, 1.8) * .9 + blur(soft, 4.5) * .9 + blur(soft, 13) * 1.1
    # near the end of its scale one step of the picture is a great step of light: the flame got green spots there. So the brightest is held below it and keeps its colour, and the flame has a soft edge
    peak = out.max(2, keepdims=True); out = out + (blur(out, 1.3) - out) * np.clip(blur(peak, 1.3) - 1.8, 0, 1); peak = np.maximum(out.max(2, keepdims=True), 1e-6); out = out * np.where(peak > 1.5, (1.5 + 1.9 * (1 - np.exp(-(peak - 1.5) / 1.9))) / peak, 1)
    return out * (1 - edge) + sky * edge


def save(c, path):
    x = np.linspace(0, 1, 4096); p = np.interp(1 - np.exp(-1.1 * np.maximum(c, 0) / ROOM / K.LAYOUT['sky']['gain']), x * x * (.9 * x + .1), x)
    if path.endswith('.webp'): p = p + (np.random.default_rng(1).random(p.shape[:2] + (1,)) - .5) / 255
    im = Image.fromarray(np.rint(np.clip(p, 0, 1) * 255).astype(np.uint8)); im.save(path, quality=90, method=6) if path.endswith('.webp') else im.save(path, quality=92); say(path, im.size, os.path.getsize(path) // 1000, 'kB')


if __name__ == '__main__':
    kept = f'{K.CACHE}/works_{ARG.wide}.npz'
    if ARG.air: d = np.load(kept); a, far_, sky = [d[k].astype(np.float32) for k in ('light', 'far', 'sky')]
    else: s = scene(); far_ = distance(s); f = flame(s); a = render(s, 'light', ARG.samples); a = f + a * (1 - f[..., 3:]); sky = heaven(); np.savez(kept, light=a.astype(np.float16), far=far_.astype(np.float32), sky=sky.astype(np.float16))
    c = finish(a, far_, sky); say('light from', c.min().round(3), 'middle', np.median(c).round(3), 'to', c.max().round(1)); save(c, ARG.out)
