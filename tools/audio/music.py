"""The music: a foundry that has become an orchestra. Builds every piece from free samples and synthesis into work/out/music.

python music.py            all pieces
python music.py menu hits  only some of: fight menu victory hits

One idea runs through everything, four notes in F: F, A flat, G flat, C. The hammer lifts, hangs, and falls.
The fight piece is 32 bars of 4/4 at 144 beats a minute, felt at half speed, in five layers of the same length that are stacked while they run."""
import sys
from functools import lru_cache
import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from dsp import *
from sources import clip, lib

OUT = os.environ.get('MUSIC_OUT') or os.path.join(HOME, 'out', 'music')      # MUSIC_OUT: another folder, to try things out
S16, BAR, BARS = 5000, 80000, 32                   # samples in a sixteenth and in a bar at 144 beats a minute
F, Gb, G, Ab, A, Bb, B, C, Db, D, Eb, E = range(12)  # steps above F
MOTIF = [(0, 10, F), (10, 6, Ab), (16, 10, Gb), (26, 6, C - 12)]  # start and length in sixteenths over two bars, step
RISEN = [(0, 10, Gb), (10, 6, Bb), (16, 10, Ab), (26, 6, Db - 12)]  # the same idea one step higher
TURN = [(0, 10, F), (10, 6, Ab), (16, 6, B), (22, 4, Bb), (26, 6, Gb)]  # and once it does not fall but climbs to the tritone


# ---------------------------------------------------------------- tape: sounds are laid on it at sample places
class Tape:
    """loop: what runs over the end comes back in at the start, so the seam does not exist"""
    def __init__(self, n, loop=True): self.x = np.zeros((n, 2)); self.n = n; self.loop = loop

    def add(self, y, at, g=0., pan=0.):
        y = wide(y) * gain(g); at = int(at)
        if pan: a = (pan + 1) * np.pi / 4; y = y * np.array([np.cos(a), np.sin(a)]) * np.sqrt(2)
        if self.loop:
            at %= self.n
            while len(y):
                k = min(len(y), self.n - at); self.x[at:at + k] += y[:k]; y = y[k:]; at = 0
        else:
            if at < 0: y = y[-at:]; at = 0
            k = max(0, min(len(y), self.n - at)); self.x[at:at + k] += y[:k]

    def run(self, fn, pre=2.):
        """an effect with a memory: a loop is given its own end as run-up and its start as run-out"""
        p = min(n_of(pre), self.n) if self.loop else 0
        z = np.concatenate([self.x[self.n - p:], self.x, self.x[:p]]) if p else self.x; self.x = fn(z)[p:p + self.n]
        return self

    def echo(self, ir, wet, low=170., high=9000.):
        """hall: the low end stays out of it"""
        s = self.copy().run(lambda z: lp(hp(z, low), high, 1)).x
        if self.loop:
            k = np.zeros((self.n, 2)); m = min(len(ir), self.n); k[:m] = ir[:m]
            y = np.fft.irfft(np.fft.rfft(s, axis=0) * np.fft.rfft(k, axis=0), self.n, axis=0)
        else: y = np.stack([signal.fftconvolve(s[:, c], ir[:, c])[:self.n] for c in (0, 1)], axis=1)
        self.x = self.x + y * gain(wet); return self

    def copy(self): t = Tape(self.n, self.loop); t.x = self.x.copy(); return t
    def put(self, other, g=0.): self.x += (other.x if isinstance(other, Tape) else other) * gain(g); return self


def deliver(**files):
    """a file is replaced only when the new one is complete, and what belongs together is replaced together"""
    os.makedirs(OUT, exist_ok=True)
    for name, x in files.items(): save(f'{OUT}_part/{name}.wav', x)
    for name in files: os.replace(f'{OUT}_part/{name}.wav', f'{OUT}/{name}.wav')


def desk(*groups):
    """the mixing desk: every group is brought to its loudness, then they are added"""
    out = Tape(groups[0][0].n, groups[0][0].loop)
    for t, want in groups: out.put(t, want - lufs(t.x))
    return out


def narrow(x, f=130., width=1.):
    """the low end sits in the middle, the rest may be wider"""
    m, s = x.mean(axis=1), (x[:, 0] - x[:, 1]) / 2; s = hp(s, f) * width; return np.stack([m + s, m - s], axis=1)


# ---------------------------------------------------------------- samples: cut to their first moment, same strength
def ready(x, top=-1., before=.0015, thr=-30., end=None, out=.05):
    v = np.abs(x if x.ndim == 1 else x.mean(axis=1)); v = signal.lfilter([1 / 48] * 48, 1, v)
    a = max(0, int(np.argmax(v > gain(thr) * v.max())) - n_of(before)); y = x[a:]
    if end: y = y[:n_of(end)]
    return norm(fade(y, .0008, min(out, len(y) / SR / 3)), top)


def lead(x, share=.5):
    """how long a slow starting note needs until it speaks, in samples"""
    e = follow(x, .002, .04); return int(np.argmax(e > share * e.max()))


@lru_cache(None)
def smith(n, r=1., low=0., end=None, top=-1.):
    x = clip(n); x = hp(x, low) if low else x; return ready(speed(x, r) if r != 1 else x, top, end=end)


@lru_cache(None)
def smp(name, r=1., end=None, low=0., blow=False):
    """blow: lined up on the stroke itself, so that several drummers land together"""
    x = lib(name); x = hp(x, low) if low else x; x = speed(x, r) if r != 1 else x
    return ready(x, before=.003, thr=-13, end=end) if blow else ready(x, end=end)


def snap(x, g=5., sec=.014):
    """more of the first moment: what makes a blow cut through"""
    t = np.arange(len(x)) / SR; return x + shape(hp(x, 1100, 1), (gain(g) - 1) * np.exp(-t / sec))


def damp(x, hold, half): t = np.arange(len(x)) / SR; return shape(x, .5 ** (np.maximum(0, t - hold) / half))


class Set:
    """round robin: never the same take twice in a row"""
    def __init__(self, takes, seed): self.t = takes; self.r = rng(seed); self.last = -1
    def __call__(self):
        i = int(self.r.integers(len(self.t)))
        if i == self.last: i = (i + 1) % len(self.t)
        self.last = i; return self.t[i]


# a working smithy, recorded blow by blow: the numbers of its clips
ANVILS = (386105, 386108, 386129, 386111, 386102)  # fsd
THIN = (386113, 386114, 386130, 386109)  # fsd
SHEET = (386111, 386113, 386114, 386130)  # fsd
FALLING = (386218, 386215, 386213, 386214, 386218)  # fsd
RATCHETS = (386204, 386196, 386173, 386172, 386196, 386204, 386209)  # fsd
CHAINS = (386173, 386213, 386172, 386213)  # fsd
VALVES = (386182, 386185, 386356, 386182)  # fsd
WOOD = (386223, 386224, 386226)  # fsd
GUNS = (386331, 386245)  # fsd

P1 = 'VSCO/VSCO 1 Percussion/'
STRUCK, SKIN = 'VCSL/Idiophones/Struck Idiophones/', 'VCSL/Membranophones/Struck Membranophones/'
LOW_SKINS = [(f'{SKIN}Bass Drum 1/BDrumNew_hit_v7_rr1_Sum.wav', .98), (f'{SKIN}Bass Drum 1/BDrumNew_hit_v7_rr2_Sum.wav', .94),
    (P1 + 'drums/bass/bdrum_fff_1.wav', .80), (P1 + 'drums/bass/bdrum_fff_2.wav', .86), (P1 + 'drums/bass/bdrum_muted_fff_1.wav', .78),
    (P1 + 'drums/bass/bdrum_muted_fff_2.wav', .92), (P1 + 'drums/bass/bdrum3_fff_1.wav', .95)]
MID_SKINS = [(P1 + 'drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_ff_1.wav', .98),
    (P1 + 'drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_ff_2.wav', 1.04),
    (P1 + 'drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_f_1.wav', 1.),
    (P1 + 'drums/other/ethnic/giant/sticks/EthnicLargeSticks_hit_fff_1.wav', 1.06),
    (P1 + 'drums/other/ethnic/giant/sticks/EthnicLargeSticks_hit_f_2.wav', .96), (P1 + 'drums/tenor/tenor_lower/tenor_fff_1.wav', .82),
    (P1 + 'drums/tenor/tenor_lower/tenor_fff_2.wav', .78)]
HIGH_SKINS = [(P1 + 'drums/tenor/tenor_lower/tenor_fff_1.wav', 1.12), (P1 + 'drums/tenor/tenor_lower/tenor_fff_2.wav', 1.06),
    (P1 + 'drums/tenor/tenor_lower/tenor_fff_3.wav', 1.1), (P1 + 'drums/tenor/tenor_lower/tenor_fff_4.wav', 1.08),
    (P1 + 'drums/other/ethnic/giant/sticks/EthnicLargeSticks_hit_f_1.wav', 1.4),
    (P1 + 'drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_ff_1.wav', 1.45)]


def players(skins, n, seed, spread=.011, bend=.03, end=1.2, stick=-13., wood=.8):
    """n drummers strike together, but not quite: a wide hit with the crack of the sticks on top"""
    r = rng(seed); pick = r.permutation(len(skins))[:n]; out = np.zeros((n_of(end + .05), 2))
    for i, k in enumerate(pick):
        name, sp = skins[k]; x = smp(name, round(sp * (1 + bend * (r.random() * 2 - 1)), 3), end, 0., True)
        at = 0 if i == 0 else n_of(r.random() * spread); pan = 0 if i == 0 else (-1) ** i * (.25 + .6 * r.random())
        a = (pan + 1) * np.pi / 4; g = gain(-3 * r.random()) / np.sqrt(n) * np.sqrt(2)
        out[at:at + len(x), 0] += x[:len(out) - at] * np.cos(a) * g; out[at:at + len(x), 1] += x[:len(out) - at] * np.sin(a) * g
        c = smith(WOOD[0] if r.random() < .5 else WOOD[1], round(wood * (.85 + .3 * r.random()), 3), 700, .12)
        out[at:at + len(c), 0] += c * gain(stick) * np.cos(a); out[at:at + len(c), 1] += c * gain(stick) * np.sin(a)
    return out


@lru_cache(None)
def big(ring=False):
    """six takes of the large drums in unison. In the groove a hand lies on the skin, so that every stroke stays clear; ring: they may sound"""
    def one(s):
        x = players(LOW_SKINS, 5, 100 + s, stick=-8, wood=.62, spread=.008)
        x = bell(bell(bell(x, 72, 4, .8), 300, -7, .8), 3200, 5, .7); x = snap(sat(hp(x, 36), 8), 7)
        return norm(fade(x if ring else damp(x, .06, .085), .0005, .2))
    return [one(s) for s in range(6)]


@lru_cache(None)
def mid():
    def one(s):
        x = players(MID_SKINS, 4, 200 + s, end=.8, stick=-7, spread=.007); x = bell(bell(x, 120, 1, .9), 400, -5, .8)
        return norm(fade(damp(snap(sat(hp(x, 70), 7), 6), .035, .055), .0005, .15))
    return [one(s) for s in range(7)]


@lru_cache(None)
def high():
    def one(s):
        x = players(HIGH_SKINS, 3, 300 + s, end=.5, stick=-7, spread=.005, wood=1.)
        x = bell(bell(x, 260, -4, .8), 4200, 5, .8)
        return norm(fade(damp(snap(sat(hp(x, 120), 6), 5), .025, .045), .0005, .1))
    return [one(s) for s in range(7)]


