"""The furnace on the right: riveted front with buckstays, brick arch, a deep glowing chamber with a bath of steel, and a lifting door on chains with a counterweight.
All dimensions of the moving parts come from src/stage/furnace.json, in the furnace's own frame: zero = middle of the door opening, x right, y up, z out to the hall.
Nodes: furnace_door and furnace_weight slide along y, furnace_shaft turns around x, furnace_chain and furnace_chain_b are links that src/stage/furnace.js moves on and cuts to length."""
import json, math, os
import numpy as np
import kit as K
from kit import rot, aim, box, lathe, cyl, tube, extrude, quad, beam, bolts, cables, join, Mesh
from ladle import noise, sheet, warp, rivets, drip, lump, heap, rounded, mark, slab

L = K.LAYOUT; F = L['furnace']; D = json.load(open(os.path.join(K.ROOT, 'src', 'stage', 'furnace.json'))); AT = np.array(F['at'], float); YAW = rot(y=F['yaw']); W, HT = F['door'][0] / 2, F['door'][1] / 2; GND = L['low'] - AT[1]
RISE, BRICK, TOP, SHAFT, SZ, PITCH, WHEEL = D['opening']['rise'], D['opening']['brick'], 3.05, D['shaft']['y'], D['shaft']['z'], D['chain']['pitch'], D['wheel']['pitch']      # TOP: upper edge of the plates
CX, WX, ZD, ZW = D['door']['lug'], D['weight']['x'], SZ - WHEEL, SZ + WHEEL                    # places of the chains: the door hangs on the back of the wheels, the weight on their front
arch = lambda x: HT - RISE * (x / W) ** 2                                       # upper rim of the opening


def P(S, mat, *parts, density=1.0): S.add(mat, *[m.move(AT, YAW) for m in parts if m is not None], density=density)
def lay(m): m = m.copy(); m.uv = m.uv[:, ::-1].copy(); return m                 # turns the picture by a quarter: courses of brick lie flat on walls whose points run upward


def dirt(m, k=1.):
    """Soot over the door, dull red heat close around the opening."""
    p = m.p; dx = np.maximum(np.abs(p[:, 0]) - W, 0); dy = np.maximum(np.maximum(p[:, 1] - HT, -HT - p[:, 1]), 0); d = np.hypot(dx, dy); n = noise(p, 1.7, 3)
    soot = np.exp(-(p[:, 0] / 1.5) ** 2) * np.clip(1.25 - np.abs(p[:, 1] - 1.7) / 1.5, 0, 1); m.c[:, 0] = np.clip(m.c[:, 0] + .16 + .55 * soot + .24 * n, 0, 1); m.c[:, 2] = np.maximum(m.c[:, 2], k * np.clip(.34 * np.exp(-(d / .15) ** 2) * (1 + .5 * n), 0, .44)); return m


def front(S):
    """Plates, buckstays, lintel, tie rods."""
    z = .002; xl, xr = -1.74, 2.92; o = W + BRICK + .005                         # o: half width of the hole in the steel
    for x0, x1, y0, y1 in ((xl, -o, GND, -.35), (xl, -o, -.33, 1.42), (o, xr, GND, -.95), (o, xr, -.93, .62), (o, xr, .64, TOP), (-o, o, GND, -HT - .035), (xl, -.02, 1.44, TOP), (.0, o, 1.44, TOP)):
        P(S, 'steel', dirt(slab(x0 + .004, x1 - .004, y0 + .004, y1 - .004, z, .045, max(1, int((x1 - x0) / .28)), max(1, int((y1 - y0) / .28)))), density=1.5)
    pts = [(x, y, z) for x in (-1.40, -.10, .10, o - .08) for y in np.arange(1.52, TOP, .19)] + [(x, y, z) for y in (1.52, TOP - .08) for x in np.arange(xl + .1, 1.4, .19)] + [(x, y, z) for y in (-1.03, -.85, .54, .72, TOP - .08) for x in np.arange(o + .32, xr, .19)]
    P(S, 'steel', dirt(rivets(pts, (0, 0, 1), .022)))
    for x in (-1.60, 1.60, 2.78):                                              # buckstays with foot plates and stiffeners
        h = SHAFT + .14 if x < 2 else TOP + .06; P(S, 'steel', dirt(beam((x, GND, .16), (x, h, .16), .24, .27, .024, up=(0, 0, 1)), .5), density=1.3); P(S, 'steel', box(.46, .035, .50, .006, (x, GND + .018, .17)).grime(.4), bolts([(x + a, GND + .035, .17 + b) for a in (-.18, .18) for b in (-.2, .2)], (0, 1, 0), .026, .024)); P(S, 'steel', dirt(join([box(.105, .014, .215, .002, (x + s * .062, y, .16), lit=False, skip='xXzZ') for y in np.arange(GND + .5, h - .1, .72) for s in (-1, 1)]), .5))
        if x < 2: P(S, 'steel', dirt(rivets([(x + s * .09, y, .295) for s in (-1, 1) for y in np.arange(GND + .2, SHAFT, .31)], (0, 0, 1), .021), .5))
    P(S, 'paint', dirt(beam((-1.74, SHAFT + .30, .065), (2.92, SHAFT + .30, .065), .13, .30, .022)), dirt(beam((1.74, TOP + .19, .16), (2.92, TOP + .19, .16), .2, .24, .018)))
    P(S, 'steel', dirt(box(2 * o - .06, .22, .07, .016, (0, HT + .56, .030)), .8), dirt(bolts([(x, HT + .56 + y, .065) for x in np.arange(-1.30, 1.4, .325) for y in (-.06, .06)], (0, 0, 1), .021, .018)))   # lintel, thin, so that the door passes
    for y in (-1.30,):                                                         # tie rod with turnbuckle and big nuts below the sill
        P(S, 'steel', dirt(tube([(-1.92, y, .40), (3.05, y, .40)], .024, 8)), join([cyl(.052, .30, 6, .01, (.35, y, .40), rot(z=90))] + [cyl(.05, .05, 6, .006, (x, y, .40), rot(z=90)) for x in (-1.82, -1.38, 1.38, 1.82, 2.95)] + [box(.02, .16, .20, .004, (x, y, .385), lit=False) for x in (-1.78, 1.78, 2.915)] + [box(.05, .10, .12, .004, (x, y, .355), lit=False) for x in (-1.60, 1.60, 2.78)]).grime(.4))
    # side walls, seen in turned shots
    P(S, 'brick', quad((-1.70, GND, -1.5), (-1.70, GND, -.06), (-1.70, TOP - .1, -.06), (-1.70, 2.0, -1.5)).grime(.6), quad((2.86, GND, -.06), (2.86, GND, -1.4), (2.86, 2.0, -1.4), (2.86, TOP - .1, -.06)).grime(.6)); P(S, 'steel', *[beam((-1.815, GND, q), (-1.815, 2.4, q), .16, .10, .016, up=(1, 0, 0)).grime(.4) for q in (-.7, -1.35)])      # clear of the chamber, whose wall bulges by 3 cm
    P(S, 'steel', mark('F 2', .30, (2.18, 1.98, z + .002), None, .012, .15).grime(.1), mark('1540', .075, (-.55, HT + .56, .065), None, .006).grime(.1))


