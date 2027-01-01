import test from 'node:test'
import assert from 'node:assert/strict'
import { ring, until } from './ring.ts'

test('until accepts the last allowed step and never takes another', () => {
  const r = ring('sable', 'mako'),
    start = r.m.tick
  assert.equal(
    until(r, () => true, undefined, undefined, 0),
    0,
  )
  assert.equal(
    until(r, () => r.m.tick === start + 2, undefined, undefined, 2),
    2,
  )
  assert.throws(() => until(r, () => false, undefined, undefined, 1), /it never happened/)
  assert.equal(r.m.tick, start + 3)
})
