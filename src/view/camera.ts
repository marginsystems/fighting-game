import type { CameraShot } from '../cinema/shots.ts'
import type { Vec3 } from '../math.ts'
import type { PerspectiveCamera } from 'three'
import * as THREE from 'three'
import { RAD, clamp, lerp, smooth, mix3 } from '../math.ts'

export interface CameraTarget {
  x: number
  y: number
  vx?: number
  vy?: number
}

interface Lens {
  yaw: number
  pitch: number
  d: number
  fov: number
  roll: number
}
interface CameraPose extends Lens {
  at: Vec3
}
interface KeyPose extends Partial<CameraPose> {
  on?: [side: number, bone: string] | null
}
export type CameraKey = [time: number, pose: KeyPose, ease?: 'io' | 'lin' | 'in' | 'out' | 'snap' | 'cut']
interface ShotStart {
  x?: number
  face?: number
  blend?: number
  where?: (side: number, bone: string) => Vec3
}
interface Track {
  t: number
  x: number
  face: number
  where?: ShotStart['where']
  keys: CameraKey[]
}
export type CameraLook = (real: number) => CameraShot
export interface CameraTake {
  t: number
  look: CameraLook
  blend: number
  keys?: CameraKey[]
}
interface Swing {
  x: number
  y: number
  dir?: number
  time?: number
}
interface Lean extends Swing {
  power?: number
}
interface Spot {
  x: number
  y: number
  power: number
  left: number
  dir: number
}
interface Arc extends Required<Swing> {
  t: number
  w: number
  rest?: number
}
interface Fall {
  body: () => number[]
  dir?: number
  time?: number
}
interface Knock extends Required<Fall> {
  t: number
  at: [SpringAxis, SpringAxis]
}
interface Framing extends Lens {
  x: number
  y: number
}
interface Bounds {
  x: number
  hi: number
  lo: number
  air: number
}

export interface SpringAxis {
  x: number
  v: number
}

export const spring = (s: SpringAxis, to: number, dt: number, w: number, z = 1): number => {
  const n = Math.max(1, Math.ceil(dt / 0.008)),
    h = dt / n
  for (let i = 0; i < n; i++) {
    s.v += ((to - s.x) * w * w - 2 * z * w * s.v) * h
    s.x += s.v * h
  }
  return s.x
}
const S = (x = 0) => ({ x, v: 0 }),
  put = (s: SpringAxis, x: number) => {
    s.x = x
    s.v = 0
  }
const LENS = 32,
  LENS_TALL = 40,
  NEAR = 4.95,
  SIDE = 0.98,
  SIDE_TALL = 0.62
export const HEAD = 1.86
const EDGES = 0.44,
  CORNER = 3.05
const LOGO = 0.42

