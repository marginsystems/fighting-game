"""Free recordings: fetches a clip by its number once, keeps it in work/, and knows its licence and author.

clip('386213')       a sound from FSD50K (Freesound, one licence per clip), mono
lib('VCSL/...wav')   a sound from a free instrument library on GitHub (all CC0)
python sources.py > ../../public/audio/CREDITS.md        writes the list of everything the scripts name (or only the scripts you name)"""
import json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from dsp import HOME, load

FSD = 'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/'
LIBS = {  # name: (repository, commit, author, licence)
    'VCSL': ('sgossner/VCSL', 'c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e', 'Versilian Studios', 'CC0'),
    'VSCO': ('sgossner/VSCO-2-CE', '440300901dfe9275fd84e0b7763af1f8443ae62e', 'Versilian Studios', 'CC0'),
    'VIRT': ('sfzinstruments/virtuosity_drums', '9f04cf9a734527edfbb0a4eee1f674e45bbf71bc', 'Versilian Studios, Karoryfer Samples', 'CC0'),
    'RUST': ('sfzinstruments/karoryfer.big-rusty-drums', 'f07ce00df34a46b6b08375be56fe116cf15782bc', 'Karoryfer Samples', 'CC0'),
}
_info = {}


def _get(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        for go in range(5):
            try: data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'build-script'}), timeout=60).read(); break
            except urllib.error.HTTPError as e:      # the server asks for a pause: it gets one, as long as it says
                if e.code != 429 or go == 4: raise
                time.sleep(min(300, float(e.headers.get('Retry-After') or 0) or 20 * 2 ** go))
        with open(path + '.part', 'wb') as f: f.write(data)
        os.replace(path + '.part', path)
    return path


def info(n):
    if not _info:
        for part in ('dev', 'eval'):
            p = _get(FSD + f'metadata/{part}_clips_info_FSD50K.json', os.path.join(HOME, f'fsd_{part}.json'))
            with open(p) as f: _info.update({k: {**v, 'part': part} for k, v in json.load(f).items()})
    v = _info[str(n)]; url = v['license']; v['short'] = 'CC0' if 'publicdomain/zero' in url else 'CC BY 3.0' if '/by/3' in url else 'CC BY 4.0' if '/by/4' in url else None
    assert v['short'], f'clip {n} is not free to share: {url}'
    return v


def clip(n, mono=True):
    p = os.path.join(HOME, 'fsd', f'{n}.wav'); v = info(n); _used(n); return load(_get(FSD + f"clips/{v['part']}/{n}.wav", p), mono)


def part(n, a, b):
    """a clip from second a to second b"""
    return clip(n)[int(max(0, a) * 48000):int(b * 48000)]


def _used(n):
    """remembers which script used which clip, so that no credit can be forgotten"""
    d = os.path.join(HOME, 'used', os.path.basename(sys.argv[0]) or 'python'); os.makedirs(d, exist_ok=True); open(os.path.join(d, str(n)), 'w').close()


def lib(name, mono=True):
    k, rest = name.split('/', 1); repo, sha, *_ = LIBS[k]; return load(_get(f'https://raw.githubusercontent.com/{repo}/{sha}/' + urllib.parse.quote(rest), os.path.join(HOME, 'lib', k, rest)), mono)


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__)); seen, libs = set(), set()
    for f in sorted(sys.argv[1:] or os.listdir(here)):
        if f.endswith('.py') and f != 'sources.py':
            t = open(os.path.join(here, f)).read(); seen |= set(re.findall(r"\b(\d{4,6})\b(?=[^\n]*# *fsd)|clip\('?(\d{4,6})\b", t)) and {a or b for a, b in re.findall(r"\b(\d{4,6})\b(?=[^\n]*# *fsd)|clip\('?(\d{4,6})\b", t)}; libs |= {k for k in LIBS if f"{k}/" in t}
    for f in sorted(sys.argv[1:] or os.listdir(here)):
        d = os.path.join(HOME, 'used', f); late = set(os.listdir(d)) - seen if os.path.isdir(d) else set()
        if late: print('used in', f, 'but not marked with # fsd:', *sorted(late), file=sys.stderr); seen |= late
    print('# Where the sounds come from\n\nEverything one hears is built by the scripts in `tools/audio/`: recordings are cut, layered, filtered, pitched and mixed with sounds made from nothing. The recordings come from [FSD50K](https://zenodo.org/records/4060432), a collection of clips from Freesound with one licence per clip (each one links to its page there)' + (', and from free instrument libraries' if libs else '') + '. All of them are CC0 or CC BY ([3.0](https://creativecommons.org/licenses/by/3.0/), [4.0](https://creativecommons.org/licenses/by/4.0/)). The sounds of the Shrine were generated for this game from written descriptions. Speech comes from an open engine, its licence is in the table.\n\n| By | Recordings | Licence |\n| --- | --- | --- |')
    print('| ElevenLabs | the waterfall, the water wheel, birds, leaves, the temple bell and the footsteps on stone in the Shrine, generated from the descriptions in `tools/audio/shrine.py`; what the fighters wear when they are hit and the steps in it, from `tools/audio/wear.py`; the grunts and shouts of Flint, Bram, Vesper, Wren and Dawn Mage, from `tools/audio/roster.py` | generated for this game |')
    print('| Qwen team | every spoken word, the names the crowd calls and some cries of Sable: [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS), voices designed from a written description, nobody was cloned | Apache 2.0 |\n| Masanori Morise | [WORLD](https://github.com/mmorise/World), takes a voice apart and builds it again | modified BSD |')
    for k in sorted(libs): r, _, who, l = LIBS[k]; print(f'| {who} | [{r.split("/")[1]}](https://github.com/{r}), instrument samples | {l} |')
    by = {}
    for n in sorted(seen, key=int):
        v = info(n); by.setdefault((v['uploader'], v['short']), []).append((n, v['title']))
    for (who, l), c in sorted(by.items(), key=lambda x: x[0][0].lower()): print(f'| {who} | ' + ', '.join(f'[{t.strip()[:48]}](https://freesound.org/s/{n}/)' for n, t in c) + f' | {l} |')
