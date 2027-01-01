import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'

export type Random = () => number
export const tau = 2 * Math.PI
export const tile = 18.3
export const bevel = (n: number, power: number): number => Math.sign(n) * Math.abs(n) ** power

const perlin = new ImprovedNoise()
export function fbm(x: number, y: number, z: number, octaves = 3): number {
  let sum = 0,
    amp = 1,
    norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * perlin.noise(x, y, z)
    norm += amp
    amp *= 0.5
    x = x * 2.03 + 17.1
    y = y * 2.03 + 5.3
    z = z * 2.03 + 9.7
  }
  return sum / norm
}
export const grain = (x: number, y: number, z: number): number => perlin.noise(x, y, z)

export function cell(n: number, seed: number): number {
  const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453
  return s - Math.floor(s)
}

export const bed = (y: number): number => y / 5.3 + 0.35 * Math.sin(y * 0.21)

export const AROUND = 32
export const LEVELS = 14

export interface Caster {
  x: number
  z: number
  base: number
  top: number
  reach: number
  field: Float32Array
}

function inside(c: Caster, x: number, y: number, z: number): number {
  if (y >= c.top || y < c.base) return -1
  const dx = x - c.x,
    dz = z - c.z
  if (dx > c.reach || dx < -c.reach || dz > c.reach || dz < -c.reach) return -1
  const a = (Math.atan2(dz, dx) / tau + 1) * AROUND
  const k = Math.floor(a),
    f = a - k
  const l = Math.max(0, Math.min(LEVELS - 1.001, ((y - c.base) / (c.top - c.base)) * LEVELS - 0.5))
  const row = Math.floor(l),
    g = l - row
  const i = k % AROUND,
    j = (k + 1) % AROUND
  const p = row * AROUND,
    q = p + AROUND
  const lo = c.field[p + i] + (c.field[p + j] - c.field[p + i]) * f
  const hi = c.field[q + i] + (c.field[q + j] - c.field[q + i]) * f
  return lo + (hi - lo) * g - Math.hypot(dx, dz)
}

export class Stone {
  private readonly vertices: number[] = []
  private readonly colour: number[] = []
  private readonly uv: number[] = []
  private readonly triangles: number[] = []
  private readonly seams: number[] = []
  private lit: Float32Array | null = null

  get count(): number {
    return this.vertices.length / 3
  }

  point(x: number, y: number, z: number, value: number, ochre: number, u: number, v: number): void {
    this.vertices.push(x, y, z)
    this.colour.push(value * 1.16, value * (0.76 + 0.28 * ochre), value * (0.66 + 0.38 * ochre))
    this.uv.push(u, v)
  }

  face(a: number, b: number, c: number): void {
    this.triangles.push(a, b, c)
  }

  ring(sides: number, start: boolean): void {
    const end = this.vertices.length / 3 - 1
    this.seams.push(end - sides, end)
    if (start) return
    for (let i = end - sides; i < end; i++) {
      const previous = i - sides - 1
      this.triangles.push(previous, i, i + 1, previous, i + 1, previous + 1)
    }
  }

  cap(sides: number): void {
    const centre = this.vertices.length / 3 - 1
    for (let i = centre - sides - 1; i < centre - 1; i++) this.triangles.push(i, centre, i + 1)
  }

  shade(casters: Caster[], sun: readonly [number, number, number]): void {
    const lit = new Float32Array(this.count).fill(1)
    const v = this.vertices
    const flat = sun[0] * sun[0] + sun[2] * sun[2]
    const pace = Math.sqrt(flat)
    for (let i = 0; i < lit.length; i++) {
      const x = v[i * 3],
        y = v[i * 3 + 1],
        z = v[i * 3 + 2]
      let seen = 1
      for (const c of casters) {
        if (c.top <= y) continue
        const ox = c.x - x,
          oz = c.z - z
        const mid = (ox * sun[0] + oz * sun[2]) / flat
        const half = c.reach / pace
        const from = Math.max(0.6, mid - half),
          to = Math.min((c.top - y) / sun[1], mid + half)
        if (to <= from || Math.hypot(ox - sun[0] * mid, oz - sun[2] * mid) > c.reach) continue
        const step = Math.max(0.6, c.reach / 7)
        for (let t = from; t < to && seen > 0.02; t += step) {
          const depth = inside(c, x + sun[0] * t, y + sun[1] * t, z + sun[2] * t)
          if (depth > 0.2) seen = Math.min(seen, Math.max(0, 1 - (depth - 0.2) / (0.6 + t * 0.06)))
        }
      }
      lit[i] = seen
    }
    this.lit = lit
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setIndex(this.triangles)
    geometry.setAttribute('position', new Float32BufferAttribute(this.vertices, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colour, 3))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    geometry.setAttribute('sunlit', new Float32BufferAttribute(this.lit ?? new Float32Array(this.count).fill(1), 1))
    geometry.computeVertexNormals()
    const normal = geometry.getAttribute('normal')
    const a = new Vector3()
    const b = new Vector3()
    for (let i = 0; i < this.seams.length; i += 2) {
      const first = this.seams[i]
      const last = this.seams[i + 1]
      a.fromBufferAttribute(normal, first).add(b.fromBufferAttribute(normal, last)).normalize()
      normal.setXYZ(first, a.x, a.y, a.z)
      normal.setXYZ(last, a.x, a.y, a.z)
    }
    return geometry
  }
}
