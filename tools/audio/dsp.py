"""Shared sound tools: load, filter, shape, reverb, measure. Everything is float, 48 kHz, mono (n,) or stereo (n, 2)."""
import os
import zlib
import numpy as np
import soundfile as sf
from scipy import signal

SR = 48000
HOME = os.environ.get('AUDIO_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))  # sources and results, never committed


# files
def load(path, mono=True):
    x, sr = sf.read(path, dtype='float64', always_2d=True)
    if sr != SR:
        g = np.gcd(sr, SR); x = signal.resample_poly(x, SR // g, sr // g, axis=0)
    return x.mean(axis=1) if mono else (x if x.shape[1] > 1 else np.repeat(x, 2, axis=1))


def save(path, x):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sf.write(path, np.asarray(x, dtype=np.float32), SR, subtype='FLOAT')


# small helpers
def n_of(sec): return int(round(sec * SR))
def gain(db): return 10 ** (db / 20)
def db(x): return 20 * np.log10(max(float(x), 1e-9))
def peak(x): return float(np.max(np.abs(x))) if len(x) else 0.
def norm(x, to=-1.): p = peak(x); return x * (gain(to) / p) if p > 0 else x
def wide(x): return x if x.ndim == 2 else np.stack([x, x], axis=1)
def shape(x, e): return x * (e[:, None] if x.ndim == 2 else e)


def fade(x, start=.002, end=.01):
    x = x.copy(); a, b = min(n_of(start), len(x)), min(n_of(end), len(x)); w = np.ones(len(x))
    if a: w[:a] *= .5 - .5 * np.cos(np.pi * np.arange(a) / a)
    if b: w[-b:] *= .5 + .5 * np.cos(np.pi * (np.arange(b) + 1) / b)
    return shape(x, w)


def pad(x, sec): return np.concatenate([x, np.zeros((n_of(sec),) + x.shape[1:])])


def mix(parts, sec=None, stereo=False):
    """parts: [(sound, at seconds, gain db, pan -1..1)], pan only for stereo"""
    parts = [(p + (0, 0, 0))[:4] if len(p) < 4 else p for p in parts]; end = max(n_of(at) + len(x) for x, at, *_ in parts); n = n_of(sec) if sec else end
    out = np.zeros((max(n, end), 2) if stereo else max(n, end))
    for x, at, g, pan in parts:
        i = n_of(at)
        if stereo:
            y = wide(x) * gain(g); a = (pan + 1) * np.pi / 4; y = y * np.array([np.cos(a), np.sin(a)]) * np.sqrt(2) if pan else y
            out[i:i + len(y)] += y
        else:
            y = x if x.ndim == 1 else x.mean(axis=1); out[i:i + len(y)] += y * gain(g)
    return out[:n]


# filters
def _sos(x, sos): return signal.sosfilt(sos, x, axis=0)
def lp(x, f, order=2): return _sos(x, signal.butter(order, min(f, SR * .49), 'low', fs=SR, output='sos'))
def hp(x, f, order=2): return _sos(x, signal.butter(order, f, 'high', fs=SR, output='sos'))
def bp(x, a, b, order=2): return _sos(x, signal.butter(order, [a, min(b, SR * .49)], 'band', fs=SR, output='sos'))


def bell(x, f, g, q=1.):
    a, w = 10 ** (g / 40), 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    b = np.array([1 + al * a, -2 * c, 1 - al * a]); d = np.array([1 + al / a, -2 * c, 1 - al / a]); return signal.lfilter(b / d[0], d / d[0], x, axis=0)


def shelf(x, f, g, high=True):
    a, w = 10 ** (g / 40), 2 * np.pi * f / SR; c, s = np.cos(w), np.sin(w) / 2 * np.sqrt(2); r = 2 * np.sqrt(a) * s; k = 1 if high else -1
    b = np.array([a * ((a + 1) + k * (a - 1) * c + r), -2 * k * a * ((a - 1) + k * (a + 1) * c), a * ((a + 1) + k * (a - 1) * c - r)])
    d = np.array([(a + 1) - k * (a - 1) * c + r, 2 * k * ((a - 1) - k * (a + 1) * c), (a + 1) - k * (a - 1) * c - r]); return signal.lfilter(b / d[0], d / d[0], x, axis=0)


def sweep_lp(x, f0, f1, curve=1., q=.707, block=64):
    """low pass whose edge moves from f0 to f1 over the sound"""
    out = np.zeros_like(x); n = len(x); z = np.zeros((2,) + x.shape[1:])
    for i in range(0, n, block):
        f = f0 * (f1 / f0) ** ((i / n) ** curve); w = 2 * np.pi * min(f, SR * .45) / SR; al = np.sin(w) / (2 * q); c = np.cos(w); a0 = 1 + al
        b = np.array([(1 - c) / 2, 1 - c, (1 - c) / 2]) / a0; a = np.array([1, -2 * c / a0, (1 - al) / a0]); out[i:i + block], z = signal.lfilter(b, a, x[i:i + block], axis=0, zi=z)
    return out


# sources
def seed(name): return zlib.crc32(name.encode())      # every name has numbers of its own
def rng(seed): return np.random.default_rng(seed)
def noise(sec, seed=0, stereo=False): return rng(seed).standard_normal((n_of(sec), 2) if stereo else n_of(sec)) * .25


def pink(sec, seed=0, stereo=False):
    x = noise(sec, seed, stereo) * 4; f = np.fft.rfft(x, axis=0); k = np.arange(len(f)); w = 1 / np.sqrt(np.maximum(k, 20 * len(x) / SR)); f *= w[:, None] if x.ndim == 2 else w
    y = np.fft.irfft(f, len(x), axis=0); return y / np.std(y) * .15


def tone(sec, f0, f1=None, fall=.06, phase=0., shape_='sin'):
    """a tone that drops from f0 to f1; fall: seconds until it has dropped by two thirds"""
    t = np.arange(n_of(sec)) / SR; f1 = f0 if f1 is None else f1; f = f1 + (f0 - f1) * np.exp(-t / fall); p = 2 * np.pi * np.cumsum(f) / SR + phase
    return np.sin(p) if shape_ == 'sin' else signal.square(p) if shape_ == 'square' else signal.sawtooth(p)


def decay(sec, half, attack=.001, hold=0.):
    """envelope: quick rise, optional hold, falls by 6 dB every `half` seconds"""
    t = np.arange(n_of(sec)) / SR; e = .5 ** (np.maximum(0, t - attack - hold) / half); a = max(1, n_of(attack)); e[:a] *= .5 - .5 * np.cos(np.pi * np.arange(a) / a); return fade(e, 0, min(.02, sec / 4))


def curve(points, sec):
    """envelope through [(second, level), ...]"""
    t, v = zip(*points); return np.interp(np.arange(n_of(sec)) / SR, t, v)


# colour and dynamics
def sat(x, drive=6., mixed=1.):
    """warm overload, oversampled so that it does not alias; keeps the level"""
    g = gain(drive); u = signal.resample_poly(x, 4, 1, axis=0) * g; y = signal.resample_poly(np.tanh(u + .12 * u * np.abs(u) / (1 + np.abs(u))), 1, 4, axis=0)[:len(x)]; y = y - np.mean(y, axis=0)
    r = np.sqrt(np.mean(x ** 2) / max(np.mean(y ** 2), 1e-12)); return x * (1 - mixed) + y * r * mixed


def follow(x, att=.002, rel=.08):
    v = np.abs(x) if x.ndim == 1 else np.max(np.abs(x), axis=1); a, r = np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR)); out = np.empty(len(v)); e = 0.
    step = 16; m = v[:len(v) // step * step].reshape(-1, step).max(axis=1); a, r = a ** step, r ** step; o = np.empty(len(m))
    for i, s in enumerate(m): e = a * e + (1 - a) * s if s > e else r * e + (1 - r) * s; o[i] = e
    return np.interp(np.arange(len(v)), np.arange(len(m)) * step + step / 2, o) if len(m) else v


def press(x, thr=-18., ratio=4., att=.004, rel=.1, up=0.):
    """compressor"""
    e = follow(x, att, rel); lv = 20 * np.log10(np.maximum(e, 1e-6)); return shape(x, gain(np.minimum(0, (thr - lv) * (1 - 1 / ratio)) + up))


def limit(x, top=-1., rel=.06, ahead=.0015):
    """looks ahead, never lets a peak over `top` dB"""
    c = gain(top); v = np.abs(x) if x.ndim == 1 else np.max(np.abs(x), axis=1); k = max(1, n_of(ahead)); need = np.minimum(1, c / np.maximum(v, 1e-9))
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    low = minimum_filter1d(need, 2 * k + 1); r = np.exp(-1 / (rel * SR)); g = np.empty(len(low)); s = 1.
    for i, w in enumerate(low): s = w if w < s else 1 - (1 - s) * r if 1 - (1 - s) * r < w else w; g[i] = s
    return np.clip(shape(x, uniform_filter1d(g, k)), -c, c)


# time and pitch
def speed(x, r):
    """like tape: r > 1 is faster and higher"""
    n = int(len(x) / r); t = np.arange(n) * r; from_ = lp(x, SR * .47 / r, 6) if r > 1.02 else x; i = np.arange(len(x))
    return np.interp(t, i, from_) if x.ndim == 1 else np.stack([np.interp(t, i, from_[:, c]) for c in range(x.shape[1])], axis=1)


def reverse(x): return x[::-1].copy()


# room
def hall(sec=2.2, seed=5, dark=5200., dense=.9, size=1.):
    """the foundry: hard early echoes from steel and brick, then a dark, uneven tail. Stereo impulse, loudness 1"""
    r = rng(seed); n = n_of(sec); out = np.zeros((n, 2)); t = np.arange(n) / SR
    for lo, hi, rt in ((60, 250, 1.0), (250, 1000, 1.15), (1000, 3200, .9), (3200, 9000, .5)): out += bp(r.standard_normal((n, 2)), lo, hi) * (10 ** (-3 * t / (sec * .75 * rt)))[:, None]
    out *= np.clip((t - .018 * size) / (.06 * size), 0, 1)[:, None] * dense * .05
    for _ in range(26):
        at = (.007 + r.random() ** 1.6 * .085) * size; i = n_of(at); g = .5 * np.exp(-at * 16) * (1 if r.random() < .5 else -1); p = r.random(); k = lp(np.r_[1, np.zeros(400)], 2500 + 6000 * r.random(), 1)
        out[i:i + 401, 0] += k * g * np.sqrt(1 - p); out[i:i + 401, 1] += k * g * np.sqrt(p)
    out = fade(lp(out, dark, 1), 0, .2); return out / np.sqrt(np.sum(out ** 2) / 2)


def room(x, ir, wet=-12., dry=0., tail=True):
    y = np.stack([signal.fftconvolve(wide(x)[:, c], ir[:, c]) for c in (0, 1)], axis=1); y = y if tail else y[:len(x)]; out = y * gain(wet); out[:len(x)] += wide(x)[:len(out)] * gain(dry); return out


# loops
def loop(x, sec, cross=1.):
    """cuts a piece of exactly `sec` that runs into itself: the end is blended with what came before the start"""
    n, c = n_of(sec), n_of(cross); assert len(x) >= n + c, 'too short to loop'
    y = x[c:c + n].copy(); t = np.arange(c) / c; a, b = np.sqrt(1 - t), np.sqrt(t); y[-c:] = shape(y[-c:], a) + shape(x[:c], b); return y


# find sounds in a recording
def hits_in(x, gap=.12, thr=-26., before=.003, longest=1.5):
    """start and end of every single sound in a recording"""
    e = follow(hp(x, 60), .001, .05); t = max(gain(thr) * peak(e), 1e-5); on = e > t; out = []; i = 0; g = n_of(gap)
    idx = np.flatnonzero(on)
    if not len(idx): return []
    s = p = idx[0]
    for i in idx[1:]:
        if i - p > g: out.append((s, p)); s = i
        p = i
    out.append((s, p)); return [(max(0, a - n_of(before)), min(len(x), min(b, a + n_of(longest)) + n_of(.02))) for a, b in out]


def tight(x, thr=-45., before=.002, end=None):
    """cuts silence before the sound and after its tail"""
    e = follow(x, .0005, .03); p = peak(e); i = np.flatnonzero(e > gain(thr) * p); a = max(0, i[0] - n_of(before)) if len(i) else 0; b = min(len(x), i[-1] + n_of(.02)) if len(i) else len(x); y = x[a:b]; return fade(y if end is None else y[:n_of(end)], .0005, min(.03, len(y) / SR / 4))


# measuring
def _k(x):
    b, a = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585]; c, d = [1., -2., 1.], [1, -1.99004745483398, .99007225036621]; return signal.lfilter(c, d, signal.lfilter(b, a, x, axis=0), axis=0)


