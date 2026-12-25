"""The four heating furnaces under the gallery behind the fight: brick fronts with arched mouths, cast doors that hang on chains, hot bars on a rack, billets, tools at the wall. Shots that turn the camera look at them.
They are nodes of their own, one for each half: the page draws them only when a camera looks that way. All of it is lit per vertex, so the light maps stay as they are.
What comes out of the mouths is not baked, the page makes that light (pits() in src/stage/shade.js). Places, sizes and how far each door is up: layout.json, pits.
Each furnace is built in a frame of its own: zero is on the ground in the middle of its front, x to the right, y up, z out of the wall to whoever looks at it."""
import math
import numpy as np
import kit as K
from kit import rot, box, cyl, tube, quad, grid, beam, join, lathe
from ladle import noise, sheet, slab, mark

L = K.LAYOUT; F = L['pits']; GND = L['low']; HALF, TOP, DEEP = 1.85, 2.42, .86                 # half width of a front, its height, how far it is from the wall
W, SILL, SPRING, RISE = F['mouth'][0] / 2, F['mouth'][1], F['mouth'][2], F['mouth'][3]; CROWN = SPRING + RISE
BACK = rot(y=180); half = lambda x: 'static_pits_left' if x < 0 else 'static_pits_right'


def rim(out=0., up=4, over=13):
    """The outline of the mouth from the left foot over the arch to the right foot, out metres further away."""
    r = (W * W + RISE * RISE) / (2 * RISE); a = math.asin(W / r); q = [(-W - out, SILL + (SPRING - SILL) * i / up) for i in range(up)] + [((r + out) * math.sin(t), CROWN - r + (r + out) * math.cos(t)) for t in np.linspace(-a, a, over)] + [(W + out, SPRING - (SPRING - SILL) * (i + 1) / up) for i in range(up)]
    return np.array(q)


def flat(m):
    """Courses of brick lie level: the picture follows the place on the wall."""
    m.uv = m.p[:, [0, 1]].copy(); return m


def wall(i, k):
    """The brick front with its mouth, the ring of standing bricks around it, both sides. k: how far the door is up."""
    a = rim(); n = len(a); s = np.linspace(0, 1, n); c = .27; x = np.interp(s, [0, c, 1 - c, 1], [-HALF, -HALF, HALF, HALF]); y = np.interp(s, [0, c, 1 - c, 1], [SILL, TOP, TOP, SILL]); b = np.stack([x, y], 1)
    P = np.stack([np.concatenate([a + (b - a) * t, np.zeros((n, 1))], 1) for t in (0, .07, .20, .46, 1)]); m = sheet(P); m = flat(m if m.n[:, 2].mean() > 0 else m.flip()); d = np.repeat([0, .07, .20, .46, 1], n) * np.tile(np.linalg.norm(b - a, axis=1), 5); g = noise(m.p + i * 7, 1.9, 3)
    over = np.clip((m.p[:, 1] - SPRING + .2) / .5, 0, 1) * np.exp(-(m.p[:, 0] / .95) ** 2); m.c[:, 0] = np.clip(.30 + .62 * over * (.6 + .4 * k) + .28 * g, 0, 1); m.c[:, 2] = np.clip((.34 + .12 * k) * np.exp(-(d / .13) ** 2) * (1 + .35 * g), 0, .48); out = [m]
    m = flat(grid((-HALF, 0, 0), (2 * HALF, 0, 0), (0, SILL, 0), 8, 2, lit=False)); m.c[:, 0] = np.clip(.62 + .3 * noise(m.p + i, 2, 3), 0, 1); m.c[:, 2] = .20 * k * np.exp(-((SILL - m.p[:, 1]) / .12) ** 2) * (np.abs(m.p[:, 0]) < W + .2); out.append(m)
    for e in (-1, 1): m = grid((e * HALF, 0, -DEEP if e < 0 else 0), (0, 0, DEEP * -e), (0, TOP, 0), 2, 4, lit=False); m.uv = np.stack([m.p[:, 2], m.p[:, 1]], 1); out.append(m.grime(.35))
    r0, r1 = rim(-.004), rim(.225); e = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(r0, axis=0), axis=1))]); hi = .036            # the ring: one brick wide, standing on its end
    for p, q, z0, z1, u0, u1 in ((r0, r1, hi, hi, 0, .225), (r1, r1, hi, -.002, .225, .27), (r0, r0, -.02, hi, -.05, 0)):
        m = sheet(np.stack([np.concatenate([p, np.full((n, 1), z0)], 1), np.concatenate([q, np.full((n, 1), z1)], 1)])); want = np.array([0, 0, 1.]) if z0 == z1 else None; good = m.n[:, 2].mean() > 0 if want is not None else ((m.n[:, :2] * (m.p[:, :2] - [0, SPRING - .35])).sum(1).mean() > 0) == (z0 > z1); m = m if good else m.flip()
        m.uv = np.stack([np.repeat([u0, u1], n), np.tile(e, 2)], 1); h = np.repeat([.46, .30] if z0 == z1 else [.30, .28] if z0 > z1 else [.60, .46], n); m.c[:, 2] = h * (.72 + .28 * k); m.c[:, 0] = .45; out.append(m)
    return [('brick', x) for x in out]


