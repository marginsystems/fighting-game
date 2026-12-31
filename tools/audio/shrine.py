"""The sound of the Shrine: a waterfall, a slow water wheel, birds, wind in the leaves, feet on wet stone, and an echo of trees instead of steel.

python shrine.py            shapes work/shrine_raw/*.mp3 into work/out/shrine and packs public/audio/place_shrine*.webm and shrine.json
The raw recordings were generated with ElevenLabs sound effects from the descriptions in RAW. shrine.json is read on top of bank.json: a name that is in
both is taken from here, and the files under "without" are not loaded, for nobody stands on a walkway in the forest."""
import json, os, subprocess, sys
from dsp import *
import pack

RAW = dict(
    falls='Steady small waterfall pouring into a shallow stone pool, close natural field recording, constant, no birds, no voices, no music',
    forest='Calm early morning in a deep forest, sparse distant songbirds, soft wind in the leaves, natural stereo field recording, no water, no insects, no music',
    mill='Old wooden water wheel turning slowly, soft low wooden creaks and dripping water, close field recording, no music',
    bird='One single short songbird call in a forest, clear, with natural distance, then silence | One blackbird sings one short phrase in a forest, natural distance, then silence',
    leaves='One gust of wind passes through the leaves of a large tree and fades away, natural field recording | Leaves rustle in a short breeze, soft, natural field recording',
    flock='A flock of birds suddenly takes off from the trees, many wings flapping, flying away, natural field recording, no calls | Several pigeons burst into flight from branches, wings beating fast and fading into the distance',
    temple='One soft strike on a large bronze temple bell far away in a forest, deep warm tone, very long decay',
    step='One single footstep of a leather boot on a damp stone slab with a little grit, dry close recording | One single footstep on mossy stone, soft and dull, dry close foley recording')
FROM, TO = os.path.join(HOME, 'shrine_raw'), os.path.join(HOME, 'out', 'shrine')


def raw(name):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{FROM}/{name}.mp3', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(r, np.float32).reshape(-1, 2).astype(np.float64)


def rms(x): return db(np.sqrt(np.mean(x ** 2)))
def level(x, to, top=-6.):          # as loud as asked on average, and no peak above top
    x = x * gain(to - rms(x)); return limit(x, top) if peak(x) > gain(top) else x
def put(name, x): save(f'{TO}/{name}.wav', x); print(f'{name:14}{len(x) / SR:6.2f} s  rms {rms(x):6.1f}  peak {db(peak(x)):6.1f}')
def bed(x, sec, cross): return loop(x[n_of(.4):], sec, cross)          # filtered first: a filter that starts at the seam would click there
def tap(x, sec):                     # one foot: from the first contact on, and nothing of the next one
    m = np.abs(hp(x.mean(axis=1), 150)); at = int(np.nonzero(m > m.max() * .22)[0][0]); y = x[max(0, at - n_of(.004)):][:n_of(sec)].mean(axis=1); return y * np.exp(-np.maximum(0, np.arange(len(y)) / SR - .06) / .05)


def echo(sec=1.15, trees=46):        # what comes back from trunks and rock: single dull answers, then a thin tail. A hall would answer from everywhere
    r = rng(seed('shrine echo')); out = np.zeros((n_of(sec), 2))
    for t, side, k in zip(np.sort(r.uniform(.018, .42, trees)), r.uniform(-1, 1, trees), r.uniform(.4, 1, trees)):
        n = n_of(.006); grain = lp(r.standard_normal(n) * np.hanning(n), 900 + 3400 * np.exp(-t / .12)) * k * np.exp(-t / .13) * .42; i = n_of(t); out[i:i + n, 0] += grain * (1 - max(0, side)); out[i:i + n, 1] += grain * (1 + min(0, side))
    tail = lp(noise(sec, seed('shrine tail'), True), 2300) * .05; t = np.arange(len(tail)) / SR; return out + tail * (np.minimum(1, t / .05) * np.exp(-t / .19))[:, None]


def shape_all():
    os.makedirs(TO, exist_ok=True)
    put('falls', level(bed(shelf(hp(raw('falls_a'), 110), 5200, -7), 14, 2.), -32.5, -20))
    put('forest', level(bed(hp(raw('forest_a'), 700, 4), 26, 2.), -41, -25))
    put('mill', level(bed(lp(hp(raw('mill_a'), 90), 5200), 11, 1.5), -37, -16))
    for i, (n, sec) in enumerate((('bird_1', 1.6), ('bird_3', 2.4)), 1): put(f'bird_{i}', level(fade(hp(raw(n), 1400, 4)[:n_of(sec)], .01, .3), -33, -16))
    for i, n in enumerate(('leaves_1', 'leaves_2'), 1): x = hp(raw(n), 420, 4); put(f'leaves_{i}', level(fade(x, .3, .8), -35, -16))
    for i, n in enumerate(('flock_1', 'flock_2'), 1): put(f'flock_{i}', level(fade(tight(hp(raw(n), 170), -34), .02, .6), -26, -9))
    put('temple_1', level(fade(lp(raw('gong_1'), 2600), .004, 1.6), -29, -12))
    feet = [tap(hp(raw(f'step_{i}'), 90), .24) for i in (1, 5, 6, 7)]
    for i, x in enumerate(feet, 1): put(f'step_sable_{i}', level(x, -31, -9)); put(f'step_mako_{i}', level(shelf(speed(x, .86), 2400, -3), -28, -8))
    put('hall_1', echo())


if __name__ == '__main__':
    shape_all(); pack.LOOPS |= {'falls', 'forest', 'mill'}; files, sounds = pack.pack('place_shrine', ['shrine'], 48, 60, -56)
    lines = ',\n'.join(f'    {json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in sorted(sounds.items())); heads = ',\n'.join('    ' + json.dumps(f) for f in files)
    open(os.path.join(pack.OUT, 'shrine.json'), 'w').write(f'{{\n  "mark": {pack.MARK},\n  "without": ["crowd2"],\n  "files": [\n{heads}\n  ],\n  "sounds": {{\n{lines}\n  }}\n}}\n')
