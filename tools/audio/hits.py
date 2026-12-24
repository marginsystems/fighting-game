"""Every blow of the fight, built in layers: air, contact, bone, body, deep floor, a short tail of the hall.
All layers of a blow start on the same sample, so it lands as one thing. Names: <kind>_<n>.wav, at least six each.

  blow_light, blow_solid, blow_heavy, blow_crush, blow_lash   what the body does
  skin, cloth, leather, steel                                 what was touched, played on top by the game
  block_light, block_heavy, parry, tech                       defence
  whoosh_light, whoosh_heavy, whoosh_huge, blade_air, chain_air   limbs, blades and the chain cutting the air"""
import sys
from multiprocessing import Pool
from dsp import *
from sources import clip, part

# recordings, one line per use. Several sounds in one file are taken apart
SLAP = [343771, 326954, 387705, 369115, 369116, 369117, 369114]                      # fsd open hands on skin and stone
FIST = [348244, 348243, 209392, 209490, 71274, 349193, 349196, 413292]               # fsd fists on a bag, on a hand, on leather
THUMP = [369073, 369079, 369109, 369120, 369084, 369104, 369089, 369095, 369110]     # fsd fists on a wall, short and deep
BODY = [187136, 13886, 13883, 13890, 13875, 13856, 13893, 338181]                    # fsd falls and dull knocks
BONE = [278875, 164472, 144945, 351422, 183450, 109359, 348940, 262635]              # fsd breaking sticks and ice
CRUNCH = [379343, 244483, 244481, 89370, 181271]                                     # fsd carrots, celery, crushed shells
BANG = [386380, 388329, 396316, 388054, 391328, 268550]                              # fsd a gas torch that bangs, explosions, shots
WET = [361030, 204026, 159663]                                                       # fsd fruit that bursts
STEEL = [386117, 386119, 386226, 386214, 386215, 386129, 386111]                     # fsd hammer on anvil, dropped iron
CLASH = [326800, 326848, 326838, 326850, 326795, 326802]                             # fsd blades that meet
CLOTH = [396429, 389805]                                                             # fsd a leather jacket, torn cotton
TORCH = [(426209, 1.42), (426208, .52), (426207, 1.25)]      # fsd a burning torch swung through the air, and when
K = 0                                              # which variation is being made
LIGHT = [386162, 386163, 386164, 386165]           # fsd a gas furnace that lights
CHAIN = [386213, 386172, 340534, 147589]                                             # fsd chains that drop
SWISH = [402203, 402196, 402197, 402209, 402195, 402204, 372899, 395265, 395264, 395266, 325261, 394878, 60022]  # fsd sticks and blades through air
SWIPE = [377134, 380488]                                                             # fsd rows of quick swings
WHIP = [149897, 394099]                                                              # fsd whips

_pieces = {}