@lru_cache(None)
def soft():
    """the same large drums, far away and barely touched"""
    names = [f'{SKIN}Bass Drum 1/BDrumNew_hit_v5_rr1_Sum.wav', f'{SKIN}Bass Drum 1/BDrumNew_hit_v5_rr2_Sum.wav',
        P1 + 'drums/bass/bdrum_muted_mf_1.wav', P1 + 'drums/bass/bdrum_f_2.wav', P1 + 'drums/bass/bdrum_muted_mp_1.wav']
    return [norm(fade(lp(smp(n, round(.92 + .03 * i, 2), .7), 900), .001, .2)) for i, n in enumerate(names)]


@lru_cache(None)
def boom(r=1.):
    """one enormous drum, tuned to the low F; r moves it to another note"""
    out = []
    for i, n in enumerate(('ff', 'f')):
        x = smp(f'{SKIN}Bass Drum 2/bassdrum_hit_{n}.wav', 1.018 * r, 3.2)
        s = tone(3.2, 92 * r, 43.65 * r, .035) * decay(3.2, .28)
        c = pad(lp(smith(WOOD[2], .55, 0, .3), 1800), 2.95)[:len(x)]; y = np.zeros(n_of(3.25))
        y[:len(x)] += x * .8; y[:len(s)] += s * .55; y[:len(c)] += c * .22; out.append(norm(fade(sat(bell(hp(y, 30), 250, -4, .8), 7), .0005, .8)))
    return out


@lru_cache(None)
def kick():
    """tight and dry: a real drum, a falling tone below, a wooden click on top"""
    out = []
    for i in range(4):
        k = smp(f'RUST/Samples/kick_24_nodamp/kick/kick/k_nodamp_vl6_rr{i + 1}.flac', .97, .4)
        t = tone(.4, 185, 49, .021) * decay(.4, .062, .0008, .02)
        c = hp(smith(WOOD[0], .9 + .04 * i, 1500, .03), 1200); y = np.zeros(n_of(.42)); y[:len(k)] += k * .55
        y[:len(t)] += t * .95; y[:len(c)] += c * .42
        out.append(norm(fade(lp(snap(sat(bell(bell(hp(y, 32), 330, -7, .8), 3600, 5, .8), 8), 5, .01), 12000, 1), .0004, .12)))
    return out


@lru_cache(None)
def snare():
    """the back beat: two snares tuned low, a hammer on thin steel, a brake drum, a burst of air, and a hall that is cut off"""
    out = []; ir = hall(1.4, 11, 7000, size=1.2); n = .7
    for i in range(4):
        y = np.zeros(n_of(n)); z = bp(noise(.3, 40 + i) * decay(.3, .045), 1300, 9500); body = tone(.3, 240, 150, .02) * decay(.3, .04)
        for x, g in ((smp(f'RUST/Samples/snare_14/rimshot/oh/sn_rims_vl6_rr{i + 1}.flac', .72, .5), .5),
            (smp(f'RUST/Samples/snare_14/center/top/sn_center_vl10_rr{i + 1}.flac', .65, .5), .6),
            (smp(P1 + 'drums/snare/drum3_marching/snare3_fff_1.wav', .80 + .02 * i, .6), .25), (smith(THIN[i], .56, 500, .3), .6), (brake()[i], .35),
            (z / peak(z), .7), (body, 1.1)):
            y[:len(x)] += x[:len(y)] * g
        y = bell(y, 3439, -8, 10)      # one of the hammers whistles
        y = snap(sat(bell(bell(hp(y, 100), 420, -5, 1.), 5200, 4, .8), 7), 7, .016)
        y = shape(y, 1 + .7 * np.exp(-np.arange(len(y)) / SR / .02))
        w = shape(room(y, ir, -3, -99)[:len(y)], curve([(0, 1), (.25, 1), (.34, .12), (n, 0)], n))
        out.append(norm(fade(wide(y) * gain(-1) + w, .0004, .15)))
    return out


@lru_cache(None)
def clap():
    """sheet metal struck flat by three hands"""
    out = []
    for i in range(5):
        r = rng(60 + i); y = np.zeros((n_of(.45), 2))
        for k in range(3):
            x = smith(SHEET[(i + k) % 4], round(1.05 + .25 * r.random(), 3), 900, .22)
            at = n_of(.004 * k + .003 * r.random()); p = (-.6, .5, 0)[k]; a = (p + 1) * np.pi / 4
            y[at:at + len(x), 0] += x * np.cos(a); y[at:at + len(x), 1] += x * np.sin(a)
        z = bp(noise(.2, 70 + i, True) * decay(.2, .025)[:, None], 1800, 11000); y[:len(z)] += z / peak(z) * .8
        out.append(norm(fade(sat(hp(y, 700), 6), .0004, .15)))
    return out


@lru_cache(None)
def tick():
    """the smithy as a hi-hat: ratchets, a vise, a chain pulley"""
    out = [smith(n, r, 2600, .09) for n, r in zip(RATCHETS, (1., 1., 1.15, 1.1, 1.12, 1.15, 1.05))]
    hats = [smp(f'RUST/Samples/hihat_14/cl/cl/ht_cl_vl5_rr{i}.flac', 1., .09, 3000) for i in (1, 2, 3, 4)]
    r = rng(9); return [norm(fade(mix([(x, 0, 0), (hats[int(r.integers(4))], 0, -5)]), .0004, .03), -3) for x in out]


@lru_cache(None)
def air():
    """a short breath of the power hammer's valve"""
    out = []
    for i, (n, r) in enumerate(zip(VALVES, (1., 1., 1.2, .9))):
        x = smith(n, r, 1800, .32); z = bp(noise(.32, 80 + i), 2500, 12000) * decay(.32, .05, .004)
        y = np.zeros(n_of(.33)); y[:len(x)] += x; y[:len(z)] += z * 1.1; out.append(norm(fade(y, .0008, .12), -3))
    return out


@lru_cache(None)
def anvil(r=1.):
    out = [smith(n, round(q * r, 3), 500, 1.6) for n, q in zip(ANVILS, (.80, .70, .74, .82, .86))]
    ping = [smp(f'{STRUCK}Anvil/Anvil_Hit{i}_v3_rr1_Mid.wav', round(.8 * r, 3), 1.6) for i in (2, 3)]
    out += [bell(x, 3944 * r, -10, 10) for x in ping]              # these two sing one high note, the body should be louder
    return [norm(fade(lp(x, 9500, 1), .0004, .5), -3) for x in out]


@lru_cache(None)
def brake():
    names = [(f'{STRUCK}Brake Drum/BrakeDrum1_Hammer_v3_rr1_Mid.wav', .8), (P1 + 'varMetal/various/brake_fff.wav', .84),
        (P1 + 'varMetal/various/brake_fff_2.wav', .8), (f'{STRUCK}Brake Drum/BrakeDrum1_Susp_v3_rr1_Mid.wav', .7),
        (f'{STRUCK}Brake Drum/BrakeDrum2_Hammer3_v3_rr1_Mid.wav', .86)]
    return [norm(fade(sat(smp(n, r, .9, 250), 6), .0004, .3), -3) for n, r in names]


@lru_cache(None)
def scrap():
    """steel thrown on steel, chains"""
    return [norm(fade(sat(smith(n, r, 200), 5), .0004, .3), -3) for n, r in zip(FALLING, (.72, .7, .74, .66, .6))]


@lru_cache(None)
def tom():
    """low toms, one man alone, no hurry"""
    names = [(P1 + 'drums/tenor/tenor_lower/tenor_ff_1.wav', 1.22), (P1 + 'drums/tenor/tenor_lower/tenor_ff_2.wav', 1.2),
        (P1 + 'drums/tenor/tenor_lower/tenor_ff_3.wav', 1.25), (P1 + 'drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_mf_1.wav', 1.5),
        (P1 + 'drums/other/ethnic/giant/hand/EthnicLargeHand_hit_f_1.wav', 1.4)]
    return [norm(fade(damp(sat(hp(smp(n, r, .8, 0., True), 90), 8), .09, .08), .0008, .2), -3) for n, r in names]


@lru_cache(None)
def chain():
    return [norm(fade(lp(smith(n, r, 250), 5000), .001, .2), -3) for n, r in zip(CHAINS, (.62, .6, .58, .5))]


@lru_cache(None)
def toll(m, sec=5.5):
    """a bell: a real tube, the same tube an octave lower as its body, and the hammer on steel. m as for `note`"""
    at = {'C3': 60, 'E3': 64, 'G#3': 68, 'A#3': 70, 'C4': 72, 'D4': 74}
    takes = {'C3': 'f_rr1', 'E3': 'ff_rr2', 'G#3': 'ff_rr1', 'A#3': 'ff_rr1', 'C4': 'ff_rr2', 'D4': 'ff_rr2'}
    n = min(at, key=lambda k: abs(at[k] - m)); x = lib(f'{STRUCK}Tubular Bells 1/chimes_{n}_{takes[n]}.wav')
    # the second partial is a clean octave, its neighbours lie beside the scale: the octave leads
    for partial, g in ((1.23, -9), (2.005, 5), (2.95, -6), (4.06, -10)): x = bell(x, hz(at[n]) * partial, g, 8)
    up, down = (ready(speed(x, 2 ** ((m - at[n] - o) / 12)), end=sec) for o in (0, 12))
    y = np.zeros((n_of(sec) + 1, 2)); y[:len(up)] += wide(up) * [.9, .6]; y[:len(down)] += wide(down) * [.5, .8]
    h = smith(ANVILS[0], .75, 600, 1.); y[:len(h)] += wide(h) * .3
    return norm(fade(sat(hp(y, 120), 5), .0005, 1.5), -3)


# ---------------------------------------------------------------- notes: the nearest sample, tuned to the note. 60 is middle C
STEPS = {n: i for i, n in enumerate(('C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'))}
BONE = 'F1 G1 A1 A#1 C2 D2 D#2 F2 G2 A2 A#2 C3 D3 D#3 F3'
CELLO = 'C1 E1 G1 B1 D2 F2 A2 C3 E3 G3 B3 D4 F4'
VIOLA = 'C2 E2 G2 B2 D3 F3 A3 C4 E4 G4 B4 D5'
VIOLIN = 'G2 A2 B2 D3 A3 C4 E4 G4 B4 D5'
PLAY = {  # folder and name, notes, takes
    'bone': ('Brass/OldTrombone/Short/Trombone_Short_{n}_v3_{k}', BONE, 4),
    'bone_long': ('Brass/OldTrombone/Sustain/Trombone_Sustain_{n}_v5_{k}', BONE, 2),
    'tuba': ('Brass/Tuba/stac/Tuba3_stac_{n}_v2_rr{k}_Sum', 'A#0 D#1 F1 A#1 D2 F2 A#2', 4),
    'tuba_long': ('Brass/Tuba/sus/Tuba3_sus_{n}_v3_rr{k}_Mid', 'A#0 D#1 F1 A#1 D2 F2 A#2', 1),
    'horn': ('Brass/F Horn/stac/MOHorn_stac_{n}_v3_rr{k}', 'A#1 D2 F2 A2 C3 D4', 2),
    'horn_long': ('Brass/F Horn/sus/MOHorn_sus_{n}_v3_{k}', 'C1 D#1 G1 A#1 D2 F2 A2 C3', 1),
    'trumpet': ('Brass/Trumpet/stac/Sum_SHTrumpet_stac_{n}_v3_rr{k}', 'F2 A2 C3 D#3 F3 G3 A#3 D4 F4 A4', 2),
    'cello': ('Strings/Cello Section/spic/spic_{n}_v2_RR{k}', CELLO, 2),
    'cello_trem': ('Strings/Cello Section/trem/trem_{n}_v2_{k}', 'C1 E1 G1 D2 F2 A2 B2 C3 E3 G3 B3 D4 F4', 1),
    'cello_long': ('Strings/Cello Section/susvib/susvib_{n}_v3_{k}', CELLO, 1),
    'bass': ('Strings/Solo Contrabass/Spic/BKCtbss_Spic_{n}_v3_rr{k}', 'E0 F#0 G0 A#0 C1 D1 E1', 2),
    'bass_long': ('Strings/Solo Contrabass/SusNV/BKCtbss_SusNV_{n}_v3_rr{k}', 'E0 F#0 G0 A#0 C1 D1 E1 F#1 G#1', 1),
    'viola': ('Strings/Viola Section/spic/Violas_spic_{n}_v2_rr{k}', VIOLA, 2),
    'viola_trem': ('Strings/Viola Section/trem/Violas_trem_{n}_v2_rr{k}', VIOLA, 1),
    'violin': ('Strings/Violin Section/Spic/VlnEns_Spic_{n}_v2_rr{k}', VIOLIN, 2),
    'violin_trem': ('Strings/Violin Section/Trem/VlnEns_Trem_{n}_v2', VIOLIN, 1),
}

