import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { HeldMirror, MOST, slip } from '../src/view/slip.ts'

const floor = {}
const camera = (x = 0, turn = 0) => {
  const cam = new PerspectiveCamera(50, 0.5, 0.1, 100)
  cam.position.set(x, 1.1, 5.6)
  cam.rotation.y = turn
  cam.updateMatrixWorld()
  return cam
}
const held = () => {
  const mirror = new HeldMirror()
  mirror.drawn(camera(), floor)
  return mirror
}

test('a reflection serves two pictures and then is drawn again', () => {
  const mirror = held()
  assert.equal(mirror.again(camera(), floor), true)
  assert.deepEqual(slip.value.toArray(), [0, 0])
  assert.equal(mirror.again(camera(), floor), false)
  mirror.drawn(camera(), floor)
  assert.equal(mirror.again(camera(), floor), true)
})

test('it follows a camera that moves a little, sideways and round', () => {
  assert.equal(held().again(camera(0.08), floor), true)
  const moved = slip.value.x
  assert.ok(moved > 0.002 && moved < MOST, String(moved))
  assert.equal(held().again(camera(0, 0.01), floor), true)
  assert.ok(slip.value.x < -0.005, String(slip.value.x))
  const mirror = held()
  assert.equal(slip.value.x, 0)
  mirror.forget()
})

test('a cut, another floor and a new size ask for a new one', () => {
  assert.equal(held().again(camera(4), floor), false)
  assert.equal(held().again(camera(0, Math.PI), floor), false)
  assert.equal(held().again(camera(), {}), false)
  const mirror = held()
  mirror.forget()
  assert.equal(mirror.again(camera(), floor), false)
})
