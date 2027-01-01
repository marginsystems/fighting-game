import type { BoneTransform } from '../anim/bones.ts'
import type { Takes } from '../anim/mocap/types.ts'
import { isBone, isSkinnedMesh } from '../geometry.ts'
import type { Object3D } from 'three'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { readTakes, clean } from '../anim/mocap/takes.ts'
import { qmul, qinv } from '../math.ts'

interface ActorOptions {
  tall?: number
  takes?: (bones: BoneTransform[]) => Takes
  data?: ArrayBuffer
}
interface ActorPart {
  name: string
  geometry: THREE.BufferGeometry
  src: THREE.MeshStandardMaterial
}
export interface Actor {
  bones: BoneTransform[]
  index: Map<string, number>
  parts: ActorPart[]
  takes: Takes
  tall: number
  size: number
  who?: string
  shaped?: boolean
}
export async function loadActor(url: string, { tall = 1.8, takes: bin, data }: ActorOptions = {}): Promise<Actor> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf = data ? await loader.parseAsync(data, THREE.LoaderUtils.extractUrlBase(url)) : await loader.loadAsync(url)
  const scene = gltf.scene,
    skins: THREE.SkinnedMesh[] = [],
    order: Object3D[] = []
  scene.rotation.y = Math.PI / 2
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    if (isBone(o)) order.push(o)
    if (isSkinnedMesh(o)) skins.push(o)
  })
  const holder = order[0]?.parent
  if (!holder || !skins.length) throw new Error('Recorded fighter is missing its rig')
  const number = new Map(order.map((b, i) => [b, i])),
    m = new THREE.Matrix4(),
    v = new THREE.Vector3(),
    N = new THREE.Matrix3(),
    parts: ActorPart[] = []
  let top = -9,
    low = 9
  for (const s of skins) {
    const g = s.geometry,
      all = s.skeleton.bones.map((b, i) =>
        new THREE.Matrix4().multiplyMatrices(b.matrixWorld, s.skeleton.boneInverses[i]).multiply(s.bindMatrix),
      ),
      off = Math.max(...all.map((a) => Math.max(...a.elements.map((x: number, k) => Math.abs(x - all[0].elements[k])))))
    if (off > 5e-3) console.warn(url, 'the resting body is not the bound one', off)
    m.copy(all[0])
    N.getNormalMatrix(m)
    const p = g.attributes.position,
      n = g.attributes.normal,
      si = g.attributes.skinIndex,
      count = p.count,
      P = new Float32Array(count * 3),
      M = new Float32Array(count * 3),
      S = new Uint16Array(count * 4),
      map = s.skeleton.bones.map((b) => {
        const index = number.get(b)
        if (index === undefined) throw new Error('Unbound fighter joint ' + b.name)
        return index
      })
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(p, i)
        .applyMatrix4(m)
        .toArray(P, i * 3)
      top = Math.max(top, v.y)
      low = Math.min(low, v.y)
      v.fromBufferAttribute(n, i)
        .applyMatrix3(N)
        .normalize()
        .toArray(M, i * 3)
      for (let k = 0; k < 4; k++) S[i * 4 + k] = map[si.getComponent(i, k)]
    }
    const out = new THREE.BufferGeometry()
    out.setAttribute('position', new THREE.BufferAttribute(P, 3))
    out.setAttribute('normal', new THREE.BufferAttribute(M, 3))
    out.setAttribute('uv', g.attributes.uv)
    out.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4))
    out.setAttribute('skinWeight', g.attributes.skinWeight)
    out.setIndex(g.index)
    if (!(s.material instanceof THREE.MeshStandardMaterial)) throw new Error('Expected a skinned fighter material')
    parts.push({ name: s.material.name, geometry: out, src: s.material })
  }
  const k = tall / (top - low)
  for (const x of parts) {
    const a = x.geometry.attributes.position.array
    for (let i = 0; i < a.length; i += 3) {
      a[i] *= k
      a[i + 1] = (a[i + 1] - low) * k
      a[i + 2] *= k
    }
  }
  const q = new THREE.Quaternion(),
    one = new THREE.Vector3(),
    bones = order.map((b): BoneTransform => {
      b.matrixWorld.decompose(v, q, one)
      return {
        name: clean(b.name),
        up: b.parent ? (number.get(b.parent) ?? -1) : -1,
        p: [v.x * k, (v.y - low) * k, v.z * k],
        q: q.toArray(),
      }
    }),
    index = new Map(bones.map((b, i) => [b.name, i]))
  const rest = bones.map((b) => (b.up < 0 ? b.q : qmul(qinv(bones[b.up].q), b.q)))
  scene.scale.setScalar(k)
  scene.position.y = -low * k
  scene.updateMatrixWorld(true)
  const takes = bin ? bin(bones) : readTakes(gltf.animations, holder.matrixWorld, index, rest)
  return { bones, index, parts, takes, tall, size: k }
}
