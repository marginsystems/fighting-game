import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferAttribute, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry } from 'three'
import { simplifierReady } from '../src/view/fewer.ts'
import { areaOf, dotAt, lessen, lesser, type Use } from '../src/view/lesser.ts'
import type { Drawer } from '../src/view/patches.ts'
import { useOf } from '../src/fighter/shared/slight.ts'

await simplifierReady()

function drawn(use: Use, away = 4, size = 0.3) {
  const seen: number[] = []
  const buffers = new Set<unknown>()
  const gl: Drawer = {
    info: { render: { triangles: 0 } },
    renderBufferDirect: (_camera, _scene, { index, drawRange }) => {
      if (drawRange.count < Infinity) buffers.add(index)
      seen.push(Math.min(index?.count ?? 0, drawRange.count) / 3)
    },
  }
  const light = lesser(gl)
  const geometry = new SphereGeometry(size, 120, 80)
  const many = geometry.attributes.position.count
  geometry.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(many * 4), 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(many * 4).fill(0.25), 4))
  const whole = geometry.index
  const mesh = new Mesh(geometry, new MeshBasicMaterial())
  const camera = new PerspectiveCamera(30, 0.5)
  camera.position.z = away
  camera.updateMatrixWorld()
  mesh.updateMatrixWorld()
  const draw = (scene: Scene | null = new Scene()) =>
    gl.renderBufferDirect?.(camera, scene, geometry, mesh.material, mesh, null)
  lessen(geometry, use)
  light.picture(camera, 1000)
  draw()
  light.mirror(draw)
  light.picture(null)
  draw()
  assert.equal(geometry.index, whole)
  assert.deepEqual(geometry.drawRange, { start: 0, count: Infinity })
  assert.equal(buffers.size, 1, 'one buffer for the picture and the mirror')
  return { seen, whole: (whole?.count ?? 0) / 3 }
}

test('the fight needs fewer triangles than a close look, the mirror fewer still', () => {
  const { seen, whole } = drawn('firm')
  const [fight, mirror, other] = seen
  assert.ok(fight < whole * 0.7 && fight > 300, `${fight} of ${whole}`)
  assert.ok(mirror < fight * 0.5, `${mirror} of ${fight}`)
  assert.equal(other, whole, 'whoever draws by himself gets all of it')
})

test('a face keeps more than a coat', () => {
  assert.ok(drawn('face').seen[0] > drawn('firm').seen[0])
})

test('close to the camera every triangle is there again', () => {
  const { seen, whole } = drawn('firm', 0.8)
  assert.equal(seen[0], whole)
})

test('hair stays whole, and nobody looks for lashes in a puddle', () => {
  const hair = drawn('strands')
  assert.deepEqual(hair.seen, [hair.whole, hair.whole, hair.whole])
  const lash = drawn('small')
  assert.deepEqual(lash.seen, [lash.whole, lash.whole])
})

test('a dot on the screen covers more of what is further away', () => {
  const camera = new PerspectiveCamera(30, 1)
  const { matrixWorld } = new Mesh()
  camera.position.z = 2
  camera.updateMatrixWorld()
  const near = dotAt(camera, 1000, matrixWorld)
  camera.position.z = 4
  camera.updateMatrixWorld()
  assert.ok(Math.abs(dotAt(camera, 1000, matrixWorld) / near - 2) < 1e-6)
})

test('every part of a fighter has its use', () => {
  const uses = ['skin_head', 'skin_body', 'hair_beard', 'hair_lash', 'eyes', 'metal_chain', 'glow'].map(useOf)
  assert.deepEqual(uses, ['face', 'firm', 'strands', 'small', 'small', 'firm', null])
})

test('what is smaller than a hand is not looked for in a puddle either', () => {
  assert.ok(Math.abs(areaOf(new SphereGeometry(0.3, 120, 80)) - 4 * Math.PI * 0.09) < 0.002)
  assert.equal(drawn('firm', 4, 0.03).seen.length, 2)
  assert.equal(drawn('firm', 4, 0.05).seen.length, 3)
})

test('brows that draw only some of their hairs stay out of the mirror as well', () => {
  const seen: number[] = []
  const gl: Drawer = {
    info: { render: { triangles: 0 } },
    renderBufferDirect: (_camera, _scene, { drawRange }) => void seen.push(drawRange.count),
  }
  const light = lesser(gl)
  const geometry = new SphereGeometry(0.3, 12, 8)
  lessen(geometry, 'small')
  geometry.setDrawRange(0, 30)
  const mesh = new Mesh(geometry, new MeshBasicMaterial())
  const camera = new PerspectiveCamera()
  const draw = (scene: Scene | null) => () =>
    gl.renderBufferDirect?.(camera, scene, geometry, mesh.material, mesh, null)
  light.picture(camera, 1000)
  draw(new Scene())()
  light.mirror(draw(new Scene()))
  light.mirror(draw(null))
  assert.deepEqual(seen, [30, 30], 'the picture and the shadow')
})