def lufs(x, block=.4, gate=True):
    """loudness as in BS.1770; short sounds are measured over their own length"""
    y = _k(wide(x)); n = min(n_of(block), len(y)); h = max(1, n // 4); p = np.sum(y ** 2, axis=1); c = np.r_[0, np.cumsum(p)]; m = np.array([(c[i + n] - c[i]) / n for i in range(0, len(y) - n + 1, h)]); m = m[m > 1e-9]
    if not len(m): return -99.
    lv = -.691 + 10 * np.log10(m)
    if gate:
        m = m[lv > -70]
        if not len(m): return -99.
        lv = -.691 + 10 * np.log10(m); m2 = m[lv > -.691 + 10 * np.log10(np.mean(m)) - 10]; m = m2 if len(m2) else m
    return float(-.691 + 10 * np.log10(np.mean(m)))


def loudest(x, block=.1):
    """the loudest short moment, in LUFS"""
    y = _k(wide(x)); n = min(n_of(block), len(y)); p = np.r_[0, np.cumsum(np.sum(y ** 2, axis=1))]; h = max(1, n // 8); m = max((p[i + n] - p[i]) / n for i in range(0, len(y) - n + 1, h)); return float(-.691 + 10 * np.log10(max(m, 1e-12)))


def to_loud(x, target, block=.1, top=-.5):
    """brings the loudest moment to `target` LUFS without letting peaks over `top`; pushes at most 7 dB into the limiter"""
    y = x * gain(target - loudest(x, block)); pushed = 0.
    while True:
        z = limit(y, top) if peak(y) > gain(top) else y; miss = target - loudest(z, block)
        if miss < .2 or pushed >= 7: return z
        step = min(1.4 * miss, 7 - pushed) + .05; pushed += step; y = y * gain(step)


def bands(x):
    """share of energy in per cent: under 90, 90 to 300, 300 to 2000, 2000 to 6000, over 6000 Hz"""
    m = x if x.ndim == 1 else x.mean(axis=1); f = np.abs(np.fft.rfft(m)) ** 2; k = np.fft.rfftfreq(len(m), 1 / SR); e = [f[(k >= a) & (k < b)].sum() for a, b in ((0, 90), (90, 300), (300, 2000), (2000, 6000), (6000, 24000))]; s = sum(e) or 1; return [round(100 * v / s) for v in e]


def report(x):
    m = np.abs(x) if x.ndim == 1 else np.max(np.abs(x), axis=1); e = follow(x, .0003, .01); p = int(np.argmax(e)); on = int(np.argmax(e > .1 * e[p])); low = np.flatnonzero(e[p:] < e[p] * .1); edge = max(peak(x[:8]), peak(x[-8:]))
    return dict(sec=round(len(x) / SR, 2), peak=round(db(peak(x)), 1), lufs=round(lufs(x), 1), loud=round(loudest(x), 1), attack_ms=round((p - on) / SR * 1000, 1), fall20_ms=round((low[0] if len(low) else len(x) - p) / SR * 1000), bands=bands(x), dc=round(float(np.mean(x)), 4), edge=round(db(edge)), flat=int(np.sum(m > .999)))
