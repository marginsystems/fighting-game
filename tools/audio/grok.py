"""The announcer's lines for Grok. Writes work/out/grok and packs them as public/audio/voice_grok1.webm, which is added to bank.json
without touching the other files. pack.py keeps them once this has run.
  python grok.py"""
import json, os
from voices import take, announce, even, save, HOME
import pack

CALLS = {'horizon': ('horizon', 5), 'grok': ('grock', 5), 'grokwins': ('grockwins', 5)}

if __name__ == '__main__':
    for k, (line, n) in CALLS.items(): save(os.path.join(HOME, 'out', 'grok', f'call_{k}_1.wav'), even(announce(take('call', line, n))))
    files, sounds = pack.pack('voice_grok', *pack.PACKS['voice_grok'])
    path = os.path.join(pack.OUT, 'bank.json'); bank = json.load(open(path))
    files = [f for f in bank['files'] if not f['name'].startswith('voice_grok')] + files; sounds = {**bank['sounds'], **sounds}
    lines = ',\n'.join(f'    {json.dumps(k)}: {json.dumps(v, separators=(",", ":"))}' for k, v in sorted(sounds.items())); heads = ',\n'.join('    ' + json.dumps(f) for f in files)
    open(path, 'w').write(f'{{\n  "mark": {pack.MARK},\n  "files": [\n{heads}\n  ],\n  "sounds": {{\n{lines}\n  }}\n}}\n')
