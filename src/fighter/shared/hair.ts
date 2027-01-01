import { flatImage } from './images.ts'
import type { Chance, Vec3 } from '../../math.ts'
import type { BodyJoint, BodyPart } from './load.ts'
import type { Eye, Lids } from './face.ts'
import type { SkinOf } from './hair_skin.ts'
import type { Wardrobe } from './wardrobe.ts'
import { Net, lidAt, lidsOf, skinOf } from './hair_skin.ts'
import { Coat, ROWS, morph } from './hair_coat.ts'
import { lookOf } from './wardrobe.ts'
import { indices } from './load.ts'
import { arrayLike } from './arrays.ts'
import * as THREE from 'three'
import { chance, clamp, smooth, lerp, add, sub, mad, dot, cross, unit, len } from '../../math.ts'

export { LIDS, lidsOf, skinOf } from './hair_skin.ts'

interface Style {
  density: number
  length: number
  width: number
  lift: number
  coat: number
  step: number
  soft: number
  count?: number
  fade?: number[]
}

export interface HairOptions extends Partial<Style> {
  grow?: boolean
}
type StyleName = 'scalp' | 'beard' | 'brow' | 'lash'
export interface HairPart {
  cards?: boolean
  style?: StyleName | 'loose'
  grown?: { coat: number; per: number; count: number }
}
export interface GrowHair {
  lids?: (Lids | null)[]
  ms?: number
}

interface Piece {
  T: number[][]
  lo: number[]
  hi: number[]
  mid: number[]
  size: number[]
  kind?: Exclude<StyleName, 'lash'>
  seen?: ((u: number, v: number) => number) | null
}

type Over = (at: number[], normal: number[]) => number
type Sample = [position: number[], normal: Vec3, thickness: number, height: number]
type Point = [a: number, b: number, weights: number[], ...Sample]

const STYLE: Record<StyleName, Style> = {
  scalp: { density: 46, length: 0.0075, width: 0.000085, lift: 0.62, coat: 0.97, step: 0.0045, soft: 0.007 },
  beard: { density: 62, length: 0.0085, width: 0.00009, lift: 0.62, coat: 0.78, step: 0.0045, soft: 0.0065 },
  brow: { density: 250, length: 0.0095, width: 0.00006, lift: 0.3, coat: 0.62, step: 0.0026, soft: 0.003 },
  lash: { density: 1, length: 0.0088, width: 0.00007, lift: 0.5, coat: 0, step: 1, soft: 0 },
}

interface Appearance {
  mean: Vec3
  grey: boolean
  clear: boolean
}
const sampled = new WeakMap<THREE.Texture, Appearance>()

function pixels(texture: THREE.Texture, n: number) {
  const image: unknown = texture.image
  if (!flatImage(image) || !image.width) return null
  try {
    const c = document.createElement('canvas')
    c.width = c.height = n
    const x = c.getContext('2d', { willReadFrequently: true })
    if (!x) return null
    x.drawImage(image, 0, 0, n, n)
    return x.getImageData(0, 0, n, n).data
  } catch {
    return null
  }
}

export function lookAt(texture?: THREE.Texture | null): Appearance | null {
  if (!texture) return null
  const cached = sampled.get(texture)
  if (cached) return cached
  const d = pixels(texture, 48)
  if (!d) return null
  let r = 0,
    g = 0,
    b = 0,
    w = 0,
    clear = 0
  const n = 48 * 48
  for (let i = 0; i < n * 4; i += 4) {
    const a = d[i + 3] / 255
    if (a < 0.75) clear++
    r += d[i] * a
    g += d[i + 1] * a
    b += d[i + 2] * a
    w += a
  }
  w = Math.max(w, 1)
  r /= w * 255
  g /= w * 255
  b /= w * 255
  const value: Appearance = {
    mean: [r, g, b],
    grey: Math.max(r, g, b) - Math.min(r, g, b) < 0.06 && Math.max(r, g, b) > 0.28,
    clear: clear / n > 0.01,
  }
  sampled.set(texture, value)
  return value
}

