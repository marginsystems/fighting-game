import assert from 'node:assert/strict'
import test from 'node:test'
import { lineSizes } from '../src/ui/fit.ts'

test('two lines of a title get the same width', () => {
  assert.deepEqual(lineSizes([200, 400], 100, 400), [200, 100])
})

test('one line shrinks only when it is too long', () => {
  assert.deepEqual(lineSizes([300], 100, 300), [100])
  assert.deepEqual(lineSizes([300], 100, 150), [50])
})

test('a title whose box has no room yet still gets a size', () => {
  assert.deepEqual(lineSizes([0, 0], 0, 0), [0, 0])
  assert.deepEqual(lineSizes([0], 0, 0), [0])
})
