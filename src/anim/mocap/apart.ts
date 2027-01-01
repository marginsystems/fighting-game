import type { Player } from './player.ts'
import type { Vec3 } from '../../math.ts'
type Segment = [from: string, to: string, base: number, tip: number, count: number, start?: number]
type Contact = [from: number, to: number, t: number, radius: number, name: string]
type Target = [forward: number, up: number, touch: Vec3]

const BODY: Segment[] = [
  ['Head', 'HeadTop_End', 0.095, 0.085, 2, 0.35],
  ['Neck', 'Head', 0.062, 0.062, 1],
  ['Spine1', 'Neck', 0.135, 0.115, 3],
  ['Hips', 'Spine1', 0.135, 0.125, 3],
]
const LIMB: Segment[] = [
  ['Shoulder', 'Arm', 0.07, 0.066, 2],
  ['Arm', 'ForeArm', 0.056, 0.045, 3],
  ['ForeArm', 'Hand', 0.044, 0.036, 3],
  ['Hand', 'HandMiddle2', 0.044, 0.04, 2],
  ['UpLeg', 'Leg', 0.088, 0.062, 4],
  ['Leg', 'Foot', 0.058, 0.044, 4],
  ['Foot', 'ToeBase', 0.046, 0.038, 2],
]
export const TIP = {
  handR: ['RightHand', 'RightHandMiddle2'],
  handL: ['LeftHand', 'LeftHandMiddle2'],
  elbowR: ['RightForeArm'],
  elbowL: ['LeftForeArm'],
  footR: ['RightFoot', 'RightToeBase'],
  footL: ['LeftFoot', 'LeftToeBase'],
  shinR: ['RightLeg', 'RightFoot'],
  shinL: ['LeftLeg', 'LeftFoot'],
  kneeR: ['RightLeg'],
  kneeL: ['LeftLeg'],
  head: ['Head'],
  shoulderR: ['RightArm'],
  shoulderL: ['LeftArm'],
  hips: ['Hips'],
}

export const LANE = { sable: -0.04, mako: 0.04 }

const TRUNK = 1.6,
  LIMBS = 0.8,
  SHOVE = 0.12
const DENT = 0.02,
  OUT = 0.06

export class Balls {
  declare xyz: Float32Array
  declare core: number
  declare list: Contact[]
  declare past?: string[] | null
  declare slipped?: string[] | null
  declare p: Pick<Player, 'index' | 'P'>
  constructor(player: Balls['p'], big = 1) {
    this.p = player
    const ix = player.index,
      add = (a: string, b: string, r0: number, r1: number, n: number, up = 0) => {
        const i = ix.get(a),
          j = ix.get(b)
        if (i === undefined || j === undefined) return
        for (let k = 0; k < n; k++) {
          const t = n === 1 ? 0.5 : k / (n - 1)
          this.list.push([i, j, up + (1 - up) * t, (r0 + (r1 - r0) * t) * big, a])
        }
      }
    this.list = []
    for (const x of BODY) add(...x)
    this.core = this.list.length
    for (const s of ['Left', 'Right']) for (const [a, b, ...r] of LIMB) add(s + a, s + b, ...r)
    this.xyz = new Float32Array(this.list.length * 4)
  }
  put(x: number, face: number): this {
    const P = this.p.P,
      o = this.xyz
    this.list.forEach(([i, j, t, r], k: number) => {
      const a = P[i],
        b = P[j]
      k *= 4
      o[k] = x + face * (a[0] + (b[0] - a[0]) * t)
      o[k + 1] = a[1] + (b[1] - a[1]) * t
      o[k + 2] = a[2] + (b[2] - a[2]) * t
      o[k + 3] = r
    })
    return this
  }
}

export function press(a: Balls, b: Balls, dir: number): number {
  const A = a.xyz,
    B = b.xyz,
    ca = a.core * 4,
    cb = b.core * 4,
    past = a.past || b.past,
    sa = a.slipped,
    sb = b.slipped
  let most = 0
  for (let i = 0; i < A.length; i += 4) {
    if (sa && i >= ca && sa.includes(a.list[i / 4][4])) continue
    for (let j = 0; j < B.length; j += 4) {
      if (sb && j >= cb && sb.includes(b.list[j / 4][4])) continue
      if (past && ((j >= cb && a.past?.includes(a.list[i / 4][4])) || (i >= ca && b.past?.includes(b.list[j / 4][4]))))
        continue
      const r = A[i + 3] + B[j + 3],
        x = (B[j] - A[i]) * dir,
        y = A[i + 1] - B[j + 1],
        z = A[i + 2] - B[j + 2],
        s = y * y + z * z,
        h = r * r - s
      if (h <= 0 || x * x >= h) continue
      const go = Math.min(Math.sqrt(h) - x, (r - Math.sqrt(x * x + s)) * (i < ca || j < cb ? TRUNK : LIMBS))
      if (go > most) most = go
    }
  }
  return most
}
export function gap(
  a: Balls,
  b: Balls,
  dir: number,
  only: string[],
  deep = 0.75,
  n = b.list.length,
): { gap: number; at: Vec3 | null } {
  const A = a.xyz,
    B = b.xyz,
    end = n * 4
  let best = Infinity,
    at: Vec3 | null = null
  for (let i = 0; i < A.length; i += 4) {
    if (!only.includes(a.list[i / 4][4])) continue
    for (let j = 0; j < end; j += 4) {
      const r = A[i + 3] + B[j + 3],
        y = A[i + 1] - B[j + 1],
        z = (A[i + 2] - B[j + 2]) * deep,
        h = r * r - y * y - z * z
      if (h <= 0) continue
      const g = (B[j] - A[i]) * dir - Math.sqrt(h)
      if (g < best) {
        best = g
        at = [B[j] - dir * B[j + 3], A[i + 1], A[i + 2]]
      }
    }
  }
  return { gap: best, at }
}

