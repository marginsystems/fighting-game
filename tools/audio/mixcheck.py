"""Listens to finished mixes with numbers: peak, loudness, and what every kind of moment reaches.
python mixcheck.py match.wav [--sheet out.png]      match.json beside it, the list of events from render.mjs, is read if it is there"""
import json, os, sys
from dsp import *
from check import sheet

args = sys.argv[1:]; waves = [a for a in args if a.endswith('.wav')]
if '--sheet' in args: sheet(waves, args[args.index('--sheet') + 1], min(4, len(waves)))
for p in waves:
    x = load(p, False); m = report(x); pk = 20 * np.log10(np.max(np.abs(x)) + 1e-9); over = int(np.sum(np.abs(x) > .985)); print(f"{os.path.basename(p):26} {m['sec']:6} s  peak {pk:6.2f}  loudness {lufs(x):6.1f}  loudest 100 ms {m['loud']:6.1f}  bands {m['bands']}  over -.13 dB: {over}  jumps {int(np.sum(np.abs(np.diff(x, axis=0)) > .9))}")
    small = np.stack([hp(x[:, c], 260, 4) for c in range(x.shape[1])], axis=1); print(f"   on a small speaker (nothing under 260 Hz): loudness {lufs(small):6.1f}, loudest 100 ms {loudest(small):6.1f}")
    j = p[:-4] + '.json'
    if os.path.exists(j):
        ev = json.load(open(j)); kinds = {}
        for e in ev:
            k = e['name'] + (':' + e['data'].get('kind', '') if e['name'] in ('hit', 'block') else ''); a = n_of(e['t']); w = x[a:a + n_of(.15)]; before = x[max(0, a - n_of(.8)):a]
            if len(w) > 4800: kinds.setdefault(k, []).append((20 * np.log10(np.max(np.abs(w)) + 1e-9), loudest(w), loudest(small[a:a + n_of(.15)]), loudest(w) - 10 * np.log10(np.mean(before ** 2) + 1e-9) if len(before) > 9600 else np.nan))
        for k, v in sorted(kinds.items()): q = np.array(v); print(f'   {k:14} {len(v):4} times  peak {q[:, 0].mean():6.1f}  loudest 100 ms {q[:, 1].mean():6.1f}  from {q[:, 1].min():6.1f} to {q[:, 1].max():6.1f}, small speaker {q[:, 2].mean():6.1f}, above what went before {np.nanmedian(q[:, 3]):5.1f} dB')
