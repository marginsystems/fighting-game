import test from 'node:test'
import assert from 'node:assert/strict'
import { createFx } from '../src/fx/index.ts'
import { BLOW, BODY, STUFF, WEARS, hullOf, surfaceOf, type Blow, type Surface } from '../src/fx/blows.ts'
import { ROSTER } from '../src/fighter/roster.ts'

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
    for (const what of Object.keys(STUFF) as (keyof typeof STUFF)[])
      fx.hit({ x: 0, y: 1.1, dir: 1, kind: 'crush', level: 'mid', who: 'mako', what, dead: true, side: 1 })
  } finally {
    fx.dispose()
  }
})

test('a blow throws up what the struck fighter wears', () => {
  for (const id of ROSTER) {
    assert.ok(BODY[id], `${id} has no line in BODY`)
    for (const level of ['high', 'mid', 'low'] as const)
      assert.equal(surfaceOf({ id, mocap: true }, level), BODY[id][level])
    assert.equal(surfaceOf({ id, mocap: false }, 'mid'), undefined, 'other bodies keep the old table')
  }
  assert.equal(surfaceOf({ id: 'flint', mocap: true }, 'over'), 'skin')
  assert.equal(surfaceOf({ id: 'flint', mocap: true }, 'floor'), 'plate')
  assert.equal(surfaceOf({ id: 'flint', mocap: true }, undefined), 'plate')
  assert.equal(surfaceOf(undefined, 'mid'), undefined)
  const looks = Object.values(STUFF).map((s) => JSON.stringify(s))
  assert.equal(new Set(looks).size, looks.length, 'no two surfaces look the same')
  assert.equal(STUFF.plate.blood, 0)
  assert.deepEqual(WEARS.ranger, BODY.ranger)
  const pieces = (b: Blow, s: (typeof STUFF)[Surface]) =>
    (b.fine + b.long + b.embers) * s.sparks + b.slag * s.slag + b.sweat * s.sweat + b.blood * s.blood + b.rags * s.torn
  for (const [kind, b] of Object.entries(BLOW))
    for (const [what, s] of Object.entries(STUFF))
      assert.ok(pieces(b, s) <= pieces(b, STUFF.hull), `${kind} on ${what} throws more than on Grok`)
})
