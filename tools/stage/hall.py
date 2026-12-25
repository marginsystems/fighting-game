"""The hall: raised casting floor, rails and grates, barriers, walkways, columns, walls with broken windows, roof trusses, pipes and cables."""
import math
import numpy as np
import kit as K
from kit import box, beam, bolts, cables, chain, cyl, extrude, flange, grid, join, ladder, lathe, pipe, quad, rail, rot, tube, rng, aim
from ladle import noise
L = K.LAYOUT; LOW = L['low']; H = L['hall']; X0 = 5.35; ZB, ZF = -4.6, 4.4
GRATES = [(-4.55, -1.45, -3.72, -3.2), (1.45, 4.55, -3.72, -3.2)]             # x0 x1 z0 z1, open floor that glows from below
SLAG = -.24                                                                    # so high the slag stands under them
GAUGE = L['rails']['x']


def floor(S):
    # the mirror floor is one flat sheet with holes for the grates; the wet and scratched look comes from its own shader
    xs = sorted({-X0, X0, *[g[0] for g in GRATES], *[g[1] for g in GRATES]}); zs = sorted({ZB, ZF, *[g[2] for g in GRATES], *[g[3] for g in GRATES]})
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            cx, cz = (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
            if any(a < cx < b and c < cz < d for a, b, c, d in GRATES): continue
            m = quad((xs[i], 0, zs[j + 1]), (xs[i + 1], 0, zs[j + 1]), (xs[i + 1], 0, zs[j]), (xs[i], 0, zs[j])); m.uv = np.stack([m.p[:, 0], -m.p[:, 2]], 1); S.add('floor', m, density=.02)   # the floor has its own light map from above
    for a, b, c, d in GRATES:
        t, dz, dx = .012, d - c, b - a; heat = lambda p: noise(np.stack([p[:, 0], 0 * p[:, 0] + SLAG, p[:, 2]], 1) + a, 2.1, 3)      # where the slag of this runner is hot (about 1) or crusted over (-1)
        for z in (c + t / 2, d - t / 2): S.add('steel', box(dx, .05, t, 0, ((a + b) / 2, -.022, z), skip='xXy', lit=False))
        for x in (a + t / 2, b - t / 2): S.add('steel', box(t, .05, dz - 2 * t, 0, (x, -.022, (c + d) / 2), skip='yzZ', lit=False))
        n = int(dx / .046)
        m = join([box(.007, .036, dz - 2 * t, 0, (a + (i + .5) * dx / n, -.019, (c + d) / 2), skip='yzZ', lit=False) for i in range(n)]).grime(.25); q = m.p.copy(); q[:, 2] = (c + d) / 2; m.c[:, 2] = np.where(np.abs(m.n[:, 0]) > .5, np.where(m.p[:, 1] < -.02, 1, .58) * np.clip(.52 + .52 * heat(q), .18, .72), 0); S.add('steel', m)      # the flanks of the bars glow where the slag below them is hot, their worn tops do not
        S.add('steel', join([box(dx - 2 * t, .008, .008, 0, ((a + b) / 2, -.006, c + dz * (k + 1) / 6), skip='xXy', lit=False) for k in range(5)]))
        deep = -.62; S.add('concrete', *[q.flip().grime(1) for q in (quad((a, 0, c), (b, 0, c), (b, deep, c), (a, deep, c)), quad((b, 0, d), (a, 0, d), (a, deep, d), (b, deep, d)), quad((a, 0, d), (a, 0, c), (a, deep, c), (a, deep, d)), quad((b, 0, c), (b, 0, d), (b, deep, d), (b, deep, c)))])
        # a runner full of slag: hot along its middle, crusted over at the sooty walls and here and there right across
        m = grid((a, SLAG, d), (dx, 0, 0), (0, 0, c - d), 24, 4).dots(); side = np.abs(m.p[:, 2] - (c + d) / 2) / (dz / 2); e = heat(m.p); m.p[:, 1] += .035 * noise(m.p + 7, 5.0, 2) + .03 * side ** 4; m.c[:, 2] = np.clip(.50 - .26 * side ** 3 + .50 * e, .12, .72); S.add('molten', m)
        # what splashed on the far wall froze there and glows on. From the place of the fight one looks under the bars at just this
        m = grid((a, SLAG - .02, c + .014), (dx, 0, 0), (0, -SLAG - .03, 0), 24, 3).dots(); h = (m.p[:, 1] - SLAG) / -SLAG; e = noise(m.p + a + 1, 2.6, 3); m.p[:, 2] += .010 * noise(m.p + 3, 9.0, 2) + .035 * (1 - h) ** 2; m.c[:, 2] = np.clip(.70 - .16 * h + .46 * e, .18, .80); S.add('molten', m)
        S.lamp(f'grate_{a:.0f}', 'area', ((a + b) / 2, SLAG + .05, (c + d) / 2), (1, .46, .16), 150, 'hot', aim_=((a + b) / 2, 5, (c + d) / 2), wide=(dx * .95, dz * .9))
    # tram rails sunk into the plates, they lead the eye to the pour. The floor and the bridge draw them themselves (src/stage/track.js), only their bolts are built
    for s in (-1, 1): rng.random(6); S.add('steel', bolts([(s * (GAUGE + .085), .001, z) for z in np.arange(ZB - 2.6, ZF, .62)], (0, 1, 0), .017, .007))          # six numbers for the two bars that lay here once: everything built after them stays as it was
    S.nodes['static']['parts'].setdefault('black', [])                         # the order of the materials decides who lies where in the light map: black comes before yellow and paint
    # edge of the platform: channel, worn yellow nosing, brackets
    for x0, x1, z, f in ((-X0, -1.62, ZB, -1), (1.62, X0, ZB, -1), (-X0, X0, ZF, 1)):
        c, w = (x0 + x1) / 2, x1 - x0; S.add('yellow', box(w, .055, .10, .006, (c, -.0255, z + f * .05), lit=False)); S.add('paint', box(w, .30, .05, .006, (c, -.21, z + f * .035))); S.add('concrete', quad((x0, LOW, z), (x1, LOW, z), (x1, -.05, z), (x0, -.05, z)) if f > 0 else quad((x1, LOW, z), (x0, LOW, z), (x0, -.05, z), (x1, -.05, z)))
        S.add('steel', bolts([(x, -.16 - .10 * k, z + f * .061) for x in np.arange(x0 + .2, x1, .5) for k in (0, 1)], (0, 0, f), .016, .011))
    for s in (-1, 1): S.add('yellow', box(.10, .055, ZF - ZB, .006, (s * (X0 + .05), -.0255, (ZF + ZB) / 2), lit=False)); S.add('concrete', box(3.2, .42, ZF - ZB + .2, .02, (s * (X0 + 1.72), -.235, (ZF + ZB) / 2), skip='y')); S.add('tread', box(3.2, .024, ZF - ZB + .2, .004, (s * (X0 + 1.72), -.012, (ZF + ZB) / 2), skip='y'))
    # the bridge in the gap, toward the pit
    zz = ZB - 2.9; S.add('tread', box(3.2, .03, 2.9, .004, (0, -.017, ZB - 1.45), skip='y'), density=1.2); S.add('paint', box(3.2, .24, .14, .008, (0, -.15, zz + .07)), *[box(.14, .24, 2.9, .008, (s * 1.53, -.15, ZB - 1.45)) for s in (-1, 1)]); S.add('steel', bolts([(s * 1.53, .0, z) for s in (-1, 1) for z in np.arange(zz + .15, ZB, .36)], (0, 1, 0), .016, .009))
    for s in (-1, 1): S.add('yellow', rail((s * 1.55, 0, ZB - .25), (s * 1.55, 0, zz + .1), .95, 1.3)); S.add('steel', box(.22, .34, .2, .02, (s * GAUGE, .17, zz + .25)), cyl(.10, .09, 18, .008, (s * GAUGE, .24, zz + .395), rot(x=90)))
    S.add('yellow', box(1.75, .2, .16, .012, (0, .26, zz + .22)))


def ground(S):
    S.add('concrete', grid((-H['x'], LOW, ZB), (2 * H['x'], 0, 0), (0, 0, H['back'] - ZB), 10, 5), density=.7); S.add('concrete', grid((-H['x'], LOW, H['front']), (2 * H['x'], 0, 0), (0, 0, ZF - H['front']), 6, 3), density=.35)
    for s in (-1, 1): a, b = sorted((s * (X0 + 3.3), s * H['x'])); S.add('concrete', grid((a, LOW, ZF), (b - a, 0, 0), (0, 0, ZB - ZF), 3, 3), density=.35)
    for k in range(26):                                                        # slag, sand and scrap on the ground
        x = rng.uniform(-9, 9); z = rng.uniform(-15.5, -6.9); r = rng.uniform(.12, .5)
        if abs(x) < 1.8 and z > -8: continue
        n = 9; h = r * rng.uniform(.25, .5); p = [(0, h)] + [(r * (.45 if i % 2 else .8) * rng.uniform(.85, 1.15), h * (.55 if i % 2 else .25)) for i in range(2)] + [(r * 1.15, 0)]; S.add('concrete', lathe(p[::-1], n, (x, LOW + .003, z), rot(y=rng.uniform(0, 360)), smooth=80, lit=False).grime(.55))


def bowed(q, y, e):
    """A pipe of steel along the places q, four pieces from post to post. It runs straight; in every third field or so something heavy has hit it, there it hangs in one soft bow. e: two dice for every place."""
    p = np.stack([q, np.full(len(q), y), np.full(len(q), .075)], 1)
    for f in range(0, len(q) - 1, 4): a, b = e[f + 1]; deep = .013 + .010 * min(abs(b), 1.2) if a > .55 else .0015 * abs(b); way = np.array((.55, 1, .8) if e[f + 2][0] > 0 else (.8, 1, .55)) * deep; p[f + 1:f + 4, 1] -= way; p[f + 1:f + 4, 2] -= way * .5
    return p


def barrier(length, h=1.0, mesh_=True):
    """A heavy guard barrier along x from the middle: posts, two pipes, kick plate, mesh. Returns {material: part}."""
    n = max(1, round(length / 1.75)); out = {'steel': [], 'mesh': [], 'paint': []}
    for i in range(n + 1):
        x = -length / 2 + i * length / n; out['paint'] += [beam((x, 0, 0), (x, h + .02, 0), .10, .12, .012, up=(0, 0, 1), lit=False), box(.22, .014, .24, .003, (x, .007, 0), lit=False), box(.13, .012, .14, .003, (x, h + .026, 0), lit=False)]; out['steel'].append(bolts([(x + a, .014, b) for a in (-.085, .085) for b in (-.09, .09)], (0, 1, 0), .013, .011))
    for y, r in ((h - .06, .038), (h * .62, .030)): q = np.linspace(-length / 2, length / 2, n * 4 + 1); out['steel'].append(tube(bowed(q, y, rng.normal(size=(len(q), 2))), r, 10).tint())
    out['paint'].append(box(length, .20, .008, .002, (0, .13, .068), lit=False))
    if mesh_: out['mesh'].append(quad((-length / 2, .24, .062), (length / 2, .24, .062), (length / 2, h * .60, .062), (-length / 2, h * .60, .062), lit=False))
    return {k: join(v).tint() for k, v in out.items() if v}


def barriers(S):
    for s, a, b in ((-1, -9.3, -1.72), (1, 1.72, 9.3)):
        for x0, x1 in ((a, (a + b) / 2 - .06), ((a + b) / 2 + .06, b)):
            for k, m in barrier(x1 - x0 - .1).items(): S.add(k, m.move(((x0 + x1) / 2, -.0 if abs(x0 + x1) / 2 < X0 else LOW + .45, ZB - .16), rot(y=rng.uniform(-.5, .5))))
        S.add('steel', chain((s * 1.74, .86, ZB - .1), (s * 3.4, .80, ZB - .07), .10, .012, sag=.10))
    for s in (-1, 1):                                                          # the two sides can shake: a body is thrown against them
        name = 'barrier_l' if s < 0 else 'barrier_r'; S.node(name, (s * (X0 + .02), 0, -.75), rot(y=-90 * s))
        for k, m in barrier(6.7, 1.12).items(): S.add(k, m, node=name)
        S.add('steel', chain((-3.2, 1.0, .1), (.1, 1.02, .1), .135, .016, sag=.12), chain((.1, 1.02, .1), (3.2, .98, .1), .135, .016, sag=.09), node=name)


def column(S, x, z, h, w=.5, d=.34, lattice=True, y=LOW):
    """Two channels held together by crossed, riveted flat bars."""
    for s in (-1, 1): S.add('paint', beam((x + s * w / 2, y, z), (x + s * w / 2, y + h, z), .16, d, .02, up=(0, 0, 1)))
    if lattice:
        st = w * 1.05; n = int(h / st)
        for f in ((-1, 1) if z > -10 else (1,)):
            S.add('paint', join([box(math.hypot(w, st) + .06, .065, .012, 0, (x, y + (i + .5) * st, z + f * (d / 2 + .006 + .012 * k)), rot(z=math.degrees(math.atan2(st, w)) * (1 if k else -1)), lit=False) for i in range(n) for k in (0, 1)]).grime(.5)); S.add('steel', bolts([(x + s * w / 2, y + i * st, z + f * (d / 2 + .013)) for i in range(n + 1) for s in (-1, 1)], (0, 0, f), .02, .012, far=True) if f > 0 else None)
    S.add('concrete', box(w + .7, .5, d + .7, .04, (x, y + .1, z))); S.add('steel', box(w + .4, .03, d + .4, .006, (x, y + .365, z)), bolts([(x + a * (w / 2 + .13), y + .38, z + b * (d / 2 + .12)) for a in (-1, 1) for b in (-1, 1)], (0, 1, 0), .034, .03))


def walkway(S):
    """The bridge behind the ladle with its ladders, and the gallery behind the fight camera. Far away: thin round things need few sides."""
    w = L['walk']; y, zf, zb = w['y'], w['z'] + w['deep'] / 2, w['z'] - w['deep'] / 2; x0, x1 = w['x']
    ga, gb = w['gap']; zm = zf - .62                                          # the ladle swings here: between ga and gb the front of the deck stands back
    S.add('tread', box(x1 - x0, .02, zm - zb, .003, (0, y - .01, (zm + zb) / 2), skip='xX'), *[box(b - a, .02, zf - zm, .003, ((a + b) / 2, y - .01, (zf + zm) / 2), skip='z') for a, b in ((x0, ga), (gb, x1))])
    S.add('paint', *[beam((a, y - .15, z - .05), (b, y - .15, z - .05), .12, .26, .014) for a, b, z in ((x0, ga, zf), (gb, x1, zf), (ga, gb, zm))], *[beam((x + s * .06, y - .15, zm - .05), (x + s * .06, y - .15, zf), .12, .26, .014) for x, s in ((ga, -1), (gb, 1))], beam((x0, y - .15, zb + .05), (x1, y - .15, zb + .05), .12, .26, .014))
    S.add('yellow', *[rail(a, b, 1.05, 1.62, seg=6) for a, b in (((x0, y, zf - .03), (ga, y, zf - .03)), ((ga - .02, y, zf - .03), (ga - .02, y, zm - .03)), ((ga, y, zm - .03), (gb, y, zm - .03)), ((gb + .02, y, zm - .03), (gb + .02, y, zf - .03)), ((gb, y, zf - .03), (x1, y, zf - .03)))]); S.add('paint', rail((x0, y, zb + .03), (x1, y, zb + .03), 1.05, 1.9, seg=5))
    S.add('steel', bolts([(x, y - .15 + k, zf + .012) for x in np.arange(x0 + .3, x1, .54) if not ga - .1 < x < gb + .1 for k in (-.06, .06)], (0, 0, 1), .014, .010, far=True)); S.add('rust', *[beam((x, y - .15, zb), (x, y - .15, zm if ga - .1 < x < gb + .1 else zf), .08, .16, .01, lit=False, bevel=0) for x in np.arange(x0 + .4, x1, 1.08)])
    for x in (-9.6, -6.35, -3.15, 3.15, 6.6, 9.8):
        for z in (zf - .12, zb + .12): S.add('paint', beam((x, LOW, z), (x, y - .28, z), .14, .16, .014, up=(0, 0, 1))); S.add('steel', box(.32, .02, .32, .004, (x, LOW + .012, z), lit=False))
        for s in (-1, 1): S.add('paint', beam((x, y - 1.0, zf - .12), (x + s * .62, y - .3, zf - .12), .07, .08, .008, up=(0, 0, 1), lit=False))
        S.add('paint', beam((x, LOW + .2, zf - .15), (x, y - .4, zb + .15), .05, .06, .008, up=(1, 0, 0), lit=False))
    S.add('yellow', ladder((-8.2, LOW, zf + .10), y - LOW + 1.0)); S.add('yellow', ladder((8.3, LOW, zf + .10), y - LOW + 1.0))
    for z, h, r in ((zf - .90, y - .42, .075), (zf - 1.15, y - .40, .05)): S.add('rust', pipe([(x0, h, z), (x1, h, z)], r, 8, every=2.6))
    S.add('black', *[cables([(a, y - .34, zf - .16), (a + 3.2, y - .34, zf - .16)], 5, .013, .03, sag=.12 + .06 * rng.random()) for a in np.arange(x0, x1 - 3, 3.2) if a + 3.2 < ga or a > gb])
    # gallery behind the fight camera, seen in turned shots
    S.add('tread', box(20, .02, 2.0, .003, (0, 2.19, 13.4), skip='xXY')); S.add('paint', beam((-10, 2.04, 12.45), (10, 2.04, 12.45), .12, .26, .014)); S.add('yellow', rail((-10, 2.2, 12.45), (10, 2.2, 12.45), 1.05, 2.0, seg=6))
    for x in (-9, -4.5, 0, 4.5, 9): S.add('paint', beam((x, LOW, 12.5), (x, 1.9, 12.5), .14, .16, .014, up=(0, 0, 1)))


def window(S, x, y, z, w, h, nx, ny, turn=0, broken=.16, bright=1.0):
    """A steel window with real bars; some panes are gone, some are grimy. Origin: middle of the lower edge, it faces +z before the turn."""
    T = rot(y=turn); at = np.array([x, y, z], float); pw, ph = w / nx, h / ny; bars = [box(.035, h, .05, 0, (-w / 2 + i * pw, h / 2, 0), lit=False) for i in range(nx + 1)] + [box(w, .035, .05, 0, (0, j * ph, 0), lit=False) for j in range(ny + 1)] + [box(.09, h, .10, .008, (-w / 2 + i * w / 2, h / 2, .02), lit=False) for i in range(3)]
    S.add('paint', join(bars).move(at, T)); panes = []
    for i in range(nx):
        for j in range(ny):
            a, b, c, d = -w / 2 + i * pw, -w / 2 + (i + 1) * pw, j * ph, (j + 1) * ph; g = bright * rng.choice([.30, .45, .62, .8, 1.0], p=[.12, .22, .3, .24, .12]) * (.75 + .4 * j / ny); r = rng.random()
            if r < broken:                                                     # a shard stays in the frame
                if r < broken * .6: s = rng.uniform(.25, .7, 3); q = quad((a, c, 0), (b, c, 0), (b, c + ph * s[0], 0), (a, c + ph * s[1], 0), lit=False); panes.append(q.glow(g * .8).grime(.4))
                continue
            q = quad((a, c, 0), (b, c, 0), (b, d, 0), (a, d, 0), lit=False); q.c[:, 0] = rng.uniform(.1, .7); panes.append(q.glow(g).tint())
    S.add('glass', join(panes).move(at, T))


def wall_lamp(S, name, at, back, watts):
    """An enamel lamp on a bent pipe. back: the way from the lamp to its wall, or up if it hangs."""
    x, y, z = at; b = np.array(back, float); d = b / np.linalg.norm(b); hangs = d[1] > .9; foot = np.array(at) + (b * .62 if hangs else b + (0, .62, 0))
    S.add('green', lathe([(.235, .0), (.135, .13), (.05, .18), (.045, .25), (.001, .255)], 14, at, smooth=50)); S.add('lamp', lathe([(.001, .118), (.13, .124), (.228, .002)], 14, at, smooth=70).glow(.13), lathe([(.001, -.045), (.05, .01), (.018, .10)], 8, (x, y + .02, z), smooth=80).glow(1.0))
    S.add('steel', tube([(x, y + .24, z), foot], .019, 6) if hangs else tube([(x, y + .24, z), (x, y + .62, z), foot], .019, 6, round_=.18, seg=3), box(.012 + .25 * abs(d[2]), .26, .012 + .25 * abs(d[0]), .003, foot))
    S.lamp(name, 'spot', (x, y - .06, z), L['lampColour'], watts, 'cool', size=.08, aim_=tuple(np.array(at) * (1, 0, 1) + d * .3), angle=136, blend=.6)


def walls(S):
    X, zb, zf, e = H['x'], H['back'], H['front'], H['eaves']; bay = 2 * X / H['bays']; sill, top = 2.35, 7.6
    # back wall: brick piers, tall windows, a base of brick, a head beam
    S.add('brick', quad((-X, LOW, zb), (X, LOW, zb), (X, sill, zb), (-X, sill, zb)), quad((-X, top, zb), (X, top, zb), (X, e + .6, zb), (-X, e + .6, zb)), density=.6); S.add('concrete', box(2 * X, .16, .5, .02, (0, sill + .02, zb + .12), skip='yxX'))
    for i in range(H['bays'] + 1): x = -X + i * bay; S.add('brick', box(1.15, top - sill, .55, .02, (x, (top + sill) / 2, zb + .08), skip='yYz'), density=.7); S.add('paint', beam((x, LOW, zb + .52), (x, e, zb + .52), .22, .26, .018, up=(0, 0, 1)))
    for i in range(H['bays']): window(S, -X + (i + .5) * bay, sill + .1, zb + .05, bay - 1.2, top - sill - .15, 8, 9)
    # long sides: sheet above brick, high windows from pillar to pillar
    for s in (-1, 1):
        f = (lambda a, b, c, d: quad(a, b, c, d)) if s < 0 else (lambda a, b, c, d: quad(b, a, d, c))
        S.add('brick', f((s * X, LOW, zf), (s * X, LOW, zb), (s * X, 3.0, zb), (s * X, 3.0, zf)), density=.45); S.add('sheet', f((s * X, 3.0, zf), (s * X, 3.0, zb), (s * X, 4.6, zb), (s * X, 4.6, zf)), f((s * X, 7.4, zf), (s * X, 7.4, zb), (s * X, e + .2, zb), (s * X, e + .2, zf)), density=.35)
        for z in np.arange(zb + 2.6, zf - 1, 5.0): window(S, s * X, 4.6, z, 4.76, 2.8, 7, 4, -90 * s, .2, .7); S.add('paint', beam((s * (X - .2), LOW, z + 2.5), (s * (X - .2), e, z + 2.5), .24, .3, .02))
    # wall behind the camera: sheet with a great sliding door
    S.add('sheet', quad((X, LOW, zf), (-X, LOW, zf), (-X, e + 3.2, zf), (X, e + 3.2, zf)), density=.3); S.add('paint', box(6.4, 5.4, .14, .02, (-3.2, 2.3, zf - .2), skip='Z')); S.add('yellow', beam((-9, 5.2, zf - .35), (5, 5.2, zf - .35), .16, .22, .016))
    for x in (-11.2, -5.6, 0, 5.6, 11.2): window(S, x, 5.7, zf - .06, 4.4, 2.1, 6, 3, 180, .15, .8)
    for y, z, r, m in ((5.52, zf - .3, .09, 'green'), (2.08, zf - .42, .11, 'rust')): S.add(m, pipe([(X - .4, y, z), (-X + .4, y, z)], r, 8, every=4.2))          # the lower one lies on the furnaces of pits.py, in front of the sliding door
    # work lamps over the gallery and along the long sides: a scene that turns the camera sees lit people and pools of light on the walls, never a black end of the hall
    S.add('paint', beam((-9.1, 5.35, 11.75), (9.1, 5.35, 11.75), .12, .22, .014))                    # they hang in front of the people there and light their faces
    for i, x in enumerate((-7.2, -2.4, 2.4, 7.2)): wall_lamp(S, f'gallery_{i}', (x, 4.62, 11.75), (0, 1, 0), 640)
    for s in (-1, 1):
        for i, z in enumerate((-5.4, .6, 6.6, 12.2)): wall_lamp(S, f'wall_{s}_{i}', (s * (X - .72), 3.55, z), (s * .70, 0, 0), 460)
        for y, r, m, off in ((3.12, .10, 'rust', .24), (2.84, .055, 'green', .18), (.18, .13, 'rust', .30)):
            S.add(m, tube([(s * (X - off), y, zb + .7), (s * (X - off), y, zf - .5)], r, 8).tint(), *[cyl(r * 1.42, .05, 8, .006, (s * (X - off), y, z), rot(x=90)) for z in np.arange(zb + 2.4 + r * 6, zf - 1, 4.2)])
        for z, w, h, m in ((-7.4, 1.5, 2.0, 'paint'), (-3.2, .9, 1.75, 'green'), (-2.2, .9, 1.75, 'green'), (3.3, 1.9, 2.1, 'paint'), (9.0, 1.2, 1.9, 'green')):        # switch cupboards: body, two doors, plinth, handles
            x = s * (X - .62); S.add(m, box(.50, h, w, .014, (x, LOW + .08 + h / 2, z), lit=False), *[box(.022, h - .12, w / 2 - .05, .008, (x - s * .255, LOW + .08 + h / 2, z + k * w / 4), lit=False) for k in (-1, 1)]); S.add('concrete', box(.62, .10, w + .12, .012, (x, LOW + .05, z), lit=False)); S.add('steel', *[box(.03, .16, .03, .005, (x - s * .275, LOW + h * .58, z + k * .06), lit=False) for k in (-1, 1)])
    # doors, ducts and boxes on the walls
    S.add('paint', box(2.6, 2.9, .1, .01, (-10.6, LOW + 1.45, zb + .1)), box(2.9, .16, .16, .01, (-10.6, LOW + 2.98, zb + .12)), box(1.1, 2.2, .1, .01, (11.2, LOW + 1.1, zb + .1)))


def roof(S):
    X, zb, zf, e, r = H['x'], H['back'], H['front'], H['eaves'], H['ridge']; k = (r - e) / X; at = lambda x: r - abs(x) * k
    for s in (-1, 1):                                                          # sheets with a long row of broken skylights in the middle of each slope
        for a, b in ((0, 3.2), (8.4, X)):
            p = [(s * a, at(a), zf), (s * b, at(b), zf), (s * b, at(b), zb), (s * a, at(a), zb)]; m = quad(*p); S.add('sheet', m if m.n[0, 1] < 0 else m.flip(), density=.22)
        for z in np.arange(zb, zf - .1, 3.35):
            o = rng.random(4)
            for j in range(4):
                for i in range(3):
                    if rng.random() < .34: continue
                    x0, x1 = 3.2 + i * 1.733, 3.2 + (i + 1) * 1.733; z0, z1 = z + j * .8375, z + (j + 1) * .8375; m = quad((s * x0, at(x0), z1), (s * x1, at(x1), z1), (s * x1, at(x1), z0), (s * x0, at(x0), z0), lit=False); m = m if m.n[0, 1] < 0 else m.flip(); S.add('glass', m.glow(rng.uniform(.25, .7)).tint())
            S.add('paint', *[beam((s * 3.2, at(3.2) - .03, z + j * .8375), (s * 8.4, at(8.4) - .03, z + j * .8375), .05, .07, .008, lit=False, bevel=0) for j in range(4)])
    for z in np.arange(zb + 1.2, zf, 4.6):                                    # lattice trusses
        ch = lambda a, b, w=.11, h=.13: S.add('paint', beam(a, b, w, h, .012, up=(0, 0, 1), lit=False, bevel=0)); y = e - .15; ch((-X, y, z), (X, y, z), .16, .18)
        for s in (-1, 1):
            ch((s * X, y + .25, z), (0, r - .22, z), .16, .18); n = 6
            for i in range(n): x0, x1 = s * X * i / n, s * X * (i + 1) / n; ch((x0, y, z), (x0, at(x0) - .25, z), .08, .09); ch((x0, at(x0) - .25, z), (x1, y, z), .08, .09)
            S.add('steel', *[box(.5, .42, .02, .003, (s * X * i / n, y + .03, z + .07), lit=False) for i in range(n)])
    for s in (-1, 1):
        for x in (2.2, 5.4, 8.7, 12): S.add('rust', beam((s * x, at(x) - .13, zb), (s * x, at(x) - .13, zf), .09, .14, .01, lit=False, bevel=0))
    # great duct and pipes high above
    S.add('sheet', tube([(-X, 5.35, -14.9), (4.4, 5.35, -14.9), (4.4, 5.35, -17.6), (4.4, 9.5, -17.6)], .42, 18, round_=.7, seg=5, lit=False)); S.add('steel', *[cyl(.45, .06, 20, .006, (x, 5.35, -14.9), rot(z=90)) for x in np.arange(-14, 4, 1.35)])
    for x in np.arange(-13, 4, 2.7): S.add('steel', tube([(x, 5.8, -14.9), (x, e, -14.9)], .012, 5))


def pipes(S):
    zb = H['back']; P = lambda *a, r=.08, m='rust': S.add(m, pipe(list(a), r, 10, every=2.6) if max(q[2] for q in a) > -9 else pipe(list(a), r, 7, every=5.0, bolts=4))       # the far wall needs fewer sides
    P((-14, 1.6, zb + .5), (-7.2, 1.6, zb + .5), (-7.2, .4, zb + .5), (14, .4, zb + .5), r=.13); P((-14, 1.95, zb + .45), (3.2, 1.95, zb + .45), (3.2, 5.4, zb + .5), (14, 5.4, zb + .5), r=.09, m='green'); P((14, 1.35, zb + .5), (6.3, 1.35, zb + .5), (6.3, 7.9, zb + .5), r=.10)
    P((-9.75, LOW, -7.7), (-9.75, 6.6, -7.7), (-9.75, 6.6, -14), r=.11); P((9.6, LOW, -7.6), (9.6, 7.0, -7.6), (3.0, 7.0, -7.6), r=.12, m='green'); P((9.85, LOW, -7.6), (9.85, 7.4, -7.6), r=.05); P((-7.6, LOW, -13.9), (-7.6, 5.7, -13.9), (8.3, 5.7, -13.9), (8.3, LOW, -13.9), r=.07, m='rust')
    for s in (-1, 1): column(S, s * 9.2, -8.1, 9.4); column(S, s * 9.2, -14.6, 9.4); column(S, s * 9.2, -1.3, 9.4); column(S, s * 9.2, 5.6, 9.4); column(S, s * 9.2, 11.6, 9.4, lattice=False)
    for s in (-1, 1): S.add('paint', beam((s * 9.2, 7.05, H['back']), (s * 9.2, 7.05, H['front']), .28, .5, .026, up=(0, 1, 0))); S.add('steel', beam((s * 9.2, 7.36, H['back']), (s * 9.2, 7.36, H['front']), .10, .12, .02, lit=False))
    # cables that hang between the columns and across the hall
    for a, b, g, n in (((-9.2, 6.4, -8), (-2, 6.9, -11), .8, 6), ((-9.2, 5.4, -8.3), (-7.6, 5.6, -13.8), .35, 5), ((9.2, 6.2, -8), (2.2, 6.8, -11), .1, 6), ((9.2, 5.1, -8.3), (8.3, 5.5, -13.8), .3, 5), ((-9.2, 5.6, -1.4), (-9.2, 5.6, -8), .5, 7), ((9.2, 5.6, -1.4), (9.2, 5.6, -8), .5, 7), ((-9.2, 6.9, -8), (9.2, 6.9, -8), 1.1, 4)): S.add('black', cables([a, b], n, .015, .07, sag=g))
    for x, z, h, y in ((-5.9, -6.9, 1.6, 6.8), (4.4, -6.7, 2.0, 7.2), (-2.6, -7.2, 2.5, 7.2), (7.3, -5.9, 2.2, 7.0), (-7.9, -6.2, 1.8, 7.0)): S.add('steel', chain((x, y, z), (x, y - h - rng.random(), z), .14, .018))


def small_lamps(S):
    """Fixed work lamps: tubes under the walkway, bulkhead lamps on columns. They give the depth its little lights."""
    w = L['walk']; y = w['y'] - .36
    for i, x in enumerate((-7.9, -4.9, 4.9, 7.9)):
        S.add('sheet', box(1.3, .06, .14, .006, (x, y, w['z'] + .1), lit=False)); S.add('lamp', tube([(x - .58, y - .045, w['z'] + .1), (x + .58, y - .045, w['z'] + .1)], .019, 8).glow(.55)); S.lamp(f'tube_{i}', 'area', (x, y - .08, w['z'] + .1), (.90, .96, 1), 80, 'cool', aim_=(x, -3, w['z'] + .1), wide=(1.2, .06))
    for i, (x, yy, z, s) in enumerate(((-9.2, 3.1, -7.86, 1), (9.2, 3.1, -7.86, 1), (-9.2, 3.0, -14.36, 1), (9.2, 3.0, -14.36, 1), (-3.15, 2.0, -11.75, 1), (3.15, 2.0, -11.75, 1), (-12, 3.6, -18.2, 1), (0, 3.4, 12.3, -1), (-7, 3.4, 12.3, -1), (7, 3.4, 12.3, -1))):
        S.add('steel', cyl(.10, .05, 14, .008, (x, yy, z), rot(x=90)), tube([(x, yy + .13, z + .06 * s), (x, yy + .02, z + .15 * s), (x, yy - .12, z + .06 * s)], .006, 5)); S.add('lamp', lathe([(0, -.09), (.06, -.05), (.07, 0), (.06, .05), (0, .09)][::-1] and [(.001, -.08), (.055, -.045), (.065, .0), (.055, .045), (.001, .08)], 10, (x, yy, z + .075 * s), smooth=80).glow(.5)); S.lamp(f'bulk_{i}', 'point', (x, yy, z + .24 * s), (1, .90, .74), 60, 'cool', size=.06)


def work_light(S):
    """The floodlight on the walkway, behind the great wheel. Only the lamp itself: its light goes through turning spokes, so the page makes it (src/stage/flood.js) and not the bake."""
    dice = rng.bit_generator.state                                             # everything built after it keeps its random numbers, and with them its light map
    at = np.array(L['flood']['at'], float); d = np.array(L['gears']['list'][0]['at']) - at; d /= np.linalg.norm(d); T = np.stack([np.cross(-d, (0, 0, 1)), -d, (0, 0, 0)], 1); T[:, 0] /= np.linalg.norm(T[:, 0]); T[:, 2] = np.cross(T[:, 0], T[:, 1])
    x, y, z = at; front = L['walk']['z'] + L['walk']['deep'] / 2; side = .262
    S.add('green', lathe([(.236, -.012), (.236, .03), (.196, .14), (.112, .218), (.112, .345), (.075, .365)], 18, at, T, smooth=50))
    S.add('lamp', lathe([(.001, .036), (.224, .006)], 18, at, T, smooth=70).glow(1.).wet(1.))
    S.add('steel', *[lathe([(.10, k), (.134, k + .004), (.10, k + .010)], 12, at, T) for k in (.250, .285, .320)], *[box(.006, y - 2.40, .045, 0, (x + s * side, (y + 2.40) / 2 + .02, z - .05), lit=False) for s in (-1, 1)], box(side * 2 + .006, .006, .045, 0, (x, 2.417, z - .05), lit=False), box(.06, .06, z + .02 - front, 0, (x, 2.385, (z + .02 + front) / 2), lit=False), *[cyl(.024, .026, 8, 0, (x + s * (side + .014), y, z - .05), rot(z=90)) for s in (-1, 1)])
    S.add('steel', *[tube([tuple(at + T[:, 0] * a - T[:, 1] * .018 + T[:, 2] * math.sqrt(max(.238 ** 2 - a * a, 0)) * s) for s in (-1, 1)], .004, 3) for a in (-.08, .08)])
    S.add('black', cables([tuple(at + T[:, 1] * .37), (x + .10, y - .30, front - .02), (x + .85, 2.30, front + .02)], 1, .010, 0, sag=.05)); rng.bit_generator.state = dice


def side_lamps(S):
    """Two enamel lamps on bent pipes over each side stand: they light the people there and the outer side of the barrier. They hang from a beam between the columns."""
    for s in (-1, 1):
        S.add('paint', beam((s * 9.14, 4.27, -8.1), (s * 9.14, 4.27, 5.6), .12, .20, .014, up=(0, 1, 0)), *[box(.14, .34, .34, .006, (s * 9.14, 4.27, z), lit=False) for z in (-7.86, -1.52, -1.08, 5.36)]); S.add('black', cables([(s * 9.02, 4.05, -7.9), (s * 9.02, 4.05, 5.4)], 4, .013, .04))
        for i, z in enumerate((-2.9, .9)):
            x = s * 7.35; y = 3.55; X = s * 9.05
            S.add('green', lathe([(.235, .0), (.22, .03), (.135, .13), (.06, .17), (.045, .25), (.001, .255)], 24, (x, y, z), smooth=50)); S.add('lamp', lathe([(.001, .118), (.05, .14), (.13, .124), (.215, .026), (.228, .002)], 24, (x, y, z), smooth=70).glow(.13), lathe([(.001, -.045), (.036, -.03), (.05, .01), (.04, .055), (.018, .10)], 12, (x, y + .02, z), smooth=80).glow(1.0))
            S.add('steel', tube([(x, y + .24, z), (x, y + .52, z), (x + s * .35, y + .72, z), (X, y + .72, z)], .019, 8, round_=.18, seg=5), cyl(.055, .06, 14, .006, (x, y + .25, z)), box(.012, .26, .26, .003, (X + s * .02, y + .72, z)), bolts([(X, y + .72 + a, z + b) for a in (-.09, .09) for b in (-.09, .09)], (-s, 0, 0), .012, .012))
            S.lamp(f'stand_{s}_{i}', 'spot', (x, y - .06, z), L['lampColour'], 620, 'cool', size=.08, aim_=(x - s * .55, 0, z), angle=128, blend=.6)


def hanging_lamps(S):
    for i, l in enumerate(L['lamps']):
        c = l['cord']; n = f'lamp_{i}'; x, y, z = l['at']; S.node(n, (x, y + c, z)); S.add('green', lathe([(.265, .0), (.25, .035), (.155, .15), (.07, .20), (.055, .30), (.03, .33), (.001, .335)], 28, (0, -c, 0), smooth=50), node=n)
        S.add('lamp', lathe([(.001, .135), (.05, .16), (.14, .142), (.24, .030), (.258, .002)], 28, (0, -c, 0), smooth=70).glow(.13), lathe([(.001, -.055), (.04, -.035), (.055, .01), (.045, .06), (.02, .11)], 12, (0, -c + .02, 0), smooth=80).glow(1.0), node=n)
        S.add('steel', tube([(0, -c + .33, 0), (0, 0, 0)], .008, 6), *[tube([(math.cos(a) * .255, -c, math.sin(a) * .255), (math.cos(a) * .17, -c - .085, math.sin(a) * .17), (0, -c - .115, 0)], .0035, 4, round_=.08, seg=3) for a in np.arange(6) * math.pi / 3], tube([(math.cos(a) * .19, -c - .07, math.sin(a) * .19) for a in np.linspace(0, 2 * math.pi, 17)], .0035, 4), node=n)


def build(S):
    floor(S); ground(S); barriers(S); walkway(S); walls(S); roof(S); pipes(S); small_lamps(S); work_light(S); side_lamps(S); hanging_lamps(S)
