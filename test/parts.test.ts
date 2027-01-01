import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { splitActor } from '../src/fighter/actor/parts.ts'
import { weld } from '../src/fighter/shared/load.ts'

const chance = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

test('points at the same place get one number, in the order they come', () => {
  const luck = chance(11),
    p: number[] = []
  for (let i = 0; i < 4000; i++) {
    const old = luck() < 0.4 && i ? Math.floor(luck() * i) * 3 : -1
    for (let c = 0; c < 3; c++) p.push(old < 0 ? (luck() - 0.5) * 4 : p[old + c] + (luck() - 0.5) * 1e-7)
  }
  p.push(0, 0, 0, -0, 1e-9, -1e-9)
  const places = Float32Array.from(p),
    { id, count } = weld(places),
    seen = new Map<string, number>()
  for (let i = 0; i < id.length; i++) {
    const name = [0, 1, 2].map((c) => Math.round(places[i * 3 + c] / 5e-5) + 0).join()
    if (!seen.has(name)) seen.set(name, seen.size)
    assert.equal(id[i], seen.get(name), `point ${i}`)
  }
  assert.equal(count, seen.size)
  assert.ok(count < id.length - 1000)
  assert.equal(id.at(-1), id.at(-2), 'nothing and a little less than nothing are the same')
})

const SIDE = 12
function sheet() {
  const g = new THREE.PlaneGeometry(1, 1, SIDE, SIDE),
    n = g.attributes.position.count
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4), 4))
  g.setAttribute(
    'skinWeight',
    new THREE.BufferAttribute(
      Float32Array.from({ length: n * 4 }, (_, i) => +!(i % 4)),
      4,
    ),
  )
  return { who: 'nobody', index: new Map<string, number>(), parts: [{ geometry: g }] }
}
function split(off: number[][] | undefined) {
  const size = 64,
    data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data[(y * size + x) * 4 + (x < size / 2 ? 0 : 1)] = 255
  const steps = splitActor(sheet(), { off }, { data, size })
  for (;;) {
    const s = steps.next()
    if (s.done) return s.value as { kind: string; geometry: THREE.BufferGeometry; twin: { count: number } }[]
  }
}
const triangles = (parts: ReturnType<typeof split>, kind: string) =>
  (parts.find((p) => p.kind === kind)?.geometry.index?.count ?? 0) / 3

test('a body is sorted into its materials, and lies whole under them', () => {
  const parts = split(undefined),
    all = SIDE * SIDE * 2
  assert.deepEqual(
    parts.map((p) => p.kind),
    ['skin', 'under', 'cloth'],
  )
  assert.equal(triangles(parts, 'under'), all)
  assert.equal(triangles(parts, 'skin') + triangles(parts, 'cloth'), all)
  for (const { geometry: g, twin } of parts) {
    const ix = g.index!.array,
      p = g.attributes.position
    assert.equal(twin.count, p.count)
    assert.equal(Math.max(...ix), p.count - 1, 'every corner is used')
    for (let i = 0; i < p.count; i++) assert.ok(Math.abs(p.getX(i) + 0.5 - g.attributes.uv.getX(i)) < 1e-6)
  }
})
test('a large piece is left out, a few triangles inside the body stay so that no hole is torn', () => {
  const cell = 1400 / SIDE,
    box = (x: number, y: number, w: number) => [[x * cell, y * cell, (x + w) * cell, (y + w) * cell]],
    all = SIDE * SIDE * 2
  assert.equal(triangles(split(box(3, 3, 4)), 'under'), all - 32)
  assert.equal(triangles(split(box(5, 5, 1)), 'under'), all)
  assert.equal(triangles(split(box(0, 5, 1)), 'under'), all - 2, 'at the edge nothing holds it')
})
