import type { Chance } from '../math.ts'
import type { Pool } from './pool.ts'

export const FREE = 0,
  CATCH = 1,
  LESSON = 3,
  STANCE = 5,
  GATHER = 7,
  FUSE = 9,
  HOLD = 11

const WALL = 5.25

export interface Bit {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  kx: number
  ky: number
  kz: number
  dx: number
  dy: number
  dz: number
  wait: number
  age: number
  hold: number
  after: number
  life: number
  drag: number
  fall: number
  slip: number
  drop: number
  size: number
  wide: number
  thick: number
  heat: number
  keep: number
  cool: number
  power: number
  seed: number
  kind: number
  tag: number
  turn: number
  spin: number
  tilt: number
  glass: number
  tail: number
  grow: number
  fade: number
  quick: number
  ox: number
  oy: number
  oz: number
  pull: number
  shake: number
  free: number
  form: number
  bend: number
  solid: number
}

const blank = (): Bit => ({
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  kx: 0,
  ky: 0,
  kz: 0,
  dx: 1,
  dy: 0,
  dz: 0,
  wait: 0,
  age: 0,
  hold: 0,
  after: -1,
  life: 0.5,
  drag: 6,
  fall: 0,
  slip: 3,
  drop: 6,
  size: 0.05,
  wide: 0.5,
  thick: 0.3,
  heat: 1,
  keep: 0.5,
  cool: 8,
  power: 1,
  seed: 0,
  kind: 0,
  tag: 0,
  turn: 0,
  spin: 0,
  tilt: 0,
  glass: 0,
  tail: 0.03,
  grow: 0.03,
  fade: 0.5,
  quick: 1,
  ox: 0,
  oy: 0,
  oz: 0,
  pull: 0,
  shake: 0,
  free: 0,
  form: 0,
  bend: 0,
  solid: 1,
})

