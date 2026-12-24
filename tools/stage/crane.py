"""The overhead crane in front: runway rails on brackets, bridge girders with end trucks, a trolley with rope drum, and the big hook with its sheave block.
All dimensions that move come from src/stage/crane.json. The whole crane stays under the lower chords of the roof trusses (y 8.36) and inside the columns.
Nodes: crane_bridge (moves along z), crane_trolley (moves along x and z, zero = height of its rails), crane_hook (zero = the inside of the hook, where something hangs). The ropes between them are drawn by src/stage/crane.js."""
import json, math, os
import numpy as np
from scipy.interpolate import CubicSpline
import kit as K
from kit import rot, aim, box, lathe, cyl, tube, extrude, beam, bolt, bolts, join, Mesh
from ladle import sheet, warp, rivets, mark

L = K.LAYOUT; D = json.load(open(os.path.join(K.ROOT, 'src', 'stage', 'crane.json'))); PARK = np.array(L['crane']['park'], float); B, RX, RY, TY = D['bridge'], D['runway']['x'], D['runway']['y'], D['trolley']['y']


def runway(S):
    """Fixed: two long beams with a rail, on brackets at the columns of the hall."""
    for s in (-1, 1):
        S.add('steel', beam((s * RX, RY - .28, -6.4), (s * RX, RY - .28, 8.2), .22, .44, .022, lit=False).grime(.35), beam((s * RX, RY - .03, -6.4), (s * RX, RY - .03, 8.2), .07, .06, .02, lit=False))
        for z in (-1.3, 5.6): S.add('steel', box(.62, .16, .24, .012, (s * (RX + .20), RY - .59, z), lit=False).grime(.4), extrude([(0, 0), (.42, 0), (0, -.5)], .03, .004, (s * (RX + .34), RY - .67, z), rot(y=180 if s > 0 else 0), lit=False).grime(.4))


def bridge(S):
    n = S.node('crane_bridge', (0, 0, PARK[2])); A = lambda m, *p: S.add(m, *[q.dots() for q in p], node=n); y0, y1, e = B['low'], B['high'], B['end']; ym, h = (y0 + y1) / 2, y1 - y0
    for s in (-1, 1):                                                         # two box girders with stiffeners, rails for the trolley
        z = s * B['z']; A('paint', box(2 * e, h - .07, .28, 0, (0, ym, z), skip='xXyY').grime(.4), box(2 * e, .035, .40, .006, (0, y1 - .0175, z)).grime(.4), box(2 * e, .035, .40, .006, (0, y0 + .0175, z)).grime(.45), join([box(.014, h - .07, .05, 0, (x, ym, z + f * .165), skip='yY') for x in np.arange(-7.8, 8.0, 1.04) for f in (-1, 1)]).grime(.4))
        A('steel', beam((-e, y1 + .055, z), (e, y1 + .055, z), .07, .11, .02))
        for q in (-1, 1): A('paint', box(.24, RY + .44 - y0, .34, .01, (q * (e - .12), (RY + .44 + y0) / 2, z)).grime(.45)); A('steel', bolts([(q * (e - .12) + a, y0 + b, z + .172) for a in (-.08, .08) for b in (.12, .3, .48)], (0, 0, 1), .02, .016))
    for s in (-1, 1): A('steel', box(.34, .34, 2.6, .02, (s * RX, RY + .27, 0)).grime(.35), *[cyl(.19, .11, 14, .01, (s * RX, RY + .192, z), rot(z=90)).grime(.2) for z in (-1.12, 1.12)])
    # pendant cable in loops on a wire along the front girder, control box at its end, outside the fight
    z = B['z'] + .40; y = ym; xe = 5.9; A('steel', tube([(-7.9, y, z), (7.9, y, z)], .012, 4), *[box(.05, .05, .26, .004, (x, y, z - .12), lit=False) for x in (-7.9, 0, 7.9)]); xs = np.linspace(xe, 7.9, 5); A('black', *[tube([(a + (b - a) * t, y - .06 - 4 * t * (1 - t) * .6, z) for t in np.linspace(0, 1, 8)], .019, 5) for a, b in zip(xs[:-1], xs[1:])])
    A('steel', *[box(.05, .10, .05, .006, (x, y - .04, z), lit=False) for x in xs]); A('black', tube([(xe, y - .06, z), (xe, 2.95, z)], .017, 6)); A('yellow', box(.13, .34, .10, .02, (xe, 2.8, z), lit=False).grime(.35)); A('steel', *[cyl(.018, .02, 8, .004, (xe, 2.90 - i * .06, z + .055), rot(x=90)) for i in range(4)])


