import test from 'node:test'
import assert from 'node:assert/strict'
import { createFx } from '../src/fx/index.ts'
import { STUFF, hullOf } from '../src/fx/blows.ts'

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

test('only the recorded body of Grok is struck like a machine, without sweat or blood', () => {
  assert.equal(hullOf({ id: 'grok', mocap: true }), 'hull')
  assert.equal(hullOf({ id: 'grok', mocap: false }), undefined)
  assert.equal(hullOf({ id: 'mako', mocap: true }), undefined)
  assert.equal(STUFF.hull.blood + STUFF.hull.sweat, 0)
  const fx = createFx({ base: '' })
  try {
    fx.hit({ x: 0, y: 1.5, dir: 1, kind: 'crush', level: 'high', who: 'mako', what: 'hull', dead: true, side: 1 })
    fx.block({ x: 0, y: 1.2, dir: 1, kind: 'heavy', who: 'mako', what: 'hull', side: 1 })
  } finally {
    fx.dispose()
  }
})
