"""Voices: the announcer, Mako and Sable. Writes work/out/voices/<name>_<n>.wav (48 kHz, mono).

Words come from an open speech engine (voices_engine.py, the takes that are used lie in takes/), grunts, pain and breath from free recordings.
  python voices.py            everything
  python voices.py call mako  only these"""
import os, sys
import numpy as np
from scipy import signal
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d
from dsp import *
from sources import clip

OUT = os.path.join(HOME, 'out', 'voices')


# tools for voices
def world(x, pitch=1., size=1., slow=1., air=0.):
    """takes a voice apart (WORLD, modified BSD, through pyworld, MIT) and builds it again: pitch factor, size of the throat (over 1 = a bigger body), length, more breath"""
    import pyworld as pw
    x = np.ascontiguousarray(x, dtype=np.float64); f0, t = pw.harvest(x, SR, f0_floor=55, f0_ceil=900); f0 = pw.stonemask(x, f0, t, SR); sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR)
    if size != 1:
        k = np.arange(sp.shape[1]); at = np.minimum(k * size, k[-1]); sp = np.exp(np.array([np.interp(at, k, np.log(r)) for r in sp])).copy(order='C'); ap = np.array([np.interp(at, k, r) for r in ap]).copy(order='C')
    if air: ap = np.clip(ap + air * (1 - ap), 0, 1)
    return pw.synthesize(f0 * pitch, sp, ap, SR, 5. * slow)


