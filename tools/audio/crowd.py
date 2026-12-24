"""The people on the walkways: sixty workers, mostly rough men, some metres behind the fight.

  murmur (loop)   they talk, wait, shift        chant (loop)   feet and steel on the railings, "hey", in the tempo of the fight music
  ooh   a heavy blow lands      gasp   something terrible      cheer   a good turn      roar   knock-out, finisher      boo   time runs out      clap   the end"""
import sys
from multiprocessing import Pool
from dsp import *
from sources import clip
from hits import layer, even, STEEL, CLASH
from bodies import BOOT, THUD, PLATE
from place import NEAR, bed, level, wrap

BEAT = 40000 / SR                                                   # half-time beat of the fight music, 144 a minute
OOH = [101309, 101312, 101313, 101314, 237684, 237683, 237675]      # fsd a stadium just misses
SHOCK = [150960, 150961, 150963, 264376, 101312, 196320]            # fsd shocked crowds
CHEER = [397434, 130568, 426761, 112254, 267247, 35037, 412162, 332300, 346684, 101319, 223745]    # fsd cheering
WILD = [264377, 223745, 130568, 112254, 57587, 426761, 361551]      # fsd people who go wild
ANGRY = [150954, 316640, 25270, 333392]                             # fsd angry people
HANDS = [361551, 57587, 354037, 112254, 324186]                     # fsd clapping
HEY = [57204, 416507]                                               # fsd men who shout hey
TALK = [399070, 354057, 60688, 338964]                              # fsd people who wait and talk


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
def gasp(r): return out_(people(r, SHOCK, 1.5, 6, ((0, 0), (.05, 1), (.35, .7), (1, 0)), (.84, 1.02)), -21, 2.)
def cheer(r): return out_(people(r, CHEER, 2.6, 6, ((0, 0), (.1, 1), (.45, .8), (1, 0))), -20, 3.2)
def roar(r): return out_(people(r, WILD + CHEER, 5.6, 9, ((0, 0), (.05, 1), (.3, .95), (.65, .6), (1, 0)), (.76, .96), -8, .3), -16.5, 6.4)
def boo(r): return out_(people(r, ANGRY, 2.6, 5, ((0, 0), (.15, 1), (.5, .8), (1, 0)), (.78, .94)), -22, 3.2)
def clap(r): return out_(people(r, HANDS, 4.6, 5, ((0, 0), (.06, 1), (.5, .75), (1, 0)), (.88, 1.02), -11), -23, 5.2)


def murmur(r):
    s = 19.6; L = 18.; out = np.zeros((n_of(s), 2)); t = np.arange(len(out)) / SR
    for i, (n, k, g) in enumerate(((399070, .9, 0), (354057, .86, -5), (60688, .92, -1), (338964, .84, -4), (399070, .8, -2), (60688, .82, -3))):
        x = bed(n, s * k + .2, .2, 120, 6500); x = np.roll(speed(x, k)[:len(out)], int(r.integers(len(out)))) * gain(g) * (1 + .3 * np.sin(2 * np.pi * t * (2 + i) / L + i * 1.7)); a = ((i / 5 * 2 - 1) * .9 + 1) * np.pi / 4; out[:len(x), 0] += x * np.cos(a); out[:len(x), 1] += x * np.sin(a)
    x = room(out * .05, NEAR, -9, 0, False); return wrap(hp(bell(x, 2200, -3, .7), 130, 2), L)


def chant(r):
    """four slow beats: feet and voices, steel, feet and voices, steel twice"""
    n = 4 * 40000; out = np.zeros((n, 2))
    def put(x, at, g, pan):
        a = (pan + 1) * np.pi / 4; i = (int(at * SR) + np.arange(len(x))) % n; np.add.at(out, (i, 0), x * gain(g) * np.cos(a)); np.add.at(out, (i, 1), x * gain(g) * np.sin(a))
    for b in (0, 2):
        for _ in range(22): put(layer(r, BOOT + THUD, .3, .6 + .3 * r.random(), .08, cut=60, top=2600, half=.05), b * BEAT + .022 * r.normal(), -15 - 5 * r.random(), 1.8 * r.random() - .9)
        for _ in range(26):
            x = clip(HEY[int(r.integers(2))]); x = tight(x, -26, .02, .3); x = speed(x, .74 + .26 * r.random())[:n_of(.62)]; x = bp(fade(x, .01, .25), 160, 6000, 1); put(x / (np.std(x) + 1e-6) * .1, b * BEAT - .02 + .035 * r.normal(), -13 - 7 * r.random(), 1.8 * r.random() - .9)
    for b, many in ((1, 13), (3, 11), (3.5, 9)):
        for _ in range(many): put(layer(r, STEEL + CLASH + PLATE, .4, .55 + .5 * r.random(), .1, cut=250, top=5200, half=.05), b * BEAT + .018 * r.normal(), -17 - 6 * r.random(), 1.8 * r.random() - .9)
    m = len(NEAR); wet = np.stack([np.fft.irfft(np.fft.rfft(out[:, c]) * np.fft.rfft(np.r_[NEAR[:, c], np.zeros(max(0, n - m))][:n]), n) for c in (0, 1)], axis=1); wet *= np.std(out) / np.std(wet) * gain(-4); return hp(press(out + wet, -18, 2, .01, .15), 45, 2)


LOOPS = dict(murmur=-33, chant=-24)
MAKE = dict(murmur=1, chant=1, ooh=7, gasp=6, cheer=6, roar=3, boo=2, clap=2)


def one(job):
    name, k = job; r = rng([sum(map(ord, name)), k, 5]); x = globals()[name](r)
    if name in LOOPS: x = x * gain(LOOPS[name] - lufs(x))
    save(f'{HOME}/out/crowd/{name}' + ('' if name in LOOPS else f'_{k + 1}') + '.wav', x); return name, k + 1, dict(report(x), lufs=round(lufs(x), 1))


if __name__ == '__main__':
    only = sys.argv[1:] or list(MAKE); jobs = [(n, k) for n in only for k in range(MAKE[n])]
    with Pool(2) as p:
        for n, k, m in p.imap(one, jobs): print(f'{n}_{k}', m['sec'], 's peak', m['peak'], 'loud', m['loud'], 'lufs', m['lufs'], 'attack', m['attack_ms'], 'fall', m['fall20_ms'], m['bands'], 'edge', m['edge'])
