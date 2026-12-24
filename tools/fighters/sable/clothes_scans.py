"""Free material scans for Sable's clothes. All from Poly Haven, all CC0:
  brown_leather        https://polyhaven.com/a/brown_leather         jacket, boots, belt (creased, worn leather)
  fabric_leather_02    https://polyhaven.com/a/fabric_leather_02     thigh holder, jacket seams (coarser grain)
  denim_fabric_06      https://polyhaven.com/a/denim_fabric_06       trousers (heavy worn twill)
  bi_stretch           https://polyhaven.com/a/bi_stretch            combat top (tight stretch cloth)
  jersey_melange       https://polyhaven.com/a/jersey_melange        ribbed side panels, collar (knit)
  rough_linen          https://polyhaven.com/a/rough_linen           waist cloth and sash
  hessian_380          https://polyhaven.com/a/hessian_380           bandages round forearms and shins (coarse linen)
  metal_plate          https://polyhaven.com/a/metal_plate           blades, buckle, clasps (scratched steel)
"""
import json, os, urllib.request
import numpy as np
from common import CACHE, read, linear

DIR = os.path.join(CACHE, 'src/polyhaven')
SIZE = dict(brown_leather=.40, fabric_leather_02=.50, denim_fabric_06=.254, bi_stretch=.2645, jersey_melange=(.2906, .2762), rough_linen=.271, hessian_380=.2738, metal_plate=.50)      # metres of one tile


def _get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'texture-fetch/1.0'}), timeout=60).read()


def fetch(names=SIZE):
    os.makedirs(DIR, exist_ok=True)
    for n in names:
        if all(os.path.exists(os.path.join(DIR, f'{n}_{k}.jpg')) for k in ('color', 'normal', 'rough')): continue
        files = json.loads(_get(f'https://api.polyhaven.com/files/{n}'))
        for key, kinds in dict(color=('Diffuse', 'diff'), normal=('nor_gl',), rough=('Rough', 'rough')).items():
            k = next(k for k in kinds if k in files); open(os.path.join(DIR, f'{n}_{key}.jpg'), 'wb').write(_get(files[k]['2k']['jpg']['url']))


class Scan:
    """a tile at real size: ask for its colour (light and dark around 1), its slope and its roughness at places given in metres"""
    def __init__(self, name):
        from scipy.ndimage import gaussian_filter
        import cv2; self.size = np.broadcast_to(np.array(SIZE[name], float), (2,)); p = lambda k: cv2.resize(read(os.path.join(DIR, f'{name}_{k}.jpg')), (2048, 2048), interpolation=cv2.INTER_AREA)
        c = linear(p('color')).mean(-1); wide = gaussian_filter(c, 160, mode='wrap'); self.tone = np.clip(c / np.maximum(wide, 1e-4), 0, 3).astype(np.float32)      # painted light removed
        self.hue = linear(p('color')); self.hue /= np.maximum(self.hue.mean((0, 1)), 1e-4); n = p('normal') * 2 - 1; self.slope = np.stack([-n[..., 0] / np.maximum(n[..., 2], .2), n[..., 1] / np.maximum(n[..., 2], .2)], -1).astype(np.float32)    # dh/du, dh/dv, v down
        r = p('rough')[..., 0]; self.rough = (r - r.mean()).astype(np.float32); self.tiles = [np.dstack([self.tone, self.slope, self.rough])]
        while self.tiles[-1].shape[0] > 128: t = self.tiles[-1]; self.tiles.append((t[::2, ::2] + t[1::2, ::2] + t[::2, 1::2] + t[1::2, 1::2]) / 4)

    def at(self, uv, texel, turn=0., scale=1.):
        """uv (..., 2) in metres, texel: size of one output pixel in metres, turn: degrees. Returns tone, dh/du, dh/dv, rough"""
        from scipy.ndimage import map_coordinates
        a = np.radians(turn); c, s = np.cos(a), np.sin(a); q = np.stack([uv[..., 0] * c + uv[..., 1] * s, -uv[..., 0] * s + uv[..., 1] * c], -1) / (self.size * scale)
        lod = int(np.clip(np.round(np.log2(max(texel, 1e-9) / (self.size[0] * scale / self.tiles[0].shape[0]))), 0, len(self.tiles) - 1)); t = self.tiles[lod]; H, W = t.shape[:2]
        xy = np.stack([(q[..., 1] % 1) * H - .5, (q[..., 0] % 1) * W - .5]); out = np.stack([map_coordinates(t[..., k], xy, order=1, mode='grid-wrap') for k in range(4)], -1)
        gu, gv = out[..., 1].copy(), out[..., 2].copy(); out[..., 1] = gu * c - gv * s; out[..., 2] = gu * s + gv * c; return out


if __name__ == '__main__': fetch(); print(sorted(os.listdir(DIR)))
