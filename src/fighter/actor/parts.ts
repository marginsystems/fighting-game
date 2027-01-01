import type { BufferAttribute, BufferGeometry, InterleavedBufferAttribute, TypedArray } from 'three'
import type { Actor } from '../recording.ts'
import type { BodyPart, PartKind } from '../shared/load.ts'
import type { Refinement } from '../shared/refine.ts'
import type { Eye } from '../shared/face.ts'
import type { PaintActor } from './paint.ts'
import * as THREE from 'three'
import { indices, KINDS, numbering, weld } from '../shared/load.ts'
import { refine } from '../shared/refine.ts'

type Island = number[] | number[][]
export interface PartPlan {
  joints?: string[]
  round?: Refinement | null
  off?: Island[]
  eyes?: Island[]
  hair?: Island[]
  only?: Partial<Record<PartKind, Island[]>>
  loose?: Island[]
  tress?: number
}
type Surface = Pick<BodyPart, 'geometry'>
interface ActorSurfaces extends Pick<Actor, 'who' | 'index'> {
  parts: Surface[]
}
interface Bag {
  kind: PartKind
  part: Surface
  list: number[]
}
interface Triangle {
  k: number
  t: number
  edges: number[]
}
const KIND: PartKind[] = ['skin', 'cloth', 'leather', 'metal'],
  GRID = [
    [0.333, 0.333],
    [0.05, 0.05],
    [0.9, 0.05],
    [0.05, 0.9],
    [0.48, 0.48],
    [0.48, 0.04],
    [0.04, 0.48],
    [0.2, 0.6],
    [0.6, 0.2],
    [0.2, 0.2],
  ]
