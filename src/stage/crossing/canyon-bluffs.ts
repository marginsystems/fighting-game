import type { BufferGeometry } from 'three'
import { Stone, tau, tile, type Random } from './canyon-stone.ts'

export type Bluff = [x: number, top: number, z: number, width: number, depth: number, base: number]
type Shelf = [rise: number, radius: number, exposure: number]
const { sin, cos } = Math

const shoulder: Shelf[] = [
  [0, 1.62, 0.52],
  [0.26, 1.29, 0.77],
  [0.39, 1.07, 0.95],
  [0.46, 1, 0.61],
  [0.57, 0.96, 0.69],
  [0.62, 0.94, 0.94],
  [0.625, 0.79, 0.84],
  [0.77, 0.78, 0.86],
  [0.83, 0.74, 0.61],
  [0.84, 0.76, 0.81],
  [0.86, 0.75, 1.1],
  [0.868, 0.66, 0.85],
  [0.943, 0.64, 0.92],
  [0.987, 0.62, 1.08],
  [0.997, 0.59, 1.1],
  [1, 0.4, 1.08],
  [1, 0.14, 1.12],
]

const scree: Shelf[] = [
  [0, 1.4, 0.54],
  [0.44, 1.22, 0.63],
  [0.65, 1.05, 0.79],
  [0.91, 0.81, 0.86],
  [1, 0.47, 1.09],
  [1, 0.13, 0.97],
]

function column(stone: Stone, random: Random, low: boolean, shape: Bluff, profile: Shelf[]) {
  const [x, top, z, width, depth, base] = shape
  const detail = z < -150 ? 24 : z < -75 ? 32 : 52
  const n = profile === scree ? (low ? 8 : 14) : low ? Math.floor(detail * 0.58) : detail
  const faults = Array.from({ length: n }, () => random() - 0.5)
  const phase = random() * tau
  const tilt = random() - 0.5
  const angle = (random() - 0.5) * 1.18
  const hardness = 5.4 + 8 * random()
  const basalSlope = 0.47 + 0.55 * random()
  const rise = top - base
  const colour = 0.16 + random() * 0.48
  const widthInTiles = Math.max(1, Math.round((3.13 * (width + depth)) / tile))
  for (const [t, scale, exposure] of profile) {
    const height = t + t * (1 - t) * tilt * 0.5
    const taper = 1 - (1 - basalSlope) * t * t
    const rib = sin(18 * t + phase)
    const lift = tilt * width * 0.18 * t
    for (let k = 0; k <= n; k++) {
      const a = k === n ? 0 : (tau * k) / n
      const f = faults[k % n]
      const split = Math.max(0, cos(7 * a + phase + t * 0.39)) ** 5
      const fault = sin(a * 3 + phase) > 0.32 ? 1 : 0
      const fracture = 0.09 * sin(3 * a + phase) + 0.13 * fault - 0.18 * split
      const erosion = 0.013 * rib * cos(4 * a + phase) + 0.026 * cos(5 * a + t * 5)
      const edge = (Math.abs(cos(a)) ** hardness + Math.abs(sin(a)) ** hardness) ** (-1 / hardness)
      const r = scale * taper * (1 + fracture + 0.1 * f + erosion) * edge
      const dx = width * cos(a) * r
      const dz = depth * sin(a) * r
      const px = x + dx * cos(angle) - dz * sin(angle) + lift
      const pz = z + dz * cos(angle) + dx * sin(angle)
      const slab = Math.min(1, scale * 2.6)
      const crag = 0.067 * f - 0.13 * split + 0.19 * fault + 0.036 * sin(3 * a + t)
      const py = base + rise * height + width * crag * slab + tilt * dx * 0.29
      const shadow = (0.85 - 0.48 * split + 0.16 * fault + 0.27 * f) * (1 + 0.07 * rib + 0.085 * sin(a * 4 + phase))
      stone.point(
        px,
        py,
        pz,
        shadow * exposure,
        colour + 0.28 * height,
        phase - (k / n) * widthInTiles,
        (py + (t > 0.986 ? (1 - scale) * depth * 0.75 : 0)) / tile + tilt,
      )
    }
    stone.ring(n, t === 0)
  }
  stone.point(x + width * 0.18 * tilt, top, z, 1.09, 0.76, phase, (top + 0.75 * depth) / tile + tilt)
  stone.cap(n)
}

export function bluffs(random: Random, low: boolean, shapes: Bluff[]): BufferGeometry {
  const stone = new Stone()
  for (const shape of shapes) {
    const [x, top, z, width, depth, base] = shape
    column(stone, random, low, shape, shoulder)
    if (z < -72 || width < 4) continue
    const count = low ? 3 : 8
    for (let i = 0; i < count; i++) {
      const dx = (random() - 0.5) * 2
      const size = 0.54 + random() * 0.31 * width
      const face = z + (0.68 + 0.45 * random() - 0.26 * Math.abs(dx)) * depth
      const y = base + (0.34 + 0.13 * random()) * (top - base) + size
      column(stone, random, low, [x + width * dx, y, face, size, size * 0.74, base], scree)
    }
  }
  return stone.geometry()
}
