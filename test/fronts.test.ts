import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { early, frontsFirst, nearFirst } from '../src/view/fronts.ts'

function renderer() {
  const log: (string | number)[][] = [],
    r: Parameters<typeof frontsFirst>[0] & {
      log: typeof log
      cull: boolean
      face: THREE.CullFace
      near: THREE.DepthModes
    } = {
      near: THREE.LessEqualDepth,
      renderBufferDirect(_cam, _scene, _g, m, o) {
        r.state.setMaterial(m, false, 0)
        log.push([o.name, r.cull ? r.face : THREE.CullFaceNone, ...(r.near === THREE.LessDepth ? ['only nearer'] : [])])
        if (o.userData.broken) throw new Error('broken')
      },
      log,
      cull: true,
      face: THREE.CullFaceBack,
      state: {
        buffers: {
          depth: {
            setFunc: (f) => {
              r.near = f
            },
          },
        },
        setMaterial: (m) => {
          r.cull = m.side !== THREE.DoubleSide
          r.near = m.depthFunc
        },
        setCullFace: (f) => {
          r.cull = true
          r.face = f
        },
      },
    }
  return r
}
const mesh = (name: string, o: THREE.MeshBasicMaterialParameters = {}) =>
  Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(o)), { name })
const body = () => {
  const g = new THREE.Group(),
    parts = [
      mesh('skin'),
      mesh('cloth', { side: THREE.DoubleSide }),
      mesh('strands', { side: THREE.DoubleSide, transparent: true }),
      mesh('hair', { side: THREE.DoubleSide }),
    ]
  parts[3].renderOrder = 2
  g.add(...parts)
  early(g)
  return parts
}

test('a body is drawn before the hall, but what shines through and what has a place of its own keeps it', () => {
  const [skin, cloth, strands, hair] = body().map((m) => m.renderOrder)
  assert.ok(cloth < skin && skin < -0.9)
  assert.deepEqual([strands, hair], [0, 2])
  const again = new THREE.Group(),
    one = mesh('leather_boots')
  again.add(one)
  early(again)
  early(again)
  assert.equal(one.renderOrder, -1)
})

test('two-sided parts: first what looks here, then the rest. Everything else once, and the side three.js expects comes back', () => {
  const r = renderer(),
    hall = mesh('window', { side: THREE.DoubleSide }),
    draw = (m: ReturnType<typeof mesh>) =>
      r.renderBufferDirect(new THREE.Camera(), null, m.geometry, m.material, m, null)
  frontsFirst(r)
  const [skin, cloth, strands, hair] = body()
  for (const m of [skin, cloth, strands, hair, hall, skin]) draw(m)
  const { CullFaceBack: back, CullFaceFront: front, CullFaceNone: none } = THREE
  assert.deepEqual(r.log, [
    ['skin', back],
    ['cloth', back],
    ['cloth', front, 'only nearer'],
    ['strands', none],
    ['hair', back],
    ['hair', front, 'only nearer'],
    ['window', none],
    ['skin', back],
  ])
  cloth.userData.broken = true
  assert.throws(() => draw(cloth))
  cloth.userData.broken = false
  r.log.length = 0
  draw(skin)
  draw(hall)
  assert.deepEqual(r.log, [
    ['skin', back],
    ['window', none],
  ])
})

test('the side of a body at the camera comes before the far one: the same triangles in a list of their own, the old one stays as it is', () => {
  const at = [-0.2, 0.1, 0.1, -0.05, 0.3],
    g = new THREE.BufferGeometry(),
    old = Uint16Array.from({ length: at.length * 3 }, (_, i) => i)
  g.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(at.flatMap((z) => [0, 0, z, 1, 0, z, 0, 1, z])), 3),
  )
  g.setIndex(new THREE.BufferAttribute(old, 1))
  nearFirst(g)
  const now = g.index?.array
  assert.ok(now instanceof Uint16Array)
  assert.deepEqual(
    [0, 3, 6, 9, 12].map((i) => at[now[i] / 3]),
    [0.3, 0.1, 0.1, -0.05, -0.2],
  )
  assert.deepEqual([now[3], now[6]], [3, 6])
  for (let i = 0; i < now.length; i += 3) assert.deepEqual([now[i + 1], now[i + 2]], [now[i] + 1, now[i] + 2])
  assert.deepEqual([...old], [...old.keys()])
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()),
    group = new THREE.Group()
  m.name = 'skin'
  group.add(m)
  const kept = g.index
  early(group, false)
  assert.equal(g.index, kept)
  m.renderOrder = 0
  m.name = 'metal_blades'
  early(group, true)
  assert.equal(g.index, kept)
  m.renderOrder = 0
  m.name = ''
  early(group, true)
  assert.equal(g.index, kept)
  m.renderOrder = 0
  m.name = 'hair_someone'
  early(group, true)
  assert.equal(g.index, kept)
  assert.equal(m.renderOrder, -1)
  m.renderOrder = 0
  m.name = 'skin'
  early(group, true)
  assert.notEqual(g.index, kept)
})
export type Renderer = ReturnType<typeof renderer>
