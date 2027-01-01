import type { Take, Crouch } from './types.ts'
import { alignTurns } from './takes.ts'
import type { Vec3, Quat } from '../../math.ts'
import type { Player } from './player.ts'
import { RAD, clamp, cross, dot, len, qaxis, qbasis, qbetween, qinv, qmul, rot, smooth, sub, unit } from '../../math.ts'

interface CrouchedLeg {
  hip: number
  knee: number
  foot: number
  toe: number
  a: number
  b: number
  thigh: Quat
  shin: Quat
  ahead: Vec3
  now?: LegPose
}
interface LegPose {
  thigh: Quat
  shin: Quat
  foot: Quat
  toe: Quat
}

const pitch = (deg: number) => qaxis(0, 0, 1, -deg * RAD),
  frame = (down: Vec3, hinge: Vec3) => {
    const y = unit(down.map((v: number) => -v)),
      z = unit(
        sub(
          hinge,
          y.map((v) => v * dot(hinge, y)),
        ),
      )
    return qbasis(cross(y, z), y, z)
  }

export function low(
  player: Player,
  take: Take,
  { top = 1.2, tilt = 18, bow = 16, back = 0.05, arms = 0.55 }: Crouch = {},
): Take {
  const { bones, index, t, rest, home, n: B } = player,
    N = take.n,
    id = (x: string) => index.get(x),
    q = new Float32Array(take.q.length),
    p = new Float32Array(take.p.length)
  const spine = ['Spine', 'Spine1', 'Spine2'].map(id),
    neck = [id('Neck'), id('Head')],
    arm = [id('LeftArm'), id('RightArm')],
    crown = id('HeadTop_End') ?? id('Head')
  const legs = ['Left', 'Right'].map((s): CrouchedLeg | null => {
    const [hip, knee, foot, toe] = ['UpLeg', 'Leg', 'Foot', 'ToeBase'].map((n) => id(s + n))
    if (hip === undefined || knee === undefined || foot === undefined || toe === undefined) return null
    return {
      hip,
      knee,
      foot,
      toe,
      a: len(t[knee]),
      b: len(t[foot]),
      thigh: qinv(frame(sub(bones[knee].p, bones[hip].p), [0, 0, 1])),
      shin: qinv(frame(sub(bones[foot].p, bones[knee].p), [0, 0, 1])),
      ahead: unit([bones[toe].p[0] - bones[foot].p[0], 0, bones[toe].p[2] - bones[foot].p[2]]),
    }
  })
  if (crown === undefined || !legs.every((l) => l !== null)) return take
  const pose = (i: number, drop: number) => {
    const P: Vec3[] = [],
      R: Quat[] = [],
      P0: Vec3[] = [],
      R0: Quat[] = [],
      L = (b: number): Quat => {
        const k = (i * B + b) * 4
        return [take.q[k], take.q[k + 1], take.q[k + 2], take.q[k + 3]]
      },
      hold: Vec3 = [take.p[i * 3], take.p[i * 3 + 1], take.p[i * 3 + 2]]
    const put = (b: number, P: Vec3[], R: Quat[], l: Quat, start: Vec3) => {
      const up = bones[b].up
      if (up < 0) {
        P[b] = start
        R[b] = l
      } else {
        const v = rot(R[up], t[b])
        P[b] = [P[up][0] + v[0], P[up][1] + v[1], P[up][2] + v[2]]
        R[b] = qmul(R[up], l)
      }
    }
    for (let b = 0; b < B; b++) put(b, P0, R0, L(b), hold)
    for (let b = 0; b < B; b++) {
      put(b, P, R, L(b), [hold[0] - back, hold[1] - drop, hold[2]])
      if (bones[b].up < 0) R[b] = qmul(pitch(tilt), R[b])
      else if (spine.includes(b)) R[b] = qmul(pitch(bow / 3), R[b])
      else if (neck.includes(b)) R[b] = qmul(pitch(-(tilt + bow) * 0.46), R[b])
      else if (arm.includes(b)) R[b] = qmul(pitch(-(tilt + bow) * arms), R[b])
      const l = legs.find((l) => l.hip === b)
      if (l) {
        const way = rot(qmul(R0[l.foot], home[l.foot]), l.ahead),
          d = unit([way[0], 0, way[2]]),
          side = [-d[2], 0, d[0]],
          ball = P0[l.toe],
          A = P[b]
        let lift = 0,
          F = P0[l.foot],
          K: number[] = F,
          h: Vec3 = [0, 0, 1]
        const high = smooth(0.16, 0.3, F[1]),
          along = unit(sub(F, P0[b])),
          own = high
            ? [l.hip, l.knee].reduce<number[]>(
                (s, k) => {
                  const v = rot(qmul(R0[k], home[k]), [1, 0, 0])
                  return s.map((x, j) => x + v[j])
                },
                [0, 0, 0],
              )
            : d,
          front = high ? unit(own.map((x: number, j) => x - along[j] * dot(own, along))) : d
        for (let k = 0; k < 6; k++) {
          const v = sub(F, A),
            c = clamp(len(v), Math.abs(l.a - l.b) + 0.02, (l.a + l.b) * 0.998),
            u = unit(v),
            to = high ? rot(qbetween(along, u), front).map((x, j) => x * high + d[j] * (1 - high)) : d,
            g = unit(
              sub(
                to,
                u.map((x) => x * dot(to, u)),
              ),
            ),
            x = (l.a * l.a - l.b * l.b + c * c) / (2 * c),
            y = Math.sqrt(Math.max(0, l.a * l.a - x * x))
          K = [0, 1, 2].map((j) => A[j] + u[j] * x + g[j] * y)
          h = unit(cross(u, g))
          const over = Math.asin(clamp(dot(unit(sub(K, F)), d), -1, 1)) / RAD
          if (P0[l.foot][1] > 0.22) break
          lift = clamp(lift + (over - 34) * 0.5, 0, 48)
          const r = rot(qaxis(side[0], side[1], side[2], -lift * RAD), sub(P0[l.foot], ball))
          F = [ball[0] + r[0], ball[1] + r[1], ball[2] + r[2]]
        }
        l.now = {
          thigh: qmul(qmul(frame(sub(K, A), h), l.thigh), rest[b]),
          shin: qmul(qmul(frame(sub(F, K), h), l.shin), rest[l.knee]),
          foot: qmul(qaxis(side[0], side[1], side[2], -lift * RAD), R0[l.foot]),
          toe: R0[l.toe],
        }
        R[b] = l.now.thigh
      }
      for (const l of legs) {
        if (!l.now) continue
        if (b === l.knee) R[b] = l.now.shin
        if (b === l.foot) R[b] = l.now.foot
        if (b === l.toe) R[b] = l.now.toe
      }
    }
    return { P, R }
  }
  let a = 0,
    b = 0.75
  const mid = Math.floor(N / 2)
  for (let k = 0; k < 14; k++) {
    const m = (a + b) / 2
    if (pose(mid, m).P[crown][1] > top) a = m
    else b = m
  }
  for (let i = 0; i < N; i++) {
    const { P, R } = pose(i, a)
    p.set(P[0], i * 3)
    for (let b = 0; b < B; b++) {
      const up = bones[b].up
      q.set(up < 0 ? R[b] : qmul(qinv(R[up]), R[b]), (i * B + b) * 4)
    }
  }
  alignTurns(q, B)
  return { ...take, q, p }
}
