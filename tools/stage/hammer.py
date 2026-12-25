"""The steam drop hammer on the right: two cast columns, crosshead with cylinder, guides, anvil with a glowing billet.
The ram is its own node, hammer_ram: zero at its lowest position (the die touches the billet), it moves along y only. Dimensions: src/stage/hammer.json."""
import json, math, os
import numpy as np
import kit as K
from kit import aim, box, cyl, extrude, join, lathe, rot, tube
from gears import dirt, lump, marks, nuts, rivets, soil

H = K.LAYOUT['hammer']; AT, TURN = np.array(H['at'], float), rot(y=H['yaw']); DROP = H['drop']; DIM = json.load(open(os.path.join(K.ROOT, 'src', 'stage', 'hammer.json')))
rng = np.random.default_rng(33)
DIE, GAP, HEAD, TOP, GUIDE, RAM = (DIM[k] for k in ('die', 'billet', 'head', 'top', 'guide', 'ram'))
LOW = DIE + GAP                                                      # the striking face of the ram at rest
TONE = .6                                                            # brightness of the painted castings


def build(S):
    def put(material, *parts, density=1.0): S.add(material, *[p.move(AT, TURN) for p in parts], density=density)
    base(put); columns(put); lubricator(put); anvil(S, put); head(put); steam(put); controls(put); ram(S)


def base(put):
    put('concrete', box(3.5, .16, 2.3, .03, (0, .08, 0)), dirt(-1.75, 1.75, -1.15, 1.15, 0, .07, .2, .4), dirt(-1.55, 1.55, .95, 1.0, .16, .05, .10, .4)); put('steel', box(3.1, .10, 1.9, .015, (0, .21, 0)).tint(.2).grime(.4)); put('rust', nuts([(x, .26, z) for x in (-1.45, -1.05, 1.05, 1.45) for z in (.82,)], (0, 1, 0), .05).grime(.1))


def frame_ring(outer, inner, z, d, bevel=.016): return extrude(outer, d, bevel, (0, 0, z), hole=inner, back=False)


RIBS = (1.50, 2.48, 3.42, 4.36)                                       # heights of the ribs across the columns


def side(y): return np.interp(y, [.42, .81, 1.55, 2.6, HEAD], [1.52, 1.36, 1.24, 1.18, 1.15])          # half width of the hammer at a height


