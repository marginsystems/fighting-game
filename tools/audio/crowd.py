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
OOH = [101309, 101312, 101313, 101314, 237684, 237683, 237675]      # fsd a stadium just misses
SHOCK = [150960, 150961, 150963, 264376, 101312, 196320]            # fsd shocked crowds
CHEER = [397434, 130568, 426761, 112254, 267247, 35037, 412162, 332300, 346684, 101319, 223745]    # fsd cheering
WILD = [264377, 223745, 130568, 112254, 57587, 426761, 361551]      # fsd people who go wild
ANGRY = [150954, 316640, 25270, 333392]                             # fsd angry people
HANDS = [361551, 57587, 354037, 112254, 324186]                     # fsd clapping
ARENA = [189822, 191916, 99162, 99166, 197281, 267248, 340965]      # fsd cheering in arenas and streets
MEN = [274510, 332318, 332316, 332310, 57204, 416507]               # fsd a few men close by who cheer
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
def ooh(r): return out_(people(r, OOH, 1.9, 6, ((0, 0), (.14, .75), (.3, 1), (.62, .5), (1, 0))), -21, 2.4)
def gasp(r):
    """thirty people pull in their breath, then some of them find a sound for it"""
    s = 2.; out = np.zeros((n_of(s), 2))
    for i in range(30):
        x = tight(clip(BREATH[int(r.integers(len(BREATH)))]), -28, .01, .5); x = speed(x, .76 + .3 * r.random())[:n_of(.9)]; x = lp(hp(x, 220), 5200 + 3000 * r.random(), 1); x = x / (np.max(follow(x, .01, .05)) + 1e-6) * .1 * gain(-9 * r.random()); at = n_of(min(.4, .02 + abs(.07 * r.normal()))); a = 1.8 * r.random() * np.pi / 4; m = min(len(x), len(out) - at); out[at:at + m, 0] += x[:m] * np.cos(a); out[at:at + m, 1] += x[:m] * np.sin(a)
    x = room(out, NEAR, -6, 0, True); y = people(r, OOH + SHOCK, 1.5, 5, ((0, 0), (.3, 0), (.5, 1), (1, 0)), (.86, 1.02)); x[:len(y)] += y[:len(x)] / np.std(y) * np.std(x[:n_of(.8)]) * gain(-5); return out_(x, -21, 2.)
def cheer(r): return out_(people(r, ARENA, 2.6, 3, ((0, 0), (.1, 1), (.45, .8), (1, 0)), (.9, 1.04)) + people(r, MEN, 2.6, 5, ((0, 0), (.08, 1), (.4, .7), (1, 0)), (.86, 1.02), -7) * gain(-1) + people(r, CHEER, 2.6, 3, ((0, 0), (.1, 1), (.45, .8), (1, 0)), (.88, 1.02)) * gain(-3), -20, 3.2)
def roar(r):
    x = people(r, ARENA + WILD, 5.6, 9, ((0, 0), (.05, 1), (.3, .95), (.65, .6), (1, 0)), (.82, 1), -8, .3); y = people(r, MEN, 2.6, 7, ((0, 0), (.05, 1), (.5, .8), (1, 0)), (.8, 1), -7, .3); x[:len(y)] += y[:len(x)]; return out_(x, -16.5, 6.4)
def boo(r): return out_(people(r, ANGRY, 2.6, 5, ((0, 0), (.15, 1), (.5, .8), (1, 0)), (.78, .94)), -22, 3.2)
def clap(r): return out_(people(r, HANDS, 4.6, 5, ((0, 0), (.06, 1), (.5, .75), (1, 0)), (.88, 1.02), -11), -23, 5.2)


def murmur(r):
    s = 19.6; L = 18.; out = np.zeros((n_of(s), 2)); t = np.arange(len(out)) / SR
    for i, (n, k, g) in enumerate(((TALK[0], .96, 0), (TALK[1], .92, -3), (TALK[2], .94, -2), (TALK[3], .9, -5), (TALK[4], .97, -5), (TALK[0], .88, -3), (TALK[5], .92, -6))):
        x = bed(n, s * k + .2, .2, 120, 6500); x = np.roll(speed(x, k)[:len(out)], int(r.integers(len(out)))) * gain(g) * (1 + .3 * np.sin(2 * np.pi * t * (2 + i) / L + i * 1.7)); a = ((i / 6 * 2 - 1) * .9 + 1) * np.pi / 4; out[:len(x), 0] += x * np.cos(a); out[:len(x), 1] += x * np.sin(a)
    x = room(out * .05, NEAR, -9, 0, False); return wrap(hp(bell(x, 2200, -3, .7), 130, 2), L)


def shout(r, word, near):
    """one of them shouts, as a list of (sound, seconds from the beat): the first vowel lands on the beat, the second half of a name on the half beat, like everybody's"""
    F = sorted(glob.glob(f'{HOME}/takes/crowd/{word}_*.wav')); x = load(F[int(r.integers(len(F)))]); e = follow(bp(x, 250, 3500, 1), .003, .014); top = e.max(); on = int(np.argmax(e > .3 * top)); k = .88 + .18 * r.random(); a = max(0, on - n_of(.17 if word == 'sable' else .07))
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


LOOPS = dict(murmur=-33, chant=-24, chant_mako=-24, chant_sable=-24)
MAKE = dict(murmur=1, chant=1, chant_mako=1, chant_sable=1, ooh=7, gasp=6, cheer=6, roar=3, boo=2, clap=2)


def one(job):
    name, k = job; r = rng([seed(name), k, 5]); x = globals()[name](r)
    if name in LOOPS: x = x * gain(LOOPS[name] - lufs(x))
    save(f'{HOME}/out/crowd/{name}' + ('' if name in LOOPS else f'_{k + 1}') + '.wav', x); return name, k + 1, dict(report(x), lufs=round(lufs(x), 1))


if __name__ == '__main__':
    only = sys.argv[1:] or list(MAKE); jobs = [(n, k) for n in only for k in range(MAKE[n])]
    with Pool(2) as p:
        for n, k, m in p.imap(one, jobs): print(f'{n}_{k}', m['sec'], 's peak', m['peak'], 'loud', m['loud'], 'lufs', m['lufs'], 'attack', m['attack_ms'], 'fall', m['fall20_ms'], m['bands'], 'edge', m['edge'])
