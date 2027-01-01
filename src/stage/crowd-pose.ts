import { clamp, ease } from '../math.ts'
import type { Worker } from './workers.ts'
import type { CrowdFile } from './people.ts'

export const HOLD = 1.75

export interface WorkerClip {
  name: string
  frames: number
  time: number
  once: boolean
  rail: boolean
  arm: number
  way: number
  turn: Int16Array
  place: Float32Array
}

export interface Actor extends Worker {
  now: string
  next?: { name: string; after: number; fade: number } | null
  turn?: { from: number; to: number; lift: number; k: number } | null
  from?: Float32Array | null
  pose: Float32Array
  clip: WorkerClip
  t: number
  fade: number
  over: number
  step: number
  here: number
  seed: number
  feet: number
  wait: number
  kick: number
  mob?: boolean
  off?: boolean
  shove?: number
  tip: number[]
  fire: number
}

export function createPose(H: CrowdFile, IX: Record<string, number>, bone: Float32Array) {
  const B = H.bones.length,
    FPS = H.fps,
    Q = new Float32Array(B * 4),
    P = new Float32Array(B * 3),
    rest = H.types.map((t) => t.joints),
    ups = H.up
  const steps = (p: number, way: number) =>
    p > 0 && p < 1 && way
      ? [0, 1].map((k) => {
          const h = clamp(p * 2 - k, 0, 1)
          return [way * (ease(h) - ease(p)), Math.sin(h * Math.PI) * Math.min(1, Math.abs(way) / 0.25)]
        })
      : null
  return function pose(m: Actor, i: number, time: number): void {
    const c = m.clip,
      d = c.turn,
      f = clamp((c.once ? Math.min(m.t, c.time) : m.t % c.time) * FPS, 0, c.frames - 1e-4),
      i0 = Math.floor(f),
      k = f - i0,
      a = i0 * B * 4,
      b = a + B * 4,
      out = m.pose,
      w = m.from && m.fade < m.over ? 1 - ease(m.fade / m.over) : 0
    for (let q = 0; q < B * 4; q += 4) {
      const g = 1 - k
      let x = d[a + q] * g + d[b + q] * k,
        y = d[a + q + 1] * g + d[b + q + 1] * k,
        z = d[a + q + 2] * g + d[b + q + 2] * k,
        s = d[a + q + 3] * g + d[b + q + 3] * k
      if (w > 0 && m.from) {
        const F = m.from,
          l = 1 / Math.sqrt(x * x + y * y + z * z + s * s),
          e = x * F[q] + y * F[q + 1] + z * F[q + 2] + s * F[q + 3] < 0 ? -w : w,
          h = (1 - w) * l
        x = x * h + F[q] * e
        y = y * h + F[q + 1] * e
        z = z * h + F[q + 2] * e
        s = s * h + F[q + 3] * e
      }
      const l = 1 / Math.sqrt(x * x + y * y + z * z + s * s)
      out[q] = x * l
      out[q + 1] = y * l
      out[q + 2] = z * l
      out[q + 3] = s * l
    }
    for (let q = 0; q < 4; q++) {
      let v = c.place[i0 * 4 + q] * (1 - k) + c.place[i0 * 4 + 4 + q] * k
      if (c.rail) v += q === 2 ? m.reach / m.size : q === 1 ? m.bar / m.size + 0.04 - c.arm : 0
      out[B * 4 + q] = w > 0 && m.from ? v * (1 - w) + m.from[B * 4 + q] * w : v
    }
    const J = rest[m.type],
      q1 = time * 0.83 * m.pace + m.seed,
      q2 = time * 0.47 * m.pace + m.seed * 1.7,
      q3 = time * 0.31 + m.seed * 2.3,
      turn = (m.look + 0.16 * Math.sin(q2) * Math.sin(q3 * 1.9)) * m.flip,
      nod = m.tilt + 0.07 * Math.sin(q1 * 0.9) * Math.sin(q3),
      own = c.rail ? 0.35 : 1,
      leanX = m.bent[0] * 0.5 * own + 0.02 * Math.sin(q1) + 0.014 * Math.sin(q3 * 2.7),
      leanY = m.bent[1] * 0.5 * own + 0.04 * Math.sin(q2) + 0.02 * Math.sin(q1 * 1.3),
      leanZ = m.bent[2] * 0.5 * own + 0.03 * Math.sin(q3 * 2.1) + 0.016 * Math.sin(q2 * 2.2)
    const A = steps((m.pushed - HOLD) / 1.1, m.kick * 0.34),
      C = steps(m.fade / m.over, m.step),
      T = m.turn,
      walk = A || C || T,
      legs =
        walk &&
        [0, 1].map((k) => {
          const s =
            0.38 *
            Math.max(A ? A[k][1] : 0, C ? C[k][1] : 0, T ? T.lift * Math.sin(clamp(T.k * 2 - k, 0, 1) * Math.PI) : 0)
          return [-Math.asin(clamp(((A ? A[k][0] : 0) + (C ? C[k][0] : 0)) / (0.84 * m.size), -0.6, 0.6)) - s, 2 * s]
        })
    for (let n = 0; n < B; n++) {
      const o = n * 4,
        u = ups[n]
      let x = out[o],
        y = out[o + 1],
        z = out[o + 2],
        s = out[o + 3]
      if (n === IX.spine_03 || n === IX.spine_01) {
        const ax = leanX,
          ay = n === IX.spine_03 ? turn * 0.12 + leanY : leanY * 0.5,
          az = leanZ,
          l = 1 / Math.sqrt(1 + ax * ax + ay * ay + az * az),
          qx = ax * l,
          qy = ay * l,
          qz = az * l,
          x2 = l * x + qx * s + qy * z - qz * y,
          y2 = l * y - qx * z + qy * s + qz * x,
          z2 = l * z + qx * y - qy * x + qz * s,
          s2 = l * s - qx * x - qy * y - qz * z
        x = x2
        y = y2
        z = z2
        s = s2
      }
      if (legs) {
        const k =
          n === IX.thigh_l || n === IX.calf_l || n === IX.foot_l
            ? 0
            : n === IX.thigh_r || n === IX.calf_r || n === IX.foot_r
              ? 1
              : -1
        if (k >= 0) {
          const [a1, a2] = legs[k],
            w = (n === IX.thigh_l || n === IX.thigh_r ? a1 : n === IX.calf_l || n === IX.calf_r ? a2 : -a1 - a2) / 2,
            ax = Math.sin(w),
            l = Math.cos(w),
            x2 = l * x + ax * s,
            y2 = l * y - ax * z,
            z2 = l * z + ax * y,
            s2 = l * s - ax * x
          x = x2
          y = y2
          z = z2
          s = s2
        }
      }
      if (u < 0) {
        Q[0] = x
        Q[1] = y
        Q[2] = z
        Q[3] = s
        P[0] = out[B * 4]
        P[1] = out[B * 4 + 1]
        P[2] = out[B * 4 + 2]
      } else {
        const v = u * 4,
          a0 = Q[v],
          a1 = Q[v + 1],
          a2 = Q[v + 2],
          a3 = Q[v + 3]
        Q[o] = a3 * x + a0 * s + a1 * z - a2 * y
        Q[o + 1] = a3 * y - a0 * z + a1 * s + a2 * x
        Q[o + 2] = a3 * z + a0 * y - a1 * x + a2 * s
        Q[o + 3] = a3 * s - a0 * x - a1 * y - a2 * z
        if (n === IX.neck_01 || n === IX.Head) {
          const k1 = n === IX.Head ? m.keen : m.keen * 0.5,
            sy = Math.sin(turn / 2),
            cy = Math.cos(turn / 2),
            sx = Math.sin(nod / 2),
            cx = Math.cos(nod / 2),
            g0 = cy * sx,
            g1 = sy * cx,
            g2 = -sy * sx,
            g3 = cy * cx,
            e = Q[o] * g0 + Q[o + 1] * g1 + Q[o + 2] * g2 + Q[o + 3] * g3 < 0 ? -k1 : k1,
            h = 1 - k1,
            b0 = Q[o] * h + g0 * e,
            b1 = Q[o + 1] * h + g1 * e,
            b2 = Q[o + 2] * h + g2 * e,
            b3 = Q[o + 3] * h + g3 * e,
            l = 1 / Math.sqrt(b0 * b0 + b1 * b1 + b2 * b2 + b3 * b3)
          Q[o] = b0 * l
          Q[o + 1] = b1 * l
          Q[o + 2] = b2 * l
          Q[o + 3] = b3 * l
        }
        const r0 = J[n][0] - J[u][0],
          r1 = J[n][1] - J[u][1],
          r2 = J[n][2] - J[u][2],
          t0 = 2 * (a1 * r2 - a2 * r1),
          t1 = 2 * (a2 * r0 - a0 * r2),
          t2 = 2 * (a0 * r1 - a1 * r0)
        P[n * 3] = P[u * 3] + r0 + a3 * t0 + a1 * t2 - a2 * t1
        P[n * 3 + 1] = P[u * 3 + 1] + r1 + a3 * t1 + a2 * t0 - a0 * t2
        P[n * 3 + 2] = P[u * 3 + 2] + r2 + a3 * t2 + a0 * t1 - a1 * t0
      }
    }
    m.feet = (P[IX.foot_l * 3 + 2] + P[IX.foot_r * 3 + 2]) / 2
    const yaw = m.yaw + (m.face - m.yaw) * m.lean,
      k0 = m.size,
      cy = Math.cos(yaw) * k0,
      sy = Math.sin(yaw) * k0,
      mx = m.flip,
      wx = m.x - Math.sin(m.face) * m.push * 0.34,
      wz = m.z - Math.cos(m.face) * m.push * 0.34,
      hop = Math.sin(clamp(m.pushed / 0.3, 0, 1) * Math.PI) * m.kick * 0.07
    m.here = wx + (m.path ? sy * out[B * 4 + 2] : 0)
    for (let n = 0; n < B; n++) {
      const o = n * 4,
        x = Q[o],
        y = Q[o + 1],
        z = Q[o + 2],
        s = Q[o + 3],
        r = (i * B + n) * 12,
        j = J[n],
        big = n === IX.Head ? m.skull : null,
        ex = big ? big[0] : 1,
        ey = big ? big[1] : 1,
        ez = big ? big[2] : 1,
        m00 = (1 - 2 * (y * y + z * z)) * ex,
        m01 = 2 * (x * y - z * s) * ey,
        m02 = 2 * (x * z + y * s) * ez,
        m10 = 2 * (x * y + z * s) * ex,
        m11 = (1 - 2 * (x * x + z * z)) * ey,
        m12 = 2 * (y * z - x * s) * ez,
        m20 = 2 * (x * z - y * s) * ex,
        m21 = 2 * (y * z + x * s) * ey,
        m22 = (1 - 2 * (x * x + y * y)) * ez
      const p0 = P[n * 3] - m00 * j[0] - m01 * j[1] - m02 * j[2],
        p1 = P[n * 3 + 1] - m10 * j[0] - m11 * j[1] - m12 * j[2],
        p2 = P[n * 3 + 2] - m20 * j[0] - m21 * j[1] - m22 * j[2],
        cm = cy * mx,
        sm = sy * mx
      bone[r] = cm * m00 + sy * m20
      bone[r + 1] = cm * m01 + sy * m21
      bone[r + 2] = cm * m02 + sy * m22
      bone[r + 3] = cm * p0 + sy * p2 + wx
      bone[r + 4] = k0 * m10
      bone[r + 5] = k0 * m11
      bone[r + 6] = k0 * m12
      bone[r + 7] = k0 * p1 + m.y + hop
      bone[r + 8] = -sm * m00 + cy * m20
      bone[r + 9] = -sm * m01 + cy * m21
      bone[r + 10] = -sm * m02 + cy * m22
      bone[r + 11] = -sm * p0 + cy * p2 + wz
    }
  }
}
