import type { Poses } from './clip.ts'
import type { Human } from './bones.ts'
import type { ClipLibrary } from './pose.ts'
import { N, IX, Rig, SIDES } from './rig.ts'
import { Clip, makePoses } from './clip.ts'
import { clamp, damp, lerp, smooth } from '../math.ts'

const ROUND = ['yaw', 'spin', 'tip', 'hy', 'cy', 'wy', 'ftR', 'ftL', 'ayR', 'ayL', 'kyR', 'kyL'].map((c) => IX[c])
const near = (d: number) => d - Math.round(d / 360) * 360
const SPRING = new Map<number, [stiffness: number, damping: number]>()
const spring = (list: string[], k: number, z: number) => {
  for (const c of list) SPRING.set(IX[c], [k, z])
}
spring(['x'], 0.3, 0.5)
spring(['y'], 0.33, 0.4)
spring(['yaw', 'pitch', 'roll'], 0.29, 0.36)
spring(['wy', 'wp', 'wr'], 0.34, 0.32)
spring(['cy', 'cp', 'cr'], 0.4, 0.28)
spring(['ny', 'np', 'nr'], 0.46, 0.28)
spring(['hy', 'hp', 'hr'], 0.52, 0.26)
spring(['apR', 'apL', 'ayR', 'ayL', 'kpR', 'kpL'], 0.34, 0.24)
spring(['arR', 'arL'], 0.42, 0.3)
spring(['hfR', 'hfL'], 0.5, 0.22)
const LOOSE = new Set(
  [
    'wy',
    'wp',
    'wr',
    'cy',
    'cp',
    'cr',
    'ny',
    'np',
    'nr',
    'hy',
    'hp',
    'hr',
    'apR',
    'apL',
    'ayR',
    'ayL',
    'asR',
    'asL',
    'hfR',
    'hfL',
    'hdR',
    'hdL',
  ].map((c) => IX[c]),
)
const PART = {
  root: ['x', 'y', 'z'],
  turn: ['yaw', 'pitch', 'roll'],
  waist: ['wy', 'wp', 'wr'],
  chest: ['cy', 'cp', 'cr'],
  neck: ['ny', 'np', 'nr'],
  head: ['hy', 'hp', 'hr'],
  arms: ['apR', 'ayR', 'arR'],
  armsL: ['apL', 'ayL', 'arL'],
  legs: ['kpR', 'kpL'],
  hands: ['hfR', 'hfL'],
}
export type Knock = Partial<Record<keyof typeof PART, number[]>>

export interface Play {
  name: string
  t: number
  key: string
  blend?: number
  df?: number
  dt?: number
  x?: number
  y?: number
  slide?: boolean
  look?: number
  tune?: (pose: Float32Array, channels: typeof IX) => void
  contact?: boolean
  punch?: boolean
  reactionStep?: number
}

interface Plant {
  on: boolean
  x: number
  z: number
  step: number
  fx: number
  fz: number
  time: number
}

const channels: Record<string, string[]> = PART
const F = SIDES.map((s) => ({
  s,
  x: IX['fx' + s],
  y: IX['fy' + s],
  z: IX['fz' + s],
  km: IX['km' + s],
  kr: IX['kr' + s],
  kp: IX['kp' + s],
  ky: IX['ky' + s],
}))

export class Animator {
  declare key: string | null
  declare rig: Rig
  declare poses: Poses
  declare clips: Record<string, Clip>
  declare overrides: Partial<Record<string, Pick<Clip, 'at' | 'end' | 'loop'>>>
  declare v: Float32Array
  declare raw: Float32Array
  declare off: Float32Array
  declare sum: Float32Array
  declare push: Float32Array
  declare fast: Float32Array
  declare look: number
  declare age: number
  declare blend: number
  declare bx: number
  declare by: number
  declare feet: Plant[]
  declare px: number
  declare py: number
  constructor(art: Human, lib: ClipLibrary) {
    this.rig = new Rig(art)
    this.poses = makePoses(lib.POSES)
    this.clips = {}
    this.overrides = {}
    for (const [n, d] of Object.entries(lib.CLIPS)) this.clips[n] = new Clip({ name: n, ...d }, this.poses)
    this.raw = new Float32Array(N)
    this.v = new Float32Array(this.poses.stance)
    this.off = new Float32Array(N)
    this.sum = new Float32Array(N)
    this.push = new Float32Array(N)
    this.fast = new Float32Array(N)
    this.look = 0
    this.key = null
    this.age = 1
    this.blend = 1
    this.bx = 0
    this.by = 0
    this.feet = [0, 1].map(() => ({ on: false, x: 0, z: 0, step: 0, fx: 0, fz: 0, time: 0 }))
  }
  cut(): void {
    this.key = null
    for (const f of this.feet) f.on = false
    this.off.fill(0)
    this.push.fill(0)
    this.fast.fill(0)
    this.look = 0
  }
  kick(parts: Knock): void {
    for (const [part, list] of Object.entries(parts))
      list.forEach((a: number, i) => {
        if (!a) return
        const c = IX[channels[part][i]],
          [k, z] = SPRING.get(c) || [0.3, 0.4]
        this.fast[c] += a * k * Math.exp(z * 1.3)
      })
  }
  swing(df: number): void {
    for (let left = df; left > 1e-4; left -= 0.5) {
      const h = Math.min(0.5, left)
      for (const [c, [k, z]] of SPRING) {
        if (!this.push[c] && !this.fast[c]) continue
        this.fast[c] += (-k * k * this.push[c] - 2 * z * k * this.fast[c]) * h
        this.push[c] += this.fast[c] * h
        if (Math.abs(this.push[c]) + Math.abs(this.fast[c]) < 1e-4) this.push[c] = this.fast[c] = 0
      }
    }
  }
  flip(): void {
    const v = this.v
    for (const c of ['yaw', 'hy', 'ftR', 'ftL', 'ayR', 'ayL', 'kyR', 'kyL']) v[IX[c]] = 180 - v[IX[c]]
    for (const c of ['x', 'fxR', 'fxL', 'spin', 'tip', 'pitch']) v[IX[c]] *= -1
    this.push.fill(0)
    this.fast.fill(0)
    this.bx = -this.bx
    for (const f of this.feet) {
      f.x *= -1
      f.fx *= -1
    }
    this.key = 'flip'
  }

