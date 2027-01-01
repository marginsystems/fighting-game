import type { Effects, Limb } from './context.ts'
import type { Locate } from './uniforms.ts'
import type { VisibleImpact } from './blows.ts'
import type { Sole } from './material.ts'
import { clamp, smooth } from '../math.ts'
import { HOT, LOW } from './blows.ts'
import { SCRAPE, DUST } from './marks.ts'
import { SWEAT } from './liquid.ts'

interface Spray {
  at: number[]
  dir?: number | number[]
  power?: number
}
const AIR = 1
const WIDE: Record<string, number> = { hand: 0.07, fore: 0.055, foot: 0.085, toe: 0.06, shin: 0.075, head: 0.1 }
const LIMBS: [Limb, string, string | number, number, number][] = [
  ['footR', 'shinR', 'toeR', 0.45, 0.08],
  ['footL', 'shinL', 'toeL', 0.45, 0.08],
  ['handR', 'foreR', 0.1, 0.27, 0.06],
  ['handL', 'foreL', 0.1, 0.27, 0.06],
]

interface Eye {
  x: number
  y: number
  z: number
  k: number
}
export interface MotionMethods {
  thud(e: { x: number; z?: number; power?: number }): void
  limb(side: number, bone: string, from: number[], to: number[], speed: number): void
  follow(side: number, where: Locate, dt: number, swings?: boolean): void
  blood(e: Spray): void
  sweat(e: Spray): void
}
interface Slide {
  until: number
  f: number
  load: number
  nails: number
  feet: Sole[]
}
export interface Motion {
  methods: MotionMethods
  slid: Slide[]
  driven: (e: VisibleImpact, dir: number) => void
  calm: number[]
  struck: (side: number) => void
  below: (x: number, y: number, side: number) => number[] | null
  mouth: (head: number[], dx: number, p: number, last: boolean) => void
  eye: Eye
  room: (x: number, y: number, z: number) => number
  aside: (x: number, z: number, dir: number) => void
  flown: () => void
}