def columns(put):
    """Each column: two castings on a bolted flange, a deep raised border on the front, a cast lattice with a tie rod in the hollow, ribs on the outside, the guide with its wedges."""
    for s in (-1, 1):
        flip = (lambda q: [(-x, y) for x, y in q][::-1]) if s < 0 else (lambda q: q); y0, y1 = .26, HEAD - .004
        out = [(.60, y0), (1.52, y0), (1.52, y0 + .16), (1.36, y0 + .55), (1.24, 1.55), (1.18, 2.6), (1.15, y1), (.60, y1)]
        put('paint', soil(extrude(flip(out), .56, .02, (0, 0, -.06)).tint(TONE).grime(.18), .26, .5))
        hole = [(.72, y0 + .20), (1.34, y0 + .20), (1.33, y0 + .26), (1.22, y0 + .62), (1.12, 1.57), (1.07, 2.6), (1.04, y1 - .14), (.72, y1 - .14)]; over = [(x + (.003 if x > 1 else -.003), y) for x, y in out]
        put('paint', soil(frame_ring(flip(over), flip(hole), .312, .22).tint(TONE + .2).grime(.06), .26, .5), density=1.2); inner = lambda y: np.interp(y, [1.12, 1.57, 2.6, y1], [1.21, 1.12, 1.07, 1.04])
        for i, y in enumerate(RIBS):                                  # ribs across with a boss for the tie rod, and their ends outside
            w = inner(y) - .70; h = .07 if i == 0 else .06; put('paint', box(w, h, .195, .014, (s * (.71 + w / 2), y, .30), skip='z').tint(TONE + .2).grime(.12), cyl(.095, h + .05, 14, .012, (s * .90, y, .33), lit=True).tint(TONE + .3))
            if i != 1: put('paint', box(.11, .055, .70, .014, (s * (side(y) + .015), y, .03), skip='z', lit=False).tint(TONE + .2).grime(.1))
        # the lattice at the back of the hollow
        ends = (.50, *RIBS, y1 - .16)
        for i in range(5):
            a, b = ends[i] + .04, ends[i + 1] - .04; x0, x1 = .73, inner((a + b) / 2) - .01
            for k in (1, -1): v = np.array((s * (x1 - x0) * k, b - a, 0)); put('paint', box(.055, np.linalg.norm(v) * .97, .06, .010, (s * (x0 + x1) / 2, (a + b) / 2, .240 + .004 * k), aim(v, (0, 0, 1)), skip='zyY', lit=False).tint(TONE + .1).grime(.2))
        # flange where the two castings meet, with its row of bolts
        y = RIBS[1]; w = side(y) + .075 - .57
        for k in (1, -1): put('paint', box(w, .052, .86, .012, (s * (.57 + w / 2), y + k * .0275, .03)).tint(TONE + .3).grime(.08))
        put('steel', nuts([(s * x, y + .0535, .428) for x in (.64, .79, 1.01, side(y) + .02)] + [(s * (side(y) + .035), y + .0535, z) for z in (.22, -.02, -.26)], (0, 1, 0), .027, True, False))
        put('steel', lathe([(.052, .30), (.052, y1 - .10)], 14, (s * .90, 0, .33)).tint(.75).grime(.1).wet(.4)); put('rust', nuts([(s * .90, 1.56, .33)], (0, 1, 0), .085, True, False))
        for z in (.36, 0, -.30): put('paint', extrude(flip([(1.372, .262), (1.53, .262), (1.53, .36), (1.39, 1.05), (1.30, 1.05)]), .05, .008, (0, 0, z - .02)).tint(TONE).grime(.25))
        # guide: bright oily bar on a bolted strip, wedges in front of it
        f, d = GUIDE['face'], GUIDE['deep']; y = (GUIDE['from'] + GUIDE['to']) / 2; h = GUIDE['to'] - GUIDE['from']; put('steel', box(.075, h, d, .008, (s * (f + .0375), y, 0)).tint(.9).wet(.9).grime(.1), density=1.2); put('steel', box(.024, h - .05, .27, .004, (s * .586, y, 0)).tint(.7).grime(.2).wet(.5))
        put('steel', nuts([(s * .66, y, .422) for y in np.arange(1.95, 5.1, .235) if abs(y - RIBS[1]) > .1], (0, 0, 1), .021, False, False)); put('steel', *[box(.044, .16, .03, .004, (s * .572, y, d / 2 + .062)).tint(.8).grime(.2) for y in (2.05, 3.0, 4.1, 5.0)])
        put('rust', rivets([(s * ((side(y) + inner(y)) / 2 + .002), y, .422) for y in np.arange(1.72, 5.1, .235) if abs(y - RIBS[1]) > .1], (0, 0, 1), .021))
        # cast plate with the number of the column
        y = 3.90; put('steel', box(.40, .25, .016, .004, (s * .885, y, .4325), skip='z', lit=False).tint(.75).grime(.08), marks('HM4-%d' % (2 + s), .082).move((s * .885, y, .4395)).tint(1)); put('rust', rivets([(s * .885 + i * .175, y + j * .10, .4405) for i in (1, -1) for j in (1, -1)], (0, 0, 1), .013))


def oily(m, y0, y1, much=.55, wet=.9):
    """Oil that ran down a part: none at the height y1, thick at y0."""
    k = np.clip((y1 - m.p[:, 1]) / (y1 - y0), 0, 1); m.c[:, 0] = np.clip(m.c[:, 0] + much * k, 0, 1); m.c[:, 3] = np.maximum(m.c[:, 3], wet * k); return m


