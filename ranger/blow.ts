import type { Fighter } from '../src/sim/fighter.ts'
import type { Vec3 } from '../src/math.ts'
import type { Clip } from '../src/anim/clip.ts'
import type { Move } from '../src/sim/types.ts'
import type { Balls } from '../src/anim/mocap/apart.ts'
import { clamp, smooth } from '../src/math.ts'

type Attack = Pick<Fighter, 'state'> & Partial<Pick<Fighter, 'def'>>
interface FollowThrough {
  yaw: number
  lean: number
  sweep: number
  rise: number
}
interface Pressure {
  side: 'L' | 'R'
  yaw: number
  lean: number
  go: [number, number]
  reach: number
  wind: number
  rest: number
  after?: FollowThrough
}

const BEHIND: Partial<Record<number, Pressure>> = {
  1: { side: 'L', yaw: -17, lean: 6, go: [0.055, -0.022], reach: 0.985, wind: 0.55, rest: 0.42 },
  '-1': {
    side: 'R',
    yaw: 30,
    lean: 9,
    go: [0.085, -0.034],
    reach: 0.985,
    wind: 0.55,
    rest: 0.62,
    after: { yaw: 7, lean: 3, sweep: 9, rise: 0 },
  },
  3: {
    side: 'L',
    yaw: -34,
    lean: 6,
    go: [0.075, -0.036],
    reach: 0,
    wind: 0.75,
    rest: 0.7,
    after: { yaw: -20, lean: 3, sweep: -44, rise: -0.05 },
  },
  '-3': {
    side: 'R',
    yaw: 24,
    lean: -4,
    go: [0.07, 0.045],
    reach: 0,
    wind: 0.85,
    rest: 0.7,
    after: { yaw: 9, lean: -8, sweep: 10, rise: 0.17 },
  },
  4: { side: 'L', yaw: -16, lean: 13, go: [0.07, -0.075], reach: 0.985, wind: 0.45, rest: 0.46 },
}
const KICKS: Partial<Record<string, Pressure['side']>> = { frontKick: 'L', roundKick: 'R' }
const HOLD = 1.6

export const punchOf = (f: Attack): Pressure | null | undefined =>
  f.state === 'attack' && f.def?.hand && f.def.hits.length ? BEHIND[f.def.hand] : null
export const kickOf = (f: Attack): Pressure['side'] | null | undefined =>
  f.state === 'attack' && f.def?.hits.length && f.def.motion ? KICKS[f.def.motion] : null
export function strikes(f: Attack, clip?: Pick<Clip, 'strikes'>): string[] {
  const p = punchOf(f),
    k = kickOf(f)
  if (p) return p.side === 'L' ? ['LeftHand', 'LeftForeArm'] : ['RightHand', 'RightForeArm']
  if (k) return k === 'L' ? ['LeftFoot', 'LeftLeg'] : ['RightFoot', 'RightLeg']
  if (f.state !== 'attack' || !f.def?.hits?.length) return []
  return (clip?.strikes || []).flatMap((id) => {
    const s = id.at(-1) === 'L' ? 'Left' : 'Right'
    return id.length > 1 ? [s + 'Foot', s + 'Leg'] : [s + 'Hand', s + 'ForeArm']
  })
}

export const lead = (d: Move, t: number): number => {
  const at = d.hits?.[0]?.from
  return !at ? t : t < at - 1 ? (t * at) / (at - 1) : Math.min(d.total, t + 1)
}

interface Effort {
  push: number
  wind: number
  after: number
}

export function effort(d: Move, t: number): Effort {
  const at = d.hits[0].from,
    x = t / at,
    wind = x < 0.62 ? Math.sin(Math.PI * clamp(x / 0.62)) : 0
  const b = d.hand === undefined ? undefined : BEHIND[d.hand],
    left = d.total - at,
    push =
      t <= at + HOLD
        ? clamp((x - 0.4) / 0.6) ** 1.7
        : 1 - smooth(0, 1, (t - at - HOLD) / Math.max(4, left * (b?.rest ?? 0.8)))
  const v = (t - at - 1) / left,
    after = v > 0 && v < 0.85 ? smooth(0, 0.3, v) * (1 - smooth(0.36, 0.85, v)) : 0
  return { push, wind, after }
}

