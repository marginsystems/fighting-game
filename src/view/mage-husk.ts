import type { MageMember } from '../fighter/cast.ts'
import type { EchoSource, Husk } from './echo.ts'
import * as THREE from 'three'

type Skin = MageMember['body']['meshes'][number]

const dot = (r: number, g: number, b: number): THREE.DataTexture => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1)
  t.needsUpdate = true
  return t
}

function baked(mesh: Skin, rest: ReadonlyMap<THREE.Object3D, THREE.Matrix4>, order: Map<THREE.Object3D, number>) {
  const { geometry: from, skeleton } = mesh,
    { normal, skinIndex, skinWeight, uv, position } = from.attributes,
    n = position.count,
    at = new Float32Array(n * 3),
    way = new Float32Array(n * 3),
    spot = new Float32Array(n * 2),
    bones = new Uint16Array(n * 4),
    shares = new Float32Array(n * 4),
    v = new THREE.Vector3(),
    w = new THREE.Vector3(),
    sum = new THREE.Vector3(),
    turn = new THREE.Vector3(),
    moves = skeleton.bones.map((b, i) => {
      const home = rest.get(b)
      return home && new THREE.Matrix4().multiplyMatrices(home, skeleton.boneInverses[i]).multiply(mesh.bindMatrix)
    })
  for (let i = 0; i < n; i++) {
    THREE.Mesh.prototype.getVertexPosition.call(mesh, i, v)
    sum.set(0, 0, 0)
    turn.set(0, 0, 0)
    for (let k = 0; k < 4; k++) {
      const share = skinWeight.getComponent(i, k),
        own = skinIndex.getComponent(i, k),
        move = moves[own]
      if (!(share > 0) || !move) continue
      sum.addScaledVector(w.copy(v).applyMatrix4(move), share)
      turn.addScaledVector(w.fromBufferAttribute(normal, i).transformDirection(move), share)
      bones[i * 4 + k] = order.get(skeleton.bones[own]) ?? 0
      shares[i * 4 + k] = share
    }
    sum.toArray(at, i * 3)
    turn.normalize().toArray(way, i * 3)
    if (uv) spot.set([uv.getX(i), uv.getY(i)], i * 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(way, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(spot, 2))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(shares, 4))
  g.setIndex(from.index ?? Array.from({ length: n }, (_, i) => i))
  return g
}

const husks = new WeakMap<MageMember, Husk>()
export function huskOf(h: MageMember): Husk {
  const old = husks.get(h)
  if (old) return old
  const { group, meshes } = h.body,
    bones = [...new Set<THREE.Object3D>(meshes.flatMap((m) => m.skeleton.bones))],
    order = new Map(bones.map((b, i) => [b, i])),
    hair = meshes.find((m) => m.name.startsWith('hair') && m.material.map)?.material.map,
    n = bones.length,
    pose = new Float32Array(n * 16),
    home = bones.map((b) => {
      const p = new THREE.Vector3(),
        q = new THREE.Quaternion()
      h.rest.get(b)?.decompose(p, q, new THREE.Vector3())
      return { p, q: q.invert() }
    }),
    back = new THREE.Matrix4(),
    m = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3()
  const husk: Husk = {
    group,
    bones,
    quality: meshes.length ? 'high' : 'low',
    painted: { map: hair ?? dot(150, 150, 150) },
    relief: { texture: dot(128, 128, 255) },
    u: { tGlow: { value: dot(0, 0, 0) } },
    get pose() {
      back.copy(group.matrixWorld).invert()
      bones.forEach((b, i) => {
        m.multiplyMatrices(back, b.matrixWorld).decompose(p, q, s)
        q.multiply(home[i].q)
        q.toArray(pose, i * 4)
        p.sub(s.copy(home[i].p).applyQuaternion(q)).toArray(pose, (n + i) * 4)
      })
      return pose
    },
    *sources(most: number): Generator<EchoSource> {
      const all = meshes.reduce((sum, x) => sum + (x.geometry.index?.count ?? 0), 0) / 3
      for (const mesh of meshes) {
        const count = (mesh.geometry.index?.count ?? 0) / 3
        yield {
          geometry: baked(mesh, h.rest, order),
          hair: mesh.material.alphaTest > 0 && mesh.material.map === hair,
          most: Math.max(200, Math.round((most * count) / Math.max(1, all))),
        }
      }
    },
  }
  husks.set(h, husk)
  return husk
}
