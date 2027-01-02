"""What each fighter wears, as it sounds when a blow meets it. Writes work/out/wear and packs public/audio/wear1.webm, which is added to bank.json
without touching the other files. pack.py keeps it once this has run.

python wear.py            shapes work/wear_raw/*.mp3 and packs
python wear.py look       shapes only

  mask rubber   Mako: a hard full face mask, a thick diving suit       plate   Flint: composite armour       flesh   Bram: a big bare body
  quilt         Vesper: a padded flight jacket with buckles            cotton  Wren: cloth wound around arms and shins
  silk          Dawn Mage: satin with charge in it                     hull dome   Grok: hollow steel body and head       bracer cloth   Sable: a steel forearm, red cloth over leather
  <name>_big    what a heavy blow makes of it: more of it, deeper and longer
  step_heel step_wrap step_plate step_hull   feet on the steel floor

The raw recordings were generated with ElevenLabs sound effects from the descriptions in RAW."""
import glob, json, os, subprocess, sys
from dsp import *
import pack

ROW, DRY = 'Five separate single hits with a full second of silence between them: ', ', close dry studio foley, no reverb, no music, no voice'
RAW = dict(
    hull='a heavy punch on the hollow steel chest of a robot, short deep metallic clang with a tight ring | a fist slams into a thick hollow metal hull, punchy clank with low resonance, quickly damped | a sledge hammer strikes a hollow steel tank, massive short metallic boom',
    dome='a punch on a small steel helmet, bright short metallic clank | a hard knock on a thick titanium dome, clear short ping, quickly damped',
    plate='a punch on a hard composite armour chest plate, sharp dry crack and hollow knock, like a riot shield | a kick against layered ceramic and carbon fibre body armour, tight clack with rattling plates | a hard shell of armour cracks under a heavy blow, splintering ceramic, short',
    rubber='a punch into thick wet neoprene rubber, dull tight rubbery thwack | a heavy slap on a thick rubber wetsuit worn by a large man, deep rubbery thud',
    mask='a punch on a hard rubber and polycarbonate full face mask, hollow plastic knock',
    flesh='a very heavy open hand slap on the bare chest of a huge wrestler, loud wet smack with deep body | a fist sinks into a big bare belly, deep meaty thud with a skin slap | a wrestling chop across a bare chest, explosive skin crack',
    wrap='a fast kick with a shin wrapped in cotton bandages, tight dry textile snap | a punch on forearms wrapped in hemp rope and cloth, dry fibrous smack',
    quilt='a punch into a thick padded leather flight jacket, soft heavy thump with a leather creak and a small buckle rattle | a kick into quilted leather body armour with straps, dense padded whump and tiny metal buckles',
    silk='a punch on a tight satin dress, crisp silky textile snap with a tiny static electric tick | silk cloth whips and snaps against a body, short, crisp',
    bracer='a strike is caught on a thin steel forearm guard, tight bright metal tick with a leather thud | a blow glances off a steel gauntlet, short scraping metallic clink',
    foot='Six slow separate footsteps on a steel plate floor: hard high heeled boots | feet wrapped in cloth | a man in heavy composite armour | a heavy steel robot with a tiny servo whirr',
    locker='hitting a large empty metal barrel with a fist, hollow metal clang', hood='a hammer hits a thick steel plate, loud metallic clank, short', tank='a car door of solid steel is punched, metallic bang with a hollow body', anvil='a heavy steel pipe strikes a metal robot, clank',
    shield='a baton hits a plastic riot shield, hard plastic clack', hardhat='knocking hard on a plastic construction helmet, hollow plastic knock', carbon='a hockey stick hits hard plastic shoulder pads, sharp plastic crack', shatter='a thick hard plastic plate snaps in two, loud crack',
    jacket='punching a heavy leather jacket hanging on a dummy, thick leather thump', buckle='a leather belt with a metal buckle is dropped on a table, small metal jingle with leather slap', satin='a fabric flag snaps in the wind, one sharp cloth whip',
    heel='a woman in high heels walks slowly on a metal floor, clear click of each heel', armoured='a soldier in heavy armour walks slowly on a metal floor, heavy boots with clattering armour plates', barefoot='slow soft barefoot steps on a hard floor, quiet pats')
FROM, TO = os.path.join(HOME, 'wear_raw'), os.path.join(HOME, 'out', 'wear')
_cut = {}