function pieces(part: BodyPart): Piece[] {
  const { id, count } = part.twin,
    ix = indices(part.geometry),
    up = Uint32Array.from({ length: count }, (_, i) => i),
    top = (i: number) => {
      while (up[i] !== i) {
        up[i] = up[up[i]]
        i = up[i]
      }
      return i
    }
  for (let t = 0; t < ix.length; t += 3) {
    up[top(id[ix[t]])] = top(id[ix[t + 1]])
    up[top(id[ix[t + 1]])] = top(id[ix[t + 2]])
  }
  const all = new Map<number, number[][]>()
  for (let t = 0; t < ix.length; t += 3) {
    const k = top(id[ix[t]])
    const tris = all.get(k) ?? []
    if (!tris.length) all.set(k, tris)
    tris.push([ix[t], ix[t + 1], ix[t + 2]])
  }
  const p = part.geometry.attributes.position.array
  return [...all.values()].map((T) => {
    const lo = [9, 9, 9],
      hi = [-9, -9, -9]
    for (const t of T)
      for (const i of t)
        for (let c = 0; c < 3; c++) {
          lo[c] = Math.min(lo[c], p[i * 3 + c])
          hi[c] = Math.max(hi[c], p[i * 3 + c])
        }
    return { T, lo, hi, mid: lo.map((x, c) => (x + hi[c]) / 2), size: hi.map((x, c) => x - lo[c]) }
  })
}
function styleOf(piece: Piece, eyes: Eye[]): StyleName {
  const e = eyes.find((x) => x.mid[2] * piece.mid[2] > 0) || eyes[0]
  if (!e) return 'scalp'
  const up = piece.mid[1] - e.mid[1],
    side = Math.abs(piece.mid[2] - e.mid[2]),
    small = piece.size[1] < 0.036 && piece.size[2] < 0.075 && side < 0.03
  if (small && Math.abs(up) < e.r * 0.72) return 'lash'
  if ((small || (piece.size[1] < 0.036 && piece.size[2] < 0.15)) && up > 0 && up < 0.05) return 'brow'
  return up < -0.02 ? 'beard' : 'scalp'
}

const CARDS = {
  scalp: { length: 0.68, density: 62, width: 0.0001, lift: 1 },
  beard: { length: 1.13, density: 80 },
  brow: { length: 1 },
}

function middle(all: Piece[]): number {
  const a = all.map((x) => len(x.size)).sort((x, y) => x - y)
  return a[a.length >> 1]
}

function cardsOf(part: BodyPart, all: Piece[]): Piece[] {
  if (all.length <= 12) return all
  const kind = /brow/i.test(part.name) ? 'brow' : /beard|stache/i.test(part.name) ? 'beard' : 'scalp',
    by = new Map<number, Omit<Piece, 'mid' | 'size'>>(),
    seen = holes(part.map)
  for (const x of all) {
    const k = kind === 'brow' ? Math.sign(x.mid[2]) : 0
    let o = by.get(k)
    if (!o) {
      o = { T: [], lo: [9, 9, 9], hi: [-9, -9, -9], kind, seen }
      by.set(k, o)
    }
    o.T.push(...x.T)
    for (let c = 0; c < 3; c++) {
      o.lo[c] = Math.min(o.lo[c], x.lo[c])
      o.hi[c] = Math.max(o.hi[c], x.hi[c])
    }
  }
  return [...by.values()].map((o) => ({
    ...o,
    mid: o.lo.map((x, c) => (x + o.hi[c]) / 2),
    size: o.hi.map((x: number, c) => x - o.lo[c]),
  }))
}

function holes(texture?: THREE.Texture | null) {
  const n = 512
  const d = texture && pixels(texture, n)
  if (!d) return null
  return (u: number, v: number) =>
    d[((Math.floor((v - Math.floor(v)) * n) % n) * n + (Math.floor((u - Math.floor(u)) * n) % n)) * 4 + 3] / 255
}

