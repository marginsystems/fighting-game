// Fit the breathing loop once per body, before it is blended into a stride.
// The recording faces +X, with +Z on the right. Each rig has its own hip
// sockets, boot angle and leg lengths. Rotations here are world rest deltas.
import { add, dot, len, mad, qbetween, qmul, qunit, qy, rot, sub, unit } from '../../math.js'
import { BONES } from './strides.js'

const slot = name => 4 * BONES.indexOf(name)
const stride = 4 * BONES.length

export function fitStand(clip, rest, leg) {
  const turns = clip.turns.slice(), hip = clip.hip.slice()
  const high = Math.max(...hip.filter((_, i) => i % 4 === 1))
  const legs = ['L', 'R'].map(side => {
    const sign = side === 'R' ? 1 : -1
    const [thigh, shin, foot, toe] = ['thigh', 'shin', 'foot', 'toe'].map(b => rest(b + side))
    const upper = sub(shin, thigh), lower = sub(foot, shin), boot = sub(toe, foot)
    const angle = sign * .14, yaw = qy(-angle)
    // Left slightly ahead, weight between the heels. Keep the toes pointing
    // with the knees even on a model bound with its feet turned out.
    const ankle = [(hip[0] - .032 - sign * .045) * leg, foot[1], sign * (Math.abs(thigh[2] - rest('root')[2]) + .008 * leg)]
    return { side, ankle, socket: sub(thigh, rest('root')), upper, lower, a: len(upper), b: len(lower),
      forward: rot(yaw, [1, 0, 0]), yaw, shoe: qy(Math.atan2(boot[2], boot[0]) - angle) }
  })
  for (let i = 0; i < clip.n; i++) {
    const at = i * stride, h = i * 4, r = at + slot('root')
    const root = qunit(turns.subarray(r, r + 4))
    const put = (name, q) => turns.set(q.map(v => Math.round(v * 32767)), at + slot(name))
    // One pelvis height satisfies both legs. Leave the knees soft and
    // preserve a little of the recorded vertical weight shift.
    let height = Infinity
    for (const limb of legs) {
      const { socket, ankle, a, b } = limb
      const p = limb.start = add([hip[h] * leg, 0, hip[h + 2] * leg], rot(root, socket))
      const reach = (a + b) * .996
      height = Math.min(height, ankle[1] - p[1] + Math.sqrt(reach ** 2 - (ankle[0] - p[0]) ** 2 - (ankle[2] - p[2]) ** 2))
    }
    height += .45 * (hip[h + 1] - high) * leg
    hip[h + 1] = height / leg
    hip[h + 3] = 0
    for (const { side, start, ankle, upper, lower, a, b, forward, yaw, shoe } of legs) {
      start[1] += height
      const d = sub(ankle, start), axis = unit(d), reach = len(d)
      const along = (a * a - b * b + reach * reach) / (2 * reach)
      const bend = unit(mad(forward, axis, -dot(forward, axis)))
      const knee = mad(mad(start, axis, along), bend, Math.sqrt(Math.max(0, a * a - along * along)))
      const aim = (bone, goal) => qmul(qbetween(unit(rot(yaw, bone)), unit(goal)), yaw)
      put('thigh' + side, aim(upper, sub(knee, start)))
      put('shin' + side, aim(lower, sub(ankle, knee)))
      put('foot' + side, shoe)
      put('toe' + side, shoe)
    }
  }
  return { ...clip, turns, hip }
}
