"""Bodies on the casting floor: steps by weight and ground, cloth, take-offs, landings, falls, slams, the wall, the chain, the blades.

  step_mako, step_sable   boots on steel plate, heavy and light       splash, grate   laid over a step in a puddle or on a grate
  scuff, move             feet that slide, cloth and leather that move
  jump_mako, jump_sable, land_light, land_heavy, fall, slam, wall, quake, chain, throw_blade, blade_stop, debris"""
import sys
from multiprocessing import Pool
from dsp import *
import hits
from sources import part, clip
from hits import layer, thump, glue, done, mono, tail, even, BONE, BANG, STEEL, CLASH, CHAIN, SWISH, SWIPE, swing

BOOT = [273409, 273117]                    # fsd running in trekking boots
SHOE = [273116, 272556, 272557]            # fsd running in light boots
PLATE = [39473, 421134]                    # fsd steps on steel plate
THUD = [400866, 414848, 406197]            # fsd big hollow steel
BUMP = [400832, 396940]                    # fsd a shoulder against a large steel plate
WATER = [249911, 249930, 236293]           # fsd steps in puddles
WETSTEP = [204013, 204014, 204017, 204018, 204032, 204033, 204034, 204035]  # fsd one foot in shallow water
SLIDE = [273384]                           # fsd soles that shuffle
JACKET = [396429]                          # fsd a leather jacket
SHEET = [430686, 334683]                   # fsd rattling sheet metal, a shed door
FALL = [187136, 215473]                    # fsd a body, a heavy box
SCRAPE = [412430, 37596]                   # fsd a knife that slides, a blade that rings


def step_mako(r):
    x = mix([(layer(r, BOOT, .2, .8, .08, cut=50, top=5200, half=.045), 0, 0, 0), (layer(r, PLATE, .34, .72, .06, cut=60, half=.06), 0, -4, 0), (thump(r, 105, 56, .22, .035, .02, 6), 0, -6, 0), (layer(r, STEEL, .3, .5, cut=300, top=3500, half=.04), .004, -15, 0), (layer(r, JACKET, .16, .85, cut=500, half=.05), .02, -17, 0), (layer(r, CHAIN, .2, 1.1, cut=2500, half=.04), .03, -25, 0)])
    return done(sat(x, 4, .6), -19)


def step_sable(r):
    x = mix([(layer(r, SHOE, .14, 1.08, .09, cut=160, half=.028), 0, 0, 0), (layer(r, PLATE, .24, 1.02, .07, cut=170, half=.035), 0, -7, 0), (thump(r, 170, 98, .1, .018, .014, 4), 0, -10, 0), (layer(r, JACKET, .12, 1.3, cut=1200, half=.04), .012, -17, 0)]); return done(sat(x, 3, .5), -23)


def splash(r):
    x = tight(clip(WETSTEP[K % 8]), -30, .004, .4); x = fade(speed(hp(x, 300), .8 + .1 * r.random())[:n_of(.4)], .001, .16)
    return done(mix([(even(x), 0, 0, 0), (layer(r, WATER, .3, .7, .1, cut=250, half=.05), .02, -10, 0)]), -21)
def scuff(r): return done(mix([(layer(r, SLIDE, .3, 1.05, .15, cut=180, half=.08), 0, 0, 0), (layer(r, JACKET, .24, 1.1, cut=700, half=.06), .02, -8, 0)]), -22)
def move(r): x = layer(r, JACKET, .32, .95, .18, cut=350, half=.08); return done(fade(x, .02, .12), -26)


def jump_mako(r): return done(mono(mix([(layer(r, BOOT, .2, .74, cut=60, half=.05), 0, 0, 0), (layer(r, SLIDE, .24, .8, cut=150, half=.06), .0, -4, 0), (layer(r, JACKET, .3, .8, cut=250, half=.08), .02, -6, 0), (thump(r, 90, 60, .2, .04, .03, 5), 0, -7, 0)])), -18.5)
def jump_sable(r): return done(mono(mix([(layer(r, SHOE, .14, .95, cut=130, half=.035), 0, 0, 0), (layer(r, SLIDE, .2, 1.2, cut=300, half=.05), .0, -6, 0), (layer(r, JACKET, .28, 1.15, cut=500, half=.07), .02, -6, 0)])), -21.5)
def land_light(r): return done(glue(mix([(layer(r, SHOE, .18, .88, cut=90, half=.04), 0, 0, 0), (layer(r, SHOE, .16, .95, cut=120, half=.035), .022, -3, 0), (layer(r, PLATE, .3, .92, cut=100, half=.045), 0, -4, 0), (thump(r, 140, 72, .18, .03, .02, 5), 0, -7, 0), (layer(r, JACKET, .26, 1., cut=500, half=.06), .02, -10, 0)]), 3), -18.5)