def bricks(S):
    """Single bricks around the opening, the reveal behind them, the sill with its crust."""
    g = K.rng; out = []; a = BRICK; far = lambda m: np.hypot(np.maximum(np.abs(m.p[:, 0]) - W, 0), np.maximum(m.p[:, 1] - arch(np.clip(m.p[:, 0], -W, W)), 0)); face = D['opening']['brickOut']
    def add(c, w, h, deep, t):                                                 # deep: how far this brick stands out
        m = box(w - .010, h - .010, .16, .012, (c[0], c[1], deep - .08 - g.uniform(0, .014)), t, skip='z', lit=False); d = far(m); m.c[:, 2] = np.clip(.40 - d / .20 + .07 * g.normal(), 0, .46); m.c[:, 0] = np.clip(.15 + d / .5 + .15 * g.normal(), 0, .8); out.append(m)
    n = 16; h = (2 * HT - RISE) / n
    for s in (-1, 1):
        for i in range(n): y = -HT + (i + .5) * h; w1 = a * (.62 if i % 2 else .38); add((s * (W + w1 / 2), y), w1, h, face, None); add((s * (W + w1 + (a - w1) / 2), y), a - w1, h, face - .012, None)
    m = 21; xs = np.linspace(-W, W, m + 1)
    for i in range(m):                                                          # arch of two rings
        x = (xs[i] + xs[i + 1]) / 2; sl = -2 * RISE * x / W ** 2; nn = np.array([-sl, 1]) / math.hypot(sl, 1); wd = (xs[1] - xs[0]) * math.hypot(sl, 1); T_ = rot(z=math.degrees(math.atan(sl)))
        for k, (q, hh) in enumerate(((0, .20), (.20, .145))): add((x + nn[0] * (q + hh / 2), arch(x) + nn[1] * (q + hh / 2)), wd * (1 + .06 * k), hh, face - .012 * k, T_)
    for s in (-1, 1): add((s * (W + .17), HT - RISE + .16), .33, .30, face - .02, None)
    P(S, 'brick', join(out)); q = W + a + .02; low = lambda x0, x1, y0, y1: quad((x0, y0, -.004), (x1, y0, -.004), (x1, y1, -.004), (x0, y1, -.004), lit=False).grime(.7).glow(.12)
    P(S, 'brick', low(-q, -W - .10, -HT - .04, HT + .47), low(W + .10, q, -HT - .04, HT + .47), low(-W - .10, W + .10, HT + .10, HT + .47))      # dark bricks behind the joints, so that no light leaks
    # reveal: the inside of the wall, half a metre of glowing brick
    zz = np.linspace(.055, -.48, 5); side = [(-W, y) for y in np.linspace(-HT - .05, HT - RISE, 9)] + [(x, arch(x)) for x in np.linspace(-W, W, 15)[1:-1]] + [(W, y) for y in np.linspace(HT - RISE, -HT - .05, 9)]
    q = sheet([[(x, y, z) for x, y in side] for z in zz], lit=True); q = q if (q.n[:, 0] * np.sign(q.p[:, 0]))[:4].mean() < 0 else q.flip(); q = warp(q, .018, 2.8, 3); q.c[:, 2] = np.clip(.14 - .62 * q.p[:, 2] + .24 * np.exp(-(q.p[:, 1] + HT) / .30) + .13 * noise(q.p, 3, 2), .04, .66); P(S, 'brick', lay(q), density=1.5); S.rear = q.p.reshape(5, -1, 3)[-1]      # its last points: the wall inside starts there
    # sill: thick cast plate with a crust of slag, drops over its edge
    P(S, 'steel', dirt(warp(box(2 * W + .30, .15, .52, .025, (0, -HT - .100, .17)), .006, 2, 2, lambda p: np.tile([0, 1., 0], (len(p), 1)))), density=1.5); P(S, 'steel', dirt(join([box(.06, .24, .26, .01, (x, -HT - .285, .14), lit=False) for x in (-1.2, -.6, 0, .6, 1.2)])))
    gx, gz = np.linspace(-W + .01, W - .01, 30), np.linspace(-.62, .435, 12); X, Z = np.meshgrid(gx, gz); q = np.stack([X.ravel(), np.zeros(X.size), Z.ravel()], 1); e = noise(q + 4, 3.1, 4).reshape(X.shape); f = np.clip((Z + .62) / .2, 0, 1) * np.clip((.45 - Z) / .16, 0, 1); door = 1 - np.exp(-((Z - .24) / .17) ** 4)                    # flat where the door comes down
    q[:, 1] = -HT - .022 + (f * (.012 + door * (.045 + .055 * e)) + .03 * door * np.exp(-((np.abs(X) - W) / .12) ** 2) - .06 * (1 - f)).ravel(); q[:, 1] = np.where((Z.ravel() > .0) & (Z.ravel() < .43), np.minimum(q[:, 1], D['door']['low'] - .022), q[:, 1])
    m = sheet(q.reshape(12, 30, 3)); m = m if m.n[:, 1].mean() > 0 else m.flip(); m.c[:, 2] = np.clip(.78 - .80 * (Z + .1) + .25 * e, .10, 1.0).ravel(); P(S, 'molten', m)
    dr = []
    for i in range(16): x = g.uniform(-W - .05, W + .05); c = math.exp(-(x / .55) ** 2); dr.append(drip((x, -HT - .045 + g.uniform(-.03, .01), .428 + g.uniform(-.012, .012)), g.uniform(.05, .20) + .34 * c * g.random(), g.uniform(.013, .030), g.uniform(.0, .55) * (.35 + c), 5))
    P(S, 'concrete', join([d for d in dr if d.c[0, 2] < .28]).grime(.4)); P(S, 'molten', join([d for d in dr if d.c[0, 2] >= .28]))


