import type { Material } from 'three'
import { Bone, Mesh, InstancedMesh, SkinnedMesh, BufferGeometry, Points, Line, Sphere, Vector3 } from 'three'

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

const balls = new WeakMap<object, Sphere>(),
  point = new Vector3()
function ball({ attributes: { position } }: BufferGeometry): Sphere {
  const known = balls.get(position)
  if (known) return known
  const made = new Sphere().makeEmpty()
  for (let i = 0; i < position.count; i++) made.expandByPoint(point.fromBufferAttribute(position, i))
  balls.set(position, made)
  return made
}
export function bodyMesh<G extends BufferGeometry, M extends Material>(geometry: G, material: M): SkinnedMesh<G, M> {
  const mesh = new SkinnedMesh(geometry, material)
  if (geometry.hasAttribute('position')) mesh.boundingSphere = ball(geometry)
  return mesh
}
