export type Vec3 = [x: number, y: number, z: number]
export type Quat = [x: number, y: number, z: number, w: number]
export type Numbers = Readonly<ArrayLike<number>> & Iterable<number>

export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export const sign = (x: number) => (x < 0 ? -1 : 1)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number): number => t * t * (3 - 2 * t)
export const smoother = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10)
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return ease(t)
}
export const RAD = Math.PI / 180
export const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt))

export const add = (a: Numbers, b: Numbers): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Numbers, b: Numbers): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mad = (a: Numbers, b: Numbers, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const mix3 = (a: Numbers, b: Numbers, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
]
export const dot = (a: Numbers, b: Numbers) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Numbers, b: Numbers): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const len = (a: Numbers) => Math.hypot(a[0], a[1], a[2])
export const unit = (a: Numbers): Vec3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

export const Q0: Quat = [0, 0, 0, 1]
export const qmul = (a: Numbers, b: Numbers): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
export const qinv = (q: Numbers): Quat => [-q[0], -q[1], -q[2], q[3]]
export const qaxis = (x: number, y: number, z: number, a: number): Quat => {
  const s = Math.sin(a / 2)
  return [x * s, y * s, z * s, Math.cos(a / 2)]
}
export const qx = (a: number): Quat => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]
export const qy = (a: number): Quat => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
export const qz = (a: number): Quat => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]
export const qunit = (q: Numbers): Quat => {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}
export const rot = (q: Numbers, v: Numbers): Vec3 => {
  const [x, y, z, w] = q,
    tx = 2 * (y * v[2] - z * v[1]),
    ty = 2 * (z * v[0] - x * v[2]),
    tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
export const nlerp = (a: Numbers, b: Numbers, t: number): Quat => {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1
  return qunit([lerp(a[0], b[0] * s, t), lerp(a[1], b[1] * s, t), lerp(a[2], b[2] * s, t), lerp(a[3], b[3] * s, t)])
}
export function qbasis(x: Numbers, y: Numbers, z: Numbers): Quat {
  const m00 = x[0],
    m10 = x[1],
    m20 = x[2],
    m01 = y[0],
    m11 = y[1],
    m21 = y[2],
    m02 = z[0],
    m12 = z[1],
    m22 = z[2],
    t = m00 + m11 + m22
  let q: Quat
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2
    q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2
    q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2
    q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2
    q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]
  }
  return qunit(q)
}
export function qlimb(down: Numbers, z: Numbers): Quat {
  const y = unit([-down[0], -down[1], -down[2]])
  let x = cross(y, z)
  if (len(x) < 1e-4) x = cross(y, [0, 0.1, 1])
  x = unit(x)
  return qbasis(x, y, cross(x, y))
}

export const qbetween = (a: Numbers, b: Numbers): Quat => {
  const c = cross(a, b),
    w = 1 + dot(a, b)
  return w < 1e-5
    ? qaxis(...unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), Math.PI)
    : qunit([c[0], c[1], c[2], w])
}

export interface Chance {
  (): number
  range(a: number, b: number): number
  sign(): number
}
export function dice(seed: number): () => number {
  let s = seed >>> 0
  return (): number => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function chance(seed: number): Chance {
  const f = dice(seed >>> 0 || 1)
  return Object.assign(f, {
    range: (a: number, b: number) => a + (b - a) * f(),
    sign: () => (f() < 0.5 ? -1 : 1),
  })
}

export class Spring {
  declare x: number
  declare v: number
  declare f: number
  declare z: number
  constructor(x = 0, freq = 4, damping = 0.6) {
    this.x = x
    this.v = 0
    this.f = freq
    this.z = damping
  }
  to(target: number, dt: number) {
    const w = this.f * 6.2832,
      n = Math.max(1, Math.ceil((dt * w) / 0.5)),
      h = dt / n
    for (let i = 0; i < n; i++) {
      this.v += (w * w * (target - this.x) - 2 * this.z * w * this.v) * h
      this.x += this.v * h
    }
    return this.x
  }
}
