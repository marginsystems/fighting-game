import { Bone, SkinnedMesh } from 'three'

export function isSkinnedMesh(value: unknown): value is SkinnedMesh {
  return value instanceof SkinnedMesh
}
export function isBone(value: unknown): value is Bone {
  return value instanceof Bone
}
