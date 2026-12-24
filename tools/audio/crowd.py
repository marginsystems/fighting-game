"""The people on the walkways: sixty workers, mostly rough men, some metres behind the fight.

  murmur (loop)   they talk, wait, shift        chant, chant_mako, chant_sable (loops)   feet and steel on the railings, "hey" or the name of the one who leads, in the tempo of the fight music
  ooh   a heavy blow lands      gasp   something terrible      cheer   a good turn      roar   knock-out, finisher      boo   time runs out      clap   the end"""
import glob, sys
from multiprocessing import Pool
from dsp import *
from sources import clip
from hits import layer, STEEL, CLASH
from bodies import BOOT, THUD, PLATE
from place import NEAR, bed, wrap

BEAT = 40000 / SR                                                   # half-time beat of the fight music, 144 a minute
ANGRY = [150954, 316640, 25270, 333392]                             # fsd angry people
HANDS = [361551, 57587, 354037, 112254, 324186, 346684]             # fsd clapping
NEARBY = [(332306, 0.), (332304, 8.4), (332305, 4.9), (332300, 1.4), (332306, .7), (332305, 1.4), (332300, .7), (332304, 9.1)]           # fsd seven people who are happy, from which second on
MISS = [(237683, 3.5), (237683, 5.), (237682, 5.), (237682, 5.5), (237675, 2.5), (237675, 4.), (101314, 1.5), (237683, 4.), (237675, 3.)]           # fsd the best moments of a stadium that says ooh
LARGE = [(346689, 14.), (223745, 2.1), (397434, 2.1), (169944, .7), (267247, 3.5), (169233, 1.4), (257813, 0.), (99966, .7), (346689, 14.7), (169944, 0.)]    # fsd many of them
BREATH = [344415, 344407, 344417, 333402, 333396, 401333, 414213]   # fsd one person gasps
TALK = [60688, 354057, 22519, 60689, 267250, 338964]                # fsd people who wait and talk