export class Director {
  declare shot: CameraTake | null
  declare focus: Vec3 | null
  declare out: { from: CameraShot; blend: number } | null
  declare from: CameraShot
  declare now: CameraShot
  declare calm_: CameraShot
  base: CameraLook | null = null
  declare spot: Spot | null
  declare down: Knock | null
  declare arc: Arc | null
  declare swung: number
  declare brow: number
  declare cam: PerspectiveCamera
  declare x: SpringAxis
  declare y: SpringAxis
  declare d: SpringAxis
  declare push: SpringAxis
  declare kickX: SpringAxis
  declare kickY: SpringAxis
  declare tilt: SpringAxis
  declare near: SpringAxis
  declare lead: SpringAxis
  declare heat: SpringAxis
  declare fly: SpringAxis
  declare aside: number
  declare beside: SpringAxis
  declare trauma: number
  declare t: number
  declare mix: number
  declare calm: number
  declare aim: number
  declare chain: { k: number; dir: number; left: number }
  declare least: number
  private readonly v = new THREE.Vector3()
  constructor(aspect = 16 / 9) {
    this.brow = 0.06
    this.cam = new THREE.PerspectiveCamera(LENS, aspect, 0.06, 400)
    this.x = S(0)
    this.y = S(1.09)
    this.d = S(NEAR)
    this.push = S(0)
    this.kickX = S(0)
    this.kickY = S(0)
    this.tilt = S(0)
    this.near = S(0)
    this.lead = S(0)
    this.heat = S(0)
    this.fly = S(0)
    this.aside = 0
    this.beside = S(0)
    this.trauma = 0
    this.t = 0
    this.shot = null
    this.out = null
    this.mix = 0
    this.calm = 1
    this.spot = null
    this.down = null
    this.arc = null
    this.swung = -9
    this.aim = 0
    this.focus = null
    this.chain = { k: 0, dir: 1, left: 0 }
    this.least = 0
    this.from = this.calm_ = this.now = { eye: [0, 1.4, NEAR], at: [0, 1.09, 0], fov: LENS, roll: 0 }
  }
  reset(a: CameraTarget, b: CameraTarget): void {
    for (const s of [this.push, this.kickX, this.kickY, this.tilt, this.near, this.lead, this.heat, this.fly]) put(s, 0)
    this.chain.k = this.chain.left = 0
    put(this.beside, this.cam.aspect > 1 ? this.aside : 0)
    this.trauma = 0
    this.shot = null
    this.out = null
    this.mix = 0
    this.spot = null
    this.down = null
    this.arc = null
    this.swung = this.t - 9
    this.aim = (a.x + b.x) / 2
    this.fight(a, b, 1, true)
  }

  get free(): number {
    return this.cam.aspect * (1 - LOGO * this.beside.x)
  }

  fight(a: CameraTarget, b: CameraTarget, dt: number, now = false): CameraPose {
    const asp = this.cam.aspect,
      tall = asp < 1,
      fov = tall ? LENS_TALL : LENS,
      th = Math.tan((fov * RAD) / 2),
      tw = th * this.free,
      near = tall ? 6 : NEAR,
      side = tall ? SIDE_TALL : SIDE
    const soon = (f: CameraTarget) => f.x + clamp((f.vx || 0) * 0.22, -0.9, 0.9),
      rise = (f: CameraTarget) => f.y + Math.max(0, f.vy || 0) ** 2 / 34,
      lo = Math.min(a.x, b.x),
      hi = Math.max(a.x, b.x),
      mid = (lo + hi) / 2
    const wide = Math.max(hi, soon(a), soon(b)) - Math.min(lo, soon(a), soon(b)),
      high = Math.max(a.y, b.y),
      peak = Math.max(rise(a), rise(b)) + HEAD
    let d = Math.max((wide / 2 + side) / tw, near)
    if (peak > HEAD + 0.3) d = Math.max(d, peak / ((1.95 - 2 * this.brow) * th))
    if (Math.abs(mid - this.aim) > 0.09) this.aim = mid - Math.sign(mid - this.aim) * 0.09
    if (now) {
      put(this.x, clamp(mid, -CORNER, CORNER))
      put(this.d, d)
    } else {
      const lead = spring(this.lead, clamp((((a.vx || 0) + (b.vx || 0)) / 2) * 0.12, -0.3, 0.3), dt, 5)
      spring(this.d, d, dt, d > this.d.x ? (peak > HEAD + 0.3 ? 13 : 7) : 2.8)
      spring(this.x, clamp(this.aim + lead, -CORNER, CORNER), dt, 6)
    }
    const least = Math.max(((hi - lo) / 2 + EDGES) / tw, (high + HEAD) / ((2 - 2 * this.brow) * th))
    this.least = least
    if (this.d.x < least) {
      this.d.x = least
      this.d.v = Math.max(0, this.d.v)
    }
    const hw = this.d.x * tw,
      l = hi + EDGES - hw,
      r = lo - EDGES + hw
    this.x.x = l < r ? clamp(this.x.x, l, r) : (l + r) / 2
    const hh = this.d.x * th,
      far = clamp((this.d.x - near) / 2.2, 0, 1),
      y = Math.max(hh * (tall ? 0.38 : lerp(0.76, 0.68, far)), Math.min(peak - hh, hh * 0.92))
    if (now) put(this.y, y)
    else spring(this.y, y, dt, 8)
    this.y.x = clamp(this.y.x, Math.min(high + HEAD - hh * (1.06 - 2 * this.brow), hh * 0.95), hh * 0.95)
    return {
      at: [this.x.x, this.y.x, 0],
      yaw: tall ? 0 : (-this.x.x / CORNER) * 4,
      pitch: lerp(3.5, 2.6, far),
      d: this.d.x,
      fov,
      roll: 0,
    }
  }

