"""Own voices for the five fighters who used to borrow the ones of Mako and Sable, and the announcer's lines for them. Writes work/out/roster.
The announcer's lines become public/audio/voice_calls1.webm, added to bank.json without touching the other files. Each fighter's voice is a file of its own,
listed in cast.json and loaded when that fighter plays, so nobody waits for voices they do not hear.

python roster.py            shapes work/roster_raw/*.mp3 and packs
python roster.py look       shapes only

Each of those files also carries <kit>_air: what rides on the whoosh of a heavy swing, loudest REACH seconds after its start. Its raw takes are work/air_raw/*.mp3.

The raw grunts were generated with ElevenLabs sound effects from the words in WHO and KIND, two recordings of each. No voice was cloned.
PICKS says which ones are used: recording and number of the cry in it. What a fighter jumps and lands with is taken from the same cries."""
import json, os, subprocess, sys
from dsp import *
from voices import LEVEL, announce, body, even, take
import pack

WHO = dict(flint='a tough middle aged male brawler with a rough gravelly baritone voice', bram='a gigantic heavy male wrestler with an extremely deep, thick bass voice', vesper='a grown woman fighter with a low smoky alto voice, controlled and cold',
           wren='an athletic grown woman fighter with a bright, quick, breathy voice', ranger='a grown woman fighter with a clear, strong, determined mezzo voice')
KIND = dict(effort_light='six separate very short sharp exhales of effort: quick punches', effort_heavy='five separate short powerful attack grunts: heavy strikes', pain_light='six separate very short pained grunts: light punches taken',
            pain_heavy='five separate hard cries of pain with the breath knocked out: brutal blows taken', ko='one long falling groan of defeat that dies away in breath', shout='one fierce battle cry at full power before a finishing attack', win='one short satisfied breath and low chuckle after a won fight')
PICKS = dict(
    flint=dict(effort_light='22 21 23 12 10', effort_heavy='11 21 13 14 20', pain_light='23 11 22 14 20', pain_heavy='13 10 11 12 20', shout='10 20', ko='10 20', win='10'),
    bram=dict(effort_light='13 10 12 11 20', effort_heavy='20 22 11 12 21', pain_light='12 11 23 20 22', pain_heavy='21 24 23 12 11', shout='20 10', ko='20 10', win='20'),
    vesper=dict(effort_light='20 13 11 22 21', effort_heavy='12 22 23 11 21', pain_light='10 21 11 20 12', pain_heavy='23 22 10 21 11', shout='20 10', ko='20 10', win='20'),
    wren=dict(effort_light='21 12 22 20 23', effort_heavy='12 13 11 22 20', pain_light='11 13 12 10 21', pain_heavy='21 23 22 10 20', shout='20 10', ko='20 10', win='20'),
    ranger=dict(effort_light='23 11 10 21 20', effort_heavy='12 23 24 11 10', pain_light='11 12 22 10 23', pain_heavy='21 20 13 22 11', shout='10 20', ko='10 20', win='20'))
AIR = dict(flint=('1-2 1-1 3-1 4-5', -19, dict(cut=300, top=10000)), bram=('1-0 4-2 4-1 3-3', -15, dict(cut=50, top=2600, rate=.72)), vesper=('1-3 4-3 1-0 3-2', -18.5, dict(cut=220, top=11000)),
           wren=('4-2 2-1 2-3 2-10', -19, dict(cut=380, top=12000)), ranger=('4-4 2-6 1-1 2-3', -19.5, dict(cut=500, top=13000, rate=1.06)))
REACH = .09
LONGEST = dict(effort_light=.42, effort_heavy=.62, pain_light=.42, pain_heavy=.8, shout=1.25, ko=1.7, win=1.5)
TAPE = dict(flint=.93, bram=.8, vesper=.94, wren=1.03, ranger=.99)
CALLS = dict(vesper=('vesper', 6), vesperwins=('vesperwins', 3), flint=('flint', 2), flintwins=('flintwins', 5), wren=('wren', 6), wrenwins=('wrenwins', 4), bram=('bram', 5), bramwins=('bramwins', 3), ranger=('dawnmage', 1), rangerwins=('dawnmagewins', 3))
FROM, TO = os.path.join(HOME, 'roster_raw'), os.path.join(HOME, 'out', 'roster')
ALSO = {'jump': ('effort_light', slice(2, 5)), 'land_hurt': ('pain_light', slice(1, 4))}
_cut = {}


