import test from 'node:test'
import assert from 'node:assert/strict'
import { slots, type Hands } from '../src/view/slots.ts'

const FLAT = 0x8b5e
const CUBE = 0x8b60
const SHADE = 0x8b62
const limits = (own: number, all: number) => ({ getParameter: (name: number) => (name === 0x8872 ? own : all) })

function bench(own = 16, all = 20) {
  let next = 0
  const hands: Hands = { allocateTextureUnit: () => next++ }
  const kept = slots(limits(own, all), hands)
  const draw = (list: object, textures: { id: number; kind?: number }[]) => {
    next = 0
    kept?.turn()
    return textures.map((t) => {
      kept?.hold(t.kind ?? FLAT, t, list)
      const unit = hands.allocateTextureUnit()
      kept?.free()
      return unit
    })
  }
  return { kept, draw }
}
const list = () => [] as object[]

test('a picture that three materials share keeps one slot, and their own ones stay where they were', () => {
  const { draw } = bench()
  const [a, b, c] = [list(), list(), list()]
  const room = { id: 1 }
  assert.deepEqual(draw(a, [{ id: 2 }, room]), [0, 1])
  assert.deepEqual(draw(a, [{ id: 2 }, room]), [0, 1], 'the same material again is no sharing')
  assert.deepEqual(draw(b, [room, { id: 3 }]), [0, 1])
  assert.deepEqual(draw(c, [room, { id: 4 }]), [16, 1])
  assert.deepEqual(draw(a, [{ id: 2 }, room, { id: 5 }]), [0, 16, 2])
})

test('two pictures of one material never get the same slot, also when there are more than slots', () => {
  const { draw } = bench(16, 20)
  const many = Array.from({ length: 9 }, (_, id) => ({ id: id + 1 }))
  let units: number[] = []
  for (let i = 0; i < 5; i++) units = draw(list(), many)
  assert.equal(new Set(units).size, many.length)
  assert.equal(units.filter((u) => u >= 16).length, 3, 'the last slot is left to three.js')
  assert.ok(Math.max(...units) < 19)
})

test('a slot goes to somebody else only after its picture was away for long', () => {
  const { draw } = bench(16, 18)
  const first = { id: 1 }
  const second = { id: 2 }
  for (let i = 0; i < 3; i++) draw(list(), [first])
  for (let i = 0; i < 3; i++) assert.deepEqual(draw(list(), [second]), [0])
  assert.deepEqual(draw(list(), [first]), [16])
  for (let i = 0; i < 2100; i++) draw(list(), [{ id: 50 + i }])
  assert.deepEqual(draw(list(), [second]), [16])
  for (let i = 0; i < 2100; i++) draw(list(), [{ id: 5000 + i }])
  const alone = list()
  for (let i = 0; i < 3; i++)
    assert.deepEqual(draw(alone, [first]), [0], 'its slot is gone, and one alone shares nothing')
  assert.deepEqual(draw(list(), [first]), [16])
})

test('one slot never serves two kinds of sampler, and shadows that are compared stay out', () => {
  const { draw } = bench()
  for (let i = 0; i < 3; i++) draw(list(), [{ id: 1 }, { id: 2, kind: SHADE }])
  const room = { id: 9 }
  for (let i = 0; i < 3; i++) draw(list(), [room])
  const cube = Object.assign(room, { kind: CUBE })
  assert.deepEqual(draw(list(), [cube, { id: 2, kind: SHADE }]), [0, 1])
})

test('a card without spare slots, or hands nobody knows, change nothing', () => {
  assert.equal(slots(limits(16, 16), { allocateTextureUnit: () => 0 }), null)
  assert.equal(slots({}, { allocateTextureUnit: () => 0 }), null)
  assert.equal(slots(limits(16, 32), null), null)
  assert.deepEqual(bench(16, 17).draw(list(), [{ id: 1 }, { id: 2 }]), [0, 1])
})
