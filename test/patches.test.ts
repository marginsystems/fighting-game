import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { PATCH, boxesOf, patches, seenFrom, sidesOf, stretches } from '../src/view/patches.ts'
import type { Drawer } from '../src/view/patches.ts'

type Stretch = [from: number, count: number]

let seed = 11
const dice = (a = 1, b = 0) => {
  seed = (seed * 16807) % 2147483647
  return b + (a - b) * (seed / 2147483647)
}
function hall(heaps = 60, listed = true) {
  const p: number[] = []
  const at: number[] = []
  for (let h = 0; h < heaps; h++) {
    const x = dice(20, -20),
      y = dice(6),
      z = dice(4, -20)
    for (let i = 0; i < PATCH * 3; i++) p.push(x + dice(0.5, -0.5), y + dice(0.5, -0.5), z + dice(0.5, -0.5))
  }
  for (let i = 0; i < p.length / 3; i++) at.push(i)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  if (listed) g.setIndex(at)
  return g
}
const eye = (x = 0, y = 1.4, z = 7, turn = 0, wide = 30) => {
  const c = new THREE.PerspectiveCamera(wide, 0.56, 0.1, 80)
  c.position.set(x, y, z)
  c.rotation.y = turn
  c.updateMatrixWorld()
  return c
}
const shown = (n: number, starts: Int32Array, counts: Int32Array) => {
  const s = new Set<number>()
  for (let i = 0; i < n; i++) for (let k = starts[i]; k < starts[i] + counts[i]; k += 3) s.add(k)
  return s
}
function card(more = true) {
  const sent: Stretch[] = []
  const lines = {
    drawElements: (_mode: number, count: number, _type: number, offset: number) => void sent.push([offset / 4, count]),
    drawArrays: (_mode: number, first: number, count: number) => void sent.push([first, count]),
  }
  const multi = {
    multiDrawElementsWEBGL: (
      _mode: number,
      counts: Int32Array,
      _from: number,
      _type: number,
      offsets: Int32Array,
      _at: number,
      many: number,
    ) => {
      for (let i = 0; i < many; i++) sent.push([offsets[i] / 4, counts[i]])
    },
    multiDrawArraysWEBGL: (
      _mode: number,
      firsts: Int32Array,
      _from: number,
      counts: Int32Array,
      _at: number,
      many: number,
    ) => {
      for (let i = 0; i < many; i++) sent.push([firsts[i], counts[i]])
    },
  }
  const info = { render: { triangles: 0 } }
  const drawer: Drawer = {
    getContext: () => lines,
    extensions: { get: () => (more ? multi : null) },
    info,
    renderBufferDirect(_camera, _scene, geometry) {
      const count = (geometry.index ?? geometry.attributes.position).count
      if (geometry.index) lines.drawElements(4, count, 5125, 0)
      else lines.drawArrays(4, 0, count)
      info.render.triangles += count / 3
    },
  }
  const shot = (camera: THREE.Camera, scene: THREE.Scene | null, mesh: THREE.Mesh) => {
    sent.length = 0
    info.render.triangles = 0
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    drawer.renderBufferDirect?.(camera, scene, mesh.geometry, material, mesh, null)
    return sent.map(([from, count]): Stretch => [from, count])
  }
  return { drawer, info, shot }
}

test('every triangle that reaches into the picture is drawn, whatever way the hall stands and the camera looks, and most of the others are not', () => {
  let drawn = 0,
    all = 0
  for (let n = 0; n < 60; n++) {
    const g = hall(40),
      world = new THREE.Matrix4().compose(
        new THREE.Vector3(dice(3, -3), 0, dice(3, -3)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, dice(6), 0)),
        new THREE.Vector3(1, 1, 1).multiplyScalar(dice(1.5, 0.5)),
      ),
      cam = eye(dice(4, -4), dice(3, 0.5), dice(9, 3), dice(1, -1)),
      boxes = boxesOf(g),
      many = g.attributes.position.count,
      starts = new Int32Array(99),
      counts = new Int32Array(99)
    const s = shown(
        stretches(boxes, seenFrom(sidesOf(cam), world, new Float32Array(20)), 0, many, starts, counts),
        starts,
        counts,
      ),
      f = new THREE.Frustum().setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
      ),
      p = new THREE.Vector3()
    all += many / 3
    drawn += s.size
    for (let i = 0; i < many; i++)
      if (f.containsPoint(p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(world)))
        assert.ok(s.has(i - (i % 3)), `triangle ${(i / 3) | 0} is missing`)
  }
  assert.ok(drawn < all * 0.4, `${drawn} of ${all}`)
})

test('the numbers of a packed file mean what three.js reads in them', () => {
  const g = new THREE.BufferGeometry()
  g.setAttribute(
    'position',
    new THREE.BufferAttribute(new Int16Array([-32767, 0, 0, 32767, 16384, 0, 0, 0, 3277]), 3, true),
  )
  const [x, y, z, u, v, w] = boxesOf(g)
  for (const [a, b] of [
    [x, 0],
    [y, 0.25],
    [z, 0.05],
    [u, 1],
    [v, 0.25],
    [w, 0.05],
  ])
    assert.ok(Math.abs(a - b) < 1e-3)
  const i = new THREE.BufferGeometry(),
    data = new THREE.InterleavedBuffer(new Float32Array([9, 1, 2, 3, 9, 3, 4, 5, 9, 2, 3, 4]), 4)
  i.setAttribute('position', new THREE.InterleavedBufferAttribute(data, 3, 1))
  assert.deepEqual([...boxesOf(i)], [2, 3, 4, 1, 1, 1])
})

