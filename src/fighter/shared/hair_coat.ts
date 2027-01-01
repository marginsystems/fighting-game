import * as THREE from 'three'
import type { TypedArray } from 'three'
import type { SkinOf } from './hair_skin.ts'
import type { BodyPart } from './load.ts'
import type { Chance, Vec3 } from '../../math.ts'
import { clamp, mad } from '../../math.ts'

interface Root {
  tri: number
  bary: number[]
  n: Vec3
}
interface Fibre extends Root {
  rows: number[][]
  ways: Vec3[]
  width: number
  id: number
  long: number
}
interface Base extends Root {
  p: number[]
  flow: Vec3
  thick: number
}

export const ROWS = [0, 0.36, 0.7, 1]
const THIN = [0.8, 1, 0.74, 0.16]

export function morph(part: BodyPart, i: number): TypedArray {
  const target = part.geometry.morphAttributes.position?.[i]
  if (!target) throw new Error(`Missing shape ${i} on ${part.name}`)
  return target.array
}

export class Coat {
  declare readonly skin: SkinOf
  readonly coat: Base[] = []
  readonly tris: number[][] = []
  readonly hairs: Fibre[] = []
  constructor(skin: SkinOf) {
    this.skin = skin
  }
  under(tri: number, bary: number[], p: number[], n: Vec3, flow: Vec3, thick: number): number {
    this.coat.push({ tri, bary, p, n, flow, thick })
    return this.coat.length - 1
  }
  hair(
    tri: number,
    bary: number[],
    rows: number[][],
    ways: Vec3[],
    n: Vec3,
    width: number,
    id: number,
    long: number,
  ): void {
    this.hairs.push({ tri, bary, rows, ways, n, width, id, long })
  }
  build(part: BodyPart, rand: Chance): void {
    const { skin, coat, tris, hairs } = this,
      H = hairs.length,
      nc = coat.length,
      R = ROWS.length,
      per = R * 2 - 1,
      n = nc + H * per
    for (let i = H - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[hairs[i], hairs[j]] = [hairs[j], hairs[i]]
    }
    const P = new Float32Array(n * 3),
      N = new Int8Array(n * 4),
      U = new Uint16Array(n * 2),
      A = new Int8Array(n * 4),
      K = new Uint16Array(n * 4),
      I = new Uint16Array(n * 4),
      W = new Uint8Array(n * 4),
      F = new Float32Array(n * 4),
      M = new Float32Array(n * 4),
      ix = new Uint32Array(tris.length * 3 + H * (R * 2 - 3) * 3)
    const names = new Set<string>()
    for (const t of new Set([...coat, ...hairs].map((x) => x.tri)))
      for (const j of skin.T[t]) {
        const [q, i] = skin.from[j]
        ;(q.shapes || []).forEach((s, k) => {
          const d = morph(q, k)
          if (Math.abs(d[i * 3]) + Math.abs(d[i * 3 + 1]) + Math.abs(d[i * 3 + 2]) > 1e-4) names.add(s)
        })
      }
    const shapes = [...names],
      S = shapes.map(() => new Float32Array(n * 3))
    const marks = (v: number, tri: number, b: number[]) => {
      const t = skin.T[tri]
      let big = 0
      for (let k = 1; k < 3; k++) if (b[k] > b[big]) big = k
      if (!shapes.length) {
        const [q, i] = skin.from[t[0]],
          si = q.geometry.attributes.skinIndex.array,
          sw = q.geometry.attributes.skinWeight.array
        if (
          sw[i * 4] > 0.998 &&
          [t[1], t[2]].every((j) => {
            const [r, h] = skin.from[j],
              g = r.geometry.attributes
            return g.skinIndex.array[h * 4] === si[i * 4] && g.skinWeight.array[h * 4] > 0.998
          })
        ) {
          I[v * 4] = si[i * 4]
          W[v * 4] = 255
          for (let k = 0; k < 3; k++) {
            const [r, h] = skin.from[t[k]],
              g = r.geometry.attributes,
              fl = g.flesh.array
            for (let j = 0; j < 4; j++) F[v * 4 + j] += fl[h * 4 + j] * b[k]
            if (k === big) for (let j = 0; j < 4; j++) M[v * 4 + j] = g.muscle.array[h * 4 + j]
          }
          return
        }
      }
      const sum = new Map<number, number>()
      for (let k = 0; k < 3; k++) {
        const [q, i] = skin.from[t[k]],
          g = q.geometry.attributes,
          si = g.skinIndex.array,
          sw = g.skinWeight.array
        for (let j = 0; j < 4; j++)
          if (sw[i * 4 + j] > 0) sum.set(si[i * 4 + j], (sum.get(si[i * 4 + j]) || 0) + sw[i * 4 + j] * b[k])
        for (let j = 0; j < 4; j++) F[v * 4 + j] += g.flesh.array[i * 4 + j] * b[k]
        if (k === big) for (let j = 0; j < 4; j++) M[v * 4 + j] = g.muscle.array[i * 4 + j]
      }
      const top = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4)
      let all = 0
      for (const x of top) all += x[1]
      let left = 255
      for (let j = top.length - 1; j >= 0; j--) {
        const w = j ? Math.round((top[j][1] / all) * 255) : left
        I[v * 4 + j] = top[j][0]
        W[v * 4 + j] = w
        left -= w
      }
      shapes.forEach((s, x) => {
        for (let k = 0; k < 3; k++) {
          const [q, i] = skin.from[t[k]],
            j = q.dict?.[s]
          if (j === undefined) continue
          const d = morph(q, j)
          for (let c = 0; c < 3; c++) S[x][v * 3 + c] += d[i * 3 + c] * b[k]
        }
      })
    }
    const same = (v: number, w: number) => {
      for (let j = 0; j < 4; j++) {
        I[v * 4 + j] = I[w * 4 + j]
        W[v * 4 + j] = W[w * 4 + j]
        F[v * 4 + j] = F[w * 4 + j]
        M[v * 4 + j] = M[w * 4 + j]
      }
      for (const s of S) for (let c = 0; c < 3; c++) s[v * 3 + c] = s[w * 3 + c]
    }
    const put = (
      v: number,
      p: ArrayLike<number>,
      nn: number[],
      u: number,
      t: number,
      way: Vec3,
      side: number,
      w: number,
      kind: number,
      chance_: number,
      long: number,
    ) => {
      P.set(p, v * 3)
      for (let c = 0; c < 3; c++) {
        N[v * 4 + c] = Math.round(clamp(nn[c], -1, 1) * 127)
        A[v * 4 + c] = Math.round(clamp(way[c], -1, 1) * 127)
      }
      A[v * 4 + 3] = side * 127
      U[v * 2] = Math.round(clamp(u) * 65535)
      U[v * 2 + 1] = Math.round(clamp(t) * 65535)
      K[v * 4] = Math.round(clamp(w / 0.0005) * 65535)
      K[v * 4 + 1] = kind * 65535
      K[v * 4 + 2] = Math.round(clamp(chance_) * 65535)
      K[v * 4 + 3] = Math.round(clamp(long / 0.02) * 65535)
    }
    coat.forEach((x, v: number) => {
      put(v, mad(x.p, x.n, 0.00022), x.n, x.thick, 0, x.flow, 0, 0, 0, 0, 0)
      marks(v, x.tri, x.bary)
    })
    let o = 0
    for (const t of tris) {
      ix[o++] = t[0]
      ix[o++] = t[1]
      ix[o++] = t[2]
    }
    hairs.forEach((h, k: number) => {
      const v = nc + k * per
      marks(v, h.tri, h.bary)
      for (let r = 0; r < R; r++)
        for (let s = 0; s < (r === R - 1 ? 1 : 2); s++) {
          const w = v + r * 2 + s
          put(
            w,
            h.rows[r],
            h.n,
            h.id,
            ROWS[r],
            h.ways[r],
            r === R - 1 ? 0 : s * 2 - 1,
            h.width * THIN[r],
            1,
            h.id,
            h.long,
          )
          if (w !== v) same(w, v)
        }
      for (let r = 0; r < R - 1; r++) {
        const a = v + r * 2
        ix[o++] = a
        ix[o++] = a + 1
        ix[o++] = a + 2
        if (r < R - 2) {
          ix[o++] = a + 1
          ix[o++] = a + 3
          ix[o++] = a + 2
        }
      }
    })
    const g = new THREE.BufferGeometry(),
      set = (name: string, a: TypedArray, k: number, unit_?: boolean) =>
        g.setAttribute(name, new THREE.BufferAttribute(a, k, unit_))
    set('position', P, 3)
    set('normal', N, 4, true)
    set('uv', U, 2, true)
    set('along', A, 4, true)
    set('hair', K, 4, true)
    set('skinIndex', I, 4)
    set('skinWeight', W, 4, true)
    set('flesh', F, 4)
    set('muscle', M, 4)
    g.setIndex(new THREE.BufferAttribute(ix, 1))
    if (shapes.length) {
      g.morphTargetsRelative = true
      g.morphAttributes.position = S.map((s) => new THREE.BufferAttribute(s, 3))
    }
    part.geometry = g
    part.shapes = shapes.length ? shapes : null
    part.dict = shapes.length ? Object.fromEntries(shapes.map((s, i) => [s, i])) : null
    part.grown = { coat: tris.length * 3, per: (R * 2 - 3) * 3, count: H }
  }
}
