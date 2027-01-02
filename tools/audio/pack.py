"""Packs every finished sound into a few Opus files and writes public/audio/bank.json, which says where each sound lies.

python pack.py            all groups that exist
python pack.py fight place    only these (the bank then holds nothing else)
Every file starts with a tick at .05 s: the game measures where it really is after decoding, so no browser can shift a sound.
Loops carry a piece of their own end before and of their own start behind them, so the seam stays clean."""
import glob, hashlib, json, os, re, subprocess, sys
from dsp import *

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'audio')
MARK, GAP, ROLL = .05, .06, .12
#         folders of finished sounds, kbit/s for one and for two channels, quietest end that is kept (dB under the peak)
PACKS = dict(fight=(['hits', 'bodies', 'ui'], 56, 92, -62), place=(['place'], 40, 50, -52), voice=(['voices'], 46, 64, -58), voice_grok=(['grok'], 46, 64, -58), voice_calls=(['roster/call_*.wav'], 34, 64, -52), wear=(['wear'], 44, 72, -52), crowd=(['crowd'], 44, 50, -56), scene=(['scenes'], 48, 70, -48),
             music=(['music/fight_?.wav', 'music/tension.wav'], 48, 50, -66), score=(['music/menu.wav', 'music/victory.wav', 'music/hit_*.wav'], 64, 64, -62))      # layers that run together mask each other, so they need fewer bits
LOOPS = {'furnace', 'rain', 'works', 'murmur', 'chant', 'chant_mako', 'chant_sable', 'menu', 'tension', 'fight_1', 'fight_2', 'fight_3', 'fight_4', 'fight_5', 'heart', 'gears'}
SKIP = set()


def name_of(p): return re.sub(r'_(\d+)$', '', p[:-4]) if p[:-4] not in LOOPS else p[:-4]
def order(p): m = re.search(r'_(\d+)\.wav$', p); return (name_of(os.path.basename(p)), int(m[1]) if m else 0)


def tidy(x, floor):
    e = np.abs(x).max(axis=1) if x.ndim > 1 else np.abs(x); on = np.nonzero(e > e.max() * gain(floor))[0]; x = x[:min(len(x), on[-1] + n_of(.03))].copy(); n = min(len(x), n_of(.03)); w = np.linspace(1, 0, n) ** 2; x[-n:] *= w[:, None] if x.ndim > 1 else w; return x


def spoken(x):
    """when the words of a line are over and only the hall still rings"""
    e = np.abs(hp(x.mean(axis=1), 200)); k = n_of(.03); e = np.sqrt(np.convolve(e ** 2, np.ones(k) / k, 'same')); return float(np.nonzero(e > e.max() * gain(-13))[0][-1] / SR)


def pack(name, dirs, one, two, floor):
    ps = sorted((p for d in dirs for p in glob.glob(f'{HOME}/out/{d}' + ('' if d.endswith('.wav') else '/*.wav')) if os.path.basename(p) not in SKIP), key=order); files, sounds = [], {}
    for ch, rate in ((1, one), (2, two)):
        parts, at = [np.zeros((n_of(.15), ch), np.float32)], n_of(.15); parts[0][n_of(MARK):n_of(MARK) + 48] = .8 * np.sin(np.pi * np.arange(48) / 48)[:, None]; got = 0
        for p in ps:
            x, sr = sf.read(p, dtype='float32', always_2d=True); assert sr == SR, p
            if x.shape[1] == 2 and np.max(np.abs(x[:, 0] - x[:, 1])) < 2e-4: x = x[:, :1]
            if x.shape[1] != ch: continue
            stem = os.path.basename(p)[:-4]; loop_ = stem in LOOPS; got += 1
            if loop_: r = n_of(ROLL); body = np.concatenate([x[-r:], x, x[:r]]); start, length = at + r, len(x)
            else: body = tidy(x, floor); start, length = at, len(body)
            sounds.setdefault(name_of(os.path.basename(p)), []).append([f'{name}{ch}', round(start / SR, 6), round(length / SR, 6)] + ([1] if loop_ else [0, round(spoken(x), 3)] if stem.startswith('call_') else [])); parts += [body, np.zeros((n_of(GAP), ch), np.float32)]; at += len(body) + n_of(GAP)
        if not got: continue
        x = np.concatenate(parts); wav, out = f'{HOME}/{name}{ch}.wav', os.path.join(OUT, f'{name}{ch}.webm'); sf.write(wav, x, SR, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'libopus', '-b:a', f'{rate}k', '-vbr', 'on', '-compression_level', '10', '-application', 'audio', '-frame_duration', '20', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', out], check=True); os.remove(wav)
        raw = open(out, 'rb').read(); files.append(dict(name=f'{name}{ch}', url=f'{name}{ch}.webm', v=hashlib.md5(raw).hexdigest()[:8], ch=ch, sec=round(len(x) / SR, 3), bytes=len(raw))); print(f'{name}{ch}: {got} sounds, {len(x) / SR:.1f} s, {len(raw) / 1024:.0f} KB')
    return files, sounds


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); files, sounds = [], {}
    for k, v in ((k, v) for k, v in PACKS.items() if not sys.argv[1:] or k in sys.argv[1:]):
        f, s = pack(k, *v); files += f; assert not set(s) & set(sounds), set(s) & set(sounds); sounds.update(s)
    lines = ',\n'.join(f'    {json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in sorted(sounds.items())); heads = ',\n'.join('    ' + json.dumps(f) for f in files)
    open(os.path.join(OUT, 'bank.json'), 'w').write(f'{{\n  "mark": {MARK},\n  "files": [\n{heads}\n  ],\n  "sounds": {{\n{lines}\n  }}\n}}\n'); print('all', round(sum(f['bytes'] for f in files) / 1048576, 2), 'MB', len(sounds), 'names', sum(map(len, sounds.values())), 'sounds')
