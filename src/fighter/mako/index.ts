// @ts-nocheck
import type { ModelOptions } from '../create.ts'
import { skeleton } from './skeleton.ts'
import { createFighter } from '../create.ts'

const hair = (top, beard, brow) => ({
  hair: { colour: top, rough: 0.2 },
  hair_beard: { colour: beard, rough: 0.2 },
  hair_brow: { colour: brow, rough: 0.2 },
  hair_lash: { colour: 0x1c1410 },
})
const scalp = { length: 0.0115, lift: 1.25, soft: 0.017, fade: [0.045, 0.125, 0.22], density: 84, coat: 0.86 }
const LOOK = {
  high: { eyes: { iris: 0x5f7887, iris2: 0x5a5843, white: 0x968c84 }, ...hair(0x4a3425, 0x42301f, 0x503a2a), scalp },
  low: { eyes: { iris: 0x3c4a54, iris2: 0x33322a, white: 0x6e665f }, ...hair(0x75563f, 0x6b4e39, 0x75563f) },
}

export async function createMako({ renderer, quality }: ModelOptions = {}) {
  const fighter = await createFighter({
    who: 'mako',
    url: 'fighters/mako/mako.glb',
    skeleton,
    renderer,
    quality,
    look: LOOK[quality === 'low' ? 'low' : 'high'],
  })
  await shrink(fighter.parts, quality === 'low')
  heal(fighter.parts.filter((p) => p.kind === 'skin'))
  const aim = fighter.aim
  fighter.aim = function () {
    const [side, up] = aim.call(this)
    return [Math.max(-0.3, Math.min(0.3, side)), Math.max(up, -0.07)]
  }
  const links = fighter.parts.filter((p) => /chain/.test(p.name)).map((p) => p.geometry),
    worn = [...fighter.meshes, ...fighter.shade.children].filter((m) => links.includes(m.geometry)),
    reset = fighter.reset
  fighter.chain = (on) => {
    for (const m of worn) m.visible = on
  }
  fighter.reset = function (...how) {
    this.chain(true)
    return reset.apply(this, how)
  }
  return fighter
}

const PIT = [
  [-0.033, 1.563, 0.239],
  [-0.076, 1.502, 0.24],
  [-0.17, 1.524, 0.234],
]
function heal(parts) {
  const at = new Map()
  for (const {
    geometry: {
      attributes: { position: p, flesh },
    },
  } of parts)
    for (let i = 0; i < p.count; i++) {
      const near = Math.min(
        ...PIT.map(([x, y, z]) => Math.hypot(p.getX(i) - x, p.getY(i) - y, Math.abs(p.getZ(i)) - z)),
      )
      if (near < 0.09) {
        flesh.setX(i, Math.min(flesh.getX(i), 8 + 300 * Math.max(0, near / 0.045 - 1)))
        flesh.needsUpdate = true
      }
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 2e4)).join()
      if (!at.has(key)) at.set(key, [])
      at.get(key).push([flesh, i])
    }
  for (const all of at.values())
    if (new Set(all.map(([flesh]) => flesh)).size > 1) {
      const mean = all.reduce((sum, [flesh, i]) => sum + flesh.getX(i), 0) / all.length
      for (const [flesh, i] of all) {
        flesh.setX(i, mean)
        flesh.needsUpdate = true
      }
    }
}

async function shrink(parts, low) {
  const done = new Set(),
    work = []
  for (const { name, kind, map, normalMap, orm, mask } of parts)
    for (const t of [map, normalMap, orm, mask]) {
      if (!t?.image?.width || done.has(t)) continue
      done.add(t)
      let most =
        kind === 'eyes'
          ? 64
          : /buckle|plate|strap/.test(name) || kind === 'teeth' || (kind === 'hair' && t !== map)
            ? 512
            : 4096
      if (low) most = Math.min(most, kind === 'skin' ? 2048 : 1024)
      const { image } = t,
        k = most / image.width
      if (k >= 1) continue
      work.push(
        createImageBitmap(image, {
          resizeWidth: most,
          resizeHeight: Math.round(image.height * k),
          resizeQuality: 'high',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
        }).then((small) => {
          t.dispose()
          t.image = small
          t.needsUpdate = true
          image.close?.()
        }),
      )
    }
  await Promise.all(work)
}
