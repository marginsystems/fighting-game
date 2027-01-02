import { BufferAttribute, Triangle, Vector3 } from 'three'
import { MeshoptSimplifier } from 'meshoptimizer/meshopt_simplifier.module.js'

export interface Chart {
  at: Float32Array
  slack: number
}
export interface Solid {
  index: Uint32Array
  places: Float32Array
  ways: Float32Array
  looks?: Float32Array
  wide?: number
  charts?: readonly Chart[]
}

interface Extra {
  place: number
  donor: number
  charts: number[]
}
interface Thinned {
  index: Uint32Array
  extra: Extra[]
}

interface Limits {
  off: number
  look: number
  loose?: boolean
  from?: (x: number, y: number, z: number) => readonly [number, number, number]
  rounds?: number
}

const GRAIN = 1e-4
const CAMERA = 7
const NEAREST = 3
const STRETCH = 0.12
const TURNED = 1.5
const FLAT = 0.55
const SLIM = 0.0016
const REACH = 0.01

export const NEAR = 0.0006
export const FAR = 0.004
export const eye = (x: number, y: number, z: number): [number, number, number] => {
  const deep = Math.max(NEAREST, CAMERA - z)
  return [x / deep, y / deep, Math.log(deep) * 0.6]
}

function welded(places: Float32Array) {
  const many = places.length / 3
  const room = 2 ** Math.ceil(Math.log2(many * 2 + 2))
  const table = new Int32Array(room).fill(-1)
  const at = Int32Array.from(places, (v) => Math.round(v / GRAIN))
  const own = new Uint32Array(many)
  const shared: number[][] = []
  for (let i = 0; i < many; i++) {
    const [x, y, z] = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]]
    let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (room - 1)
    for (; table[slot] >= 0; slot = (slot + 1) & (room - 1)) {
      const first = shared[table[slot]][0] * 3
      if (at[first] === x && at[first + 1] === y && at[first + 2] === z) break
    }
    if (table[slot] < 0) {
      table[slot] = shared.length
      shared.push([])
    }
    own[i] = table[slot]
    shared[own[i]].push(i)
  }
  return { own, shared }
}

function slopes(index: Uint32Array, places: Float32Array, { at }: Chart): Float32Array {
  const many = places.length / 3
  const out = new Float32Array(many * 6)
  const weight = new Float32Array(many)
  const e = new Float64Array(6)
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]]
    for (let k = 0; k < 3; k++) {
      e[k] = places[b * 3 + k] - places[a * 3 + k]
      e[k + 3] = places[c * 3 + k] - places[a * 3 + k]
    }
    const uu = e[0] * e[0] + e[1] * e[1] + e[2] * e[2]
    const uv = e[0] * e[3] + e[1] * e[4] + e[2] * e[5]
    const vv = e[3] * e[3] + e[4] * e[4] + e[5] * e[5]
    const area = uu * vv - uv * uv
    if (area < 1e-16) continue
    const size = Math.sqrt(area)
    for (let t = 0; t < 2; t++) {
      const db = at[b * 2 + t] - at[a * 2 + t]
      const dc = at[c * 2 + t] - at[a * 2 + t]
      const p = (db * vv - dc * uv) / area
      const q = (dc * uu - db * uv) / area
      for (let k = 0; k < 3; k++) {
        const g = (p * e[k] + q * e[k + 3]) * size
        out[a * 6 + t * 3 + k] += g
        out[b * 6 + t * 3 + k] += g
        out[c * 6 + t * 3 + k] += g
      }
    }
    weight[a] += size
    weight[b] += size
    weight[c] += size
  }
  for (let i = 0; i < many; i++) if (weight[i]) for (let k = 0; k < 6; k++) out[i * 6 + k] /= weight[i]
  return out
}

const MOST = Math.floor(Math.cbrt(Number.MAX_SAFE_INTEGER))
function keyOf(a: number, b: number, c: number, many: number): number {
  const [x, y, z] = a < b && a < c ? [a, b, c] : b < c ? [b, c, a] : [c, a, b]
  return (x * many + y) * many + z
}

function around(joined: Uint32Array, many: number): { from: Uint32Array; rows: Uint32Array } {
  const from = new Uint32Array(many + 1)
  for (const v of joined) from[v + 1] += 1
  for (let i = 0; i < many; i++) from[i + 1] += from[i]
  const next = from.slice()
  const rows = new Uint32Array(joined.length)
  for (let i = 0; i < joined.length; i++) rows[next[joined[i]]++] = i - (i % 3)
  return { from, rows }
}

