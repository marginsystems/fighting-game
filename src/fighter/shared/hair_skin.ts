import type { Vec3 } from '../../math.ts'
import type { BodyPart } from './load.ts'
import type { Eye, Lids } from './face.ts'
import { indices } from './load.ts'
import { clamp, lerp, cross, sub, unit, len } from '../../math.ts'

type SkinPart = Pick<BodyPart, 'geometry' | 'kind'> & Partial<Pick<BodyPart, 'twin'>>

export interface SkinOf<T extends SkinPart = BodyPart> {
  P: Vec3[]
  N: Vec3[]
  T: number[][]
  from: [part: T, point: number][]
  name: number[]
  net: Net
}

export class Net {
  declare c: number
  declare mark: number
  declare lo: number[]
  declare dim: number[]
  declare start: Int32Array
  declare E: Float64Array
  declare items: Int32Array
  declare readonly N: Vec3[]
  declare readonly seen: Uint32Array
  constructor(P: Vec3[], T: number[][], cell = 0.01) {
    this.c = cell
    this.seen = new Uint32Array(T.length)
    this.mark = 0
    const n = T.length,
      lo = [9, 9, 9],
      hi = [-9, -9, -9]
    for (const t of T)
      for (const i of t)
        for (let c = 0; c < 3; c++) {
          lo[c] = Math.min(lo[c], P[i][c])
          hi[c] = Math.max(hi[c], P[i][c])
        }
    this.lo = lo
    const D = (this.dim = [0, 1, 2].map((c) => Math.max(1, Math.floor((hi[c] - lo[c]) / cell) + 1))),
      many = D[0] * D[1] * D[2],
      box = new Int32Array(n * 6),
      count = (this.start = new Int32Array(many + 1)),
      E = (this.E = new Float64Array(n * 9))
    this.N = T.map((t, i): Vec3 => {
      const [A, B, C] = t.map((j) => P[j])
      E.set([A[0], A[1], A[2], B[0] - A[0], B[1] - A[1], B[2] - A[2], C[0] - A[0], C[1] - A[1], C[2] - A[2]], i * 9)
      for (let c = 0; c < 3; c++) {
        box[i * 6 + c] = Math.floor((Math.min(A[c], B[c], C[c]) - lo[c]) / cell)
        box[i * 6 + 3 + c] = Math.min(D[c] - 1, Math.floor((Math.max(A[c], B[c], C[c]) - lo[c]) / cell))
      }
      const q = cross(sub(B, A), sub(C, A))
      return len(q) > 1e-12 ? unit(q) : [0, 0, 0]
    })
    const each = (i: number, tell: (a0: number) => void) => {
      for (let x = box[i * 6]; x <= box[i * 6 + 3]; x++)
        for (let y = box[i * 6 + 1]; y <= box[i * 6 + 4]; y++)
          for (let z = box[i * 6 + 2]; z <= box[i * 6 + 5]; z++) tell((x * D[1] + y) * D[2] + z)
    }
    for (let i = 0; i < n; i++)
      each(i, (k) => {
        count[k + 1]++
      })
    for (let k = 0; k < many; k++) count[k + 1] += count[k]
    const fill = count.slice()
    this.items = new Int32Array(count[many])
    for (let i = 0; i < n; i++)
      each(i, (k) => {
        this.items[fill[k]++] = i
      })
  }
  meet(o: number[], d: number[], far: number, tell: (f: number, i: number, u: number, v: number) => void): void {
    const { c, lo, dim: D, start, items, E, seen } = this,
      m = ++this.mark,
      n = Math.ceil(far / (c * 0.5)),
      [ox, oy, oz] = o,
      [dx, dy, dz] = d
    let last = -1
    for (let s = 0; s <= n; s++) {
      const w = Math.min(s * c * 0.5, far),
        x = Math.floor((ox + dx * w - lo[0]) / c),
        y = Math.floor((oy + dy * w - lo[1]) / c),
        z = Math.floor((oz + dz * w - lo[2]) / c)
      if (x < 0 || y < 0 || z < 0 || x >= D[0] || y >= D[1] || z >= D[2]) continue
      const k = (x * D[1] + y) * D[2] + z
      if (k === last) continue
      last = k
      for (let j = start[k]; j < start[k + 1]; j++) {
        const i = items[j]
        if (seen[i] === m) continue
        seen[i] = m
        const e = i * 9,
          e1x = E[e + 3],
          e1y = E[e + 4],
          e1z = E[e + 5],
          e2x = E[e + 6],
          e2y = E[e + 7],
          e2z = E[e + 8],
          px = dy * e2z - dz * e2y,
          py = dz * e2x - dx * e2z,
          pz = dx * e2y - dy * e2x,
          det = e1x * px + e1y * py + e1z * pz
        if (det < 1e-14 && det > -1e-14) continue
        const sx = ox - E[e],
          sy = oy - E[e + 1],
          sz = oz - E[e + 2],
          u = (sx * px + sy * py + sz * pz) / det
        if (u < 0 || u > 1) continue
        const qx = sy * e1z - sz * e1y,
          qy = sz * e1x - sx * e1z,
          qz = sx * e1y - sy * e1x,
          v = (dx * qx + dy * qy + dz * qz) / det
        if (v < 0 || u + v > 1) continue
        const f = (e2x * qx + e2y * qy + e2z * qz) / det
        if (f >= 0 && f <= far) tell(f, i, u, v)
      }
    }
  }
  first(o: number[], d: number[], far: number, near = 0): number {
    let best = far + 1
    this.meet(o, d, far, (f: number) => {
      if (f < best && f >= near) best = f
    })
    return best <= far ? best : -1
  }
}