  blow(dir: number, power: number): void {
    const p = power * this.calm
    this.push.v += 1.15 * p
    this.kickX.v += dir * 1.3 * p
    this.tilt.v += -dir * 8 * p
    if (power > 0.9) this.trauma = Math.min(1, this.trauma + 0.34 * p)
  }
  quake(power: number): void {
    const p = power * this.calm
    this.kickY.v -= 1.9 * p
    this.trauma = Math.min(1, this.trauma + 0.42 * p)
  }
  lean({ x, y, power = 1, time = 0.3, dir = 0 }: Lean): void {
    if (this.down) return
    this.spot = { x, y, power: power * this.calm, left: time, dir }
  }
  swing({ x, y, dir = 1, time = 0.8 }: Swing): boolean {
    if (this.down || this.shot || this.calm < 0.5 || this.t - this.swung < 5) return false
    this.swung = this.t
    this.spot = null
    this.arc = { x, y, dir: dir || 1, time, t: 0, w: 0 }
    return true
  }
  combo(n: number, dir = 1): void {
    const c = this.chain
    if (n < 2) return
    if (c.left <= 0) c.dir = dir
    c.k = Math.min(1, (n - 1) / 6) * this.calm
    c.left = 0.75
  }
  knock({ body, dir = 1, time = 2.5 }: Fall): void {
    const p = body()
    this.down = { body, dir, time, t: 0, at: [S(p[0]), S(p[1])] }
  }

  play(keys: CameraKey[], { x = 0, face = 1, blend = 0, where }: ShotStart = {}): CameraTake {
    const s = { keys, x, face, where, t: 0 }
    return this.film(() => this.frame(this.read(s)), blend, s)
  }
  film(look: CameraLook, blend = 0, track: Track | { t: number } = { t: 0 }): CameraTake {
    const shot = Object.assign(track, { look, blend })
    this.from = this.now
    this.shot = shot
    this.mix = blend ? 0 : 1
    this.out = null
    this.down = null
    this.spot = null
    this.arc = null
    return shot
  }
  stop(blend = 0.5): void {
    if (this.shot) {
      this.out = blend ? { from: this.now, blend } : null
      this.shot = null
      this.mix = 1
    }
  }
  pose(k: KeyPose, s: Track): CameraPose {
    const b = k.on && s.where ? s.where(...k.on) : [s.x, 0, 0],
      a = k.at || [0, 1, 0]
    return {
      at: [b[0] + a[0] * s.face, b[1] + a[1], b[2] + a[2]],
      yaw: (k.yaw || 0) * s.face,
      pitch: k.pitch ?? 2,
      d: k.d ?? 5,
      fov: k.fov ?? LENS,
      roll: (k.roll || 0) * s.face,
    }
  }
  read(s: Track): CameraPose {
    const k = s.keys,
      t = s.t
    let i = 0
    while (i < k.length - 1 && k[i + 1][0] <= t) i++
    const A = { ...k[0][1] }
    for (let j = 1; j <= i; j++) Object.assign(A, k[j][1])
    const a = this.pose(A, s)
    if (i >= k.length - 1 || k[i + 1][2] === 'cut') return a
    const B = { ...A, ...k[i + 1][1] }
    if (!k[i + 1][1].on && k[i + 1][1].on !== undefined) delete B.on
    const b = this.pose(B, s),
      u = (t - k[i][0]) / (k[i + 1][0] - k[i][0]),
      e = k[i + 1][2] || 'io',
      w =
        e === 'lin'
          ? u
          : e === 'in'
            ? u ** 2.2
            : e === 'out'
              ? 1 - (1 - u) ** 2.4
              : e === 'snap'
                ? 1 - (1 - u) ** 5
                : smooth(0, 1, u)
    return this.blendPose(a, b, w)
  }
  blendPose(a: CameraPose, b: CameraPose, w: number): CameraPose {
    return {
      at: mix3(a.at, b.at, w),
      yaw: lerp(a.yaw, b.yaw, w),
      pitch: lerp(a.pitch, b.pitch, w),
      d: lerp(a.d, b.d, w),
      fov: lerp(a.fov, b.fov, w),
      roll: lerp(a.roll, b.roll, w),
    }
  }
  frame({ at, yaw, pitch, d, fov, roll }: CameraPose): CameraShot {
    const y = yaw * RAD,
      p = pitch * RAD
    return {
      at,
      eye: [at[0] + Math.sin(y) * Math.cos(p) * d, at[1] + Math.sin(p) * d, at[2] + Math.cos(y) * Math.cos(p) * d],
      fov,
      roll,
    }
  }
  between(a: CameraShot, b: CameraShot, w: number): CameraShot {
    return {
      eye: mix3(a.eye, b.eye, w),
      at: mix3(a.at, b.at, w),
      fov: lerp(a.fov, b.fov, w),
      roll: lerp(a.roll || 0, b.roll || 0, w),
      focus: b.focus,
    }
  }