const rootOf = (up: Int32Array, start: number): number => {
  let at = start
  while (up[at] !== at) {
    up[at] = up[up[at]]
    at = up[at]
  }
  return at
}

function islands(index: Uint32Array, many: number) {
  const up = Int32Array.from({ length: many }, (_, i) => i)
  for (let i = 0; i < index.length; i += 3) {
    const a = rootOf(up, index[i])
    up[rootOf(up, index[i + 1])] = a
    up[rootOf(up, index[i + 2])] = a
  }
  const part = up.map((_, i) => rootOf(up, i))
  const faces = new Map<number, number[]>()
  for (let i = 0; i < index.length; i += 3) {
    const mine = faces.get(part[index[i]])
    if (mine) mine.push(i)
    else faces.set(part[index[i]], [i])
  }
  return { part, faces }
}

function facing(places: Float32Array, a: number, b: number, c: number): [number, number, number] {
  const side = (from: number, to: number, k: number) => places[to * 3 + k] - places[from * 3 + k]
  const u = [side(a, b, 0), side(a, b, 1), side(a, b, 2)]
  const v = [side(a, c, 0), side(a, c, 1), side(a, c, 2)]
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const long = Math.hypot(n[0], n[1], n[2]) || 1
  return [n[0] / long, n[1] / long, n[2] / long]
}

const triangle = new Triangle()
const point = new Vector3()
const nearest = new Vector3()