def pieces(name):
    """the single hits of a recording, each from just before its first contact, without the weak ones"""
    if name not in _cut:
        r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{FROM}/{name}.mp3', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'], capture_output=True, check=True).stdout
        x = hp(np.frombuffer(r, np.float32).astype(np.float64), 30); top = peak(x); found = hits_in(x, gap=.15, thr=-24); out = []
        for i, (a, b) in enumerate(found):
            if peak(x[a:b]) < top * gain(-12): continue
            y = x[a:min(found[i + 1][0] - n_of(.02) if i + 1 < len(found) else len(x), a + n_of(1.2))]; e = np.abs(hp(y, 200)); at = int(np.nonzero(e > .3 * e.max())[0][0]); k = at - n_of(.003)
            out.append(fade(y[k:] if k >= 0 else np.r_[np.zeros(-k), y], .0012, .02))
        _cut[name] = out
    return _cut[name]


def one(names, k):
    """the k-th hit of several recordings, taken in turn so that neighbours come from different ones"""
    turn = [(n, i) for i in range(12) for n in names if i < len(pieces(n))]; n, i = turn[k % len(turn)]; return pieces(n)[i]


def lay(x, sec, tune=1., cut=None, top=None, half=None, drive=0):
    x = speed(x, tune)[:n_of(sec)]; x = np.r_[x, np.zeros(max(0, n_of(sec) - len(x)))]
    if half: x = x * decay(len(x) / SR, half, .0004, .004)
    if cut: x = hp(x, cut)
    if top: x = lp(x, top)
    if drive: x = sat(x, drive)
    x = fade(x, .0006, min(.05, sec / 3)); return x * gain(-14 - loudest(x, .025))


def ring(k, tones, sec, half, r):
    """the body of hollow steel: a few tones that do not fit together, each dying at its own speed"""
    return mix([(tone(sec, f * (1 + .05 * (r.random() - .5)), None) * decay(sec, half * h, .0008), 0, g, 0) for f, h, g in tones])


def even(x): return x * gain(-14 - loudest(x, .025))
made = set()


def out(name, k, x, loud, top=-1.): made.add(f'{name}_{k + 1}.wav'); save(f'{TO}/{name}_{k + 1}.wav', to_loud(fade(hp(x, 45), .0005, .05), loud, top=top).astype(np.float32))


def put(name, n, loud, fn):
    r = rng(seed('wear ' + name))
    for k in range(n): out(name, k, mix(fn(k, 1 + .06 * (2 * r.random() - 1), r)), loud)


HULL = [(212, 1.2, 0), (347, 1., -2), (583, .8, -4), (911, .6, -7), (1490, .4, -11)]
DOME = [(640, 1., -2), (1130, .9, 0), (1870, .6, -4), (3010, .4, -8)]
CLANG, TANK, CLANK = ['hood2', 'anvil2', 'hood', 'anvil'], ['locker2', 'locker', 'tank2', 'hull_c'], ['dome_a', 'anvil2', 'hood2']
SHELL, SNAP = ['carbon', 'shield', 'plate_a', 'carbon2', 'shield2'], ['shatter', 'plate_c', 'shatter2', 'plate_c2']
SLAP, SINK = ['silk_a', 'flesh_a2', 'silk_b', 'flesh_a'], ['flesh_b', 'flesh_b2']
HIDE, COAT = ['jacket2', 'quilt_a', 'jacket'], ['quilt_a', 'quilt_a2', 'jacket2']
FLAP = ['satin', 'satin2']