def trolley(S):
    n = S.node('crane_trolley', (PARK[0], TY, PARK[2])); A = lambda m, *p: S.add(m, *p, node=n); g = B['z']; ys = D['trolley']['sheave']
    A('paint', *[box(1.9, .18, .10, .012, (0, .21, s * .76), lit=False).grime(.35) for s in (-1, 1)], *[box(.14, .18, 1.42, .012, (s * .84, .21, 0), lit=False).grime(.35) for s in (-1, 1)]); A('tread', box(1.5, .02, .40, .003, (0, .315, -.55), lit=False).grime(.3))
    A('steel', *[lathe([(0, -.07), (.12, -.07), (.16, -.06), (.16, -.046), (.14, -.041), (.14, .041), (.16, .046), (.16, .06), (.12, .07), (0, .07)], 12, (x, .142, s * g), rot(x=90)).grime(.2) for x in (-.6, .6) for s in (-1, 1)], *[cyl(.035, .22, 8, .004, (x, .142, s * .86), rot(x=90)) for x in (-.6, .6) for s in (-1, 1)])
    # grooved drum with end discs, gear box, motor with fins, brake
    y = np.linspace(-.60, .60, 17); A('steel', lathe([(.25 + (.016 if i % 2 else -.004), v) for i, v in enumerate(y)], 14, (0, .33, .10), rot(z=90), smooth=80).grime(.35), *[lathe([(0, -.02), (.31, -.02), (.32, -.012), (.32, .012), (.31, .02), (0, .02)], 20, (s * .63, .33, .10), rot(z=90)).grime(.2) for s in (-1, 1)])
    A('green', box(.22, .56, .52, .03, (.83, .36, .10), lit=False).grime(.35)); A('steel', lathe([(0, -.26), (.13, -.26), (.15, -.23), (.15, .22), (.17, .23), (.17, .26), (0, .26)], 16, (.38, .48, -.52), rot(z=90)).grime(.3), *[box(.40, .34, .012, 0, (.38, .48, -.52), rot(x=a), lit=False) for a in range(0, 180, 30)], cyl(.10, .08, 14, .01, (.03, .48, -.52), rot(z=90)).grime(.2))
    # fixed upper sheaves between the girders, seen from the floor
    A('paint', *[extrude([(-.24, -.24), (.24, -.24), (.32, -.08), (.32, .47), (-.32, .47), (-.32, -.08)], .035, .008, (x, ys, 0), rot(y=90), lit=False).grime(.4) for x in (-.21, .21)]); A('steel', *[sheave(.215, .075, 16).move((x, ys, 0), rot(z=90)).grime(.2) for x in (-.125, .125)], cyl(.04, .54, 14, .005, (0, ys, 0), rot(z=90)))


def sheave(r, w, n=30):
    """A rope wheel around y with a deep groove. r: radius on which the rope lies."""
    h = w / 2; return lathe([(0, -h * .8), (r * .28, -h * .8), (r * .30, -h * .45), (r * .82, -h * .45), (r * .86, -h), (r * 1.07, -h), (r * 1.09, -h * .8), (r * .94, -h * .22), (r * .94, h * .22), (r * 1.09, h * .8), (r * 1.07, h), (r * .86, h), (r * .82, h * .45), (r * .30, h * .45), (r * .28, h * .8), (0, h * .8)], n, smooth=30)


