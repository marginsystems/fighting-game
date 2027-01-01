import { isBone, isSkinnedMesh } from '../geometry.ts'
import type { Rig } from '../anim/rig.ts'
import type { Human } from '../anim/bones.ts'
import type { Vec3, Quat } from '../math.ts'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { add, rot } from '../math.ts'
import { fitPack } from './pack.ts'

interface PackBody {
  who: string
  group: THREE.Group
  skeleton: Human
  setPose(r: Rig, facing: number): void
  where(bone: string, off?: Vec3): Vec3
  hurt(): void
  face(): void
  update(): void
  reset(): void
  dispose(): void
}
export async function createBody(
  who: string,
  skeleton: Human,
  { url = `fighters/base/${who}.glb`, hair = 0x1c1613 }: { url?: string; hair?: number } = {},
): Promise<PackBody> {
  const { scene } = await new GLTFLoader().loadAsync(url),
    group = new THREE.Group(),
    meshes: THREE.SkinnedMesh[] = []
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    if (isSkinnedMesh(o)) meshes.push(o)
  })
  if (!meshes.length) throw new Error('Missing skinned mesh in ' + who)
  const from = meshes[0].skeleton.bones,
    joints = from.map((b) => {
      const p = new THREE.Vector3(),
        q = new THREE.Quaternion(),
        s = new THREE.Vector3()
      b.matrixWorld.decompose(p, q, s)
      return { name: b.name, parent: isBone(b.parent) ? from.indexOf(b.parent) : -1, p: p.toArray(), q: q.toArray() }
    })
  const fit = fitPack(skeleton, joints),
    P: Vec3[] = joints.map(() => [0, 0, 0]),
    Q: Quat[] = joints.map(() => [0, 0, 0, 1]),
    one = new THREE.Vector3(1, 1, 1),
    v = new THREE.Vector3(),
    q = new THREE.Quaternion()
  const bones = fit.rest.map((r) => {
      const b = new THREE.Bone()
      b.name = r.name
      b.matrixAutoUpdate = false
      group.add(b)
      return b
    }),
    bind = new THREE.Skeleton(
      bones,
      fit.rest.map((r) => new THREE.Matrix4().compose(v.fromArray(r.p), q.fromArray(r.q), one).invert()),
    )
  for (const m of meshes) {
    const g = m.geometry,
      a = g.attributes.position,
      n = g.attributes.normal
    for (let i = 0; i < a.count; i++) {
      a.setXYZ(i, ...fit.place([a.getX(i), a.getY(i), a.getZ(i)]))
      n.setXYZ(i, ...rot(fit.turn([0, 0, 0, 1]), [n.getX(i), n.getY(i), n.getZ(i)]))
    }
    const s = new THREE.SkinnedMesh(g, m.material)
    s.name = m.name
    s.castShadow = s.receiveShadow = true
    s.frustumCulled = false
    group.add(s)
    s.bind(bind, new THREE.Matrix4())
    for (const material of Array.isArray(m.material) ? m.material : [m.material]) {
      if (!(material instanceof THREE.MeshStandardMaterial)) continue
      if (material.map) material.map.anisotropy = 8
      if (material.name === 'hair') material.color.set(hair)
    }
  }
  let rig: Rig | null = null
  return {
    who,
    group,
    skeleton,
    setPose(r: Rig, facing: number) {
      rig = r
      group.scale.x = facing
      fit.pose(r, P, Q)
      bones.forEach((b, i) => {
        b.matrix.compose(v.fromArray(P[i]), q.fromArray(Q[i]), one)
        b.matrixWorldNeedsUpdate = true
      })
    },
    where(bone: string, off: Vec3 = [0, 0, 0]): Vec3 {
      const i = skeleton.index.get(bone)
      if (!rig || i === undefined) throw new Error('No posed joint ' + bone + ' in ' + who)
      const a = add(rig.p[i], rot(rig.q[i], off))
      return [a[0] * group.scale.x, a[1], a[2]]
    },
    hurt() {},
    face() {},
    update() {},
    reset() {},
    dispose() {
      group.removeFromParent()
      for (const m of meshes) {
        m.geometry.dispose()
        for (const material of Array.isArray(m.material) ? m.material : [m.material]) material.dispose()
      }
    },
  }
}