def marks(x, floor=55, top=500):
    """one mark per beat of the vocal cords, and one every 6 ms where there is no tone"""
    import pyworld as pw
    f, tt = pw.harvest(np.ascontiguousarray(x), SR, f0_floor=floor, f0_ceil=top); f = pw.stonemask(np.ascontiguousarray(x), f, tt, SR); hop = n_of(.005); y = lp(x, 900, 2); out = []; at = 0; last = None
    while at < len(x):
        v = f[min(int(at / hop), len(f) - 1)]
        if v <= 0: out.append((at, 0)); at += n_of(.006); last = None; continue
        p = int(SR / v); h = p // 2
        if last is None: a = max(0, at - h); at = a + int(np.argmax(np.abs(y[a:a + p]))) if a + p < len(x) else at
        else:
            ref = y[max(0, last - h):last + h]; best = None
            for c in range(at - p // 5, at + p // 5 + 1, 2):
                s = y[max(0, c - h):c + h]
                if len(s) == len(ref) and len(s):
                    q = float(s @ ref) / (np.sqrt(float(s @ s)) + 1e-9)
                    if best is None or q > best[0]: best = (q, c)
            at = best[1] if best else at
        if out and at <= out[-1][0]: at = out[-1][0] + p
        out.append((at, p)); last = at; at += p
    return out


def lower(x, pitch=1., slow=1.):
    """deeper and slower with the vowels and the grain of the real voice kept: every beat of the cords is moved as it is (PSOLA); hisses keep their length"""
    M = marks(x); y = np.zeros(int(len(x) * max(slow, 1) * 1.05) + n_of(.1)); w = np.zeros(len(y)); at = float(M[0][0]); i = 0.; end = 0
    while i < len(M):
        c, p = M[int(i)]; s = p if p else n_of(.006); a = c - s; g = x[max(0, a):c + s]; g = np.pad(g, (max(0, -a), max(0, 2 * s - len(g) - max(0, -a)))); g = g[:2 * s] * np.hanning(2 * s + 1)[:2 * s]; o = int(at) - s
        if o < 0: g = g[-o:]; o = 0
        if o + len(g) > len(y): break
        y[o:o + len(g)] += g; w[o:o + len(g)] += np.hanning(2 * s + 1)[:2 * s][-len(g):]; end = o + len(g); step = s / pitch if p else s; at += step; i += step / s / (slow if p else 1.)
    return (y / np.maximum(w, .35))[:end]


def colour(x, bands_=28):
    """how a voice is coloured: level in bands from 90 Hz to 12 kHz"""
    f = np.abs(np.fft.rfft(x * 1.)) ** 2; k = np.fft.rfftfreq(len(x), 1 / SR); e = np.geomspace(90, 12000, bands_ + 1); v = np.array([10 * np.log10(f[(k >= a) & (k < b)].mean() + 1e-12) if np.any((k >= a) & (k < b)) else np.nan for a, b in zip(e, e[1:])]); m = np.isnan(v)
    v[m] = np.interp(np.flatnonzero(m), np.flatnonzero(~m), v[~m]); return np.sqrt(e[1:] * e[:-1]), v - v.max()


def paint(x, want, most=9., soft=1.6, how=1.):
    """equaliser that brings the colour of x towards `want` (levels as from colour()), at most `most` dB per band"""
    c, v = colour(x); d = gaussian_filter1d(want - v, soft); d = np.clip((d - np.median(d)) * how, -most, most); n = 2048; k = np.fft.rfftfreq(n, 1 / SR); g = np.interp(np.log(np.maximum(k, 1)), np.log(c), d); h = np.fft.irfft(gain(g)); h = np.roll(h, n // 2) * np.hanning(n); return signal.fftconvolve(x, h)[n // 2:n // 2 + len(x)]


def split(x, at):
    """low and high part of a sound, together exactly the sound"""
    h = signal.firwin(511, at, fs=SR); lo = signal.fftconvolve(x, h)[255:255 + len(x)]; return lo, x - lo


def de_ess(x, at=3200, thr=-13., most=20.):
    """holds s, f and t sounds down: where the high part leads, the whole sound stays `thr` dB under the vowels"""
    lo, hi = split(x, at); h, l = follow(hi, .002, .02), follow(lo, .002, .02); top = np.percentile(follow(lo, .004, .04), 96) * gain(thr); lead = np.clip((h / np.maximum(l, 1e-9) - .35) / .5, 0, 1)
    g = np.maximum(gain(-most), np.minimum(1, top / np.maximum(h, 1e-9))); return x * signal.filtfilt([.04], [1, -.96], 1 - lead * (1 - g))


def lead_in(x, most=.11, at=2500):
    """shortens a long f, s or breath before the first vowel to `most` seconds"""
    lo = follow(lp(x, 900), .004, .03); v = int(np.argmax(lo > .22 * peak(lo))); a = max(0, v - n_of(most)); return fade(x[a:], .012 if a else .002, 0)


def pause(x, most=.3, thr=-36.):
    """shortens every silence inside a line to `most` seconds"""
    e = follow(x, .003, .02); quiet = np.r_[False, e < gain(thr) * peak(e), False].astype(int); a, b = np.flatnonzero(np.diff(quiet) == 1), np.flatnonzero(np.diff(quiet) == -1)
    for s, z in zip(a[::-1], b[::-1]):
        if s > 0 and z < len(x) and z - s > n_of(most): x = np.concatenate([fade(x[:s + n_of(most / 2)], 0, .02), fade(x[z - n_of(most / 2):], .02, 0)])
    return x


def gate(x, thr=-42., deep=-30., rel=.06):
    """quiets the room between the sounds"""
    e = follow(x, .002, rel); t = gain(thr) * peak(e); g = np.clip((e / max(t, 1e-9)) ** 2, gain(deep), 1); return x * signal.filtfilt([.02], [1, -.98], g)


def falling(x, a=1., b=.7, hold=.25):
    """tape that slows from speed a to b once `hold` of the sound is over: a cry that falls"""
    t = np.linspace(0, 1, len(x)); r = a + (b - a) * np.clip((t - hold) / (1 - hold), 0, 1) ** 1.3; at = np.r_[0, np.cumsum(1 / r)][:-1]; k = np.arange(int(at[-1]))
    return CubicSpline(np.arange(len(x)), lp(x, 14000, 4))(np.interp(k, at, np.arange(len(x))))


def take(voice, line, seed):
    """a spoken line as the engine gave it. The ones that are used lie in takes/ as Opus files, so nobody needs the engine to build the voices"""
    p = os.path.join(HOME, 'takes', voice, f'{line}_{seed}.wav'); return load(p if os.path.exists(p) else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'takes', voice, f'{line}_{seed}.opus'))
def put(name, n, x): save(os.path.join(OUT, f'{name}_{n}.wav'), x)


def ends(x, start=.002, end=.03): return fade(x, start, min(end, len(x) / SR / 3))


# the announcer: one man, one tone
CALL = {84: -9, 106: -4, 133: 0, 168: 1, 211: 2, 266: 1.5, 336: 1, 423: .5, 533: -.5, 671: -2, 845: -3.5, 1064: -5, 1340: -6, 1688: -7, 2126: -7.5, 2677: -7.5, 3371: -9, 4245: -12, 5346: -15, 6700: -18, 8500: -21, 10700: -25}   # level per third octave


def thirds(x, at):
    f = np.abs(np.fft.rfft(x)) ** 2; k = np.fft.rfftfreq(len(x), 1 / SR); p = np.array([f[(k >= c / 1.1225) & (k < c * 1.1225)].sum() for c in at]) + 1e-15; return 10 * np.log10(p / p[(at > 150) & (at < 6000)].mean())


def tune(x, want=CALL, most=15., rounds=4):
    """equaliser that brings the long spectrum of a call to the common curve, a third octave at a time"""
    at = np.array(list(want), dtype=float); w = np.array(list(want.values()), dtype=float); w = w - 10 * np.log10(np.mean(10 ** (w[(at > 150) & (at < 6000)] / 10))); soft = lambda v: 10 * np.log10(np.convolve(np.pad(10 ** (v / 10), 1, mode='edge'), [.12, .76, .12], 'valid')); done = np.zeros(len(at)); n = 8192; k = np.fft.rfftfreq(n, 1 / SR); y = x
    for _ in range(rounds):
        done = np.clip(done + soft(w) - soft(thirds(y, at)), -most, np.where(at < 150, 5, most)); h = np.fft.irfft(gain(np.interp(np.log(np.maximum(k, 20)), np.log(at), done))); y = signal.fftconvolve(x, np.roll(h, n // 2) * np.hanning(n))[n // 2:n // 2 + len(x)]
    return y


def even(x, level=-20., top=-5.5):
    """all calls equally loud on small speakers: `level` LUFS measured without anything under 260 Hz; the limiter takes from the vowels, so the tone is set again after it"""
    for i in range(6):
        x = x * gain(level - lufs(hp(x, 260, 4))); x = limit(x, top) if peak(x) > gain(top) else x
        if i < 3: x = tune(x, rounds=2)
    return x


def tone_of(x):
    """middle pitch of a voice in Hz"""
    import pyworld as pw
    f, _ = pw.harvest(np.ascontiguousarray(x), SR, f0_floor=55, f0_ceil=500); f = f[f > 0]; return float(np.median(f)) if len(f) else 0.


def hall_on(y, wet, tail, seed=31, dark=3600, size=1.7):
    """a little of a big dark hall, folded to mono, 28 ms late"""
    r = room(hp(y, 200), hall(2.6, seed, dark, .9, size), 0).mean(axis=1); r = np.r_[np.zeros(n_of(.028)), r]; out = pad(y, tail); m = min(len(out), len(r)); out[:m] += r[:m] * gain(wet) * np.sqrt(np.mean(y ** 2) / np.mean(r[:len(y)] ** 2)); return out


def announce(x, aim=92., low=.93, deep=-6., drive=4., wet=-13., tail=1.2, slow=1., begin=.075, gap=None):
    """one line: brought down to the same deep pitch (throat a little bigger, the rest of the way with the vowels kept), a second voice an octave below where there is room for one, warm overload, the common tone, a little hall"""
    x = lead_in(de_ess(hp(tight(x, -38, .003), 45)), begin); y = speed(pause(x, gap) if gap else x, low); f = tone_of(y); down = float(np.clip(aim / f, .72, 1.)) if f else 1.
    if down < .97 or slow != 1: y = lower(y, down, slow)
    if f * down > 105:
        u = world(y, .5, 1.05); n = min(len(y), len(u)); u = hp(lp(u[:n], 2400, 2), 62, 3); y = y[:n] + u * np.sqrt(np.mean(y[:n] ** 2) / np.mean(u ** 2)) * gain(deep)
    y = tune(y); y = press(y / peak(y), -20, 3, .006, .12, 6); y = sat(y, drive, .6); y = tune(de_ess(y)); y = tune(hall_on(y, wet, tail), rounds=2); return fade(y, .002, .5)


def whisper(x, low=.93, voice=-3., tail=2.2):
    """the title: the same man close to the ear, breath over a quiet deep voice"""
    x = lead_in(de_ess(hp(tight(x, -38, .003), 45)), .075); y = speed(x, low); f = tone_of(y); b = hp(world(y, 1, 1, 1.12, air=1.), 160, 2); v = world(y, min(1., 80 / f) if f else 1., 1.04, 1.12); n = min(len(b), len(v)); b, v = b[:n], v[:n]
    b = press(b / peak(b), -24, 4, .003, .08, 8); y = b / np.sqrt(np.mean(b ** 2)) + lp(v, 2500, 2) / np.sqrt(np.mean(v ** 2)) * gain(voice); y = tune(de_ess(tune(y))); return fade(tune(hall_on(y, -9, tail, 47, 3000, 2.), rounds=2), .002, .8)


HARD = dict(aim=108, begin=.035, deep=-7, wet=-14)
CALLS = {  # name: its readings, each one (take, how) or (take, how, another line of voices_engine.py)
    # the round is called in 1.1 s, because the fight begins 1.2 s after it
    'round1': [(3, dict(begin=.04, slow=.88), 'quick_1'), (5, dict(begin=.04), 'quick_1')], 'round2': [(1, dict(begin=.04), 'quick_2'), (2, dict(begin=.04), 'quick_2')], 'round3': [(4, dict(begin=.04, slow=.9), 'quick_3'), (1, dict(begin=.04), 'quick_3')],
    'fight': [(10, dict(HARD, slow=1.2)), (15, dict(HARD, slow=1.2))], 'ko': [(11, HARD), (13, HARD)],
    'rites': [(9, dict(aim=84, wet=-11, tail=1.8, slow=1.12)), (8, dict(aim=84, wet=-11, tail=1.8, slow=1.12))], 'perfect': [(1, {})], 'time': [(11, dict(HARD, slow=1.15))], 'ready': [(2, {})], 'draw': [(3, {})], 'counter': [(6, HARD)],
    'cuts': [(3, {})], 'gears': [(2, {})], 'furnace': [(3, {})], 'breaker': [(1, {})], 'lastlight': [(2, {})], 'steelmill': [(2, dict(begin=.24))], 'untouched': [(7, dict(begin=.03))], 'double': [(7, HARD)], 'extra': [(2, {})],
    'mako': [(2, {}), (4, {}, 'mayko')], 'sable': [(1, dict(begin=.13)), (2, dict(begin=.13))], 'sablewins': [(1, dict(begin=.13)), (2, dict(begin=.13))], 'makowins': [(4, dict(gap=.26), 'maykowins2'), (2, dict(gap=.26), 'maykowins')],
}


def call():
    for k, readings in CALLS.items():
        for i, (n, how, *line) in enumerate(readings, 1): put(f'call_{k}', i, even(announce(take('call', *line or [k], n), **how)))
    put('call_title', 1, even(whisper(take('call', 'title', 2))))


# the fighters
HZ = np.sqrt(np.geomspace(90, 12000, 29)[1:] * np.geomspace(90, 12000, 29)[:-1])
def curve_of(**p): return np.interp(np.log(HZ), np.log([float(k[1:]) for k in p]), list(p.values()))
MAKO = curve_of(f90=-9, f130=-4, f200=0, f300=-2, f450=-5, f800=-8, f1500=-9, f2800=-13, f4500=-21, f8000=-31, f12000=-40)      # chest and gravel
SABLE = curve_of(f90=-32, f160=-22, f250=-9, f380=-3, f600=-4, f1000=-6, f1800=-7, f3200=-11, f5000=-18, f8000=-27, f12000=-36)   # lean and sharp


def grit(x, much=-14., at=1800):
    """rough upper part for a voice that was recorded dark: overload of the middle, only what is new on top"""
    y = hp(sat(bp(x, 350, 2600), 22), at, 3); return x + y * gain(much) * np.sqrt(np.mean(x ** 2) / max(np.mean(y ** 2), 1e-12))


def body(x, a, b, to=1., want=None, much=.8, most=11., beast=None, rough=None, slow=1., end=.05, start=.004, floor=-46., drive=4., fall=None):
    """one sound of a fighter: cut from a to b, tape speed `to` (falling to `fall`), coloured like the rest of this fighter, tight start, clean end"""
    y = x[max(0, n_of(a)):n_of(b)]; y = hp(y - y.mean(), 60, 3); y = tight(y / peak(y), -27, start); y = speed(y, to) if fall is None else falling(y, to, fall)
    if slow != 1: y = world(y, 1, 1, slow)
    if beast is not None:
        u = world(y, .5, 1.1); n = min(len(y), len(u)); u = u[:n] * np.sqrt(np.mean(y[:n] ** 2) / max(np.mean(u[:n] ** 2), 1e-12)); y = y[:n] + u * gain(beast)
    if want is not None: y = paint(y, want, most, how=much)
    if rough is not None: y = grit(y, rough)
    y = gate(y, floor); y = press(y / peak(y), -16, 2.5, .004, .09, 4); y = sat(y, drive, .5); y = tight(hp(y, 60, 3), -34, .003); return ends(y, .002, end)


def heal(x, a, b, f=.004):
    """a tick inside a breath: the stretch from a to b is replaced by the breath right before it"""
    a, b, f = n_of(a), n_of(b), n_of(f); n = b - a; w = np.ones(n); w[:f] = np.linspace(0, 1, f); w[-f:] = np.linspace(1, 0, f); y = x.copy(); y[a:b] = x[a:b] * np.sqrt(1 - w) + x[a - n:a] * np.sqrt(w); return y


def winded(y, at, air, db=-3., soft=.025, end=.05):
    """a sound from the throat and, `at` seconds later, the air that is knocked out behind it"""
    a = n_of(at); z = np.zeros(max(len(y), a + len(air))); z[:len(y)] = y / peak(y); z[a:a + len(air)] += fade(air, soft, 0) / peak(air) * gain(db)
    return ends(tight(sat(z / peak(z), 2, .5), -34, .003), .002, end)


LEVEL = dict(effort_light=-19, effort_heavy=-15, shout=-15, pain_light=-19, pain_heavy=-15, ko=-15, breath=-26, jump=-19, land_hurt=-19, win=-17)


def fighter(name, sounds):
    for k, v in sounds.items():
        for n, y in enumerate(v, 1): put(f'{name}_{k}', n, to_loud(y, LEVEL[k], top=-1.2))


def mako():
    a, b, c = clip('218894'), clip('218895'), clip('218893'); m = lambda x, s, e, to=1., **k: body(x, s, e, to, **{'want': MAKO, 'rough': -15, **k})
    r = lambda x, s, e, to: m(x, s, e, to, much=.45, rough=None); g = lambda x, s, e, to: m(x, s, e, to, beast=-12, rough=None, end=.08); huff = lambda s, e, to=.8: r(clip('85536'), s, e, to)  # real hits, and his breath pressed out
    fighter('mako', {
        'effort_light': [m(a, 9.2, 9.52), huff(8.24, 8.6, .88), winded(r(clip('401340'), 7.7, 8.2, .8), .09, huff(6.7, 7.05), -4), m(clip('401340'), 9.24, 9.5, rough=None), m(clip('401340'), .48, .7, .84, rough=None), g(a, 12.82, 13.07, .88)],
        'effort_heavy': [m(a, 0, .58, .84), m(a, 4.05, 4.54, .9), m(a, 6.1, 6.78), m(clip('80438'), 1.8, 2.3, .9, rough=None), m(c, 5.94, 6.6, 1.1), m(clip('256603'), 3.64, 4.25, .9, rough=None)],
        'shout': [m(clip('249807'), .46, 1.88, .82, beast=-9, rough=None, end=.12), m(clip('416538'), .06, .56, .8, beast=-9, rough=None, end=.1), m(clip('381943'), .02, 1.03, .82, beast=-9, rough=None, end=.12)],
        'pain_light': [r(clip('404327'), .16, .52, .88), m(clip('128227'), 10.45, 10.76, .8, rough=None), g(clip('404327'), 2.77, 3.2, .88), g(clip('178410'), 1.07, 1.6, .88), m(b, 9.74, 10.1, 1.1), m(clip('401340'), 5.76, 6.1, .8, rough=None)],
        'pain_heavy': [m(a, 10.54, 11.26, .72), g(clip('256603'), .29, .97, .8), g(clip('80438'), 3.66, 4.29, .76), m(clip('80438'), 5.66, 6.5, .9, rough=None), winded(r(clip('401340'), 1.1, 1.55, .8), .09, huff(8.24, 8.6), -4), winded(m(clip('404327'), .66, 1.12, .8, rough=None), .09, huff(6.7, 7.05), -4)],
        'ko': [m(clip('84353'), .09, 1.7, .72, beast=-10, rough=None, end=.25), m(clip('178410'), 2.1, 3.54, .78, beast=-10, rough=None, end=.25), m(clip('396799'), 0, 1.96, .74, beast=-10, rough=None, end=.25)],
        'breath': [m(clip('345459'), 2.2, 3.2, .8, rough=None, much=.5, end=.12, floor=-60), m(clip('345459'), 8.2, 9.15, .8, rough=None, much=.5, end=.12, floor=-60), m(clip('345459'), 4.8, 6.75, .85, rough=None, much=.5, end=.12, floor=-60), m(clip('401340'), 3.8, 4.5, .85, rough=None, end=.1)],
        'jump': [m(b, 4.17, 4.6), m(b, 6.93, 7.34, .9), m(clip('344415'), .1, .64, .9, rough=None)],
        'land_hurt': [m(c, 15.5, 16.0, .95), g(clip('128227'), 2.2, 2.51, .88), m(clip('427972'), 8.12, 8.5, .8, rough=None)],
        'win': [m(clip('239575'), .55, 2.75, .7, much=.6, end=.2), m(take('mako', 'scrap', 3), .3, 9, .92, rough=None, much=.6, end=.1), m(take('mako', 'down', 1), 1.3, 9, .92, rough=None, much=.6, end=.1)],
    })


def sable():
    a, b, o = clip('345049'), clip('345045'), clip('234039'); s = lambda x, f, e, to=1., **k: body(x, f, e, to, **{'want': SABLE, 'drive': 3, **k})
    lungs = heal(clip('151215'), 1.228, 1.244); huff = lambda f, e, to=.92, **k: s(lungs, f, e, to, **{'much': .5, **k})  # her breath, pressed out
    t = lambda k, n, to=.9: s(take('sable', k, n), 0, 9, to, rough=-13)
    fighter('sable', {
        'effort_light': [huff(2.6, 2.98, .96), s(clip('337632'), 6.55, 7.0, .74), winded(t('blow_1', 4), .08, huff(.13, .52)), s(clip('242622'), .07, .46, .95), s(b, 20.02, 20.34, .8), winded(s(take('sable', 'blow_1', 3), 0, 9, .9), .08, huff(.97, 1.33))],
        'effort_heavy': [s(o, 1.37, 1.9, .76), s(clip('343930'), .06, .58, .82), winded(t('blow_2', 3), .08, huff(2.6, 2.98)), s(clip('277562'), .22, .76, .72), s(clip('242623'), 0, .6, .88), s(clip('242622'), .09, .37, .82, end=.1)],
        'shout': [s(clip('343930'), .14, .66, .72, end=.14), s(clip('344056'), .04, .91, .72, end=.1), s(take('sable', 'yell_2', 1), .08, .7, .95, end=.1)],
        'pain_light': [s(a, 3.8, 4.21, .88), s(clip('425782'), .95, 1.28, .92, much=.45, end=.12), winded(s(clip('241546'), .45, .8, .94), .08, huff(2.6, 2.98)), winded(t('blow_1', 1, .88), .08, huff(.13, .52)), s(a, 18.62, 19.06, .84), s(clip('337632'), 2.51, 2.73, .72, end=.1)],
        'pain_heavy': [winded(t('hit_4', 4, .86), .1, huff(3.44, 3.95)), winded(s(clip('232472'), 2.31, 2.78, .88), .08, huff(1.82, 2.09)), s(a, 3.06, 3.43, .72, end=.1), s(b, 15.17, 15.95, .9), s(b, 4.65, 5.68, .85), s(o, 2.4, 3.1, .82)],
        'ko': [winded(s(clip('343948'), 0, .62, .67, fall=.5, end=.3, rough=-13), .52, s(clip('351160'), .95, 1.75, .72, much=.5, end=.25), -5, end=.2), s(take('sable', 'fall_2', 3), 0, 1.8, .95, end=.2), s(b, 15.17, 16.2, .76, fall=.55, end=.3)],
        'breath': [s(lungs, 1.78, 3.3, .88, much=.5, end=.12, floor=-60), s(clip('242907'), .07, 1.38, .82, much=.5, end=.12, floor=-60), s(lungs, .12, 1.7, .88, much=.5, end=.12, floor=-60), s(clip('337632'), .48, 1.45, .95, much=.5, end=.12, floor=-60)],
        'jump': [s(a, 11.45, 11.8, .7), s(clip('232472'), 4.58, 5.0, .9), s(b, 20.4, 20.7, .8)],
        'land_hurt': [s(a, 9.23, 9.73, .74), s(clip('252236'), .02, .5, .8), huff(3.44, 3.95, .86, much=.8)],
        'win': [s(take('sable', k, n), 0, 9, .95, much=.5, end=.1) for k, n in (('slow', 1), ('done', 1), ('hm', 1))],
    })


if __name__ == '__main__':
    for name in sys.argv[1:] or ['call', 'mako', 'sable']: globals()[name]()
