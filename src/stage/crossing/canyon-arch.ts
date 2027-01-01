import type { BufferGeometry } from 'three'
import { MathUtils } from 'three'
import { Stone, bevel, tau, tile, type Random } from './canyon-stone.ts'

const { sin, cos } = Math
const { smoothstep } = MathUtils

function lintel(u: number) {
  const buttress = 2.76 * (1 - smoothstep(u, -0.59, -0.53)) + 1.4 * (1 - smoothstep(u, -0.78, -0.76))
  const step = 1.07 * (1 - smoothstep(u, -0.34, -0.32)) - 0.76 * smoothstep(u, 0.26, 0.29)
  const split = smoothstep(u, 0.55, 0.6) - smoothstep(u, 0.64, 0.66)
  const crown = 9.71 - 2.97 * u + buttress + step - 0.92 * split + 0.23 * cos(16 * u)
  const span = (u + 0.07) / (1 + u * 0.07)
  const opening = 7.82 - 1.7 * u - 5.4 * span ** 2 - 20.4 * span ** 6
  const underside = Math.min(crown - 1.24, opening + 0.16 * sin(14 * u) + 0.45 * step)
  const depth = 2.72 + 3.91 * u ** 4 + 0.41 * cos(8 * u) + 0.36 * step
  return { crown, underside, depth }
}

export function windArch(random: Random, low: boolean): BufferGeometry {
  const stone = new Stone()
  const sections = low ? 46 : 99
  const sides = low ? 16 : 30
  for (let i = 0; i <= sections; i++) {
    const u = (2 * i) / sections - 1
    const { crown, underside, depth } = lintel(u)
    const centre = (crown + underside) * 0.5
    const radius = (crown - underside) * 0.5
    const breakage = random() - 0.5
    const groove = 0.051 * cos(24 * u) + 0.16 * breakage
    const cut = Math.max(0, cos(31 * u + sin(9 * u))) ** 10
    let first = 0
    for (let j = 0; j <= sides; j++) {
      const angle = j === sides ? 0 : (tau * j) / sides
      const sample = random() - 0.5
      if (j === 0) first = sample
      const chip = j === sides ? first : sample
      const h = bevel(sin(angle), 0.42)
      const shelf = 0.027 * sin(13 * h + u) + (h > 0.26 ? 0.09 : -0.05)
      const y = centre + radius * h + 0.19 * chip + 0.31 * breakage - cut * (0.17 + 0.34 * h)
      const z = depth * bevel(cos(angle), 0.43) * (1 + shelf + groove - 0.17 * cut) + sin(3.2 * u)
      const sunlight = smoothstep(h, -0.92, 0.88)
      const value = (0.2 + 0.95 * sunlight) * (1 + groove * 2.3 - cut * 0.32 + 0.24 * chip)
      stone.point(20 * u, y, z, value, 0.12 + 0.55 * sunlight, (20 * u + 0.25 * z) / tile, (y + z * 0.36) / tile)
    }
    stone.ring(sides, i === 0)
  }
  return stone.geometry()
}