def pieces(n):
    """the single sounds of a recording, loudest first, each cut to its first moment"""
    if n not in _pieces:
        x = hp(clip(n), 25); out = []
        for a, b in hits_in(x, gap=.09, thr=-22):
            y = at_hit(x[a:b])
            if len(y) > n_of(.02): out.append(y)
        out.sort(key=loudest, reverse=True); _pieces[n] = out[:max(1, len(out) * 2 // 3)]
    return _pieces[n]


def at_hit(x, lead=.003):
    """moves the first strong moment to `lead` seconds, so that layers land together"""
    e = np.abs(hp(x, 40)); p = np.max(e); i = int(np.argmax(e > .35 * p)); a = i - n_of(lead); y = x[a:] if a >= 0 else np.concatenate([np.zeros(-a), x]); return fade(y, .0015, min(.03, len(y) / SR / 3))


def pick(r, ids):
    p = pieces(int(ids[r.integers(len(ids))])); return p[r.integers(len(p))]


def layer(r, ids, sec, tune=1., spread=.07, cut=None, top=None, half=None, drive=0):
    """one layer: a random piece, its pitch moved a little, cut in time and colour, at full level"""
    x = speed(pick(r, ids), tune * (1 + spread * (2 * r.random() - 1))); x = x[:n_of(sec)]; x = pad(x, max(0, sec - len(x) / SR))
    if half: x = x * decay(len(x) / SR, half, .0005, .004)
    if cut: x = hp(x, cut)
    if top: x = lp(x, top)
    if drive: x = sat(x, drive)
    return even(fade(x, .0008, min(.04, sec / 3)))


def even(x): return x * gain(-14 - loudest(x, .025))  # every layer comes equally loud, by ear and not by peak


def thump(r, f0, f1, sec, half, fall=.03, drive=6, click=0.):
    """the weight: a tone that drops, with overtones so that small speakers show it too"""
    k = 1 + .08 * (2 * r.random() - 1); x = tone(sec, f0 * k, f1 * k, fall, .2 * r.random()) * decay(sec, half, .0025); y = sat(x, drive); return even(np.concatenate([np.zeros(n_of(.002)), y])[:len(y)])


def glue(x, drive=4, thr=-14, ratio=3, presence=2., mud=-3.): return bell(bell(press(sat(x, drive, .6), thr, ratio, .006, .07), 330, mud, .9), 3300, presence, .8)


_hall = hall(1.5, 11, 4200, .8)
def tail(x, wet, sec): return room(pad(x, sec), _hall, wet, tail=False)
def done(x, loud, top=-1.): return to_loud(fade(hp(x, 28), .0005, .05), loud, top=top)
def soft(x, db): return shelf(x, 6200, -db)      # a slap that is too sharp hurts on small speakers


# blows
def blow_light(r):
    x = mix([(layer(r, SLAP, .11, 1.12, cut=420, half=.02), 0, -1, 0), (layer(r, FIST, .15, 1.1, cut=130, half=.032), 0, -1, 0), (layer(r, BODY, .14, 1.25, cut=110, top=2600, half=.03), .001, -4, 0), (thump(r, 215, 112, .15, .024, .016, 7), 0, -5, 0), (layer(r, CLOTH, .12, 1.3, cut=900, half=.03), .004, -15, 0)]); return done(soft(glue(x, 4), 7), -16)


def blow_solid(r):
    x = mix([(layer(r, SLAP, .17, .98, cut=300, half=.03), 0, -1, 0), (layer(r, FIST, .26, .92, cut=80, half=.05, drive=4), 0, 0, 0), (layer(r, BODY, .26, .95, cut=80, top=3000, half=.055, drive=4), .001, -2, 0), (layer(r, BANG, .16, 1.3, cut=160, top=7000, half=.02), 0, -7, 0), (thump(r, 190, 74, .28, .045, .024, 9), 0, -4, 0), (layer(r, CLOTH, .18, 1.1, cut=600, half=.05), .006, -14, 0)])
    return done(mono(tail(soft(glue(x, 5), 4), -24, .12)), -12.5)


def blow_heavy(r):
    x = mix([(layer(r, SLAP, .22, .84, cut=220, half=.042, drive=5), 0, 1.5, 0), (layer(r, FIST, .36, .78, cut=70, half=.065, drive=7), 0, 1, 0), (layer(r, BANG, .34, 1.05, cut=110, top=7500, half=.045, drive=5), 0, 0, 0), (layer(r, BONE, .22, .8, cut=420, half=.05), .010, -1.5, 0), (layer(r, CRUNCH, .26, .75, cut=800, half=.05), .02, -8, 0),
             (layer(r, BODY, .36, .72, cut=70, top=2600, half=.075, drive=6), .002, 0, 0), (thump(r, 178, 56, .42, .06, .032, 11), 0, -6.5, 0), (layer(r, WET, .22, .9, cut=1200, half=.05), .012, -11, 0)])
    return done(tail(glue(soft(shelf(x, 95, -3.5, False), 3.5), 6, -13, 3.5), -20, .45), -9.4)


def blow_crush(r):
    x = mix([(layer(r, SLAP, .24, .7, cut=200, half=.055, drive=6), 0, 1, 0), (layer(r, FIST, .46, .64, cut=55, half=.085, drive=9), 0, 0, 0), (layer(r, BANG, .8, .8, cut=70, top=9000, half=.1, drive=8), 0, 1.5, 0), (layer(r, BONE, .32, .62, cut=350, half=.075, drive=6), .012, 1, 0), (layer(r, BONE, .26, .9, cut=800, half=.055), .042, -2, 0), (layer(r, CRUNCH, .36, .6, cut=600, half=.08), .024, -4, 0),
             (layer(r, STEEL, .6, .55, cut=180, top=6500, half=.09), .001, -4, 0), (layer(r, WET, .28, .7, cut=800, half=.06), .016, -8, 0), (layer(r, BODY, .5, .55, cut=50, top=2000, half=.11, drive=7), .002, 0, 0), (thump(r, 200, 44, .9, .12, .04, 14), 0, -4.5, 0), (thump(r, 64, 36, .9, .15, .2, 4), .01, -10.5, 0)])
    return done(tail(glue(soft(shelf(x, 90, -3., False), 2), 7, -12, 4, 2.5), -16, 1.), -6.4, -.8)


def blow_lash(r):
    x = mix([(layer(r, WHIP, .16, 1., cut=500, half=.02), 0, 0, 0), (layer(r, CHAIN, .36, .92, cut=900, half=.06), .002, -2, 0), (layer(r, CLASH, .3, .7, cut=1200, half=.035), .001, -8, 0), (layer(r, SLAP, .14, 1.05, cut=300, half=.025), 0, -1, 0), (layer(r, FIST, .2, .9, cut=110, half=.04), 0, -3, 0), (thump(r, 200, 92, .18, .03, .02, 8), 0, -7, 0)])
    return done(mono(tail(glue(x, 4), -22, .15)), -12.8)


def mono(x): return x.mean(axis=1) if x.ndim == 2 else x


# what was touched
def skin(r): return done(soft(sat(mix([(layer(r, SLAP, .13, 1.02, .12, cut=420, half=.024), 0, 0, 0), (layer(r, WET, .1, 1.3, cut=1500, half=.03), .003, -13, 0)]), 3), 9), -15)
def cloth(r): return done(sat(mix([(layer(r, CLOTH, .2, 1.05, .15, cut=260, half=.04), 0, -2, 0), (layer(r, FIST, .14, 1.05, cut=300, top=3800, half=.03), 0, -4, 0)]), 3), -16.5)
def leather(r): return done(sat(mix([(layer(r, FIST, .16, .9, .1, cut=180, half=.035), 0, -2, 0), (layer(r, CLOTH, .14, .8, .1, cut=400, top=5000, half=.05), .002, -7, 0), (layer(r, SLAP, .1, .8, cut=500, top=4500, half=.02), 0, -7, 0)]), 5), -15.5)
def steel(r): return done(sat(mix([(layer(r, STEEL, .5, .95, .16, cut=500, half=.045), 0, -3, 0), (layer(r, CLASH, .4, .8, .12, cut=1400, half=.05), .001, -8, 0), (layer(r, CHAIN, .3, 1.1, cut=1800, half=.05), .01, -16, 0)]), 3), -16)


# defence: hard, short, metal in it, none of the wet snap of a hit
def block_light(r):
    x = mix([(layer(r, FIST, .13, .82, cut=140, top=2600, half=.026), 0, -2, 0), (layer(r, STEEL, .3, 1.1, cut=700, half=.03), 0, -7, 0), (layer(r, CLOTH, .14, .9, cut=350, top=6000, half=.04), .002, -9, 0), (layer(r, BODY, .13, 1.1, cut=120, top=1800, half=.028), 0, -2, 0), (thump(r, 160, 96, .12, .02, .015, 6), 0, -7, 0)]); return done(glue(x, 3, presence=0), -16.5)


def block_heavy(r):
    x = mix([(layer(r, FIST, .24, .64, cut=80, top=2200, half=.045), 0, -2, 0), (layer(r, STEEL, .6, .82, cut=420, half=.055), 0, -3, 0), (layer(r, BANG, .2, 1.2, cut=110, top=4000, half=.03), 0, -4, 0), (layer(r, BODY, .28, .8, cut=80, top=1600, half=.055, drive=5), 0, -1, 0), (layer(r, CLOTH, .2, .8, cut=300, top=5000, half=.06), .003, -9, 0), (thump(r, 150, 72, .3, .05, .022, 9), 0, -5, 0)])
    return done(tail(glue(x, 5, presence=1), -21, .3), -12)


def parry(r):
    """a clean flash: glassy steel that opens out of a short breath in"""
    k = 1 + .05 * (2 * r.random() - 1); ring = sum(tone(1.1, f * k) * decay(1.1, h, .0008) * g for f, h, g in ((1244, .09, .5), (2093, .11, .8), (3322, .085, 1), (4978, .06, .6), (7040, .035, .4), (9390, .02, .25))); ring = lp(ring, 12000, 1)
    x = mix([(even(ring), 0, -4, 0), (layer(r, CLASH, .6, 1.12, cut=1500, half=.07), 0, 0, 0), (layer(r, STEEL, .5, 1.25, cut=900, half=.05), 0, -3, 0), (thump(r, 230, 84, .34, .045, .025, 8), 0, -5, 0), (layer(r, BANG, .12, 1.4, cut=300, half=.015), 0, -4, 0)])
    return done(tail(sat(x, 2, .5), -14, .7), -11)


def tech(r):
    """both pull free: cloth, two hands, boots"""
    x = mix([(layer(r, SLAP, .16, .72, cut=200, top=5000, half=.03), 0, -5, 0), (layer(r, SLAP, .14, .95, cut=320, top=6000, half=.022), .042, -7, 0), (layer(r, CLOTH, .4, .95, cut=250, half=.11), 0, 0, 0), (layer(r, CLOTH, .3, .8, cut=250, half=.08), .05, -3, 0), (swing(r, SWISH + SWIPE, .24, .8, 300, 3600, .4), .03, -3, 0), (layer(r, FIST, .2, .8, cut=80, half=.04), .042, -5, 0), (thump(r, 150, 78, .2, .03, .02, 3), .042, -8, 0)]); return done(bell(x, 3000, -2, .8), -14)


# air
def swing(r, ids, sec, tune, lo, hi, at):
    """a swing that opens and closes: loudest at `at` (share of its length)"""
    x = speed(pick(r, ids), tune * (1 + .1 * (2 * r.random() - 1))); n = n_of(sec); i = int(np.argmax(follow(x, .01, .03))); a = max(0, i - int(n * at)); x = x[a:a + n]; x = pad(x, max(0, sec - len(x) / SR))[:n]
    air = bp(pink(sec, int(r.integers(1e6))), lo, hi, 1); t = np.arange(n) / n; e = np.where(t < at, (t / at) ** 2.2, ((1 - t) / (1 - at)) ** 1.8); return norm(x, 0) * .8 * (.3 + .7 * e) * fade(np.ones(n), .012, sec * .4) + norm(air * e, 0) * .5


def whoosh_light(r): return done(hp(swing(r, SWISH + SWIPE, .2, 1.15, 700, 5200, .5), 220), -22)
def whoosh_heavy(r): return done(hp(mix([(swing(r, SWISH + SWIPE, .34, .78, 260, 2600, .52), 0, 0, 0), (swing(r, SWISH, .3, .55, 120, 900, .55), .01, -5, 0)]), 70), -18)
def whoosh_huge(r): return done(tail(hp(mix([(swing(r, SWISH + SWIPE, .55, .55, 160, 1900, .55), 0, 0, 0), (swing(r, SWISH, .6, .38, 70, 600, .55), 0, -2, 0), (swing(r, SWISH, .4, 1., 1500, 7000, .6), .08, -13, 0)]), 45), -22, .3), -14.5)
def blade_air(r): return done(mix([(swing(r, SWISH, .22, 1.35, 2200, 9500, .45), 0, 0, 0), (layer(r, CLASH, .3, 1.5, cut=3800, half=.05), .03, -15, 0)]), -21)
def chain_air(r): return done(hp(mix([(swing(r, SWISH, .4, .7, 300, 3000, .5), 0, -2, 0), (layer(r, CHAIN, .4, 1.05, cut=1200, half=.12), .03, -6, 0), (layer(r, CHAIN, .3, .9, cut=1500, half=.1), .15, -9, 0)]), 120), -18)


def flare(r):
    """a move that costs meter: something lights and is torn through the air"""
    n, at = TORCH[K % 3]; fire = speed(part(n, at - .3, at + .9), .84 + .08 * r.random()); i = int(np.argmax(follow(fire, .01, .04))); fire = fire[max(0, i - n_of(.13)):][:n_of(.72)]; fire = fire * curve([(0, 0), (.1, 1), (.3, .7), (.72, 0)], .72)[:len(fire)]
    x = mix([(shelf(shelf(hp(fire, 90), 1100, 6), 3000, 6), 0, 0, 0), (layer(r, LIGHT, .5, .95, cut=70, half=.12, drive=4), .1, -4, 0), (layer(r, CLASH, .3, .8, cut=1500, half=.05), .125, -17, 0), (thump(r, 105, 46, .4, .07, .05, 7), .115, -6, 0)]); return done(mono(glue(x, 4)), -14)


MAKE = dict(blow_light=10, blow_solid=10, blow_heavy=10, blow_crush=8, blow_lash=6, skin=8, cloth=6, leather=6, steel=6, block_light=6, block_heavy=6, parry=6, tech=3, whoosh_light=8, whoosh_heavy=8, whoosh_huge=5, blade_air=6, chain_air=5, flare=3)


def one(job):
    global K; name, K = job; k = K; r = rng([sum(map(ord, name)), k]); x = globals()[name](r); save(f'{HOME}/out/hits/{name}_{k + 1}.wav', x); return name, k + 1, report(x)


if __name__ == '__main__':
    only = sys.argv[1:] or list(MAKE); jobs = [(n, k) for n in only for k in range(MAKE[n])]
    with Pool(3) as p:
        for n, k, m in p.imap(one, jobs, 2): print(f'{n}_{k}', m['sec'], 's peak', m['peak'], 'loud', m['loud'], 'attack', m['attack_ms'], 'fall', m['fall20_ms'], m['bands'], 'edge', m['edge'])
