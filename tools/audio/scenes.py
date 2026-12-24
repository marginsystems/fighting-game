"""Supers and finishers: what the camera is close to. src/audio/scene.js plays them on the named cues of a scene.

  time      swell (rises, ends on the blow), boom, whip (a limb crosses the camera), freeze (the world stops), release (it goes on), heart (loop), ring
  blades    draw, slide and sheathe (the guard closes), line (a thin cut), cut (the last quiet one), open (all cuts at once), gore, drops (hanging rain she walks through)
  machines  gears (loop), jam, grind, sparks, crane, rise, latch, finger (she snaps her fingers in the silence), press (the drop hammer lands)
  furnace   hook, drag, door, blaze, fists (from inside), bell (knuckles on the casting), burst
  bodies    snap (bones, seen from inside), stomp (one step in the silence), grab (a hand closes on leather), wrap (the chain runs round a body and bites)"""
import sys
from multiprocessing import Pool
from dsp import *
from sources import clip, part
from hits import LIGHT, layer, thump, even, glue, done, mono, swing, tail, SWISH, SWIPE, STEEL, CLASH, CHAIN, BANG, BONE, CRUNCH, WET, FIST, SLAP, CLOTH
from bodies import THUD, BUMP, SHEET, WATER, SLIDE, SCRAPE, BOOT, PLATE, JACKET
from place import FAR, NEAR, FIRE, RATCHET, HISS, bed, spread
import dsp

BLAST = [394128, 430977, 186951, 361592]           # fsd explosions
GLASS = [173601, 173611, 378321, 321139, 389804]   # fsd glass that breaks
DRIP = [(395181, t) for t in (.89, 2.515, 5.735, 8.94)]      # fsd single drops out of a tap, and when
HOWL = [121677, 391752]                            # fsd steel dragged over steel, screaming
COG = [315753, 336328]                             # fsd gears that run
GONG = 411574                                      # fsd a gong struck with steel
DRAW = [(394338, 0, .57), (245204, 5.78, 6.35)]     # fsd a sword, a machete leaves its sheath
EDGE = [(245204, .17, .5), (245204, 2.69, 3.1), (245204, 4.48, 4.9), (211190, .14, .4), (211190, 1.7, 2.), (211190, 3.1, 3.4)]      # fsd steel along steel, short
FINGER = [361761, 361764, 361747]                   # fsd fingers that snap
GRIND = [386097, 386136]                           # fsd steel on a grinder
LOAD = [429130]                                    # fsd steel under load
K = 0                                              # which variation is being made


def mix(parts, sec=None): return dsp.mix(parts, sec, any(p[0].ndim == 2 or p[3] for p in parts))      # stereo as soon as one part is
def end(x, loud, top=-1.5): return to_loud(fade(hp(x, 28), .008, .008), loud, top=top)      # for sounds that stop on their loudest moment
def ramp(sec, k=2.): return (np.arange(n_of(sec)) / n_of(sec)) ** k
def at_sides(x, y): return np.stack([x[:min(len(x), len(y))], y[:min(len(x), len(y))]], axis=1)
def scatter(r, make, n, a, b, db=0., late=1.4): return [(make(), a + (b - a) * r.random() ** late, db - 6 * r.random(), 1.7 * r.random() - .85) for _ in range(n)]


def blast(r, sec, tune, spread_=.07, **more):
    """an explosion without its slow start: it begins where it is nearly at full level"""
    x = layer(r, BLAST, sec + .4, tune, spread_, **{**more, 'half': None}); e = follow(x, .003, .05); i = int(np.argmax(e > .6 * e.max())); x = fade(x[max(0, i - n_of(.003)):][:n_of(sec)], .002, .05); return x * decay(len(x) / SR, more.get('half', .2), .0005)[:len(x)]


# time
def swell(r):
    s = 1.05 + .4 * K; steel = reverse(room(layer(r, STEEL, .7, .62, cut=220, half=.16), NEAR, -4, 0)[:n_of(s)]); plate = reverse(room(layer(r, CLASH, .4, .55, cut=900, half=.08), FAR, 0, -8)[:n_of(s)]); air = sweep_lp(pink(s, int(r.integers(1e6)), True), 260, 9000, 2.2)
    x = mix([(steel, 0, 0, 0), (plate, 0, -5, 0), (air / np.std(air) * .12, 0, 0, 0), (tone(s, 31, 74, s * .8) * .4, 0, -15, 0)], s); return end(sat(shape(x, ramp(s, 1.7)[:len(x)]), 4), -13.5)