def land_heavy(r):
    x = mix([(layer(r, BOOT, .26, .7, cut=45, half=.06, drive=4), 0, 0, 0), (layer(r, BOOT, .22, .76, cut=60, half=.05), .028, -2, 0), (layer(r, THUD, .7, .9, cut=45, top=3500, half=.07), 0, -4, 0), (layer(r, PLATE, .4, .66, cut=60, half=.06), .002, -3, 0), (thump(r, 120, 44, .45, .07, .035, 8), 0, -4, 0), (layer(r, JACKET, .34, .8, cut=300, half=.08), .03, -9, 0), (layer(r, CHAIN, .3, .9, cut=1500, half=.06), .05, -17, 0)])
    return done(tail(glue(x, 5), -23, .35), -13.5)


def fall(r):
    """a whole body on steel: hip, then back and shoulder, then the limbs"""
    gap = .06 + .05 * r.random(); parts = []
    for at, g, k in ((0, 0, .85), (gap, -1.5, .7), (gap + .1 + .06 * r.random(), -7, 1.1), (gap + .24 + .1 * r.random(), -11, 1.25)):
        parts += [(layer(r, FALL, .3, k, .1, cut=55, top=6000, half=.06, drive=4), at, g, 0), (layer(r, THUD + BUMP, .8, 1.05 * k + .1, cut=50, top=4200, half=.075), at, g - 5, 0), (layer(r, PLATE, .3, k, cut=80, half=.05), at, g - 6, 0), (thump(r, 110 * k + 20, 52, .3, .05, .03, 6), at, g - 6, 0)]
    parts += [(layer(r, JACKET, .4, .9, cut=250, half=.1), .01, -7, 0), (layer(r, SLIDE, .3, .7, cut=200, half=.08), gap + .05, -12, 0), (layer(r, CHAIN, .3, 1., cut=1800, half=.08), gap + .08, -18, 0)]; return done(tail(glue(mix(parts), 5), -21, .4), -13)


def slam(r):
    """somebody goes into the floor: plate, frame and everything lying around jump"""
    x = mix([(layer(r, THUD, 1.2, .62, .06, cut=35, top=5000, half=.14, drive=7), 0, 0, 0), (layer(r, BUMP, 1.2, .8, cut=35, half=.16, drive=5), .001, -1, 0), (layer(r, BANG, .8, .7, cut=45, top=7000, half=.1, drive=7), 0, -1, 0), (layer(r, FALL, .4, .62, cut=45, half=.09, drive=6), 0, 0, 0), (layer(r, STEEL, .7, .5, cut=160, half=.09), .001, -5, 0), (layer(r, BONE, .24, .7, cut=500, half=.05), .012, -9, 0),
             (thump(r, 170, 38, 1.1, .16, .05, 12), 0, -2, 0), (thump(r, 58, 32, 1., .2, .25, 4), .012, -7, 0), (layer(r, SHEET, .5, .8, cut=700, half=.09), .05, -10, 0), (layer(r, CHAIN, .4, .85, cut=900, half=.1), .11, -13, 0), (layer(r, CHAIN, .4, 1.1, cut=1400, half=.1), .26, -18, 0), (layer(r, SHEET, .3, 1.3, cut=1500, half=.06), .34, -19, 0)])
    return done(tail(glue(x, 7, -12, 4), -15, 1.1), -7.4, -.8)


def wall(r):
    """the side of the hall: hollow steel that booms and a barrier that rattles"""
    x = mix([(layer(r, THUD, 1.4, .8, .07, cut=50, top=6000, half=.16, drive=6), 0, 0, 0), (layer(r, SHEET, .7, .78, .1, cut=240, half=.12), .004, -3, 0), (layer(r, BUMP, 1., 1., cut=40, half=.13), 0, -3, 0), (layer(r, FALL, .34, .72, cut=60, half=.07, drive=5), 0, -1, 0), (thump(r, 150, 48, .7, .1, .04, 9), 0, -4, 0), (layer(r, CHAIN, .4, .95, cut=1000, half=.12), .07, -10, 0), (layer(r, CHAIN, .4, 1.15, cut=1300, half=.12), .21, -15, 0), (layer(r, SHEET, .4, 1.15, cut=900, half=.09), .16, -12, 0)])
    return done(tail(glue(x, 6), -16, .9), -8.6, -.8)