export function skinOf<Part extends SkinPart>(parts: Part[], lo: number[], hi: number[]): SkinOf<Part> {
  const P: Vec3[] = [],
    N: Vec3[] = [],
    from: SkinOf<Part>['from'] = [],
    T: number[][] = []
  for (const part of parts) {
    if (part.kind !== 'skin') continue
    const g = part.geometry,
      p = g.attributes.position.array,
      n = g.attributes.normal.array,
      ix = indices(g),
      own = new Map<number, number>(),
      inside = (i: number) =>
        p[i * 3] > lo[0] &&
        p[i * 3] < hi[0] &&
        p[i * 3 + 1] > lo[1] &&
        p[i * 3 + 1] < hi[1] &&
        p[i * 3 + 2] > lo[2] &&
        p[i * 3 + 2] < hi[2]
    const across = (a: number, b: number, c: number) =>
      [0, 1, 2].every(
        (k) =>
          Math.max(p[a * 3 + k], p[b * 3 + k], p[c * 3 + k]) > lo[k] &&
          Math.min(p[a * 3 + k], p[b * 3 + k], p[c * 3 + k]) < hi[k],
      )
    const at = (i: number) => {
      let j = own.get(i)
      if (j === undefined) {
        j = P.length
        own.set(i, j)
        P.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]])
        N.push([n[i * 3], n[i * 3 + 1], n[i * 3 + 2]])
        from.push([part, i])
      }
      return j
    }
    for (let t = 0; t < ix.length; t += 3)
      if (inside(ix[t]) || inside(ix[t + 1]) || inside(ix[t + 2]) || across(ix[t], ix[t + 1], ix[t + 2]))
        T.push([at(ix[t]), at(ix[t + 1]), at(ix[t + 2])])
  }
  const all: Part[] = [],
    name = from.map(([q, i]) => {
      let k = all.indexOf(q)
      if (k < 0) k = all.push(q) - 1
      return (q.twin ? q.twin.id[i] : i) + 1048576 * k
    }),
    sum = new Map<number, Vec3>()
  name.forEach((k, j) => {
    const o = sum.get(k)
    if (o) for (let c = 0; c < 3; c++) o[c] += N[j][c]
    else sum.set(k, [...N[j]])
  })
  name.forEach((k, j) => {
    const o = sum.get(k)
    if (o && len(o) > 1e-3) N[j] = unit(o)
  })
  return { P, N, from, name, T, net: new Net(P, T) }
}

export const LIDS = 24
const WIDE = 1.45
export function lidsOf(skin: SkinOf<SkinPart>, eye: Eye): Lids | null {
  const s = Math.sign(eye.mid[2]) || 1,
    way = (a: number, h: number): Vec3 => [Math.cos(h) * Math.cos(a), Math.sin(h), Math.cos(h) * Math.sin(a) * s],
    shut = (a: number, h: number) => skin.net.first(eye.mid, way(a, h), eye.r * 1.75, eye.r * 0.97) > 0,
    out: ([number, number] | null)[] = Array.from({ length: LIDS }, () => null)
  const at = (i: number) => ((i / (LIDS - 1)) * 2 - 1) * WIDE,
    column = (i: number, was: number[] | null): [number, number] | null => {
      const a = at(i),
        mid = was ? (was[0] + was[1]) / 2 : 0
      let from: number | null = null
      for (const h of [0, 0.07, -0.07, 0.14, -0.14, 0.22, -0.22, 0.32, -0.32]) {
        const x = mid + h
        if ((!was || (x > was[0] && x < was[1])) && !shut(a, x)) {
          from = x
          break
        }
      }
      if (from === null) return null
      const edge = (dir: number) => {
          let h = from
          for (let k = 0; k < 30; k++) {
            h += dir * 0.035
            if (shut(a, h)) {
              let lo = h - dir * 0.035,
                hi = h
              for (let j = 0; j < 5; j++) {
                const m = (lo + hi) / 2
                if (shut(a, m)) hi = m
                else lo = m
              }
              return hi
            }
          }
          return null
        },
        lo = edge(-1),
        hi = edge(1)
      return lo === null || hi === null || hi - lo < 0.05 ? null : [lo, hi]
    }
  const c = Math.floor(LIDS / 2)
  out[c] = column(c, null)
  for (const dir of [1, -1])
    for (let i = c + dir; i >= 0 && i < LIDS && out[i - dir]; i += dir) out[i] = column(i, out[i - dir])
  const open = out.map((x, i) => (x ? i : -1)).filter((i) => i >= 0)
  if (open.length < 5) return null
  const first = open[0],
    last = open[open.length - 1],
    end = (i: number) => {
      const x = out[i]
      if (!x) throw new Error('Missing eyelid edge')
      return (x[0] + x[1]) / 2
    }
  return {
    edges: out.map((x, i) => {
      if (x) return x
      const y = end(i > last ? last : first)
      return [y, y]
    }),
    from: ((first / (LIDS - 1)) * 2 - 1) * WIDE,
    to: ((last / (LIDS - 1)) * 2 - 1) * WIDE,
    way,
  }
}
export const lidAt = (lids: Lids, a: number): [number, number] => {
  const x = clamp(((a / WIDE + 1) / 2) * (LIDS - 1), 0, LIDS - 1.001),
    i = Math.floor(x),
    f = x - i
  return [lerp(lids.edges[i][0], lids.edges[i + 1][0], f), lerp(lids.edges[i][1], lids.edges[i + 1][1], f)]
}