def boom(r):
    x = mix([(thump(r, 132, 33, 1.8, .27, .06, 11), 0, -5, 0), (layer(r, BLAST, 1.5, .82, .08, cut=32, top=5200, half=.2, drive=7), 0, -1, 0), (layer(r, THUD, 1.2, .52, cut=45, top=2600, half=.18, drive=5), 0, -3, 0), (layer(r, STEEL, 1., .42, cut=130, top=5500, half=.14), .002, -2, 0), (layer(r, BANG, .4, .72, cut=220, top=9000, half=.05, drive=5), 0, 1.5, 0)])
    return done(tail(glue(shelf(x, 85, -4, False), 6, -13, 3.2, 2.5), -14, 1.2), -8.5)


def whip(r):
    a = swing(r, SWISH + SWIPE, .5, .5, 130, 2200, .5); b = swing(r, SWISH, .44, .8, 700, 5200, .5); t = np.arange(len(a)) / len(a); bend = np.cumsum(1.18 - .42 / (1 + np.exp(-(t - .5) * 16))); a = np.interp(bend, np.arange(len(a)), a, right=0.); x = mix([(a, 0, 0, 0), (b, .02, -7, 0)]); return done(sat(hp(x, 55), 4), -14)


def freeze(r):
    """rain and fire are played slower and slower until every drop hangs in the air"""
    s = 2.1; n = n_of(s); t = np.arange(n) / SR; v = np.clip(1 - t / .95, 0, 1) ** 1.6; at = np.cumsum(v) + n_of(3 + 5 * K); rainy, fire = (load(f'{HOME}/out/place/{k}.wav', False) for k in ('rain', 'furnace')); x = np.stack([np.interp(at, np.arange(len(rainy)), rainy[:, c]) * 5 + np.interp(at, np.arange(len(fire)), fire[:, c]) * 2.4 for c in (0, 1)], axis=1) * np.minimum(1, v * 6)[:, None]
    glass = sum(at_sides(np.sin(2 * np.pi * f * t + 3 * i), np.sin(2 * np.pi * f * 1.003 * t + 5 * i)) * g for i, (f, g) in enumerate(((1870, .3), (2793, .5), (4186, .6), (5588, .4), (7459, .25)))) * (np.clip((t - .3) / .5, 0, 1) * np.exp(-np.maximum(0, t - .8) * 2.6) * (1 + .35 * np.sin(2 * np.pi * 5.1 * t)))[:, None] * .035
    x = mix([(x, 0, 0, 0), (glass, 0, 0, 0), (even(tone(1.5, 92, 24, .42) * decay(1.5, .3, .02)), .03, -5, 0), (even(reverse(layer(r, CLASH, .35, .5, cut=700, half=.08))), 0, -11, 0)], s); return done(room(fade(x, .004, .5), NEAR, -13, 0, False), -14.5)


def release(r):
    """every drop falls at once"""
    s = 1.9; at = .16; fall = scatter(r, lambda: layer(r, WATER, .18, .7 + .7 * r.random(), .1, cut=500, half=.03), 34, at, at + .6, -9, 2.); air = sweep_lp(pink(s, int(r.integers(1e6)), True), 9000, 900, .5); e = curve([(0, 0), (at, 1), (.5, .5), (s, 0)], s)[:len(air)]
    x = mix(fall + [(air / np.std(air) * .1 * e[:, None], 0, -2, 0), (thump(r, 120, 40, 1.1, .15, .05, 8), at, -3, 0), (layer(r, BLAST, .8, 1.1, cut=60, top=4000, half=.1), at, -5, 0), (even(reverse(layer(r, STEEL, at, 1., cut=600, half=.05))), 0, -7, 0)], s); return done(room(x, NEAR, -13, 0, False), -11)


def heart(r):
    """four beats, heard from inside the chest"""
    x = np.zeros(n_of(4.8))
    for b in range(4):
        for at, g, f in ((0, 0, 1), (.3, -4.5, 1.16)): y = mix([(thump(r, 74 * f, 41 * f, .3, .055, .04, 13), 0, 0, 0), (lp(layer(r, FIST, .16, .55, cut=110, half=.045), 700), 0, 1, 0)]) * gain(g); i = n_of(b * 1.2 + at + .02); x[i:i + len(y)] += y[:len(x) - i]
    return to_loud(lp(shelf(sat(x, 12), 95, -8, False), 1100, 1), -19, top=-3)