TOO_LOW = {('tuba', 'A#0'): (.22, .38, 1., .22)}  # the lowest tuba note was played flat, by this much of a half step in each take


@lru_cache(None)
def note(who, m, k=1, end=None, shift=0):
    """shift: take a sample that lies `shift` half steps higher and slow it down, which makes the player bigger"""
    path, names, takes = PLAY[who]; at = {n: STEPS[n[:-1]] + 12 * (int(n[-1]) + 2) for n in names.split()}
    n = min(at, key=lambda q: abs(at[q] - m - shift)); k = (k - 1) % takes
    x = lib('VSCO/' + path.format(n=n, k=k + 1) + '.wav', False); flat_by = TOO_LOW.get((who, n), (0,) * takes)[k]
    return ready(speed(x, 2 ** ((m - at[n] + flat_by) / 12)), thr=-34, before=.004, end=end, out=.12)


def at_beat(x, share=.5, most=.09): return min(lead(x, share), n_of(most))


# ---------------------------------------------------------------- synthesis
def hz(m): return 440 * 2 ** ((m - 69) / 12)


def saw(f, phase=0.):
    """clean saw from a list of frequencies, one for each sample"""
    q = f / SR; p = (phase + np.cumsum(q)) % 1; y = 2 * p - 1; a = p < q; t = p / np.maximum(q, 1e-9)
    y = np.where(a, y - (2 * t - t * t - 1), y); b = p > 1 - q; t = (p - 1) / np.maximum(q, 1e-9)
    return np.where(b, y - (t * t + 2 * t + 1), y)


def growl(m, sec, bright=900., close=160., curve_=.6, seed=0, voices=5, cents=11, slide=0.):
    """a low synth note: beating saws through a closing filter, driven hard, stereo above the low end"""
    n = n_of(sec); f0 = hz(m); r = rng(seed); f = f0 * 2 ** (slide / 12 * np.exp(-np.arange(n) / SR / .03)); L, R = np.zeros(n), np.zeros(n)
    for i in range(voices):
        d = (i / (voices - 1) * 2 - 1) if voices > 1 else 0; s = saw(f * 2 ** (d * cents / 1200), r.random())
        L += s * (.5 - .45 * d); R += s * (.5 + .45 * d)
    x = np.stack([L, R], axis=1) / voices; return sat(sweep_lp(x, bright, close, curve_, 1.1), 15)


def string(f, sec, seed, ring=.25, dark=.45, pick=.13):
    """a plucked steel string after Karplus and Strong. ring: seconds until it is gone"""
    n = n_of(sec); per = SR / f - dark; N = int(per); q = per - N; g = 10 ** (-3 / (f * ring)); x = np.zeros(n)
    k = min(N, n); x[:k] = lp(rng(seed).standard_normal(N), 3000, 1)[:k]; c = int(N * pick)
    x[c:] -= .9 * x[:n - c].copy()
    a = np.zeros(N + 3); a[0] = 1; a[N] -= g * (1 - dark) * (1 - q); a[N + 1] -= g * ((1 - dark) * q + dark * (1 - q))
    a[N + 2] -= g * dark * q; y = signal.lfilter([1.], a, x); return y / np.std(y)


@lru_cache(None)
def chug(m, sec, seed=0, ring=.3, drive=20, chord=True):
    """low strings, damped by the hand, through a burning amplifier. Played twice, one for each side"""
    side = []
    for i in (0, 1):
        x = string(hz(m), sec, 50 * seed + i, ring)
        if chord: x = x + .8 * string(hz(m + 7), sec, 50 * seed + 9 + i, ring) + .5 * string(hz(m + 12), sec, 50 * seed + 19 + i, ring)
        x = bell(hp(x, 95), 750, 6, .7); x = sat(x / peak(x), drive); x = hp(x, 60); x = sat(x / peak(x), drive)
        side.append(lp(bell(bell(bell(hp(x, 80), 420, -4, .8), 2300, 4, .9), 120, 3, 1.), 5000, 4))
    return norm(fade(damp(np.stack(side, axis=1), sec * .7, .03), .0006, .02))


def riser(sec, seed=0, low=300., high=9000., tones=(), up=12):
    """wind that rises and gets brighter, with notes sliding up inside it"""
    n = n_of(sec); t = np.arange(n) / n; x = pink(sec, seed, True); x = sweep_lp(hp(x, 180), low, high, 1.3, 1.6); y = x / np.std(x) * .12
    for i, m in enumerate(tones): s = saw(hz(m) * 2 ** (up / 12 * t ** 2.2), .3 * i); y += np.stack([s, np.roll(s, 400)], axis=1) * .05
    return norm(shape(sat(y, 6), t ** 2.4), -3)


def fall(sec, m=41, seed=0, down=12, drive=10):
    """something very heavy sinks"""
    n = n_of(sec); t = np.arange(n) / n; f = hz(m) * 2 ** (-down / 12 * (1 - (1 - t) ** 2.4))
    x = sum(saw(f * 2 ** (c / 1200), .2 * i) for i, c in enumerate((-9, 0, 8))) / 3
    x = sweep_lp(x, 1800, 150, .7, 1.2) + np.sin(2 * np.pi * np.cumsum(f / 1) / SR) * .8
    return norm(shape(sat(x, drive), (1 - t) ** 1.4))


def swell(x, sec, power=2.5): t = np.arange(len(x)) / len(x); return fade(shape(x, t ** power), .01, .012)


def turned(x, sec):
    """the tail of a metal sound backwards: it is sucked into the next beat"""
    y = x[:n_of(sec)]; return fade(reverse(fade(y, .001, sec * .3)), sec * .2, .006)


# ---------------------------------------------------------------- playing patterns: one sign for each sixteenth, 1 to 9 is the strength
def play(tape, kit, bars, seed, g=0., pan=0., tight=.003, low=11., accent=None):
    """bars: list of patterns, one for each bar. low: how many dB quieter the softest stroke is. accent: other takes for the 9s"""
    r = rng(seed)
    for b, row in enumerate(bars):
        n = len(row)
        for i, c in enumerate(row):
            if c == '.': continue
            v = int(c) * (1 + .08 * r.standard_normal())
            at = b * BAR + i * BAR / n + r.standard_normal() * tight * SR
            p = pan if not isinstance(pan, tuple) else pan[0] + (pan[1] - pan[0]) * r.random()
            x = (accent if accent and c == '9' else kit)(); s = max(0, 9 - v) / 8
            tape.add(lp(x, 14000 * (1 - .75 * s), 1) if s > .3 else x, at, g - low * s ** 1.2, p)


def fill_bars(section, fills, bars=BARS):
    """repeats patterns through the bars, then puts the fills in"""
    out = [section[i % len(section)] for i in range(bars)] if isinstance(section, list) else sum((s * 8 for s in section), [])[:bars]
    for k, v in fills.items(): out[k - 1] = v
    return out


def pump(hits, n, depth=8., back=.17, loop=True):
    """everything else steps back when the kick lands. hits: [(sample, strength 0..1)]"""
    g = np.zeros(n); k = n_of(back); t = np.arange(k) / k; e = (1 - t) ** 1.7
    for at, v in hits:
        i = (int(at) + np.arange(k)) % n if loop else np.clip(int(at) + np.arange(k), 0, n - 1); g[i] = np.maximum(g[i], e * v)
    g = signal.filtfilt([1 / 96] * 96, 1, np.r_[g, g[:200]])[:n]; return gain(-depth * g)


# ================================================================ the fight, five layers
KICK = [
    ['9.....5...8.....', '9.....6.....7.5.', '9.....5...8.....', '9..6......8..57.', '9.....5...8.....', '9.....6.....7.5.', '9..5..6...8.....', '9.....7...7.....'],
    ['9..6..5...8.....', '9.....6...8..6..', '9..6..5...8...5.', '9.....6.7...8.6.', '9..6..5...8.....', '9.....6...8..6..', '9..6..5...8..5.6', '9..8..7.........'],
    ['9...............', '................', '9.....7.........', '9...............', '9...............', '9.......8.......', '9...8...8...8...', '9...............'],
    ['9..6..5...8..6..', '9.....6.7.8...6.', '9..6..5...8..6..', '9..7..6.7...8.7.', '9..6..5...8..6..', '9.....6.7.8...67', '9..6..7...8..6.6', '9..9..9.........'],
]
SNARE = [
    ['........9.......', '........9......3', '........9.......', '........9....4.5', '........9.......', '..2.....9......3', '........9.......', '........9...8.8.'],
    ['........9.......', '........9.....5.', '.......29.......', '........9..4..6.', '........9.......', '........9.....5.', '...2....9.......', '......8.9.......'],
    ['................', '........9.......', '................', '........9.......', '........9.......', '........9.......', '....7...9...7...', '8.7.8.7.8887....'],
    ['........9.......', '..2.....9.....5.', '........9....3..', '........9..5.76.', '........9.......', '..2.....9.....5.', '........9..4..5.', '........9.8.99..'],
]
BIG = [
    ['8..6..7...6..6..', '8..6..7...6.5.6.', '8..6..7...6..6..', '8...7..7..7..66.', '8..6..7...6..6..', '8..6..7...6.5.6.', '8..6..7..76..6..', '9.8.8.7.8..88.99'],
    ['8..7..7...7..6..', '8..7..7...7.6.6.', '8..7..7...7..6..', '9..7..8..7..8.7.', '8..7..7...7..6..', '8..7..7...7.6.67', '8..7..7..77..7.6', '9..9..9...8.8.8.'],
    ['9...............', '................', '9.........7.....', '9.......9.......', '9.....7.........', '9.....7...7.....', '9...8...8...8...', '9.9.9.9.99999...'],
    ['9..7..7...7..7..', '8..7..7...7.6.7.', '9..7..7...7..7..', '9..8..8..7..8.8.', '9..7..7...7..7..', '8..7..7...7.6.78', '9..7..8..78..7.7', '9..9..9...9.99..'],
]
MID = [
    ['..3.4.3..4.4..45', '.33...4.4..4.34.', '..3.4.3..4.4..45', '.3.34.3.5..4.5.6', '..3.4.3..4.4..45', '.33...4.4..4.34.', '..3.4.34.4.44.45', '..5..5.5..5..5.5'],
    ['.33.4.33.4.4.345', '.33.4.4.4.34.34.', '.33.4.33.4.4.345', '..5.5.4.55..5.66', '.33.4.33.4.4.345', '.33.4.4.4.34.34.', '..4.4.34.4.44.45', '.5..5..5..5.5.55'],
    ['................', '..........3.4.5.', '................', '............3456', '..3...3...3...3.', '..3...4...3.4.4.', '3.3.4.4.4.4.5.5.', '5.5.6.6.66677...'],
    ['.43.4.43.4.4.455', '.43.4.4.4.44.44.', '.43.4.43.4.4.455', '..5.6.5.65..6.66', '.43.4.43.4.4.455', '.43.4.4.4.44.44.', '..5.5.45.5.55.56', '.5..5..5.66.67..'],
]
HAT = [
    ['6...4...6...4...', '6...4...6...4.3.', '6...4...6...4...', '6...4.3.6...4.43'],
    ['6...5...6...5...', '6...5.3.6...5...', '6...5...6...5...', '6...5.3.6...5.43'],
    ['................', '................', '................', '........3...4...', '5.......5.......', '5.......5.......', '5...4...5...4...', '5...4...5566....'],
    ['7...5...7...5...', '7...5.3.7...5...', '7...5...7...5...', '7...5.3.7...5.44'],
]
ANVIL = [
    ['....5.......4...', '............6...', '....5.......4...', '......5.....6..4'],
    ['....6.......5...', '....5.....4.6...', '....6.......5...', '......6..5..6..5'],
    ['8...............', '................', '7...............', '........7.......', '6...............', '........5.......', '6.......6.......', '7...7...7.7.....'],
    ['....6..4....6...', '....6.....5.6...', '....6..4....6...', '..5...6..5..7..6'],
]