const still = () => ({
  yaw: 0,
  lean: 0,
  x: 0,
  y: 0,
  L: 0,
  R: 0,
  ownL: 0,
  ownR: 0,
  sweepL: 0,
  sweepR: 0,
  riseL: 0,
  riseR: 0,
})
export type WeightState = ReturnType<typeof still>
const rest = still()
const fields = Object.keys(rest).filter((name): name is keyof WeightState => Object.hasOwn(rest, name))
export class Weight {
  declare from: WeightState
  declare count: number
  declare now: WeightState
  declare age: number
  declare press: number
  constructor() {
    this.clear()
  }
  clear(): void {
    this.now = still()
    this.from = still()
    this.age = 9
    this.count = -1
    this.press = 0
  }
  step(f: Attack & Pick<Fighter, 'count'>, t: number, df: number, real: number): WeightState {
    const p = punchOf(f),
      id = p ? f.count : 0,
      w = still()
    if (id !== this.count) {
      this.count = id
      this.from = { ...this.now }
      this.age = 0
      this.press = 0
    }
    this.age += df
    this.press =
      real > 0 ? this.press + (1 - this.press) * (1 - Math.exp(-real * 16)) : this.press * Math.exp(-df * 0.3)
    if (p && f.def) add(w, p, effort(f.def, t), this.press)
    const left = 1 - smooth(0, 9, this.age)
    for (const k of fields)
      w[k] = k.startsWith('own')
        ? Math.max(w[k] * smooth(0, 4, this.age), this.from[k] * left)
        : w[k] + this.from[k] * left
    return (this.now = w)
  }
  peak(f: Attack): WeightState {
    const w = still(),
      p = punchOf(f)
    if (p) add(w, p, { push: 1, wind: 0, after: 0 }, 0)
    return w
  }
}
function add(w: WeightState, p: Pressure, { push, wind, after }: Effort, press: number) {
  const k = push * (1 + 0.14 * press) - wind * p.wind
  w.yaw += p.yaw * k
  w.lean += p.lean * k
  w.x += p.go[0] * k
  w.y += p.go[1] * (push + wind * 0.45)
  w[p.side] += push * p.reach
  w[`own${p.side}`] = 1
  if (after && p.after) {
    w.yaw += p.after.yaw * after
    w.lean += p.after.lean * after
    w[`sweep${p.side}`] += p.after.sweep * after
    w[`rise${p.side}`] += p.after.rise * after
  }
}

const DENT = 0.012
function front(B: Balls, n: number, dir: number, y: number, z: number, fat = 0.02) {
  let best: number | null = null
  const X = B.xyz
  for (let i = 0; i < n * 4; i += 4) {
    const r = X[i + 3],
      dy = y - X[i + 1],
      dz = z - X[i + 2],
      h = (r + fat) ** 2 - dy * dy - dz * dz
    if (h <= 0) continue
    const x = X[i] - dir * Math.sqrt(Math.max(0, r * r - Math.min(r * r, dy * dy + dz * dz)))
    if (best === null || (x - best) * dir < 0) best = x
  }
  return best
}
export function mark(
  B: Balls,
  dir: number,
  f: Pick<Fighter, 'def'>,
  y: number,
  z: number,
  guarded: boolean,
): Vec3 | null {
  if (!f.def) return null
  const hand = f.def.hand,
    X = B.xyz,
    level = f.def.hits[0].level,
    dent = (p: Vec3) => {
      p[0] += dir * DENT
      return p
    }
  if (!guarded && hand && level === 'high' && Math.abs(X[1] - y) < 0.42) {
    const [hx, hy, hz, r] = X
    if (hand === 3) return [hx - dir * r * 0.72, hy - 0.015, hz - r * 0.52]
    if (hand === -3) return [hx - dir * r * 0.66, hy - r * 0.62, hz + 0.01]
    const dy = clamp(y - hy, -0.045, 0.02),
      dz = clamp(z - hz, -0.04, 0.04)
    return dent([hx - dir * Math.sqrt(r * r - dy * dy - dz * dz), hy + dy, hz + dz])
  }
  if (!guarded && hand === -3 && Math.abs(X[1] - y) < 0.5)
    return [X[0] - dir * X[3] * 0.66, X[1] - X[3] * 0.62, X[2] + 0.01]
  const x = front(B, guarded || !hand ? B.list.length : B.core, dir, y, z)
  return x === null ? null : dent([x, y, z])
}