def ring(r): t = np.arange(n_of(3.2)) / SR; return sum(np.sin(2 * np.pi * f * t + p) * g for f, p, g in ((3140, 0, .6), (3157, 1, .5), (6290, 2, .25))) * np.clip(t / .06, 0, 1) * np.exp(-t * 1.25) * fade(np.ones(len(t)), .01, .4) * .034


# blades
def line(r):
    n, a, b = EDGE[K]; x = part(n, a, b); x = hp(tight(x, -30, .004), 1500, 2); x = speed(x, 1.25 + .2 * r.random())[:n_of(.24)]; x = x * decay(len(x) / SR, .07, .0005, .02)
    return done(shelf(mix([(even(x), .012, 0, 0), (swing(r, SWISH, .2, 1.5, 3000, 11000, .4), 0, -5, 0), (layer(r, CLOTH, .1, 1.5, cut=2200, half=.02), .02, -9, 0)]), 8500, -6), -19)


def cut(r):
    """no force at all, only the edge"""
    k = 1 + .04 * (2 * r.random() - 1); sing = sum(tone(1.4, f * k, phase=i) * decay(1.4, h, .004) * g for i, (f, h, g) in enumerate(((2217, .22, .5), (3322, .3, .9), (4699, .2, .7), (6645, .13, .5), (9397, .06, .3))))
    x = mix([(even(sing), .012, -5, 0), (layer(r, SCRAPE, .5, 1.3, cut=2500, half=.1), 0, 0, 0), (layer(r, CLASH, .4, 1.4, cut=3500, half=.05), .004, -5, 0), (layer(r, CLOTH, .16, 1.1, cut=900, half=.03), .01, -9, 0), (thump(r, 96, 48, .5, .07, .05, 5), .015, -7, 0)]); return done(tail(x, -10, .9), -12)


def open_(r):
    s = 2.4; x = mix(scatter(r, lambda: layer(r, SCRAPE + CLASH, .24, 1.3 + .5 * r.random(), .1, cut=2600, half=.04), 26, 0, .3, -5) + scatter(r, lambda: layer(r, WET + CRUNCH, .3, .6 + .5 * r.random(), .1, cut=250, half=.06), 14, .03, .42, -2) + scatter(r, lambda: layer(r, WATER, .3, .5 + .5 * r.random(), .1, cut=300, half=.06), 16, .12, 1.3, -10, 1.8) +
                    [(layer(r, SLAP, .3, .6, cut=150, half=.07, drive=6), .02, 1, 0), (thump(r, 170, 40, 1.1, .15, .05, 11), .02, -5, 0), (layer(r, BLAST, 1., 1., cut=80, top=6000, half=.12, drive=6), .02, -3, 0)], s); return done(room(glue(x, 5, -13, 3), NEAR, -15, 0, False), -8)


def gore(r):
    x = mix([(layer(r, WET, .3, .62, .1, cut=160, half=.09, drive=5), 0, 0, 0), (layer(r, WET, .3, .85, .1, cut=400, half=.07), .05, -2, 0), (layer(r, CRUNCH, .3, .55, cut=250, half=.07), .02, -4, 0), (layer(r, WATER, .4, .5, cut=200, half=.1), .09, -5, 0), (layer(r, CLOTH, .3, .6, cut=300, top=5000, half=.09), 0, -8, 0), (thump(r, 130, 60, .25, .04, .03, 6), 0, -5, 0)]); return done(mono(glue(x, 5)), -12.5)


def draw(r):
    """slowly, right beside the ear"""
    n = DRAW[0][0]; s = 1.25; x, low = (hp(speed(part(n, 0, 1.6 * k), k)[:n_of(s)], 350, 2) for k in (.92, .46)); x = pad(x, max(0, s - len(x) / SR)); low = pad(low, max(0, s - len(low) / SR))
    return done((shelf(even(x), 7500, -9) * .6 + even(low) * .7) * curve([(0, .1), (.12, .4), (.48, 1), (.64, .5), (s, 0)], s), -19)


def slide(r):
    """the blade goes home, still open at the end: sheathe closes it"""
    n, a, b = DRAW[0]; s = .42; x = reverse(part(n, a, b)); x = speed(x, len(x) / SR / s)[:n_of(s)]; low = reverse(part(n, a, b)); low = speed(low, .5)[:n_of(s)]; return end((shelf(even(hp(x, 700, 2)), 7000, -9) + even(hp(low, 400, 2)) * .8) * curve([(0, 0), (.12, .16), (.3, .45), (s, 1)], s)[:len(x)], -23, -4)