CH = 1.72; ZB = -2.44; SPRING = .34                                             # half width of the chamber, its deepest place, drop of the vault at the sides
back = lambda x: np.maximum(ZB, (-11.77 - AT[2] + math.sin(math.radians(F['yaw'])) * np.asarray(x, float)) / math.cos(math.radians(F['yaw'])))      # the back wall: it stays in front of the walkway of the hall (z -11.84)
crown = lambda z: 1.30 - .95 * np.clip((-.46 - z) / 1.98, 0, 1) ** 1.25


def chamber(S):
    """Vault, walls and back wall of brick in full heat, burner ports, the bath of steel with floating slag."""
    g = K.rng
    def hot(m, b=0.):                                                           # the heart of the fire: low, in the middle, at the back. The fight looks over the heads of the crowd at the upper half of the back wall, so that half is hot too. Toward the opening the bricks are only dark red, there the light of the fire shows their relief
        p = m.p; d = np.sqrt(((p[:, 0] + .12) / 1.35) ** 2 + ((p[:, 1] + .30) / 1.15) ** 2 + ((p[:, 2] - ZB) / 1.10) ** 2); m.c[:, 2] = np.clip(.30 + b + .54 * np.exp(-(d / 1.10) ** 2) + .10 * noise(p, 2.0, 3) + .07 * noise(p, 6., 2), .14, 1.0); return m
    deep = lambda x, t: -.46 + t * (back(x) + .46)                              # t: 0 at the front wall, 1 at the back wall
    X, Z = np.meshgrid(np.linspace(-1, 1, 19), np.linspace(0, 1, 12)); Z = deep(X * CH, Z); m = sheet(np.stack([X * CH, crown(Z) - SPRING * X ** 2, Z], -1), lit=True); m = m if m.n[:, 1].mean() < 0 else m.flip(); P(S, 'brick', hot(warp(m, .03, 2.4, 3)), density=1.3)
    for s in (-1, 1): V, Z = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 13)); Z = deep(s * CH, Z); top = crown(Z) - SPRING + .05; m = sheet(np.stack([s * (CH - .34 * (1 - V) ** 3), -1.12 + V * (top + 1.12), Z], -1), lit=True); m = m if (m.n[:, 0] * s).mean() < 0 else m.flip(); P(S, 'brick', hot(lay(warp(m, .03, 2.6, 3))), density=1.2)
    Q, V = np.meshgrid(np.linspace(-1, 1, 21), np.linspace(0, 1, 8)); zb = back(Q * (CH + .06)); top = crown(zb) - SPRING * Q ** 2 + .09; m = sheet(np.stack([Q * (CH + .06), -1.12 + V * (top + 1.12), zb], -1), lit=True); m = m if m.n[:, 2].mean() > 0 else m.flip(); P(S, 'brick', hot(warp(m, .025, 2.6, 3)), density=1.2)
    # the front wall from inside: from the last points of the reveal out to the side walls and the vault, so that no slot stays open
    a = S.rear; o = a * [(CH + .04) / W, 1, 1]; o[:, 1] = np.where(np.abs(a[:, 0]) > W - .03, np.interp(a[:, 1], (-HT - .05, HT - RISE), (-1.16, crown(-.46) - SPRING + .04)), crown(-.46) - SPRING * (o[:, 0] / CH) ** 2 + .04); o[:, 2] = -.475
    m = sheet([a * (1 - t) + o * t for t in (0, .45, 1)]); m = m if m.n[:, 2].mean() < 0 else m.flip(); m.uv = m.p[:, :2] * [-1, 1]; P(S, 'brick', hot(m, .13))
    for x, y, r in ((-.98, -.06, .115), (-.02, .16, .115), (.96, -.04, .115)):                         # burner ports high in the back wall: a ring that the gas keeps darker than the wall around it, in it a funnel with a white heart
        o = (x, y, back(x) + .02); t = rot(y=-F['yaw'] if x < .1 else 0) @ rot(x=90); ring = lathe([(r * 1.66, -.02), (r * 1.62, .085), (r * 1.50, .115), (r * 1.12, .12), (r, .105)], 26, o, t, smooth=50)
        cup = lathe([(r, .105), (r * .80, .055), (r * .52, .030), (0, .022)], 26, o, t, smooth=60); cup.c[:, 2] = np.clip(1.14 - .62 * np.linalg.norm(cup.p - np.array(o), axis=1) / r, .34, 1); P(S, 'brick', ring.glow(.27).grime(.55)); P(S, 'brick', cup.grime(.2))
    X, Z = np.meshgrid(np.linspace(-CH + .02, CH - .02, 27), np.linspace(0, 1, 19)); Z = deep(X, Z); q = np.stack([X.ravel(), np.zeros(X.size), Z.ravel()], 1); e = noise(q + 2, 1.5, 4).reshape(X.shape); v = noise(q + 8, 4.0, 2).reshape(X.shape); isl = np.clip((e - .12) / .22, 0, 1); m = sheet(np.stack([X, -HT - .060 + .035 * isl + .012 * v * isl, Z], -1)); m = m if m.n[:, 1].mean() > 0 else m.flip(); heart = np.exp(-(X / 1.05) ** 2 - ((Z + 1.75) / .85) ** 2); m.c[:, 2] = np.clip(.66 + .34 * heart - .42 * isl * (1 - .35 * heart) + .07 * v, .22, 1.0).ravel(); P(S, 'molten', m)
    P(S, 'brick', join([drip((x, crown(z) - SPRING * (x / CH) ** 2 + .02, z), g.uniform(.06, .24), g.uniform(.014, .028), .5, 5) for x, z in ((g.uniform(-1.3, 1.3), g.uniform(-1.35, -.55)) for _ in range(9))]))
    # banks of slag at both sides, their outer half pressed steeply against the wall, and scrap that is not molten yet: dark shapes in front of the white heart
    for s, rx, h, q in ((-1, .74, .44, -1.30), (1, .62, .36, -1.45)):
        m = heap((s * 1.36, -HT - .09, q), rx, h, .62, 3 + s, 18, 6, .34, .05); o = m.p[:, 0] * s > 1.36; m.p[o, 0] = s * 1.36 + (m.p[o, 0] - s * 1.36) * .16 / rx; m.n[o, 0] *= rx / .16; m.n /= np.linalg.norm(m.n, axis=1, keepdims=True) + 1e-12; m.c[:, 2] = np.clip(.54 + .30 * noise(m.p, 3.2, 2) + .26 * np.clip(-(m.p[:, 1] + HT - .02) * 6, 0, 1), .40, .95); P(S, 'molten', m)
    warm = lambda m: (m.c.__setitem__((slice(None), 2), np.clip(.72 - .55 * (m.p[:, 1] + 1.0) / .5 + .12 * noise(m.p, 5., 2), .56, .95)), m)[1]
    rim = [(q, r) for i in range(7) for q, r in ((i * 28 - 8, .375), (i * 28 - 5, .45), (i * 28 + 5, .45), (i * 28 + 8, .375))]; pts = [(r * math.cos(math.radians(q)), r * math.sin(math.radians(q))) for q, r in rim] + [(.27 * math.cos(q), .27 * math.sin(q)) for q in np.linspace(math.pi, 0, 7)]
    P(S, 'black', warm(extrude(pts, .11, 0, (0, 0, 0), smooth=20, lit=False).move((-.36, -1.12, -1.52), rot(y=24) @ rot(x=-16))))                        # half of a broken gear wheel
    for a, b, w in (((.34, -1.17, -1.12), (.88, -.77, -1.74), .066), ((-1.02, -1.16, -.96), (-.86, -.86, -1.22), .078)): a, b = np.array(a), np.array(b); P(S, 'black', warm(cyl(w, np.linalg.norm(b - a), 9, .012, (0, 0, 0), lit=False).move((a + b) / 2, aim(b - a))))