def inside(i, k):
    """The reveal, the chamber behind it, what lies in it."""
    r = rim(-.004, 4, 9); n = len(r); z = (-.02, -.20, -.40); m = sheet(np.stack([np.concatenate([r, np.full((n, 1), q)], 1) for q in z])); m = m if (m.n[:, :2] * (m.p[:, :2] - [0, SPRING - .35])).sum(1).mean() < 0 else m.flip()
    e = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(r, axis=0), axis=1))]); m.uv = np.stack([m.p[:, 2], np.tile(e, 3)], 1); m.c[:, 2] = np.clip(np.repeat([.54, .64, .72], n) + .05 * noise(m.p + i, 3, 2), 0, 1); out = [('brick', m)]
    w, y0, y1, z0, z1 = W + .22, SILL - .03, CROWN + .10, -.40, -DEEP + .03
    for m, h in ((flat(grid((-w, y0, z1), (2 * w, 0, 0), (0, y1 - y0, 0), 6, 3, lit=False)), .76), (grid((-w, y0, z0), (0, 0, z1 - z0), (0, y1 - y0, 0), 2, 3, lit=False), .72), (grid((w, y0, z1), (0, 0, z0 - z1), (0, y1 - y0, 0), 2, 3, lit=False), .72), (grid((-w, y1, z1), (2 * w, 0, 0), (0, 0, z0 - z1), 6, 1, lit=False), .70)):
        m.c[:, 2] = np.clip(h + .10 * noise(m.p * [1, 1.6, 1] + i * 3, 1.8, 3) - .10 * np.clip((m.p[:, 1] - SPRING) / .3, 0, 1), 0, 1); out.append(('brick', m))
    x, q = np.meshgrid(np.linspace(-w, w, 11), np.linspace(-.02, z1, 5)); h = .035 * noise(np.stack([x.ravel() * 1.3 + i * 5, q.ravel() * 2, x.ravel() * 0], 1), 2.2, 3).reshape(x.shape); m = sheet(np.stack([x * np.where(q > z0 + .01, W / w, 1), SILL + .012 + h * np.clip(-q / .1, 0, 1), q], -1)); m = m if m.n[:, 1].mean() > 0 else m.flip(); m.c[:, 2] = np.clip(.58 + .30 * np.clip(-q / .3, 0, 1) + 2.4 * h, .3, .92).ravel(); out.append(('molten', m))
    if k > .3:                                                                 # billets that take the heat
        for x, y, z, t, h in ((-.44, .115, -.44, 4, 1.), (-.16, .115, -.40, -3, .97), (.36, .115, -.43, 5, .93), (-.28, .30, -.42, 1, .90)): out.append(('scale', box(.19, .19, .62, .012, (x, SILL + y, z), rot(y=t), skip='z', lit=False).glow(h)))
    return out


