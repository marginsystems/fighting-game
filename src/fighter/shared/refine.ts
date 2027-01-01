import { arrayLike } from './arrays.ts'
import type { BufferAttribute, InterleavedBufferAttribute } from 'three'
import type { TypedArray } from 'three'
import type { BodyPart, PartKind } from './load.ts'
import * as THREE from 'three'
import { weld, indices } from './load.ts'

const deg = Math.PI / 180

type Region = (x: number, y: number, z: number) => boolean
type Surface = Pick<BodyPart, 'geometry' | 'twin'>
type Fill = (out: TypedArray, i: number, a: number, b: number, edge: number) => void
export interface Refinement {
  turn?: number
  least?: number
  rounds?: number
  most?: number
  still?: Region | null
  only?: Region | null
}
const ROUND: Partial<Record<PartKind, Refinement>> = {
  skin: { turn: 9, least: 0.006, most: 3 },
  cloth: { turn: 13, least: 0.012, most: 2 },
  leather: { turn: 16, least: 0.012, most: 1.8, rounds: 1 },
}

export function roundBody(parts: BodyPart[]): void {
  const near = clothes(parts)
  for (const part of parts)
    if (ROUND[part.kind]) refine(part, { ...ROUND[part.kind], still: part.kind === 'skin' ? near : null })
}

const CELL = 0.012,
  cellOf = (x: number, y: number, z: number) =>
    ((Math.floor(x / CELL) + 512) * 1024 + Math.floor(y / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512
function clothes(parts: BodyPart[]) {
  const full = new Set<number>()
  for (const { kind, geometry } of parts) {
    if (kind !== 'cloth' && kind !== 'leather' && kind !== 'metal') continue
    const p = geometry.attributes.position.array,
      ix = indices(geometry)
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3,
        b = ix[t + 1] * 3,
        c = ix[t + 2] * 3,
        far = (u: number, v: number) => Math.hypot(p[u] - p[v], p[u + 1] - p[v + 1], p[u + 2] - p[v + 2]),
        n = Math.min(40, Math.ceil(Math.max(far(a, b), far(b, c), far(c, a)) / CELL)) || 1
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) {
          const u = i / n,
            v = j / n,
            w = 1 - u - v
          full.add(
            cellOf(
              p[a] * u + p[b] * v + p[c] * w,
              p[a + 1] * u + p[b + 1] * v + p[c + 1] * w,
              p[a + 2] * u + p[b + 2] * v + p[c + 2] * w,
            ),
          )
        }
    }
  }
  return (x: number, y: number, z: number) => {
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (let k = -1; k < 2; k++) if (full.has(cellOf(x + i * CELL, y + j * CELL, z + k * CELL))) return true
    return false
  }
}

export function refine(
  part: Surface,
  { turn = 9, least = 0.006, rounds = 2, most = 3, still = null, only = null }: Refinement = {},
): Surface {
  const limit = indices(part.geometry).length * most
  for (let r = 0; r < rounds; r++)
    if (indices(part.geometry).length >= limit || !split(part, Math.cos(turn * deg), least * least, still, only)) break
  return part
}