def lubricator(put):
    """Oil box on the right column: pump housing with a crank wheel, glasses, one thin pipe to every place on the guide. A ladder to the cylinder on the left column."""
    x, y, z = .90, 2.93, .4245; put('steel', oily(box(.34, .44, .014, .003, (x, y, z + .007), skip='z').tint(.7).grime(.30), y - .2, y)); put('green', oily(box(.25, .24, .15, .014, (x, y - .05, z + .085)).tint(.7).grime(.16), y - .17, y + .03), box(.27, .03, .17, .006, (x, y + .085, z + .085)).tint(.8).grime(.3), cyl(.032, .04, 10, .005, (x - .06, y + .115, z + .085)).tint(.5))
    put('steel', lathe([(.052, 0), (.052, .018), (.044, .024), (.016, .024), (.016, .06), (0, .062)], 14, (x + .055, y - .07, z + .16), rot(x=90)).tint(.9)); put('steel', *[cyl(.016, .07, 8, .003, (x - .085 + .042 * i, y + .02, z + .172)).tint(1).wet(.6) for i in range(2)])
    for i in range(4): u = x - .10 + .034 * i; put('steel', tube([(u, y + .10, z + .06), (u, 3.24 + .035 * i, z + .03), (.735, 3.26 + .035 * i, z + .022), (.665, 3.40 + .30 * i, z + .018)], .011, 6, round_=.03, seg=2).tint(.8))
    # what makes it a machine: maker's plate, screws, hinge, a crank on the wheel, brass caps on the glasses, drip nozzles
    with K.own(12):
        f = z + .161; screw = lambda px, py, a, r=.0085: K.bolt(r, .005, (px, py, f), aim((0, 0, 1)) @ rot(y=a)); put('rust', *[screw(x + sx * .108, y - .05 + sy * .103, 17 + 31 * sx + 12 * sy) for sx in (1, -1) for sy in (1, -1)], *[screw(x - .052 + sx * .047, y - .130, 40 * sx, .004) for sx in (1, -1)])
        put('steel', box(.108, .040, .004, .001, (x - .052, y - .130, f), skip='z', lit=False).tint(1).grime(.12), marks('No 4', .024, .0025).move((x - .052, y - .130, f + .002)).tint(1), *[cyl(.0065, .046, 8, .001, (x + sx * .085, y + .072, f + .012), rot(z=90)).tint(.6).grime(.3) for sx in (1, -1)])
        c, s = math.cos(.9), math.sin(.9); put('steel', box(.020, .088, .010, .003, (x + .055 + .038 * c, y - .07 + .038 * s, z + .226), rot(z=math.degrees(.9) - 90), lit=False).tint(1).wet(.5), cyl(.010, .044, 10, .003, (x + .055 + .076 * c, y - .07 + .076 * s, z + .250), rot(x=90)).tint(1).wet(.8))
        put('steel', *[cyl(.0195, .010, 10, .002, (x - .085 + .042 * i, y + .02 + d, z + .172)).tint(.9) for i in range(2) for d in (.036, -.036)], *[tube([(x - .085 + .042 * i, y - .018, z + .172), (x - .085 + .042 * i, y - .044, z + .172)], [.007, .0035], 6).tint(.8).wet(.9) for i in range(2)])
    for sx in (-1.93, -1.59): put('paint', K.beam((sx, .02, -.20), (sx, TOP + .85, -.20), .05, .03, .008, bevel=0, lit=False).tint(.8).grime(.1))
    put('steel', *[tube([(-1.92, yy, -.20), (-1.60, yy, -.20)], .014, 6).tint(.8) for yy in np.arange(.40, TOP + .70, .29)]); put('paint', *[box(1.60 - side(yy), .05, .05, .006, (-(1.60 + side(yy)) / 2, yy, -.20), lit=False).tint(.6) for yy in (2.0, 3.7, 5.0)])


def slab(w, h, d, bevel=.02, taper=0, at=(0, 0, 0)):
    """A forged block, wider at the bottom by taper on each side."""
    return extrude([(-w / 2 - taper, 0), (w / 2 + taper, 0), (w / 2 + taper, h * .22), (w / 2, h * .55), (w / 2, h), (-w / 2, h), (-w / 2, h * .55), (-w / 2 - taper, h * .22)], d, bevel, at)


