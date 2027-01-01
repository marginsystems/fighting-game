// @ts-nocheck
import { add, sub, rot, qmul, qinv, qy, qlimb, Q0 } from '../math.ts'
import { FINGERS } from './skeleton.ts'

const NAMES = {
    waist: 'spine_01',
    spine: 'spine_02',
    chest: 'spine_03',
    neck: 'neck_01',
    head: 'Head',
    root: 'pelvis',
  },
  SIDED = {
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
export const jointName = (bone) => NAMES[bone] || `${SIDED[bone.slice(0, -1)]}_${bone.slice(-1).toLowerCase()}`
export const FACE = qy(Math.PI / 2)

export function fitPack(skeleton, joints) {
  const k = skeleton.size,
    place = (p) => {
      const v = rot(FACE, p)
      return [v[0] * k, v[1] * k + skeleton.sole, v[2] * k]
    },
    turn = (q) => qmul(FACE, q)
  const rest = joints.map((j) => ({ name: j.name, up: j.parent, p: place(j.p), q: turn(j.q) })),
    by = new Map(rest.map((j, i) => [j.name, i])),
    own = new Map()
  const lie = (bone, i) => {
    const stem = bone.replace(/\d?[RL]$/, ''),
      side = bone.endsWith('L') ? -1 : 1,
      down = rot(rest[i].q, [0, 1, 0])
    if (stem === 'arm' || stem === 'fore' || stem === 'hand') return qlimb(down, [0, side, 0])
    if (stem === 'thigh' || stem === 'shin') return qlimb(down, [0, 0, 1])
    if (FINGERS.includes(stem)) return lie('hand' + bone.slice(-1), by.get(side > 0 ? 'hand_r' : 'hand_l'))
    return Q0
  }
  skeleton.bones.forEach((b, i) => {
    const j = by.get(jointName(b.name))
    if (j === undefined) throw new Error(`the body has no joint ${jointName(b.name)}`)
    own.set(j, [i, qinv(lie(b.name, j))])
  })
  const links = rest.map((j, i) => {
    let u = i
    while (u >= 0 && !own.has(u)) u = rest[u].up
    if (u < 0) u = by.get('pelvis')
    const [bone, back] = own.get(u)
    return { bone, at: u === i ? null : rot(back, sub(j.p, rest[u].p)), q: qmul(back, j.q) }
  })
  return {
    rest,
    place,
    turn,
    index: by,
    pose(rig, P, Q) {
      links.forEach((l, i) => {
        const q = rig.q[l.bone]
        P[i] = l.at ? add(rig.p[l.bone], rot(q, l.at)) : rig.p[l.bone]
        Q[i] = qmul(q, l.q)
      })
    },
  }
}
