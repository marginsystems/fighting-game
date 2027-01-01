import type { Vec3 } from '../../math.ts'
import type { BodyPart } from '../shared/load.ts'
import type { Eye, Lids } from '../shared/face.ts'
import type { BufferAttribute, TypedArray } from 'three'
import * as THREE from 'three'
import { indices, weld, smoothNormals } from '../shared/load.ts'
import { refine } from '../shared/refine.ts'
import { lidAt } from '../shared/hair_skin.ts'
import { SHAPES } from '../shared/face.ts'
import { clamp, smooth, lerp, mix3 as mix } from '../../math.ts'

interface ToothColumn {
  s: number
  k: number
  j: number
  u: number
}
type Movements = Record<string, number[]>
const MOUTH = ['jaw', 'smile', 'snarl', 'mouth_wide', 'lips_tight']
const OPEN = 0.235,
  REST = 0.115
const UPPER = {
    wide: [8.4, 6.6, 7.6, 7, 6.8, 9.6, 9],
    high: [10, 8.7, 9.7, 8.2, 7.6, 7, 6.5],
    edge: [0, -0.6, 0.2, -0.4, -0.5, -0.6, -0.6],
  },
  LOWER = {
    wide: [5.4, 5.9, 6.8, 7, 7.1, 10.4, 10],
    high: [8.2, 8.4, 9.4, 8.2, 7.6, 7, 6.5],
    edge: [0, 0, 0.5, -0.2, -0.3, -0.4, -0.4],
  }
const SIDE = [
  [-0.75, -0.4],
  [-0.1, 0.1],
  [0.15, 0.5],
  [0.45, 0.85],
  [0.75, 0.7],
  [0.95, 0.25],
  [1, -0.6],
  [0.9, -1.7],
  [0.5, -2.8],
  [0, -4.2],
  [-0.6, -5.5],
]

function lipsOf(at: (i: number) => Vec3, tri: number[], eyes: Eye[], e: number) {
  const seen = new Map<string, number>(),
    next = new Map<number, number[]>(),
    mid = (eyes[0].mid[2] + eyes[1].mid[2]) / 2,
    y = eyes[0].mid[1],
    x = eyes[0].mid[0]
  const near = (i: number) => {
    const p = at(i)
    return p[0] > x - e && p[1] < y - 1.2 * e && p[1] > y - 3 * e && Math.abs(p[2] - mid) < 1.4 * e
  }
  for (let t = 0; t < tri.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = tri[t + k],
        b = tri[t + ((k + 1) % 3)]
      if (a === b || !near(a) || !near(b)) continue
      const s = a < b ? a + '_' + b : b + '_' + a
      seen.set(s, (seen.get(s) || 0) + 1)
    }
  for (const [s, n] of seen)
    if (n === 1) {
      const [a, b] = s.split('_').map(Number)
      for (const [i, j] of [
        [a, b],
        [b, a],
      ])
        next.set(i, [...(next.get(i) || []), j])
    }
  let best: number[] | null = null
  const done = new Set<number>()
  for (const first of next.keys()) {
    if (done.has(first)) continue
    const ring = [first]
    done.add(first)
    let here = first
    for (;;) {
      const to = next.get(here)?.find((j) => !done.has(j))
      if (to === undefined) break
      done.add(to)
      ring.push(to)
      here = to
    }
    if (ring.length > 7 && (!best || ring.length > best.length)) best = ring
  }
  if (!best) return null
  const z = best.map((i) => at(i)[2]),
    lo = z.indexOf(Math.min(...z))
  best = [...best.slice(lo), ...best.slice(0, lo)]
  const hi = best.map((i) => at(i)[2]).reduce((m, v, i, all) => (v > all[m] ? i : m), 0)
  const one = best.slice(1, hi),
    two = best.slice(hi + 1),
    high = (l: number[]) => l.reduce((s, i) => s + at(i)[1], 0) / Math.max(1, l.length)
  if (!one.length || !two.length) return null
  const firstAbove = high(one) > high(two)
  return {
    ring: best,
    upper: firstAbove ? one : two,
    lower: firstAbove ? two : one,
    left: best[0],
    right: best[hi],
  }
}

