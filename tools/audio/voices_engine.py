"""Speaks the raw takes for voices.py with an open speech engine. Runs in its own Python, slow, only needed once.

Engine: Qwen3-TTS (pip install qwen-tts), model Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign, both Apache 2.0. The voices are designed
from the words below, nobody was cloned. The takes go to work/takes/<voice>/<line>_<seed>.wav; voices.py picks and works on them. The ones that are used are kept in takes/ as Opus files of 72 kbit/s.
The random seed is set once per batch (seed * 1000 + place of the batch), so a take comes back bit by bit only in the same batch.
In the crowd, takes 1 and 2 of the name were spoken as "Mako!"; from 3 on it is spelled "Mayko!", which gives the right vowel.
The announcer says it right from "Mako." alone, but swallows the second syllable before "wins": there it is "Mayko... wins.", with a pause.
A line that ends in _ (blow_) speaks all lines that begin like that.
  python voices_engine.py <model folder> [voice] [line] [seeds, like 1-6]"""
import os, sys, time
import numpy as np
import soundfile as sf

HOME = os.environ.get('AUDIO_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))

VOICES = {
    'call': 'An American man of fifty with a General American accent, a native of the Midwest. An executioner with a dark, heavy, extremely deep bass voice, resonant and ritual, solemn like a priest at a grave but with the power of an American arena announcer. Slow, final, chilling. Dry studio recording, close microphone.',
    'mako': 'An American man in his late thirties with a General American accent. A giant of 118 kilos, a bare-knuckle fighter from a steel foundry. Extremely deep, rough, hoarse bass voice full of gravel and breath, slow and terrifying. Close microphone, dry studio recording.',
    'sable': 'An American woman of thirty with a General American accent. A lean, deadly knife fighter with a low, cold, sharp alto voice and a light rasp, controlled and precise, never cute, never girlish. Close microphone, dry studio recording.',
}
LINES = {  # what is said, and how
    'call': {
        'round1': ('Round one.', 'Ominous and slow, the first bell of a ceremony.'), 'round2': ('Round two.', 'Ominous and slow, darker than before.'), 'round3': ('Final round.', 'Very slow, heavy with threat, now it is life or death.'),
        'quick_1': ('Round one!', 'Dark and hard, in the deepest bass, a short command, both words quick and close together, no pause.'), 'quick_2': ('Round two!', 'Dark and hard, in the deepest bass, a short command, both words quick and close together, no pause.'),
        'quick_3': ('Final round!', 'Dark and hard, in the deepest bass, a short command, both words quick and close together, no pause.'),
        'fight': ('Fight.', 'He does not shout. One slow, heavy, dark command in the deepest bass, the vowel drawn out, full of threat.'), 'ko': ('Knock-out.', 'He does not shout. Slow, heavy and dark, in the deepest bass, a cold verdict with great power.'), 'perfect': ('Perfect.', 'Slow, cold admiration.'), 'time': ('Time.', 'He does not shout. One slow, heavy, dark word in the deepest bass, the vowel drawn out, final.'),
        'rites': ('Last rites.', 'A death sentence. Very slow and very deep, a dark rumble in the chest, both words drawn out and clearly pronounced.'), 'title': ('Last rites.', 'A deep whisper, very close to the ear, slow and full of breath.'),
        'cuts': ('Thousand cuts.', 'A death sentence, slow and deep.'), 'gears': ('Into the gears.', 'A death sentence, slow and deep.'), 'furnace': ('Furnace.', 'A death sentence, slow and deep.'), 'breaker': ('Bonebreaker.', 'A death sentence, slow and deep.'),
        'lastlight': ('Last light.', 'Slow, deep and final.'), 'steelmill': ('Steel mill.', 'Slow, deep and crushing.'), 'mako': ('Mako.', 'He names a feared champion, slow and deep.'), 'sable': ('Sable.', 'He names a feared champion, slow and deep.'),
        'makowins': ('Mako wins.', 'He proclaims the winner, slow, deep, triumphant.'), 'sablewins': ('Sable wins.', 'He proclaims the winner, slow, deep, triumphant.'), 'draw': ('Draw.', 'Slow, deep and grim.'), 'counter': ('Counter.', 'One short, hard, dark command, low, from deep in the chest.'), 'ready': ('Ready.', 'Low and tense, the calm before the blow.'),
        'untouched': ('Untouched.', 'Slow, cold admiration, in the deepest bass, every syllable heavy.'), 'double': ('Both down.', 'He does not shout. Slow, heavy and dark, in the deepest bass, a cold verdict with great power.'), 'extra': ('Ten more seconds.', 'Urgent but calm, low and tense, every word clear, a command that allows no answer.'),
        'mayko': ('Mayko.', 'He names a feared champion, slow and deep, two clear syllables, MAY and KOH, the KOH full and held.'), 'maykowins': ('Mayko... wins.', 'He proclaims the winner, slow, deep, triumphant. The name in two clear syllables, MAY and KOH, the KOH full and held, then a short silence, then the word wins.'),
        'horizon': ('Event horizon.', 'A death sentence, slow and deep.'), 'grock': ('Grock.', 'He names a feared champion, slow and deep.'), 'grockwins': ('Grock wins.', 'He proclaims the winner, slow, deep, triumphant.'),
        'vesper': ('Vesper.', 'He names a feared champion, slow and deep.'), 'vesperwins': ('Vesper wins.', 'He proclaims the winner, slow, deep, triumphant.'),
        'flint': ('Flint.', 'He names a feared champion, slow and deep.'), 'flintwins': ('Flint wins.', 'He proclaims the winner, slow, deep, triumphant.'),
        'wren': ('Wren.', 'He names a feared champion, slow and deep.'), 'wrenwins': ('Wren wins.', 'He proclaims the winner, slow, deep, triumphant.'),
        'bram': ('Bram.', 'He names a feared champion, slow and deep.'), 'bramwins': ('Bram wins.', 'He proclaims the winner, slow, deep, triumphant.'),
        'dawnmage': ('Dawn Mage.', 'He names a feared champion, slow and deep.'), 'dawnmagewins': ('Dawn Mage wins.', 'He proclaims the winner, slow, deep, triumphant.'),
        'maykowins2': ('Mayko! Wins!', 'He proclaims the winner, slow, deep and heavy, not high. The name stands alone, MAY and KOH, the KOH full and held. A short silence. Then the word wins.'),
    },
    'mako': {
        'laugh': ('Heh, heh, heh, heh.', 'A slow, low, cruel laugh deep in the chest.'), 'down': ('Stay down.', 'Quiet, cold and threatening, almost a growl, out of breath after a fight.'), 'next': ('Next.', 'One word, bored and threatening, almost a growl.'), 'scrap': ('Scrap metal.', 'Full of contempt, low, slow, almost a growl.'),
        'roar1': ('Raaaaaaargh!', 'He speaks no word: an enormous raw battle roar at full power.'), 'roar2': ('Graaaaaaah!', 'He speaks no word: an enormous raw battle roar at full power.'), 'roar3': ('Hraaaaaagh!', 'He speaks no word: a raw roar of effort, lifting a heavy body.'),
        'dying': ('Aaaaaaargh...', 'He speaks no word: a long hoarse scream of a beaten man that falls in pitch and dies away.'),
    },
    'sable': {
        'slow': ('Too slow.', 'Quiet, cold and precise, slightly out of breath after a fight.'), 'done': ("We're done here.", 'Quiet, cold and final, slightly out of breath after a fight.'), 'hm': ('Hm. Pathetic.', 'Cold contempt, quiet.'), 'stay': ('Stay down.', 'Quiet, cold and precise.'),
        'cry1': ('Hyaaaaaah!', 'She speaks no word: one fierce, sharp battle cry at full power.'), 'cry2': ('Haaaaaaah!', 'She speaks no word: one fierce, sharp battle cry at full power.'), 'cry3': ('Yaaaaaah!', 'She speaks no word: one fierce, sharp battle cry at full power.'),
        'dying': ('Aaaaaaah...', 'She speaks no word: a long hoarse scream of a beaten woman that falls in pitch and dies away.'),
        'hit_4': ('Oof!', 'She speaks no word: the air is knocked out of her lungs, short, dull and breathy.'),
        'blow_1': ('Hah!', 'She speaks no word: one very short, hard burst of breath and voice on a quick strike.'), 'blow_2': ('Hyah!', 'She speaks no word: one short, throaty grunt of effort on a strike, hard and rough.'),
        'yell_1': ('Hah!', 'She speaks no word: one short, hard, hoarse battle cry from the belly, low and rough, full of breath.'), 'yell_2': ('Raaah!', 'She speaks no word: one short, hoarse, furious battle cry from the chest, low, throaty and rough.'),
        'yell_3': ('Hraagh!', 'She speaks no word: one short, throaty growl that breaks out into a hoarse shout, low and rough.'), 'yell_4': ('Uaaah!', 'She speaks no word: one hoarse shout of effort from the chest, low and rough, full of breath.'),
        'fall_1': ('Aaargh... uuhh...', 'She speaks no word: a hoarse cry of pain from the chest that breaks, falls in pitch and dies away in breath.'), 'fall_2': ('Uaaagh... aah...', 'She speaks no word: a low, rough cry of a beaten fighter that breaks, falls and ends in a last breath.'),
        'fall_3': ('Nnngh... aaaah...', 'She speaks no word: she is struck down, a hoarse groan that opens into a falling, breaking cry.'),
    },
}


CROWD = {  # foundry workers who chant a name, every one a different American
    'smith': 'An American man of fifty-five, a foundry worker from Pittsburgh. Huge barrel chest, rough, hoarse, very deep voice.',
    'welder': 'An American man of thirty, a welder from Texas. Strong, bright, hard voice with a rasp.',
    'crane': 'An American man of forty, a crane driver from Chicago. Loud, nasal, sharp voice that cuts through noise.',
    'loader': 'An American man of thirty-five, a dock loader from Detroit. Warm, powerful, deep baritone.',
    'boss': 'An American man of sixty, a foreman from Ohio. Gravel voice of a lifelong smoker, cracked and loud.',
    'kid': 'An American man of twenty, an apprentice from New Jersey. Light, excited, breaking voice, shouting himself hoarse.',
    'bear': 'An American man of forty-five, a giant from Montana. Slow, booming, dark bass voice.',
    'driver': 'An American man of thirty-eight, a truck driver from Los Angeles. Tight, fierce, throaty tenor.',
    'miner': 'An American man of fifty, a coal miner from West Virginia. Dry, coarse, worn-out voice, shouting with his last breath.',
    'rosa': 'An American woman of thirty-five, a welder from Cleveland. Strong, low, rough voice, shouting from the belly.',
    'jo': 'An American woman of fifty, a furnace worker from Kentucky. Hoarse, smoky, loud voice.',
    'dee': 'An American woman of twenty-eight, a mechanic from Atlanta. Powerful, bright, ringing voice.',
}
CHANT = {'mako': ('Mayko!', 'Shouted at full power in a stadium chant: two hard, equal syllables, short and even, no melody.'), 'sable': ('Sable!', 'Shouted at full power in a stadium chant: two hard, equal syllables, short and even, no melody.'), 'hey': ('Hey!', 'One short, hard shout at full power, as a crowd shouts on the beat.')}
LINES['crowd'] = {f'{w}_{k}': (text, how, who + ' Dry recording, close microphone, no echo.') for w, (text, how) in CHANT.items() for k, who in CROWD.items()}
VOICES['crowd'] = ''


def speak(folder, voice=None, line=None, seeds=(1, 2, 3), batch=6, voices=VOICES, lines=LINES, warm=.9):
    import torch
    from qwen_tts import Qwen3TTSModel
    torch.set_num_threads(int(os.environ.get('THREADS', 2)))
    m = Qwen3TTSModel.from_pretrained(folder, device_map='cpu', dtype=torch.bfloat16, attn_implementation='sdpa')
    for v in ([voice] if voice else voices):
        jobs = [(k, t, s) for s in seeds for k, t in lines[v].items() if not line or k == line or line[-1] == '_' and k.startswith(line)]
        jobs = [j for j in jobs if not os.path.exists(os.path.join(HOME, 'takes', v, f'{j[0]}_{j[2]}.wav'))]
        for s in sorted({j[2] for j in jobs}):
            todo = [j for j in jobs if j[2] == s]
            for i in range(0, len(todo), batch):
                part = todo[i:i + batch]; t0 = time.time(); torch.manual_seed(s * 1000 + i)
                say = [t if isinstance(t, str) else t[0] for _, t, _ in part]; how = [voices[v] if isinstance(t, str) else (t[2] if len(t) > 2 else voices[v]) + ' ' + t[1] for _, t, _ in part]
                wavs, sr = m.generate_voice_design(text=say, instruct=how, language='English', temperature=warm, max_new_tokens=100)
                for (k, _, _), w in zip(part, wavs):
                    p = os.path.join(HOME, 'takes', v, f'{k}_{s}.wav'); os.makedirs(os.path.dirname(p), exist_ok=True); sf.write(p, np.asarray(w, dtype=np.float32), sr, subtype='FLOAT')
                print(v, s, [k for k, *_ in part], round(sum(len(w) for w in wavs) / sr, 1), 's of sound in', round(time.time() - t0, 1), 's', flush=True)


if __name__ == '__main__':
    a = sys.argv[1:]; s = a[3].split('-') if len(a) > 3 else ['1', '3']; speak(a[0], a[1] if len(a) > 1 and a[1] != '-' else None, a[2] if len(a) > 2 and a[2] != '-' else None, range(int(s[0]), int(s[-1]) + 1), 12 if a[1:2] == ['crowd'] else 6)