export function createMotion(ctx: Effects): Motion {
  const {
    r,
    sparks,
    smoke,
    flash,
    liquid,
    stones,
    marks,
    trails,
    warp,
    keys,
    last,
    heads,
    down,
    spit,
    W,
    out,
    view,
    light,
    lightning,
    bell,
  } = ctx
  const aim = (d: number | number[]) => {
    if (typeof d === 'number') return [Math.sign(d) * 0.97, 0.24]
    const l = Math.hypot(d[0], d[1]) || 1
    return [d[0] / l, d[1] / l]
  }

  const slid = [0, 1].map(() => ({
      until: -9,
      f: 0,
      load: 0,
      nails: 1,
      feet: ['R', 'L'].map(() => ({ on: false, x: 0, z: 0, dust: 0, fire: 0, wet: 0, sx: 0, sz: 0, way: 0 })),
    })),
    driven = (e: VisibleImpact, dir: number) => {
      const shut = Math.abs(last[e.side ?? -1]?.hip?.[0] ?? 0) > 4.2
      for (const [side, f] of [
        [e.side, dir],
        [e.by, -dir],
      ] as const) {
        if (side === undefined) continue
        const s = slid[side]
        if (s && (side === e.side || shut)) {
          s.load = 0
          s.until = ctx.now + 0.55
          s.f = f
          s.nails = side === e.side && e.who === 'ranger' ? 0.35 : 1
        }
      }
    }
  const scrape = (q: Sole) => {
    if (q.way > 0.14)
      marks.add(
        SCRAPE,
        (q.x + q.sx) / 2,
        (q.z + q.sz) / 2,
        Math.atan2(q.z - q.sz, q.x - q.sx),
        0.075,
        (q.way * 0.5) / 0.075 + 1,
        40,
        clamp(q.way * 3, 0.4, 1),
        out.paved === 'wood' ? 1 : 0,
      )
    q.way = 0
  }
  function brake(side: number, where: Locate, dt: number, hip: number[] | undefined | null) {
    const s = slid[side],
      on = ctx.now < s.until && hip && hip[1] > LOW
    let pressed = false
    for (let i = 0; i < 2; i++) {
      const q = s.feet[i],
        heel = on && where(i ? 'footL' : 'footR'),
        toe = heel && where(i ? 'toeL' : 'toeR')
      if (!heel || !toe) {
        if (q.way) scrape(q)
        q.on = false
        continue
      }
      const x = (heel[0] + toe[0]) / 2 + s.f * 0.05,
        z = (heel[2] + toe[2]) / 2,
        v = q.on && dt > 1e-6 ? ((x - q.x) / dt) * s.f : 0
      if (s.load && toe[1] < 0.1) {
        out.press(x, z, s.f, s.load)
        pressed = true
      }
      if (v > 0.8 && v < 26 && toe[1] < 0.075) {
        out.skid(q, q.x, q.z, x, z, s.f, v, dt, s.nails)
        if (!q.way) {
          q.sx = q.x
          q.sz = q.z
        }
        q.way += Math.hypot(x - q.x, z - q.z)
        if (v > 1.3 && out.paved !== 'stone' && out.paved !== 'wood')
          light(x + s.f * 0.16, 0.3, z + 0.22, HOT, Math.min((v - 1.3) * 0.17, 0.55) * (0.6 + r() * 0.6), 1.9, 10, {
            key: 700 + side * 2 + i,
          })
      } else if (q.way) scrape(q)
      q.on = true
      q.x = x
      q.z = z
    }
    if (pressed || !on) s.load = 0
  }

  const calm = [-9, -9]
  let nextLimb = 4000
  const struck = (side: number) => {
    if (side !== 0 && side !== 1) return
    calm[side] = ctx.now + 0.25
    trails.drop(100 + side * 10, 109 + side * 10)
    for (const id of keys[side].values()) trails.drop(id, id)
  }
  const below = (x: number, y: number, side: number) => {
    const h = heads[side]
    return h && h[1] > -1 && Math.hypot(x - h[0], y - h[1]) > 0.21 ? h : null
  }
  const mouth = (head: number[], dx: number, p: number, last: boolean) => {
    const q = spit[heads.indexOf(head)]
    q.left = q.long = last ? 0.085 : 0.035
    q.at = ctx.now
    q.f = -Math.sign(dx)
    q.p = p
    q.last = last
    q.y = -9
  }
  const eyeOf = (where: Locate, name: string) => {
    try {
      return where(name)
    } catch {
      return null
    }
  }
  function pour(q: Effects['spit'][number], h: number[], where: Locate) {
    const R = q.blind ? null : eyeOf(where, 'eyeR'),
      L = R && eyeOf(where, 'eyeL')
    q.blind = !L
    let fx: number,
      fy: number,
      fz = 0,
      ux: number,
      uy: number,
      uz = 0,
      x,
      y,
      z
    if (L && R) {
      let a = R[0] - L[0],
        b = R[1] - L[1],
        c = R[2] - L[2],
        l = Math.hypot(a, b, c) || 1
      a /= l
      b /= l
      c /= l
      const ex = (R[0] + L[0]) / 2,
        ey = (R[1] + L[1]) / 2,
        ez = (R[2] + L[2]) / 2
      let vx = ex - h[0],
        vy = ey - h[1],
        vz = ez - h[2]
      const d = vx * a + vy * b + vz * c
      vx -= a * d
      vy -= b * d
      vz -= c * d
      l = Math.hypot(vx, vy, vz) || 1
      vx /= l
      vy /= l
      vz /= l
      const px = (b * vz - c * vy) * q.f,
        py = (c * vx - a * vz) * q.f,
        pz = (a * vy - b * vx) * q.f
      fx = vx * 0.643 - px * 0.766
      fy = vy * 0.643 - py * 0.766
      fz = vz * 0.643 - pz * 0.766
      ux = vx * 0.766 + px * 0.643
      uy = vy * 0.766 + py * 0.643
      uz = vz * 0.766 + pz * 0.643
      x = ex - ux * 0.068 + fx * 0.014
      y = ey - uy * 0.068 + fy * 0.014
      z = ez - uz * 0.068 + fz * 0.014
    } else {
      const n = where('neck') ?? [h[0], h[1] - 0.1, h[2]],
        l = Math.hypot(h[0] - n[0], h[1] - n[1]) || 1
      ux = (h[0] - n[0]) / l
      uy = (h[1] - n[1]) / l
      fx = uy * q.f
      fy = -ux * q.f
      x = h[0] + fx * 0.11 + ux * 0.03
      y = h[1] + fy * 0.11 + uy * 0.03
      z = h[2]
    }
    const step = Math.min(ctx.now - q.at, q.left)
    q.at = ctx.now
    if (q.y > -9 && step > 1e-5) {
      if (q.last && q.left === q.long && out.gore !== 'off') out.spurt(x, y, z, fx, fy, fz, 1.25)
      const u = 1 - q.left / q.long,
        k = 0.5 / Math.max(step, 0.004)
      q.left -= step
      if (q.left < 1e-4) q.left = 0
      out.spit(
        q.x,
        q.y,
        q.z,
        x,
        y,
        z,
        fx + ux * 0.12,
        fy + uy * 0.12,
        fz + uz * 0.12,
        clamp((x - q.x) * k, -3, 3),
        clamp((y - q.y) * k, -3, 3),
        (((q.last ? 210 : 40) * q.p * step) / q.long) * 2 * (1 - u),
        (q.last ? 6.4 : 3 + q.p * 2) * (1 - u * 0.55),
        q.last ? 0.88 : 0.35,
        step,
      )
    }
    q.x = x
    q.y = y
    q.z = z
  }
  const eye = { x: 0, y: 0, z: 0, k: 0 },
    room = (x: number, y: number, z: number) =>
      eye.k ? clamp((Math.hypot(x - eye.x, y - eye.y, z - eye.z) * eye.k) / 2.75, 0.5, 1) : 1
  function aside(x: number, z: number, dir: number) {
    let ax = x - eye.x,
      az = z - eye.z
    const l = Math.hypot(ax, az)
    if (!eye.k || l < 0.3) return
    ax /= l
    az /= l
    const along = dir * ax,
      right = -dir * az,
      far = Math.abs(along) > 0.62
    view.back = right * dir < 0
    if (!far && !view.back) return
    view.on = true
    view.x = x
    view.z = z
    view.ux = 1
    view.uz = 0
    view.vx = -ax
    view.vz = -az
    if (far) {
      const i = Math.sign(along) * 0.51,
        j = right < 0 ? -0.86 : 0.86
      view.ux = dir * (ax * i - az * j)
      view.uz = dir * (az * i + ax * j)
    }
    view.sparks = sparks.pool.at
    view.slag = sparks.slag
    view.smoke = smoke.pool.at
    view.flash = flash.pool.at
    view.liquid = liquid.pool.at
    view.stones = stones.pool.at
    view.warp = warp.pool.at
  }
  function flown() {
    if (!view.on) return
    view.on = false
    sparks.swing(view, view.sparks, view.slag)
    smoke.swing(view, view.smoke)
    flash.pool.swing(view, view.flash)
    liquid.pool.swing(view, view.liquid, 8)
    stones.pool.swing(view, view.stones)
    warp.pool.swing(view, view.warp)
  }
  const methods = {
    thud({ x, z = 0, power = 1 }: { x: number; z?: number; power?: number }) {
      out.surge(x, z, 0.6 * power, 0.42)
      for (let i = 0; i < 14 * power; i++)
        stones.add(
          x + bell() * 0.7,
          0.02,
          z + bell() * 0.3,
          bell() * 1.8,
          0.7 + r() * 1.7,
          bell() * 1.3,
          0.004 + r() * r() * 0.01,
          1.6,
          { flat: 0.3 + r() * 0.4, rust: r() < 0.4 },
        )
      for (let j = 0; j < 2; j++)
        out.whip(
          SWEAT,
          x + (j ? 0.42 : -0.42),
          0.03,
          z + 0.1,
          j ? 0.75 : -0.75,
          0.66,
          Math.round(46 * power),
          3.4 + r() * 1.4,
          { arcs: 2, wide: 1, size: 1.25, loose: 0.6, up: 0.5 },
        )
      if (!out.wet) marks.add(DUST, x, z, 0, 0.62, 1.7, 14, 0.6)
    },
    limb(side: number, bone: string, from: number[], to: number[], speed: number) {
      const k = smooth(10, 30, speed)
      if (k <= 0 || ctx.now <= calm[side]) return
      let id = keys[side].get(bone)
      if (id === undefined) keys[side].set(bone, (id = nextLimb++))
      const w = WIDE[bone.replace(/[RL]$/, '')] ?? 0.06
      trails.add(id, to[0], to[1], to[2], k, w, 0.16, 0, AIR, AIR, AIR)
    },
    follow(side: number, where: Locate, dt: number, swings = true) {
      const took = dt > 1e-6 ? dt : 1 / 60
      lightning.follow(side, (n: string) => eyeOf(where, n))
      const h = where('head')
      if (h) {
        for (let i = 0; i < 3; i++) heads[side][i] = h[i]
        if (spit[side].left > 0) pour(spit[side], h, where)
      }
      const hip = eyeOf(where, 'root'),
        was = (last[side].hip ??= [0, 0, 0])
      let calmly = 1
      if (hip) {
        calmly = 1 - smooth(9, 18, Math.hypot(hip[0] - was[0], hip[1] - was[1], hip[2] - was[2]) / took)
        for (let k = 0; k < 3; k++) was[k] = hip[k]
      }
      brake(side, where, dt, hip)
      const d = down[side]
      if (d.left > 0 && hip) {
        d.left -= dt
        if (hip[1] <= LOW) {
          d.left = 0
          this.thud({ x: hip[0], z: hip[2] })
        } else if (d.left <= 0) out.floor(hip[0], hip[2], 0, 6, 0.36, 2.0, 0.42)
      }
      let kick = 0
      for (let i = 0; i < 4; i++) {
        const [end, joint, more, broad, thick] = LIMBS[i],
          a = where(joint),
          b = where(end),
          q = (last[side][end] ??= { on: false, a: [0, 0, 0], b: [0, 0, 0] })
        if (!a || !b) continue
        const c = typeof more === 'string' ? where(more) : b
        if (!c) continue
        const l = typeof more === 'number' ? 1 + more / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1) : 1
        for (let k = 0; k < 3; k++) W[k] = a[k] + (c[k] - a[k]) * l
        const out = Math.hypot(W[0] - q.b[0], W[1] - q.b[1], W[2] - q.b[2]),
          up = Math.hypot(a[0] - q.a[0], a[1] - q.a[1], a[2] - q.a[2]),
          k =
            swings && q.on && ctx.now > calm[side] && out < Math.min(2.4, took * 130)
              ? (i < 2 ? smooth(10, 30, out / took) : smooth(14, 34, out / took) * (1 - 0.95 * kick)) * calmly
              : 0
        if (i < 2) kick = Math.max(kick, k)
        if (k > 0)
          trails.add(
            100 + side * 10 + i,
            W[0],
            W[1],
            W[2],
            k,
            thick,
            0.17,
            0,
            AIR,
            AIR,
            AIR,
            a,
            clamp(up / Math.max(out, 1e-3), 0.15, 1),
            broad,
          )
        q.on = true
        for (let k = 0; k < 3; k++) {
          q.a[k] = a[k]
          q.b[k] = W[k]
        }
      }
    },
    blood({ at, dir = 1, power = 1 }: Spray) {
      const d = aim(dir),
        l = Array.isArray(dir) ? Math.hypot(dir[0], dir[1]) || 1 : 1
      out.spurt(at[0], at[1], at[2] ?? 0.1, d[0], d[1], (Array.isArray(dir) ? dir[2] || 0 : 0) / l, power)
    },
    sweat({ at, dir = 1, power = 1 }: Spray) {
      const d = aim(dir)
      out.sweat(at[0], at[1], at[2] ?? 0.1, d[0], d[1], Math.round(12 + power * 60), 4 + power * 9)
    },
  }
  return { methods, slid, driven, calm, struck, below, mouth, eye, room, aside, flown }
}
