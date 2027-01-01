import type { Scene, Shot } from './scene.ts'
import type { Span } from '../sim/types.ts'
import type { Vec3 } from '../math.ts'
import type { RecordedMember } from '../fighter/cast.ts'
import type { CameraShot } from './shots.ts'
import { cam, go, out, wide } from './shots.ts'
import { add, RAD } from '../math.ts'
import { hullOf } from '../fx/blows.ts'

const ROOM = 2.4,
  FLOOR = -0.45
const way = (h: number): number[] => [Math.cos(h * RAD), Math.sin(h * RAD)]
const face =
  (s: Scene, a: number[], b: number[], fov = 33, roll = 0): Shot[1] =>
  ({ u }) => {
    const h = s.p('a', 'head', [0.04, 0.07, 0])
    return go(
      cam(add(h, a), add(h, [0.02, -0.05, 0]), fov, roll, h),
      cam(add(h, b), add(h, [0.02, -0.02, 0]), fov - 4, roll * 0.4, h),
      out(u),
    )
  }
const CUT: [string, number, Vec3][] = [
    ['neck', 0.03, [-0.22, 1, 0.12]],
    ['chest', 0, [0.62, 0.8, 0.16]],
    ['spine', -0.02, [-0.42, 0.9, -0.14]],
    ['root', 0, [0.12, 0, 1]],
    ['shinR', 0.16, [0.3, 1, 0.2]],
  ],
  CUTS = (h: RecordedMember): [Vec3, Vec3][] =>
    CUT.map(([n, y, v]) => {
      const p = h.body.where(n)
      return [
        [p[0], p[1] + y, p[2]],
        [-v[0] * h.face, v[1], v[2]],
      ]
    })
const PARTS: Span[][] = [
  [[0, 1]],
  [
    [0, -1],
    [1, 1],
  ],
  [
    [1, -1],
    [2, 1],
  ],
  [
    [2, -1],
    [3, 1],
    [4, 1],
  ],
  [
    [2, -1],
    [3, -1],
    [4, 1],
  ],
  [
    [4, -1],
    [3, 1],
  ],
  [
    [4, -1],
    [3, -1],
  ],
]
const high = (s: Scene, shot: CameraShot, tall: CameraShot): CameraShot => go(shot, tall, 1 - wide(s))
const wet = (s: Scene): boolean => s.world.blood !== false && !hullOf(s.B.h),
  rnd = (k = 1): number => (Math.random() - 0.5) * 2 * k

export { CUT, ROOM, FLOOR, way, face, CUTS, PARTS, high, wet, rnd }
