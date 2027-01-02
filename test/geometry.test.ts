import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { bodyMesh } from '../src/geometry.ts'

const body = () => {
  const places = [0, 0, 0, 1, 0, 0, 0, 2, 0, 0.5, 0.5, -1],
    shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(places, 3))
  shape.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array<number>(16).fill(0), 4))
  shape.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4),
  )
  return shape
}

test('a body gets the ball three.js would work out for its resting bones, once for every copy', () => {
  const shape = body(),
    skin = new THREE.MeshBasicMaterial(),
    mesh = bodyMesh(shape, skin),
    plain = new THREE.SkinnedMesh(shape, skin)
  plain.bind(new THREE.Skeleton([new THREE.Bone()], [new THREE.Matrix4()]), new THREE.Matrix4())
  plain.computeBoundingSphere()
  assert.ok(mesh.boundingSphere && plain.boundingSphere)
  assert.ok(mesh.boundingSphere.equals(plain.boundingSphere))
  const pieces = new THREE.InstancedBufferGeometry()
  pieces.setAttribute('position', shape.attributes.position)
  assert.equal(bodyMesh(shape, new THREE.MeshBasicMaterial()).boundingSphere, mesh.boundingSphere)
  assert.equal(bodyMesh(pieces, skin).boundingSphere, mesh.boundingSphere)
  assert.notEqual(bodyMesh(body(), skin).boundingSphere, mesh.boundingSphere)
  assert.equal(bodyMesh(new THREE.BufferGeometry(), skin).boundingSphere, null, 'nothing to go by yet')
})