export function* faceOf(
  parts: BodyPart[],
  eyes: Eye[],
  lids: (Lids | null)[],
  head: number | undefined,
  name: string,
): Generator<undefined, BodyPart | null> {
  const skin = parts.find((p) => p.kind === 'skin')
  if (!skin || eyes.length < 2 || head === undefined || eyes[0].mid[2] === eyes[1].mid[2]) return null
  if (lids.every(Boolean))
    refine(skin, {
      turn: 0,
      least: 0.0011,
      rounds: 2,
      only: (x: number, y: number, z: number) =>
        eyes.some(({ mid, r }) => x > mid[0] - 0.1 * r && Math.hypot(x - mid[0], y - mid[1], z - mid[2]) < 1.8 * r),
    })
  yield
  const g = skin.geometry,
    P = g.attributes.position.array,
    ix = indices(g),
    n = P.length / 3,
    w = weld(P),
    first = new Int32Array(w.count).fill(-1)
  if (!(P instanceof Float32Array)) throw new TypeError('Expected float positions for the face')
  for (let i = 0; i < n; i++) if (first[w.id[i]] < 0) first[w.id[i]] = i
  const at = (j: number): Vec3 => {
      const i = first[j] * 3
      return [P[i], P[i + 1], P[i + 2]]
    },
    tri = Array.from(ix, (i) => w.id[i]),
    e = Math.abs(eyes[0].mid[2] - eyes[1].mid[2]) / 2,
    lips = lipsOf(at, tri, eyes, e)
  if (!lips) return null
  const z0 = (at(lips.left)[2] + at(lips.right)[2]) / 2,
    middle = (l: number[]) =>
      at(l.reduce((m: number, i: number) => (Math.abs(at(i)[2] - z0) < Math.abs(at(m)[2] - z0) ? i : m))),
    up = middle(lips.upper),
    low = middle(lips.lower),
    y0 = (up[1] + low[1]) / 2,
    corner = [
      (at(lips.left)[0] + at(lips.right)[0]) / 2,
      (at(lips.left)[1] + at(lips.right)[1]) / 2,
      (at(lips.right)[2] - at(lips.left)[2]) / 2,
    ]
  let x0 = 0
  for (let i = 0; i < n; i++)
    if (Math.abs(P[i * 3 + 2] - z0) < 0.15 * e && Math.abs(P[i * 3 + 1] - y0) < 0.4 * e) x0 = Math.max(x0, P[i * 3])
  const side = corner[2] / e,
    drop = (corner[1] - y0) / e,
    here = (p: number[]) => [Math.abs(p[2] - z0) / e, (p[1] - y0) / e, (p[0] - x0) / e],
    hinge = [x0 - 3.1 * e, y0 + 0.9 * e]
  const turn = (p: number[], k = 1) => {
    const c = Math.cos(OPEN) - 1,
      s = Math.sin(OPEN),
      x = p[0] - hinge[0],
      y = p[1] - hinge[1]
    return [(x * c + y * s) * k, (y * c - x * s) * k, 0]
  }

  const own = new Float32Array(w.count).fill(0.5),
    fixed = new Uint8Array(w.count),
    ways: number[][] = Array.from({ length: w.count }, () => []),
    inside = new Uint8Array(w.count)
  for (let j = 0; j < w.count; j++) {
    const [a, v, f] = here(at(j))
    if (f < -2.6 || v < -2.6 || v > 1.8) {
      fixed[j] = 1
      own[j] = v < 0 ? 1 : 0
      continue
    }
    inside[j] = 1
    const line = drop * Math.min(1, (a / side) ** 2),
      wide = 0.34 + 0.5 * Math.max(0, a - side)
    if (v > line + wide) {
      fixed[j] = 1
      own[j] = 0
    } else if (v < line - wide) {
      fixed[j] = 1
      own[j] = 1
    }
  }
  for (const j of lips.upper) {
    fixed[j] = 1
    own[j] = 0
  }
  for (const j of lips.lower) {
    fixed[j] = 1
    own[j] = 1
  }
  for (let t = 0; t < tri.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = tri[t + k],
        b = tri[t + ((k + 1) % 3)]
      if (a !== b && inside[a]) ways[a].push(b)
      if (a !== b && inside[b]) ways[b].push(a)
    }
  const loose: number[] = []
  for (let j = 0; j < w.count; j++) if (!fixed[j] && ways[j].length) loose.push(j)
  for (let r = 0; r < 260; r++) {
    if (r % 40 === 0) yield
    for (const j of loose) {
      let s = 0
      for (const k of ways[j]) s += own[k]
      own[j] = s / ways[j].length
    }
  }

  const si = g.attributes.skinIndex,
    sw = g.attributes.skinWeight,
    held = (i: number) => {
      let k = 0
      for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === head) k += sw.getComponent(i, c)
      return smooth(0.15, 0.7, k)
    },
    jawOf = (i: number, v: number, f: number) =>
      own[w.id[i]] * lerp(smooth(-2.4, -1.15, f), smooth(-3.2, -2.2, f), smooth(-1.5, -0.97, v)) * held(i)
  for (let i = 0; i < n; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]],
      [, v, f] = here(p)
    if (f < -3.4 || v < -3) continue
    const t = turn(p, -REST * jawOf(i, v, f))
    P[i * 3] += t[0]
    P[i * 3 + 1] += t[1]
  }

  const nr = g.attributes.normal.array,
    P0 = (i: number, d: number[]) =>
      (nr[i * 3] * d[0] + nr[i * 3 + 1] * d[1] + nr[i * 3 + 2] * d[2]) / Math.hypot(...d),
    D = Object.fromEntries(SHAPES.map((s) => [s, new Float32Array(n * 3)]))
  for (let i = 0; i < n; i++) {
    if (i % 2000 === 0) yield
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]],
      [a, v, f] = here(p)
    if (f < -3.4 || v < -3) continue
    const mine = held(i),
      hold = mine * smooth(-2.7, -1.8, f)
    if (mine <= 0) continue
    const L = own[w.id[i]],
      U = 1 - L,
      s = clamp((p[2] - z0) / (0.25 * e), -1, 1),
      G = (a1: number, v1: number, ra: number, rv: number) => Math.exp(-(((a - a1) / ra) ** 2) - ((v - v1) / rv) ** 2),
      put = (shape: string, x: number, y: number, z: number) => {
        const d = D[shape],
          m = hold * e
        d[i * 3] += x * m
        d[i * 3 + 1] += y * m
        d[i * 3 + 2] += z * s * m
      }
    for (const [q, { mid, r }] of eyes.entries()) {
      const l = lids[q]
      if (!l) continue
      const d = [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]],
        far = Math.hypot(...d)
      if (!far || far > 2.1 * r || d[0] < -0.1 * r) continue
      const way = Math.sign(mid[2]) || 1,
        aside = Math.atan2(d[2] * way, d[0]),
        lift = Math.asin(d[1] / far),
        [lo, hi] = lidAt(l, aside),
        line = lerp(lo, hi, 0.14),
        on =
          smooth(l.from - 0.3, l.from - 0.02, aside) *
          smooth(l.to + 0.3, l.to + 0.02, aside) *
          smooth(0.02, 0.24, hi - lo)
      const inner = P0(i, d) < -0.05,
        fold = 0.4
      let to: number,
        out = far
      if (lift > (lo + hi) / 2) {
        const t = clamp((lift - hi) / fold)
        to = lift > hi + fold ? lift : lerp(line, hi + fold, t ** 0.85)
        out = lerp(inner ? 1.03 * r : 1.075 * r, far, smooth(0.3, 1, t))
        if (lift > hi + fold) out = far
      } else {
        const t = clamp((lo - lift) / 0.4)
        to = lift + (line - lo) * (1 - smooth(0, 1, t))
      }
      const D_ = D[mid[2] > 0 ? 'blinkR' : 'blinkL'],
        flat = out * Math.cos(to)
      const e_ = [flat * Math.cos(aside), out * Math.sin(to), flat * Math.sin(aside) * way]
      for (let m = 0; m < 3; m++) D_[i * 3 + m] += (e_[m] - d[m]) * on
    }
    const t = turn(p, jawOf(i, v, f))
    for (let c = 0; c < 3; c++) D.jaw[i * 3 + c] += t[c]
    const lip = G(side, drop, 0.42, 0.42)
    put('jaw', -0.02 * lip, 0.09 * U * G(0, 0.2, 0.55, 0.32), -0.1 * lip)
    put(
      'mouth_wide',
      -0.07 * lip,
      -0.05 * G(side + 0.05, drop, 0.4, 0.35) + 0.06 * U * G(0, 0.2, 0.6, 0.25) - 0.09 * L * G(0, -0.2, 0.6, 0.28),
      0.21 * lip,
    )
    put(
      'smile',
      -0.05 * lip + 0.07 * G(1.05, 0.95, 0.5, 0.45),
      0.15 * G(side + 0.05, drop, 0.42, 0.42) + 0.07 * G(1.05, 0.95, 0.5, 0.45),
      0.13 * lip,
    )
    const fold = G(0.95, 0.85, 0.45, 0.45)
    put(
      'snarl',
      0.02 * U * G(0.38, 0.25, 0.4, 0.35) + 0.08 * fold,
      0.22 * U * G(0.42, 0.2, 0.4, 0.34) +
        0.1 * G(0.45, 0.82, 0.3, 0.3) +
        0.1 * fold +
        0.05 * G(1, 1.72, 0.5, 0.2) -
        0.06 * L * G(0.3, -0.2, 0.45, 0.28),
      0.035 * G(0.45, 0.82, 0.3, 0.3),
    )
    put(
      'brow_down',
      0.05 * G(0.25, 2.5, 0.4, 0.4),
      -0.17 * G(0.35, 2.6, 0.55, 0.45) - 0.08 * G(1.25, 2.6, 0.6, 0.4) - 0.05 * G(1, 2.18, 0.6, 0.22),
      -0.07 * G(0.5, 2.55, 0.45, 0.45),
    )
    put('brow_up', 0, 0.16 * G(0.9, 2.7, 0.95, 0.5) + 0.04 * G(1, 2.18, 0.6, 0.2), 0)
    put('cheek_puff', 0.05 * G(1.1, 0.2, 0.5, 0.6), 0, 0.1 * G(1.1, 0.2, 0.5, 0.6))
    put(
      'lips_tight',
      -0.05 * G(0, 0, 0.75, 0.28),
      -0.035 * U * G(0, 0.15, 0.7, 0.24) + 0.045 * L * G(0, -0.15, 0.7, 0.3) + 0.02 * L * G(0, -0.9, 0.5, 0.4),
      -0.03 * lip,
    )
  }
  const base = smoothNormals(P, ix, w),
    shape = (d: Float32Array) => {
      const q = new Float32Array(n * 3)
      for (let i = 0; i < q.length; i++) q[i] = P[i] + d[i]
      const N = smoothNormals(q, ix, w)
      for (let i = 0; i < q.length; i++) N[i] -= base[i]
      return new THREE.BufferAttribute(N, 3)
    }
  wear(
    skin,
    SHAPES,
    SHAPES.map((s) => D[s]),
    SHAPES.map((s) => shape(D[s])),
  )

  const V: number[] = [],
    T: number[] = [],
    I: number[] = [],
    M: Movements = Object.fromEntries(MOUTH.map((s) => [s, []])),
    B: (number | null)[] = [],
    add = (p: number[], uv: number[], moves: Movements = {}, bone: number | null = null) => {
      V.push(...p)
      T.push(...uv)
      for (const s of MOUTH) M[s].push(...(moves[s] || [0, 0, 0]))
      B.push(bone)
      return V.length / 3 - 1
    }
  const net = (rows: number, cols: number, id: (row: number, column: number) => number, closed = false) => {
    for (let r = 0; r + 1 < rows; r++)
      for (let c = 0; c + (closed ? 0 : 1) < cols; c++) {
        const d = (c + 1) % cols,
          q = [id(r, c), id(r, d), id(r + 1, d), id(r + 1, c)]
        I.push(q[0], q[1], q[2], q[0], q[2], q[3])
      }
  }
  const facing = (from: number, want: (point: number[]) => number[], front: (i: number) => boolean = () => true) => {
    let s = 0
    for (let t = from; t < I.length; t += 3) {
      if (!front(I[t]) || !front(I[t + 1]) || !front(I[t + 2])) continue
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map((i: number) => V.slice(i * 3, i * 3 + 3)),
        u = b.map((x: number, k) => x - a[k]),
        v = c.map((x: number, k) => x - a[k]),
        N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        o = want(a)
      s += N[0] * o[0] + N[1] * o[1] + N[2] * o[2]
    }
    if (s < 0)
      for (let t = from; t < I.length; t += 3) {
        const k = I[t + 1]
        I[t + 1] = I[t + 2]
        I[t + 2] = k
      }
  }
  const m1 = e / 31,
    bite = y0 - 1.2 * m1
  const arch = (
    set: typeof UPPER,
    front: number,
    deep: number,
    wide: number,
    edge: number,
    way: number,
    moves: (q: number[]) => Movements,
  ) => {
    const len = [0],
      pts = 400
    let q = [0, 0]
    for (let i = 1; i <= pts; i++) {
      const f = ((i / pts) * Math.PI) / 2,
        r = [deep * (1 - Math.cos(f)), wide * Math.sin(f)]
      len.push(len[i - 1] + Math.hypot(r[0] - q[0], r[1] - q[1]))
      q = r
    }
    const on = (s: number) => {
      const l = Math.min(Math.abs(s), len[pts])
      let i = 1
      while (i < pts && len[i] < l) i++
      const f = (((i - 1 + (l - len[i - 1]) / (len[i] - len[i - 1])) / pts) * Math.PI) / 2,
        c = Math.cos(f),
        t = Math.sin(f),
        N = [c / deep, t / wide],
        k = Math.hypot(...N)
      return { p: [front - deep * (1 - c), wide * t * Math.sign(s)], out: [N[0] / k, (N[1] / k) * Math.sign(s)] }
    }
    const STEP = 6,
      cols: ToothColumn[] = [],
      teeth = set.wide.length
    for (const side of [-1, 1]) {
      const list: ToothColumn[] = []
      let s0 = 0
      for (let k = 0; k < teeth; k++) {
        for (let j = k ? 1 : 0; j <= STEP; j++)
          list.push({
            s: (s0 + (j / STEP) * set.wide[k] * m1) * side,
            k,
            j: j / STEP,
            u: 0.5 + (side * (k + j / STEP)) / (2 * teeth),
          })
        s0 += set.wide[k] * m1
      }
      if (side < 0) {
        list.reverse()
        list.pop()
      }
      cols.push(...list)
    }
    const from = I.length,
      start = V.length / 3
    for (const { s, k, j, u } of cols) {
      const { p, out } = on(s),
        t = Math.abs(2 * j - 1),
        full = 1 - t ** 3.2,
        h = set.high[k] * m1
      for (const [y, o] of SIDE) {
        const cut = y > 0.6 ? (k === 2 ? 0.15 * t ** 1.3 : 0.07 * t ** 4) * smooth(0.6, 1, y) : 0,
          stand = (y > -0.05 && y < 0.97 ? lerp(-0.75, o, full) : o) * m1,
          q = [p[0] + out[0] * stand, edge + way * (set.edge[k] * m1 + (y - cut - 1) * h), z0 + p[1] + out[1] * stand]
        add(q, [u, 0.02 + 0.44 * clamp((y + 0.75) / 1.75)], moves(q))
      }
    }
    const R = SIDE.length
    net(cols.length, R, (c: number, r) => start + c * R + r)
    facing(
      from,
      (a) => [a[0] - (front - deep), 0, a[2] - z0],
      (i: number) => (i - start) % R < 5,
    )
  }
  const still = () => ({}),
    jaw = (q: number[]) => ({ jaw: turn(q) }),
    gum = Math.min(up[0], low[0]) - 2.2 * m1
  arch(UPPER, gum, 41 * m1, 24.4 * m1, bite - 2.2 * m1, -1, still)
  arch(LOWER, gum - 2.6 * m1, 39 * m1, 22.4 * m1, bite - 0.6 * m1, 1, jaw)

  const loop = lips.ring,
    xl = (up[0] + low[0]) / 2,
    bend = (xl - corner[0]) / corner[2] ** 2,
    RINGS = [
      [-1.3, corner[2] / m1 + 4, 6.5, 6, 1],
      [-8, 29, 17, 16, 1],
      [-26, 29, 21, 19, 0.55],
      [-48, 24, 16, 15, 0.3],
      [-66, 10, 6, 6, 0],
    ],
    from = I.length,
    start = V.length / 3
  const place = loop.map((j: number) => {
    const p = at(j),
      r = clamp((p[2] - z0) / corner[2], -1, 1),
      f = Math.acos(r) * (lips.lower.includes(j) ? -1 : 1)
    return [Math.cos(f), Math.sin(f), j]
  })
  for (const [, , j] of place) {
    const i = first[j],
      moves = Object.fromEntries(MOUTH.map((s) => [s, [0, 1, 2].map((c) => D[s][i * 3 + c])]))
    add(at(j), [0.02, 0.6], moves, i)
  }
  RINGS.forEach(([dx, lat, high, deep, arc], k) => {
    for (const [c, s, j] of place) {
      const z = c * lat * m1,
        q = [xl + dx * m1 - bend * arc * z * z, y0 + s * (s > 0 ? high : deep) * m1, z0 + z],
        i = first[j],
        part = [0.7, 0.25][k] || 0,
        moves = Object.fromEntries(MOUTH.map((n_) => [n_, [0, 1, 2].map((x) => D[n_][i * 3 + x] * part)]))
      moves.jaw = turn(q, smooth(0.35, -0.35, s))
      add(q, [0.02 + (0.94 * (k + 1)) / RINGS.length, 0.6], moves)
    }
  })
  net(RINGS.length + 1, loop.length, (r: number, c) => start + r * loop.length + c, true)
  facing(from, (a) => [0, y0 - a[1], z0 - a[2]])
  {
    const from = I.length,
      last = start + RINGS.length * loop.length,
      end = add([xl - 70 * m1, y0, z0], [0.96, 0.6])
    for (let c = 0; c < loop.length; c++) I.push(last + c, last + ((c + 1) % loop.length), end)
    facing(from, () => [1, 0, 0])
  }
  {
    const from = I.length,
      start = V.length / 3,
      R = 7,
      C = 11,
      mid = [xl - 27 * m1, y0 - 10 * m1]
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++) {
        const f = ((r / (R - 1)) * Math.PI) / 2,
          t = (c / (C - 1)) * 2 - 1,
          wide = Math.cos((t * Math.PI) / 2),
          q = [
            mid[0] + 21 * m1 * Math.sin(f) * (0.55 + 0.45 * wide),
            mid[1] + (8 * Math.cos(f) * wide - 1.2 * Math.exp(-((t / 0.16) ** 2)) * Math.cos(f)) * m1,
            z0 + 18 * m1 * Math.sin((t * Math.PI) / 2),
          ]
        add(q, [r / (R - 1), 0.8 + (0.16 * c) / (C - 1)], jaw(q))
      }
    net(R, C, (r: number, c) => start + r * C + c)
    facing(from, (a) => [a[0] - mid[0], a[1] - mid[1] + 0.02, 0])
  }

  const count = V.length / 3,
    geo = new THREE.BufferGeometry(),
    S = new Uint16Array(count * 4),
    W = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    const source = B[i]
    if (source === null) {
      S[i * 4] = head
      W[i * 4] = 1
    } else
      for (let c = 0; c < 4; c++) {
        S[i * 4 + c] = si.getComponent(source, c)
        W[i * 4 + c] = sw.getComponent(source, c)
      }
  }
  const pos = new Float32Array(V),
    all = weld(pos),
    flat = smoothNormals(pos, I, all)
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(flat, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T), 2))
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4))
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4))
  geo.setIndex(I)
  const part: BodyPart = {
    name: 'teeth_' + name,
    kind: 'teeth',
    geometry: geo,
    twin: all,
    src: { map: null, color: null },
    shapes: null,
    dict: null,
    extras: {},
    map: picture(),
    tooth: [gum, bite],
  }
  wear(
    part,
    MOUTH,
    MOUTH.map((s) => new Float32Array(M[s])),
    MOUTH.map(() => new THREE.BufferAttribute(new Float32Array(count * 3), 3)),
  )
  return part
}
function wear(part: BodyPart, names: string[], places: Float32Array[], normals: BufferAttribute[]) {
  const g = part.geometry
  g.morphTargetsRelative = true
  g.morphAttributes.position = places.map((d: TypedArray) => new THREE.BufferAttribute(d, 3))
  g.morphAttributes.normal = normals
  part.shapes = names
  part.dict = Object.fromEntries(names.map((s, i) => [s, i]))
}