def anvil(S, put):
    put('steel', soil(slab(1.00, 1.16, 1.10, .03, .07, (0, .262, 0)).tint(.6).grime(.15), .26, .45)); put('steel', box(1.06, .10, 1.04, .02, (0, 1.42, 0)).tint(.7).grime(.15), density=1.2); put('steel', marks('5 T', .17).move((0, 1.13, .5495)))
    # die holder with dovetail and key, lower die
    put('steel', extrude([(-.47, 1.467), (.47, 1.467), (.47, 1.60), (.33, 1.64), (-.33, 1.64), (-.47, 1.60)], .86, .012).tint(.7).grime(.15), density=1.5); put('steel', extrude([(-.30, 1.62), (.30, 1.62), (.36, 1.68), (.36, DIE - .02), (.345, DIE), (-.345, DIE), (-.36, DIE - .02), (-.36, 1.68)], .62, .016, smooth=20).tint(.7).grime(.12), density=1.5)
    put('steel', box(.05, .05, 1.06, .006, (.345, 1.645, .02), rot(z=30)).tint(.8).grime(.2), box(.05, .05, .96, .006, (-.345, 1.645, .06), rot(z=-30)).tint(.8).grime(.2)); put('rust', nuts([(x, 1.605, z) for x in (-.415, .415) for z in (-.30, 0, .30)], (0, 1, 0), .022, False))
    put('molten', billet()); put('black', *[scale(i) for i in range(26)]); q = AT + TURN @ np.array((0, DIE + .30, .10)); S.lamp('billet', 'point', q, (1.0, .34, .09), 46, 'hot', size=.14)


def billet():
    """A forged bar with eight sides that lies askew on the die, its left end toward the hall. White-yellow in the middle, orange at its ends, dull where it lies on the cold die: channel 3 is this
    heat (0..1 for 0..1.2). Channel 1 is how near an edge lies, edges get cold first. Channel 4 (wet) tells the shader that it is a solid piece, not a bath."""
    h = (GAP - .010) / 2; long_ = DIM['bar']['half']; r = np.random.default_rng(4); P, C, F = [], [], []; turns = [45 * k + s for k in range(8) for s in (-19, 0, 19)]; n = len(turns); along = (-1, -.90, -.66, -.36, 0, .36, .66, .90, 1); m = len(along)
    step, own = r.uniform(-1, 1, (m, 8)), r.uniform(-1, 1, 8)                              # every blow left a face of its own
    cool = (0, .07, .12, .05, 0, .06, .18, .10)                                             # the faces: toward the hall, up to the hall, up (the upper die was here), up and back, back, down and back, down on the die, down to the hall
    heat = lambda u, k: .82 - .19 * max(0, -u) ** 2 - .12 * max(0, u) ** 2.4 - cool[k] + .012 * own[k]
    for i, u in enumerate(along):
        for j, a in enumerate(turns):
            k = j // 3; flat = 0 if k in (2, 6) and abs(u) < .7 else step[i, k]; R = h * (1 + .022 * flat - .02 * (abs(u) == 1)) / math.cos(math.radians(a - 45 * k)); a = math.radians(a); P.append((u * long_, max(-h, min(h, R * math.sin(a))), R * math.cos(a))); C.append((1 if j % 3 != 1 or abs(u) == 1 else 0, .5, heat(u, k), 1))
    for i in range(m - 1):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F += [(a, a + n, b + n), (a, b + n, b)]
    for i, s in ((0, -1), (m - 1, 1)):                                                      # the ends: cut off square, redder than the sides, their middle is the last thing that gets cold
        q = len(P); P += [(s * long_, *P[i * n + j][1:]) for j in range(n) if j % 3 != 1]; C += [(1, .5, .53, 1)] * 16; P.append((s * long_, 0, 0)); C.append((0, .5, .66, 1)); F += [(q + j, q + (j + 1) % 16, q + 16) for j in range(16)]
    P, F = np.array(P), np.array(F); N = np.zeros_like(P); c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); turn = (c * P[F].mean(1)).sum(1) < 0; F[turn] = F[turn][:, ::-1]; c[turn] *= -1
    for k in range(3): np.add.at(N, F[:, k], c)
    N /= np.linalg.norm(N, axis=1, keepdims=True); M = K.Mesh(P, N, F, np.stack([P[:, 0] + P[:, 2], P[:, 1] + P[:, 2] * .3], 1), None, np.clip(C, 0, 1)); return M.move((0, DIE + .004 + h, 0), rot(y=DIM['bar']['turn']))


