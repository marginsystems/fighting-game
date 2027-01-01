import type { Quat, Vec3 } from '../../math.ts'
import { add, dot, len, mad, qbetween, qmul, qunit, qy, rot, sub, unit } from '../../math.ts'
import { BONES } from './strides.ts'

const slot = (name: string) => 4 * BONES.indexOf(name)
const stride = 4 * BONES.length

export interface StrideClip {
  turns: Int16Array
  n: number
  time: number
  way: number
  hip: number[]
}

interface SupportLeg {
  side: string
  start: Vec3
  ankle: Vec3
  socket: Vec3
  upper: Vec3
  lower: Vec3
  a: number
  b: number
  forward: Vec3
  yaw: Quat
  shoe: Quat
}

export function fitStand(clip: StrideClip, rest: (name: string) => Vec3, leg: number): StrideClip {
  const turns = clip.turns.slice(),
    hip = clip.hip.slice()
  const high = Math.max(...hip.filter((_, i: number) => i % 4 === 1))
  const legs = ['L', 'R'].map((side): SupportLeg => {
    const sign = side === 'R' ? 1 : -1
    const [thigh, shin, foot, toe] = ['thigh', 'shin', 'foot', 'toe'].map((b) => rest(b + side))
    const upper = sub(shin, thigh),
      lower = sub(foot, shin),
      boot = sub(toe, foot)
    const angle = sign * 0.14,
      yaw = qy(-angle)
    const ankle: Vec3 = [
      (hip[0] - 0.032 - sign * 0.045) * leg,
      foot[1],
      sign * (Math.abs(thigh[2] - rest('root')[2]) + 0.008 * leg),
    ]
    return {
      side,
      start: [0, 0, 0],
      ankle,
      socket: sub(thigh, rest('root')),
      upper,
      lower,
      a: len(upper),
      b: len(lower),
      forward: rot(yaw, [1, 0, 0]),
      yaw,
      shoe: qy(Math.atan2(boot[2], boot[0]) - angle),
    }
  })
  for (let i = 0; i < clip.n; i++) {
    const at = i * stride,
      h = i * 4,
      r = at + slot('root')
    const root = qunit(turns.subarray(r, r + 4))
    const put = (name: string, q: Quat) =>
      turns.set(
        q.map((v: number) => Math.round(v * 32767)),
        at + slot(name),
      )
    let height = Infinity
    for (const limb of legs) {
      const { socket, ankle, a, b } = limb
      const p = (limb.start = add([hip[h] * leg, 0, hip[h + 2] * leg], rot(root, socket)))
      const reach = (a + b) * 0.996
      height = Math.min(
        height,
        ankle[1] - p[1] + Math.sqrt(reach ** 2 - (ankle[0] - p[0]) ** 2 - (ankle[2] - p[2]) ** 2),
      )
    }
    height += 0.45 * (hip[h + 1] - high) * leg
    hip[h + 1] = height / leg
    hip[h + 3] = 0
    for (const { side, start, ankle, upper, lower, a, b, forward, yaw, shoe } of legs) {
      start[1] += height
      const d = sub(ankle, start),
        axis = unit(d),
        reach = len(d)
      const along = (a * a - b * b + reach * reach) / (2 * reach)
      const bend = unit(mad(forward, axis, -dot(forward, axis)))
      const knee = mad(mad(start, axis, along), bend, Math.sqrt(Math.max(0, a * a - along * along)))
      const aim = (bone: Vec3, goal: Vec3) => qmul(qbetween(unit(rot(yaw, bone)), unit(goal)), yaw)
      put('thigh' + side, aim(upper, sub(knee, start)))
      put('shin' + side, aim(lower, sub(ankle, knee)))
      put('foot' + side, shoe)
      put('toe' + side, shoe)
    }
  }
  return { ...clip, turns, hip }
}