def door(i, k):
    """The cast door in its guides, chains, wheels, the weight on the other end. A slit stays open all round, there the fire shows."""
    w, h = W - .028, CROWN - SILL - .035; up = SILL + .02 + k * (h + .05); z = .135; m = slab(-w, w, up, up + h, z, .055, 6, 5, .010, .004).dots(); hot = np.clip(1 - (m.p[:, 1] - up) / .30, 0, 1); side = np.clip(1 - np.minimum(w - np.abs(m.p[:, 0]), up + h - m.p[:, 1]) / .10, 0, 1); g = noise(m.p + i * 11, 2.4, 3)
    m.c[:, 0] = np.clip(.42 + .3 * g, 0, 1); m.c[:, 2] = np.clip((.40 * hot ** 1.4 if k > .3 else .18 * hot + .26 * side) * (1 + .5 * g), 0, .46); out = [m]
    bar = lambda sx, sy, x, y: box(sx, sy, .045, .008, (x, y, z + .018), skip='z', lit=False)
    out += [bar(2 * w, .075, 0, up + q) for q in (.045, h * .52, h - .045)] + [bar(.07, h, x, up + h / 2) for x in (-w + .04, -w * .36, w * .36, w - .04)]
    for b in out[1:]: b.c[:, 2] = np.clip((.34 if k > .3 else .12) * np.clip(1 - (b.p[:, 1] - up) / .24, 0, 1), 0, 1); b.grime(.3)
    for x in (-w * .68, w * .68): out += [lathe([(.036, 0), (.060, 0), (.060, .03), (.036, .03)], 10, (x, up + h * .74, z), rot(x=90)), quad((x - .034, up + h * .74 - .034, z + .006), (x + .034, up + h * .74 - .034, z + .006), (x + .034, up + h * .74 + .034, z + .006), (x - .034, up + h * .74 + .034, z + .006), lit=False).glow(.95)]      # spy holes
    y = TOP - .16
    for x in (-.52, .52): out += [cyl(.115, .05, 12, .008, (x, y, .15), rot(z=90)), cyl(.03, .16, 6, .004, (x, y, .15), rot(z=90)), tube([(x, up + h - .02, .165), (x, y, .265)], .011, 4)]
    out += [box(.16, .16, .10, .008, (0, y, .10), lit=False), tube([(-.62, y, .15), (1.62, y, .15)], .022, 6)]
    out += [cyl(.10, .05, 12, .008, (1.55, y, .15), rot(z=90)), box(.24, .40, .20, .014, (1.55, 1.72 - k * .95, .16), lit=False).grime(.4), tube([(1.55, 1.90 - k * .95, .16), (1.55, y, .16)], .011, 4)]
    return [('steel', x.grime(.12)) for x in out]


def frame(i, k):
    """Buckstays, a beam across them with the number of the furnace, the sill, air holes below it, a gas pipe with its burner."""
    out = []; up = (0, 0, 1)
    for x in (-1.24, 1.24): m = beam((x, 0, .10), (x, TOP + .06, .10), .15, .19, .015, up=up, lit=False); m.c[:, 2] = .16 * k * np.exp(-((m.p[:, 1] - 1.) / .4) ** 2) * (np.sign(x) * m.p[:, 0] < 1.2); out += [('steel', m.grime(.25)), ('steel', box(.30, .03, .34, .005, (x, .015, .10), lit=False))]
    out.append(('steel', beam((-1.52, TOP + .02, .13), (1.52, TOP + .02, .13), .13, .20, .015, lit=False).grime(.3))); out.append(('yellow', mark(str(i + 1), .19, (-.98, 1.86, .012), None, .012, .16).grime(.2)))
    m = box(2 * W + .36, .10, .34, .014, (0, SILL - .052, .085), skip='z', lit=False); m.c[:, 2] = np.clip((.10 + .40 * k) * np.exp(-((m.p[:, 2] - .02) / .16) ** 2) * (np.abs(m.p[:, 0]) < W + .02), 0, .5); out.append(('steel', m.grime(.3)))
    for x in (-.60, -.20, .20, .60): out += [('steel', box(.26, .17, .03, .006, (x, .16, .012), skip='z', lit=False).grime(.4)), ('brick', quad((x - .09, .115, .029), (x + .09, .115, .029), (x + .09, .20, .029), (x - .09, .20, .029), lit=False).glow(.50 + .12 * math.sin(i * 5 + x * 9)))]
    out += [('rust', tube([(-1.66, .05, .16), (-1.66, .80, .16), (-1.50, .80, .10), (-1.42, .80, -.05)], .042, 8, round_=.08, seg=2)), ('steel', cyl(.075, .05, 10, .006, (-1.66, .50, .16))), ('yellow', box(.20, .022, .03, .005, (-1.66, .62, .225), rot(z=24), lit=False)), ('steel', cyl(.05, .10, 8, .006, (-1.66, .62, .16)))]
    return out


def rack(x, z):
    """Hot bars that cool on two trestles, each a little colder than the one before it. World coordinates."""
    out = []
    for s in (-1, 1): out += [('steel', box(.11, .10, 1.24, .010, (x + s * .72, GND + .50, z), lit=False).grime(.35))] + [('steel', box(.09, .46, .09, .008, (x + s * .72, GND + .23, z + e * .48), lit=False).grime(.35)) for e in (-1, 1)]
    for j, h in enumerate((.90, .76, .64, .53, .43, .34)):                       # each is coldest at its ends and where it lies on the iron
        t = np.array([-1.03, -.99, -.78, -.72, -.66, -.35, 0, .35, .66, .72, .78, .99, 1.03]); a = math.radians(1.4 * math.sin(j * 2.7)); q = np.stack([x + .05 * math.sin(j * 4.1) + t * math.cos(a), np.full(13, GND + .55 + .070), z - .50 + j * .195 + t * math.sin(a)], 1)
        m = tube(q, .070, 10); k = h - .10 * np.clip((np.abs(t) - .80) / .23, 0, 1) - .09 * np.exp(-((np.abs(t) - .72) / .05) ** 2) + .02 * np.sin(t * 5 + j); m.c[:, 2] = np.repeat(k, 11); out += [('scale', m)]
        for e in (0, -1): c = lathe([(.001, .012), (.052, .010), (.070, 0)][::-1], 10, tuple(q[e]), K.aim(q[e] - q[6])); out.append(('scale', c.glow(float(k[e]))))
    return out


