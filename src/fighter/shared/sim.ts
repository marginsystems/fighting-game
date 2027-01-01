import type { BodyJoint, BodyPart } from './load.ts'
import type { Human } from '../../anim/bones.ts'
import { requiredJoint } from './joints.ts'
import type { Vec3 } from '../../math.ts'
import { add, sub, rot, qmul, qinv, qbasis, cross, unit, dot, len, clamp } from '../../math.ts'

export interface Feel {
  drag: number
  shape: number
  gap: number
  g: number
  slack: number
  wide?: number
  long?: number
  lift?: number
  short?: number
  back?: number
  most?: number
}
export type SimPlan = Record<string, Partial<Feel>>
type SimJoint = Pick<BodyJoint, 'up' | 'p' | 'name' | 'sim'>
interface Collider {
  bone: number
  r: [number, number]
  home: [Vec3, Vec3]
  long: number
  long2: number
  a: Vec3
  d: Vec3
  now: number[] | null
  was: number[] | null
  place(P: number[][], Q: number[][]): number[]
  mix(u: number): void
}
interface Piece {
  mid?: Float64Array
  order: number[]
  name: string
  kind: keyof typeof FEEL
  feel: Feel
  list: number[]
  rows: number
  cols: number
  n: number
  home: Vec3[]
  anchor: number[]
  above: Int32Array
  below: Int32Array
  left: Int32Array
  right: Int32Array
  row: Int32Array
  down: Float64Array
  side: Float64Array
  reach: Float64Array
  twin: Int32Array
  follows: boolean
  near: number[][]
  x: Float64Array
  v: Float64Array
  o: Float64Array
  from: Float64Array
  to: Float64Array
  top: number[]
}
const STEP = 1 / 200
const FEEL = {
  cloth: { drag: 1.5, shape: 5, gap: 0.014, g: 10.5, slack: 0.35 },
  hair: { drag: 1.1, shape: 14, gap: 0.022, g: 10, slack: 1 },
  chain: { drag: 0.35, shape: 0, gap: 0.012, g: 11.5, slack: 1 },
}
const feelOf = (piece: string): 'chain' | 'hair' | 'cloth' =>
  /chain/.test(piece) ? 'chain' : /braid|hair|tail|lock|strand|beard/.test(piece) ? 'hair' : 'cloth'

