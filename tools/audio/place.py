"""The foundry around the fight. Loops: furnace (roar and rumble), rain (on the steel roof), works (machines, fans, far voices of metal).
Single sounds, heard now and then from left, right or far away: hammer, clang, hoist, steam, groan, pour, thunder."""
import sys
from multiprocessing import Pool
from dsp import *
from sources import clip, part
from hits import layer, thump, even, done, STEEL, CLASH, CHAIN, BANG
from bodies import THUD, SHEET

FIRE = [387924, 395883, 244230]                    # fsd a big fire, the flame of a furnace, a gas torch
ROOF = [415236, 232288, 238016]                    # fsd rain on a roof, near and far
SHOP = [395881, 386277, 386376]                    # fsd fan, motor, the belt of a power hammer
RATCHET = 171510                                   # fsd the ratchet of a chain lift
HISS = [90143, 367125, 386359, 386371]             # fsd steam and air
HULL = 31006                                       # fsd a steel hull that works against the quay
SPIT = [405755, 45579]                             # fsd water on hot iron
STORM = [432101, 424136, 341947]                   # fsd thunder
FAR = hall(3.4, 21, 2600, 1.1, 1.7)      # the whole length of the building
NEAR = hall(2.2, 5, 4600, .8)
K = 0                                    # which variation is being made


def level(x, sec=2.): e = lp(np.maximum(follow(x, .2, .5), 1e-5), 1 / sec, 1); return x * np.median(e) / np.maximum(e, np.median(e) * .3)   # evens out slow changes, so that a loop has no landmark
def spread(x, ms=23): d = n_of(ms / 1000); s = hp(x - np.r_[np.zeros(d), x[:-d]] * .7, 160); return np.stack([x + .45 * s, x - .45 * s], axis=1)  # one microphone made wide, low end stays in the middle
def wrap(x, sec, calm=.6):
    """a loop without a place one would know again: what stands out for half a second is brought back by `calm` (1 = completely), across the seam too"""
    y = loop(x, sec, 1.5); w = n_of(.6); m = np.mean(y ** 2, axis=1); c = np.cumsum(np.r_[m[-w:], m, m[:w]]); e = np.sqrt((c[2 * w:] - c[:-2 * w])[:len(m)] / (2 * w)); g = np.clip((np.median(e) / e) ** calm, .4, 2.5); return y * g[:, None]


def bed(n, sec, start=.3, lo=30, hi=16000):
    """a long even piece of a recording, longer than it is by overlapping it with itself"""
    x = clip(n)[n_of(start):]; x = x[:len(x) - n_of(.2)]; x = bp(x, lo, hi, 1); x = level(x); out = x; c = n_of(1.2)
    while len(out) < n_of(sec): t = np.arange(c) / c; out = np.concatenate([out[:-c], out[-c:] * np.sqrt(1 - t) + x[:c] * np.sqrt(t), x[c:]])
    return out[:n_of(sec)] / np.std(out)


def furnace(r):
    s = 21.6; L = 20.; fire = bed(FIRE[0], s, 1., 35, 1500) + .45 * bed(FIRE[1], s, .5, 60, 6000) + .35 * bed(FIRE[2], s, .4, 200, 5000); t = np.arange(len(fire)) / SR
    breath = 1 + .22 * np.sin(2 * np.pi * t * 3 / L + 1) + .14 * np.sin(2 * np.pi * t * 7 / L); low = lp(pink(s, 3), 75, 3); low = low / np.std(low) * (1 + .3 * np.sin(2 * np.pi * t * 5 / L + 2)); wide_ = np.stack([bp(pink(s, 8 + c), 300, 2600, 1) for c in (0, 1)], axis=1) * 1.1
    x = spread(fire * breath * .16 + low * .13) + wide_ * .5 * breath[:, None]; return wrap(sat(x, 3, .4), L)


def rain(r):
    s = 17.6; roof = bed(ROOF[0], s, .2, 180, 9000) + .5 * bed(ROOF[1], s, .3, 500, 12000); far = bed(ROOF[2], s, .3, 300, 7000); a, b = roof, np.roll(roof, n_of(5.3)); x = np.stack([a * .8 + far * .5, b * .8 + np.roll(far, n_of(3.1)) * .5], axis=1) * .1; return wrap(hp(bell(x, 2600, -3, .8), 160), 16., .95)


def works(r):
    """fans, belts, a big motor two halls away"""
    s = 25.6; L = 24.; t = np.arange(n_of(s)) / SR; fan = bed(SHOP[0], s, 1., 40, 2500) * .5 + bed(SHOP[1], s, .2, 30, 260) * .35; hum = sum(np.sin(2 * np.pi * f * t + p) * g for f, p, g in ((50, 0, .5), (100, 1, .8), (150, 2, .25), (200, .5, .3), (300, 1.7, .1))) * (1 + .2 * np.sin(2 * np.pi * t * 2 / L)); belt = bed(SHOP[2], s, .2, 200, 6000) * .18
    x = room(spread(fan * .1 + hum * .035 + belt * .08), FAR, -3, -5, False); return wrap(hp(x, 38), L, .85)