def forged(path, wid, thk, n=16, k=2.6):
    """A forged bar along a path in the xy plane. wid: half width in the plane, thk: half thickness, the inside is rounder than the back like on a real hook."""
    p = np.asarray(path, float); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); s = np.stack([t[:, 1], -t[:, 0]], 1); rows = []
    for (x, y), (sx, sy), w, h in zip(p, s, wid, thk):
        row = []
        for a in np.linspace(0, 2 * math.pi, n + 1): c, q = math.cos(a), math.sin(a); u = np.sign(c) * abs(c) ** (2 / k) * w; v = np.sign(q) * abs(q) ** (2 / k) * h * (1 - .16 * c); row.append((x + sx * u, y + sy * u, v))
        rows.append(row)
    m = sheet(rows, wrap=True); c = np.concatenate([p, np.zeros((len(p), 1))], 1); return m if ((m.p - np.repeat(c, n + 1, 0)) * m.n).sum(1).mean() > 0 else m.flip()


def hook(S):
    """A forged single hook: shank, throat, tip with a safety latch; above it the swivel nut in a cross head between two thick cheek plates with the sheaves."""
    n = S.node('crane_hook', PARK); A = lambda m, *p: S.add(m, *p, node=n)
    r = .092; a = np.radians(np.array([155, 178, 200, 222, 244, 266, 288, 310, 330, 348])); wid = np.array([.053, .058, .065, .073, .079, .080, .074, .064, .053, .043]); q = [((r + w) * math.cos(t), r + (r + w) * math.sin(t)) for t, w in zip(a, wid)]             # throat: a circle over the zero point
    P = np.array([(0, .385), (0, .345), (0, .31), (-.012, .272), (-.040, .232), (-.082, .196)] + q + [(.158, .118), (.182, .162), (.200, .196)]); w = np.concatenate([[.043, .043, .045, .050, .053, .054], wid, [.035, .024, .010]]); th = np.array([.043, .043, .044, .043, .043, .044, .046, .050, .054, .058, .060, .060, .057, .052, .046, .040, .033, .023, .010])
    f = np.linspace(0, len(P) - 1, 44); ip = lambda v: np.interp(f, np.arange(len(P)), v); body = forged(CubicSpline(np.arange(len(P)), P)(f), ip(w), ip(th), 18); worn = np.exp(-((body.p[:, 1] + .01) / .05) ** 2) * np.exp(-(body.p[:, 0] / .10) ** 2); body.c[:, 0] = .16 * (1 - worn); A('steel', warp(body, .0022, 14, 3))
    A('steel', cyl(.043, .10, 24, .004, (0, .40, 0)).grime(.15), lathe([(.043, .355), (.062, .355), (.066, .360), (.066, .385), (.062, .39), (.043, .39)], 24).grime(.2), mark('4', .05, (-.156, .092, .0445), None, .008, .17))
    # safety latch: a bent flap on a pin at the shank, its end lies inside the tip
    A('steel', *[extrude([(-.018, -.014), (.012, -.018), (.175, -.036), (.188, -.022), (.182, -.004), (.02, .022), (-.014, .018)], .006, .0015, (-.008, .252, s * .052), rot(z=-14), lit=False).grime(.15) for s in (-1, 1)], box(.10, .006, .100, .0015, (.108, .222, 0), rot(z=-17), lit=False).grime(.15), cyl(.010, .150, 12, .002, (-.006, .252, 0), rot(x=90)), *[cyl(.018, .012, 6, .002, (-.006, .252, s * .066), rot(x=90)) for s in (-1, 1)])
    # swivel nut, thrust bearing, cross head
    A('steel', extrude([(.078 * math.cos(t), .078 * math.sin(t)) for t in np.arange(6) * math.pi / 3], .062, .006, (0, .548, 0), rot(x=-90), lit=False).grime(.15), lathe([(.0, .486), (.092, .486), (.098, .492), (.098, .506), (.092, .512), (.0, .512)], 26).grime(.25), cyl(.040, .06, 18, .006, (0, .60, 0)))
    A('steel', box(.34, .085, .165, .016, (0, .443, 0), lit=False).grime(.35), mark('C 1', .042, (0, .443, .0825), None, .004, .16).grime(.1), *[cyl(.044, .06, 20, .005, (s * .188, .443, 0), rot(z=90)).grime(.2) for s in (-1, 1)])
    # cheeks: thick steel plates with worn yellow stripes, joined by bolts and spacers
    out = outline(); R = rot(y=90)
    for s in (-1, 1):
        A('steel', extrude(out, .036, .007, (s * .205, 0, 0), R, smooth=24, lit=False).grime(.38))
        for k in range(4):                                                    # stripes, slanted, only paint: flat pieces 2 mm over the plate
            y0 = .455 + k * .145; c = clip([(-.32, y0 - .12), (.32, y0 + .12), (.32, y0 + .185), (-.32, y0 - .055)], [(x * .968, .70 + (y - .70) * .972) for x, y in out])
            if len(c) > 2: A('yellow', flat(c, s, .2252).grime(.12))
        A('steel', lathe([(.0, 0), (.098, 0), (.104, .006), (.104, .018), (.098, .024), (.066, .024), (.060, .034), (.060, .046), (.054, .052), (0, .052)][::1], 28, (s * .2236, .80, 0), rot(z=-90 * s)).grime(.15), join([bolt(.0135, .012, (s * .2476, .80 + .082 * math.sin(t), .082 * math.cos(t)), rot(z=-90 * s)) for t in np.arange(6) * math.pi / 3 + .3]))
        A('steel', *[join([cyl(.028, .010, 16, .002, (s * .2280, y, z), rot(z=90)), bolt(.022, .018, (s * .2330, y, z), rot(z=-90 * s) @ rot(y=20 * i))]).grime(.15) for i, (y, z) in enumerate(((.990, .100), (.990, -.100), (.60, .180), (.60, -.180), (.475, .125), (.475, -.125)))])
        A('steel', box(.012, .10, .17, .003, (s * .2295, .655, 0), lit=False).grime(.10), mark('12.5 T', .034, (s * .2355, .655, 0), rot(y=90 * s), .003, .16), bolts([(s * .2355, .655 + b, c) for b in (-.038, .038) for c in (-.074, .074)], (s, 0, 0), .006, .005), lathe([(.0, 0), (.054, 0), (.058, .003), (.058, .010), (.054, .013), (0, .013)], 6, (s * .2236, .443, 0), rot(z=-90 * s), smooth=20).grime(.15))
    A('steel', *[cyl(.017, .40, 12, .003, (0, y, z), rot(z=90)).grime(.2) for y, z in ((.990, .100), (.990, -.100), (.60, .180), (.60, -.180))], *[sheave(.212, .095, 26).move((x, .80, 0), rot(z=90)).grime(.2) for x in (-.125, .125)], *[tube([(x, .80 - .212 * math.sin(t), .212 * math.cos(t)) for t in np.linspace(-.02, math.pi + .02, 13)], D['rope']['r'], 7).grime(.4) for x in (-.125, .125)], cyl(.045, .40, 18, .003, (0, .80, 0), rot(z=90)), cyl(.075, .03, 20, .004, (0, .80, 0), rot(z=90)))