ROOTS = [F, F, F, F, F, F, Gb, Gb] + [F, F, Ab, Ab, Gb, Gb, C, C] + [Db, Db, Db, Db, C, C, Gb, C] + [F, Ab, Gb, C, F, Ab, B, C]   # one for each bar


def low(step, base=29): return base + (step if step < 9 else step - 12)
def tuned(step): return 2 ** (step / 12) if step in (Gb, Ab) else 1.      # the enormous drum follows the bass, so the two never beat


def riff(b, i):
    """where the low line leaves the root: up to the third and back over the half step, every fourth bar down from the tritone"""
    if b > 15 or i < 10: return 0
    return (Ab if i < 13 else Gb) if b % 4 == 1 else ((B if ROOTS[b] in (F, Gb) else Bb) if i < 13 else Bb if i < 14 else Ab) if b % 4 == 3 else 0


def gaps(n, keep=()):
    """silence as a weapon: just before a new part everything stops at once, even the hall. keep: bars that go on"""
    g = np.ones(n)
    for b, i, j in ((20, 9, 14), (24, 12.4, 15.96), (32, 13, 15.96)):
        if b not in keep: g[int((b - 1) * BAR + i * S16):int((b - 1) * BAR + j * S16)] = .06
    return signal.filtfilt([1 / 400] * 400, 1, g)[:, None]


def eight(p): return (p * 8)[:8]
def song(four): return sum((eight(p) for p in four), [])
def kicks(): return [(b * BAR + i * S16, int(c) / 9) for b, row in enumerate(song(KICK)) for i, c in enumerate(row) if c != '.']
def snares(): return [(b * BAR + i * S16, int(c) / 9 * .7) for b, row in enumerate(song(SNARE)) for i, c in enumerate(row) if c not in '.1234']