def quake(r):
    """a wave that runs through the floor plates"""
    n = 1.1; rum = lp(pink(n, int(r.integers(1e6))), 190, 3) * curve([(0, 0), (.05, 1), (.35, .7), (n, 0)], n); parts = [(even(sat(rum, 10)), 0, -2, 0), (thump(r, 90, 36, 1., .16, .12, 9), 0, -1, 0)]
    for i in range(7): parts.append((layer(r, THUD + PLATE, .4, .7 + .5 * r.random(), .1, cut=70, half=.05), .03 + i * .075 + .03 * r.random(), -5 - i * 1.6, 0))
    for i in range(5): parts.append((layer(r, SHEET + CHAIN, .3, .9 + .4 * r.random(), .1, cut=700, half=.05), .08 + i * .11 + .04 * r.random(), -13 - i * 1.4, 0))
    return done(tail(glue(mix(parts), 5), -18, .6), -10.5)


def chain(r): return done(mix([(layer(r, CHAIN, .4, .95, .12, cut=700, half=.1), 0, 0, 0), (layer(r, CHAIN, .4, 1.15, .12, cut=1100, half=.1), .06 + .05 * r.random(), -3, 0), (layer(r, CHAIN, .3, .8, .1, cut=500, half=.08), .16 + .08 * r.random(), -7, 0), (layer(r, STEEL, .3, 1.3, cut=1500, half=.03), .02, -14, 0)]), -18.5)


def throw_blade(r):
    """a blade leaves the hand and turns in the air: it cuts the air twice in every turn, flies away and gets duller. The steel sings with every turn"""
    n = n_of(.52); t = np.arange(n) / SR; turn = 2 * np.pi * np.cumsum(13.5 - 5 * t) / SR + r.random(); beat = np.abs(np.cos(turn)) ** 6; far = np.exp(-t / .26)
    air = np.zeros(n); w = swing(r, SWISH, .5, 1.1 + .1 * r.random(), 500, 9000, .3); air[:min(n, len(w))] = w[:n]; body = even(layer(r, SWIPE, .5, .9, .1, cut=250, top=6000))[:n]; body = np.pad(body, (0, n - len(body)))
    ring = even(hp(speed(part(394338, .5, 1.6), .92 + .1 * r.random()), 2200))[:n]; ring = np.pad(ring, (0, n - len(ring)))
    fly = (air * .8 * (.06 + beat) + body * beat * 1.4) * far + ring * beat * far * .3; dull = far ** 1.5; fly = fly * dull + lp(fly, 2600) * (1 - dull)
    return done(mono(mix([(fade(fly, .004, .14), .03, 0, 0), (even(swing(r, SWIPE, .16, 1.15, 300, 5200, .3)), 0, -5, 0), (layer(r, JACKET, .1, 1.2, cut=700, half=.03), 0, -11, 0)])), -17.5)


def blade_stop(r): return done(mono(tail(mix([(layer(r, CLASH, .5, 1.25, cut=1400, half=.05), 0, 0, 0), (layer(r, STEEL, .3, 1.4, cut=900, half=.03), 0, -4, 0), (layer(r, CLASH, .3, 1.6, cut=2500, half=.03), .09 + .06 * r.random(), -10, 0), (layer(r, CLASH, .3, 1.75, cut=2800, half=.02), .19 + .08 * r.random(), -16, 0)]), -20, .3)), -17)
def debris(r): return done(mix([(layer(r, SHEET + CHAIN + CLASH, .3, .8 + .8 * r.random(), .1, cut=900, half=.04), i * .07 + .05 * r.random(), -i * 2.2, 0) for i in range(7)]), -21)


MAKE = dict(step_mako=12, step_sable=12, splash=8, scuff=6, move=8, jump_mako=3, jump_sable=3, land_light=5, land_heavy=5, fall=6, slam=5, wall=4, quake=3, chain=6, throw_blade=4, blade_stop=4, debris=4)


K = 0                                              # which variation is being made


def one(job):
    global K; name, k = job; K = k; r = rng([sum(map(ord, name)), k, 7]); x = globals()[name](r); save(f'{HOME}/out/bodies/{name}_{k + 1}.wav', x); return name, k + 1, report(x)


if __name__ == '__main__':
    only = sys.argv[1:] or list(MAKE); jobs = [(n, k) for n in only for k in range(MAKE[n])]
    with Pool(3) as p:
        for n, k, m in p.imap(one, jobs, 2): print(f'{n}_{k}', m['sec'], 's peak', m['peak'], 'loud', m['loud'], 'attack', m['attack_ms'], 'fall', m['fall20_ms'], m['bands'], 'edge', m['edge'])