def hammer(r):
    """the drop hammer of the next hall: a floor that jumps, then the building answers"""
    x = mix([(layer(r, THUD, 1.2, .5, .05, cut=32, top=2600, half=.12, drive=6), 0, 0, 0), (layer(r, STEEL, .8, .42, .05, cut=120, top=3800, half=.1), 0, -2, 0), (layer(r, BANG, .5, .6, cut=40, top=2500, half=.08), 0, -4, 0), (thump(r, 110, 36, .9, .13, .05, 8), 0, -2, 0), (layer(r, SHEET, .5, .7, cut=500, top=4000, half=.1), .06, -14, 0)]); return done(lp(room(x, FAR, -7, -9), 5200, 1), -15)


def clang(r):
    x = mix([(layer(r, STEEL, 1.4, .7 + .5 * r.random(), .05, cut=200, half=.2), 0, 0, 0), (layer(r, CLASH, .8, .5 + .3 * r.random(), cut=600, half=.12), .002, -6, 0)] + ([(layer(r, STEEL, .8, 1., cut=300, half=.12), .28 + .2 * r.random(), -5, 0)] if r.random() < .5 else [])); return done(room(lp(x, 6500, 1), FAR, -5, -12), -20)


def hoist(r):
    """a chain hoist that runs for a moment"""
    n = 1.8 + r.random(); parts = [(layer(r, CHAIN, .22, .8 + .1 * r.random(), .06, cut=350, half=.035), i * (.085 + .012 * r.random()), -4 * r.random() - (4 if i % 2 else 0), 0) for i in range(int(n / .09))]; rat = clip(RATCHET)[n_of(3 + 9 * r.random()):][:n_of(n)]; rat = speed(rat, .8); x = mix(parts + [(even(fade(rat, .1, .3)), 0, -9, 0)]); return done(room(fade(lp(x, 5500, 1), .05, .4), FAR, -5, -9), -23)


def steam(r):
    x = tight(hp(clip(HISS[K % 4]), 300), -40); x = speed(x, .75 + .3 * r.random()); n = min(len(x), n_of(2.2)); x = x[:n]; air = bp(pink(2.6, int(r.integers(1e6))), 900, 11000, 1) * curve([(0, 0), (.03, 1), (.5, .55), (2.6, 0)], 2.6) ** 1.5; return done(room(fade(mix([(even(x), 0, 0, 0), (even(air), 0, -5, 0)]), .004, .5), NEAR, -9, -3), -23)


def groan(r):
    """steel under load"""
    a = (.7, 4.6, 7.1)[K % 3]; x = speed(part(HULL, a, a + 2.4), .62 + .08 * r.random()); x = bp(x, 55, 2600, 2)
    return done(room(fade(sat(even(x), 4), .35, 1.4), FAR, -3, -9), -24)


def pour(r):
    """white-hot steel runs into the mould and spits"""
    n = 4.5; a = tight(clip(SPIT[0]), -50)[:n_of(n)]; b = tight(clip(SPIT[1]), -50)[:n_of(n)]; low = lp(pink(n, int(r.integers(1e6))), 240, 2); e = curve([(0, 0), (.4, 1), (3, .8), (n, 0)], n); x = mix([(even(speed(a, .6 + .15 * r.random())), 0, -3, 0), (even(speed(b, .7)), .1, -6, 0), (even(low), 0, -3, 0)], n); return done(room(x * e[:len(x)], NEAR, -8, -3), -24)


def thunder(r):
    x = clip(STORM[K % 3], False); e = follow(x, .1, .4); i = int(np.argmax(e)); a = max(0, i - n_of(.7)); x = lp(x[a:a + n_of(6)], 900, 2); return done(fade(room(hp(x, 30), FAR, -8, -2), .1, 2.5), -19)


def hall_(r):
    """how the building answers. The game sends every loud sound through it"""
    x = hall(1.9, 11, 4200, .9); return fade(x / np.max(np.abs(x)) * gain(-1), 0, .3)


LOOPS = dict(furnace=-27, rain=-33, works=-30)     # loudness each one runs at
MAKE = dict(hall=1, furnace=1, rain=1, works=1, hammer=5, clang=6, hoist=3, steam=4, groan=3, pour=2, thunder=3)


def one(job):
    global K; name, K = job; k = K; r = rng([sum(map(ord, name)), k, 3]); x = (globals().get(name + '_') or globals()[name])(r)
    if name in LOOPS: x = x * gain(LOOPS[name] - lufs(x))
    save(f'{HOME}/out/place/{name}' + ('' if name in LOOPS else f'_{k + 1}') + '.wav', x); return name, k + 1, dict(report(x), lufs=round(lufs(x), 1))


if __name__ == '__main__':
    only = sys.argv[1:] or list(MAKE); jobs = [(n, k) for n in only for k in range(MAKE[n])]
    with Pool(3) as p:
        for n, k, m in p.imap(one, jobs): print(f'{n}_{k}', m['sec'], 's peak', m['peak'], 'loud', m['loud'], 'lufs', m['lufs'], 'attack', m['attack_ms'], 'fall', m['fall20_ms'], m['bands'], 'edge', m['edge'])
