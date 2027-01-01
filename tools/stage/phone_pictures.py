# The pictures of the stage once more, small, for phones and tablets: public/stage -> public/phone.
# A phone that shrinks the big ones itself has to fetch and unpack them first, 64 MB for each of the largest, and Safari closes a page that asks for too much.
# Every channel is shrunk by itself, because the fourth one holds numbers. Which files stay as they are stands in src/stage/pictures.ts as well (SAME).
#   python3 tools/stage/phone_pictures.py        needs Pillow
import re
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / 'public'
SAME = re.compile(r'^(sky|env|tex/(puffs|dirt|sheet_.|mesh_.))\.webp$')


def share(name, wide):
    if name.startswith('light_'): return 2048 / wide      # the baked light of the whole place
    if name.startswith('floor_'): return 1024 / wide      # and that of its floor, a small area
    return max(.5, 512 / wide)


for file in sorted((ROOT / 'stage').rglob('*.webp')):
    name = file.relative_to(ROOT / 'stage').as_posix()
    if SAME.match(name): continue
    image = Image.open(file); image = image.convert('RGBA' if image.mode == 'RGBA' else 'RGB'); k = share(name, max(image.size)); assert k < 1, name
    size = [round(n * k) for n in image.size]; small = Image.merge(image.mode, [c.resize(size, Image.Resampling.BOX) for c in image.split()])
    out = ROOT / 'phone' / name; out.parent.mkdir(parents=True, exist_ok=True); small.save(out, 'WEBP', quality=90, method=6, exact=True)
    print(name, image.size, '->', small.size, file.stat().st_size // 1024, '->', out.stat().st_size // 1024, 'KB')