def sheathe(r):
    """the last finger of steel, then the guard closes it"""
    n, a, b = DRAW[K]; s = .075; tip = speed(reverse(part(n, a, b))[-n_of(s * 1.15):], 1.15)[:n_of(s)]; tip = shelf(hp(tip, 700, 2), 7000, -5) * curve([(0, 0), (.02, 1), (s, .3)], s)[:len(tip)]; ping = speed(part(GONG, .178, .9), .84); ping = ping * decay(len(ping) / SR, .05, .0005)[:len(ping)]
    x = mix([(even(tip), 0, -3, 0), (layer(r, STEEL, .2, 1.15, cut=500, half=.018), s - .012, 0, 0), (layer(r, FIST, .14, 1.1, cut=130, top=1800, half=.025), s - .012, -1, 0), (even(ping), s - .01, -15, 0)]); return done(mono(tail(x, -17, .6)), -15)


def grab(r): return done(mono(glue(mix([(layer(r, FIST, .16, .85, cut=110, top=3500, half=.035), 0, 0, 0), (layer(r, CLOTH, .3, .75, cut=250, half=.07), .004, -2, 0), (layer(r, JACKET, .4, .8, cut=300, half=.11), .03, -3, 0), (layer(r, SLAP, .1, .7, cut=300, top=4000, half=.02), 0, -7, 0), (thump(r, 120, 65, .2, .035, .02, 6), 0, -5, 0)]), 3)), -16.5)


def wrap(r):
    links, t = [], 0
    for i in range(7): links.append((layer(r, CHAIN, .2, .85 + .05 * i, .08, cut=500, half=.03), t, -6 + .8 * i, 0)); t += .068 * .8 ** i
    return done(mono(tail(glue(mix(links + [(layer(r, STEEL, .3, .85, cut=250, half=.04), 0, -3, 0), (layer(r, FIST, .2, .8, cut=90, half=.05, drive=4), 0, -1, 0), (layer(r, CLOTH, .2, .8, cut=300, half=.05), 0, -4, 0), (layer(r, CHAIN, .5, .7, cut=300, half=.1), t, 1, 0), (layer(r, STEEL, .4, .66, cut=200, half=.05), t, -2, 0), (thump(r, 115, 56, .3, .05, .03, 6), t, -4, 0)]), 4), -18, .5)), -12.5)


def drops(r):
    """a drop that hangs in the air is touched: small, clear, close"""
    n, a = DRIP[K]; x = part(n, a - .004, a + .3); x = speed(x, (1.5, 1.9, 1.72, 2.2)[K]); x = hp(x, 700, 2) * decay(len(x) / SR, .07, .0005, .03)
    return done(mix([(even(x), 0, 0, 0), (even(hp(speed(x, 1.5), 1500)), .045 + .03 * r.random(), -11, 0)]), -24)


# machines
def gears(r):
    """two big wheels, three teeth a second, one tooth is worn"""
    n = n_of(4.); x = np.zeros(n); low = lp(pink(5.5, 4), 110, 2); low = loop(low / np.std(low), 4., 1.5); cog = speed(clip(COG[1])[n_of(.5):n_of(4.6)], .74); cog = loop(bp(cog, 90, 5200, 1), 4., 1.2); cog = cog / np.std(cog)
    for i in range(12):
        y = mix([(layer(r, THUD + BUMP, .4, .8, .04, cut=60, top=1800, half=.05), 0, -2, 0), (layer(r, STEEL, .3, .5, .05, cut=180, top=3800, half=.035), 0, -3 if i % 4 else 1, 0), (layer(r, CHAIN, .2, .7, cut=700, top=5000, half=.03), .16, -13, 0)]) * gain(-2 * r.random()); at = (n_of(i / 3 + .004 * r.normal()) + np.arange(len(y))) % n; np.add.at(x, at, y)
    return to_loud(sat(x + (low * .05 + cog * .045) * (1 + .4 * np.sin(2 * np.pi * 3 * np.arange(n) / n)), 4), -17, top=-3)


