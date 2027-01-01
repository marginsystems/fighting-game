import type { SavedPose } from '../anim/mocap/types.ts'
import type { MageMember } from '../fighter/cast.ts'

export type MageFrame = ReturnType<MageMember['tape']['slot']>

export function isMageFrame(frame: SavedPose): frame is MageFrame {
  return (
    'L' in frame &&
    frame.L instanceof Float32Array &&
    'S' in frame &&
    frame.S instanceof Float32Array &&
    'shift' in frame &&
    typeof frame.shift === 'number' &&
    'x' in frame &&
    typeof frame.x === 'number' &&
    'y' in frame &&
    typeof frame.y === 'number'
  )
}
