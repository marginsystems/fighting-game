import type { BoneTransform, Human, SolvedPose } from '../anim/bones.ts'
import type { Quat, Vec3, Numbers } from '../math.ts'
import { FINGERS } from '../anim/bones.ts'
import { add, sub, rot, qmul, qinv, qy, qlimb, Q0 } from '../math.ts'

export interface Joint {
  name: string
  parent: number
  p: Vec3
  q: Quat
}

const NAMES: Record<string, string> = {
    waist: 'spine_01',
    spine: 'spine_02',
    chest: 'spine_03',
    neck: 'neck_01',
    head: 'Head',
    root: 'pelvis',
  },
  SIDED: Record<string, string> = {
    collar: 'clavicle',
    arm: 'upperarm',
    fore: 'lowerarm',
    hand: 'hand',
    thigh: 'thigh',
    shin: 'calf',
    foot: 'foot',
    toe: 'ball',
  }
for (const f of FINGERS) for (const i of [1, 2, 3]) SIDED[f + i] = `${f}_0${i}`
export const jointName = (bone: string): string =>
  NAMES[bone] || `${SIDED[bone.slice(0, -1)]}_${bone.slice(-1).toLowerCase()}`
const FACE = qy(Math.PI / 2)

export interface FitPack {
  rest: BoneTransform[]
  place: (p: Numbers) => Vec3
  turn: (q: Numbers) => Quat
  index: Map<string, number>
  pose(rig: SolvedPose, positions: Vec3[], rotations: Quat[]): void
}

export function fitPack(skeleton: Human, joints: Joint[]): FitPack {
  const k = skeleton.size,
    place = (p: Numbers): Vec3 => {
      const v = rot(FACE, p)
      return [v[0] * k, v[1] * k + skeleton.sole, v[2] * k]
    },
    turn = (q: Numbers) => qmul(FACE, q)
  const rest: BoneTransform[] = joints.map((j) => ({ name: j.name, up: j.parent, p: place(j.p), q: turn(j.q) })),
    by = new Map(rest.map((j, i) => [j.name, i])),
    own = new Map<number, [bone: number, back: Quat]>()
  const required = (name: string): number => {
    const i = by.get(name)
    if (i === undefined) throw new Error(`the body has no joint ${name}`)
    return i
  }
  const lie = (bone: string, i: number): Quat => {
    const stem = bone.replace(/\d?[RL]$/, ''),
      side = bone.endsWith('L') ? -1 : 1,
      down = rot(rest[i].q, [0, 1, 0])
    if (stem === 'arm' || stem === 'fore' || stem === 'hand') return qlimb(down, [0, side, 0])
    if (stem === 'thigh' || stem === 'shin') return qlimb(down, [0, 0, 1])
    if (FINGERS.some((finger) => finger === stem))
      return lie('hand' + bone.slice(-1), required(side > 0 ? 'hand_r' : 'hand_l'))
    return Q0
  }
  skeleton.bones.forEach((b, i) => {
    const j = required(jointName(b.name))
    own.set(j, [i, qinv(lie(b.name, j))])
  })
  const links = rest.map((j, i) => {
    let u = i
    while (u >= 0 && !own.has(u)) u = rest[u].up
    if (u < 0) u = required('pelvis')
    const parent = own.get(u)
    if (!parent) throw new Error(`No pose for ${j.name}`)
    const [bone, back] = parent
    return { bone, at: u === i ? null : rot(back, sub(j.p, rest[u].p)), q: qmul(back, j.q) }
  })
  return {
    rest,
    place,
    turn,
    index: by,
    pose(rig: SolvedPose, P: Vec3[], Q: Quat[]): void {
      links.forEach((l, i) => {
        const q = rig.q[l.bone]
        P[i] = l.at ? add(rig.p[l.bone], rot(q, l.at)) : rig.p[l.bone]
        Q[i] = qmul(q, l.q)
      })
    },
  }
}
