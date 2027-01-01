import type { Drawer } from '../src/view/patches.ts'
import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { ballsOf, forget, outside, unseen, witness } from '../src/view/unseen.ts'

const JOINTS = 6
let seed = 3
const dice = (a = 1, b = 0) => {
  seed = (seed * 16807) % 2147483647
  return b + (a - b) * (seed / 2147483647)
}
function part(many = 60, size = 0.3, mid = [0, 1, 0]) {
  const g = new THREE.BufferGeometry(),
    p = [],
    j = [],
    w = []
  for (let i = 0; i < many; i++) {
    p.push(...mid.map((m) => m + dice(size, -size)))
    const s = [dice(), dice(), dice() > 0.5 ? dice() : 0, 0],
      sum = s.reduce((a, b) => a + b)
    j.push(...[0, 1, 2, 3].map(() => Math.floor(dice(JOINTS))))
    w.push(...s.map((v) => v / sum))
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(j, 4))
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4))
  return g
}
function pose(far = 0.4) {
  const T = new Float32Array(JOINTS * 16),
    q = new THREE.Quaternion()
  for (let i = 0; i < JOINTS; i++) {
    q.set(dice(1, -1), dice(1, -1), dice(1, -1), dice(1, -1))
      .normalize()
      .toArray(T, i * 4)
    for (let k = 0; k < 3; k++) T[(JOINTS + i) * 4 + k] = dice(far, -far)
  }
  return T
}
function corner(g: THREE.BufferGeometry, i: number, T: Float32Array, world: THREE.Matrix4) {
  const p = new THREE.Vector3().fromBufferAttribute(g.attributes.position, i),
    out = new THREE.Vector3(),
    q = new THREE.Quaternion()
  for (let k = 0; k < 4; k++) {
    const w = g.attributes.skinWeight.getComponent(i, k),
      j = g.attributes.skinIndex.getComponent(i, k),
      o = (JOINTS + j) * 4
    if (w)
      out.addScaledVector(
        p
          .clone()
          .applyQuaternion(q.fromArray(T, j * 4))
          .add(new THREE.Vector3(T[o], T[o + 1], T[o + 2])),
        w,
      )
  }
  return out.applyMatrix4(world)
}

function reach(list: Float32Array, T: Float32Array, world: THREE.Matrix4, plane: THREE.Plane) {
  let far = -Infinity
  for (let i = 0; i < list.length; i += 5) {
    const j = list[i],
      o = (JOINTS + j) * 4,
      mid = new THREE.Vector3(list[i + 1], list[i + 2], list[i + 3])
        .applyQuaternion(new THREE.Quaternion().fromArray(T, j * 4))
        .add(new THREE.Vector3(T[o], T[o + 1], T[o + 2]))
        .applyMatrix4(world)
    far = Math.max(far, plane.distanceToPoint(mid) + list[i + 4])
  }
  return far
}

test('whatever is left out has every corner beyond the same side of the picture, and what is kept has a ball less than 22 cm from it, for bent and mirrored bodies', () => {
  let left = 0,
    kept = 0
  for (let n = 0; n < 400; n++) {
    const g = part(),
      T = pose(),
      world = new THREE.Matrix4().compose(
        new THREE.Vector3(dice(6, -6), dice(2, -2), dice(2, -2)),
        new THREE.Quaternion(),
        new THREE.Vector3(n % 2 ? 1 : -1, 1, 1),
      ),
      plane = new THREE.Plane(new THREE.Vector3(dice(1, -1), dice(1, -1), dice(1, -1)).normalize(), dice(2, -2)),
      far = Math.max(
        ...Array.from({ length: g.attributes.position.count }, (_, i) => plane.distanceToPoint(corner(g, i, T, world))),
      )
    if (outside(ballsOf(g), T, world, [plane])) {
      left++
      assert.ok(far < -0.2, `a corner stands ${far} inside`)
    } else {
      kept++
      const near = reach(ballsOf(g), T, world, plane)
      assert.ok(near > -0.2201, `kept, though its nearest ball ends ${-near} m outside`)
    }
  }
  assert.ok(left > 60 && kept > 60)
})