export class Bits {
  declare list: Bit[]
  declare n: number
  declare r: Chance
  declare next: number
  declare room: number
  declare walled: boolean
  constructor(count: number, r: Chance) {
    this.list = []
    this.room = count
    this.walled = false
    this.n = 0
    this.r = r
    this.next = 0
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number): Bit {
    let b: Bit
    if (this.n < this.list.length) b = this.list[this.n++]
    else if (this.n < this.room) {
      b = blank()
      this.list.push(b)
      this.n++
    } else {
      let k = this.next
      for (let i = 0; i < 24; i++) {
        k = (k + 1) % this.n
        if (this.list[k].tag === FREE) break
      }
      this.next = k
      b = this.list[k]
    }
    const r = this.r,
      l = Math.hypot(vx, vy, vz)
    b.x = x
    b.y = y
    b.z = z
    b.vx = vx
    b.vy = vy
    b.vz = vz
    b.kx = b.ky = b.kz = 0
    if (l > 1e-4) {
      b.dx = vx / l
      b.dy = vy / l
      b.dz = vz / l
    } else {
      const a = r() * 6.283
      b.dx = Math.cos(a)
      b.dy = Math.sin(a)
      b.dz = 0
    }
    b.wait = b.age = b.hold = b.fall = b.pull = b.shake = b.free = b.form = b.bend = 0
    b.solid = 1
    b.after = -1
    b.life = life
    b.drag = 8
    b.slip = 3
    b.drop = 6
    b.size = size
    b.wide = 0.3 + r() * 0.4
    b.thick = 0.5 + r() * 0.8
    b.heat = 1
    b.keep = 0.55
    b.cool = 7
    b.power = 1
    b.seed = r()
    b.kind = 0
    b.tag = FREE
    b.turn = r() * 6.283
    b.spin = (r() - 0.5) * 30
    b.tilt = (r() - 0.5) * 1.3
    b.glass = r()
    b.tail = 0.03
    b.grow = 0.025
    b.fade = 0.45
    b.quick = 1
    b.ox = x
    b.oy = y
    b.oz = z
    return b
  }
  hang(b: Bit, reach: number, hold: number, tag: number, drag = 14): Bit {
    b.drag = drag
    b.vx *= reach * drag
    b.vy *= reach * drag
    b.vz *= reach * drag
    b.hold = hold
    b.tag = tag
    return b
  }
  go(b: Bit): void {
    if (b.after >= 0) return
    b.after = 0
    b.vx += b.kx
    b.vy += b.ky
    b.vz += b.kz
    b.tag = FREE
    b.pull = 0
    b.shake = 0
  }
  each(tag: number, fn: (b: Bit) => void): void {
    for (let i = 0; i < this.n; i++) if (this.list[i].tag === tag) fn(this.list[i])
  }
  count(tag: number): number {
    let n = 0
    for (let i = 0; i < this.n; i++) if (this.list[i].tag === tag) n++
    return n
  }
  step(dt: number, real: number, floor: boolean): void {
    let i = 0
    while (i < this.n) {
      const b = this.list[i]
      const t = dt + (real - dt) * b.quick,
        u = dt + (real - dt) * b.free
      if (b.wait > 0) {
        b.wait -= dt + (real - dt) * b.quick
        i++
        continue
      }
      if (b.hold <= 0 && b.after < 0) this.go(b)
      const s = b.after < 0 ? t : u
      b.age += s
      if (b.after < 0) {
        const e = Math.exp(-b.drag * s),
          m = (1 - e) / b.drag
        b.x += b.vx * m
        b.y += b.vy * m
        b.z += b.vz * m
        b.vx *= e
        b.vy = b.vy * e - b.fall * m
        b.vz *= e
        if (b.pull) {
          const q = b.pull * s
          b.x += (b.ox - b.x) * q
          b.y += (b.oy - b.y) * q
          b.z += (b.oz - b.z) * q
        }
        b.turn += b.spin * (0.035 + Math.min(1, Math.hypot(b.vx, b.vy, b.vz) * 0.25)) * s
        b.heat += (b.keep - b.heat) * (1 - Math.exp(-b.cool * s))
        if (b.age >= b.hold) this.go(b)
      } else {
        b.after += s
        if (b.after >= b.life) {
          this.n--
          this.list[i] = this.list[this.n]
          this.list[this.n] = b
          continue
        }
        const e = Math.exp(-b.slip * s),
          m = (1 - e) / b.slip
        b.x += b.vx * m
        b.y += b.vy * m
        b.z += b.vz * m
        b.vx *= e
        b.vy = b.vy * e - b.drop * m
        b.vz *= e
        b.turn += b.spin * s
        b.heat += (b.keep * 0.7 - b.heat) * (1 - Math.exp(-b.cool * 0.6 * s))
      }
      const wall = WALL - b.seed * 0.5
      if (this.walled && (b.x > wall || b.x < -wall)) {
        const side = b.x > 0 ? 1 : -1
        b.x = side * wall
        if (b.vx * side > 0) {
          const hit = Math.abs(b.vx)
          b.vx = -side * hit * (0.15 + b.seed * 0.35)
          b.vy += hit * (((b.seed * 7) % 1) * 0.6 - 0.2)
          b.vz -= hit * 0.3
          if (b.after >= 0) b.after = Math.max(b.after, b.life * 0.5)
        }
        if (b.kx * side > 0) {
          b.ky += Math.abs(b.kx) * (((b.seed * 7) % 1) * 0.5 - 0.15)
          b.kx *= -0.3
        }
      }
      if (floor) {
        const rest = b.form < 0 ? 0.015 : Math.max(0.02, b.size * (0.25 + 0.6 * Math.abs(b.dy)))
        if (b.y < rest) {
          b.y = rest
          if (b.vy < 0) {
            b.vy *= -0.3
            b.vx *= 0.6
            b.vz *= 0.6
            b.spin *= 0.5
          }
          if (b.after >= 0 && b.form >= 0) {
            b.dy *= Math.exp(-12 * s)
            b.after += s * 1.5
          }
        }
      }
      i++
    }
  }
  clear(): void {
    this.n = 0
    this.next = 0
    this.walled = false
  }
}

export const jitter = (b: Bit, now: number, k: number): number =>
  b.shake ? Math.sin(now * (70 + b.seed * 40) + b.seed * 100 + k * 2.1) * b.shake : 0

export const shown = (b: Bit): number => {
  if (b.after < 0) return 1
  const u = b.after / b.life
  return u < 1 - b.fade ? 1 : Math.max(0, (1 - u) / b.fade)
}

export function send(p: Pool, n: number): void {
  if (!n) {
    p.mesh.visible = false
    p.geometry.instanceCount = 0
    return
  }
  p.mark(0)
  p.mark(n - 1)
  p.top = n
  p.flush(0, true)
}