def cries(who, kind, n):
    """the single cries of one recording"""
    k = f'{who}-{kind}-{n}'
    if k not in _cut:
        r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{FROM}/{k}.mp3', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'], capture_output=True, check=True).stdout
        x = hp(np.frombuffer(r, np.float32).astype(np.float64), 60); _cut[k] = [x] if kind in ('shout', 'ko', 'win') else [x[a:b] for a, b in hits_in(x, gap=.16, thr=-26, longest=1.5)]
    return _cut[k]


def swing(who, pick, cut, top, rate=1.):
    """one swing of a raw take, cut so that its loudest moment lies REACH seconds after the start"""
    n, k = pick.split('-'); r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{HOME}/air_raw/{who}-{n}.mp3', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'], capture_output=True, check=True).stdout
    x = hp(np.frombuffer(r, np.float32).astype(np.float64), 60); a, b = hits_in(x, gap=.12, thr=-20)[int(k)]; at = a + int(follow(x, .008, .03)[a:b].argmax()); x = speed(x[max(0, at - n_of(.2)):at + n_of(.34)], rate); x = lp(hp(x, cut), top)
    at = int(follow(x, .008, .03).argmax()); x = np.r_[np.zeros(max(0, n_of(REACH) - at)), x[max(0, at - n_of(REACH)):]][:n_of(.36)]; return fade(x, .02, .12)


def shape():
    os.makedirs(TO, exist_ok=True); made = set()
    for who, kinds in PICKS.items():
        for kind, picks in kinds.items():
            for n, p in enumerate(picks.split(), 1):
                x = cries(who, kind, int(p[0]))[int(p[1])]; far = LONGEST[kind]; e = np.abs(x); i = int(np.nonzero(e > e.max() * gain(-27 if kind in ('ko', 'shout', 'win') else -13))[0][0]); x = x[max(0, i - n_of(.004)):]
                y = body(x, 0, far * TAPE[who], TAPE[who], drive=3, end=.3 if kind in ('ko', 'win') else .14 if kind in ('shout', 'pain_heavy') else .07, beast=-9 if who == 'bram' and kind != 'win' else None)
                f = f'{who}_{kind}_{n}.wav'; made.add(f); save(os.path.join(TO, f), to_loud(y, LEVEL[kind], top=-1.2))
    for who, (picks, loud, how) in AIR.items():
        for n, p in enumerate(picks.split(), 1): f = f'{who}_air_{n}.wav'; made.add(f); save(os.path.join(TO, f), to_loud(swing(who, p, **how), loud, top=-3))
    for k, (line, n) in CALLS.items(): f = f'call_{k}_1.wav'; made.add(f); save(os.path.join(TO, f), even(announce(take('call', line, n))))
    left = set(os.listdir(TO)) - made; assert not left, f'from an earlier run: {left}'


def index(path, files, sounds):
    lines = ',\n'.join(f'    {json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in sorted(sounds.items())); heads = ',\n'.join('    ' + json.dumps(f) for f in files)
    open(path, 'w').write(f'{{\n  "mark": {pack.MARK},\n  "files": [\n{heads}\n  ],\n  "sounds": {{\n{lines}\n  }}\n}}\n')


if __name__ == '__main__':
    shape()
    if sys.argv[1:] != ['look']:
        path = os.path.join(pack.OUT, 'bank.json'); bank = json.load(open(path)); files, sounds = pack.pack('voice_calls', *pack.PACKS['voice_calls'])
        index(path, [f for f in bank['files'] if f['name'] != 'voice_calls1'] + files, {**bank['sounds'], **sounds}); files, sounds = [], {}
        for who in PICKS:
            f, s = pack.pack(f'voice_{who}', [f'roster/{who}_*.wav'], 38, 64, -52); files += f; sounds.update(s)
            for name, (kind, which) in ALSO.items(): sounds[f'{who}_{name}'] = s[f'{who}_{kind}'][which]
        index(os.path.join(pack.OUT, 'cast.json'), files, sounds)