def fight_1():
    """calm start: a low pulse, one huge drum, tension far away"""
    n = BAR * BARS; dry, far, bed, pul = Tape(n), Tape(n), Tape(n), Tape(n); t = np.arange(n); r = rng(31)
    for b in range(0, BARS, 2):                                    # the huge drum
        dry.add(boom(tuned(ROOTS[b]))[b // 2 % 2], b * BAR, -7)
        if b % 8 == 6: dry.add(boom(tuned(ROOTS[b + 1]))[1], (b + 1) * BAR + 10 * S16, -10)
        if b % 8 == 2: dry.add(boom()[1], (b + 1) * BAR + 13 * S16, -12)
    beat = ['6..3..4...3..3..', '5..3..4...3.3.3.', '6..3..4...3..3..', '5..3..4..4..4.3.']
    play(dry, Set(soft(), 1), fill_bars(beat, {8: '6..4..4..4.4.444', 16: '6.4.4..4..4.4455', 24: '6...4...4...4...', 32: '5..4..4...4.4.4.'}), 2,
        -11, (-.25, .25), .004)
    play(dry, Set(high(), 4), fill_bars(['................', '..........3..4..', '................', '..........3.3.4.'],
        {8: '........3.3.4.45', 16: '......3.3.343445', 32: '........3..4..4.'}), 5, -21, (-.6, .6), .004)
    muted = ['8.4.4.8.4.4.7.4.', '8.4.4.8.4.4.7.45', '8.4.4.8.4.4.7.4.', '8.4.5.8.4.5.7.55']                    # muted synth in threes: 3 3 2
    for b, row in enumerate(fill_bars(muted, {8: '8.4.4.8.4.5.7.67', 16: '8.4.4.8.5.5.7787', 24: '8...7...7...7...', 32: '8.4.5.8.4.5.7...'})):
        m = low(ROOTS[b], 41); o = .5 - .5 * np.cos(2 * np.pi * (b + .5) / 8)
        for i, c in enumerate(row):
            if c != '.':
                v = int(c) + .4 * r.standard_normal()
                x = growl(m + riff(b, i), .2, 340 + 900 * o * v / 8 + 40 * v, 150, .35, int(r.integers(1e6)), 4, 9)
                pul.add(damp(fade(x, .002, .02), .03, .045), b * BAR + i * S16 + r.standard_normal() * 40, -15 - 7 * (9 - v) / 8)
    pul.run(lambda z: hp(z, 75)); e = lp(hp(pul.x, 250), 2600)
    pul.x = pul.x + np.roll(e[:, ::-1] * [1, .3], 3 * S16, 0) * gain(-8) + np.roll(e * [.3, 1], 6 * S16, 0) * gain(-13)
    play(far, Set(anvil(.8), 3), fill_bars(['................', '............5...', '................', '......4.........', '..............4.',
        '................', '....4...........', '..........5..3..'], {}), 4, -16, (-.8, .8), .006)
    play(far, Set(brake(), 5), fill_bars(['................', '................', '..........4.....', '................', '................',
        '......3.........', '................', '............5...'], {}), 6, -18, (-.7, .7), .006)
    play(far, Set(scrap(), 7), fill_bars(['................'], {9: '........4.......', 17: '4...............', 25: '..........4.....'}), 8, -20,
        (-.5, .5))
    # a gong slowed to a low F, sounding all the time
    g = lib(f'{STRUCK}Gong 1/gong_p.wav', False); g = ready(lp(speed(g, .609), 1500), end=30)
    for i, b in enumerate((0, 8, 16, 24)): bed.add(fade(hp(g[:n_of(20)], 60), 1.5, 6), b * BAR - n_of(.2), -17 - i % 2 * 2, (-.3, .3)[i % 2])
    d = np.zeros((n, 2)); m = np.repeat(np.array([low(q) for q in ROOTS]), BAR).astype(float)
    m = signal.filtfilt([1 / 2400] * 2400, 1, np.r_[m, m[:5000]])[:n]
    # drone under everything, its light opens and closes
    for v, (step, cents, ph) in enumerate(((0, -6, 0), (0, 7, .4), (12, 4, .7), (7, -5, .2))):
        q = saw(hz(m + step) * 2 ** (cents / 1200), ph); d[:, v % 2] += q * (.8 if v < 2 else .35)
        d[:, 1 - v % 2] += q * (.5 if v < 2 else .2)
    lfo = .5 - .5 * np.cos(2 * np.pi * t / (BAR * 4)); q = Tape(n); q.x = d
    a, c = q.copy().run(lambda z: lp(hp(z, 58, 3), 130, 2)), q.copy().run(lambda z: lp(hp(z, 90), 620, 2))
    q.x = (a.x * .5 + c.x * (.12 + .6 * lfo)[:, None]) * pump(kicks(), n, 5)[:, None]; bed.put(q, -20)
    # strings breathe in
    for b, step, w in ((4, F, 'cello_trem'), (6, Gb, 'viola_trem'), (12, Gb, 'cello_trem'), (14, C - 12, 'cello_trem'), (18, Db, 'viola_trem'),
        (22, C, 'viola_trem'), (28, F, 'cello_trem'), (30, Gb, 'viola_trem')):
        x = note(w, 53 + step, 1, 3.3); bed.add(shape(x, np.sin(np.pi * np.arange(len(x)) / len(x)) ** 1.5), b * BAR, -17, .3 if w[0] == 'c' else -.3)
    # the four notes, once, as if from the next hall
    for k, (at, l, step) in enumerate(MOTIF * 2):
        x = note('horn_long', 53 + step, 1, l * S16 / SR + .5)
        at = (4 if k < 4 else 20) * BAR + at * S16 - at_beat(x)
        far.add(lp(x, 1300), at, -21, -.2); dry.add(hp(lp(x, 1500), 150), at, -21, -.2)
    # and the foundry itself, close by: toms, chains, a scraped plate, the breath of the furnace
    floor = Tape(n)
    play(floor, Set(tom(), 11), fill_bars(['......6...5.....', '..........6..5..', '......6...5.....', '..6...5...6..55.'],
        {8: '..6...6..6..6.67', 16: '6..6..6..6..6677', 24: '6...6...6...6...', 32: '..6...5..5......'}), 12, 0, (-.5, .5), .005)
    play(floor, Set(chain(), 13), fill_bars(['............5...', '................', '....6.......4...', '..............5.', '................',
        '....5...........', '........6.......', '..4.........5...'], {}), 14, -1, (-.7, .7), .008)
    roar = hp(clip('386164')[n_of(.4):], 160); w = clip('386162')[n_of(.4):]; w = hp(w, 160)
    for b in range(0, BARS, 2):                                    # in before the bar, out after it
        for x, at, L, sp, g, p in ((w, -6 * S16, 6 * S16, 1.35, -5, -.4), (roar, 0, 14 * S16, .9, 0, .3)):
            y = speed(x, sp)[int(r.integers(9000)):][:L]; e = np.linspace(0, 1, len(y))
            floor.add(shape(norm(y), np.sin(np.pi * e ** (1.6 if at < 0 else .45)) ** 1.5), b * BAR + at, g - 3, p)
    x = lp(hp(speed(lib(f'{STRUCK}Gong 1/gong_scrape_mf.wav', False), .72), 230), 2600)
    y = speed(lib(f'{STRUCK}Brake Drum/BrakeDrum1_Bowed_rr2_Mid.wav', False), .5)
    # the plate, then for a moment steel that sings under a bow
    for b in (2, 10, 18, 26):
        floor.add(fade(norm(x)[:n_of(6)], .9, 3), b * BAR, -2, (-.45, .45)[b // 8 % 2])
        floor.add(fade(speed(norm(y)[n_of(2.5):n_of(7)], (1, 1.0595)[b == 10]), 1.4, 2.4), (b + 3) * BAR, -18, (.4, -.4)[b // 8 % 2])
    far.echo(hall(4.5, 21, 3600, 1.2, 1.6), 1, 220, 5000); floor.echo(HALL, -8, 250); dry.echo(HALL, -13)
    bed.echo(HALL, -12); pul.echo(HALL, -16); x = desk((dry, -24), (far, -24), (bed, -28), (pul, -26), (floor, -21))
    x.x *= .35 + .65 * gaps(n); return x


def fight_2():
    """the whole drum floor"""
    n = BAR * BARS; kit, skins, steel = Tape(n), Tape(n), Tape(n)
    play(kit, Set(kick(), 11), song(KICK), 12, -4.5, 0, .0008, 8); play(kit, Set(snare(), 13), song(SNARE), 14, -3, 0, .0012, 14)
    play(skins, Set(big(), 15), song(BIG), 16, -7.5, (-.12, .12), .003, 10, Set(big(True), 25))
    play(skins, Set(mid(), 17), song(MID), 18, -10.5, (-.6, .6), .003, 9)
    play(steel, Set(tick(), 19), song(HAT), 20, -9.5, (-.35, .35), .0015, 11)
    play(steel, Set(anvil(), 21), song(ANVIL), 22, -14, (-.7, .7), .003, 10)
    play(steel, Set(air(), 23), fill_bars(['..............5.', '......4.......5.', '..............5.', '......4...4...5.'],
        {k: '................' for k in (17, 18, 19, 20, 24, 32)}), 24, -13, (-.4, .4), .002)
    for b in (0, 8, 24):
        steel.add(smp(P1 + 'varMetal/Cymbals/clash/crash_hit_fff_loose_2.wav', .8, 3.2, 300), b * BAR, -12, .25)
        steel.add(scrap()[b // 8 % 5], b * BAR, -12, -.3); skins.add(boom()[0], b * BAR, -9)
    for b in (4, 12, 16, 20, 28):
        steel.add(scrap()[(b // 4) % 5], b * BAR, -14, (-1) ** (b // 4) * .5)
        steel.add(smp('RUST/Samples/china_18/cn/oh/cn_vl5_rr1.flac', .9, 1.6, 300), b * BAR, -17, .4 * (-1) ** (b // 4))
    for b, l in ((16, 1.6), (18, 1.6), (22, 3.2)):
        x = ready(lib(f'{SKIN}Timpani 1/Roll/Timpani1_Roll_v5_rr1_Sum.wav', False), end=l)
        skins.add(swell(speed(x, .943), l, 2), (b + (1 if l < 2 else 2)) * BAR - int(len(x) / .943), -11)
    skins.run(lambda z: press(z, -18, 2, .015, .1)); skins.echo(HALL, -10); steel.echo(HALL, -12); kit.echo(ROOM, -15)
    skins.x *= pump(kicks() + snares(), n, 3.5, .11)[:, None]
    x = desk((kit, -18), (skins, -14.5), (steel, -23)).run(lambda z: bell(shelf(z, 2600, 1), 1700, -3, .7)); x.x *= gaps(n)
    # a cymbal backwards leads into the next part
    for b in (8, 16, 32):
        y = turned(smp(P1 + 'varMetal/Cymbals/susp/susp_hit_metal_2_fff.wav', .7, 2., 300), 1.1)
        x.add(y, b * BAR - len(y), -16, (-.3, .3)[b // 8 % 2])
    return x


LINE = [
    ['9.67..8.6.79..6.', '9.67..8.6..96.7.', '9.67..8.6.79..6.', '9.67..8.67.9.78.'],
    ['9.76..8.67.8..7.', '9.76..8.6.78.67.', '9.76..8.67.8..7.', '9.768.8.67.8978.'],
    ['9...............', '................', '9.....8.........', '9.......8.......', '9.....7...7.....', '9.....7...7.7...', '9.7.8.7.9.7.8.7.', '9.9.9.9.9999....'],
    ['9.678.8.6.79.67.', '9.678.8.67.96.7.', '9.678.8.6.79.67.', '9.678.8.67.9978.'],
]


def fight_3():
    """the drive: bass, low synth, brass and strings"""
    n = BAR * BARS; sub, syn, brs, st, gtr = Tape(n), Tape(n), Tape(n), Tape(n), Tape(n); rows = song(LINE)
    r = rng(33); duck = pump(kicks() + snares(), n, 9)
    for b, row in enumerate(rows):
        hits = [i for i, c in enumerate(row) if c != '.'] + [16]
        for i, j in zip(hits, hits[1:]):
            v = int(row[i]); L = min(j - i, 3) * S16 / SR * (.92 if j - i < 3 else 1.); t = b * BAR + i * S16
            o = 12 if v == 6 and i % 4 == 2 else 0; g = -8 * (9 - v) / 8
            m = low(ROOTS[b]) + riff(b, i)
            s = np.sin(2 * np.pi * np.cumsum(hz(m) * 2 ** (.5 * np.exp(-np.arange(n_of(L)) / SR / .012))) / SR)
            sub.add(fade(sat(s, 4), .004, .025), t, g - 9)
            x = growl(m + 12 + o, L, 1500 + 260 * v * (1 + .3 * r.standard_normal()), 190 + 25 * v, .5, int(r.integers(1e6)),
                slide=(-2 if v > 7 and i else 0))
            syn.add(fade(x, .002, .02), t, g - 12)
            gtr.add(chug(m + 12 if o else m, round(L, 2), int(r.integers(6)), .9 if j - i > 2 else .3, 14, False), t + r.standard_normal() * 60,
                g - 17)
    for b in range(0, BARS, 2):                                    # a long beating note with a slow mouth, wider than the bass
        m = low(ROOTS[b], 41); L = 2 * BAR / SR
        if 16 <= b < 20: L *= .98
        k = 5 + b % 3; f = saw(np.full(n_of(L), hz(m)), .1) + saw(np.full(n_of(L), hz(m) * 1.007), .6)
        h = saw(np.full(n_of(L), hz(m) * .9935), .3) + saw(np.full(n_of(L), hz(m + 7)), .8) * .6
        x = np.stack([f, h], axis=1) / 2.4; q = np.zeros_like(x); bk = 64; z = np.zeros((2, 2))
        ph = np.arange(len(x)) / (BAR / k)
        for i in range(0, len(x), bk):
            c = 260 + 900 * (.5 - .5 * np.cos(2 * np.pi * ph[i])) ** 2; w = 2 * np.pi * c / SR; al = np.sin(w) / 3.2
            cs = np.cos(w); a0 = 1 + al
            q[i:i + bk], z = signal.lfilter(np.array([(1 - cs) / 2, 1 - cs, (1 - cs) / 2]) / a0, [1, -2 * cs / a0, (1 - al) / a0], x[i:i + bk],
                axis=0, zi=z)
        syn.add(fade(hp(sat(q, 9), 110), .02, .06), b * BAR, -23)
    def stab(tape, at, step, v, long=0.):                          # low brass together, short or held
        m = 41 + step
        for i, (who, oct, g, p, sh) in enumerate((('bone', 0, 0, -.45, 0), ('bone', 0, -1, .45, 0), ('tuba', -12 if m < 47 else 0, -2, 0, 0),
            ('horn', 12, 2, .25, 0), ('bone', 12, 0, -.15, 0), ('bone', 7, -9, .1, 0))):
            who = {'bone': 'bone_long', 'tuba': 'tuba_long', 'horn': 'horn_long'}[who] if long else who
            x = note(who, m + oct, 1 + int(r.integers(4)), long + .15 if long else .55, sh)
            e = shape(x, curve([(0, .75), (.06, .8), (max(.1, long * .85), 1.15), (max(.12, long * .95), .9), (long + .4, 0)],
                len(x) / SR)) if long else x
            tape.add(e, at - at_beat(x) + r.standard_normal() * 150, g + v - 7, p)
        # a saw under the brass, so that it stands like a wall
        w = growl(m, long + .1 if long else .3, 2600, 300, .4, int(r.integers(1e6)), 5, 14)
        syn.add(damp(fade(w, .003, .04), long * .5 + .05, long * .3 + .06), at, v - 16)
    def phrase(b, notes, v=0.):                                     # held notes that begin with a stab
        for s, l, step in notes: at = b * BAR + s * S16; L = l * S16 / SR; stab(brs, at, step, v); stab(brs, at, step, v - 5, L * .92)
    late = MOTIF[:3] + [(26, 3, C - 12), (29, 3, Db - 12)]
    for b, p, v in ((0, MOTIF, 0), (4, MOTIF, 0), (6, late, .5), (8, MOTIF, 0), (10, [(0, 10, Ab), (10, 6, B), (16, 10, Bb), (26, 6, Eb - 12)], 0),
        (12, RISEN, 0),
        (14, [(0, 6, C), (6, 4, Db), (10, 6, C), (16, 6, Gb), (22, 10, C - 12)], .5), (24, MOTIF, .5), (28, TURN, 1)):
        phrase(b, p, v)
    for b, step in ((16, Db - 12), (18, Db - 12), (20, C - 12), (21, C - 12), (22, Gb)):
        stab(brs, b * BAR, step, 1.5); stab(brs, b * BAR, step, -1, 1.45); stab(brs, b * BAR, step + 7, -5, 1.45)
    for i, s in enumerate((0, 2, 4, 6, 8, 9, 10, 11)):
        stab(brs, 23 * BAR + s * S16, (C - 12, C - 12, Db - 12, Db - 12, Eb - 12, Eb - 12, Gb, Gb)[i], -2 + i * .4)
    for i, s in enumerate((0, 3, 6)):
        stab(brs, 31 * BAR + s * S16, (C, B, Gb)[i] - (12 if i == 0 else 0), 1)
        stab(brs, 26 * BAR + (0, 10, 16)[i] * S16, (Gb, Ab, C)[i], -1)
    for i, s in enumerate((0, 3, 6, 10, 12, 14)): stab(brs, 30 * BAR + s * S16, (B, B, C, B, C, Db)[i] - 12, -1.5 + i * .4)
    for b in range(BARS):                                          # cellos and basses dig in on the off beats
        if 16 <= b < 20: continue
        for i, v in ((3, -4), (6, -2), (11, -4), (14, -1)) if b % 4 < 3 else ((3, -3), (6, -2), (9, -3), (12, -1), (14, 0)):
            for who, o, p in (('cello', 12, -.35), ('cello', 0, .3), ('bass', 0, 0)):
                x = note(who, low(ROOTS[b], 41) + o - (12 if who == 'bass' else 0), 1 + (b + i) % 2, .4)
                st.add(x, b * BAR + i * S16 - at_beat(x, .6, .06) + r.standard_normal() * 200, v - 12, p)
    brs.run(lambda z: sat(bell(bell(bell(bell(hp(z, 60), 330, -3.5, .8), 580, -2.5, 1.), 523, -5, 5), 2200, 1, .7), 7))
    gtr.run(lambda z: lp(hp(z, 140), 1800, 3)); st.run(lambda z: bell(hp(z, 90), 3000, 3, .8))
    syn.run(lambda z: bell(hp(z, 100), 350, -3, .8))
    brs.run(lambda z: shelf(z, 900, -3))                           # covered brass: the light above it belongs to the layers that are still to come
    sub.x *= duck[:, None]; syn.x *= duck[:, None]; gtr.x *= duck[:, None]
    brs.x *= pump(snares() + kicks(), n, 3, .12)[:, None]; brs.echo(HALL, -10); st.echo(ROOM, -10)
    syn.echo(ROOM, -18)
    # the floor gives way when a new part begins
    for b, g in ((8, -10), (16, -5), (24, -7)):
        sub.add(fall(2.6, 53, b, 17, 6), b * BAR, g - 6)
    x = desk((sub, -19), (syn, -21), (brs, -15), (st, -20), (gtr, -21)); x.x *= gaps(n); return x


def fight_4():
    """last round: a bell tolls the four notes, strings high above that will not stop, a marching snare"""
    n = BAR * BARS; st, dr, hi, br, be = Tape(n), Tape(n), Tape(n), Tape(n), Tape(n)      # strings, drums, small steel, brass, the bell
    for b, step in ((0, F), (2, Ab), (4, Gb), (6, C - 12), (8, F), (10, Ab), (12, Gb), (14, C - 12), (16, Ab), (18, F), (20, C - 12), (22, Gb),
        (24, F), (25, Ab), (26, Gb), (27, C - 12), (28, F), (29, Ab), (30, B), (31, C)):
        be.add(toll(65 + step), b * BAR, 0, .15 * (-1) ** b)
    be.run(lambda z: bell(hp(z, 240), 1500, 3, .7)); be.echo(HALL, -5); r = rng(44)
    top = [F, F, Gb, Gb, Ab, Ab, B, B, F, F, Ab, Ab, Bb, Bb, C, C]
    cells = ['9.669.669.669696', '9.669.66966996.6', '9.669.669.669696', '9669.6696.699669']
    shapes = [[0, 0, 0, 1, 0, 0, 3, 0, 0, 0, 1, 0, 0, 6, 0, 1], [0, 0, 1, 0, 3, 0, 1, 0, 0, 0, 6, 0, 3, 0, 1, 0]]
    for b in range(BARS):
        if 16 <= b < 18: continue
        step = top[b] if b < 16 else (Db - 12 if b < 20 else C - 12) if b < 24 else [F, Ab, Gb, C - 12, F, Ab, B - 12, C - 12][b - 24]
        row = cells[b % 4] if b not in (23, 31) else '9.9.9.9.9999....' if b == 23 else '9..9..9...9.99..'
        for i, c in enumerate(row):
            if c == '.': continue
            v = int(c); m = 53 + step + shapes[b // 2 % 2][i]; t = b * BAR + i * S16
            for who, o, g, p in (('viola', 12, -2, .5), ('violin', 24, 0, -.6), ('violin', 24, -1, .3), ('violin', 36, -3, -.2),
                ('viola', 24, -2, .7), ('cello', 0, -9, 0)):
                x = note(who, m + o - 12 * (m + o > 93), 1 + int(r.integers(2)), .26)
                st.add(x, t - at_beat(x, .55, .06) + r.standard_normal() * 220, g - 14 - 15 * (9 - v) / 8, p)
    march = [f'{P1}drums/snare/drum3_marching/snare3_{k}.wav' for k in ('fff_1', 'f_1', 'f_2', 'rimshot_ff_1')]
    sn = [norm(fade(hp(smp(k, 1.06, .22), 240), .0004, .08), -3) for k in march]
    roll = ['5.334.435.334344', '5.33443354334434', '5.334.435.334344', '54335433555566.7']; up = '3334444555566677'
    play(dr, Set(sn, 45), fill_bars(roll, {8: '5433543345566778', 16: up, 17: '................', 18: '................', 19: '................',
        20: '........33334455', 23: '4433445544556677', 24: '7.7.7.7.7777....', 32: '7..7..7.6677....'}), 46, -14, (-.15, .15), .0025, 13)
    small = ['7.557.557.557.75', '7.557.577.557755', '7.557.557.557.75', '7.577.577.575777']
    play(dr, Set(high(), 47), fill_bars(small, {16: '7755775577777777', 17: '................', 18: '................', 19: '........7.......',
        20: '7.......7...7.7.', 24: '9.9.9.9.9999....', 32: '9..9..9...9.99..'}), 48, -15, (-.75, .75), .003, 10)
    play(hi, Set(tick(), 49), fill_bars(['4354435443544354', '4354435443544355'],
        {17: '................', 18: '................', 24: '5555555566667...', 32: '5555555555......'}), 50, -20, (-.7, .7), .0015, 9)
    play(hi, Set(brake(), 51), fill_bars(['..5.....5..5....', '..5..5..........', '..5.....5..5....', '..5..5....5..5..'],
        {17: '................', 18: '................', 24: '................', 32: '................'}), 52, -19, (-.6, .6), .003)
    for b, step, L in ((0, F, 8), (8, Gb, 4), (12, F, 4), (18, Db, 2), (20, C, 4), (24, F, 4), (28, Gb, 3.5)):   # one high note that never settles
        for who, o, p in (('violin_trem', 24, -.5), ('viola_trem', 24, .5), ('violin_trem', 25 if L > 3 else 24, .2)):
            x = note(who, 53 + o + step - 12 * (step > 6), 1, min(6.5, L * BAR / SR + .2))
            e = np.linspace(.15, 1, len(x)) ** 1.5; st.add(fade(shape(x, e), .4, .15), (b + L) * BAR - len(x), -17, p)
    # the four notes, high, over everything
    for b, notes in ((4, MOTIF), (12, RISEN), (24, MOTIF), (28, TURN)):
        for s, l, step in notes:
            for who, o, g, p in (('horn', 12, 0, -.3), ('horn_long', 12, -3, -.3), ('trumpet', 24, -5, .3), ('bone', 12, -4, .1)):
                x = note(who, 41 + o + step, 1 + int(r.integers(4)), l * S16 / SR if 'long' in who else .5)
                br.add(x, b * BAR + s * S16 - at_beat(x), g - 14, p)
    st.run(lambda z: shelf(bell(hp(z, 560, 3), 3400, 5, .7), 7500, 6)); hi.run(lambda z: hp(z, 2500))
    br.run(lambda z: sat(hp(z, 170), 6)); dr.echo(ROOM, -12); st.echo(HALL, -11); hi.echo(HALL, -12)
    br.echo(HALL, -8)
    st.run(lambda z: shelf(z, 3000, 3)); x = desk((st, -16.5), (be, -19.5), (dr, -27), (hi, -24), (br, -19.5))
    x.x *= pump(kicks() + snares(), n, 4, .12)[:, None] * gaps(n); return x


def fight_5():
    """nearly down: twice as fast, an alarm, steel in every sixteenth"""
    n = BAR * BARS; dr, cl, al, hi, gt = Tape(n), Tape(n), Tape(n), Tape(n), Tape(n); r = rng(55); rest = (24, 32)
    play(dr, Set(kick(), 56), fill_bars(['..5.7.....7.7...', '..5.7...5...7.5.', '..5.7.....7.7...', '..5.7.7...7.7.77'],
        {17: '....7...7...7...', 18: '7...7...7...7...', 19: '....7...7...7...', 20: '7...7...7.7.7777', 24: '9.9.9.9.9999....',
        32: '..7..7..7...7...'}), 57, -8, 0, .001, 8)
    play(cl, Set(clap(), 58), fill_bars(['....8.......8...', '....8.......8..5', '....8.......8...', '....8..5....8.65'],
        {24: '....8...8...8...', 32: '....8.......9...'}), 59, -9.5, (-.1, .1), .0012, 10)
    play(hi, Set(tick(), 60), fill_bars(['7465746574657465', '7465746574667465', '7465746574657465', '7465766576657667'],
        {24: '7676767678787...', 32: '767676767676....'}), 61, -11, (-.8, .8), .001, 12)
    hats = [smp(f'RUST/Samples/hihat_14/cl/cl/ht_cl_vl6_rr{i}.flac', 1.1, .08, 4000) for i in (1, 2, 3, 4)]
    play(hi, Set(hats, 62), fill_bars(['..6...6...6...6.'], {24: '................', 32: '................'}), 63, -17, .3, .001)
    play(hi, Set([damp(x, .05, .06) for x in anvil(1.3) + brake()], 64),
        fill_bars(['8..7..8.6.8..7..', '8..7..8.6.8.7.86', '8..7..8.6.8..7..', '8.68.68.68.68.88'], {24: '8.8.8.8.8888....', 32: '9..9..9.........'}),
        65, -13, (-.6, .6), .002)
    gun = smith(GUNS[0], 1., 500); gun2 = smith(GUNS[1], 1.1, 500)                      # riveting hammers fire into the gaps
    for b in range(3, BARS, 4):
        x = (gun, gun2)[b // 4 % 2]
        hi.add(swell(x, 0, .8), (b + 1) * BAR - len(x) - (0 if b % 8 == 3 else 2 * S16), -15, (-.5, .5)[b // 4 % 2])
    rows = fill_bars(['9.6.8.66..9.8.6.', '9.6.8.66..9.8.99', '9.668.6..69.8.6.', '9.6.8.6.9.8.7.99'],
        {17: '9.......8.......', 18: '9.......8...8...', 19: '9...8...9...8...', 20: '9.8.9.8.9.8.9999', 24: '9.9.9.9.9999....',
        31: '9.668.6..69.8.66', 32: '9..9..9...9.99..'})
    for b, row in enumerate(rows):                                  # low strings locked to the double kick
        m = low(ROOTS[b]); hits_ = [i for i, c in enumerate(row) if c != '.'] + [16]; m = m if m < 34 else m - 12
        for i, j in zip(hits_, hits_[1:]):
            v = int(row[i]); L = min(j - i, 3 if v > 8 else 1.6)
            gt.add(chug(m + riff(b, i), round(L * S16 / SR, 2), int(r.integers(8)), 1. if v > 8 else .3),
                b * BAR + i * S16 + r.standard_normal() * 80, -15 - 6 * (9 - v) / 8)
    alarm = ['8.....7.......5.', '8.....7...7.....', '................', '....6.6.8.......', '8.....7.......5.', '8.....7...7.....',
        '7.5.7.5.7.5.7.5.', '7.5.7.5.7.557.66']
    for b in range(BARS):                                           # the alarm: brass and wire, a half step apart, never on the beat for long
        up = b % 8 // 2; row = alarm[(b + (4 if 8 <= b < 16 else 0)) % 8] if b + 1 not in rest else '................'
        for i, c in enumerate(row):
            if c == '.': continue
            v = int(c); t = b * BAR + i * S16; m = 65 + (0, 0, 1, 3)[up]
            for who, q, g, p in (('trumpet', 0, 0, -.45), ('trumpet', 1, -1, .45), ('horn', -12, -3, 0)):
                x = note(who, m + q, 1 + (i + b) % 2, .22)
                al.add(fade(x, .001, .06), t - at_beat(x, .5, .06) + r.standard_normal() * 140, g - 15 - 6 * (9 - v) / 8, p)
            L = .13; k = np.arange(n_of(L)) / SR
            w = sum(saw(np.full(len(k), hz(m + 12 + d)), .37 * j) for j, d in enumerate((0, 1.0, -.08)))
            w = bp(w / 3, 900, 4500) * decay(L, .05, .002)
            al.add(sat(w, 8), t, -15 - 6 * (9 - v) / 8, .2 * (-1) ** i)
    for b in (2, 10, 18, 26, 30):                                   # and a siren that climbs a tritone
        k = np.arange(int(BAR * .97)) / BAR; f = hz(77) * 2 ** ((6 * k ** 1.5 + .25 * np.sin(2 * np.pi * 9 * k)) / 12)
        w = np.stack([saw(f), saw(f * 1.012, .4)], axis=1) + saw(f * 2 ** (1 / 12), .7)[:, None] * .5
        al.add(fade(shape(sat(bp(w / 3, 900, 4000), 10), .25 + .75 * k), .03, .02), b * BAR, -17)
    for b in (7, 15, 23, 31): x = riser(2 * BAR / SR, b, 400, 10000, (65, 66), 7); hi.add(x[:-3 * S16] if b in (23, 31) else x, (b - 1) * BAR, -19)
    al.run(lambda z: bell(hp(z, 260), 2600, 3, .8)); gt.x *= pump(kicks() + snares(), n, 3, .1)[:, None]
    al.echo(HALL, -9); hi.echo(ROOM, -14); cl.echo(ROOM, -13); gt.echo(ROOM, -18)
    gt.run(lambda z: bell(bell(hp(z, 400), 1900, 5, .7), 523, -5, 5)); al.run(lambda z: bell(hp(z, 700), 3000, 5, .8))
    hi.run(lambda z: bell(hp(z, 2800), 4200, 3, .8))
    # steel leads: it has the top of the spectrum for itself
    x = desk((dr, -28), (cl, -17.5), (al, -18.5), (hi, -15.5), (gt, -21)); x.x *= gaps(n, (20,)); return x


def dressed(t, air_=2., drive=2.5, thr=-16.):
    """each layer's own finish: low end in the middle, a little glue, air"""
    return t.run(lambda z: shelf(press(sat(narrow(z), drive), thr, 1.8, .015, .14), 7500, air_))


def stack_limit(layers, top=-1.2):
    """no stack may peak over `top`: where the full stack would, all layers give way together for a moment"""
    g = np.ones(len(layers[0])); part = np.zeros_like(layers[0])
    for x in layers: part = part + x; g = np.minimum(g, np.minimum(1, gain(top) / np.maximum(np.max(np.abs(part), axis=1), 1e-9)))
    k = n_of(.002); w = np.r_[g[-n_of(.5):], g, g[:n_of(.1)]]; w = minimum_filter1d(w, 2 * k + 1)
    r = np.exp(-1 / (.07 * SR)); o = np.empty(len(w)); s = 1.
    for i, v in enumerate(w): s = v if v < s else min(v, 1 - (1 - s) * r); o[i] = s
    o = uniform_filter1d(o, k)[n_of(.5):n_of(.5) + len(g)]; return [x * o[:, None] for x in layers], o


STACK = (-22.5, -18, -16, -15, -14)                                  # loudness of the first layer, of the first two, and so on


def balance(layers):
    """finds the level of each layer so that every stack is as loud as it should be"""
    out, total = [], 0.
    for x, want in zip(layers, STACK):
        g = want - lufs(x) if not out else 10 * np.log10(10 ** (want / 10) - 10 ** (lufs(total) / 10)) - lufs(x)
        for _ in range(3): g += 1.6 * (want - lufs(total + x * gain(g)))
        x = x * gain(g); out.append(x); total = total + x
    return out


def fight():
    made = []
    for i, fn in enumerate((fight_1, fight_2, fight_3, fight_4, fight_5), 1):
        x = fn(); x.x *= gain(-19 - lufs(x.x)); x = dressed(x).x; made.append(limit(x * gain(-19 - lufs(x)), -3, .05))
        print('fight', i, 'made', flush=True)
    made, g = stack_limit(balance(made)); print('stack limiter: deepest', round(db(g.min()), 1), 'dB, mean', round(db(g.mean()), 2), 'dB')
    deliver(**{f'fight_{i}': x for i, x in enumerate(made, 1)})


# ================================================================ the other pieces
def braam(tape, at, step, sec, v=0., base=41):
    """a wall of low brass over a synth of the same note"""
    m = base + step
    for who, o, g, p, sh in (('bone_long', 0, 0, -.5, 0), ('bone_long', 0, 0, .5, 5), ('tuba_long', -12 if m < 48 else 0, 1, 0, 0),
        ('horn_long', 12, -1, .3, 0), ('bone_long', 12, -6, -.3, 0), ('bone_long', 7, -11, -.2, 0)):
        x = note(who, m + o, 1, sec, sh); e = curve([(0, .7), (.05, 1), (sec * .5, .8), (sec, 0)], len(x) / SR)
        tape.add(shape(x, e), at - at_beat(x), g + v - 9, p)
    s = growl(m - 12, sec, 1300, 90, .55, 7, 7, 14); tape.add(shape(fade(s, .004, sec * .3), np.linspace(1, .2, len(s))), at, v - 12)


def menu():
    """slow, wide, in the dark. 16 bars at 72 beats a minute, as long as the fight piece: from far away, near, empty, near again"""
    bar, q = 160000, 40000; n = 16 * bar
    dry, far, bed, br, small, st = Tape(n), Tape(n), Tape(n), Tape(n), Tape(n), Tape(n); r = rng(77)
    near = lambda b: 4 <= b < 8 or b >= 12
    roots = [F, F, Gb, C, F, F, Ab, Gb, Db, Db, Ab, Gb, F, F, Gb, C]
    for b in range(16):                                            # the hammer of the hall: one blow, an answer, a long wait
        dry.add(boom(tuned(roots[b]))[b % 2], b * bar, -4 if near(b) or b % 2 == 0 else -9)
        dry.add(big(True)[b % 6], b * bar, -11 if near(b) else -17)
        if b % 2: dry.add(big(True)[(b + 2) % 6], b * bar + int(2.5 * q), -16); dry.add(big(True)[(b + 3) % 6], b * bar + 3 * q, -12)
        if near(b) and b % 2 == 0: dry.add(big()[(b + 1) % 6], b * bar + int(3.5 * q), -17); dry.add(mid()[b % 7], b * bar + int(3.75 * q), -18, .4)
        if b in (7, 11, 15):
            for i, s_ in enumerate((2, 2.5, 3, 3.25, 3.5, 3.75)):
                dry.add(mid()[(b + i) % 7], b * bar + int(s_ * q) + int(r.standard_normal() * 200), -18 + i * .9, (-1) ** i * .5)
        far.add(anvil(.7)[b % 7], b * bar + int((1, 3, 1.5, 2)[b % 4] * q) + int(r.standard_normal() * 300), -14 - b % 3 * 2, (-1) ** b * .55)
        if b % 4 == 2: far.add(scrap()[b // 4 % 5], b * bar + int(3.5 * q), -18, -.4)
        if b % 4 == 1: far.add(brake()[b // 4 % 5], b * bar + int(.75 * q), -18, .6)
    for i in range(16 * 8):                                         # a slow clockwork of small steel
        if i % 8 not in (0, 5):
            small.add(tick()[i % 7], i * q // 2 + int(r.standard_normal() * 90), -(i % 2) * 5 - 2 * r.random(), .6 * np.sin(i * .7))
    m = np.repeat(np.array([low(k) for k in roots]), bar).astype(float)
    m = signal.filtfilt([1 / 4800] * 4800, 1, np.r_[m, m[:9000]])[:n]; d = np.zeros((n, 2))
    for v, (o, c, ph) in enumerate(((0, -5, 0), (0, 6, .5), (12, 5, .2), (12, -7, .7), (19, 3, .4))):
        w = saw(hz(m + o) * 2 ** (c / 1200), ph); d[:, v % 2] += w * (.7 if v < 2 else .3)
        d[:, 1 - v % 2] += w * (.5 if v < 2 else .12)
    lfo = .5 - .5 * np.cos(2 * np.pi * np.arange(n) / (4 * bar)); z = Tape(n); z.x = d
    a, c = z.copy().run(lambda y: lp(hp(y, 40), 140)), z.copy().run(lambda y: lp(hp(y, 100), 520))
    z.x = (a.x * .6 + c.x * (.08 + .5 * lfo)[:, None]) * pump([(b * bar, 1) for b in range(16)], n, 6, .5)[:, None]
    bed.put(z, -17)
    g = ready(lp(speed(lib(f'{STRUCK}Gong 1/gong_f.wav', False), .642), 1500), end=26)
    for i in (0, 4, 8, 12): bed.add(fade(g, .02, 8), i * bar, -18 - (3 if i % 8 else 0), (-.3, .3)[i // 4 % 2])
    slow = [(0, 5, F), (5, 3, Ab), (8, 5, Gb), (13, 3, C - 12)]    # the four notes, each with room around it
    for b, v in ((4, -3), (12, 0)):
        for at, l, step in slow: braam(br, b * bar + at * q, step, l * q / SR * .95, v)
    # first only a horn at the other end of the hall
    for at, l, step in slow:
        x = note('horn_long', 53 + step, 1, l * q / SR + 1)
        x = lp(shape(x, curve([(0, .6), (.6, 1), (l * q / SR, .7), (l * q / SR + 1, 0)], len(x) / SR)), 1500)
        far.add(x, at * q - at_beat(x), -10, -.25)
    # a line of cellos where the drums leave room
    for at, l, step in ((0, 6, Db), (6, 2, C), (8, 4, Ab), (12, 4, Gb)):
        x = note('cello_long', 53 + step - 12, 1, l * q / SR + 1.)
        st.add(shape(x, curve([(0, 0), (1.2, 1), (l * q / SR, .8), (l * q / SR + 1, 0)], len(x) / SR)), 8 * bar + at * q, -6, .3)
    for b, step in ((2, Gb), (6, Ab), (10, Ab), (14, C - 12)):       # strings rise out of the floor
        for who, o, p in (('cello_trem', 12, -.4), ('viola_trem', 24, .4)):
            x = note(who, 41 + step + o, 1, 6.2); st.add(swell(x, 0, 2), (b + 2) * bar - len(x), -10, p)
    for b in (4, 12):
        x = turned(smp(P1 + 'varMetal/Gong/gong_hit_ff.wav', .8, 3.5, 200), 2.6)
        far.add(x, b * bar - len(x), -14, .2); far.add(riser(2.5, b, 200, 3000), b * bar - n_of(2.5), -26)
    far.echo(hall(5., 23, 4200, 1.2, 1.8), 1, 200, 6000); dry.echo(HALL, -7); st.echo(HALL, -5)
    small.run(lambda y: lp(y, 7000, 1)); small.echo(HALL, -6); br.run(lambda y: sat(bell(hp(y, 45), 300, -3, .8), 6))
    br.echo(hall(3.6, 24, 4200, 1.1, 1.4), -5)
    x = dressed(desk((dry, -21), (far, -21.5), (bed, -25), (br, -19.5), (small, -35),
        (st, -23.5)).run(lambda y: shelf(bell(y, 580, -2, 1.), 2200, 3)), 1.)
    y = limit(x.x * gain(-16.5 - lufs(x.x)), -1.2, .08); deliver(menu=y)


def flat(sec): return Tape(n_of(sec), False)


def victory():
    """short: the four notes again, but this time the last one goes up and stands"""
    d, b, m = flat(11.), flat(11.), flat(11.); q = 20000; r = rng(88)
    for i, (at, step, L) in enumerate(((0, F, 1.), (3, Ab, .45), (4, Bb, 1.6), (8, C, .7), (10, Eb, .7), (12, F + 12, 4.2))):
        g = 1.5 if i in (0, 5) else 0; braam(b, at * q, step, L * 1.1, g)
        for who, o, p in (('trumpet', 24, .35), ('horn', 12, -.35), ('horn_long', 12, -.2)):
            x = note(who, 41 + step - (12 if step > 11 else 0) + o, 1 + i % 2, L if 'long' in who else .5)
            b.add(x, at * q - at_beat(x), -13, p)
        d.add(kick()[i % 4], at * q, -5); d.add(big()[i], at * q, -5); d.add(snare()[i % 4], at * q, -8)
        m.add(anvil()[i], at * q, -13, (-1) ** i * .4)
    for at in (0, 12):
        d.add(boom()[0], at * q, -4)
        m.add(smp(P1 + 'varMetal/Cymbals/clash/crash_hit_fff_loose.wav', .84, 5), at * q, -11, .2)
        m.add(scrap()[at // 12], at * q, -12, -.3)
    for i, s in enumerate((1, 1.5, 2, 5, 5.5, 6, 6.5, 7, 7.25, 7.5, 7.75, 9, 9.5, 10.5, 10.75, 11, 11.25, 11.5, 11.75)):
        d.add(mid()[i % 7], s * q + r.standard_normal() * 130, -11 + (i > 12), (-1) ** i * .5)
        d.add(high()[i % 7], s * q, -16, (-1) ** i * -.6)
    for i in range(8): d.add(big()[i % 6], (14 + i * .5 if i < 4 else 16 + (i - 4) * .25) * q, -9 - (i < 4) * 3)
    d.add(boom()[0], 17 * q, -4); d.add(big()[2], 17 * q, -4); d.add(kick()[0], 17 * q, -6)
    m.add(smp(P1 + 'varMetal/Gong/gong_hit_fff.wav', .8, 6), 17 * q - 2400, -12)
    for step, who, o, p in ((F, 'bone_long', 0, -.4), (C, 'bone_long', 0, .4), (F, 'tuba_long', -12, 0), (F, 'horn_long', 24 - 12, .2),
        (Ab + 1, 'horn_long', 12, -.3), (C, 'cello_trem', 12, .5), (F, 'violin_trem', 24, -.5)):
        x = note(who, 41 + step + o, 1, 3.8)
        b.add(shape(x, curve([(0, .8), (.3, 1), (1.4, .7), (3.8, 0)], len(x) / SR)), 17 * q - at_beat(x), -10, p)
    s = growl(17 + 12, 3.6, 1500, 80, .5, 3, 7); b.add(shape(s, np.linspace(1, 0, len(s)) ** 1.5), 17 * q, -11)
    b.run(lambda z: sat(bell(bell(hp(z, 45), 300, -3, .8), 590, -5, .9), 6)); d.echo(HALL, -9); m.echo(HALL, -8)
    b.echo(HALL, -7); x = dressed(desk((d, -16.5), (m, -22), (b, -17.5)).run(lambda z: shelf(z, 2400, 3))).x
    x = shape(x, curve([(0, 1), (8.3, 1), (10.9, 0), (11, 0)], 11))
    deliver(victory=limit(x * gain(-14.5 - lufs(x)), -1., .08))


def impact(t, at, g=0., deep=True):
    """the largest blow there is"""
    for i, (x, v, p) in enumerate(((boom()[0], -3, 0), (big(True)[0], -4, 0), (big(True)[3], -6, .3), (kick()[0], -5, 0), (snare()[1], -6, 0),
        (clap()[0], -11, -.2), (scrap()[0], -7, -.5), (scrap()[4], -8, .5), (anvil(.6)[1], -12, .2),
        (smp('RUST/Samples/china_18/cn/oh/cn_vl5_rr2.flac', .8, 2.6, 250), -8, -.3),
        (smp(P1 + 'varMetal/Cymbals/clash/crash_hit_fff_loose.wav', .75, 4., 250), -10, .3))):
        t.add(x, at + i * 14, g + v, p)
    if deep: s = tone(2.4, 110, 43.65, .12) * decay(2.4, .3, .002); t.add(sat(s, 8), at, g - 7)


def hush(t, at, sec):
    """the breath before the blow"""
    t.x[at - n_of(sec):at - 60] *= np.linspace(1, 0, n_of(sec) - 60)[:, None] ** 6


def finish(t, name, sec, hold, loud, air_=2.):
    """hold: until here nothing is faded. loud: level of the loudest 0.4 seconds"""
    x = dressed(t, air_).x; x = shape(x, curve([(0, 1), (hold, 1), (sec, 0)], sec))
    deliver(**{name: limit(x * gain(loud - loudest(x, .4)), -1, .12)})


def hit_ko():
    """knock-out"""
    at = n_of(.02); t = flat(5.); b = flat(5.); impact(t, at, 1); t.add(fall(4.6, 41, 1), at, -10)
    t.add(fall(4.6, 49, 2, 20), at, -14, .4); t.add(fall(4.6, 53, 4, 24), at, -17, -.4)
    t.add(ready(lib(P1 + 'varMetal/Gong/gong_hit_fff.wav', False), end=4.6), at - 900, -13)
    # and what falls down after it
    for i in range(9):
        t.add((scrap() + clap())[(i * 3) % 10], at + n_of(.16 + .09 * i + .03 * np.sin(5. * i)), -19 - 1.6 * i, (-1) ** i * .7)
    for who, step, p in (('bone_long', F, -.4), ('bone_long', Gb, .4), ('tuba_long', F - 12, 0), ('cello_trem', B, .5), ('cello_trem', F + 12, -.5)):
        x = note(who, 41 + step, 1, 3.2); b.add(speed(x, .97) if step == Gb else x, at - min(at, at_beat(x)), -11, p)
    t.put(b); t.run(lambda z: bell(hp(z, 32), 300, -3, .8)); t.echo(HALL, -7); finish(t, 'hit_ko', 5., 3.6, -9.5)


def hit_finisher():
    """the call for the last rites: it swells, holds its breath, falls, and the chord stays"""
    t = flat(6.4); at = n_of(1.6); t.add(riser(1.6, 5, 250, 12000, (41, 42, 53), 12), 0, -5)
    x = turned(ready(lib(P1 + 'varMetal/Gong/gong_hit_ff_hard.wav', False), end=2.), 1.6); t.add(x, at - len(x), -9)
    x = turned(smp(P1 + 'varMetal/Cymbals/susp/susp_hit_metal_2_fff.wav', .8, 2., 400), 1.3)
    t.add(x, at - len(x), -8)
    x = speed(ready(lib(f'{SKIN}Timpani 1/Roll/Timpani1_Roll_v5_rr1_Sum.wav', False), end=1.6), .943)
    t.add(swell(x[:at], 0, 2.5), 0, -8); hush(t, at, .11); impact(t, at, 1)
    for who, step, p, g in (('bone_long', F, -.5, 0), ('bone_long', Gb, .5, -2), ('bone_long', C - 12, 0, 0), ('tuba_long', F - 12, 0, 1),
        ('horn_long', F + 12, .3, -3), ('horn_long', B, -.3, -3), ('cello_trem', F + 12, -.6, 0), ('viola_trem', Gb + 12, .6, -1),
        ('bass_long', F - 12, 0, 0)):
        x = note(who, 41 + step, 1, 4.6)
        t.add(shape(x, curve([(0, .85), (.2, 1), (1.6, .55), (4.6, 0)], len(x) / SR)), at - min(400, at_beat(x)), g - 10, p)
    x = growl(29, 4.6, 1600, 70, .45, 9, 7, 16); t.add(shape(x, np.linspace(1, 0, len(x)) ** 1.6), at, -9)
    t.run(lambda z: bell(z, 300, -3, .8)); t.echo(hall(4., 25, 4200, 1.1, 1.4), -7)
    finish(t, 'hit_finisher', 6.4, 4.8, -9.5)


def hit_round():
    """a round opens: the four notes in one breath, the last one is the blow"""
    t = flat(2.8); q = 20000
    for i, (k, g, step) in enumerate(((0, -9, F), (.5, -7, Ab), (.75, -6, Gb))):
        t.add(big()[i], k * q, g); t.add(mid()[i], k * q, g - 2, (-.4, .4, 0)[i]); t.add(clap()[i], k * q, g - 10)
        for who, o, p in (('bone', 0, -.4), ('bone', 12, .4), ('tuba', -12, 0), ('trumpet', 24, .2)):
            x = note(who, 41 + step + o, 1 + i, .3); t.add(damp(x, .1, .05), k * q - min(k * q, at_beat(x)), -8, p)
    impact(t, q, -1, False); braam(t, q, F, 1.5, 0); braam(t, q, C - 12, 1.5, 0); t.add(toll(60, 2.2), q, -13)
    t.echo(HALL, -8); finish(t, 'hit_round', 2.8, 1.5, -10.5)


def hit_fight():
    """the word "fight": one blow under it, and the piece begins in the same instant"""
    t = flat(1.9); at = n_of(.004); impact(t, at, 0); braam(t, at, F, .7, -3); braam(t, at, F - 12, .9, -3); t.add(fall(1.5, 53, 5, 16), at, -15)
    t.echo(HALL, -9); finish(t, 'hit_fight', 1.9, .5, -11)


def hit_super():
    """a super begins"""
    t = flat(1.45); at = n_of(.42); t.add(riser(.42, 8, 500, 14000, (53, 54), 12), 0, -4)
    x = turned(smith(ANVILS[0], .6), .4); t.add(x, at - len(x), -9)
    x = turned(smp('RUST/Samples/china_18/cn/oh/cn_vl5_rr3.flac', 1., 1.5, 400), .42); t.add(x, at - len(x), -9)
    hush(t, at, .05)
    impact(t, at, 0); t.add(fall(.9, 53, 3, 20), at, -11); braam(t, at, F, .8, -1); t.echo(ROOM, -9)
    finish(t, 'hit_super', 1.45, .9, -10)


def tension():
    """the loser stands, swaying: 16 slow beats that go round"""
    q = 40000; n = 16 * q; heart, bed, high_ = Tape(n), Tape(n), Tape(n); k = np.arange(n); r = rng(91)
    for b in range(8):                                             # a heart that will not give up yet
        for at, g in ((0, 0), (13200, -4)):
            f = 88 if at == 0 else 104
            s = tone(.5, f, 46, .03) * decay(.5, .055, .004) + .5 * tone(.5, 2.6 * f, 128, .02) * decay(.5, .035, .003)
            heart.add(sat(s, 12), b * 2 * q + at, g - 9)
            heart.add(soft()[(b + at) % 5], b * 2 * q + at, g - 8); heart.add(lp(mid()[(b + at) % 7], 1700), b * 2 * q + at, g - 5)
        if b % 4 == 0: heart.add(boom()[1], b * 2 * q, -14)
    w = np.zeros((n, 2))
    for i, (m, c, p) in enumerate(((29, 0, 0), (29, 5, .3), (36, -4, .6), (41, 3, .1), (42, -3, .8))):
        f = round(hz(m) * 2 ** (c / 1200) * n / SR) * SR / n; x = saw(np.full(n, f), p)
        w[:, i % 2] += x * (.7 if i < 2 else .2); w[:, 1 - i % 2] += x * (.4 if i < 2 else .1)
    bed.x = w; bed.run(lambda z: lp(z, 430, 2) + .55 * bp(z, 430, 1500, 2)); bed.x *= (.6 + .4 * np.sin(2 * np.pi * k / n * 2 - 1.2))[:, None]
    # breath
    air = Tape(n); air.x = loop(pink(n / SR + 2.5, 92, True), n / SR, 2.); air.run(lambda z: bp(z, 280, 900))
    air.x *= (np.sin(np.pi * (k / (4 * q) + .65)) ** 2 * (.5 + .5 * np.sin(2 * np.pi * k / n)) + .08)[:, None]
    # ringing in the ears, strongest where the loop closes
    ring = [round(f * n / SR) * SR / n for f in (2793.8, 2797.1, 2959.9)]
    high_.x = np.stack([sum(np.sin(2 * np.pi * f * k / SR + i) for f in ring[i:i + 2]) for i in (0, 1)],
        axis=1) * ((.5 + .5 * np.cos(2 * np.pi * k / (8 * q))) ** 2)[:, None]
    x = ready(lib(P1 + 'varMetal/Gong/gong_scrape_1.wav', False), end=5.); bed2 = Tape(n)
    bed2.add(fade(lp(speed(x, .7), 2500), .4, 2.), int(5.5 * q), 0, .5); x = note('violin_trem', 78, 1, 6.5)
    bed2.add(shape(x, np.sin(np.pi * np.arange(len(x)) / len(x)) ** 1.5), int(12.5 * q), -8, -.5)
    # strings that tremble close by: what is left of the piece on a phone
    for at, m, g, pan in ((2, 65, -7, .5), (6.5, 66, -6, -.4), (9, 65, -8, .3), (14, 77, -9, .1)):
        x = note('violin_trem', m, 1, 6.); bed2.add(shape(x, np.sin(np.pi * np.arange(len(x)) / len(x)) ** 1.5), int(at * q), g, pan)
    # a bell, two streets away: the first note and the one that hovers over it
    for b, m in ((4, 53), (12, 54)):
        bed2.add(toll(m), b * q, -7, (-.3, .3)[m - 53])
    heart.echo(HALL, -16, 60); bed2.run(lambda z: lp(z, 3000)); bed2.echo(hall(4., 26, 3600, 1.2, 1.6), 0)
    x = dressed(desk((heart, -22), (bed, -25), (air, -31), (high_, -46), (bed2, -26)), 0).x
    deliver(tension=limit(x * gain(-20 - lufs(x)), -3))


def hits():
    for piece in (hit_ko, hit_finisher, hit_round, hit_fight, hit_super, tension): piece()


HALL, ROOM = hall(2.6, 20, 5200, 1., 1.2), hall(1., 22, 7000, .8, .7)

if __name__ == '__main__':
    want = sys.argv[1:] or ['fight', 'menu', 'victory', 'hits']
    for w in want: {'fight': fight, 'menu': menu, 'victory': victory, 'hits': hits}[w](); print(w, 'done', flush=True)