def shape_all():
    os.makedirs(TO, exist_ok=True); made.clear()
    put('hull', 7, -14.5, lambda k, q, r: [(lay(one(CLANG, k), .32, .78 * q, 170, 7000, .055, 3), 0, 0, 0), (lay(one(TANK, k), .3, 1.15 * q, 110, 5000, .05, 3), .001, -1, 0), (even(ring(k, HULL, .3, .04, r)), .001, -9, 0)])
    put('hull_big', 6, -10.5, lambda k, q, r: [(lay(one(TANK, k), .75, .86 * q, 70, 7000, .13, 5), 0, 0, 0), (lay(one(CLANG, k + 2), .5, .6 * q, 130, 6500, .09, 4), 0, -1, 0), (lay(one(['hull_c2', 'hull_c'], k), .6, .92 * q, 60, 3000, .11, 4), .001, -4, 0), (even(ring(k, [(f * .72, h, g) for f, h, g in HULL], .7, .09, r)), .001, -9, 0)])
    put('dome', 6, -14.5, lambda k, q, r: [(lay(one(CLANK, k), .26, .9 * q, 320, 10000, .05, 3), 0, 0, 0), (even(ring(k, DOME, .24, .03, r)), .001, -9, 0)])
    put('dome_big', 6, -11, lambda k, q, r: [(lay(one(CLANK, k + 1), .5, .68 * q, 240, 9000, .09, 4), 0, 0, 0), (lay(one(TANK, k), .34, 1.3 * q, 160, 6000, .06, 3), .001, -4, 0), (even(ring(k, [(f * .8, h, g) for f, h, g in DOME], .45, .07, r)), .001, -9, 0)])
    put('plate', 7, -14.5, lambda k, q, r: [(lay(one(SHELL, k), .17, .92 * q, 240, 9000, .034, 3), 0, 0, 0), (lay(one(['hardhat2', 'hardhat'], k), .16, q, 180, 4500, .03), .001, -5, 0)])
    put('plate_big', 6, -11, lambda k, q, r: [(lay(one(SHELL, k + 1), .32, .72 * q, 130, 9000, .065, 6), 0, 0, 0), (lay(one(SNAP, k), .26, .88 * q, 420, 10000, .05, 3), .003, -3, 0), (lay(one(['tank2', 'hull_c'], k), .3, 1.1 * q, 90, 2200, .06, 4), 0, -5, 0), (lay(one(['plate_b', 'shield'], k), .2, 1.15 * q, 900, half=.045), .05 + .02 * r.random(), -10, 0), (lay(one(['shield2', 'plate_b'], k + 2), .18, 1.35 * q, 1500, half=.035), .11 + .03 * r.random(), -15, 0)])
    put('rubber', 7, -15, lambda k, q, r: [(lay(one(['rubber_a', 'rubber_b', 'rubber_b2'], k), .19, q, 160, 5200, .035, 4), 0, 0, 0), (lay(one(['rubber_a2'], k), .16, 1.5 * q, 120, 2600, .03), 0, -5, 0)])
    put('rubber_big', 6, -11.5, lambda k, q, r: [(lay(one(['rubber_a', 'rubber_b'], k + 1), .34, .78 * q, 110, 5200, .065, 6), 0, 0, 0), (lay(one(['rubber_b2', 'rubber_b'], k), .3, .9 * q, 120, 3000, .06, 4), .002, -3, 0), (lay(one(['satin'], k + 1), .16, .8 * q, 700, 6000, .03), 0, -7, 0)])
    put('mask', 6, -15, lambda k, q, r: [(lay(one(['hardhat', 'hardhat2'], k), .17, .9 * q, 260, 7000, .034, 3), 0, 0, 0), (lay(one(['mask_a', 'mask_a2'], k), .16, 1.1 * q, 200, 4500, .03, 3), 0, -3, 0), (lay(one(['shield', 'shield2'], k), .1, 1.1 * q, 900, 8000, .018), 0, -7, 0)])
    put('mask_big', 6, -11.5, lambda k, q, r: [(lay(one(['mask_a', 'mask_a2'], k), .32, .8 * q, 130, 5000, .06, 5), 0, 0, 0), (lay(one(['hardhat2', 'hardhat'], k + 1), .26, .72 * q, 200, 6000, .05, 4), 0, -1, 0), (lay(one(SNAP, k), .2, 1.05 * q, 900, 9000, .035), .004, -7, 0)])
    put('flesh', 7, -14.5, lambda k, q, r: [(lay(one(SLAP, k), .2, .9 * q, 170, 7500, .038, 3), 0, 0, 0), (lay(one(SINK, k), .18, 1.15 * q, 90, 1600, .04), .001, -7, 0)])
    put('flesh_big', 6, -10.5, lambda k, q, r: [(lay(one(SLAP, k + 2), .36, .74 * q, 130, 8000, .07, 5), 0, 0, 0), (lay(one(SINK, k + 1), .34, .86 * q, 70, 1400, .08, 5), .002, -4, 0), (lay(one(['silk_a2', 'silk_b2'], k), .2, .95 * q, 900, half=.03), .009, -7, 0)])
    put('cotton', 7, -15.5, lambda k, q, r: [(lay(one(['wrap_a', 'wrap_b', 'wrap_b2'], k), .15, 1.06 * q, 320, half=.026, drive=2), 0, 0, 0)])
    put('cotton_big', 6, -11.5, lambda k, q, r: [(lay(one(['wrap_a', 'wrap_a2'], k), .28, .84 * q, 200, half=.05, drive=4), 0, 0, 0), (lay(one(['wrap_b2', 'wrap_b'], k), .24, .8 * q, 150, 5000, .045, 4), .002, -3, 0), (lay(one(['satin', 'wrap_b'], k), .16, .8 * q, 900, half=.04), .018, -9, 0)])
    put('quilt', 7, -15, lambda k, q, r: [(lay(one(HIDE, k), .2, .98 * q, 130, 4200, .042, 5), 0, 0, 0), (lay(one(['buckle', 'buckle2'], k), .16, 1.1 * q, 2400, 9500, .03), .012, -12, 0)])
    put('quilt_big', 6, -11.5, lambda k, q, r: [(lay(one(HIDE, k + 1), .36, .76 * q, 95, 4200, .075, 7), 0, 0, 0), (lay(one(COAT, k), .3, .9 * q, 90, 2600, .07, 7), .002, -3, 0), (lay(one(['buckle', 'buckle2'], k), .22, .92 * q, 1900, 9000, .05), .025, -11, 0), (lay(one(['buckle2', 'buckle'], k + 2), .2, 1.1 * q, 2400, 9500, .04), .09 + .03 * r.random(), -16, 0)])
    put('cloth_big', 5, -11.5, lambda k, q, r: [(lay(one(HIDE, k + 2), .3, 1.02 * q, 140, 6500, .055, 5), 0, 0, 0), (lay(one(FLAP, k + 1), .2, .72 * q, 1100, 9000, .04, 3), .004, -1, 0), (lay(one(SINK, k), .24, 1. * q, 80, 1200, .05, 4), 0, -5, 0)])
    put('silk', 7, -15.5, lambda k, q, r: [(lay(one(FLAP, k), .17, 1.12 * q, 380, 11000, .03, 2), 0, 0, 0), (lay(one(['silk_b2', 'silk_a2'], k), .12, 1.2 * q, 1600, half=.02), .004, -8, 0)])
    put('silk_big', 6, -11.5, lambda k, q, r: [(lay(one(FLAP, k + 3), .32, .8 * q, 180, 10000, .06, 4), 0, 0, 0), (lay(one(FLAP, k + 7), .24, 1.1 * q, 900, half=.045), .014, -5, 0), (lay(one(['silk_a', 'flesh_a2'], k), .2, .9 * q, 160, 3600, .04, 3), 0, -4, 0)])
    put('bracer', 6, -15, lambda k, q, r: [(lay(one(['bracer_a2', 'bracer_b', 'anvil'], k), .2, .95 * q, 500, 11000, .034, 2), 0, 0, 0), (lay(one(['jacket2', 'bracer_a'], k), .16, q, 200, 3000, .03), 0, -5, 0)])
    put('step_heel', 8, -22, lambda k, q, r: [(lay(one(['heel', 'heel2'], k), .16, .96 * q, 160, 9000, .03), 0, 0, 0), (lay(one(['foot_heel2', 'foot_heel'], k), .15, .9 * q, 110, 3000, .03), 0, -5, 0)])
    put('step_wrap', 8, -25, lambda k, q, r: [(lay(one(['barefoot', 'foot_wrap2', 'barefoot2'], k), .17, .95 * q, 90, 6000, .035), 0, 0, 0)])
    put('step_plate', 8, -19.5, lambda k, q, r: [(lay(one(['armoured2', 'armoured'], k), .27, .96 * q, 70, 8500, .055), 0, 0, 0)])
    put('step_hull', 8, -18, lambda k, q, r: [(lay(one(['foot_hull', 'foot_hull2'], k), .36, .96 * q, 55, 8000, .075), 0, 0, 0), (lay(one(CLANG, k), .2, .6 * q, 300, 5000, .03), .001, -10, 0)])



if __name__ == '__main__':
    shape_all(); old = {os.path.basename(p) for p in glob.glob(f'{TO}/*.wav')} - made; assert not old, f'left from an earlier run, delete by hand: {old}'
    if sys.argv[1:] != ['look']:
        files, sounds = pack.pack('wear', *pack.PACKS['wear']); path = os.path.join(pack.OUT, 'bank.json'); bank = json.load(open(path)); gone = {n for n, t in bank['sounds'].items() if t[0][0].startswith('wear')}
        files = [f for f in bank['files'] if not f['name'].startswith('wear')] + files; sounds = {**{n: t for n, t in bank['sounds'].items() if n not in gone}, **sounds}
        lines = ',\n'.join(f'    {json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in sorted(sounds.items())); heads = ',\n'.join('    ' + json.dumps(f) for f in files)
        open(path, 'w').write(f'{{\n  "mark": {pack.MARK},\n  "files": [\n{heads}\n  ],\n  "sounds": {{\n{lines}\n  }}\n}}\n')