export async function thin(
  solid: Solid,
  { off, look, from = eye, rounds = 120, loose = false }: Limits,
): Promise<Thinned> {
  await MeshoptSimplifier.ready
  MeshoptSimplifier.useExperimentalFeatures = true
  const { index, places, ways, looks, wide = 0, charts = [] } = solid
  const { own, shared } = welded(places)
  const many = shared.length
  if (many > MOST) return { index, extra: [] }
  const seen = new Float32Array(many * 3)
  const marks = new Float32Array(many * Math.max(1, wide))
  shared.forEach((list, at) => {
    const first = list[0] * 3
    seen.set(from(places[first], places[first + 1], places[first + 2]), at * 3)
    if (looks)
      for (let k = 0; k < wide; k++)
        marks[at * wide + k] = list.reduce((sum, i) => sum + looks[i * wide + k], 0) / list.length
  })
  const extent = MeshoptSimplifier.getScale(seen, 3)
  const joined = index.map((i) => own[i])
  const weights = Array<number>(Math.max(1, wide)).fill(wide ? off / extent / look : 0)
  const lean = charts.map((chart) => slopes(index, places, chart))
  const { part, faces } = islands(index, places.length / 3)

  const guess = (n: number, t: number, a: number, b: number) => {
    const g = lean[n]
    const o = a * 6 + t * 3
    let sum = charts[n].at[a * 2 + t]
    for (let k = 0; k < 3; k++) sum += g[o + k] * (places[b * 3 + k] - places[a * 3 + k])
    return sum
  }
  const apart = (a: number, b: number): number => {
    const long = Math.hypot(...[0, 1, 2].map((k) => places[b * 3 + k] - places[a * 3 + k]))
    let worst = 0
    for (let n = 0; n < charts.length; n++) {
      const { at, slack } = charts[n]
      const g = lean[n]
      for (let t = 0; t < 2; t++) {
        const o = a * 6 + t * 3
        const room = slack + STRETCH * long * Math.hypot(g[o], g[o + 1], g[o + 2])
        worst = Math.max(worst, Math.abs(at[b * 2 + t] - guess(n, t, a, b)) / room)
      }
    }
    return worst
  }
  const between = (a: number, b: number) => Math.min(apart(a, b), apart(b, a))

  const ground = new BufferAttribute(places, 3)
  const known = new Map<string, boolean>()
  const close = (donor: number, at: number): boolean => {
    const key = `${part[donor]} ${own[at]}`
    const before = known.get(key)
    if (before !== undefined) return before
    point.fromArray(places, at * 3)
    const reach = REACH * Math.max(NEAREST, CAMERA - point.z)
    const near = (faces.get(part[donor]) ?? []).some((i) => {
      triangle.a.fromArray(places, index[i] * 3)
      triangle.b.fromArray(places, index[i + 1] * 3)
      triangle.c.fromArray(places, index[i + 2] * 3)
      return triangle.closestPointToPoint(point, nearest).distanceTo(point) < reach
    })
    known.set(key, near)
    return near
  }

  const slim = (...of: number[]): boolean => {
    triangle.setFromAttributeAndIndices(ground, of[0], of[1], of[2])
    const { a, b, c } = triangle
    const long = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))
    return 2 * triangle.getArea() < long * SLIM * Math.max(NEAREST, CAMERA - a.z)
  }

  const lock = new Uint8Array(many)
  const given = new Map<number, number>()
  for (let i = 0; i < joined.length; i += 3) given.set(keyOf(joined[i], joined[i + 1], joined[i + 2], many), i)
  const ring = around(joined, many)
  const hold = (v: number) => {
    if (!lock[v]) {
      lock[v] = 1
      return
    }
    for (let k = ring.from[v]; k < ring.from[v + 1]; k++) for (let j = 0; j < 3; j++) lock[joined[ring.rows[k] + j]] = 1
  }

  for (let round = 0; round < rounds; round++) {
    const [list] = MeshoptSimplifier.simplifyWithAttributes(
      joined,
      seen,
      3,
      marks,
      Math.max(1, wide),
      weights,
      lock,
      0,
      off,
      ['ErrorAbsolute', 'Prune'],
    )
    const out = new Uint32Array(list.length)
    const extra: Extra[] = []
    const made = new Map<string, number>()
    let torn = 0
    for (let i = 0; i < list.length; i += 3) {
      const before = given.get(keyOf(list[i], list[i + 1], list[i + 2], many))
      if (before !== undefined) {
        for (let k = 0; k < 3; k++)
          out[i + k] = index[before + joined.subarray(before, before + 3).indexOf(list[i + k])]
        continue
      }
      const corners = [shared[list[i]], shared[list[i + 1]], shared[list[i + 2]]]
      const way = facing(places, corners[0][0], corners[1][0], corners[2][0])
      const against = (v: number) => 1 - ways[v * 3] * way[0] - ways[v * 3 + 1] * way[1] - ways[v * 3 + 2] * way[2]
      const straight = corners.map((some) => some.reduce((a, b) => (against(b) < against(a) ? b : a)))
      if (loose) {
        out.set(straight, i)
        continue
      }
      let least = Infinity
      let picked: number[] = []
      for (const a of corners[0]) {
        const fit = (some: number[]) => {
          const costs = some.map((v) => between(a, v) + against(v))
          return some[costs.indexOf(Math.min(...costs))]
        }
        const b = fit(corners[1])
        const c = fit(corners[2])
        const wrong = Math.max(between(a, b), between(a, c), between(b, c))
        const turned = against(a) + against(b) + against(c)
        if (wrong > 1 || turned > TURNED || wrong + turned >= least) continue
        least = wrong + turned
        picked = [a, b, c]
      }
      if (!picked.length) {
        const donor = straight.reduce((a, b) => (against(b) < against(a) ? b : a))
        const fits = corners.map((some) => some.find((v) => part[v] === part[donor] && between(donor, v) <= 1))
        const fine =
          against(donor) < (slim(...corners.map(([v]) => v)) ? 1.1 : FLAT) &&
          corners.every((some, k) => fits[k] !== undefined || close(donor, some[0]))
        if (fine)
          picked = corners.map((_, k) => {
            const mine = fits[k]
            if (mine !== undefined) return mine
            const place = straight[k]
            const values = charts.flatMap((_chart, n) => [guess(n, 0, donor, place), guess(n, 1, donor, place)])
            const key = `${part[donor]} ${own[place]} ${charts.map(({ slack }, n) => [0, 1].map((t) => Math.round(values[n * 2 + t] / slack)).join()).join()}`
            const there = made.get(key)
            if (there !== undefined) return there
            const at = places.length / 3 + extra.length
            extra.push({ place, donor, charts: values })
            made.set(key, at)
            return at
          })
      }
      if (picked.length) out.set(picked, i)
      else {
        torn++
        for (let k = 0; k < 3; k++) hold(list[i + k])
      }
    }
    if (!torn) return { index: out, extra }
  }
  return { index, extra: [] }
}