test('only bodies bent on the card are looked at, one that breaks is drawn whole, and afterwards everything is as before', () => {
  const scene = new THREE.Scene(),
    body = new THREE.Group(),
    T = pose(0)
  for (let i = 0; i < JOINTS; i++) T.set([0, 0, 0, 1], i * 4)
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50)
  cam.position.set(0, 0, 6)
  cam.updateMatrixWorld()
  cam.layers.set(0)
  const make = (y: number, u = { uPose: { value: { image: { data: T } } } }) => {
      const m = new THREE.SkinnedMesh(part(40, 0.2, [0, y, 0]), new THREE.MeshBasicMaterial())
      m.material.userData.u = u
      body.add(m)
      return m
    },
    foot = make(0),
    head = make(4),
    plain = make(4, undefined),
    deep = make(4)
  plain.material.userData = {}
  deep.layers.set(3)
  scene.add(body, new THREE.Mesh())
  const all = [foot, head, plain, deep],
    gl: { sent: THREE.Object3D[]; renderBufferDirect: NonNullable<Drawer['renderBufferDirect']> } = {
      sent: [],
      renderBufferDirect: (_cam, _scene, _g, _material, o) => gl.sent.push(o),
    }
  witness(gl)
  const drawn = () => {
      let l: boolean[] = []
      unseen(scene, cam, () => {
        l = all.map((m) => m.layers.test(cam.layers))
        all.forEach((m, i) => {
          if (l[i]) gl.renderBufferDirect(cam, scene, m.geometry, m.material, m, null)
        })
      })
      return l
    },
    masks = () => [foot, head, plain, deep].map((m) => m.layers.mask),
    was = masks()
  const real = gl.renderBufferDirect
  gl.renderBufferDirect = () => {}
  assert.deepEqual(drawn(), [true, true, true, false])
  gl.renderBufferDirect = real
  gl.renderBufferDirect(cam, scene, head.geometry, head.material, head, null)
  assert.deepEqual(drawn(), [true, true, true, false])
  assert.deepEqual(drawn(), [true, true, true, false])
  assert.deepEqual(drawn(), [true, false, true, false])
  head.material.needsUpdate = true
  assert.deepEqual(drawn(), [true, true, true, false])
  assert.equal(gl.sent.length, 12)
  assert.deepEqual(drawn(), [true, false, true, false])
  assert.deepEqual(masks(), was)
  body.position.y = -4
  assert.deepEqual(drawn(), [false, true, true, false])
  body.position.y = 0
  const uniforms: unknown = head.material.userData.u
  assert.ok(uniforms && typeof uniforms === 'object')
  const uBreak = { value: new THREE.Vector3(0.1, 0, 1) }
  Object.assign(uniforms, { uBreak })
  assert.deepEqual(drawn(), [true, true, true, false])
  uBreak.value.x = 0
  head.castShadow = true
  assert.deepEqual(drawn(), [true, true, true, false])
  head.castShadow = false
  assert.deepEqual(drawn(), [true, false, true, false])
  assert.throws(() =>
    unseen(scene, cam, () => {
      throw new Error('broken')
    }),
  )
  assert.deepEqual(masks(), was)
})

test('the shadows let go of the pictures of an arena that is gone, and only of those', () => {
  const own = new THREE.MeshDepthMaterial(),
    mine = new THREE.MeshDepthMaterial(),
    paint = new THREE.MeshStandardMaterial(),
    wood = new THREE.Texture(),
    held = new Map<THREE.Material, { uniforms: { map: { value: THREE.Texture | null } } }>(
      [own, mine, paint].map((m) => [m, { uniforms: { map: { value: wood } } }]),
    )
  const gl = {
    properties: { get: (m: THREE.Material) => held.get(m) },
    renderBufferDirect(..._args: Parameters<NonNullable<Drawer['renderBufferDirect']>>) {},
  }
  witness(gl)
  const cam = new THREE.Camera(),
    thing = new THREE.Mesh(),
    body = new THREE.Mesh()
  body.customDepthMaterial = mine
  gl.renderBufferDirect(cam, null, thing.geometry, own, thing, null)
  gl.renderBufferDirect(cam, null, thing.geometry, mine, body, null)
  gl.renderBufferDirect(cam, null, thing.geometry, paint, thing, null)
  forget(gl)
  assert.equal(present(held.get(own)).uniforms.map.value, null)
  assert.equal(present(held.get(mine)).uniforms.map.value, wood)
  assert.equal(present(held.get(paint)).uniforms.map.value, wood)
})