export const BACK = 0.05

export function nearest(a: Balls, b: Balls, dir: number, strikes: string[]): Target | null {
  const A = a.xyz,
    B = b.xyz
  let best = Infinity,
    out: Target | null = null
  for (let i = 0; i < A.length; i += 4) {
    if (!strikes.includes(a.list[i / 4][4])) continue
    for (let j = 0; j < B.length; j += 4) {
      const r = A[i + 3] + B[j + 3],
        z = (B[j + 2] - A[i + 2]) * 0.75,
        x = B[j] - A[i],
        y = B[j + 1] - A[i + 1],
        l = Math.hypot(x, y) || 1e-6,
        far = l - Math.sqrt(Math.max(r * r - z * z, r * r * 0.04)),
        cost = far + Math.max(0, Math.abs(z) - r)
      if (cost >= best) continue
      const k = Math.max(0, far) / l,
        m = A[i + 3] / r
      best = cost
      out = [x * k * dir, y * k, [A[i] + x * (k + (1 - k) * m), A[i + 1] + y * (k + (1 - k) * m), A[i + 2]]]
    }
  }
  return out
}

export function reached(b: Balls, dir: number): Vec3 | null {
  const B = b.xyz
  let at: Vec3 | null = null
  for (let i = 0; i < B.length; i += 4)
    if (/Foot$/.test(b.list[i / 4][4]) && (!at || (B[i] - at[0]) * dir < 0)) at = [B[i], B[i + 1], B[i + 2]]
  return at
}

export function room(a: Balls, b: Balls, dir: number, strikes: string[], n = b.list.length): number {
  const A = a.xyz,
    B = b.xyz,
    end = n * 4
  let best = Infinity
  for (let i = 0; i < A.length; i += 4) {
    if (strikes.includes(a.list[i / 4][4])) continue
    for (let j = 0; j < end; j += 4) {
      const r = A[i + 3] + B[j + 3],
        y = A[i + 1] - B[j + 1],
        z = A[i + 2] - B[j + 2],
        h = r * r - y * y - z * z
      if (h <= 0) continue
      const g = (B[j] - A[i]) * dir - Math.sqrt(h)
      if (g > -0.25 && g < best) best = g
    }
  }
  return best
}

export const split = (share: number[], at: number[], dir: number, edge: number): number[] => {
  const wall = (i: number) => Math.abs(at[i]) > edge - 0.02 && Math.sign(at[i]) === (i ? dir : -dir)
  return wall(1) ? [1, 0] : wall(0) ? [0, 1] : share
}

export class Apart {
  declare land: number[]
  declare off: number[]
  declare reach: number[]
  declare lift: number[]
  declare going: boolean[]
  declare ahead: boolean[]
  constructor() {
    this.off = [0, 0]
    this.reach = [0, 0]
    this.lift = [0, 0]
    this.going = [false, false]
    this.ahead = [false, false]
    this.land = [Infinity, Infinity]
  }
  clear(): void {
    this.off.fill(0)
    this.reach.fill(0)
    this.lift.fill(0)
    this.going.fill(false)
    this.ahead.fill(false)
  }
  fade(df: number): void {
    for (let i = 0; i < 2; i++) {
      if (!this.ahead[i]) this.off[i] *= Math.exp(-0.13 * df)
      if (this.going[i]) continue
      const r = this.reach[i]
      this.reach[i] -= Math.sign(r) * Math.min(Math.abs(r) * (1 - Math.exp(-0.2 * df)), BACK * df)
      this.lift[i] *= Math.max(0, Math.min(Math.exp(-0.12 * df), 1 - df / this.land[i]))
    }
  }
  solve(x: number[], face: number[], balls: Balls[], share: number[], df: number, edge: number): number[] {
    const dir = x[1] >= x[0] ? 1 : -1
    this.fade(df)
    const at = (i: number) => x[i] + this.off[i] + this.reach[i]
    balls[0].put(at(0), face[0])
    balls[1].put(at(1), face[1])
    const most = press(balls[0], balls[1], dir)
    if (most > 0.002) {
      const s = split(share, [at(0), at(1)], dir, edge),
        go = Math.min(most, SHOVE)
      this.off[0] -= dir * go * s[0]
      this.off[1] += dir * go * s[1]
    }
    return [at(0), at(1)]
  }
  freeze(x: number[], face: number[], balls: Balls[], attacking: boolean[], lying: boolean[], edge: number): number[] {
    const at = x.map((v, i) => v + this.off[i] + this.reach[i])
    if (lying[0] && lying[1]) return at
    balls.forEach((b, i) => b.put(at[i], face[i]))
    const share = lying[0]
      ? [0, 1]
      : lying[1]
        ? [1, 0]
        : attacking[0] === attacking[1]
          ? [0.5, 0.5]
          : attacking[0]
            ? [0, 1]
            : [1, 0]
    const shift = this.out(at, balls, share, edge)
    return at.map((v, i) => v + shift[i])
  }
  out(x: number[], balls: Balls[], share: number[], edge: number): number[] {
    const dir = x[1] >= x[0] ? 1 : -1,
      most = press(balls[0], balls[1], dir) - DENT
    if (most <= 0) return [0, 0]
    const s = split(share, x, dir, edge),
      go = Math.min(most, OUT),
      way = [-dir * go * s[0], dir * go * s[1]]
    this.off[0] += way[0]
    this.off[1] += way[1]
    return way
  }
  high(i: number, y: number): number {
    return y > 0 ? Math.max(0.001, y + this.lift[i]) : y
  }
}
