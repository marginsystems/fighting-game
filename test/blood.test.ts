import test from 'node:test'
import assert from 'node:assert/strict'
import { createFx } from '../src/fx/index.ts'

test('the blood control supports both calls and assignments with a shared level', () => {
  const fx = createFx({ base: '' }),
    set = fx.gore
  try {
    assert.equal(set.level, 'full')
    fx.gore = false
    assert.equal(set.level, 'off')
    set('low')
    assert.equal(fx.gore.level, 'low')
    fx.gore(true)
    assert.equal(fx.gore.level, 'full')
    fx.gore('off')
    assert.equal(fx.gore.level, 'off')
    fx.gore = 'low'
    assert.equal(set.level, 'low')
    fx.gore = true
    assert.equal(fx.gore, set)
    assert.equal(set.level, 'full')
  } finally {
    fx.dispose()
  }
})