export function raise(g: Balls, B: Balls, f: Fighter): void {
  const p = punchOf(f)
  if (!p) return
  const name = (p.side === 'L' ? 'Left' : 'Right') + 'Hand',
    X = g.xyz
  let k = -1
  g.list.forEach((e, i: number) => {
    if (e[4] === name) k = i * 4
  })
  const at = k < 0 ? null : mark(B, f.face, f, X[k + 1], X[k + 2], false)
  if (!at) return
  const dy = at[1] - X[k + 1],
    dz = at[2] - X[k + 2]
  g.list.forEach((e, i: number) => {
    if (e[4] === name) {
      X[i * 4 + 1] += dy
      X[i * 4 + 2] += dz
    }
  })
}

const SPRINGS = {
  headLean: [2.9, 0.42],
  headYaw: [2.7, 0.44],
  headRoll: [2.6, 0.46],
  lean: [2.1, 0.52],
  yaw: [2.2, 0.5],
  roll: [2.1, 0.52],
  x: [1.9, 0.62],
  y: [2.4, 0.58],
  hands: [2.2, 0.55],
  open: [2.3, 0.55],
}
type Displacement = Record<keyof typeof SPRINGS, number>
const springKeys = Object.keys(SPRINGS).filter((name): name is keyof Displacement => Object.hasOwn(SPRINGS, name))
const zero = (): Displacement => ({
  headLean: 0,
  headYaw: 0,
  headRoll: 0,
  lean: 0,
  yaw: 0,
  roll: 0,
  x: 0,
  y: 0,
  hands: 0,
  open: 0,
})
const THROW: Record<string, Partial<Displacement>> = {
  high: { headLean: -36, headYaw: 29, headRoll: 12, lean: -16, yaw: 15, x: -0.115, y: -0.03, hands: -0.12, open: 0.09 },
  up: { headLean: -42, headYaw: 10, headRoll: 6, lean: -17, yaw: 8, x: -0.06, y: 0.03, hands: -0.13, open: 0.13 },
  mid: { headLean: 19, headYaw: 5, headRoll: 4, lean: 21, yaw: 7, x: -0.13, y: -0.055, hands: -0.09, open: -0.03 },
  low: { headLean: 9, headYaw: 5, headRoll: 5, lean: 9, roll: 9, x: -0.035, y: -0.085, hands: -0.07, open: 0.06 },
  down: { headLean: 28, headYaw: 6, headRoll: 5, lean: 16, x: -0.03, y: -0.1, hands: -0.12, open: 0.06 },
  block: { headLean: 3, lean: -6, x: -0.075, y: -0.028, hands: 0.015, open: -0.02 },
}
const TURNS = new Set(['headYaw', 'headRoll', 'yaw', 'roll'])
export class Jolt {
  declare alive: boolean
  declare at: Displacement
  declare v: Displacement
  constructor() {
    this.at = zero()
    this.v = zero()
    this.clear()
  }
  clear(): void {
    for (const k of springKeys) this.at[k] = this.v[k] = 0
    this.alive = false
  }
  hit(how: string | undefined, power: number, way = 1, side = 1): void {
    const q = how === 'block' ? 0.35 + power * 0.7 : 0.42 + power * 0.74
    const impulse = (how && THROW[how]) || THROW.mid
    for (const k of springKeys) {
      const amp = impulse[k]
      if (amp === undefined) continue
      const [turns, z] = SPRINGS[k],
        w = turns * 2 * Math.PI,
        root = Math.sqrt(1 - z * z),
        over = Math.exp((-z / root) * Math.atan2(root, z))
      const go = amp * q * (TURNS.has(k) ? side : /ean|^x/.test(k) ? way : 1)
      this.v[k] = clamp(
        this.v[k] * 0.35 + (go * w) / over,
        (-1.7 * Math.abs(amp) * w) / over,
        (1.7 * Math.abs(amp) * w) / over,
      )
    }
    this.alive = true
  }
  step(seconds: number): void {
    if (!this.alive) return
    let busy = 0
    for (let left = Math.min(seconds, 0.1); left > 1e-6; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240)
      for (const k of springKeys) {
        const [turns, z] = SPRINGS[k],
          w = turns * 2 * Math.PI
        this.v[k] += (-w * w * this.at[k] - 2 * z * w * this.v[k]) * h
        this.at[k] += this.v[k] * h
      }
    }
    for (const k of springKeys) busy = Math.max(busy, Math.abs(this.at[k]) + Math.abs(this.v[k]) * 0.05)
    if (busy < 2e-4) this.clear()
  }
}