let painted: Uint8Array<ArrayBuffer> | null = null
function picture() {
  const W = 1024,
    H = 128,
    d = painted || new Uint8Array(W * H * 4),
    GUM = [150, 74, 68],
    rand = (i: number) => {
      const x = Math.sin(i * 91.7) * 4373.3
      return x - Math.floor(x)
    }
  if (!painted)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W,
          v = (y + 0.5) / H
        let c: number[]
        if (v < 0.5) {
          const t = u * 14,
            k = Math.floor(t),
            s = Math.abs(2 * (t - k) - 1),
            h = ((v - 0.02) / 0.44) * 1.75 - 0.75,
            far = Math.min(1, Math.abs(k - 6.5) / 6.5),
            tooth = mix(
              mix(
                mix([236, 228, 210], [218, 200, 168], far * 0.5 + 0.22 * rand(k)),
                [204, 176, 138],
                smooth(0.55, 0, h) * 0.5,
              ),
              [58, 32, 27],
              smooth(0.18, 0.72, far) * 0.86,
            ),
            edge = 0.06 + 0.26 * s ** 3
          c = mix(tooth, [92, 52, 40], smooth(0.9, 1, s) * 0.8)
          c = mix(c, mix(GUM, [176, 96, 88], smooth(0, 0.3, edge - h)), smooth(edge + 0.035, edge - 0.035, h))
        } else if (v < 0.74) c = mix([164, 78, 70], [44, 14, 12], smooth(0.05, 0.72, u))
        else
          c = mix(
            mix([184, 98, 90], [140, 64, 58], Math.exp(-(((v - 0.88) / 0.012) ** 2))),
            [70, 28, 26],
            smooth(0.75, 0, u) * 0.8,
          )
        const i = (y * W + x) * 4
        d[i] = c[0]
        d[i + 1] = c[1]
        d[i + 2] = c[2]
        d[i + 3] = 255
      }
  painted = d
  const t = new THREE.DataTexture(d, W, H)
  t.colorSpace = THREE.SRGBColorSpace
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