def squeal(r, s, a, b, wob=7.):
    """steel that slips on steel: a creak bent from pitch a to pitch b"""
    x = clip(LOAD[0]); t = np.arange(n_of(s)) / SR; k = a * (b / a) ** (t / s) * (1 + .05 * np.sin(2 * np.pi * wob * t) + .03 * np.sin(2 * np.pi * 2.3 * wob * t)); at = np.cumsum(k) + int(r.integers(max(1, len(x) - int(np.sum(k)) - 2))); return bp(np.interp(at, np.arange(len(x)), x), 180, 7500, 1)


def jam(r):
    s = 2.7; t = np.arange(n_of(s)) / SR; f = 58 * np.exp(-t * .22) * (1 + .06 * np.sin(2 * np.pi * 5.5 * t)); motor = sat(np.sin(2 * np.pi * np.cumsum(f) / SR) + .5 * np.sin(4 * np.pi * np.cumsum(f) / SR + 1), 14) * (.75 + .25 * np.sin(2 * np.pi * np.cumsum(5 + 5 * t) / SR)); motor = lp(motor, 1400, 1)
    bites = [(layer(r, STEEL + THUD, .5, .55 + .2 * r.random(), .05, cut=90, top=5000, half=.06, drive=5), a, -1 - 3 * r.random(), .5 * r.random() - .25) for a in (0, .11, .34, .72, 1.15, 1.9)]
    howl = hp(speed(part(HOWL[0], 1., 3.7), .82), 160)[:n_of(s)]; teeth = hp(speed(part(HOWL[1], .12, 1.9), .64), 140)[:n_of(s)]; low = hp(speed(part(LOAD[0], .5, 1.95), .5), 90)[:n_of(s)]
    x = mix(bites + [(even(howl), .06, -2, .3), (even(teeth), .02, -4, -.35), (even(low), 0, -1, 0), (even(motor), 0, -10, 0), (layer(r, CRUNCH + BONE, .4, .55, cut=200, half=.08, drive=6), 0, 0, 0)], s); e = curve([(0, .8), (.2, .75), (2.1, 1), (s, 0)], s); return done(room(shape(sat(x, 4), e[:len(x)]), NEAR, -12, 0, False), -11)


def grind(r):
    """the machine wins: a motor that takes the load again after every tooth, steel that howls, and seven bites"""
    s = 2.7; at = (0, .42, .8, 1.13, 1.42, 1.67, 1.9); t = np.arange(n_of(s)) / SR; load = sum(np.exp(-np.maximum(0, t - a) * 7) * (t >= a) for a in at); f = 62 - 17 * np.clip(load, 0, 1); bites = []
    for a in at: bites += [(layer(r, CRUNCH, .4, .5 + .2 * r.random(), .05, cut=130, half=.08, drive=6), a, 1, 0), (layer(r, BONE, .3, .55 + .3 * r.random(), .05, cut=250, half=.05, drive=5), a + .02, -2, 0), (layer(r, STEEL + THUD, .4, .5 + .2 * r.random(), .05, cut=80, top=4500, half=.07, drive=5), a, 0, .5 * r.random() - .25)]
    phase = 2 * np.pi * np.cumsum(f) / SR; motor = sat(np.sin(phase) + .6 * np.sin(2 * phase + 1) + .3 * np.sin(5 * phase), 14) * (.8 + .2 * np.sin(2 * np.pi * 13 * t)); long = lambda x: np.tile(x, int(np.ceil(n_of(s) / len(x))) + 1)[:n_of(s)]
    cogs = hp(long(speed(clip(COG[0]), .5)[n_of(.2):n_of(2.9)]), 120); howl = hp(speed(part(HOWL[1], .12, 1.9), .52), 150)[:n_of(s)]; low = hp(speed(part(LOAD[0], .5, 1.95), .5), 90)[:n_of(s)]
    x = mix(bites + [(even(motor), 0, -5, 0), (even(cogs), 0, -3, .25), (even(howl), .02, -8, -.35), (even(low), 0, -5, .1)], s); e = curve([(0, 1), (1.9, .9), (2.2, .5), (s, 0)], s)[:len(x), None]
    return done(mono(tail(glue(x * e, 6, -14, 3.4), -15, 1.)), -8.5)


