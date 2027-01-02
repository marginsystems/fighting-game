import type { Quat, Vec3 } from '../math.ts'
import type { TakePlan } from './takes.ts'
import type { Touch } from './touch.ts'
import { recorded } from './scene.ts'
import { add, qinv, qmul, rot } from '../math.ts'

export const aside = (p: Vec3): Vec3 => [p[0], p[1], -p[2]]

export const reflected = (plan: TakePlan): TakePlan =>
  plan.map(([t, part]) => {
    const [x, z, h] = Array.isArray(part.at) ? part.at : [0, 0, 0]
    return [t, { ...part, take: part.take + '~', at: [x, -z, -h] }]
  })

function reflect({ h, rig: { p, q } }: Touch): void {
  const { pair } = recorded(h).anim,
    P = pair.map((i) => aside(p[i])),
    Q = pair.map((i): Quat => [-q[i][0], -q[i][1], q[i][2], q[i][3]])
  P.forEach((v, i) => {
    p[i] = v
    q[i] = Q[i]
  })
}

function single({ h }: Touch): boolean[] {
  const { pair, bones } = recorded(h).anim,
    out: boolean[] = []
  bones.forEach(({ up }, i) => out.push(pair[i] === i && up >= 0 && (out[up] || pair[up] !== up)))
  return out
}

export function otherSide(bodies: Touch[], solve: () => void): void {
  const kept = bodies.map((t) => {
    const { q, bones } = t.rig
    return single(t).map((own, i) => (own ? qmul(qinv(q[bones[i].up]), q[i]) : null))
  })
  bodies.forEach(reflect)
  solve()
  bodies.forEach((t, n) => {
    reflect(t)
    const { p, q, bones } = t.rig,
      { down } = recorded(t.h).anim.rig
    bones.forEach(({ up, at }, i) => {
      if (up < 0) return
      const own = kept[n][i],
        d = down[up]
      if (own) q[i] = qmul(q[up], own)
      p[i] = add(p[up], rot(q[up], d ? rot(qinv(d), at) : at))
    })
  })
}
