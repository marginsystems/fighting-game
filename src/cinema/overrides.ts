import type { Play } from '../anim/animator.ts'
import type { PlayTake, SavedPose } from '../anim/mocap/types.ts'
import type { CastMember as CinemaMember } from '../fighter/cast.ts'
import type { At } from '../events.ts'

export type SceneClip = Play & PlayTake & { face?: number; tape?: never }
interface ReplayClip extends At {
  tape: [SavedPose, SavedPose, number]
  face: number
  craft: number[]
  gone: boolean
  key?: never
  name?: never
}

export type SceneOverrides = (SceneClip | ReplayClip | undefined)[] & {
  by?: number
  fix?(cast: CinemaMember[], spots: At[]): void
}
