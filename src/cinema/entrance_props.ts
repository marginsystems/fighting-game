import type { Scene } from './scene.ts'
import type { Knife } from './scene.ts'
import type { Touch } from './touch.ts'
import type { Force } from '../sim/types.ts'
import { add, sub, rot, len, qmul, qz, clamp } from '../math.ts'
import { inHand } from './props.ts'

const FALL = 9.8 / 3600
const RIGHT = 0.38,
  aside = (s: Scene): number => RIGHT * s.face * clamp((s.world.director.cam.aspect - 0.8) / 0.8)
const clang = (q: Scene, p: number[], kind: Force = 'solid'): void => {
  const [x, y, z] = q.w(p)
  for (const dir of [1, -1])
    q.world.fx.hit?.({ x, y, z, dir, kind, power: 1, what: 'steel', level: 'high', scene: q.id })
}
function flying(A: Touch, side: string, thing: Knife, palm: number[], turn: number): void {
  inHand(A, side, thing)
  const i = A.index('hand' + side),
    q = A.rig.q[i],
    size = len(A.rig.bones[A.index('middle1' + side)].at),
    own = add(A.rig.p[i], rot(q, [0, -size * 0.82, (side === 'R' ? -1 : 1) * 0.024])),
    d = sub(A.own(palm), own)
  thing.position.x += d[0]
  thing.position.y += d[1]
  thing.position.z += d[2]
  thing.quaternion.set(...qmul(qz(turn), thing.quaternion.toArray()))
}

export { FALL, RIGHT, clang, flying, aside }
