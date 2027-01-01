import type { BufferGeometry } from 'three'
import { clamp, dice, lerp, smooth } from '../../math.ts'
import { AROUND, LEVELS, Stone, bed, cell, fbm, tau, tile, type Caster, type Random } from './canyon-stone.ts'
import type { Boulder } from './canyon-talus.ts'
import { SUN } from './sun.ts'

export type Bluff = [x: number, top: number, z: number, width: number, depth: number, base: number]
type Shelf = [rise: number, radius: number, exposure: number, tier: number]
const { sin, cos, abs, max, min, floor, PI } = Math

const full: Shelf[] = [
  [0, 1.62, 0.55, -1],
  [0.16, 1.42, 0.66, -1],
  [0.28, 1.27, 0.76, -1],
  [0.37, 1.14, 0.84, -1],
  [0.43, 1.05, 0.86, -1],
  [0.46, 1.0, 0.58, 0],
  [0.52, 0.975, 0.74, 0],
  [0.575, 0.955, 0.8, 0],
  [0.6, 0.975, 0.86, 0],
  [0.62, 0.965, 1.02, 0],
  [0.626, 0.93, 1.12, 0],
  [0.632, 0.82, 0.7, 1],
  [0.66, 0.8, 0.7, 1],
  [0.73, 0.785, 0.84, 1],
  [0.8, 0.765, 0.82, 1],
  [0.828, 0.75, 0.62, 1],
  [0.836, 0.785, 0.8, 1],
  [0.862, 0.775, 1.08, 1],
  [0.868, 0.745, 1.12, 1],
  [0.874, 0.665, 0.74, 2],
  [0.92, 0.65, 0.9, 2],
  [0.975, 0.63, 1.04, 2],
  [0.995, 0.6, 1.12, 2],
]
const sparse: Shelf[] = [
  [0, 1.62, 0.55, -1],
  [0.26, 1.29, 0.76, -1],
  [0.4, 1.08, 0.86, -1],
  [0.46, 1.0, 0.6, 0],
  [0.56, 0.96, 0.78, 0],
  [0.62, 0.96, 1.02, 0],
  [0.632, 0.82, 0.72, 1],
  [0.74, 0.785, 0.84, 1],
  [0.828, 0.75, 0.64, 1],
  [0.862, 0.775, 1.08, 1],
  [0.874, 0.665, 0.76, 2],
  [0.95, 0.64, 0.96, 2],
  [0.995, 0.6, 1.12, 2],
]

interface Rib {
  from: number
  to: number
  out: number[]
  drop: number
  lean: number
}

interface Column {
  shape: Bluff
  caster: Caster
  build(stone: Stone, rocks: Boulder[]): void
}

function girth(t: number) {
  for (let i = 1; i < sparse.length; i++)
    if (t <= sparse[i][0]) {
      const [t0, r0] = sparse[i - 1],
        [t1, r1] = sparse[i]
      return lerp(r0, r1, (t - t0) / (t1 - t0))
    }
  return 0.6
}

function boulder(stone: Stone, b: Boulder, [x, y, z]: number[], size: number, turn: number, tone: number) {
  const first = stone.count
  const c = cos(turn),
    s = sin(turn)
  for (let i = 0; i < b.points.length; i += 3) {
    const px = b.points[i] * size,
      py = b.points[i + 1] * size * 1.25,
      pz = b.points[i + 2] * size
    const wx = x + px * c - pz * s,
      wz = z + pz * c + px * s
    const up = clamp(b.points[i + 1] / b.height)
    stone.point(wx, y + py - size * b.height * 0.35, wz, 0.55 + 0.55 * up, tone, wx / tile, (y + py) / tile)
  }
  for (let i = 0; i < b.faces.length; i += 3)
    stone.face(first + b.faces[i], first + b.faces[i + 1], first + b.faces[i + 2])
}

