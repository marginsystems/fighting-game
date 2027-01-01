import type { BufferAttribute, InterleavedBufferAttribute } from 'three'
import { isMesh } from '../../geometry.ts'
import { shrink } from '../shared/images.ts'
import type { BodyPart } from '../shared/load.ts'
import { clamp } from '../../math.ts'
import type { ModelOptions, Fighter } from '../create.ts'
import { skeleton } from './skeleton.ts'
import { createFighter } from '../create.ts'

const hair = (top: number, beard: number, brow: number) => ({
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

export async function createMako({ renderer, quality }: ModelOptions): Promise<Fighter> {
  const fighter = await createFighter({
    who: 'mako',
    url: 'fighters/mako/mako.glb',
    skeleton,
    renderer,
    quality,
    look: LOOK[quality === 'low' ? 'low' : 'high'],
  })
  await shrink(fighter.parts, ({ name, kind, map }, _channel, t) => {
    const most =
      kind === 'eyes'
        ? 64
        : /buckle|plate|strap/.test(name) || kind === 'teeth' || (kind === 'hair' && t !== map)
          ? 512
          : 4096
    return quality === 'low' ? Math.min(most, kind === 'skin' ? 2048 : 1024) : most
  })
  heal(fighter.parts.filter((p) => p.kind === 'skin'))
  const aim = fighter.aim.bind(fighter)
  fighter.aim = function () {
    const [side, up] = aim()
    return [clamp(side, -0.3, 0.3), Math.max(up, -0.07)]
  }
  const links = fighter.parts.filter((p) => /chain/.test(p.name)).map((p) => p.geometry),
    worn = [...fighter.meshes, ...fighter.shade.children].filter((m) => isMesh(m) && links.includes(m.geometry)),
    reset = fighter.reset.bind(fighter)
  fighter.chain = (on) => {
    for (const m of worn) m.visible = on
  }
  fighter.reset = function (...how) {
    this.chain?.(true)
    return reset(...how)
  }
  return fighter
}

const PIT = [
  [-0.033, 1.563, 0.239],
  [-0.076, 1.502, 0.24],
  [-0.17, 1.524, 0.234],
]
function heal(parts: BodyPart[]) {
  const at = new Map<string, [BufferAttribute | InterleavedBufferAttribute, number][]>()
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
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map((x: number) => Math.round(x * 2e4)).join()
      const points = at.get(key)
      if (points) points.push([flesh, i])
      else at.set(key, [[flesh, i]])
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
