// Parts of a body outside of a picture are left out of it (src/view/unseen.js), and never one that could show.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { ballsOf, forget, outside, unseen, witness } from '../src/view/unseen.js'

const JOINTS = 6; let seed = 3; const dice = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + (a - b) * (seed / 2147483647) }
// a part with corners all over, each listening to up to three joints
function part(many = 60, size = .3, mid = [0, 1, 0]) {
  const g = new THREE.BufferGeometry(), p = [], j = [], w = []; for (let i = 0; i < many; i++) { p.push(...mid.map((m) => m + dice(size, -size))); const s = [dice(), dice(), dice() > .5 ? dice() : 0, 0], sum = s.reduce((a, b) => a + b); j.push(...[0, 1, 2, 3].map(() => Math.floor(dice(JOINTS)))); w.push(...s.map((v) => v / sum)) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(j, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4)); return g
}
function pose(far = .4) { const T = new Float32Array(JOINTS * 16), q = new THREE.Quaternion(); for (let i = 0; i < JOINTS; i++) { q.set(dice(1, -1), dice(1, -1), dice(1, -1), dice(1, -1)).normalize().toArray(T, i * 4); for (let k = 0; k < 3; k++) T[(JOINTS + i) * 4 + k] = dice(far, -far) } return T }
// where the card puts a corner, as in MOVE
function corner(g, i, T, world) { const p = new THREE.Vector3().fromBufferAttribute(g.attributes.position, i), out = new THREE.Vector3(), q = new THREE.Quaternion(); for (let k = 0; k < 4; k++) { const w = g.attributes.skinWeight.getComponent(i, k), j = g.attributes.skinIndex.getComponent(i, k), o = (JOINTS + j) * 4; if (w) out.addScaledVector(p.clone().applyQuaternion(q.fromArray(T, j * 4)).add(new THREE.Vector3(T[o], T[o + 1], T[o + 2])), w) } return out.applyMatrix4(world) }

// how far the ball that comes nearest to the picture reaches over its side, each ball moved by its own joint alone
function reach(list, T, world, plane) { let far = -Infinity; for (let i = 0; i < list.length; i += 5) { const j = list[i], o = (JOINTS + j) * 4, mid = new THREE.Vector3(list[i + 1], list[i + 2], list[i + 3]).applyQuaternion(new THREE.Quaternion().fromArray(T, j * 4)).add(new THREE.Vector3(T[o], T[o + 1], T[o + 2])).applyMatrix4(world); far = Math.max(far, plane.distanceToPoint(mid) + list[i + 4]) } return far }

test('whatever is left out has every corner beyond the same side of the picture, and what is kept has a ball less than 22 cm from it, for bent and mirrored bodies', () => {
  let left = 0, kept = 0; for (let n = 0; n < 400; n++) {
    const g = part(), T = pose(), world = new THREE.Matrix4().compose(new THREE.Vector3(dice(6, -6), dice(2, -2), dice(2, -2)), new THREE.Quaternion(), new THREE.Vector3(n % 2 ? 1 : -1, 1, 1)), plane = new THREE.Plane(new THREE.Vector3(dice(1, -1), dice(1, -1), dice(1, -1)).normalize(), dice(2, -2)), far = Math.max(...Array.from({ length: g.attributes.position.count }, (_, i) => plane.distanceToPoint(corner(g, i, T, world))))
    if (outside(ballsOf(g), T, world, [plane])) { left++; assert.ok(far < -.2, `a corner stands ${far} inside`) } else { kept++; const near = reach(ballsOf(g), T, world, plane); assert.ok(near > -.2201, `kept, though its nearest ball ends ${-near} m outside`) }
  } assert.ok(left > 60 && kept > 60)
})

test('only bodies bent on the card are looked at, one that breaks is drawn whole, and afterwards everything is as before', () => {
  const scene = new THREE.Scene(), body = new THREE.Group(), T = pose(0); for (let i = 0; i < JOINTS; i++) T.set([0, 0, 0, 1], i * 4); const cam = new THREE.PerspectiveCamera(30, 1, .1, 50); cam.position.set(0, 0, 6); cam.updateMatrixWorld(); cam.layers.set(0)
  const make = (y, u = { uPose: { value: { image: { data: T } } } }) => { const m = new THREE.SkinnedMesh(part(40, .2, [0, y, 0]), new THREE.MeshBasicMaterial()); m.material.userData.u = u; body.add(m); return m }, foot = make(0), head = make(4), plain = make(4, undefined), deep = make(4); plain.material.userData = {}; deep.layers.set(3); scene.add(body, new THREE.Mesh())
  const all = [foot, head, plain, deep], gl = { sent: [], renderBufferDirect: (cam, scene, g, material, o) => gl.sent.push(o) }; witness(gl)
  const drawn = () => { let l; unseen(scene, cam, () => { l = all.map((m) => m.layers.test(cam.layers)); all.forEach((m, i) => { if (l[i]) gl.renderBufferDirect(cam, scene, m.geometry, m.material, m, null) }) }); return l }, masks = () => [foot, head, plain, deep].map((m) => m.layers.mask), was = masks()
  // the card has to know a part from this picture before it may be left out, and again when its material was changed. What never got to the card does not count
  const real = gl.renderBufferDirect; gl.renderBufferDirect = () => {}; assert.deepEqual(drawn(), [true, true, true, false]); gl.renderBufferDirect = real; gl.renderBufferDirect(cam, scene, head.geometry, head.material, head, null)
  assert.deepEqual(drawn(), [true, true, true, false]); assert.deepEqual(drawn(), [true, true, true, false]); assert.deepEqual(drawn(), [true, false, true, false]); head.material.needsUpdate = true; assert.deepEqual(drawn(), [true, true, true, false]); assert.equal(gl.sent.length, 12)          // the balls of one part for each picture: first the foot, then the head
  assert.deepEqual(drawn(), [true, false, true, false]); assert.deepEqual(masks(), was); body.position.y = -4; assert.deepEqual(drawn(), [false, true, true, false]); body.position.y = 0
  head.material.userData.u.uBreak = { value: new THREE.Vector3(.1, 0, 1) }; assert.deepEqual(drawn(), [true, true, true, false]); head.material.userData.u.uBreak.value.x = 0
  head.castShadow = true; assert.deepEqual(drawn(), [true, true, true, false]); head.castShadow = false; assert.deepEqual(drawn(), [true, false, true, false])          // its shadow is drawn in the same go
  assert.throws(() => unseen(scene, cam, () => { throw new Error('broken') })); assert.deepEqual(masks(), was)
})

test('the shadows let go of the pictures of an arena that is gone, and only of those', () => {
  const own = new THREE.MeshDepthMaterial(), mine = new THREE.MeshDepthMaterial(), paint = new THREE.MeshStandardMaterial(), wood = new THREE.Texture(), held = new Map([own, mine, paint].map((m) => [m, { uniforms: { map: { value: wood } } }]))
  const gl = { properties: { get: (m) => held.get(m) }, renderBufferDirect() {} }; witness(gl); const thing = new THREE.Mesh(), body = new THREE.Mesh(); body.customDepthMaterial = mine
  gl.renderBufferDirect(null, null, null, own, thing, null); gl.renderBufferDirect(null, null, null, mine, body, null); gl.renderBufferDirect(null, null, null, paint, thing, null); forget(gl)
  assert.equal(held.get(own).uniforms.map.value, null); assert.equal(held.get(mine).uniforms.map.value, wood); assert.equal(held.get(paint).uniforms.map.value, wood)
})