def sparks(r):
    def rain_(seed):
        x = bp(speed(clip(GRIND[K % 2]), .9 + .3 * r.random()), 2500, 14000, 1); x = pad(x, 1.4)[:n_of(1.4)]; q = np.zeros(n_of(1.4)); w = rng(seed)
        for _ in range(110): i = int(1.3 * w.random() ** 1.7 * SR); m = 60 + int(w.integers(260)); q[i:i + m] += (w.standard_normal(m) * np.exp(-np.arange(m) / (m / 5)))[:len(q) - i] * w.random() ** 2
        return x / (np.std(x) + 1e-9) * .09 * np.exp(-np.arange(len(x)) / SR * 5) + hp(q, 3000) * .5
    return done(shelf(fade(at_sides(rain_(K * 7 + 1), rain_(K * 7 + 2)), .002, .3), 9000, -7), -19)


def crane(r):
    s = 3.2; rat = speed(clip(RATCHET)[n_of(2):], .72)[:n_of(s)]; hum = sat(sum(np.sin(2 * np.pi * f * np.arange(n_of(s)) / SR + f) / (i + 1) for i, f in enumerate((49, 98.6, 147, 197))), 6); x = mix([(even(hum), 0, -11, 0), (even(rat), 0, -1, 0), (even(squeal(r, s, .3, .36, 1.1)), 0, -8, 0)] + [(layer(r, CHAIN, .25, .75, cut=300, half=.04), .2 + i * .19, -4 - 3 * r.random(), 0) for i in range(15)], s); e = curve([(0, 0), (.15, 1), (2.7, 1), (s, 0)], s); return done(mono(lp(x, 6500, 1)) * e[:len(x)], -18.5)


def rise(r):
    """the hammer is wound up, each tooth a little higher"""
    s = 2.3; teeth = [(layer(r, STEEL, .3, .6 + i * .03, .02, cut=200, top=5000, half=.03), .05 + i * .155, -3 + i * .15, 0) for i in range(13)]; hiss = tight(hp(clip(HISS[2]), 500), -40)[:n_of(s)]; x = mix(teeth + [(even(squeal(r, s, .3, .62, 2.)), 0, -6, 0), (even(hiss), .1, -11, 0), (even(tone(s, 40, 82, 1.6)), 0, -16, 0)], s); e = curve([(0, .4), (s - .1, 1), (s, 0)], s); return done(mono(sat(x, 3)) * e[:len(x)], -16)


def latch(r): return done(mono(glue(mix([(layer(r, STEEL, .4, .62, cut=160, half=.045), 0, 0, 0), (layer(r, THUD, .3, 1.1, cut=80, top=2500, half=.04), 0, -1, 0), (layer(r, BOOT, .2, .8, cut=70, half=.04), 0, -1, 0), (layer(r, CLASH, .3, .6, cut=900, half=.04), .07, -7, 0), (thump(r, 130, 62, .25, .04, .03, 6), 0, -5, 0)]), 4)), -12)


def finger(r):
    """she snaps her fingers in the silence: close and dry, and then the whole hall answers"""
    x = speed(tight(clip(FINGER[K]), -40, .002), .9); x = fade(x[:n_of(.16)], .0005, .1); x = mix([(x / peak(x) * .8, 0, 0, 0), (layer(r, FIST, .1, 1.5, cut=250, half=.012), 0, -11, 0)], 2.2)
    return done(room(hp(sat(x, 2), 160), FAR, -9, 0, False), -17)


def press_(r):
    """tons of steel, then a floor that jumps"""
    x = mix([(layer(r, BANG, .7, .62, cut=55, top=9000, half=.11, drive=9), 0, 4, 0), (blast(r, 1.3, .7, cut=34, top=5000, half=.13, drive=6), 0, 1, 0), (layer(r, THUD, 1.3, .45, cut=40, top=2600, half=.1, drive=6), 0, -1, 0), (layer(r, STEEL, 1.3, .36, cut=80, top=5500, half=.16, drive=4), 0, 0, 0), (layer(r, BONE, .4, .5, cut=300, half=.09, drive=7), .006, 1, 0), (layer(r, CRUNCH, .5, .45, cut=250, half=.1, drive=5), .02, -1, 0), (layer(r, WET, .4, .5, cut=300, half=.09), .025, -3, 0),
             (thump(r, 180, 33, 1.1, .11, .045, 8), 0, -1, 0), (layer(r, SHEET, .8, .7, cut=500, half=.14), .1, -10, 0), (layer(r, CHAIN, .6, .6, cut=500, half=.12), .16, -11, 0)]); return done(tail(glue(shelf(x, 75, -4, False), 7, -12, 3.4, 3), -13, 1.3), -5.8, -.8)