def links(xs, y0, y1, z):
    """Chain links from the top down, all chains link by link, so that the browser can cut them to length."""
    wire, w = D['chain']['wire'], D['chain']['half'] - D['chain']['wire']; n = int(round((y1 - y0) / PITCH)); h = PITCH / 2 + wire * .95 - w; ring = [(math.cos(t) * w, math.sin(t) * w + (h if math.sin(t) > 0 else -h), 0) for t in np.radians([10, 55, 125, 170, 190, 235, 305, 350])]; ring.append(ring[0]); one = tube(ring, wire, 5)
    m = join([one.move((x, y1 - (i + .5) * PITCH, z), rot(y=45 + 90 * (i % 2))) for i in range(n) for x in xs]); m.c[:, 1] = .5; return m.grime(.22)


def wheel(x):
    """Chain wheel with pockets, on the shaft along x."""
    d = D['wheel']['tip'] - WHEEL; r = lambda t: WHEEL + d * (.5 + .5 * math.cos(9 * t)) ** .6; pts = [(r(t) * math.cos(t), r(t) * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 37)[:-1]]
    return [m.move((x, 0, 0), rot(y=90)) for m in [extrude(pts, .016, .004, (0, 0, s * .048), lit=False, smooth=40) for s in (-1, 1)] + [lathe([(WHEEL - .042, -.042), (WHEEL - .042, .042)], 24, turn=rot(x=90)), lathe([(.045, -.09), (.085, -.09), (.09, -.08), (.09, .08), (.085, .09), (.045, .09)], 18, turn=rot(x=90)), bolts([(.13 * math.cos(t), .13 * math.sin(t), .056) for t in np.arange(6) * math.pi / 3], (0, 0, 1), .016, .014)]]