export function column(random: Random, low: boolean, shape: Bluff): Column {
  const [x, top, z, w0, d0, base] = shape
  const detail = z < -150 ? 24 : z < -75 ? 32 : 52
  const before = low ? floor(detail * 0.58) : detail
  for (let i = 0; i < before; i++) random()
  const phase = random() * tau
  const tilt = random() - 0.5
  const turn = random() - 0.5
  const hardness = 3 + 4 * random()
  const basalSlope = 0.47 + 0.55 * random()
  const colour = 0.16 + random() * 0.48
  const stony = z >= -72 && w0 >= 4
  if (stony) for (let i = 0; i < (low ? 3 * 18 : 8 * 24); i++) random()

  const own = dice(floor(phase * 1e5) + 7)
  const rise = max(top - base, 1)
  const slim = max(w0, d0) < 3.2
  const width = slim ? max(w0 * 1.15, 2.0) : w0,
    depth = slim ? max(d0 * 1.1, 2.2) : d0
  const near = z >= -75
  const n = low ? floor(detail * 0.58) : slim ? min(detail, 28) : detail + (near ? 8 : 0)
  const scale = min(width, depth)
  const buttress = near && x < -15 && x > -35
  const angle = buttress ? 0.45 : (turn < -0.05 ? -1 : 1) * (0.3 + 0.9 * abs(turn)) * (slim ? 0.6 : 1)
  const ca = cos(angle),
    sa = sin(angle)
  const seed = phase * 7

  const count = slim ? 3 : clamp(Math.round((width + depth) * 0.42), 5, 11)
  const ribs: Rib[] = []
  const weights = Array.from({ length: count }, () => 0.45 + 1.3 * own())
  const total = weights.reduce((s, w) => s + w, 0)
  let edge = own() * tau
  const fall = own() * tau
  for (let i = 0; i < count; i++) {
    const span = (weights[i] / total) * tau
    const mid = edge + span / 2
    const slope = 0.5 + 0.5 * cos(mid - fall)
    ribs.push({
      from: edge,
      to: edge + span,
      out: [0, 1, 2].map((k) => (own() - 0.5) * (slim ? 0.14 : 0.17 + 0.06 * k) - 0.07 * k * slope),
      drop: clamp(slope * 0.75 + (own() - 0.35) * 0.7),
      lean: own() - 0.5,
    })
    edge += span
  }
  const start = ribs[0].from
  const ribAt = (a: number) => {
    const u = start + ((((a - start) % tau) + tau) % tau)
    for (const r of ribs) if (u < r.to) return { r, u }
    return { r: ribs[count - 1], u }
  }
  const joint = slim ? 0.2 : clamp(1.3 / scale, 0.06, 0.16)

  const section = (a: number, t: number, tier: number) => {
    const c = cos(a),
      s = sin(a)
    const squareness = (abs(c) ** hardness + abs(s) ** hardness) ** (-1 / hardness)
    const swell = 1 + 0.1 * sin(3 * a + phase) + 0.08 * sin(2 * a - phase * 2) + 0.05 * sin(5 * a + phase * 3 + t * 4)
    const { r: rib, u } = ribAt(a + 0.06 * sin(t * 7 + phase))
    const gap = min(u - rib.from, rib.to - u)
    const split = (1 - smooth(0, joint, gap)) * (0.55 + 0.45 * sin(t * 9 + rib.from * 5))
    const across = (u - rib.from) / (rib.to - rib.from) - 0.5
    const k = max(tier, 0)
    const taper = 1 - (1 - (slim ? max(basalSlope, 0.8) : basalSlope)) * t * t
    const body = squareness * swell * taper
    const gully = fbm(c * 2.6 + seed, t * 2, s * 2.6, 2)
    const cliff = 1 + rib.out[k] + rib.lean * across * 0.12 - (slim ? 0.08 : 0.13) * split
    const scree = 1 + 0.16 * gully + rib.out[0] * 0.4
    const w = smooth(0.3, 0.46, t)
    return {
      r: lerp(lerp(1, squareness, 0.4) * swell * taper * scree, body * cliff, w),
      shade: lerp(0.95 + 0.5 * gully, (1 + rib.out[k] * 1.6) * (1 - 0.42 * split), w),
      rib,
      split,
    }
  }

  const crown = min(scale, 8) * (slim ? 0.7 : 0.45)
  const place = (a: number, r: number, t: number, drop: number): [number, number, number] => {
    const dx = width * cos(a) * r,
      dz = depth * sin(a) * r
    const height = t + t * (1 - t) * tilt * 0.5
    const lift = -crown * drop * smooth(0.55, 1, t) + tilt * dx * 0.22
    return [x + dx * ca - dz * sa + tilt * width * 0.18 * t, base + rise * height + lift, z + dz * ca + dx * sa]
  }

  const field = new Float32Array(AROUND * LEVELS)
  let reach = 0
  for (let l = 0; l < LEVELS; l++) {
    const t = (l + 0.5) / LEVELS
    const tier = t < 0.46 ? -1 : t < 0.63 ? 0 : t < 0.87 ? 1 : 2
    for (let k = 0; k < AROUND; k++) {
      const a = (k / AROUND) * tau - angle
      const sec = section(a, t, tier)
      const r = girth(t) * sec.r * 0.97
      const d = Math.hypot(width * cos(a) * r, depth * sin(a) * r)
      field[l * AROUND + k] = d
      reach = max(reach, d)
    }
  }
  const caster: Caster = { x: x + tilt * width * 0.12, z, base, top: top - crown * 0.4, reach, field }

  return {
    shape,
    caster,
    build(stone, rocks) {
      const profile = near && !low ? full : sparse
      const around = max(1, Math.round((3.13 * (width + depth)) / tile))
      const rings: { a: number; drop: number; r: number }[] = []
      profile.forEach(([t, radius, exposure, tier], i) => {
        for (let k = 0; k <= n; k++) {
          const a = ((k % n) / n) * tau
          const sec = section(a, t, tier)
          const drop = sec.rib.drop + 0.2 * sec.split + 0.25 * fbm(cos(a) * 2 + seed, 3.3, sin(a) * 2, 2)
          const y0 = base + rise * t
          const layer = floor(bed(y0))
          const block = tier < 0 ? 0 : (cell(layer + sec.rib.from * 3.1, seed) - 0.5) * 0.07
          const rough = tier < 0 ? 0 : fbm(cos(a) * scale * 0.25 + seed, y0 * 0.3, sin(a) * scale * 0.25, 2)
          const r = radius * sec.r * (1 + block + 0.07 * rough)
          const [px, py, pz] = place(a, r, t, drop)
          const value = exposure * clamp(sec.shade, 0.4, 1.25) * (1 + 0.25 * rough)
          stone.point(px, py, pz, value, colour + 0.28 * t, phase - (k / n) * around, py / tile)
          if (i === profile.length - 1 && k < n) rings.push({ a, drop, r })
        }
        stone.ring(n, i === 0)
      })
      const mean = rings.reduce((s, q) => s + q.drop, 0) / n
      for (const f of near && !low ? [0.8, 0.5] : [0.6]) {
        for (let k = 0; k <= n; k++) {
          const q = rings[k % n]
          const [px, py, pz] = place(q.a, q.r * f, 1, lerp(mean, q.drop, f))
          stone.point(px, py + 0.04 * min(scale, 8) * (1 - f), pz, 1.1, colour + 0.3, px / tile, pz / tile)
        }
        stone.ring(n, false)
      }
      const [cx, cy, cz] = place(0, 0, 1, mean)
      stone.point(cx, cy + 0.05 * min(scale, 8), cz, 1.1, colour + 0.3, cx / tile, cz / tile)
      stone.cap(n)
      if (!stony || z < -60 || !rocks.length || rise < 5) return
      const many = low ? 3 : rise < 10 ? 4 : 6
      for (let i = 0; i < many; i++) {
        const t = 0.46 - 0.14 * own() ** 1.4
        const a = PI / 2 - angle + (own() - 0.5) * 2.6
        const sec = section(a, t, -1)
        const size = (1.5 + 3.2 * own() ** 2) * clamp(width / 8, 0.7, 1.4)
        const r = girth(t) * sec.r
        const spot = place(a, r, t, sec.rib.drop)
        boulder(stone, rocks[floor(own() * rocks.length)], spot, size, own() * tau, colour + 0.2 * own())
      }
    },
  }
}

export function bluffs(columns: Column[], rocks: Boulder[] = [], around: Column[] = columns): BufferGeometry {
  const stone = new Stone()
  for (const c of columns) c.build(stone, rocks)
  stone.shade(
    around.map((c) => c.caster),
    SUN,
  )
  return stone.geometry()
}
