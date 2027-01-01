import type { Quat, Vec3 } from '../math.ts'

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const

export interface Bone {
  name: string
  parent: string | null
  at: Vec3
  up: number
}

export interface Human {
  bones: Bone[]
  index: Map<string, number>
  size: number
  ankle: number
  sole: number
}

export interface SolvedPose {
  p: Vec3[]
  q: Quat[]
}

export interface BoneTransform {
  name: string
  up: number
  p: Vec3
  q: Quat
}