export class Sim {
  declare bones: SimJoint[]
  declare pieces: Piece[]
  declare colliders: Collider[]
  declare ready: boolean
  declare t: number
  declare wind: number[]
  constructor(bones: SimJoint[], _skeleton: Human | null, colliders: Collider[], look: SimPlan = {}) {
    this.bones = bones
    this.colliders = colliders
    this.pieces = []
    const by = new Map<string, { i: number; sim: NonNullable<SimJoint['sim']> }[]>()
    bones.forEach(({ sim }, i) => {
      if (!sim) return
      const group = by.get(sim.piece)
      if (group) group.push({ i, sim })
      else by.set(sim.piece, [{ i, sim }])
    })
    for (const [name, group] of by) {
      const rows = Math.max(...group.map(({ sim }) => sim.row)) + 1,
        cols = Math.max(...group.map(({ sim }) => sim.col)) + 1,
        list = group.map(({ i }) => i),
        grid = Array.from({ length: rows }, () => new Int32Array(cols).fill(-1))
      group.forEach(({ sim }, k) => {
        grid[sim.row][sim.col] = k
      })
      const n = list.length,
        kind = feelOf(name),
        feel = { ...FEEL[kind], ...(look[name] || {}) },
        home = list.map((i) => bones[i].p),
        anchor = list.map((i) => {
          let u = i
          while (bones[u].sim) u = bones[u].up
          return u
        })
      const above = new Int32Array(n).fill(-1),
        below = new Int32Array(n).fill(-1),
        right = new Int32Array(n).fill(-1),
        left = new Int32Array(n).fill(-1),
        row = new Int32Array(n),
        down = new Float64Array(n),
        side = new Float64Array(n),
        reach = new Float64Array(n),
        twin = new Int32Array(n)
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const k = grid[r][c]
          if (k < 0) continue
          row[k] = r
          if (r > 0 && grid[r - 1][c] >= 0) {
            const a = (above[k] = grid[r - 1][c])
            below[a] = k
            down[k] = len(sub(home[k], home[a]))
            reach[k] = reach[a] + down[k]
          }
          if (c > 0 && grid[r][c - 1] >= 0) {
            const a = (left[k] = grid[r][c - 1])
            right[a] = k
            side[k] = len(sub(home[k], home[a]))
          }
        }
      if (group[0].sim.ring)
        for (let r = 0; r < rows; r++) {
          const a = grid[r][cols - 1],
            b = grid[r][0]
          left[b] = a
          right[a] = b
          side[b] = len(sub(home[b], home[a]))
        }
      if (feel.wide)
        for (let k = 0; k < n; k++) {
          side[k] *= feel.wide
          down[k] *= feel.long ?? 1
        }
      const oneSided = Math.abs(home.reduce((s, p) => s + p[2], 0) / n) > 0.05
      for (let k = 0; k < n; k++) {
        let best = 1e9
        for (let j = 0; j < n; j++) {
          const d = Math.hypot(home[j][0] - home[k][0], home[j][1] - home[k][1], home[j][2] + home[k][2])
          if (d < best) {
            best = d
            twin[k] = j
          }
        }
        if (best > 0.06 || oneSided) twin[k] = k
      }
      const near = colliders.map((c) =>
        home.map((p) => {
          const a = c.home,
            t = clamp(dot(sub(p, a[0]), sub(a[1], a[0])) / (c.long || 1)),
            q = add(
              a[0],
              sub(a[1], a[0]).map((x) => x * t),
            ),
            d = len(sub(p, q))
          return Math.min(1, Math.max(0.05, d - 0.001) / (c.r[0] + (c.r[1] - c.r[0]) * t + feel.gap))
        }),
      )
      this.pieces.push({
        order: list.map((_, k) => k).sort((a, b) => row[a] - row[b]),
        name,
        kind,
        feel,
        list,
        rows,
        cols,
        n,
        home,
        anchor,
        above,
        below,
        left,
        right,
        row,
        down,
        side,
        reach,
        twin,
        follows: oneSided || kind === 'chain',
        near,
        x: new Float64Array(n * 3),
        v: new Float64Array(n * 3),
        o: new Float64Array(n * 3),
        from: new Float64Array(n * 3),
        to: new Float64Array(n * 3),
        top: list.map((_, k) => {
          let a = k
          while (above[a] >= 0) a = above[a]
          return a
        }),
      })
    }
    this.ready = false
    this.t = 0
    this.wind = [0, 0, 0]
  }
  get empty(): boolean {
    return !this.pieces.length
  }
  stiff(p: Piece, k: number, P: number[][], D: number[][]): number[] {
    const on = this.bones[p.list[k]].sim?.on
    if (on) {
      const s = [0, 0, 0]
      for (const [b, w] of on) {
        const v = add(P[b], rot(D[b], sub(p.home[k], this.bones[b].p)))
        s[0] += v[0] * w
        s[1] += v[1] * w
        s[2] += v[2] * w
      }
      return s
    }
    const a = p.anchor[k]
    return add(P[a], rot(D[a], sub(p.home[k], this.bones[a].p)))
  }

  settle(P: number[][], Q: number[][]): void {
    for (const p of this.pieces)
      for (let k = 0; k < p.n; k++) {
        const s = this.stiff(p, k, P, Q)
        for (let c = 0; c < 3; c++) {
          p.x[k * 3 + c] = p.o[k * 3 + c] = p.from[k * 3 + c] = p.to[k * 3 + c] = s[c]
          p.v[k * 3 + c] = 0
        }
      }
    for (const c of this.colliders) {
      c.now = c.place(P, Q)
      c.was = c.now.slice()
    }
    this.ready = true
  }
  turn(P: number[][], Q: number[][], oldP: number[][], way = -1): void {
    for (const p of this.pieces) {
      const x = p.x.slice(),
        v = p.v.slice()
      for (let k = 0; k < p.n; k++) {
        const j = p.twin[k],
          a = p.anchor[k],
          shift =
            j === k && p.follows ? [P[a][0] - oldP[a][0] * way, P[a][1] - oldP[a][1], P[a][2] - oldP[a][2]] : [0, 0, 0]
        for (let c = 0; c < 3; c++) {
          const s = c ? 1 : way
          p.x[k * 3 + c] = x[j * 3 + c] * s + shift[c]
          p.v[k * 3 + c] = v[j * 3 + c] * s
        }
      }
      for (let k = 0; k < p.n; k++)
        if (p.row[k] === 0) {
          const s = this.stiff(p, k, P, Q)
          for (let c = 0; c < 3; c++) p.to[k * 3 + c] = s[c]
        }
    }
    for (const c of this.colliders) c.now = c.place(P, Q)
  }

  update(P: number[][], Q: number[][], dt: number, _real: number): void {
    if (this.empty) return
    if (!this.ready) this.settle(P, Q)
    const time = clamp(dt, 0, 0.05),
      n = Math.max(1, Math.ceil(time / STEP)),
      h = time / n
    for (const c of this.colliders) {
      c.was = c.now
      c.now = c.place(P, Q)
    }
    for (const p of this.pieces)
      for (let k = 0; k < p.n; k++) {
        const s = this.stiff(p, k, P, Q)
        for (let c = 0; c < 3; c++) {
          p.from[k * 3 + c] = p.to[k * 3 + c]
          p.to[k * 3 + c] = s[c]
        }
      }
    for (const p of this.pieces)
      for (let k = 0; k < p.n; k++)
        if (
          p.row[k] === 0 &&
          Math.hypot(
            p.to[k * 3] - p.from[k * 3],
            p.to[k * 3 + 1] - p.from[k * 3 + 1],
            p.to[k * 3 + 2] - p.from[k * 3 + 2],
          ) >
            0.2 + time * 15
        ) {
          this.settle(P, Q)
          return
        }
    if (!(time > 0)) {
      for (const p of this.pieces)
        for (let k = 0; k < p.n; k++) {
          const i = k * 3,
            r = p.top[k] * 3
          for (let c = 0; c < 3; c++) p.x[i + c] += p.to[r + c] - p.from[r + c]
        }
      return
    }
    for (let i = 1; i <= n; i++) {
      this.t += h
      const u = i / n
      for (const c of this.colliders) c.mix(u)
      for (const p of this.pieces) this.step(p, h, u)
    }
  }

  step(p: Piece, h: number, u: number): void {
    const { x, v, o, feel, n, from, to, above, left, down, side, row } = p,
      keep = Math.exp(-feel.drag * h),
      W = this.wind,
      t = this.t
    for (let k = 0; k < n; k++) {
      const i = k * 3
      o[i] = x[i]
      o[i + 1] = x[i + 1]
      o[i + 2] = x[i + 2]
      if (row[k] === 0) {
        for (let c = 0; c < 3; c++) x[i + c] = from[i + c] + (to[i + c] - from[i + c]) * u
        continue
      }
      const gust = (Math.sin(t * 1.7 + k * 0.6 + p.list[0]) + Math.sin(t * 2.9 + k * 1.1)) * 0.25
      v[i] = v[i] * keep + (W[0] + gust) * h
      v[i + 1] = v[i + 1] * keep - feel.g * h
      v[i + 2] = v[i + 2] * keep + (W[2] + gust * 0.6) * h
      if (feel.shape)
        for (let c = 0; c < 3; c++) {
          const s = from[i + c] + (to[i + c] - from[i + c]) * u
          v[i + c] += (s - x[i + c]) * feel.shape * h * (c === 1 ? (feel.lift ?? 0.3) : 1)
        }
      const s2 = v[i] * v[i] + v[i + 1] * v[i + 1] + v[i + 2] * v[i + 2]
      if (s2 > 400) {
        const f = 20 / Math.sqrt(s2)
        v[i] *= f
        v[i + 1] *= f
        v[i + 2] *= f
      }
      x[i] += v[i] * h
      x[i + 1] += v[i + 1] * h
      x[i + 2] += v[i + 2] * h
    }
    for (let round = 0; round < 3; round++) {
      for (let k = 0; k < n; k++) if (left[k] >= 0) this.tie(p, left[k], k, side[k], feel.slack)
      for (let k = 0; k < n; k++) if (above[k] >= 0) this.tie(p, above[k], k, down[k], feel.short ?? 0.92)
      this.collide(p)
    }
    for (const k of p.order)
      for (let again = 0; again < 3 && row[k] > 0; again++) {
        this.collide(p, k, k + 1)
        const a = above[k] * 3,
          i = k * 3,
          X = x[i] - x[a],
          Y = x[i + 1] - x[a + 1],
          Z = x[i + 2] - x[a + 2],
          l = Math.hypot(X, Y, Z) || 1e-6
        if (l <= down[k] * 1.01) break
        const f = (down[k] * 1.01) / l
        x[i] = x[a] + X * f
        x[i + 1] = x[a + 1] + Y * f
        x[i + 2] = x[a + 2] + Z * f
      }
    if (feel.back !== undefined) {
      const mid = p.mid || (p.mid = new Float64Array(p.rows * 4))
      mid.fill(0)
      for (let k = 0; k < n; k++) {
        const i = k * 3,
          r = row[k] * 4
        for (let c = 0; c < 3; c++) mid[r + c] += from[i + c] + (to[i + c] - from[i + c]) * u
        mid[r + 3]++
      }
      for (let k = 0; k < n; k++)
        if (row[k]) {
          const i = k * 3,
            r = row[k] * 4,
            m = mid[r + 3],
            X = from[i] + (to[i] - from[i]) * u,
            Y = from[i + 1] + (to[i + 1] - from[i + 1]) * u,
            Z = from[i + 2] + (to[i + 2] - from[i + 2]) * u,
            a = X - mid[r] / m,
            b = Y - mid[r + 1] / m,
            c = Z - mid[r + 2] / m,
            l = Math.hypot(a, b, c) || 1
          const s = ((x[i] - X) * a + (x[i + 1] - Y) * b + (x[i + 2] - Z) * c) / l + feel.back
          if (s < 0) {
            x[i] -= (a / l) * s
            x[i + 1] -= (b / l) * s
            x[i + 2] -= (c / l) * s
          }
        }
    }
    if (feel.most)
      for (let k = 0; k < n; k++)
        if (row[k]) {
          const i = k * 3,
            X = x[i] - from[i] - (to[i] - from[i]) * u,
            Y = x[i + 1] - from[i + 1] - (to[i + 1] - from[i + 1]) * u,
            Z = x[i + 2] - from[i + 2] - (to[i + 2] - from[i + 2]) * u,
            m = (feel.most * row[k]) / (p.rows - 1),
            f = Math.hypot(X, Y, Z) / m
          if (f > 0.5) {
            const g = (0.5 + 0.5 * Math.tanh((f - 0.5) / 0.5)) / f - 1
            x[i] += X * g
            x[i + 1] += Y * g
            x[i + 2] += Z * g
          }
        }
    for (let k = 0; k < n; k++)
      if (row[k] > 0) {
        const i = k * 3
        for (let c = 0; c < 3; c++) v[i + c] = (x[i + c] - o[i + c]) / h
      }
  }
  tie(p: Piece, a: number, b: number, rest: number, slack: number): void {
    const { x, row } = p,
      i = a * 3,
      j = b * 3,
      X = x[j] - x[i],
      Y = x[j + 1] - x[i + 1],
      Z = x[j + 2] - x[i + 2],
      l = Math.hypot(X, Y, Z) || 1e-6,
      want = clamp(l, rest * slack, rest)
    if (want === l) return
    const wa = row[a] ? (row[a] < row[b] ? 0.35 : 1) : 0,
      wb = row[b] ? 1 : 0,
      s = wa + wb
    if (!s) return
    const f = (l - want) / l / s
    x[i] += X * f * wa
    x[i + 1] += Y * f * wa
    x[i + 2] += Z * f * wa
    x[j] -= X * f * wb
    x[j + 1] -= Y * f * wb
    x[j + 2] -= Z * f * wb
  }
  collide(p: Piece, lo = 0, hi = p.n): void {
    const { x, o, row, near, feel } = p
    for (let c = 0; c < this.colliders.length; c++) {
      const C = this.colliders[c],
        a = C.a,
        bx = C.d[0],
        by = C.d[1],
        bz = C.d[2],
        l2 = bx * bx + by * by + bz * bz || 1,
        far = C.long2 + C.r[0] + 0.5
      for (let k = lo; k < hi; k++) {
        if (!row[k]) continue
        const i = k * 3,
          X = x[i] - a[0],
          Y = x[i + 1] - a[1],
          Z = x[i + 2] - a[2]
        if (X * X + Y * Y + Z * Z > far * far) continue
        const t = clamp((X * bx + Y * by + Z * bz) / l2),
          ex = X - bx * t,
          ey = Y - by * t,
          ez = Z - bz * t,
          l = Math.hypot(ex, ey, ez) || 1e-6,
          r = (C.r[0] + (C.r[1] - C.r[0]) * t + feel.gap) * near[c][k]
        if (l < r) {
          const f = (r - l) / l
          x[i] += ex * f
          x[i + 1] += ey * f
          x[i + 2] += ez * f
          for (let e = 0; e < 3; e++) x[i + e] += (o[i + e] - x[i + e]) * 0.06
        }
      }
    }
    for (let k = lo; k < hi; k++)
      if (row[k] && x[k * 3 + 1] < 0.02) {
        x[k * 3 + 1] = 0.02
        x[k * 3] += (o[k * 3] - x[k * 3]) * 0.4
        x[k * 3 + 2] += (o[k * 3 + 2] - x[k * 3 + 2]) * 0.4
      }
  }

  write(P: number[][], Q: number[][]): void {
    for (const p of this.pieces) {
      const at = (k: number): Vec3 => [p.x[k * 3], p.x[k * 3 + 1], p.x[k * 3 + 2]],
        turnOf = new Array<number[]>(p.n)
      for (const k of p.order) {
        const u = p.above[k],
          w = p.below[k],
          a = w >= 0 ? k : u,
          b = w >= 0 ? w : k,
          d1 = unit(sub(at(b), at(a))),
          d0 = unit(sub(p.home[b], p.home[a]))
        let q
        if (p.cols > 1) {
          const L = p.left[k] >= 0 ? p.left[k] : k,
            R = p.right[k] >= 0 ? p.right[k] : k,
            frame = (d: Vec3, s: Vec3) => {
              const z = unit(cross(d, unit(s)))
              return qbasis(d, cross(z, d), z)
            }
          q = L === R ? null : qmul(frame(d1, sub(at(R), at(L))), qinv(frame(d0, sub(p.home[R], p.home[L]))))
        }
        if (!q) {
          const base = u >= 0 ? turnOf[u] : Q[p.anchor[k]],
            e = rot(base, d0),
            c = cross(e, d1),
            t = 1 + dot(e, d1)
          q =
            t < 1e-4
              ? base
              : qmul(
                  (() => {
                    const l = Math.hypot(c[0], c[1], c[2], t)
                    return [c[0] / l, c[1] / l, c[2] / l, t / l]
                  })(),
                  base,
                )
        }
        turnOf[k] = q
        const i = p.list[k]
        P[i] = at(k)
        Q[i] = q
      }
    }
  }
}