def door(S):
    n = S.node('furnace_door', AT, YAW); A = lambda mat, *p: S.add(mat, *p, node=n); g = K.rng; q = D['door']; w, y0, y1, zs = q['half'], q['low'], q['high'], q['back']; cy, h = (y0 + y1) / 2, y1 - y0
    def low(m, k=.36):                                                          # dull red along the lower rim, soot in patches
        d = m.p[:, 1] - y0; m.c[:, 2] = np.maximum(m.c[:, 2], np.clip(k * np.exp(-d / .15) * (1 + .5 * noise(m.p, 4, 2)) + .10 * np.exp(-(w - np.abs(m.p[:, 0])) / .05) * np.exp(-d / .9), 0, .55)); m.c[:, 0] = np.clip(m.c[:, 0] + .22 + .34 * noise(m.p, 2.2, 3) + .25 * np.exp(-d / .5), 0, 1); return m
    def bar(sx, sy, sz, b, at):                                                 # a long bar in pieces, so that the heat ends where it should
        k = max(1, int(round(max(sx, sy) / .42))); wide = sx > sy; return join([box(sx / (k if wide else 1) - .004 * (k > 1), sy / (1 if wide else k) - .004 * (k > 1), sz, b, (at[0] + ((i + .5) / k - .5) * sx * wide, at[1] + ((i + .5) / k - .5) * sy * (not wide), at[2]), skip='z', lit=False) for i in range(k)]).tint()
    b = join([box(2 * w / 6 - .035 * (i in (0, 5)) - .012, h / 6 - .012, q['lining'] - .006, .012, ((i - 2.5) * 2 * w / 6, y0 + (j + .5) * h / 6, zs - q['lining'] / 2 + g.uniform(-.003, .003)), skip='Z', lit=False) for i in range(6) for j in range(6)]); b.c[:, 2] = np.clip(.14 + .42 * np.exp(-(b.p[:, 1] - y0) / .28) + .12 * noise(b.p, 3, 2), .04, .62); A('brick', b)
    A('steel', low(slab(-w, w, y0, y1, zs + .035, .035, 12, 12, amp=.006)))
    # cast frame and ribs, each with its own depth
    fr = [bar(.15, h, .13, .016, (s * (w - .075), cy, zs + .10)) for s in (-1, 1)] + [bar(2 * w - .31, .15, .125, .016, (0, y, zs + .098)) for y in (y0 + .075, y1 - .075)]
    fr += [box(.075, h - .31, .095, .014, (x, cy, zs + .082), skip='zyY', lit=False) for x in (-.40, .40)] + [box(2 * w - .31, .075, .10, .014, (0, y, zs + .084), skip='zxX', lit=False) for y in (cy - .37, cy + .37)]
    fr += [extrude([(0, 0), (.20, 0), (0, .20)], .05, .008, (sx * (w - .152), y0 + .152 if sy > 0 else y1 - .152, zs + .062), rot(z=0 if (sx < 0 and sy > 0) else 90 if (sx > 0 and sy > 0) else 180 if (sx > 0) else 270), lit=False) for sx in (-1, 1) for sy in (-1, 1)]
    A('steel', *[low(m) for m in fr]); pts = [(s * (w - q_), y, zs + .165) for s in (-1, 1) for q_ in (.045, .11) for y in np.arange(y0 + .08, y1, .18)] + [(x, y, zs + .1605) for y in (y0 + .075, y1 - .075) for x in np.arange(-.95, 1.0, .19)]; A('steel', low(rivets(pts, (0, 0, 1), .023, 6)))
    A('steel', low(bolts([(x, y, zs + .038) for x in (-.98, -.50, -.30, .30, .50, .98) for y in (cy - .55, cy - .16, cy + .16, cy + .55)], (0, 0, 1), .020, .020)), low(mark('F 2', .20, (-.72, cy + .02, zs + .040), None, .010, .15, .002)), low(mark('1540', .07, (.72, cy + .60, zs + .038), None, .014, .15)))
    # peep hole with its cover, handles
    A('steel', lathe([(.052, -.02), (.052, .055), (.075, .07), (.15, .07), (.165, .055), (.165, .0)], 24, (0, cy, zs + .06), rot(x=90)).grime(.3), bolts([(.12 * math.cos(t), cy + .12 * math.sin(t), zs + .13) for t in np.arange(8) * math.pi / 4], (0, 0, 1), .013, .012)); A('molten', cyl(.052, .01, 16, .001, (0, cy, zs + .060), rot(x=90)).glow(.66).wet(1))
    A('steel', join([extrude(rounded(.075, .075, .07, 4), .016, .004, (.115, cy + .165, zs + .152), rot(z=-35)), box(.03, .16, .014, .003, (.075, cy + .11, zs + .151), rot(z=-35), lit=False), cyl(.018, .04, 10, .003, (.0, cy + .145, zs + .150), rot(x=90))]).grime(.3))
    for s in (-1, 1): A('steel', tube([(s * .60, cy - .62, zs + .03), (s * .60, cy - .62, zs + .165), (s * .84, cy - .62, zs + .165), (s * .84, cy - .62, zs + .03)], .016, 8, round_=.05).grime(.2))
    # water pipe along the upper edge with hoses, shoes that run in the guides, chain lugs
    A('steel', tube([(-w + .05, y1 + .055, zs + .07), (w - .05, y1 + .055, zs + .07)], .034, 10).grime(.35), *[cyl(.055, .03, 12, .004, (x, y1 + .055, zs + .07), rot(z=90)).grime(.3) for x in (-.55, .15, .55)]); A('black', *[tube([(s * (w - .08), y1 + .055, zs + .07), (s * (w - .16), y1 + .15, zs + .10), (s * (w - .28), y1 + .02, zs + .19), (s * (w - .24), y1 - .28, zs + .145), (s * (w - .26), y1 - .38, zs + .09)], .021, 8, round_=.09) for s in (-1, 1)])
    for s in (-1, 1):
        for y in (y0 + .30, y1 - .28): A('steel', box(.15, .16, .07, .012, (s * (w + .065), y, zs + .06), lit=False).grime(.35), box(.05, .22, .11, .012, (s * q['shoe'], y, zs + .055), lit=False).grime(.3), bolts([(s * (w + .02 + k * .08), y, zs + .095) for k in (0, 1)], (0, 0, 1), .017, .015))
        A('steel', *[extrude([(-.10, 0), (.10, 0), (.055, .20), (0, .235), (-.055, .20)], .022, .005, (s * CX, y1 - .02, ZD + q_), lit=False).grime(.2) for q_ in (-.055, .055)], cyl(.018, .17, 12, .004, (s * CX, q['pin'], ZD), rot(x=90)), box(.24, .05, .17, .010, (s * CX, y1 + .005, zs + .055), lit=False))
    # burnt lower edge
    A('molten', *[lump((g.uniform(-1.1, 1.1), y0 + .035, zs + g.uniform(.15, .16)), np.array([1.5, .55, .5]) * g.uniform(.025, .045), i, 7, 4).glow(g.uniform(.25, .5)) for i in range(9)])


