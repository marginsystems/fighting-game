import type { CastMember, RecordedMember, MageMember } from '../fighter/cast.ts'
import type { Balls } from '../anim/mocap/apart.ts'
import type { Vec3 } from '../math.ts'
import type { EchoBody } from './echo.ts'
import { huskOf } from './mage-husk.ts'

export interface Victim {
  readonly body: EchoBody
  readonly size: number
  bone(name: string): number[]
  joints(): Balls['p']
}

const recorded = (h: RecordedMember): Victim => ({
  body: h.body,
  size: h.balls.list[0][3] / 0.095,
  bone: h.bone,
  joints: () => {
    const g = h.body.group.position
    return { index: h.anim.index, P: h.anim.P.map((p): Vec3 => [g.x + h.face * p[0], g.y + p[1], g.z + p[2]]) }
  },
})

const mage = (h: MageMember): Victim => ({
  body: huskOf(h),
  size: h.balls.list[0][3] / 0.095,
  bone: (name) => {
    const p = h.bone(name)
    if (!p) throw new Error('Dawn Mage has no joint ' + name)
    return p
  },
  joints: () => {
    const { index, P } = h.balls.p,
      x = h.place + h.body.group.position.x
    return { index, P: P.map((p): Vec3 => [x + h.face * p[0], p[1], p[2]]) }
  },
})

const known = new WeakMap<CastMember, Victim>()
export function victimOf(h: CastMember): Victim | null {
  let v = known.get(h)
  if (!v) {
    if (h.mocap) v = recorded(h)
    else if (h.tape) v = mage(h)
    else return null
    known.set(h, v)
  }
  return v
}