def burst(r, ids, sec, lead=.12, k=(.8, .98), lo=130, hi=7500):
    """one group of people from where their shout begins"""
    x = clip(ids[int(r.integers(len(ids)))]); e = follow(x, .02, .25); top = np.max(e); near_ = np.nonzero(e > top * .5)[0]; i = int(near_[int(r.integers(len(near_) // 3 + 1))]); a = i
    while a > 0 and e[a] > top * .16 and i - a < n_of(1.2): a -= 240
    rate = k[0] + (k[1] - k[0]) * r.random(); y = x[max(0, a - n_of(lead * rate)):][:n_of(sec * rate + .05)]; y = speed(y, rate)[:n_of(sec)]; y = bp(pad(y, max(0, sec - len(y) / SR)), lo, hi, 1); return y / (np.std(y) + 1e-6) * .1


def people(r, ids, sec, groups=5, shape_=((0, 0), (.08, 1), (.5, .8), (1, 0)), k=(.8, .98), wet=-9, late=.12):
    out = np.zeros((n_of(sec), 2))
    for i in range(groups):
        x = burst(r, ids, sec, k=k) * gain(-3.5 * r.random()); s = int(r.integers(0, n_of(late) + 1)); x = np.r_[np.zeros(s), x][:len(out)]; pan = (i / max(1, groups - 1) * 2 - 1) * .85; a = (pan + 1) * np.pi / 4; out[:len(x), 0] += x * np.cos(a); out[:len(x), 1] += x * np.sin(a)
    e = curve([(t * sec, v) for t, v in shape_], sec) ** 1.4; x = room(out * e[:len(out), None], NEAR, wet, 0, True); return hp(bell(bell(x, 420, -2, .8), 2400, -2.5, .8), 140, 2)


def out_(x, loud, sec): return to_loud(press(fade(x[:n_of(sec)], .008, min(.6, sec * .3)), -20, 2.2, .02, .2), loud, .4, -3)
def ohs(r, sec, arc, many=2, k=(.94, 1.04), wet=-11):
    """a stadium that just misses: two real ones, left and right"""
    out = np.zeros((n_of(sec), 2)); W = [MISS[i] for i in r.permutation(len(MISS))[:many]]
    for i, w in enumerate(W):
        x = seg(w, sec, k[0] + (k[1] - k[0]) * r.random()) * gain(-2.5 * i); a = ((.55 - 1.1 * (i % 2)) * (1 if r.random() < .5 else -1) + 1) * np.pi / 4; d = int(SR * (.008 + .012 * r.random())); y = np.r_[np.zeros(d), x][:len(x)] * .4
        out += np.stack([x * np.cos(a) + y * np.sin(a), x * np.sin(a) + y * np.cos(a)], axis=1)
    return room(out * curve([(t * sec, v) for t, v in arc], sec)[:len(out), None], NEAR, wet, 0, True)


def ooh(r): return out_(ohs(r, 2., ((0, 0), (.08, 1), (.5, .8), (1, 0))), -21, 2.5)
def gasp(r):
    """thirty people pull in their breath, then some of them find a sound for it"""
    s = 2.; out = np.zeros((n_of(s), 2))
    for i in range(30):
        x = tight(clip(BREATH[int(r.integers(len(BREATH)))]), -28, .01, .5); x = speed(x, .76 + .3 * r.random())[:n_of(.9)]; x = lp(hp(x, 220), 5200 + 3000 * r.random(), 1); x = x / (np.max(follow(x, .01, .05)) + 1e-6) * .1 * gain(-9 * r.random()); at = n_of(min(.4, .02 + abs(.07 * r.normal()))); a = 1.8 * r.random() * np.pi / 4; m = min(len(x), len(out) - at); out[at:at + m, 0] += x[:m] * np.cos(a); out[at:at + m, 1] += x[:m] * np.sin(a)
    x = room(out, NEAR, -6, 0, True); y = ohs(r, 1.7, ((0, 0), (.09, .5), (.2, 1), (.5, .6), (1, 0)), 2, (.98, 1.08), -9); m = min(len(x), len(y)); x[:m] += y[:m] / np.std(y) * np.std(x[:n_of(.8)]) * gain(1); return out_(x, -21, 2.2)
def seg(where, sec, rate):
    n, a = where; x = speed(clip(n)[n_of(a):][:n_of(sec * rate + .05)], rate)[:n_of(sec)]; x = hp(pad(x, max(0, sec - len(x) / SR)), 140, 2); return x / np.std(x) * .1


def glad(r, sec, near_, large, wet, claps, arc):
    """people who are glad: a few close by, a larger crowd behind them, hands. Two or three groups are enough, many blur into booing, and slowed down they would sound angry"""
    N = [NEARBY[i] for i in r.permutation(len(NEARBY))[:near_]]; L = [LARGE[i] for i in r.permutation(len(LARGE))[:large]]; out = np.zeros((n_of(sec), 2)); m = near_ + large
    for i, (w, g) in enumerate([(w, 0) for w in N] + [(w, -2) for w in L]):
        x = seg(w, sec, .98 + .07 * r.random()) * gain(g - 2 * r.random()); a = (((i + .5) / m * 2 - 1) * .8 + 1) * np.pi / 4; d = int(SR * (.007 + .012 * r.random())); y = np.r_[np.zeros(d), x][:len(x)] * .35      # the other side hears it a moment later
        out += np.stack([x * np.cos(a) + y * np.sin(a), x * np.sin(a) + y * np.cos(a)], axis=1)
    y = people(r, HANDS, sec, 4, ((0, 0), (.16, .5), (.45, 1), (.8, .7), (1, 0)), (.95, 1.08), -10); k = min(len(out), len(y)); out[:k] += y[:k] / np.std(y) * np.std(out) * gain(claps)
    return room(out * curve([(t * sec, v) for t, v in arc], sec)[:len(out), None], NEAR, wet, 0, True)


def cheer(r): return out_(glad(r, 2.8, 1, 1, -11, -13, ((0, 0), (.05, 1), (.6, .85), (1, 0))), -21, 3.3)
def roar(r): return out_(glad(r, 5.6, 2, 2, -10, -11, ((0, 0), (.04, 1), (.5, .9), (.75, .55), (1, 0))), -16.5, 6.4)
def boo(r): return out_(people(r, ANGRY, 2.6, 5, ((0, 0), (.15, 1), (.5, .8), (1, 0)), (.78, .94)), -22, 3.2)
def clap(r): return out_(people(r, HANDS, 4.6, 5, ((0, 0), (.06, 1), (.5, .75), (1, 0)), (.88, 1.02), -11), -23, 5.2)


def murmur(r):
    s = 19.6; L = 18.; out = np.zeros((n_of(s), 2)); t = np.arange(len(out)) / SR
    for i, (n, k, g) in enumerate(((TALK[0], .96, 0), (TALK[1], .92, -3), (TALK[2], .94, -2), (TALK[3], .9, -5), (TALK[4], .97, -5), (TALK[0], .88, -3), (TALK[5], .92, -6))):
        x = bed(n, s * k + .2, .2, 120, 6500); x = np.roll(speed(x, k)[:len(out)], int(r.integers(len(out)))) * gain(g) * (1 + .3 * np.sin(2 * np.pi * t * (2 + i) / L + i * 1.7)); a = ((i / 6 * 2 - 1) * .9 + 1) * np.pi / 4; out[:len(x), 0] += x * np.cos(a); out[:len(x), 1] += x * np.sin(a)
    x = room(out * .05, NEAR, -9, 0, False); return wrap(hp(bell(x, 2200, -3, .7), 130, 2), L)


def shout(r, word, near):
    """one of them shouts, as a list of (sound, seconds from the beat): the first vowel lands on the beat, the second half of a name on the half beat, like everybody's"""
    F = sorted(glob.glob(f'{HOME}/takes/crowd/{word}_*.wav') or glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'takes', 'crowd', f'{word}_*.opus'))); x = load(F[int(r.integers(len(F)))]); e = follow(bp(x, 250, 3500, 1), .003, .014); top = e.max(); on = int(np.argmax(e > .3 * top)); k = .88 + .18 * r.random(); a = max(0, on - n_of(.17 if word == 'sable' else .07))
    air = 3000 + 1500 * r.random() if not near else 7500; loud = gain(-2 - 3 * r.random() if near else -9 - 8 * r.random()) * .1 / (np.std(x[on:on + n_of(.3)]) + 1e-6); clean = lambda y: bp(fade(speed(y, k), .004, .05), 190, air, 1) * loud
    if word == 'hey': return [(clean(x[a:a + n_of(.6)]), (a - on) / SR / k)]
    dip = on + n_of(.07) + int(np.argmin(e[on + n_of(.07):on + n_of(.32)])); two = dip + int(np.argmax(e[dip:dip + n_of(.2)] > .35 * e[dip:dip + n_of(.25)].max())); return [(clean(x[a:dip]), (a - on) / SR / k), (clean(x[dip:dip + n_of(.55)]), BEAT * .4 + (dip - two) / SR / k)]


def singing(r, word):
    """eight slow beats: feet and voices, steel, feet and voices, steel twice"""
    n = 8 * 40000; out = np.zeros((n, 2))
    def put(x, at, g, pan):
        a = (pan + 1) * np.pi / 4; i = (int(at * SR) + np.arange(len(x))) % n; np.add.at(out, (i, 0), x * gain(g) * np.cos(a)); np.add.at(out, (i, 1), x * gain(g) * np.sin(a))
    for b in (0, 2, 4, 6):
        for _ in range(14): put(layer(r, BOOT + THUD, .3, .6 + .3 * r.random(), .08, cut=60, top=1800, half=.04), b * BEAT + .02 * r.normal(), -20 - 5 * r.random(), 1.8 * r.random() - .9)
        for i in range(30):
            late, pan = .014 * r.normal(), 1.8 * r.random() - .9
            for x, at in shout(r, word, i < 9): put(x, b * BEAT + at + late, 0, pan)
    for b, many in ((1, 13), (3, 11), (3.5, 9), (5, 13), (7, 11), (7.5, 9)):
        for _ in range(many): put(layer(r, STEEL + CLASH + PLATE, .4, .55 + .5 * r.random(), .1, cut=250, top=5200, half=.05), b * BEAT + .018 * r.normal(), -20 - 6 * r.random(), 1.8 * r.random() - .9)
    m = len(NEAR); wet = np.stack([np.fft.irfft(np.fft.rfft(out[:, c]) * np.fft.rfft(np.r_[NEAR[:, c], np.zeros(max(0, n - m))][:n]), n) for c in (0, 1)], axis=1); wet *= np.std(out) / np.std(wet) * gain(-8); return hp(press(out + wet, -18, 2, .01, .15), 60, 2)


def chant(r): return singing(r, 'hey')
def chant_mako(r): return singing(r, 'mako')
def chant_sable(r): return singing(r, 'sable')


# many were made. These are the ones that a model which knows sounds by name takes for joy, awe and shock, not for anger
PICK = dict(cheer=(10, 17, 7, 14, 6, 13), roar=(7, 3, 8), ooh=(11, 5, 8, 7, 10, 15, 6), gasp=(5, 7, 3, 10, 8, 2))
LOOPS = dict(murmur=-33, chant=-24, chant_mako=-24, chant_sable=-24)
MAKE = dict(murmur=1, chant=1, chant_mako=1, chant_sable=1, ooh=7, gasp=6, cheer=6, roar=3, boo=2, clap=2)


def one(job):
    name, k = job; r = rng([seed(name), PICK[name][k] if name in PICK else k, 5]); x = globals()[name](r)
    if name in LOOPS: x = x * gain(LOOPS[name] - lufs(x))
    save(f'{HOME}/out/crowd/{name}' + ('' if name in LOOPS else f'_{k + 1}') + '.wav', x); return name, k + 1, dict(report(x), lufs=round(lufs(x), 1))


if __name__ == '__main__':
    only = sys.argv[1:] or list(MAKE); jobs = [(n, k) for n in only for k in range(MAKE[n])]
    with Pool(2) as p:
        for n, k, m in p.imap(one, jobs): print(f'{n}_{k}', m['sec'], 's peak', m['peak'], 'loud', m['loud'], 'lufs', m['lufs'], 'attack', m['attack_ms'], 'fall', m['fall20_ms'], m['bands'], 'edge', m['edge'])