test('the card gets the same stretches in one call or in many, with a list of corners or without, and only while a picture is drawn', () => {
  for (const listed of [true, false]) {
    const g = hall(160, listed),
      told = [true, false].map((more) => {
        const { drawer, info, shot } = card(more),
          m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()),
          group = new THREE.Group(),
          cam = eye(),
          scene = new THREE.Scene(),
          p = patches(drawer),
          draw = () => shot(cam, scene, m),
          whole: Stretch[] = [[0, 160 * PATCH * 3]]
        group.add(m)
        p.take(group)
        assert.deepEqual(draw(), whole)
        p.before([cam])
        const few = draw()
        assert.ok(few.length > 1 && few.length < 100)
        assert.equal(
          info.render.triangles,
          few.reduce((a, [, n]) => a + n / 3, 0),
        )
        p.after()
        assert.deepEqual(draw(), whole)
        p.before([cam])
        m.frustumCulled = false
        assert.deepEqual(draw(), whole)
        m.frustumCulled = true
        m.material.wireframe = true
        assert.deepEqual(draw(), whole)
        m.material.wireframe = false
        if (g.index) {
          g.index.needsUpdate = true
          assert.deepEqual(draw(), whole)
          g.index.version--
        }
        assert.deepEqual(draw(), few)
        p.after()
        p.take(null)
        p.before([cam])
        assert.deepEqual(draw(), whole)
        p.after()
        return few
      })
    assert.deepEqual(told[0], told[1])
  }
})

test('what throws a shadow into the picture is drawn for it although it stands beside the picture', () => {
  const { drawer, shot } = card(),
    group = new THREE.Group(),
    box = (x: number, y: number) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1, 12, 12, 12).translate(x, y, 0),
        new THREE.MeshBasicMaterial(),
      )
      group.add(m)
      return m
    },
    near = box(0, 1),
    high = box(6, 7),
    away = box(-6, 7),
    cam = eye(),
    sun = new THREE.OrthographicCamera(-20, 20, 20, -20, 0.1, 60)
  sun.position.set(10, 10, 0)
  sun.lookAt(0, 0, 0)
  sun.updateMatrixWorld()
  const p = patches(drawer),
    seen = (c: THREE.Camera, scene: THREE.Scene | null) => [near, high, away].map((m) => shot(c, scene, m).length > 0)
  p.take(group)
  p.before([cam])
  assert.deepEqual(seen(cam, new THREE.Scene()), [true, false, false])
  assert.deepEqual(seen(sun, null), [true, true, false])
  p.after()
})

test('plants beside every picture are left out, and the hall finds its own list as it was', () => {
  const { drawer } = card(),
    group = new THREE.Group(),
    many = 200,
    m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial(), many),
    at = new THREE.Vector3(),
    T = new THREE.Matrix4(),
    crest = new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: many }, (_, i) => i),
      1,
    )
  m.geometry.setAttribute('crest', crest)
  group.position.x = 1
  group.add(m)
  for (let i = 0; i < many; i++) m.setMatrixAt(i, T.makeTranslation(dice(12, -12), dice(3), dice(2, -12)))
  const own = m.instanceMatrix,
    was = own.array.slice(),
    p = patches(drawer),
    cams = [eye(), eye(3, 1, 6, 0.3)]
  p.take(group)
  const look = () => {
      p.before(cams)
      const r = {
        n: m.count,
        who: [...m.geometry.attributes.crest.array.slice(0, m.count)],
        first: m.instanceMatrix.array.slice(0, 16),
        version: m.instanceMatrix.version,
      }
      assert.notEqual(m.instanceMatrix, own)
      p.after()
      assert.equal(m.instanceMatrix, own)
      assert.equal(m.geometry.attributes.crest, crest)
      assert.equal(m.count, many)
      assert.deepEqual(own.array, was)
      return r
    },
    a = look(),
    f = cams.map((c) =>
      new THREE.Frustum().setFromProjectionMatrix(T.clone().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)),
    )
  assert.ok(a.n > 5 && a.n < many * 0.7)
  for (let i = 0; i < many; i++) {
    m.getMatrixAt(i, T)
    at.setFromMatrixPosition(T).applyMatrix4(group.matrixWorld)
    if (f.some((x) => x.containsPoint(at))) assert.ok(a.who.includes(i), `plant ${i} is missing`)
  }
  assert.deepEqual([...a.first], [...was.slice(a.who[0] * 16, a.who[0] * 16 + 16)])
  assert.equal(look().version, a.version)
  p.before(cams)
  p.before(cams)
  p.after()
  assert.equal(m.instanceMatrix, own)
  m.setMatrixAt(a.who[0], T.makeTranslation(-1, 1, 0))
  own.needsUpdate = true
  was.set(own.array)
  assert.ok(look().version > a.version)
  m.frustumCulled = false
  p.take(group)
  p.before(cams)
  assert.equal(m.count, many)
  p.after()
  m.userData.strewn = true
  p.take(group)
  p.before(cams)
  assert.ok(m.count < many)
  p.after()
})