  rolling(p: CameraPose, real: number, a: CameraTarget, b: CameraTarget): CameraPose {
    const c = this.chain,
      tall = this.cam.aspect < 1
    if (c.left > 0) c.left -= real
    else c.k = 0
    const h = spring(this.heat, c.k, real, c.k > this.heat.x ? 3.6 : 2.2),
      f = spring(this.fly, smooth(0.55, 2.1, Math.max(a.y, b.y)) * this.calm, real, 5)
    if (h < 0.002 && f < 0.002) return p
    return {
      ...p,
      d: Math.max(p.d * (1 - 0.13 * h), this.least * 1.02),
      yaw: p.yaw - c.dir * 11 * h * (tall ? 0.4 : 1),
      pitch: p.pitch - 2.6 * h - 4.6 * f,
      roll: p.roll + c.dir * 0.9 * h,
    }
  }
  leaning(p: CameraPose, real: number, a: CameraTarget, b: CameraTarget): CameraPose {
    const s = this.spot,
      on = !!s && s.left > 0 && !this.down
    if (on) s.left -= real
    const k = spring(this.near, on ? s.power : 0, real, on ? 17 : 5.5, 0.9)
    if (!s) return p
    if (!on && Math.abs(k) < 0.002) {
      this.spot = null
      return p
    }
    const yaw = p.yaw + s.dir * 5 * k,
      pitch = p.pitch - 2.2 * k,
      roll = p.roll - s.dir * 1.5 * k,
      body = (f: CameraTarget) => ({ x: f.x, lo: f.y, hi: f.y + HEAD, air: EDGES }),
      w = this.whole(
        {
          x: lerp(p.at[0], s.x, 0.3 * k),
          y: lerp(p.at[1], s.y, 0.2 * k),
          d: p.d * (1 - 0.13 * clamp(k, 0, 1.8)),
          yaw,
          pitch,
          roll,
          fov: p.fov,
        },
        [body(a), body(b)],
      )
    return { ...p, at: [w.x, w.y, p.at[2]], d: w.d, pitch, yaw, roll }
  }
  whole({ x, y, d, yaw, pitch, roll, fov }: Framing, who: [Bounds, Bounds]): Pick<Framing, 'x' | 'y' | 'd'> {
    const th = Math.tan((fov * RAD) / 2),
      tw = th * this.free,
      s = Math.sin(yaw * RAD),
      c = Math.cos(yaw * RAD),
      up = Math.sin(pitch * RAD),
      lean = Math.abs(Math.sin(roll * RAD)) * c,
      kh = Math.cos(pitch * RAD) + th * up,
      kf = Math.cos(pitch * RAD) - th * up
    const [l, r] = who[0].x < who[1].x ? who : [who[1], who[0]],
      kl = c / tw - s,
      kr = c / tw + s,
      mid = (l.x * kl + r.x * kr + (r.air - l.air) / tw) / (kl + kr),
      at = (d: number) =>
        clamp(x, r.x - (d - r.air / tw) / kr, Math.max(r.x - (d - r.air / tw) / kr, l.x + (d - l.air / tw) / kl))
    d = Math.max(d, (mid - l.x) * kl + l.air / tw)
    for (let k = 0; k < 3; k++) {
      const m = at(d),
        z = (p: Bounds) => (p.x - m) * s,
        side = (p: Bounds) => Math.abs(p.x - m) * lean
      for (const p of who)
        for (const q of who)
          d = Math.max(
            d,
            (p.hi - q.lo + 0.22 + (z(p) * (th - up) + side(p)) / kh + (z(q) * (th + up) + side(q)) / kf) /
              (th / kh + th / kf),
          )
    }
    x = at(d)
    const z = (p: Bounds) => (p.x - x) * s,
      room = (p: Bounds) => (d - z(p)) * th - Math.abs(p.x - x) * lean,
      low = Math.max(...who.map((p) => p.hi + 0.13 - (room(p) + z(p) * up) / kh)),
      top = Math.min(...who.map((p) => p.lo - 0.09 + (room(p) - z(p) * up) / kf))
    return { x, y: clamp(y, low, Math.max(low, top)), d }
  }
  swinging(p: CameraPose, real: number, a: CameraTarget, b: CameraTarget): CameraPose {
    const s = this.arc
    if (!s) return p
    s.t += real
    if (this.down) s.rest = Math.max(0, (s.rest ?? 1) - real / 0.4)
    const u = s.t / s.time,
      rest = s.rest ?? 1
    if (u >= 1 || !rest) {
      this.arc = null
      return p
    }
    const tall = this.cam.aspect < 1,
      go = smooth(0, 0.8, u),
      yaw = -s.dir * lerp(14, 27, go),
      pitch = lerp(1.5, -3.5, go),
      roll = s.dir * 3 * go,
      body = (f: CameraTarget) => ({ x: f.x, lo: f.y, hi: f.y + HEAD, air: tall ? 0.3 : 0.52 })
    s.w = smooth(0, 0.24, u) * (1 - smooth(0.66, 1, u)) * smooth(0, 1, rest)
    const { x, y, d } = this.whole(
      {
        x: s.x + s.dir * 0.12,
        y: clamp(s.y * 0.55 + 0.46, 0.8, 1.3) + Math.max(a.y, b.y) * 0.4,
        d: tall ? p.d * 0.9 : lerp(3.6, 3.05, go),
        yaw,
        pitch,
        roll,
        fov: p.fov,
      },
      [body(a), body(b)],
    )
    return this.blendPose(p, { at: [x, y, 0], yaw, pitch, d, fov: p.fov, roll }, s.w)
  }
  knocked(p: CameraPose, real: number, a: CameraTarget, b: CameraTarget): CameraPose {
    const k = this.down
    if (!k) return p
    k.t += real
    const u = k.t / k.time
    if (u >= 1) {
      this.down = null
      return p
    }
    const c = k.body(),
      sx = spring(k.at[0], c[0], real, 7),
      sy = spring(k.at[1], c[1], real, 7),
      w = smooth(0, 0.2, u) * (1 - smooth(0.66, 1, u)),
      go = smooth(-0.1, 0.8, u),
      yaw = k.dir * lerp(8, 38, go),
      pitch = lerp(1, -4.5, go),
      roll = -k.dir * 2.5,
      tall = this.cam.aspect < 1
    const o = Math.abs(a.x - c[0]) > Math.abs(b.x - c[0]) ? a : b,
      lies = 1 - clamp(c[1] / 0.9, 0, 1),
      { x, y, d } = this.whole(
        { x: sx, y: Math.max(0.42, sy * 0.8 + 0.12), d: lerp(4.3, 3.3, go), yaw, pitch, roll, fov: p.fov },
        [
          { x: c[0], lo: Math.max(0, c[1] - 0.95), hi: c[1] + 0.95, air: tall ? 0.4 : lerp(0.52, 0.95, lies) },
          { x: o.x, lo: o.y, hi: o.y + HEAD, air: tall ? 0.3 : 0.5 },
        ],
      )
    return this.blendPose(p, { at: [x, y, 0], yaw, pitch, d, fov: p.fov, roll }, w)
  }