# furnace
def hook(r):
    x = mix([(swing(r, SWISH, .4, .62, 250, 3000, .7), 0, -5, 0), (layer(r, CHAIN, .4, 1.1, cut=900, half=.14), .02, -8, 0), (layer(r, CHAIN, .35, .95, cut=900, half=.1), .16, -7, 0), (layer(r, STEEL, .4, .9, cut=300, half=.05), .35, 0, 0), (layer(r, WET, .2, .8, cut=400, half=.05), .352, -4, 0), (layer(r, FIST, .2, .8, cut=80, half=.05, drive=4), .35, -1, 0), (layer(r, CHAIN, .45, .7, cut=300, half=.09), .4, -1, 0), (layer(r, CLASH, .3, .6, cut=1000, half=.05), .41, -8, 0)]); return done(mono(glue(x, 4)), -12)


def drag(r):
    s = 2.4; x = bp(pink(s, int(r.integers(1e6))), 160, 2400, 1); w = 1 + .7 * lp(noise(s, 5), 7, 1) / .01 * .06; soles = [(layer(r, SLIDE, .4, .6 + .2 * r.random(), .1, cut=110, half=.13), i * .3 + .06 * r.random(), -3 - 3 * r.random(), 0) for i in range(7)]; links = [(layer(r, CHAIN, .3, .8 + .3 * r.random(), .08, cut=500, half=.06), i * .17 + .08 * r.random(), -7 - 6 * r.random(), 0) for i in range(13)]
    plate = [(layer(r, PLATE, .3, .7, cut=80, half=.05), .1 + i * .55, -7, 0) for i in range(4)]; e = curve([(0, 0), (.12, 1), (2., .85), (s, 0)], s); y = mix([(even(x * w), 0, -9, 0)] + soles + links + plate, s); return done(mono(sat(y, 3)) * e[:len(y)], -15.5)


def door(r):
    x = mix([(layer(r, THUD, 1.2, .55, cut=40, half=.17, drive=6), 0, 1, 0), (layer(r, BUMP, .9, .6, cut=45, top=5000, half=.13, drive=5), 0, 0, 0), (layer(r, STEEL, .9, .45, cut=120, top=5500, half=.12), 0, -2, 0), (layer(r, BANG, .3, .75, cut=150, half=.05, drive=5), 0, -1, 0), (thump(r, 130, 38, 1.1, .16, .05, 10), 0, -1, 0), (layer(r, SHEET, .6, .8, cut=400, half=.12), .02, -7, 0), (layer(r, STEEL, .4, .7, cut=250, half=.04), .44, -4, 0), (layer(r, CLASH, .3, .55, cut=600, half=.04), .47, -9, 0)]); return done(tail(glue(shelf(x, 75, -2, False), 5, -13, 3), -11, 1.2), -8.5)


def blaze(r):
    s = 2.8; f = bed(FIRE[1], s, .3 + K, 60, 9000) + .7 * bed(FIRE[0], s, 2. + K, 50, 3000); e = curve([(0, 0), (.09, 1), (.5, .7), (1.5, .5), (s, 0)], s); g = pink(s, 31 + K, True); x = mix([(layer(r, LIGHT, 1.4, .8, cut=35, half=.28, drive=5), 0, 0, 0), (layer(r, BANG, .4, .6, cut=100, half=.06), .01, -5, 0), (spread(even(f * e[:len(f)])), 0, -1, 0), (bp(g, 400, 5000, 1) / np.std(g) * .06 * e[:len(g), None], 0, -3, 0), (thump(r, 90, 36, 1.2, .2, .08, 7), .02, -4, 0)], s); return done(fade(sat(x, 4), .003, .6), -12.5)


def fists(r): x = mix([(lp(layer(r, FIST, .3, .7, cut=60, half=.05, drive=4), 1300), 0, -2, 0), (lp(layer(r, BUMP, .5, .85, cut=60, half=.08), 2200), 0, 0, 0), (layer(r, SHEET, .45, .8, cut=350, top=3800, half=.07), .004, -3, 0), (layer(r, STEEL, .3, .5, .08, cut=260, top=2600, half=.035), .012, -9, 0), (thump(r, 115, 66, .2, .035, .02, 6), 0, -7, 0)]); return done(mono(x), -14)