function swings(part: BodyPart, bones: BodyJoint[] | null) {
  const g = part.geometry.attributes,
    si = g.skinIndex.array,
    sw = g.skinWeight.array
  if (bones) for (let i = 0; i < si.length; i++) if (sw[i] > 0 && bones[si[i]]?.sim) return true
  return false
}

export function growHair(
  parts: BodyPart[],
  eyes: Eye[],
  look: Wardrobe = {},
  low = false,
  bones: BodyJoint[] | null = null,
): GrowHair {
  const from = performance.now(),
    hair = lookOf(look, 'hair')
  const shells = new Map<BodyPart, Piece[]>()
  for (const p of parts) {
    if (p.kind !== 'hair' || p.grown) continue
    const own = lookOf(look, p.name) ?? hair
    if (own?.grow === false) continue
    const seen = lookAt(p.map),
      all = pieces(p)
    const use =
      own?.grow ||
      (all.length > 12
        ? !low && seen && middle(all) < 0.03 && !swings(p, bones)
        : (p.map ? seen && !seen.clear : !p.extras?.cards) && !swings(p, bones))
    if (use) shells.set(p, all)
  }
  if (!shells.size && !eyes.length) return {}
  const lo = [9, 9, 9],
    hi = [-9, -9, -9]
  for (const p of shells.keys()) {
    const a = p.geometry.attributes.position.array
    for (let i = 0; i < a.length; i++) {
      lo[i % 3] = Math.min(lo[i % 3], a[i])
      hi[i % 3] = Math.max(hi[i % 3], a[i])
    }
  }
  for (const e of eyes)
    for (let c = 0; c < 3; c++) {
      lo[c] = Math.min(lo[c], e.mid[c] - e.r * 2)
      hi[c] = Math.max(hi[c], e.mid[c] + e.r * 2)
    }
  const skin = skinOf(
    parts,
    lo.map((x) => x - 0.03),
    hi.map((x) => x + 0.03),
  )
  if (!skin.T.length) return {}
  const lids = eyes.map((e) => lidsOf(skin, e)),
    balls = parts.find((p) => p.kind === 'eyes')
  if (balls) wetRim(balls, skin, eyes, lids)
  Array.from(shells).forEach(([part, surfaces], number) => {
    const rand = chance(91 + number * 17),
      all = cardsOf(part, surfaces),
      p = part.geometry.attributes.position.array,
      uv = part.geometry.attributes.uv?.array,
      coat = new Coat(skin),
      cards = !!all[0]?.kind,
      long = cards ? middle(surfaces) : 0
    for (const piece of all) {
      const kind = piece.kind || styleOf(piece, eyes),
        own = {
          ...STYLE[kind],
          ...(piece.kind ? { ...CARDS[piece.kind], length: clamp(long * CARDS[piece.kind].length, 0.005, 0.022) } : {}),
          ...hair,
          ...lookOf(look, part.name),
          ...lookOf(look, kind),
        }
      if (low) {
        own.density *= kind === 'brow' ? 0.7 : 0.42
        own.width *= kind === 'brow' ? 1.2 : 1.5
      }
      if (kind === 'lash') {
        const k = eyes.findIndex((e) => e.mid[2] * piece.mid[2] > 0)
        if (k >= 0 && lids[k]) lashes(coat, eyes[k], lids[k], own, rand, low)
        continue
      }
      const V = new Map<number, number>(),
        Q: Vec3[] = [],
        T = piece.T.map((t) =>
          t.map((i: number) => {
            let j = V.get(i)
            if (j === undefined) {
              j = Q.length
              V.set(i, j)
              Q.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]])
            }
            return j
          }),
        ),
        net = new Net(Q, T, cards ? 0.005 : 0.01),
        reach = cards ? 0.033 : 0.043
      const solid = (i: number, u: number, v: number) => {
        if (!piece.seen) return true
        if (!uv) return false
        const [a, b, c] = piece.T[i]
        return (
          piece.seen(
            uv[a * 2] * (1 - u - v) + uv[b * 2] * u + uv[c * 2] * v,
            uv[a * 2 + 1] * (1 - u - v) + uv[b * 2 + 1] * u + uv[c * 2 + 1] * v,
          ) > 0.4
        )
      }
      const over: Over = (at, n) => {
        let top = -1
        net.meet(mad(at, n, -0.003), n, reach, (f: number, i, u: number, v: number) => {
          const lean = dot(net.N[i], n)
          if ((piece.kind ? Math.abs(lean) : lean) > 0.08 && f > top && solid(i, u, v)) top = f
        })
        return top < 0 ? -1 : Math.max(0, top - 0.003)
      }
      grow(coat, skin, piece, kind, own, over, rand, eyes)
    }
    if (coat.hairs.length > 20) {
      coat.build(part, rand)
      part.cards = cards
      part.style = all.length ? all[0].kind || styleOf(all[0], eyes) : 'scalp'
    }
  })
  return { lids, ms: performance.now() - from }
}