  play({ name, t, key, blend = 5, df = 1, x = 0, y = 0, slide = false, look = 0, tune, contact = false }: Play): Rig {
    const clip = this.overrides[name] ?? this.clips[name]
    if (!clip) throw new Error(`no clip ${name}`)
    clip.at(t, this.raw)
    if (tune) tune(this.raw, IX)
    if (key !== this.key) {
      if (this.key !== null && blend > 0) {
        for (let i = 0; i < N; i++) this.off[i] = this.v[i] - this.raw[i]
        for (const i of ROUND) this.off[i] = near(this.off[i])
        this.off[IX.x] += this.bx - x
        this.off[IX.y] += this.by - y
        for (const c of F) this.off[c.x] += this.bx - x
        this.lift(x, y)
        this.age = contact ? df : 0
        this.blend = blend
      } else {
        this.off.fill(0)
        this.age = 1
        this.blend = 1
      }
      this.key = key
    } else this.age += df
    this.bx = x
    this.by = y
    const u = this.age / this.blend,
      k = Math.min(1, u),
      w = (1 - k) * (1 - k) * (1 + 2 * k),
      l = u > 2.4 ? 0 : Math.exp(-3.1 * u) * Math.cos(3.1 * u)
    for (let i = 0; i < N; i++) this.v[i] = this.raw[i] + this.off[i] * (LOOSE.has(i) ? l : w)
    this.plant(x, y, df, slide)
    const o = this.sum
    o.set(this.v)
    this.look = damp(this.look, look, 0.16, df)
    o[IX.hp] -= this.look * 0.62
    o[IX.np] -= this.look * 0.3
    o[IX.cp] -= this.look * 0.12
    this.swing(df)
    for (const c of SPRING.keys()) o[c] += this.push[c]
    this.px = x
    this.py = y
    return this.rig.solve(o, x, y)
  }
  lift(x: number, y: number): void {
    const { off, raw, v } = this
    for (const c of F) {
      const free = v[c.km] > 0.5
      if (free === raw[c.km] > 0.5) continue
      const [r, up, side, fx, fy, fz] = this.rig.leg(c.s, v)
      if (free) {
        off[c.x] = fx - x - raw[c.x]
        off[c.y] = fy - y - raw[c.y]
        off[c.z] = fz - raw[c.z]
      } else {
        off[c.kr] = r - raw[c.kr]
        off[c.kp] = near(up - raw[c.kp])
        off[c.ky] = near(side - raw[c.ky])
      }
    }
  }
  again(): Rig {
    return this.rig.solve(this.sum, this.px, this.py)
  }

  plant(x: number, y: number, df: number, slide: boolean): void {
    const v = this.v
    F.forEach((c, k) => {
      const f = this.feet[k],
        tx = x + v[c.x],
        tz = v[c.z]
      if (y > 0.02 || v[c.y] > 0.012 || v[c.km] > 0.05) {
        f.on = false
        f.step = 0
        return
      }
      if (!f.on || slide) {
        f.on = true
        f.x = tx
        f.z = tz
        f.step = 0
        return
      }
      const err = Math.hypot(tx - f.x, tz - f.z)
      if (f.step <= 0 && err > 0.085) {
        f.step = 1e-4
        f.fx = f.x
        f.fz = f.z
        f.time = clamp(8 - err * 6, 4, 8)
      }
      if (err > 0.75) {
        f.x = tx
        f.z = tz
        f.step = 0
      }
      if (f.step > 0) {
        f.step = Math.min(1, f.step + df / f.time)
        const s = smooth(0, 1, f.step)
        f.x = lerp(f.fx, tx, s)
        f.z = lerp(f.fz, tz, s)
        v[c.y] += Math.sin(Math.PI * f.step) * clamp(err * 0.22, 0.015, 0.06)
        if (f.step >= 1) f.step = 0
      }
      v[c.x] = f.x - x
      v[c.z] = f.z
    })
  }
}