def bell(r):
    """he knocks on what is left of the loser: a hollow casting of steel, a little out of round"""
    s = 3.8; k = .3 + .034 * K; hit = part(GONG, .175, 3.2); a, b = (speed(hit, k * d)[:n_of(s)] for d in (1, 1.006)); m = min(len(a), len(b)); hollow = lp(layer(r, THUD, 1.2, .7, cut=70, half=.16), 1800)
    x = mix([(even(at_sides(a[:m], b[:m])), 0, 0, 0), (at_sides(hollow, hollow), 0, -5, 0), (layer(r, STEEL, .4, .8, cut=300, half=.03), 0, -5, 0), (layer(r, FIST, .15, 1.2, cut=200, half=.025), 0, -4, 0)], s); return done(room(fade(sat(hp(x, 60), 3), .0008, .9), NEAR, -12, 0, False), -11)


def burst(r):
    s = 2.4; bits = scatter(r, lambda: layer(r, GLASS, .5, .5 + .4 * r.random(), .1, cut=300, half=.08), 9, 0, .5, -3) + scatter(r, lambda: layer(r, STEEL + CLASH, .4, .8 + .8 * r.random(), .1, cut=500, half=.04), 18, .15, 1.7, -8, 1.2); x = mix(bits + [(layer(r, BANG, .6, .8, cut=80, half=.08, drive=8), 0, 2, 0), (blast(r, 1.2, .95, cut=40, top=7000, half=.16, drive=7), 0, 0, 0), (layer(r, STEEL, .9, .5, cut=120, half=.12, drive=3), 0, -1, 0), (thump(r, 160, 38, 1.2, .16, .05, 11), 0, -5, 0)], s); return done(room(glue(shelf(x, 80, -2, False), 5, -13, 3, 3), NEAR, -14, 0, False), -7.5)


# bodies
def snap(r):
    x = mix([(layer(r, BONE, .4, .5, .08, cut=200, half=.07, drive=8), 0, 2, 0), (layer(r, BONE, .3, .72, .08, cut=400, half=.05, drive=5), .022, 0, 0), (layer(r, BONE, .25, .95, .1, cut=700, half=.04), .06 + .03 * r.random(), -6, 0), (layer(r, CRUNCH, .5, .48, cut=250, half=.12, drive=5), .02, -1, 0), (layer(r, WET, .35, .55, cut=200, half=.09), .03, -5, 0), (layer(r, BANG, .2, .7, cut=120, top=5000, half=.03, drive=5), 0, -3, 0), (thump(r, 150, 46, .7, .1, .04, 10), 0, -6, 0), (thump(r, 58, 34, .8, .14, .1, 4), .02, -13, 0)]); return done(mono(tail(glue(shelf(x, 80, -3, False), 6, -13, 3.4, 3), -18, .4)), -8.5)


def stomp(r): return done(mono(tail(glue(mix([(layer(r, BOOT, .3, .62, cut=45, half=.06), 0, 0, 0), (layer(r, PLATE, .5, .55, cut=55, half=.09), 0, -1, 0), (thump(r, 100, 44, .45, .07, .035, 7), 0, -3, 0), (layer(r, STEEL, .4, .42, cut=200, top=3500, half=.06), .003, -9, 0), (layer(r, CHAIN, .3, .9, cut=1500, half=.06), .06, -17, 0)]), 4), -10, .7)), -15)


MAKE = dict(draw=1, slide=1, grab=4, wrap=2, swell=3, boom=3, whip=4, freeze=1, release=1, heart=1, ring=1, line=6, cut=2, open=1, gore=3, sheathe=2, drops=4, gears=1, jam=1, grind=1, sparks=2, crane=1, rise=1, latch=2, finger=2, press=1, hook=2, drag=1, door=2, blaze=2, fists=4, bell=2, burst=1, snap=5, stomp=2)
LOOPS = ('heart', 'gears')


def one(job):
    global K; name, K = job; k = K; r = rng([seed(name), k, 9]); x = (globals().get(name + '_') or globals()[name])(r); save(f'{HOME}/out/scenes/{name}' + ('' if name in LOOPS else f'_{k + 1}') + '.wav', x); return name, k + 1, dict(report(x), ch=x.ndim)


if __name__ == '__main__':
    only = sys.argv[1:] or list(MAKE); jobs = [(n, k) for n in only for k in range(MAKE[n])]
    with Pool(2) as p:
        for n, k, m in p.imap(one, jobs): print(f'{n}_{k}', m['ch'], m['sec'], 's peak', m['peak'], 'loud', m['loud'], 'attack', m['attack_ms'], 'fall', m['fall20_ms'], m['bands'], 'edge', m['edge'])
