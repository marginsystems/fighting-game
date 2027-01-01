import type { BufferGeometry } from 'three'
import { MathUtils } from 'three'
import { Stone, bed, bevel, cell, fbm, grain, tau, tile, type Caster, type Random } from './canyon-stone.ts'
import { SUN } from './sun.ts'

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

export function windArch(random: Random, low: boolean, around: Caster[] = [], dx = 0, dz = 0): BufferGeometry {
  const stone = new Stone()
  const sections = low ? 46 : 99
  const sides = low ? 16 : 30
  const seed = random() * 10
  for (let i = 1; i < (sections + 1) * (sides + 2); i++) random()
  for (let i = 0; i <= sections; i++) {
    const u = (2 * i) / sections - 1
    const { crown, underside, depth } = lintel(u)
    const centre = (crown + underside) * 0.5
    const radius = (crown - underside) * 0.5
    const x = 20 * u
    const along = (x + 3 * grain(x * 0.1, seed, 0)) / 3.1
    const joint = Math.floor(along)
    const shift = cell(joint, 1.7) - 0.5
    const seam = along - joint
    const crack = 1 - smoothstep(Math.min(seam, 1 - seam), 0, 0.1)
    const swell = fbm(x * 0.12, seed, 1.3, 3)
    for (let j = 0; j <= sides; j++) {
      const angle = j === sides ? 0 : (tau * j) / sides
      const h = bevel(sin(angle), 0.42)
      const w = bevel(cos(angle), 0.45)
      const side = Math.abs(w)
      let y = centre + radius * h + 0.45 * swell * (0.4 + 0.6 * Math.abs(h)) + 0.4 * shift * h
      const b = bed(y * 1.7)
      const layer = Math.floor(b),
        f = b - layer
      const ledge = (cell(layer, 8.2) - 0.5) * 0.24 + 0.07 * (1 - f) + (h > 0.26 ? 0.07 : -0.05)
      const chip = fbm(x * 0.45, y * 0.45, w * 2 + seed, 2)
      y -= crack * 0.3 * Math.max(h, 0)
      const z = depth * w * (1 + (ledge + 0.06 * shift) * side + 0.12 * chip - 0.08 * crack) + sin(3.2 * u)
      const open = smoothstep(h, -0.95, 0.85)
      const value = (0.3 + 0.85 * open) * (1 + ledge * side - 0.25 * crack + 0.25 * chip)
      stone.point(x + dx, y, z + dz, value, 0.15 + 0.5 * open, (x + 0.25 * z) / tile, (y + z * 0.36) / tile)
    }
    stone.ring(sides, i === 0)
  }
  stone.shade(around, SUN)
  return stone.geometry()
}
