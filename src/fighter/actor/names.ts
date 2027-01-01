import type { BoneTransform } from '../../anim/bones.ts'
import { FINGERS } from '../../anim/bones.ts'
import { jointOf } from '../../anim/mocap/joints.ts'
import { jointName } from '../pack.ts'

const OURS = [
  'root',
  'waist',
  'spine',
  'chest',
  'neck',
  'head',
  ...['R', 'L'].flatMap((s) => [
    ...['collar', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe'].map((b) => b + s),
    ...FINGERS.flatMap((f) => [1, 2, 3].map((i) => f + i + s)),
  ]),
]
const own = new Map(OURS.map((b) => [jointOf(b), b]))

export function nameBones(joints: BoneTransform[]): {
  bones: (BoneTransform & { ours: string })[]
  index: Map<string, number>
} {
  const bones = joints.map((j) => ({
    name: own.has(j.name) ? jointName(own.get(j.name) ?? 'root') : 'x_' + j.name,
    up: j.up,
    p: j.p,
    q: j.q,
    ours: 'root',
  }))
  for (let i = 0; i < bones.length; i++) {
    let u = i
    while (u >= 0 && !own.has(joints[u].name)) u = joints[u].up
    bones[i].ours = u >= 0 ? (own.get(joints[u].name) ?? 'root') : 'root'
  }
  return { bones, index: new Map(bones.map((b, i) => [b.name, i])) }
}
