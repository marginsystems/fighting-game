import { Bone, Mesh, InstancedMesh, SkinnedMesh, BufferGeometry, Points, Line } from 'three'

export function isGeometry(value: unknown): value is BufferGeometry {
  return value instanceof BufferGeometry
}
export function isMesh(value: unknown): value is Mesh {
  return value instanceof Mesh
}
export function isSkinnedMesh(value: unknown): value is SkinnedMesh {
  return value instanceof SkinnedMesh
}
export function isInstancedMesh(value: unknown): value is InstancedMesh {
  return value instanceof InstancedMesh
}
export function isDrawing(value: unknown): value is Mesh | Line | Points {
  return isMesh(value) || value instanceof Points || value instanceof Line
}
export function isBone(value: unknown): value is Bone {
  return value instanceof Bone
}