def outline():
    """Rim of a cheek plate (z, y), counter clockwise: a pear, wide at the wheels, narrow at the cross head."""
    return [(.255 * math.cos(t), .800 + .262 * math.sin(t)) for t in np.radians(np.linspace(-14, 194, 23))] + [(-.225, .640), (-.185, .520), (-.145, .400), (-.128, .366), (-.100, .350), (.100, .350), (.128, .366), (.145, .400), (.185, .520), (.225, .640)]


def flat(poly, side, x):
    """A thin sheet of paint on a cheek plate, facing outward."""
    p = np.array([(side * x, y, z) for z, y in poly]); f = np.array(K.ear(poly)); c = np.cross(p[f[0][1]] - p[f[0][0]], p[f[0][2]] - p[f[0][0]])[0] * side; return Mesh(p, np.tile([side, 0., 0], (len(p), 1)), f if c > 0 else f[:, ::-1], np.array(poly)).dots().tint(.4).grime(.2)


def clip(poly, by):
    """Cuts a convex outline with another one."""
    for i in range(len(by)):
        a, b = by[i], by[(i + 1) % len(by)]; side = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); out = []
        for j in range(len(poly)):
            p, q = poly[j], poly[(j + 1) % len(poly)]; u, v = side(p), side(q)
            if u >= 0: out.append(p)
            if u * v < 0: t = u / (u - v); out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        poly = out
        if len(poly) < 3: return []
    return poly


def build(S):
    runway(S); bridge(S); trolley(S); hook(S)
