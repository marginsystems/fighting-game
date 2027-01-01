import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferAttribute, PlaneGeometry, SphereGeometry } from 'three'
import { simplifierReady } from '../src/view/fewer.ts'
import { ENOUGH, HEAVY, lighten } from '../src/fighter/shared/lighten.ts'

await simplifierReady()
const triangles = (geometry: SphereGeometry) => (geometry.index?.count ?? 0) / 3

test('a heavy suit gets by with fewer triangles and keeps every corner it had', () => {
  const geometry = new SphereGeometry(0.5, 160, 80)
  const places = geometry.attributes.position
  assert.ok(triangles(geometry) > HEAVY)
  assert.equal(lighten({ kind: 'cloth', geometry }), true)
  assert.ok(triangles(geometry) <= ENOUGH * 1.01, String(triangles(geometry)))
  assert.equal(geometry.attributes.position, places)
  const list = [...(geometry.index?.array ?? [])]
  assert.ok(Math.max(...list) < places.count)
})

test('skin, light parts and parts that change their shape stay as they are', () => {
  const skin = new SphereGeometry(0.5, 160, 80)
  const small = new PlaneGeometry(1, 1, 20, 20)
  const face = new SphereGeometry(0.5, 160, 80)
  face.morphAttributes.position = [new BufferAttribute(new Float32Array(face.attributes.position.count * 3), 3)]
  assert.equal(lighten({ kind: 'skin', geometry: skin }), false)
  assert.equal(lighten({ kind: 'cloth', geometry: small }), false)
  assert.equal(lighten({ kind: 'cloth', geometry: face }), false)
})