def scale(i):
    """One flake of burnt steel on the die and the anvil."""
    a, r = rng.random() * 6.28, rng.uniform(.16, .56); x, z = math.cos(a) * r, math.sin(a) * r * .9; y = DIE if abs(x) < .32 and abs(z) < .27 else 1.645 if abs(x) < .32 else 1.605 if abs(x) < .45 and abs(z) < .42 else 1.475
    return lump((x, y + .004, z), (rng.uniform(.010, .046), .006, rng.uniform(.008, .030)), rot(y=rng.random() * 360), 5, 2, .5).wet(0).grime(.3)


def bored(x, z, y, t, r, back=0, n=24):
    """A plate facing down at height y with a round hole for the rod. The plate sits back behind the hole."""
    a = np.arange(n) * 2 * math.pi / n + math.pi / n; k = 1 / np.maximum(np.abs(np.cos(a)) / x, np.abs(np.sin(a)) / z); out = [(math.cos(t_) * u, math.sin(t_) * u) for t_, u in zip(a, k)]; c = [min(range(n), key=lambda i: math.hypot(out[i][0] - sx * x, out[i][1] - sz * z)) for sx in (1, -1) for sz in (1, -1)]
    for i, (sx, sz) in zip(c, ((1, 1), (1, -1), (-1, 1), (-1, -1))): out[i] = (sx * x, sz * z)
    return extrude([(p, q - back) for p, q in out], t, .004, (0, y, 0), rot(x=90), hole=[(math.cos(t_) * r, math.sin(t_) * r) for t_ in a], smooth=20)


def head(put):
    """Crosshead, cylinder with its flanges, stuffing box. Hollow, because the rod runs through."""
    m = (HEAD + TOP) / 2; h = TOP - HEAD; put('paint', box(2.66, h - .02, .84, .03, (0, m, -.03), skip='yY').tint(TONE).grime(.15), bored(1.32, .42, HEAD + .02, .036, DIM['gland'] + .01, .03).tint(TONE - .1).grime(.4), box(1.0, .03, .5, .004, (-.85, TOP - .02, 0)).tint(TONE), box(1.0, .03, .5, .004, (.85, TOP - .02, 0)).tint(TONE))
    w = 1.36; out = [(-w, HEAD), (w, HEAD), (w, TOP), (-w, TOP)]; put('paint', frame_ring(out, [(-w + .12, HEAD + .11), (w - .12, HEAD + .11), (w - .12, TOP - .11), (-w + .12, TOP - .11)], .455, .14).tint(TONE + .2).grime(.06)); put('paint', *[box(.07, h - .16, .125, .012, (x, m, .455), skip='z').tint(TONE) for x in (-.86, .86)]); put('steel', marks('HM4-1550', .22).move((0, m, .3895)))
    put('rust', rivets([(x, HEAD + .055, .525) for x in np.linspace(-1.2, 1.2, 11)], (0, 0, 1), .028)); g = DIM['gland']
    put('steel', lathe([(g, HEAD + .05), (g, HEAD - .10), (.20, HEAD - .10), (.21, HEAD - .09), (.21, HEAD - .04), (.30, HEAD - .04), (.30, HEAD + .003)], 28).tint(.75).grime(.3).wet(.7)); put('rust', nuts([(.255 * math.cos(a), HEAD - .04, .255 * math.sin(a)) for a in np.arange(8) * math.pi / 4 + .2], (0, -1, 0), .022, False))
    t = TOP; put('paint', lathe([(.44, t), (.44, t + .07), (.37, t + .075), (.35, t + .11), (.35, t + .98), (.37, t + 1.01), (.46, t + 1.015), (.46, t + 1.08), (.43, t + 1.09), (.38, t + 1.16), (0, t + 1.20)], 32, lit=True).tint(TONE).grime(.2)); put('steel', *[lathe([(.354, y), (.364, y + .004), (.364, y + .05), (.354, y + .054)], 32).tint(.7) for y in (t + .30, t + .52, t + .74)]); put('rust', rivets([(.405 * math.cos(a), t + .07, .405 * math.sin(a)) for a in np.arange(12) * math.pi / 6], (0, 1, 0), .026))