function split(part: Surface, flat: number, short: number, still: Region | null, only: Region | null) {
  const g = part.geometry,
    at = g.attributes,
    p = at.position.array,
    nr = at.normal.array,
    ix = indices(g),
    { id, count } = part.twin,
    n = p.length / 3
  const W = new Float32Array(count * 3),
    first = new Int32Array(count).fill(-1)
  for (let i = 0; i < n; i++) {
    const j = id[i]
    if (first[j] < 0) first[j] = i
    W[j * 3] += nr[i * 3]
    W[j * 3 + 1] += nr[i * 3 + 1]
    W[j * 3 + 2] += nr[i * 3 + 2]
  }
  for (let j = 0; j < count; j++) {
    const l = Math.hypot(W[j * 3], W[j * 3 + 1], W[j * 3 + 2]) || 1
    W[j * 3] /= l
    W[j * 3 + 1] /= l
    W[j * 3 + 2] /= l
  }

  const edges = new Map<number, number>(),
    middles = new Map<number, number>(),
    from: number[] = [],
    place: number[] = [],
    span = 67108864
  const cuts = (a: number, b: number) => {
    let i = id[a],
      j = id[b]
    if (i === j) return -1
    if (i > j) {
      const k = i
      i = j
      j = k
    }
    const key = i * span + j
    let e = edges.get(key)
    if (e !== undefined) return e
    const u = i * 3,
      v = j * 3,
      x = first[i] * 3,
      y = first[j] * 3,
      dx = p[y] - p[x],
      dy = p[y + 1] - p[x + 1],
      dz = p[y + 2] - p[x + 2],
      far = dx * dx + dy * dy + dz * dz
    e = -1
    if (
      far > short &&
      (!only || only((p[x] + p[y]) / 2, (p[x + 1] + p[y + 1]) / 2, (p[x + 2] + p[y + 2]) / 2)) &&
      W[u] * W[v] + W[u + 1] * W[v + 1] + W[u + 2] * W[v + 2] < flat
    ) {
      let a1 = (dx * W[u] + dy * W[u + 1] + dz * W[u + 2]) / 8,
        a2 = -(dx * W[v] + dy * W[v + 1] + dz * W[v + 2]) / 8
      const top = Math.sqrt(far) * 0.1
      a1 = Math.max(-top, Math.min(top, a1))
      a2 = Math.max(-top, Math.min(top, a2))
      if (still?.((p[x] + p[y]) / 2, (p[x + 1] + p[y + 1]) / 2, (p[x + 2] + p[y + 2]) / 2)) a1 = a2 = 0
      e = place.length
      for (let k = 0; k < 3; k++) place.push((p[x + k] + p[y + k]) / 2 - a1 * W[u + k] - a2 * W[v + k])
    }
    edges.set(key, e)
    return e
  }
  const middle = (a: number, b: number, e: number) => {
    const lo = Math.min(a, b),
      hi = Math.max(a, b),
      key = lo * span + hi
    let m = middles.get(key)
    if (m === undefined) {
      m = n + from.length / 3
      from.push(lo, hi, e)
      middles.set(key, m)
    }
    return m
  }

  const out = []
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t],
      b = ix[t + 1],
      c = ix[t + 2],
      ea = cuts(a, b),
      eb = cuts(b, c),
      ec = cuts(c, a),
      x = ea < 0 ? -1 : middle(a, b, ea),
      y = eb < 0 ? -1 : middle(b, c, eb),
      z = ec < 0 ? -1 : middle(c, a, ec),
      how = (x >= 0 ? 1 : 0) | (y >= 0 ? 2 : 0) | (z >= 0 ? 4 : 0)
    if (how === 0) out.push(a, b, c)
    else if (how === 7) out.push(a, x, z, x, b, y, z, y, c, x, y, z)
    else if (how === 1) out.push(a, x, c, x, b, c)
    else if (how === 2) out.push(a, b, y, a, y, c)
    else if (how === 4) out.push(a, b, z, z, b, c)
    else if (how === 3) out.push(x, b, y, a, x, y, a, y, c)
    else if (how === 6) out.push(z, y, c, a, b, y, a, y, z)
    else out.push(a, x, z, x, b, c, x, c, z)
  }
  const more = from.length / 3
  if (!more) return false

  const total = n + more,
    ends = new Float32Array(3),
    grown = (a: BufferAttribute | InterleavedBufferAttribute, size: number, fill: Fill) => {
      const old = a.array,
        now = arrayLike(old, total * size)
      now.set(old)
      for (let i = 0; i < more; i++) fill(now, n + i, from[i * 3], from[i * 3 + 1], from[i * 3 + 2])
      const b = new THREE.BufferAttribute(now, size, a.normalized)
      return b
    }
  const mean = (size: number) => (o: TypedArray, i: number, a: number, b: number) => {
    for (let k = 0; k < size; k++) o[i * size + k] = (o[a * size + k] + o[b * size + k]) / 2
  }
  const next = new THREE.BufferGeometry()
  next.setIndex(new THREE.BufferAttribute(total > 65535 ? Uint32Array.from(out) : Uint16Array.from(out), 1))
  for (const [name, a] of Object.entries(at)) {
    if (name === 'skinIndex' || name === 'skinWeight') continue
    const size = a.itemSize,
      plain = a instanceof THREE.InterleavedBufferAttribute || a.array.length !== n * size ? a.clone() : a
    next.setAttribute(
      name,
      grown(
        plain,
        size,
        name === 'position'
          ? (o, i, ...edge) => {
              for (let k = 0; k < 3; k++) o[i * 3 + k] = place[edge[2] + k]
            }
          : name === 'normal'
            ? (o, i: number, a1: number, b1: number) => {
                let dot = 0,
                  far = 1e-12
                for (let k = 0; k < 3; k++) {
                  ends[k] = p[b1 * 3 + k] - p[a1 * 3 + k]
                  dot += ends[k] * (nr[a1 * 3 + k] + nr[b1 * 3 + k])
                  far += ends[k] * ends[k]
                }
                const v = (2 * dot) / far
                let l = 0
                const h = [0, 0, 0]
                for (let k = 0; k < 3; k++) {
                  h[k] = nr[a1 * 3 + k] + nr[b1 * 3 + k] - v * ends[k]
                  l += h[k] * h[k]
                }
                l = Math.sqrt(l) || 1
                let s = 0
                for (let k = 0; k < 3; k++) {
                  h[k] = 0.25 * (nr[a1 * 3 + k] + nr[b1 * 3 + k]) + (0.5 * h[k]) / l
                  s += h[k] * h[k]
                }
                s = Math.sqrt(s) || 1
                for (let k = 0; k < 3; k++) o[i * 3 + k] = h[k] / s
              }
            : mean(size),
      ),
    )
  }
  const si = at.skinIndex.array,
    sw = at.skinWeight.array,
    SI = arrayLike(si, total * 4),
    SW = new Float32Array(total * 4)
  SI.set(si)
  SW.set(sw)
  for (let i = 0; i < more; i++) {
    const a = from[i * 3],
      b = from[i * 3 + 1],
      js: number[] = [],
      ws: number[] = []
    for (const v of [a, b])
      for (let k = 0; k < 4; k++) {
        const w = sw[v * 4 + k] / 2
        if (w <= 0) continue
        const j = si[v * 4 + k],
          q = js.indexOf(j)
        if (q < 0) {
          js.push(j)
          ws.push(w)
        } else ws[q] += w
      }
    const rank = js
      .map((_, k) => k)
      .sort((x, y) => ws[y] - ws[x] || js[x] - js[y])
      .slice(0, 4)
    let s = 0
    for (const k of rank) s += ws[k]
    rank.forEach((k, q) => {
      SI[(n + i) * 4 + q] = js[k]
      SW[(n + i) * 4 + q] = ws[k] / (s || 1)
    })
  }
  next.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4))
  next.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4))
  next.morphTargetsRelative = g.morphTargetsRelative
  for (const [name, list] of Object.entries(g.morphAttributes))
    Object.assign(next.morphAttributes, { [name]: list.map((a) => grown(a, a.itemSize, mean(a.itemSize))) })
  g.dispose()
  part.geometry = next
  part.twin = weld(next.attributes.position.array)
  return true
}
