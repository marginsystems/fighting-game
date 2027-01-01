import type { Player } from './player.ts'
import type { Take } from './types.ts'
import type { Quat, Vec3 } from '../../math.ts'
import { cross, mad, nlerp, qbetween, qinv, qmul, rot, smooth, sub, unit } from '../../math.ts'

const TURNS = new Map([
  ['sweep_360b', [17, 27, 41, 51]],
  ['spin_back', [30, 44, 57, 73]],
  ['round_kick', [12, 21, 31, 44]],
])

function tuck({ bones, index, t }: Player, [shoulder, arm, elbow, hand]: number[], pose: Float32Array) {
  const chest = bones[shoulder].up,
    right = index.get('RightArm'),
    neck = index.get('Neck')
  if (chest < 0 || right === undefined || neck === undefined) return
  const local = qinv(bones[chest].q)
  const left = rot(local, unit(sub(bones[arm].p, bones[right].p)))
  const up = rot(local, unit(sub(bones[neck].p, bones[chest].p)))
  const face = unit(cross(left, up))
  const along = (x: number, y: number, z: number) => unit(mad(mad(mad([0, 0, 0], face, x), up, y), left, z))
  const joint = (b: number) => pose.subarray(b * 4, b * 4 + 4)
  let parent: Float32Array | Quat = joint(shoulder)
  const goals: [bone: number, end: number, target: Vec3][] = [
    [arm, elbow, along(0.18, -0.96, 0.23)],
    [elbow, hand, along(0.59, 0.66, -0.47)],
  ]
  for (const [b, end, to] of goals) {
    const aim = rot(qinv(parent), to),
      q = joint(b)
    const swing = qbetween(unit(rot(q, t[end])), aim)
    q.set(nlerp(q, qmul(swing, q), 0.94))
    parent = qmul(parent, q)
  }
}

export function shapeArms(player: Player, take: Take): Take {
  const salute = take.name === 'win_box',
    turn = TURNS.get(take.name)
  if (!salute && !turn) return take
  const { index, n, t, bones, takes } = player
  const guard = takes.idle_box
  if (!guard || guard.n < 2) return take
  const chain = ['LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand'].map((b) => index.get(b))
  if (!chain.every((b) => b !== undefined)) return take
  const wrists: [hand: number, knuckle: number][] = []
  for (const side of ['Left', 'Right']) {
    const hand = index.get(side + 'Hand'),
      knuckle = index.get(side + 'HandMiddle1')
    if (hand !== undefined && knuckle !== undefined && bones[knuckle].up === hand) wrists.push([hand, knuckle])
  }
  const q = take.q.slice(),
    stride = 4 * n,
    pose = new Float32Array(stride),
    hip = [0, 0, 0]
  for (let i = 0; i < take.n; i++) {
    const w = !turn ? smooth(3, 15, i) : smooth(turn[0], turn[1], i) * (1 - smooth(turn[2], turn[3], i))
    const start = i * stride
    if (w) {
      player.sample(guard, i * 0.45, pose, hip, true)
      if (salute) tuck(player, chain, pose)
      for (const b of chain) {
        const j = start + b * 4
        q.set(nlerp(q.subarray(j, j + 4), pose.subarray(b * 4, b * 4 + 4), w * (salute ? 1 : 0.84)), j)
      }
    }
    for (const [hand, knuckle] of wrists) {
      const j = start + hand * 4,
        a = q.subarray(j, j + 4)
      const delta = qbetween(unit(rot(a, t[knuckle])), unit(t[hand]))
      q.set(nlerp(a, qmul(delta, a), salute ? 0.8 : 0.74), j)
    }
    if (i)
      for (const b of [...chain, index.get('RightHand')]) {
        if (b === undefined) continue
        const j = start + b * 4,
          k = j - stride
        if (q[j] * q[k] + q[j + 1] * q[k + 1] + q[j + 2] * q[k + 2] + q[j + 3] * q[k + 3] < 0)
          for (let c = 0; c < 4; c++) q[j + c] = -q[j + c]
      }
  }
  return { ...take, q }
}
