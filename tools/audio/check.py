"""Looks at sounds like an engineer: numbers for every file and pictures of the wave and its spectrum.
python check.py <group> [name prefix] [--sheet out.png] [--like]   --like: how much variations resemble each other (1 = the same)"""
import glob, os, re, sys
from dsp import *


def key(p): m = re.match(r'(.*)_(\d+)\.wav$', os.path.basename(p)); return (m[1], int(m[2])) if m else (os.path.basename(p)[:-4], 0)
def files(group, start=''): return sorted((p for p in glob.glob(f'{HOME}/out/{group}/*.wav') if os.path.basename(p).startswith(start)), key=key)


def spec(x, n=1024, hop=192):
    m = x if x.ndim == 1 else x.mean(axis=1); m = np.r_[np.zeros(n // 2), m, np.zeros(n)]; w = np.hanning(n); f = np.abs(np.fft.rfft(np.stack([m[i:i + n] * w for i in range(0, len(m) - n, hop)]), axis=1)) / (n / 4); return 20 * np.log10(np.maximum(f, 1e-6))


def sheet(ps, out, cols=6, sec=None):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    rows = -(-len(ps) // cols); fig, ax = plt.subplots(rows * 2, cols, figsize=(cols * 2.9, rows * 2.7), gridspec_kw=dict(height_ratios=[1, 2.4] * rows), squeeze=False); f = np.fft.rfftfreq(1024, 1 / SR); logf = np.geomspace(35, 20000, 150)
    for a in ax.flat: a.axis('off')
    for i, p in enumerate(ps):
        x = load(p, False); s = spec(x); g = np.stack([np.interp(logf, f, r) for r in s]).T; r, c = i // cols * 2, i % cols; m = x.mean(axis=1); t = len(m) / SR; w = sec or t; ax[r, c].plot(np.arange(len(m)) / SR, m, lw=.4, color='#222'); ax[r, c].set_xlim(0, w); ax[r, c].set_ylim(-1, 1); ax[r, c].set_title(os.path.basename(p)[:-4], fontsize=7, pad=1)
        ax[r + 1, c].imshow(g, origin='lower', aspect='auto', extent=[0, t, 0, 150], vmin=-90, vmax=-12, cmap='magma'); ax[r + 1, c].set_xlim(0, w)
        for h in (100, 300, 1000, 3000, 10000): y = np.interp(h, logf, np.arange(150)); ax[r + 1, c].axhline(y, color='w', lw=.25, alpha=.5); (c == 0) and ax[r + 1, c].text(0, y, f'{h}', color='w', fontsize=5)
    fig.subplots_adjust(.01, .01, .99, .97, .04, .12); os.makedirs(os.path.dirname(out) or '.', exist_ok=True); fig.savefig(out, dpi=95); print('wrote', out)


def alike(ps):
    """how many dB two takes of a family differ on average, over time and pitch, where they can be heard. Under 3 it repeats like a machine"""
    fam = {}
    for p in ps: fam.setdefault(key(p)[0], []).append(p)
    for k, v in fam.items():
        if len(v) < 2: continue
        q = [np.add.reduceat(10 ** (spec(load(p), 512, 240)[:600] / 10), [1, 2, 3, 5, 8, 13, 21, 34, 55, 90, 140], axis=1) for p in v]; n = max(map(len, q)); q = [10 * np.log10(np.pad(a, ((0, n - len(a)), (0, 0))) + 1e-9) for a in q]; d = []
        for i in range(len(q)):
            for j in range(i): top = max(q[i].max(), q[j].max()) - 40; on = np.maximum(q[i], q[j]) > top; d.append((np.mean(np.abs(np.maximum(q[i], top) - np.maximum(q[j], top))[on]), i + 1, j + 1))
        low = min(d); print(f'{k:14} closest two differ by {low[0]:.1f} dB ({low[1]} and {low[2]}), average {np.mean([x[0] for x in d]):.1f} dB')


if __name__ == '__main__':
    a = sys.argv[1:]; i = a.index('--sheet') if '--sheet' in a else -1; out = a[i + 1] if i >= 0 else None; a = [x for k, x in enumerate(a) if not x.startswith('--') and (i < 0 or k != i + 1)]; ps = files(a[0], a[1] if len(a) > 1 else '')
    for p in ps: m = report(load(p, False)); print(f"{os.path.basename(p)[:-4]:20}", m['sec'], 's peak', m['peak'], 'loud', m['loud'], 'attack', m['attack_ms'], 'fall', m['fall20_ms'], m['bands'], 'edge', m['edge'], 'flat', m['flat'])
    if '--like' in sys.argv: alike(ps)
    if out: sheet(ps, out)