def lift(S):
    """Guides, shaft with chain wheels, chains, counterweight, winch."""
    g = K.rng; G = D['guide']; y1 = SHAFT - .42; y0 = -HT + .02; m = (y0 + y1) / 2; h = y1 - y0
    for s in (-1, 1):                                                          # a channel for the shoes: web beside them, lips before and behind
        P(S, 'steel', dirt(join([box(G['wall'], h, G['webDeep'], .004, (s * (G['web'] + G['wall'] / 2), m, .275), lit=True), box(.075, h, .018, .004, (s * (G['lip'] + .010), m, G['lipZ'] + .009))]), .6)); P(S, 'steel', *[box(.05, .10, .16, .006, (s * (G['web'] + .045), y, .235), lit=False).grime(.35) for y in (-.6, .6, 1.8, 2.8)])
    sh = S.node('furnace_shaft', AT + YAW @ np.array([0, SHAFT, SZ]), YAW); S.add('steel', cyl(D['shaft']['r'], 4.5, 14, .006, (.58, 0, 0), rot(z=90)).grime(.2), node=sh)
    for x in (-CX, CX, WX): S.add('steel', *[q.grime(.3) for q in wheel(x)], node=sh)
    S.add('steel', extrude([((.30 + .022 * (k % 2)) * math.cos(t), (.30 + .022 * (k % 2)) * math.sin(t)) for k, t in enumerate(np.linspace(0, 2 * math.pi, 57)[:-1])], .055, .004, (2.62, 0, 0), rot(y=90), lit=False).grime(.35), node=sh)
    for x in (-1.60, .0, 1.60, 2.40, 2.78):                                    # bearings on brackets under the cross beam: a split housing, open around the shaft
        r = D['shaft']['r'] + .007; ring = [(math.cos(t), math.sin(t)) for t in np.linspace(0, 2 * math.pi, 13)[:-1]]; P(S, 'steel', dirt(extrude([(a * .095, b * .095) for a, b in ring], .12, .010, (x, SHAFT, SZ), rot(y=90), hole=[(a * r, b * r) for a, b in ring], lit=False), .2), dirt(box(.13, .05, .52, .008, (x, SHAFT + .122, .28), lit=False), .2), bolts([(x, SHAFT + .145, SZ + q) for q in (-.075, .075)], (0, 1, 0), .02, .03))
    for x in (-CX, CX, WX):                                                    # sheet guards over the wheels, a rolled rim at both sides
        an = np.radians(np.linspace(-10, 190, 14)); R_ = D['wheel']['guard']; arc = lambda q, r: [(x + q, SHAFT + r * math.sin(t), SZ + r * math.cos(t)) for t in an]; q = sheet([arc(-.085, R_), arc(.085, R_)]); P(S, 'yellow', (q if q.n[:, 1].mean() > 0 else q.flip()).grime(.45), *[tube(arc(s * .085, R_ - .005), .010, 5).grime(.4) for s in (-1, 1)])
        for s in (-1, 1): q = sheet([arc(s * .083, R_), arc(s * .083, .245)]); P(S, 'yellow', (q if (q.n[:, 0] * s).mean() > 0 else q.flip()).grime(.45))
    c = S.node('furnace_chain', AT, YAW); S.add('steel', links((-CX, CX), D['chain']['doorEnd'], D['chain']['top'], ZD), node=c); c = S.node('furnace_chain_b', AT, YAW); S.add('steel', links((WX,), D['chain']['weightEnd'], D['chain']['top'], ZW), node=c)
    # weight: cast slabs on a rod, in its own guides. Closed door = weight high
    q = D['weight']; hx, hz = q['half']; n = S.node('furnace_weight', AT + YAW @ np.array([WX, q['y'], q['z']]), YAW)
    for i in range(6): dx, dz, t = g.uniform(-.006, .006), g.uniform(-.004, .004), rot(y=g.uniform(-.6, .6)); S.add('steel', box(2 * hx - .016, .135, 2 * hz - .014, .014, (dx, -.10 - i * .142, dz), t, lit=False).grime(.4), mark('250', .062, (dx, -.10 - i * .142, dz + hz - .007), t, .005, .16).grime(.15), node=n)
    S.add('steel', cyl(.022, 1.0, 10, .004, (0, -.46, 0)), *[cyl(.05, .04, 6, .006, (0, y, 0)) for y in (.0, -.90)], tube([(-.05, .10, 0), (-.05, .24, 0), (.05, .24, 0), (.05, .10, 0), (-.05, .10, 0)], .016, 6, round_=.05), box(.16, .045, .10, .008, (0, .10, 0), lit=False), node=n)
    for s in (-1, 1): P(S, 'steel', dirt(join([box(.060, 4.35, .016, .003, (WX + s * q['guide'], SHAFT - 2.52, ZW + .135), lit=False), box(.016, 4.35, .20, .003, (WX + s * (q['guide'] + .024), SHAFT - 2.52, ZW + .02), lit=False)]), .2)); P(S, 'steel', *[box(.04, .07, ZW - .30, .004, (WX + s * (q['guide'] + .045), y, (ZW + .28) / 2 - .02), lit=False).grime(.4) for y in (-.85, .75, 2.2)])
    # winch: motor, gear box and pinion below the big wheel
    y = SHAFT - .64; P(S, 'green', box(.30, .34, .34, .03, (2.62, y, SZ), lit=False).grime(.35), box(.34, .04, .38, .008, (2.62, y, SZ), lit=False).grime(.35)); P(S, 'steel', cyl(.12, .30, 16, .02, (2.62, y + .02, SZ + .32), rot(x=90)).grime(.35), *[box(.012, .27, .26, 0, (2.62, y + .02, SZ + .32), rot(z=a), lit=False).grime(.35) for a in range(0, 180, 30)], cyl(.075, .08, 12, .006, (2.62, SHAFT - .404, SZ), rot(z=90)), box(.42, .05, .70, .01, (2.62, y - .195, SZ - .04), lit=False).grime(.4))


