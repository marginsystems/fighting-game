import { isMesh } from '../src/geometry.ts'
import assert from 'node:assert/strict'
import { type BufferGeometry, DataTexture, type Mesh, type Object3D, ShaderMaterial } from 'three'
export function mesh(node: Object3D | undefined): Mesh {
  assert.ok(isMesh(node))
  return node
}
function shaded(node: Object3D | undefined): node is Mesh<BufferGeometry, ShaderMaterial> {
  return isMesh(node) && node.material instanceof ShaderMaterial
}
export function shader(node: Object3D | undefined): Mesh<BufferGeometry, ShaderMaterial> {
  assert.ok(shaded(node))
  return node
}
interface Poses {
  texture: DataTexture
  data: Float32Array
  width: number
  height: number
}
export function posesOf(node: Object3D | undefined): Poses {
  const value: unknown = shader(node).material.uniforms.poses.value
  assert.ok(value instanceof DataTexture)
  const { data, width, height } = value.image
  assert.ok(data instanceof Float32Array)
  return { texture: value, data, width, height }
}