def wheel_valve(at, d, r=.13):
    """A stop valve with its hand wheel, d: direction of the spindle."""
    T = aim(d); q = [('green', join([cyl(.105, .20, 14, .02, (0, 0, 0)), lathe([(.07, .05), (.07, .15), (.05, .17), (.05, .24), (0, .24)], 12)]).tint(.4)), ('steel', cyl(.013, .22, 8, .002, (0, .33, 0)).tint(.8)), ('yellow', join([tube([(r * math.cos(a), .40, r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 19)], .013, 6)] + [box(r * 2, .014 + .002 * i, .016, 0, (0, .40, 0), rot(y=k)) for i, k in enumerate((20, 80, 140))] + [cyl(.028, .034, 8, .004, (0, .40, 0))]))]
    return [(m, p.move(at, T)) for m, p in q]


def steam(put):
    """Steam chest, supply pipe down the right column with a stop valve, exhaust to the roof."""
    t = TOP; put('green', box(.34, .72, .42, .025, (.52, t + .55, 0)).tint(.4)); put('rust', rivets([(.52 + sx * .13, t + .55 + sy * .30, .21) for sx in (1, -1) for sy in (1, 0, -1)], (0, 0, 1), .022)); r = .075
    path = [(.70, t + .62, .04), (1.42, t + .62, .04), (1.42, .42, .04), (1.72, .42, -1.1)]; put('steel', tube(path, r, 14, round_=.20).tint(.45).grime(.25)); put('steel', tube([(.60, t + .90, -.10), (1.05, t + 1.05, -.30), (1.05, 9.0, -.55)], .10, 12, round_=.25).tint(.4).grime(.3))
    for y in (1.35, 3.05, 4.55): put('steel', *[cyl(r * 1.62, .024, 16, .003, (1.42, y + dy, .04)).tint(.55) for dy in (.014, -.014)]); put('rust', rivets([(1.42 + r * 1.32 * math.cos(a), y + .026, .04 + r * 1.32 * math.sin(a)) for a in np.arange(8) * math.pi / 4], (0, 1, 0), .013))
    for m, p in wheel_valve((1.42, 2.42, .04), (0, .12, 1)): put(m, p)
    put('steel', *[box(.22, .035, .05, .004, (1.27, y, .04)).tint(.4) for y in (3.4, 4.7)]); put('steel', tube([(1.44, 2.02, .10), (1.44, 2.02, .20), (1.44, .9, .22), (1.40, .45, .30)], .013, 6, round_=.06, seg=2).tint(.6))


def controls(put):
    """Pressure gauges on a plate, hand lever with its rod to the valve, foot bar around the anvil, tongs on a hook."""
    y, z = 2.90, .4305; put('steel', box(.30, .42, .012, .003, (-.90, y, z), skip='z').tint(.25).grime(.3)); put('rust', rivets([(-.90 + sx * .125, y + sy * .185, z + .006) for sx in (1, -1) for sy in (1, -1)], (0, 0, 1), .012))
    for gy, r in ((y + .07, .098), (y - .125, .058)):
        g = lambda pr: lathe(pr, 24, (-.90, gy, z + .006), rot(x=90)); put('steel', g([(r, 0), (r + .012, .006), (r + .012, .045), (r, .052), (r - .008, .052), (r - .008, .034)]).tint(.9).grime(.05)); put('lamp', g([(r - .008, .034), (0, .034)]).glow(.05)); a = math.radians(40)
        put('black', extrude([(-.008, -r * .2), (.008, -r * .2), (.004, r * .78), (-.004, r * .78)], .003, 0, (-.90, gy, z + .046), rot(z=-40), back=False, lit=False), *[box(.008, r * .16, .002, 0, (-.90 + math.sin(b) * r * .74, gy + math.cos(b) * r * .74, z + .0425), rot(z=-math.degrees(b)), skip='zxXyY') for b in np.radians(np.linspace(-130, 130, 9))], cyl(.012, .008, 8, .001, (-.90, gy, z + .046), rot(x=90)))
    put('steel', tube([(-.90, y - .21, z), (-.90, y - .32, z + .014), (-.99, y - .44, z - .02), (-1.10, y - .52, .20)], .011, 6, round_=.04, seg=2).tint(.6))
    x = -1.33; put('steel', tube([(x, 1.15, .36), (x, 5.35, .36), (x + .06, TOP + .5, .30)], .018, 8).tint(.75).grime(.15)); put('steel', *[box(.16, .05, .07, .006, (x + .07, yy, .36)).tint(.4) for yy in (2.2, 3.6, 4.9)]); put('steel', cyl(.05, .10, 12, .006, (x, 1.75, .36), rot(x=90)).tint(.6)); put('steel', tube([(x, 1.75, .40), (x - .05, 1.98, .55), (x - .10, 2.12, .72)], [.018, .016, .022], 8).tint(.8)); put('black', tube([(x - .085, 2.075, .665), (x - .113, 2.155, .765)], .027, 10))
    put('steel', tube([(-.95, .55, .5), (-.95, .42, 1.12), (.95, .42, 1.12), (.95, .55, .5)], .03, 8, round_=.25).tint(.6)); put('steel', tube([(-.95, .5, .8), (-1.3, .8, .5), (x, 1.15, .36)], .016, 6).tint(.5))
    put('steel', tube([(1.115, 2.12, .41), (1.115, 2.12, .50), (1.115, 2.17, .515)], .011, 6), tube([(1.09, 2.13, .478), (1.10, 1.74, .47), (1.135, 1.57, .463), (1.105, 1.40, .463)], .012, 6, round_=.06, seg=2), tube([(1.14, 2.13, .492), (1.13, 1.74, .485), (1.095, 1.57, .489), (1.135, 1.40, .489)], .012, 6, round_=.06, seg=2), cyl(.02, .05, 8, .003, (1.115, 1.65, .477), rot(x=90)))