def leaves():
    """The great sliding door over the gallery: two leaves of upright boards, no two alike, in frames of angle iron with a brace, hung on rollers."""
    out = []; y0, y1 = 2.24, 4.96                                            # it stands clear above the pipe on the furnaces
    for x in (-6.36, -3.17):
        w = 3.13; out += [('paint', box(w / 8 - .012, y1 - y0, .034, .006, (x + (j + .5) * w / 8, (y0 + y1) / 2 + K.rng.uniform(-.012, .012), 14.712), skip='Z', lit=False).grime(K.rng.uniform(0, .5))) for j in range(8)]
        out += [('steel', box(w, .13, .030, .004, (x + w / 2, y, 14.682), skip='Z', lit=False).grime(.3)) for y in (y0 + .3, (y0 + y1) / 2 + .1, y1 - .09)] + [('steel', box(.10, y1 - y0, .026, .004, (q, (y0 + y1) / 2, 14.684), skip='Z', lit=False).grime(.3)) for q in (x + .05, x + w - .05)]
        a, b = np.array([x + .1, (y0 + y1) / 2 + .16]), np.array([x + w - .1, y1 - .13]); d = b - a; out.append(('steel', box(float(np.hypot(*d)), .10, .022, .003, (*(a + b) / 2, 14.690), rot(z=math.degrees(math.atan2(d[1], d[0]))), skip='Z', lit=False).grime(.3)))
        for q in (x + .55, x + w - .55): out += [('steel', box(.09, .34, .03, .004, (q, y1 + .10, 14.67), lit=False)), ('steel', cyl(.075, .05, 12, .008, (q, y1 + .30, 14.65), rot(x=90)))]
    return out


def base():
    """A low wall of brick with a coping of concrete, wherever no furnace stands."""
    out = []; e = sorted(x + s * (HALF - .01) for x in F['x'] for s in (-1, 1)); e = [-14.9, *e, 14.9]
    for a, b in zip(e[::2], e[1::2]):
        m = grid((b, GND, 14.56), (a - b, 0, 0), (0, 1.50, 0), max(1, round((b - a) / 1.1)), 3, lit=False); m.uv = np.stack([-m.p[:, 0], m.p[:, 1]], 1); out += [('brick', m.grime(.30)), ('concrete', box(b - a, .09, .50, .012, ((a + b) / 2, GND + 1.545, 14.76), skip='zxX', lit=False).grime(.3))]
    return out


def yard():
    """What stands about: cold billets in a pile, hooks and rakes at the wall, a bucket."""
    out = []; g = K.rng
    for j, (n, y) in enumerate(((4, 0), (4, 1), (3, 2))):
        for q in range(n): t = j % 2; a = (q - (n - 1) / 2) * .22 + g.uniform(-.02, .02); out.append(('scale', box(*((1.35, .15, .15) if t else (.15, .15, 1.35)), .010, (0.0 + (0 if t else a), GND + .076 + y * .152, 13.36 + (a if t else 0)), rot(y=g.uniform(-2.5, 2.5)), lit=False).tint()))
    for x, l, a in ((-4.36, 2.15, 7), (-4.60, 1.95, -5), (4.40, 2.20, 6), (4.66, 2.05, -8)):
        T = rot(x=9, z=a); foot = np.array([x, GND + .01, 13.72]); out.append(('steel', tube([tuple(foot + T @ q) for q in ((0, 0, 0), (0, l, 0), (.03, l + .10, 0), (.12, l + .11, 0))], .013, 5)))
    out.append(('steel', lathe([(.13, 0), (.17, .30), (.155, .30), (.12, .02), (.001, .02)], 12, (1.12, GND, 13.30)).grime(.4))); return out


def build(S):
    with K.own(41):
        for n in (-1, 1): S.node(half(n))
        for i, (x, k) in enumerate(zip(F['x'], F['up'])):
            for mat, m in wall(i, k) + inside(i, k) + door(i, k) + frame(i, k): S.add(mat, m.dots().move((x, GND, F['z']), BACK), node=half(x))
        for mat, m in rack(F['rack'][0], F['rack'][2]) + yard() + base() + leaves(): S.add(mat, m.dots(), node=half(m.p[:, 0].mean()))
