import type { Vec3 } from '../math.ts'
import type { SHAPES } from './hands.ts'

export type HandShape = keyof typeof SHAPES | 'blade' | 'snap' | 'cup'
export type Ease = 'lin' | 'io' | 'soft' | 'out' | 'snap' | 'in' | 'whip' | 'back' | 'hold'
export type Flow = 'strike' | 'react' | 'walk' | 'loop' | 'air' | 'none'

export type Arm = [reach: number, up: number, side: number, elbow: number]
export type Hand = HandShape | [shape: HandShape | null, twist?: number, flex?: number, bend?: number]
export type Planted = [x: number, z: number, turn: number, lift?: number, pitch?: number, knee?: number]
export type Raised = [reach: number, up: number, side: number, pitch?: number, knee?: number]

export interface Pose {
  from?: string
  root?: Vec3
  turn?: Vec3
  waist?: Vec3
  chest?: Vec3
  neck?: Vec3
  head?: Vec3
  spin?: number
  tip?: number
  stand?: boolean
  aR?: Arm
  aL?: Arm
  hR?: Hand
  hL?: Hand
  pR?: Planted
  pL?: Planted
  kR?: Raised
  kL?: Raised
  tR?: number
  tL?: number
}

export type PoseKey = [frame: number, pose: Pose, ease?: Ease]

export interface ClipDraft {
  keys: PoseKey[]
  loop?: boolean
  flow?: Flow
  base?: string
}

export interface ClipDef extends ClipDraft {
  name: string
}

export interface ClipLibrary {
  POSES: Record<string, Pose>
  CLIPS: Record<string, ClipDraft>
}

export const back: Pose = { from: 'stance' }

export const fallen: Pose = { from: 'lying', root: [0, 0, 0], tip: -92 }