def striker(w=.36, d=.31, n=(35, 29)):
    """The striking face of the upper die, seen from below: hollowed and polished in the middle by forty years of blows, burnt black scale around it, dents, and pieces broken out of the rim. Sides that rise .06 into the block."""
    r = np.random.default_rng(6); line = lambda a, k: np.concatenate([[-a, -a, -a + .009], np.linspace(-a + .022, a - .022, k - 6), [a - .009, a, a]]); lift = lambda k: np.concatenate([[.060, .017, .0045], np.zeros(k - 6), [.0045, .017, .060]])
    X, Z = np.meshgrid(line(w, n[0]), line(d, n[1]), indexing='ij'); Y = np.maximum(*np.meshgrid(lift(n[0]), lift(n[1]), indexing='ij')); wave = lambda s: sum(math.sin(a) * np.sin(X * p + Z * q + a) for a, p, q in r.uniform((0, -s, -s), (6.28, s, s), (9, 3))) / 3
    u, v = X / w, Z / d; flat = Y < .01; Y = Y + flat * (.007 * np.exp(-3.2 * (u * u + v * v)) + .0022 * wave(55) + .0010 * wave(140))          # hollow, waves
    for _ in range(16): x, z, s = r.uniform(-.8, .8) * w, r.uniform(-.8, .8) * d, r.uniform(.018, .042); Y = Y + flat * r.uniform(.002, .006) * np.exp(-((X - x) ** 2 + (Z - z) ** 2) / s ** 2)          # dents
    for _ in range(11):                                               # bites out of the rim
        a = r.integers(4); t = r.uniform(-.92, .92); x, z = ((w, t * d), (-w, t * d), (t * w, d), (t * w, -d))[a]; s = r.uniform(.022, .060); k = np.exp(-(((X - x) ** 2 + (Z - z) ** 2) / s ** 2) ** 1.5); Y = np.minimum(np.maximum(Y, Y * (1 - k) + k * r.uniform(.018, .040)), .060)
    P = np.stack([X, Y, Z], -1); N = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9; N = N if N[n[0] // 2, n[1] // 2, 1] < 0 else -N; N[[0, 0, -1, -1], [0, -1, 0, -1]] = np.array([(-1, 0, -1), (-1, 0, 1), (1, 0, -1), (1, 0, 1)]) / math.sqrt(2); g = np.arange(n[0] * n[1]).reshape(n); q = P.reshape(-1, 3); m = N.reshape(-1, 3)
    f = np.concatenate([np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:]], -1).reshape(-1, 3), np.stack([g[:-1, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 3)]); c = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]]); f = np.where(((c * m[f].sum(1)).sum(1) > 0)[:, None], f, f[:, ::-1])
    o = np.sqrt((X / .35) ** 2 + (Z / .30) ** 2) + .07 * wave(24) + .05 * wave(60); rub = np.clip(1.12 - o, 0, 1) ** .8 * flat; col = np.stack([.78 - .68 * rub, .2 + .4 * rub, 0 * rub, .62 + .18 * rub], -1).reshape(-1, 4); e = np.stack([X, Z, np.full(X.shape, w - .006), np.full(X.shape, d - .006)], -1).reshape(-1, 4)
    return K.Mesh(q, m, f, q[:, ::2] * 1.9, e, np.clip(col, 0, 1))


