import * as THREE from 'three'
import { isInstancedMesh, isMesh } from '../geometry.ts'
import { listOf } from '../view/fewer.ts'
import { NO_MIRROR } from '../view/layers.ts'
import { mirrorTwin } from './lists.ts'
import { eye, FAR, thin, type Solid } from './thin.ts'

interface Choice {
  skip: RegExp
  unseen: RegExp
}

const HEAVY = 900
const LOOK = 0.12
const HAND = 4

function solidOf(mesh: THREE.Mesh): Solid {
  const { attributes, index } = mesh.geometry
  const { position, normal, color, uv } = attributes
  const many = position.count
  const wide = 5
  const places = new Float32Array(many * 3)
  const ways = new Float32Array(many * 3)
  const looks = new Float32Array(many * wide)
  const turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)
  const at = new THREE.Vector3()
  for (let i = 0; i < many; i++) {
    at.fromBufferAttribute(position, i)
      .applyMatrix4(mesh.matrixWorld)
      .toArray(places, i * 3)
    at.fromBufferAttribute(normal, i)
      .applyMatrix3(turn)
      .normalize()
      .toArray(ways, i * 3)
    for (let k = 0; color && k < 3; k++) looks[i * wide + k] = color.getComponent(i, k) * 0.4
    for (let k = 0; uv && k < 2; k++) looks[i * wide + 3 + k] = uv.getComponent(i, k)
  }
  const list = index ? Uint32Array.from(index.array) : Uint32Array.from({ length: many }, (_, i) => i)
  return { index: list, places, ways, looks, wide }
}

const inHand = (x: number, y: number, z: number): [number, number, number] => [x / HAND, y / HAND, z / HAND]

export async function spare(group: THREE.Object3D, { skip, unseen }: Choice): Promise<void> {
  const found: THREE.Mesh[] = []
  group.updateMatrixWorld(true)
  group.traverse((o) => {
    if (!isMesh(o) || Array.isArray(o.material)) return
    if (unseen.test(o.name)) o.layers.set(NO_MIRROR)
    else if (!skip.test(o.name) && (o.geometry.index ?? o.geometry.attributes.position).count > HEAVY * 3) found.push(o)
  })
  for (const mesh of found) {
    const { geometry, material } = mesh
    if (Array.isArray(material) || !geometry.attributes.normal) continue
    const from = isInstancedMesh(mesh) ? inHand : eye
    const solid = solidOf(mesh)
    const { index } = await thin(solid, { off: FAR, look: LOOK, from, loose: true })
    mirrorTwin(mesh, listOf(geometry, index), material)
  }
}