def valve(at, d, r=.05, wheel_=.09):
    """A gate valve in a pipe with its hand wheel. d: way the wheel looks."""
    T = aim(d); w = [(wheel_ * math.cos(t), .20, wheel_ * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 15)]
    return {'steel': lathe([(0, -r * 1.5), (r * 1.35, -r * 1.3), (r * 1.5, 0), (r * 1.2, r * 1.2), (r * .8, r * 1.5), (r * .8, .12), (r * .5, .13), (r * .25, .135), (r * .25, .205), (0, .21)], 12, smooth=40).move(at, T), 'yellow': join([tube(w, .010, 6)] + [tube([(0, .20, 0), (wheel_ * math.cos(t), .20, wheel_ * math.sin(t))], .007, 5) for t in np.arange(4) * math.pi / 2 + .4]).move(at, T)}


def gauge(at, r=.075):
    return {'steel': lathe([(r * .9, 0), (r, .01), (r, .05), (r * .86, .058), (r * .84, .046)], 18, at, rot(x=90)), 'lamp': lathe([(r * .85, .044), (0, .044)], 16, at, rot(x=90)).glow(.045), 'black': box(.007, r * .95, .002, 0, (at[0] + r * .15, at[1] + r * .18, at[2] + .049), rot(z=-40), lit=False)}


