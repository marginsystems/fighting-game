import type { Chance } from '../math.ts'
import type { LiveShot } from '../sim/types.ts'
import type { Strokes } from './strokes.ts'
import type { Smoke } from './smoke.ts'
import type { Sparks } from './sparks.ts'
import type { Stones } from './stones.ts'
import type { Flash } from './flash.ts'
import type { Warp } from './warp.ts'
import type { Marks } from './marks.ts'
import type { Matter } from './matter.ts'
import type { FxLight } from './uniforms.ts'

interface Emission {
  r: Chance
  out: Matter
  few: number
  low: boolean
  smoke: Smoke
  sparks: Sparks
  warp: Warp
  light: FxLight
}

export interface Debris extends Emission {
  stones: Stones
}
export interface Flame extends Emission {
  flash: Flash
  marks: Marks
}
export interface Craft extends Flame, Debris {
  strokes: Strokes
}
export type Launch = Pick<LiveShot, 'x' | 'y' | 'side' | 'look' | 'dir'> &
  Partial<Pick<LiveShot, 'r' | 'hot' | 'signature' | 'ball'>>
export type Projectile = Launch & Pick<LiveShot, 'id'> & Partial<Pick<LiveShot, 'v' | 'prevX'>>