  update(real: number, a: CameraTarget, b: CameraTarget): CameraShot {
    this.t += real
    spring(this.beside, this.cam.aspect > 1 ? this.aside : 0, real, 2.6)
    const calm = (this.calm_ = this.base
      ? this.base(real)
      : this.frame(
          this.knocked(
            this.swinging(this.leaning(this.rolling(this.fight(a, b, real), real, a, b), real, a, b), real, a, b),
            real,
            a,
            b,
          ),
        ))
    let p = calm
    if (this.shot) {
      const s = this.shot
      this.mix = s.blend ? Math.min(1, this.mix + real / s.blend) : 1
      p = s.look(real)
      if (this.mix < 1) p = this.between(this.from, p, smooth(0, 1, this.mix))
    } else if (this.out) {
      const o = this.out
      this.mix = Math.max(0, this.mix - real / o.blend)
      if (this.mix <= 0) this.out = null
      else p = this.between(calm, o.from, smooth(0, 1, this.mix))
    }
    this.now = p
    this.focus = (this.shot && p.focus) || null
    const zoom = spring(this.push, 0, real, 13, 0.62),
      kx = spring(this.kickX, 0, real, 17, 0.5),
      ky = spring(this.kickY, 0, real, 19, 0.42),
      roll = spring(this.tilt, 0, real, 14, 0.5)
    this.trauma = Math.max(0, this.trauma - real * 2.6)
    const tr = this.trauma * this.trauma,
      n = (f: number, s: number) => Math.sin(this.t * f + s) * 0.6 + Math.sin(this.t * f * 1.73 + s * 2.1) * 0.4
    const c = this.cam,
      e = p.eye,
      t = p.at,
      dx = t[0] - e[0],
      dy = t[1] - e[1],
      dz = t[2] - e[2],
      d = Math.hypot(dx, dy, dz) || 1,
      flat = Math.hypot(dx, dz) || 1,
      k = clamp(d / 5, 0.25, 1.6),
      z = clamp(zoom, -0.1, 0.16)
    const sx = (kx * 0.45 + tr * n(61, 1) * 0.07) * k,
      sy = (ky * 0.4 + tr * n(53, 4) * 0.07) * k,
      rx = -dz / flat,
      rz = dx / flat,
      by = -LOGO * this.beside.x * d * Math.tan((p.fov * RAD) / 2) * c.aspect
    c.position.set(e[0] + dx * z + rx * (sx + by), Math.max(0.07, e[1] + dy * z + sy), e[2] + dz * z + rz * (sx + by))
    c.up.set(0, 1, 0)
    c.lookAt(t[0] + rx * (sx * 0.8 + by), t[1] + sy * 0.8, t[2] + rz * (sx * 0.8 + by))
    c.rotateZ(((p.roll || 0) + roll * 0.5 + tr * n(37, 2) * 0.5) * RAD)
    c.fov = p.fov
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    return p
  }
  toScreen(x: number, y: number, z = 0): [number, number] {
    const v = this.v
    v.set(x, y, z).project(this.cam)
    return [v.x * 0.5 + 0.5, v.y * 0.5 + 0.5]
  }
}