def pipes(S):
    """Gas and water at the front, the platform with its steps."""
    nut = lambda r, a: K.bolt(r * .16, r * .14, (math.cos(a * 1.571 + .78) * r * 1.32, r * .35, math.sin(a * 1.571 + .78) * r * 1.32))
    def Q(mat, *pts, r=.05, joints=(), n=9): q = [np.array(p, float) for p in pts]; P(S, mat, tube(q, r, n, round_=r * 2.4, seg=3).grime(.3), *[join([cyl(r * 1.6, r * .7, 11, .004)] + [nut(r, a) for a in range(4)]).move(q[k] + (q[k + 1] - q[k]) * t, aim(q[k + 1] - q[k])).grime(.3) for k, t in joints])
    V = lambda d: [P(S, k, m.grime(.25)) for k, m in d.items()]
    Q('yellow', (2.52, TOP + .02, .12), (2.52, .30, .12), (1.86, .30, .12), (1.86, .30, -.05), r=.062, joints=((0, .15), (0, .45), (0, .78), (1, .3))); V(valve((2.52, 1.28, .12), (0, 0, 1), .062, .11)); V(valve((2.12, .30, .12), (0, 0, 1), .062, .10))
    for y in (-1.42, -1.56): Q('steel', (3.1, y, .12), (1.80, y, .12), r=.045, joints=((0, .30),)); Q('steel', (1.40, y, .12), (-1.40, y, .12), r=.045, joints=((0, .30 if y > -1.5 else .7),))
    for x in (-1.30, -.9, .9, 1.30): Q('steel', (x, -1.42, .12), (x, -1.19, .12), r=.026)
    Q('green', (2.50, GND + .1, .275), (2.50, -.62, .275), (2.02, -.62, .275), (2.02, -.62, .0), r=.075, joints=((0, .3), (0, .85), (2, .4))); V(valve((2.50, -1.10, .275), (0, .0, 1), .075, .12))
    P(S, 'steel', box(.62, .42, .03, .006, (2.22, -.12, .12)).grime(.3), box(.05, .05, .14, .004, (2.0, -.12, .05), lit=False)); [P(S, k, m) for x, r in ((2.05, .085), (2.25, .085), (2.42, .06)) for k, m in gauge((x, -.06, .1355), r).items()]
    P(S, 'steel', *[tube([(x, -.15, .145), (x, -.30, .15), (x - .06, -.42, .15), (x - .06, -.56, .40)], .008, 5, round_=.04) for x in (2.05, 2.25, 2.42)])
    for x, y in ((1.96, .98), (-1.50, -1.25)): P(S, 'steel', lathe([(.036, .0), (.036, .05), (.05, .06), (.095, .06), (.105, .05), (.105, 0)], 18, (x, y, .004), rot(x=90)).grime(.4)); P(S, 'molten', cyl(.037, .01, 12, .001, (x, y, .02), rot(x=90)).glow(.62).wet(1))   # peep holes
    # platform in front of the sill, steps at its right end. The finisher stands on it: its top is DECK in src/cinema/furnace.js, .35 over the fighting floor
    y = -HT - .36; x0, x1, z0, z1 = -1.16, 2.35, .46, 1.46; P(S, 'tread', box(x1 - x0, .026, z1 - z0, .004, ((x0 + x1) / 2, y, (z0 + z1) / 2)).tint(.2).grime(.62), density=1.4); P(S, 'steel', box(x1 - x0, .14, .012, .003, ((x0 + x1) / 2, y - .075, z1 + .006)).grime(.45), bolts([(x, y - .075, z1 + .012) for x in np.arange(x0 + .12, x1, .54)], (0, 0, 1), .016, .012))
    P(S, 'steel', *[beam((x0, y - .125, q), (x1, y - .125, q), .10, .20, .012).grime(.35) for q in (z0 + .06, z1 - .07)], *[beam((x, GND, q), (x, y - .23, q), .10, .10, .010, up=(0, 0, 1), lit=False).grime(.4) for x in (x0 + .1, .6, x1 - .1) for q in (z0 + .06, z1 - .07)])
    n = 4; dy = (y - GND) / n; P(S, 'tread', *[box(.27, .02, .92, .003, (x1 + .14 + (i - 1) * .25, y - i * dy, (z0 + z1) / 2), lit=False).grime(.3) for i in range(1, n)])
    P(S, 'steel', *[box(math.hypot(n * .25, n * dy), .17, .02, .004, (x1 + n * .125, y - n * dy / 2 - .02, (z0 + z1) / 2 + s * .475), rot(z=-math.degrees(math.atan2(dy, .25))), lit=False).grime(.4) for s in (-1, 1)])
    with K.own(31): q = K.rng; P(S, 'concrete', *[lump((q.normal(-.1, .55), y + .014, .50 + abs(q.normal(0, .16))), np.array([1.2, .6, 1]) * q.uniform(.006, .017), i + 40, 5, 3, .5).grime(.5) for i in range(24)])      # crumbs of slag that fell over the sill
    P(S, 'yellow', K.rail((.95, y + .013, z1 - .03), (x1, y + .013, z1 - .03), .98, .8).grime(.35)); g = K.rng
    P(S, 'concrete', *[lump((g.uniform(-1.0, 1.4), y + .016, .72 + .6 * g.uniform(.55, 1.2)), np.array([1.2, .62, 1]) * (g.uniform(.02, .06) * .45 + .004), i + 3, 7, 4, .55).grime(.5) for i in range(10)], heap((-2.15, GND, .75), 1.1, .22, .6, 3, 14, 5).grime(.45)); P(S, 'black', cables([(2.7, SHAFT - .9, .2), (2.97, 1.6, .26), (2.97, -.6, .26), (3.1, GND + .05, .4), (3.8, GND + .03, .9)], 4, .014, .03))


def build(S):
    front(S); bricks(S); chamber(S); door(S); lift(S); pipes(S)