def ram(S):
    """Everything that falls: rod, block with dovetail and keys, worn upper die. The danger colour sits on its front."""
    S.node('hammer_ram', AT + TURN @ np.array((0, LOW, 0)), TURN); add = lambda m, *p: S.add(m, *p, node='hammer_ram')
    y0, y1, w, g = RAM['low'], RAM['high'], RAM['wide'], RAM['core']   # w: half width in front of the guide, g: half width between the guides
    add('steel', striker(), extrude([(-.359, .052), (.359, .052), (.359, .17), (.30, .24), (-.30, .24), (-.359, .17)], .618, .004, smooth=25).tint(.2).grime(.70).wet(.55))          # the upper die: worn bright where it strikes, black with burnt scale above
    add('steel', extrude([(-.30, .242), (.30, .242), (.27, .30), (.34, y0 + .02), (-.34, y0 + .02), (-.27, .30)], .70, .008).tint(.4).grime(.45)); add('steel', *[box(.045, .05, 1.02, .006, (s * .325, .292, .03 * s), rot(z=s * -28)).tint(.85).grime(.1) for s in (1, -1)])
    add('steel', extrude([(-g, y0), (g, y0), (g, y1), (-g, y1)], .56, .016, (0, 0, -.06)).tint(.25).grime(.28)); m = (y0 + y1) / 2
    out = [(-w, y0 - .003), (w, y0 - .003), (w, y1 - .10), (w - .10, y1 + .003), (-w + .10, y1 + .003), (-w, y1 - .10)]; inn = [(-.41, y0 + .135), (.41, y0 + .135), (.41, y1 - .17), (.36, y1 - .12), (-.36, y1 - .12), (-.41, y1 - .17)]
    add('yellow', extrude(out, .15, .018, (0, 0, .29), hole=inn, back=False).tint(.5).grime(.12), extrude([(-.42, m - .035), (.42, m - .035), (.42, m + .035), (-.42, m + .035)], .115, .012, (0, 0, .28), back=False).tint(.5).grime(.12))
    add('steel', extrude(out, .10, .012, (0, 0, -.306)).tint(.25)); add('steel', marks('HM4', .19).move((0, m + .195, .2195)), marks('2400', .19).move((0, m - .195, .2195)))
    add('steel', nuts([(sx * .478, y, .365) for sx in (1, -1) for y in np.linspace(y0 + .08, y1 - .17, 5)], (0, 0, 1), .026)); add('steel', nuts([(x, y0 + .065, .365) for x in np.linspace(-.30, .30, 4)], (0, 0, 1), .026))
    add('steel', *[box(.012, y1 - y0 - .06, .17, .003, (s * (g + .0005), (y0 + y1) / 2, 0)).tint(.9).wet(1).grime(.15) for s in (1, -1)])
    # rod with its clamp
    add('steel', lathe([(.34, y1 - .01), (.34, y1 + .045), (.25, y1 + .055), (.21, y1 + .095), (.11, y1 + .095)], 28).tint(.5).grime(.3)); add('rust', nuts([(.29 * math.cos(a), y1 + .045, .29 * math.sin(a)) for a in np.arange(8) * math.pi / 4 + .39], (0, 1, 0), .024, False)); add('steel', lathe([(RAM['rod'], y1 + .08), (RAM['rod'], RAM['length']), (0, RAM['length'])], 28).tint(.95).wet(.9))