export function bodyShapes(
  parts: Pick<BodyPart, 'geometry' | 'kind'>[],
  bones: SimJoint[],
  index: ReadonlyMap<string, number>,
): Collider[] {
  const ix = (n: string) => requiredJoint(index, n),
    LINKS: [string, string | Vec3, number][] = [
      ['pelvis', 'spine_01', 2],
      ['spine_01', 'spine_02', 2],
      ['spine_02', 'spine_03', 2],
      ['spine_03', 'neck_01', 2],
      ['neck_01', 'Head', 1],
      ['Head', [0.015, 0.15, 0], 1],
    ]
  for (const s of ['_r', '_l'])
    LINKS.push(
      ['upperarm' + s, 'lowerarm' + s, 1],
      ['lowerarm' + s, 'hand' + s, 1],
      ['hand' + s, 'middle_02' + s, 1],
      ['thigh' + s, 'calf' + s, 1],
      ['calf' + s, 'foot' + s, 1],
      ['foot' + s, 'ball' + s, 1],
    )
  const skin = parts.filter((p) => p.kind === 'skin'),
    out: Collider[] = []
  for (const [name, end, many] of LINKS) {
    const i = ix(name),
      a = bones[i].p,
      b = typeof end === 'string' ? bones[ix(end)].p : add(a, end),
      d = sub(b, a),
      l2 = dot(d, d) || 1,
      far: number[][] = [[], []],
      wide: number[] = []
    for (const part of skin) {
      const p = part.geometry.attributes.position.array,
        si = part.geometry.attributes.skinIndex.array,
        sw = part.geometry.attributes.skinWeight.array
      for (let v = 0; v < p.length / 3; v++) {
        let w = 0
        for (let j = 0; j < 4; j++) if (si[v * 4 + j] === i) w += sw[v * 4 + j]
        if (w < 0.5) continue
        const q = [p[v * 3] - a[0], p[v * 3 + 1] - a[1], p[v * 3 + 2] - a[2]],
          t = dot(q, d) / l2
        if (t < -0.25 || t > 1.25) continue
        const e = sub(
          q,
          d.map((x) => x * clamp(t)),
        )
        if (many === 2) {
          far[t < 0.5 ? 0 : 1].push(Math.abs(e[0]))
          wide.push(Math.abs(e[2]))
        } else far[t < 0.5 ? 0 : 1].push(len(e))
      }
    }
    const most = (list: number[], share: number, other: number) =>
        list.length > 6 ? list.sort((x: number, y: number) => x - y)[Math.floor(list.length * share)] : other,
      r0 = most(far[0], 0.72, 0.07),
      r1 = most(far[1], 0.72, r0),
      off = many === 2 ? Math.max(0, most(wide, 0.85, 0.1) - (r0 + r1) / 2) : 0
    for (const s of many === 2 ? [1, -1] : [0]) {
      const A = add(a, [0, 0, off * s]),
        B = add(b, [0, 0, off * s]),
        la = sub(A, bones[i].p),
        lb = sub(B, bones[i].p)
      const c: Collider = {
        bone: i,
        r: [r0, r1],
        home: [A, B],
        long: l2,
        long2: Math.sqrt(l2),
        a: [0, 0, 0],
        d: [0, 0, 0],
        now: null,
        was: null,
        place(P, Q) {
          return [...add(P[i], rot(Q[i], la)), ...add(P[i], rot(Q[i], lb))]
        },
        mix(u: number) {
          const w = this.was,
            n = this.now
          if (!w || !n) throw new Error('Cloth collision before the first pose')
          for (let k = 0; k < 3; k++) {
            this.a[k] = w[k] + (n[k] - w[k]) * u
            this.d[k] = w[k + 3] + (n[k + 3] - w[k + 3]) * u - this.a[k]
          }
        },
      }
      out.push(c)
    }
  }
  return out
}
