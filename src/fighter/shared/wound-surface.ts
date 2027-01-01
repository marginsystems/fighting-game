import type { BufferGeometry, TypedArray } from 'three'
import { indices, type Weld, type BodyPart } from './load.ts'
import { len, cross, sub, dot, type Vec3 } from '../../math.ts'

interface TriangleFrame {
  x1: number
  x2: number
  y2: number
  m: [number, number, number, number]
}
interface Surface {
  ix: TypedArray
  near: Int32Array
  p: TypedArray
  wear: TypedArray
  first: Int32Array
  frame: (triangle: number) => TriangleFrame
  n: TypedArray
  si: TypedArray
  sw: TypedArray
}
export interface Skin extends Surface {
  part: BodyPart
  nose?: Vec3 | null
}

export function metres(g: BufferGeometry): number {
  const p = g.attributes.position.array,
    t = g.attributes.wear.array,
    ix = indices(g)
  let a = 0,
    b = 0
  for (let i = 0; i < ix.length; i += 3) {
    const x = ix[i] * 3,
      y = ix[i + 1] * 3,
      z = ix[i + 2] * 3,
      u = ix[i] * 2,
      v = ix[i + 1] * 2,
      w = ix[i + 2] * 2
    a += len(
      cross(
        [p[y] - p[x], p[y + 1] - p[x + 1], p[y + 2] - p[x + 2]],
        [p[z] - p[x], p[z + 1] - p[x + 1], p[z + 2] - p[x + 2]],
      ),
    )
    b += Math.abs((t[v] - t[u]) * (t[w + 1] - t[u + 1]) - (t[w] - t[u]) * (t[v + 1] - t[u + 1]))
  }
  return b > 1e-9 ? Math.sqrt(a / b) : 1
}
export function shared(t: Float32Array, ix: TypedArray, n = 192): boolean {
  const seen = new Uint8Array(n * n)
  let once = 0,
    twice = 0
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 2,
      b = ix[i + 1] * 2,
      c = ix[i + 2] * 2,
      ax = t[a] * n,
      ay = t[a + 1] * n,
      bx = t[b] * n,
      by = t[b + 1] * n,
      cx = t[c] * n,
      cy = t[c + 1] * n,
      det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (Math.abs(det) < 1e-9) continue
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y < Math.min(n, Math.max(ay, by, cy)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x < Math.min(n, Math.max(ax, bx, cx)); x++) {
        const X = x + 0.5,
          Y = y + 0.5,
          u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / det,
          v = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / det
        if (u < 0 || v < 0 || u + v >= 1) continue
        if (seen[y * n + x]++) twice++
        else once++
      }
  }
  return twice > once * 0.12
}
export function surface(g: BufferGeometry, { id, count }: Weld): Surface {
  const ix = indices(g),
    near = new Int32Array(ix.length).fill(-1),
    edges = new Map<number, number>(),
    p = g.attributes.position.array,
    wear = g.attributes.wear.array,
    first = new Int32Array(p.length / 3).fill(-1),
    frames = new Map<number, TriangleFrame>()
  for (let i = 0; i < ix.length; i++) {
    const t = i - (i % 3),
      a = id[ix[i]],
      b = id[ix[t + ((i + 1) % 3)]]
    edges.set(a * count + b, i)
    if (first[ix[i]] < 0) first[ix[i]] = i
  }
  for (let i = 0; i < ix.length; i++) {
    const t = i - (i % 3),
      j = edges.get(id[ix[t + ((i + 1) % 3)]] * count + id[ix[i]])
    if (j !== undefined) near[i] = j
  }
  const frame = (t: number) => {
    let F = frames.get(t)
    if (F) return F
    const [a, b, c] = [ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]],
      at = (i: number) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]],
      e1 = sub(at(b), at(a)),
      e2 = sub(at(c), at(a)),
      x1 = len(e1) || 1e-6,
      x = e1.map((v) => v / x1),
      x2 = dot(e2, x),
      y2 =
        len(
          sub(
            e2,
            x.map((v) => v * x2),
          ),
        ) || 1e-6
    const ux = (wear[b * 2] - wear[a * 2]) / x1,
      vx = (wear[b * 2 + 1] - wear[a * 2 + 1]) / x1,
      uy = (wear[c * 2] - wear[a * 2] - ux * x2) / y2,
      vy = (wear[c * 2 + 1] - wear[a * 2 + 1] - vx * x2) / y2
    F = { x1, x2, y2, m: [ux, vx, uy, vy] }
    frames.set(t, F)
    return F
  }
  return {
    ix,
    near,
    p,
    wear,
    first,
    frame,
    n: g.attributes.normal.array,
    si: g.attributes.skinIndex.array,
    sw: g.attributes.skinWeight.array,
  }
}
