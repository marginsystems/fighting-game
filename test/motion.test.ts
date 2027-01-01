// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Motion } from '../src/view/motion.ts'
import { quiet } from '../src/fighter/shared/quiet.ts'

function card() {
  const seen = new Map()
  let order = (list) => list
  const gl = {
    autoClear: true,
    setRenderTarget() {},
    clear() {},
    render(scene, cam) {
      const list = [],
        mat = scene.overrideMaterial
      let program = null,
        there = null
      for (const c of scene.children) c.updateMatrixWorld(true)
      for (const c of scene.children)
        c.traverseVisible((m) => {
          if (m.isMesh) list.push(m)
        })
      for (const m of order(list)) {
        m.onBeforeRender(gl, scene, cam, m.geometry, mat, null)
        mat.onBeforeRender(gl, scene, cam, m.geometry, m, null)
        if (mat.uniformsNeedUpdate || program !== !!m.isSkinnedMesh) {
          there = mat.uniforms.uWasModel.value.clone()
          mat.uniformsNeedUpdate = false
          program = !!m.isSkinnedMesh
        }
        if (m.geometry.drawRange.count) seen.set(m, there)
        m.onAfterRender(gl, scene, cam, m.geometry, mat, null)
      }
    },
  }
  const cam = new THREE.PerspectiveCamera(),
    motion = new Motion(gl)
  return {
    motion,
    draw(turn = (list) => list) {
      order = turn
      seen.clear()
      motion.draw(cam, null, () => {})
      return seen
    },
  }
}
function body(x) {
  const group = new THREE.Group(),
    bone = new THREE.Bone(),
    m = new THREE.SkinnedMesh(new THREE.BoxGeometry())
  m.add(bone)
  m.bind(new THREE.Skeleton([bone]))
  m.skeleton.computeBoneTexture()
  group.add(m)
  group.position.x = x
  group.updateMatrixWorld(true)
  return { group, skin: m }
}
const thing = (x) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry())
    m.position.x = x
    return m
  },
  at = (m) => new THREE.Vector3().setFromMatrixPosition(m).x,
  back = (list) => [...list].reverse()

test('a knife in a fist smears by its own way, whoever is drawn before it', () => {
  for (const turn of [(list) => list, back]) {
    const { motion, draw } = card(),
      a = body(-1),
      b = body(1),
      knife = new THREE.Group(),
      edge = thing(0),
      grip = thing(0.25)
    knife.add(edge, grip)
    knife.position.x = 0.5
    a.group.add(knife)
    for (const x of [a, b]) motion.add(x.group)
    draw(turn)
    a.group.position.x = -2
    knife.position.x = 0.75
    b.group.position.x = 3
    const seen = draw(turn)
    assert.deepEqual(
      [a.skin, b.skin, edge, grip].map((m) => at(seen.get(m))),
      [-1, 1, -0.5, -0.25],
    )
    assert.equal(at(edge.matrixWorld), -1.25)
    assert.deepEqual(
      [edge, grip].map((m) => at(draw(turn).get(m))),
      [-1.25, -1],
      'the picture after that knows this one',
    )
  }
})
test('what comes in the middle of a scene has no smear in its first picture, and neither has what comes back', () => {
  const { motion, draw } = card(),
    { group } = body(0),
    knife = thing(1)
  motion.add(group)
  draw()
  group.add(knife)
  assert.equal(at(draw().get(knife)), 1, 'just added')
  knife.position.x = 2
  assert.equal(at(draw().get(knife)), 1)
  knife.visible = false
  knife.position.x = 5
  draw()
  knife.visible = true
  assert.equal(at(draw().get(knife)), 5, 'shown again')
  knife.position.x = 6
  assert.equal(at(draw().get(knife)), 5)
  group.scale.x = -1
  assert.equal(at(draw().get(knife)), -6, 'the body turned round')
  knife.position.x = 7
  assert.equal(at(draw().get(knife)), -6)
  motion.cut()
  assert.equal(at(draw().get(knife)), -7, 'after a cut of the camera')
})
test('what keeps out of the blur stays out, and what is gone is forgotten', () => {
  const { motion, draw } = card(),
    { group } = body(0),
    shade = quiet(thing(1)),
    knife = thing(2)
  group.add(shade, knife)
  motion.add(group)
  const seen = draw()
  assert.ok(!seen.has(shade))
  assert.ok(seen.has(knife))
  assert.equal(shade.geometry.drawRange.count, Infinity)
  assert.equal(motion.things.size, 2)
  motion.drop(group)
  draw()
  assert.equal(motion.things.size, 0)
})
test('a twin that lies on a mesh of the body still smears as that mesh does', () => {
  for (const turn of [(list) => list, back]) {
    const { motion, draw } = card(),
      { group, skin } = body(1),
      twin = new THREE.SkinnedMesh(skin.geometry)
    twin.bind(skin.skeleton, skin.bindMatrix)
    twin.userData.noBlur = true
    twin.onBeforeRender = (...x) => skin.onBeforeRender(...x)
    skin.add(twin)
    group.add(thing(5))
    motion.add(group)
    draw(turn)
    group.position.x = 2
    const seen = draw(turn)
    assert.deepEqual(
      [skin, twin].map((m) => at(seen.get(m))),
      [1, 1],
    )
  }
})
