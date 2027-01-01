import type { Bone, SolvedPose } from '../../anim/bones.ts'
import type { MocapBody } from '../mixamo.ts'
import type { XrayBody } from '../shared/xray_fit.ts'
import { required } from '../shared/xray_fit.ts'
import { sub, qmul, qinv, Q0 } from '../../math.ts'
import { jointOf } from '../../anim/mocap/joints.ts'
import { FINGERS } from '../../anim/bones.ts'

type Link = [name: string, parent: string | null]
const LIST: Link[] = [
  ['root', null],
  ['waist', 'root'],
  ['spine', 'waist'],
  ['chest', 'spine'],
  ['neck', 'chest'],
  ['head', 'neck'],
  ...['R', 'L'].flatMap((s): Link[] => [
    ['collar' + s, 'chest'],
    ['arm' + s, 'collar' + s],
    ['fore' + s, 'arm' + s],
    ['hand' + s, 'fore' + s],
    ...FINGERS.flatMap((f) => [1, 2, 3].map((i): Link => [f + i + s, i > 1 ? f + (i - 1) + s : 'hand' + s])),
    ['thigh' + s, 'root'],
    ['shin' + s, 'thigh' + s],
    ['foot' + s, 'shin' + s],
    ['toe' + s, 'foot' + s],
  ]),
]

export function insideOf(body: MocapBody, home: Pick<MocapBody, 'P' | 'D'>): XrayBody {
  const own = LIST.map(([n]) => required(body.actor.index, jointOf(n))),
    index = new Map(LIST.map(([n], i) => [n, i]))
  const bones = LIST.map(([name, parent], i): Bone => {
    const up = parent ? required(index, parent) : -1
    return { name, parent, up, at: up < 0 ? [...home.P[own[i]]] : sub(home.P[own[i]], home.P[own[up]]) }
  })
  const back = own.map((i) => qinv(home.D[i])),
    rig: SolvedPose = { p: own.map(() => [0, 0, 0]), q: own.map(() => Q0) }
  return {
    skeleton: { bones, index },
    who: body.who,
    group: body.group,
    bones: body.bones,
    joints: body.joints,
    index: body.index,
    parts: body.parts,
    under: body.under,
    get eyes() {
      return body.eyes
    },
    get act() {
      return body.act
    },
    get facing() {
      return body.facing
    },
    get pose() {
      return body.pose
    },
    get meshes() {
      return body.meshes
    },
    get plainBones() {
      return body.skeleton
    },
    get rig() {
      own.forEach((i, k) => {
        rig.p[k] = body.P[i]
        rig.q[k] = qmul(body.D[i], back[k])
      })
      return rig
    },
    solve(_, P, D) {
      home.P.forEach((p, i) => {
        P[i] = [...p]
        D[i] = home.D[i]
      })
    },
  }
}