const within = (P: number[][], u: number, v: number) => {
  let c = false
  for (let i = 0, j = P.length - 1; i < P.length; j = i++)
    if (P[i][1] > v !== P[j][1] > v && u < ((P[j][0] - P[i][0]) * (v - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c
  return c
}
const polygon = (b: Island): b is number[][] => Array.isArray(b[0])
const inside = (boxes: Island[] | undefined, u: number, v: number) =>
  boxes?.some((b) => (polygon(b) ? within(b, u, v) : u >= b[0] && v >= b[1] && u <= b[2] && v <= b[3]))

export function* splitActor(
  actor: ActorSurfaces,
  plan: PartPlan,
  zone: PaintActor['shares'],
): Generator<undefined, BodyPart[], unknown> {
  const drop = new Set((plan.joints || []).map((n) => actor.index.get(n)).filter((i) => i !== undefined)),
    bags: Bag[] = [],
    D = zone.data,
    N = zone.size
  const gone =
    plan.off || drop.size
      ? yield* holes(actor, (part, tri, mu, mv) => {
          const { skinIndex: si, skinWeight: sw } = part.geometry.attributes
          return (
            inside(plan.off, mu, mv) ||
            (drop.size > 0 &&
              tri.some((i) => [0, 1, 2, 3].some((j) => sw.getComponent(i, j) > 0.2 && drop.has(si.array[i * 4 + j]))))
          )
        })
      : null
  yield
  const solid: Surface[] = []
  for (const [k, part] of actor.parts.entries()) {
    const g = new THREE.BufferGeometry(),
      ix = indices(part.geometry),
      keep: number[] = []
    for (let t = 0; t < ix.length; t += 3) if (!gone?.[k][t / 3]) keep.push(ix[t], ix[t + 1], ix[t + 2])
    for (const n of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'])
      g.setAttribute(n, plain(part.geometry.attributes[n]))
    g.setIndex(keep)
    solid.push(
      plan.round ? refine({ geometry: g, twin: weld(g.attributes.position.array) }, plan.round) : { geometry: g },
    )
    yield
  }
  const only: [PartKind, Island[]][] = []
  for (const [key, boxes] of Object.entries(plan.only ?? {})) {
    const kind = key === 'under' ? 'under' : KINDS.find((k) => k === key)
    if (kind) only.push([kind, boxes])
  }
  const found: PartKind[] = [],
    see = (kind: PartKind) => {
      if (!found.includes(kind)) found.push(kind)
    }
  for (const part of solid) {
    const g = part.geometry,
      { array: U } = plain(g.attributes.uv),
      ix = indices(g),
      own = new Map<PartKind, Bag>()
    for (let t = 0; t < ix.length; t += 3) {
      if (t % 9000 === 0) yield
      const a = ix[t],
        b = ix[t + 1],
        c = ix[t + 2],
        u0 = U[a * 2],
        v0 = U[a * 2 + 1],
        u1 = U[b * 2],
        v1 = U[b * 2 + 1],
        u2 = U[c * 2],
        v2 = U[c * 2 + 1],
        mu = ((u0 + u1 + u2) / 3) * 1400,
        mv = ((v0 + v1 + v2) / 3) * 1400
      found.length = 0
      if (inside(plan.eyes, mu, mv)) found.push('eyes')
      else if (inside(plan.hair, mu, mv)) found.push('hair')
      else for (const [kind, boxes] of only) if (inside(boxes, mu, mv)) found[0] = kind
      if (!found.length)
        for (const [p, q] of GRID) {
          const x = Math.min(N - 1, Math.max(0, Math.floor((u0 + (u1 - u0) * p + (u2 - u0) * q) * N))),
            y = Math.min(N - 1, Math.max(0, Math.floor((v0 + (v1 - v0) * p + (v2 - v0) * q) * N))),
            o = (y * N + x) * 4
          let best = 0
          for (let j = 1; j < 4; j++) if (D[o + j] > D[o + best]) best = j
          see(plan.tress !== undefined && D[o + best] < 99 ? 'hair' : KIND[best])
        }
      if (found[0] !== 'eyes' && found[0] !== 'hair' && !inside(plan.loose, mu, mv)) found.push('under')
      for (const kind of found) {
        let bag = own.get(kind)
        if (!bag) {
          own.set(kind, (bag = { kind, part, list: [] }))
          bags.push(bag)
        }
        bag.list.push(a, b, c)
      }
    }
  }
  const kinds = new Map<PartKind, Bag[]>()
  for (const b of bags) {
    const group = kinds.get(b.kind) ?? []
    group.push(b)
    kinds.set(b.kind, group)
  }
  const out: BodyPart[] = []
  for (const [kind, list] of kinds) {
    yield
    const geometry = gather(list)
    if (kind === 'hair' && plan.tress) puff(geometry, plan.tress)
    const twin = weld(geometry.attributes.position.array)
    out.push({
      name: kind + '_' + actor.who,
      kind,
      geometry,
      twin,
      shapes: null,
      dict: null,
      extras: {},
      src: { map: true, color: null, roughness: 1 },
    })
  }
  return out
}

function puff(g: BufferGeometry, by: number) {
  const P = g.attributes.position.array,
    N = g.attributes.normal.array,
    { id, count } = weld(P),
    sum = new Float32Array(count * 3)
  for (let i = 0; i < id.length; i++) for (let c = 0; c < 3; c++) sum[id[i] * 3 + c] += N[i * 3 + c]
  for (let i = 0; i < id.length; i++) {
    const j = id[i] * 3,
      l = Math.hypot(sum[j], sum[j + 1], sum[j + 2]) || 1
    for (let c = 0; c < 3; c++) P[i * 3 + c] += (sum[j + c] / l) * by
  }
}

function plain(a: BufferAttribute | InterleavedBufferAttribute) {
  const w = a.itemSize,
    whole = a.array instanceof Uint16Array && !a.normalized,
    out = new (whole ? Uint16Array : Float32Array)(a.count * w)
  for (let i = 0; i < a.count; i++) for (let c = 0; c < w; c++) out[i * w + c] = a.getComponent(i, c)
  return new THREE.BufferAttribute(out, w)
}

function* holes(
  actor: ActorSurfaces,
  off: (part: Surface, tri: number[], u: number, v: number) => boolean | undefined,
) {
  const corners = actor.parts.map((p) => indices(p.geometry)),
    most = corners.reduce((n, ix) => n + ix.length, 0),
    points = numbering(actor.parts.reduce((n, p) => n + p.geometry.attributes.position.count, 0)),
    edges = numbering(most),
    kept = new Uint8Array(most),
    gone = corners.map((ix) => new Uint8Array(ix.length / 3)),
    all: Triangle[] = [],
    of = new Map<number, Triangle[]>(),
    edge = (a: number, b: number) => edges.of(Math.min(a, b), Math.max(a, b), 0)
  for (const [k, part] of actor.parts.entries()) {
    const p = part.geometry.attributes.position.array,
      uv = part.geometry.attributes.uv,
      ix = corners[k],
      name = (i: number) =>
        points.of(Math.round(p[i * 3] * 20000), Math.round(p[i * 3 + 1] * 20000), Math.round(p[i * 3 + 2] * 20000))
    for (let t = 0; t < ix.length; t += 3) {
      if (t % 9000 === 0) yield
      const tri = [ix[t], ix[t + 1], ix[t + 2]],
        a = name(tri[0]),
        b = name(tri[1]),
        c = name(tri[2]),
        round = [edge(a, b), edge(b, c), edge(c, a)]
      if (
        !off(
          part,
          tri,
          ((uv.getX(tri[0]) + uv.getX(tri[1]) + uv.getX(tri[2])) / 3) * 1400,
          ((uv.getY(tri[0]) + uv.getY(tri[1]) + uv.getY(tri[2])) / 3) * 1400,
        )
      ) {
        for (const e of round) kept[e] = 1
        continue
      }
      const one = { k, t: t / 3, edges: round }
      gone[k][one.t] = 1
      all.push(one)
      for (const e of round) {
        const shared = of.get(e) ?? []
        shared.push(one)
        of.set(e, shared)
      }
    }
  }
  const seen = new Set<Triangle>()
  for (const first of all) {
    if (seen.has(first)) continue
    const group = [first]
    seen.add(first)
    for (let i = 0; i < group.length; i++)
      for (const e of group[i].edges)
        if (!kept[e])
          for (const o of of.get(e) ?? [])
            if (!seen.has(o)) {
              seen.add(o)
              group.push(o)
            }
    if (group.length <= 6 && group.every((o) => o.edges.every((e) => kept[e] || (of.get(e)?.length ?? 0) > 1)))
      for (const o of group) gone[o.k][o.t] = 0
  }
  return gone
}

function gather(list: Bag[]) {
  const X = new Uint32Array(list.reduce((n, b) => n + b.list.length, 0)),
    from = new Uint32Array(X.length),
    ends: number[] = []
  let n = 0,
    at = 0
  for (const { part, list: tri } of list) {
    const own = new Int32Array(part.geometry.attributes.position.count).fill(-1)
    for (const i of tri) {
      if (own[i] < 0) {
        from[n] = i
        own[i] = n++
      }
      X[at++] = own[i]
    }
    ends.push(n)
  }
  const P = new Float32Array(n * 3),
    N = new Float32Array(n * 3),
    U = new Float32Array(n * 2),
    S = new Uint16Array(n * 4),
    W = new Float32Array(n * 4)
  let k = 0
  for (const [x, { part }] of list.entries()) {
    const { position: p, normal, uv, skinIndex, skinWeight: w } = part.geometry.attributes
    for (; k < ends[x]; k++) {
      const i = from[k]
      P[k * 3] = p.getX(i)
      P[k * 3 + 1] = p.getY(i)
      P[k * 3 + 2] = p.getZ(i)
      N[k * 3] = normal.getX(i)
      N[k * 3 + 1] = normal.getY(i)
      N[k * 3 + 2] = normal.getZ(i)
      U[k * 2] = uv.getX(i)
      U[k * 2 + 1] = uv.getY(i)
      let s = 0
      for (let j = 0; j < 4; j++) s += w.getComponent(i, j)
      for (let j = 0; j < 4; j++) {
        S[k * 4 + j] = skinIndex.getComponent(i, j)
        W[k * 4 + j] = s > 0 ? w.getComponent(i, j) / s : j ? 0 : 1
      }
    }
  }
  const g = new THREE.BufferGeometry(),
    put = (name: string, data: TypedArray, size: number) => g.setAttribute(name, new THREE.BufferAttribute(data, size))
  put('position', P, 3)
  put('normal', N, 3)
  put('uv', U, 2)
  put('skinIndex', S, 4)
  put('skinWeight', W, 4)
  g.setIndex(new THREE.BufferAttribute(X, 1))
  return g
}

export function ball(p: TypedArray, own: number[]): Eye {
  const m = [0, 0, 0]
  for (const i of own) for (let c = 0; c < 3; c++) m[c] += p[i * 3 + c] / own.length
  const A = [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    B = [0, 0, 0, 0]
  for (const i of own) {
    const r = [p[i * 3] - m[0], p[i * 3 + 1] - m[1], p[i * 3 + 2] - m[2], 1],
      s = r[0] * r[0] + r[1] * r[1] + r[2] * r[2]
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) A[a][b] += r[a] * r[b]
      B[a] += r[a] * s
    }
  }
  for (let a = 0; a < 4; a++) {
    let k = a
    for (let b = a + 1; b < 4; b++) if (Math.abs(A[b][a]) > Math.abs(A[k][a])) k = b
    ;[A[a], A[k]] = [A[k], A[a]]
    ;[B[a], B[k]] = [B[k], B[a]]
    for (let b = a + 1; b < 4; b++) {
      const f = A[b][a] / A[a][a]
      for (let c = a; c < 4; c++) A[b][c] -= f * A[a][c]
      B[b] -= f * B[a]
    }
  }
  const x = [0, 0, 0, 0]
  for (let a = 3; a >= 0; a--) {
    let s = B[a]
    for (let b = a + 1; b < 4; b++) s -= A[a][b] * x[b]
    x[a] = s / A[a][a]
  }
  const c = [x[0] / 2, x[1] / 2, x[2] / 2]
  return {
    mid: [m[0] + c[0], m[1] + c[1], m[2] + c[2]],
    r: Math.sqrt(Math.max(1e-8, x[3] + c[0] ** 2 + c[1] ** 2 + c[2] ** 2)),
  }
}