function grow(
  coat: Coat,
  skin: SkinOf,
  piece: Piece,
  kind: StyleName,
  own: Style,
  over: Over,
  rand: Chance,
  eyes: Eye[],
) {
  const { P, N, T } = skin,
    pad = 0.012,
    near = (a: Vec3, b: Vec3, c: Vec3) =>
      [0, 1, 2].every(
        (k) => Math.max(a[k], b[k], c[k]) > piece.lo[k] - pad && Math.min(a[k], b[k], c[k]) < piece.hi[k] + pad,
      ),
    eye = eyes.find((e) => e.mid[2] * piece.mid[2] > 0) || eyes[0],
    s = Math.sign(piece.mid[2]) || 1
  const crown = [piece.mid[0] - piece.size[0] * 0.22, piece.hi[1], 0.012]
  let nose: Vec3 | null = null
  if (kind === 'beard') {
    for (const v of P)
      if (Math.abs(v[2]) < 0.012 && v[0] > piece.mid[0] + piece.size[0] * 0.2) {
        const f = over(v, unit([1, 0, 0]))
        if (f > 0 && (!nose || v[1] > nose[1])) nose = v
      }
  }
  const flowAt = (p: number[], n: Vec3) => {
    let f: number[]
    if (kind === 'scalp') {
      const o = sub(p, crown),
        l = len(o) || 1
      f = add([o[0] / l, o[1] / l, o[2] / l], [0, -0.35 * smooth(0.02, 0.1, piece.hi[1] - p[1]), 0])
    } else if (kind === 'beard') {
      const o = nose ? sub(p, add(nose, [0, 0.008, 0])) : [0, -1, 0],
        l = len(o) || 1,
        k = nose ? smooth(0.05, 0.022, l) : 0
      f = [(o[0] / l) * k * 0.3 + 0.1, -1 * (1 - k) + (o[1] / l) * k - 0.25, (o[2] / l) * k * 1.3]
    } else {
      const t = clamp(
          (p[2] * s - Math.min(Math.abs(piece.lo[2]), Math.abs(piece.hi[2]))) / Math.max(piece.size[2], 0.001),
        ),
        h = clamp((p[1] - piece.lo[1]) / Math.max(piece.size[1], 0.001))
      f = [
        -0.35 * t,
        lerp(1.1, -0.3, smooth(0, 0.42, t)) + (0.42 - h) * 0.8 * (1 - t * 0.4),
        s * lerp(0.45, 1, smooth(0, 0.3, t)),
      ]
    }
    f = mad(f, n, -dot(f, n))
    return len(f) > 1e-4 ? unit(f) : unit(cross(n, [0, 0, 1]))
  }
  const soft = kind === 'brow' ? Math.max(own.soft, Math.min(0.0052, piece.size[1] * 0.2)) : own.soft
  const mix = (a: number[], b: number[], c: number[], w: number[]) =>
      [0, 1, 2].map((k) => a[k] * w[0] + b[k] * w[1] + c[k] * w[2]),
    small: [tri: number, corners: Point[]][] = [],
    areas: number[] = []
  let area = 0
  const ring = Array.from({ length: 6 }, (_, i) => [
    Math.cos(i * 1.0472 + 0.3) * (i % 2 ? 1 : 0.55),
    Math.sin(i * 1.0472 + 0.3) * (i % 2 ? 1 : 0.55),
  ])
  const look_ = (t: number[], w: number[]): Sample => {
    const at = mix(P[t[0]], P[t[1]], P[t[2]], w),
      nn = unit(mix(N[t[0]], N[t[1]], N[t[2]], w)),
      x = unit(cross(nn, Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
      y = cross(nn, x),
      high = over(at, nn)
    let hit = high >= 0 ? 2 : 0
    for (const [u, v] of ring)
      if (
        over(
          [
            at[0] + (x[0] * u + y[0] * v) * soft,
            at[1] + (x[1] * u + y[1] * v) * soft,
            at[2] + (x[2] * u + y[2] * v) * soft,
          ],
          nn,
        ) >= 0
      )
        hit++
    if (hit && kind === 'beard' && skin.net.first(mad(at, nn, 0.0008), nn, 0.009) > 0) hit = 0
    if (hit && kind === 'brow' && eye && len(sub(at, eye.mid)) < eye.r * 1.45) hit = 0
    return [at, nn, smooth(kind === 'brow' ? 0.34 : 0.12, kind === 'brow' ? 1 : 0.92, hit / 8), Math.max(high, 0)]
  }
  const plan = T.map((t) => {
    const [A, B, C] = t.map((j) => P[j])
    if (!near(A, B, C)) return 0
    const e = Math.max(len(sub(A, B)), len(sub(B, C)), len(sub(C, A))),
      test = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
        [1 / 3, 1 / 3, 1 / 3],
        [0.5, 0.5, 0],
        [0, 0.5, 0.5],
        [0.5, 0, 0.5],
      ]
        .slice(0, e > own.step ? 7 : 4)
        .map((w) => look_(t, w)[2])
    return test.every((x) => x <= 0)
      ? 0
      : Math.max(1, Math.min(14, Math.ceil(e / (test.every((x) => x >= 0.999) ? own.step * 3 : own.step))))
  })
  const edge = (a: number, b: number) => {
      const x = skin.name[a],
        y = skin.name[b]
      return x < y ? x * 67108864 + y : y * 67108864 + x
    },
    steps = new Map<number, number>()
  T.forEach((t, i) => {
    if (plan[i])
      for (const [a, b] of [
        [0, 1],
        [0, 2],
        [1, 2],
      ]) {
        const k = edge(t[a], t[b])
        steps.set(k, Math.min(steps.get(k) ?? 99, plan[i]))
      }
  })
  T.forEach((t, i) => {
    const n = plan[i]
    if (!n) return
    const snap = (x: number, a: number, b: number) => {
        const k = steps.get(edge(t[a], t[b])) ?? n
        return Math.round(x * k) / k
      },
      id: number[] = [],
      put: Point[] = []
    let covered = false
    for (let a = 0; a <= n; a++)
      for (let b = 0; b <= n - a; b++) {
        let x = a / n,
          y = b / n
        if (b === 0) x = snap(x, 0, 1)
        else if (a === 0) y = snap(y, 0, 2)
        else if (a + b === n) {
          y = snap(y, 1, 2)
          x = 1 - y
        }
        const w = [1 - x - y, x, y],
          [at, nn, thick, high] = look_(t, w)
        if (thick > 0) covered = true
        put.push([a, b, w, at, nn, thick, high])
      }
    if (!covered) return
    for (const [a, b, w, at, nn, thick] of put)
      id[a * 32 + b] = coat.under(i, w, at, nn, flowAt(at, nn), (kind === 'brow' ? thick * thick : thick) * own.coat)
    const by = new Map(put.map((q) => [q[0] * 32 + q[1], q])),
      tri = (a: number, b: number, c: number) => {
        const q = [a, b, c].map((k) => {
          const point = by.get(k)
          if (!point) throw new Error('No hair root at corner ' + k)
          return point
        })
        if (own.coat > 0) coat.tris.push([id[a], id[b], id[c]])
        const size = len(cross(sub(q[1][3], q[0][3]), sub(q[2][3], q[0][3]))) / 2,
          k = (q[0][5] + q[1][5] + q[2][5]) / 3
        if (size * k > 0) {
          small.push([i, q])
          area += size * k
          areas.push(area)
        }
      }
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n - a; b++) {
        tri(a * 32 + b, (a + 1) * 32 + b, a * 32 + b + 1)
        if (b < n - a - 1) tri((a + 1) * 32 + b, (a + 1) * 32 + b + 1, a * 32 + b + 1)
      }
  })
  const count = Math.min(30000, Math.round(area * 1e4 * own.density))
  for (let k = 0; k < count; k++) {
    const x = rand() * area
    let a = 0,
      b = areas.length - 1
    while (a < b) {
      const m = (a + b) >> 1
      if (areas[m] < x) a = m + 1
      else b = m
    }
    const [i, q] = small[a]
    let u = rand(),
      v = rand()
    if (u + v > 1) {
      u = 1 - u
      v = 1 - v
    }
    const w = [1 - u - v, u, v],
      thick = q[0][5] * w[0] + q[1][5] * w[1] + q[2][5] * w[2]
    if (rand() > thick * 1.15) continue
    const at = mix(q[0][3], q[1][3], q[2][3], w),
      n = unit(mix(q[0][4], q[1][4], q[2][4], w)),
      high = q[0][6] * w[0] + q[1][6] * w[1] + q[2][6] * w[2],
      bary = mix(q[0][2], q[1][2], q[2][2], w),
      f = flowAt(at, n),
      side = cross(n, f)
    let long = own.length * lerp(0.62, 1.12, rand()) * lerp(0.5, 1, thick)
    const lift = own.lift * lerp(0.6, 1.35, rand())
    if (kind === 'beard') {
      long *= lerp(0.8, 1.75, smooth(0.007, 0.024, high))
      if (nose) long *= lerp(1, 0.58, smooth(0.034, 0.02, len(sub(at, nose))))
    }
    if (kind === 'brow') {
      const t = clamp(
        (at[2] * s - Math.min(Math.abs(piece.lo[2]), Math.abs(piece.hi[2]))) / Math.max(piece.size[2], 0.001),
      )
      long *= lerp(1, 0.72, t)
    }
    if (own.fade && kind === 'scalp' && eye) {
      const h = smooth(own.fade[0], own.fade[1], at[1] - eye.mid[1])
      long *= lerp(own.fade[2] ?? 0.3, 1, h)
    }
    hair(
      coat,
      i,
      bary,
      at,
      n,
      f,
      side,
      long,
      lift,
      kind === 'beard' ? 0.42 : 0.24,
      own.width * lerp(0.8, 1.2, rand()),
      rand,
      kind !== 'scalp',
    )
  }
}
function hair(
  coat: Coat,
  tri: number,
  bary: number[],
  at: number[],
  n: Vec3,
  f: Vec3,
  side: Vec3,
  long: number,
  lift: number,
  wild: number,
  width: number,
  rand: Chance,
  low: boolean,
) {
  const yaw = (rand() - 0.5) * 2 * wild,
    dir = unit(add(mad(f, side, yaw), [n[0] * lift, n[1] * lift, n[2] * lift])),
    bend = add(
      [0, 1, 2].map((c) => f[c] * 0.22 - n[c] * lift * 0.36),
      [side[0] * (rand() - 0.5) * wild, side[1] * (rand() - 0.5) * wild, side[2] * (rand() - 0.5) * wild],
    ),
    rows: number[][] = [],
    ways: Vec3[] = []
  for (const t of ROWS) {
    rows.push([0, 1, 2].map((c) => at[c] - n[c] * 0.0003 + long * (dir[c] * t + bend[c] * t * t)))
    ways.push(unit([0, 1, 2].map((c) => dir[c] + 2 * bend[c] * t)))
  }
  if (low)
    for (let r = 1; r < rows.length; r++) {
      const up = coat.skin.net.first(rows[r], n, 0.006)
      if (up > 0.0035) return
      if (up >= 0) rows[r] = mad(rows[r], n, up + 0.0002 + 0.0005 * ROWS[r])
    }
  if (low)
    for (let r = 0; r < rows.length; r++) {
      const a = rows[Math.max(0, r - 1)],
        b = rows[Math.min(rows.length - 1, r + 1)]
      ways[r] = unit(sub(b, a))
    }
  coat.hair(tri, bary, rows, ways, n, width, rand(), long)
}
function lashes(coat: Coat, eye: Eye, lids: Lids, own: Style, rand: Chance, low: boolean) {
  const { skin } = coat,
    s = Math.sign(eye.mid[2]) || 1,
    many = own.count ?? (low ? 60 : 120)
  for (const up of [1, -1])
    for (let k = 0; k < (up > 0 ? many : many * 0.62); k++) {
      const all = up > 0 ? many : many * 0.62,
        group = up > 0 ? 4 : 3,
        pull = Math.floor(k / group) * group + group / 2,
        t = clamp((lerp(k, pull, up > 0 ? 0.45 : 0.3) + rand() * (up > 0 ? 1.1 : 1.9)) / all),
        a = lerp(lids.from, lids.to, lerp(0.14, 0.985, t)),
        e = lidAt(lids, a)[up > 0 ? 1 : 0] + up * 0.035,
        d = lids.way(a, e)
      const in_ = skin.net.first(eye.mid, d, eye.r * 1.9, eye.r * 0.97)
      let f = -1,
        tri = -1
      if (in_ < 0) continue
      skin.net.meet(eye.mid, d, in_ + 0.0075, (w: number, i) => {
        if (w > f) {
          f = w
          tri = i
        }
      })
      if (tri < 0) continue
      const at = mad(eye.mid, d, f + 0.0002),
        out = unit([Math.cos(a), 0, Math.sin(a) * s * 1.25]),
        fan = lerp(-0.25, 0.85, smooth(0.05, 1, t)),
        long =
          own.length *
          (up > 0 ? lerp(0.55, 1.06, smooth(0, 0.72, t)) * lerp(1, 0.84, smooth(0.85, 1, t)) : lerp(0.2, 0.34, t)) *
          lerp(up > 0 ? 0.74 : 0.55, 1.1, rand()),
        j = (rand() - 0.5) * 0.34
      const dir = unit([out[0], (up > 0 ? 0.1 : -0.62) + (rand() - 0.5) * 0.16, out[2] + s * (fan * 0.55 + j)]),
        bend = up > 0 ? [-0.1, 0.52 + rand() * 0.22, s * fan * 0.14] : [-0.04, 0.1, s * fan * 0.1],
        rows: number[][] = [],
        ways: Vec3[] = []
      for (const q of ROWS) {
        rows.push([0, 1, 2].map((c) => at[c] + long * (dir[c] * q + bend[c] * q * q)))
        ways.push(unit([0, 1, 2].map((c) => dir[c] + 2 * bend[c] * q)))
      }
      coat.hair(
        tri,
        [1 / 3, 1 / 3, 1 / 3],
        rows,
        ways,
        unit([d[0], d[1] * 0.4, d[2]]),
        own.width * (up > 0 ? 1 : 0.42),
        0.02 + rand() * 0.2,
        long,
      )
    }
}
function wetRim(part: BodyPart, skin: SkinOf, eyes: Eye[], lids: (Lids | null)[]) {
  const g = part.geometry,
    n0 = g.attributes.position.count,
    N = 40,
    pos: number[][] = [],
    nor: Vec3[] = [],
    uv: number[][] = [],
    from: number[] = [],
    ix: number[] = []
  eyes.forEach((eye, k) => {
    const l = lids[k]
    if (!l) return
    for (const up of [-1, 1]) {
      const row: number[] = []
      for (let i = 0; i <= N; i++) {
        const a = lerp(l.from - 0.05, l.to + 0.05, i / N),
          ends = smooth(0, 0.14, i / N) * smooth(1, 0.9, i / N),
          e = lidAt(l, a)[up > 0 ? 1 : 0],
          d = l.way(a, e + up * 0.02)
        let f = -1,
          tri = -1
        const close = skin.net.first(eye.mid, d, eye.r * 1.8, eye.r * 0.97)
        if (close > 0)
          skin.net.meet(eye.mid, d, close + 1e-5, (w: number, t) => {
            if (Math.abs(w - close) < 2e-5) {
              f = w
              tri = t
            }
          })
        if (tri < 0) {
          row.push(-1)
          continue
        }
        const A = mad(eye.mid, d, f - 0.00012),
          into = l.way(a, e - up * 0.022),
          ball_ = mad(eye.mid, into, eye.r * 1.002),
          B = [0, 1, 2].map((x) => lerp(A[x], ball_[x], 0.02 + 0.98 * ends)),
          out = l.way(a, 0),
          v = skin.T[tri]
        let best = v[0],
          far = 9
        for (const j of v) {
          const q = len(sub(skin.P[j], A))
          if (q < far) {
            far = q
            best = j
          }
        }
        row.push(n0 + pos.length)
        for (const t of [0, 0.5, 1]) {
          const c = [0, 1, 2].map((x) => lerp(A[x], B[x], t))
          c[1] += up * 0.00035 * (t === 0.5 ? 1 : 0)
          pos.push(c)
          const m = lerp(0.3, 0.92, t * t)
          nor.push(unit([out[0] * m, -up * (1 - m * 0.62), out[2] * m]))
          uv.push([up < 0 ? -1 : -2, t])
          from.push(best)
        }
      }
      for (let i = 0; i < N; i++)
        if (row[i] >= 0 && row[i + 1] >= 0)
          for (const t of [0, 1]) {
            const a = row[i] + t,
              b = row[i + 1] + t
            ix.push(a, a + 1, b, b, a + 1, b + 1)
          }
    }
  })
  if (!pos.length) return
  const n = n0 + pos.length,
    out = new THREE.BufferGeometry(),
    wide = { position: 3, normal: 3, uv: 2, skinIndex: 4, skinWeight: 4, flesh: 4, muscle: 4 }
  for (const [name, k] of Object.entries(wide)) {
    const old = g.attributes[name].array,
      a = arrayLike(old, n * k)
    a.set(old)
    from.forEach((j, i) => {
      const v = (n0 + i) * k,
        [q, w] = skin.from[j]
      a.set(
        name === 'position'
          ? pos[i]
          : name === 'normal'
            ? nor[i]
            : name === 'uv'
              ? uv[i]
              : q.geometry.attributes[name].array.subarray(w * k, w * k + k),
        v,
      )
    })
    out.setAttribute(name, new THREE.BufferAttribute(a, k))
  }
  const names = new Set(part.shapes || [])
  for (const j of new Set(from)) {
    const [q, w] = skin.from[j]
    ;(q.shapes || []).forEach((s, k) => {
      const d = morph(q, k)
      if (Math.abs(d[w * 3]) + Math.abs(d[w * 3 + 1]) + Math.abs(d[w * 3 + 2]) > 1e-4) names.add(s)
    })
  }
  if (names.size) {
    const shapes = [...names]
    out.morphTargetsRelative = true
    out.morphAttributes.position = shapes.map((s) => {
      const a = new Float32Array(n * 3),
        k = part.dict?.[s]
      if (k !== undefined) a.set(morph(part, k))
      from.forEach((j, i) => {
        const [q, w] = skin.from[j],
          m = q.dict?.[s]
        if (m !== undefined) a.set(morph(q, m).subarray(w * 3, w * 3 + 3), (n0 + i) * 3)
      })
      return new THREE.BufferAttribute(a, 3)
    })
    part.shapes = shapes
    part.dict = Object.fromEntries(shapes.map((s, i) => [s, i]))
  }
  const old = indices(g),
    all = new Uint32Array(old.length + ix.length)
  all.set(old)
  all.set(ix, old.length)
  out.setIndex(new THREE.BufferAttribute(all, 1))
  part.geometry = out
}
