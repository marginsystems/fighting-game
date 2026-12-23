// Small vector and turn (quaternion) helpers on plain arrays, shared by the poses and the shards. No three.js here.
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const RAD = Math.PI / 180
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt))

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a) => Math.hypot(a[0], a[1], a[2])
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

// turns are [x, y, z, w]
export const Q0 = [0, 0, 0, 1]
export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]]
export const qaxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)] }
export const qx = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]
export const qy = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
export const qz = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]
export const qunit = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l] }
export const rot = (q, v) => {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
export const nlerp = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return qunit([lerp(a[0], b[0] * s, t), lerp(a[1], b[1] * s, t), lerp(a[2], b[2] * s, t), lerp(a[3], b[3] * s, t)]) }
// the turn whose x, y, z axes are the given (orthonormal) vectors
export function qbasis(x, y, z) {
  const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], t = m00 + m11 + m22
  let q
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4] }
  else if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s] }
  else if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s] }
  else { const s = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s] }
  return qunit(q)
}
// a bone that hangs along `down` with its hinge (local z) as close to `z` as possible
export function qlimb(down, z) { const y = unit([-down[0], -down[1], -down[2]]); let x = cross(y, z); if (len(x) < 1e-4) x = cross(y, [0, .1, 1]); x = unit(x); return qbasis(x, y, cross(x, y)) }

// the shortest turn from one direction to another (unit vectors)
export const qbetween = (a, b) => { const c = cross(a, b), w = 1 + dot(a, b); return w < 1e-5 ? qaxis(...unit(cross(a, Math.abs(a[0]) < .9 ? [1, 0, 0] : [0, 1, 0])), Math.PI) : qunit([c[0], c[1], c[2], w]) }

// repeatable chance
export function chance(seed) { let s = (seed >>> 0) || 1; const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }; f.range = (a, b) => a + (b - a) * f(); f.sign = () => (f() < .5 ? -1 : 1); return f }

// a spring that keeps its speed, for anything that should follow and settle
export class Spring {
  constructor(x = 0, freq = 4, damping = .6) { this.x = x; this.v = 0; this.f = freq; this.z = damping }
  to(target, dt) {
    const w = this.f * 6.2832, n = Math.max(1, Math.ceil(dt * w / .5)), h = dt / n
    for (let i = 0; i < n; i++) { this.v += (w * w * (target - this.x) - 2 * this.z * w * this.v) * h; this.x += this.v * h }
    return this.x
  }
}
