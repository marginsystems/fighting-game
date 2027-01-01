import type { BodyPart } from '../shared/load.ts'
import type { PaintActor } from './paint.ts'
import { indices } from '../shared/load.ts'
import { clamp } from '../../math.ts'

const ROUNDS = 14,
  FADE = 0.86,
  MOST = 0.45,
  REACH = 2

export function mendSeams(
  part: Pick<BodyPart, 'geometry' | 'twin'>,
  { data, size }: PaintActor['shares'],
): Float32Array {
  const g = part.geometry,
    U = g.attributes.uv.array,
    I = indices(g),
    n = U.length / 2,
    id = part.twin.id,
    out = new Float32Array(n * 3),
    fixed = new Uint8Array(n),
    places: number[][] = Array.from({ length: part.twin.count }, () => [])
  for (const i of new Set(I)) places[id[i]].push(i)
  const tone = (i: number) => {
    const c = [0, 0, 0],
      x = Math.floor(U[i * 2] * size),
      y = Math.floor(U[i * 2 + 1] * size)
    for (let b = -REACH; b <= REACH; b++)
      for (let a = -REACH; a <= REACH; a++) {
        const k = (clamp(y + b, 0, size - 1) * size + clamp(x + a, 0, size - 1)) * 4
        for (let j = 0; j < 3; j++) c[j] += (data[k + j] / 255) ** 2.2
      }
    return c.map((v) => v / (REACH * 2 + 1) ** 2 + 1e-4)
  }
  for (const all of places) {
    if (!all.some((i) => Math.hypot(U[i * 2] - U[all[0] * 2], U[i * 2 + 1] - U[all[0] * 2 + 1]) > 0.004)) continue
    const own = all.map(tone),
      mid = [0, 1, 2].map((j) => own.reduce((s, c) => s + Math.log(c[j]), 0) / own.length),
      f = own.map((c) => c.map((v, j) => mid[j] - Math.log(v)))
    if (f.some((c) => c.some((v) => Math.abs(v) > MOST))) continue
    all.forEach((i, k) => {
      out.set(f[k], i * 3)
      fixed[i] = 1
    })
  }
  const near = Array.from({ length: n }, () => new Set<number>())
  for (let t = 0; t < I.length; t += 3)
    for (let k = 0; k < 3; k++) {
      near[I[t + k]].add(I[t + ((k + 1) % 3)])
      near[I[t + k]].add(I[t + ((k + 2) % 3)])
    }
  const old = new Float32Array(out.length)
  for (let r = 0; r < ROUNDS; r++) {
    old.set(out)
    for (let i = 0; i < n; i++)
      if (!fixed[i] && near[i].size)
        for (let j = 0; j < 3; j++) {
          let s = 0
          for (const q of near[i]) s += old[q * 3 + j]
          out[i * 3 + j] = (s / near[i].size) * FADE
        }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.exp(out[i]) - 1
  return out
}
