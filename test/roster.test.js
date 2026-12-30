import test from 'node:test'
import assert from 'node:assert/strict'
import { ROSTER, styleOf, installedRoster, pairLoader } from '../src/fighter/roster.js'

const actor = (id) => ({ id, body: { disposed: 0, dispose() { this.disposed++ } } })
function ring(load = actor, ready) {
  const cast = ['sable', 'mako'].map(actor)
  const loader = pairLoader(cast, load, (next, retired) => {
    cast.splice(0, 2, ...next)
    for (const h of retired) h.body.dispose()
  }, ready, 20)
  return { cast, ...loader }
}

test('only installed bodies are listed, while combat always uses the two original styles', () => {
  assert.deepEqual(installedRoster(null), ['sable', 'mako', 'ranger'])
  assert.deepEqual(installedRoster({ fighters: { flint: { file: 'flint.glb' } } }), ['sable', 'mako', 'flint', 'ranger'])
  // a build from before Wren and Bram shows neither of them, one that has them shows all seven
  const old = { sable: { file: 'a' }, mako: { file: 'b' }, vesper: { file: 'c' }, flint: { file: 'd' } }
  assert.deepEqual(installedRoster({ fighters: old }), ['sable', 'mako', 'vesper', 'flint', 'ranger'])
  assert.deepEqual(installedRoster({ fighters: { ...old, wren: {}, bram: { takes: 'e' } } }), ['sable', 'mako', 'vesper', 'flint', 'ranger'])
  assert.deepEqual(installedRoster({ fighters: { ...old, wren: { file: 'e' }, bram: { file: 'f' } } }), [...ROSTER])
  assert.deepEqual(ROSTER.map(styleOf), ['sable', 'mako', 'sable', 'mako', 'sable', 'mako', 'sable'])
  assert.throws(() => styleOf('constructor'), RangeError)
})

test('all pairings are independent, change atomically and reuse live bodies on either side', async () => {
  const { cast, preparePair } = ring()
  for (const a of ROSTER) for (const b of ROSTER) {
    const old = cast.slice(), apply = await preparePair([a, b])
    assert.deepEqual(cast, old)
    assert.equal(apply(), true)
    assert.equal(apply(), false)
    assert.deepEqual(cast.map(h => h.id), [a, b])
    assert.notEqual(cast[0].body, cast[1].body)
    const stock = old.slice()
    for (const h of cast) {
      const i = stock.findIndex(prev => prev.id === h.id)
      if (i >= 0) assert.equal(h, stock.splice(i, 1)[0])
      assert.equal(h.body.disposed, 0)
    }
    for (const h of stock) assert.equal(h.body.disposed, 1)
  }
})

test('late downloads and unapplied requests can never replace the newest pair', async () => {
  const slow = actor('flint'), fast = actor('vesper')
  let finish
  const { cast, preparePair, cancel } = ring(id => id === 'flint' ? new Promise(resolve => { finish = resolve }) : fast)
  const pending = preparePair(['vesper', 'flint'])
  const fresh = await preparePair(['mako', 'sable'])
  assert.ok(fresh())
  finish(slow)
  assert.equal((await pending)(), false)
  assert.equal(slow.body.disposed, 1)
  assert.equal(fast.body.disposed, 1)
  assert.deepEqual(cast.map(h => h.id), ['mako', 'sable'])
  const stale = await preparePair(['sable', 'mako'])
  cancel()
  assert.equal(stale(), false)
})

test('a failed load leaves the active cast playable and the failed slot can be retried', async () => {
  const spare = actor('vesper')
  let offline = true
  const { cast, preparePair } = ring(async id => {
    if (offline && id === 'flint') throw new Error('network')
    return offline ? spare : actor(id)
  })
  await assert.rejects(preparePair(['vesper', 'flint']), /network/)
  assert.equal(spare.body.disposed, 1)
  await assert.rejects(preparePair(['sable', 'unknown']), RangeError)
  assert.deepEqual(cast.map(h => h.body.disposed), [0, 0])
  offline = false
  assert.ok((await preparePair(['vesper', 'flint']))())
})

test('newcomers are made ready while the live pair goes on, and a choice that was given up does not come', async () => {
  const asked = []; let go
  const { cast, preparePair } = ring(actor, (bodies, wanted) => { asked.push([bodies.length, wanted]); return new Promise((done) => { go = done }) })
  const pending = preparePair(['sable', 'vesper']); await new Promise((done) => setTimeout(done))
  assert.deepEqual(cast.map((h) => h.id), ['sable', 'mako']); assert.equal(asked[0][0], 1); assert.equal(asked[0][1](), true)
  const next = preparePair(['mako', 'sable']); assert.equal(asked[0][1](), false); assert.ok((await next)()); assert.equal(asked.length, 1)          // both are here already
  go(); assert.equal((await pending)(), false); assert.deepEqual(cast.map((h) => h.id), ['mako', 'sable'])
})

test('who is on the way already is not loaded twice, and running past names loads only the last one', async () => {
  const asked = [], { cast, preparePair } = ring((id) => { asked.push(id); return actor(id) }), stand = () => cast.map((h) => h.id)
  const looked = preparePair(['vesper', 'mako']), picked = preparePair(['vesper', 'mako'])          // the pick of the one who was looked at
  assert.equal(looked, picked); const apply = await picked; assert.deepEqual(asked, ['vesper'])
  const both = await preparePair(['vesper', 'flint']); assert.equal(apply(), false); assert.deepEqual(asked, ['vesper', 'flint'])          // the first one comes along
  assert.ok(both()); assert.deepEqual(stand(), ['vesper', 'flint']); assert.ok(cast.every((h) => h.body.disposed === 0)); asked.length = 0
  const past = [preparePair(['sable', 'flint']), preparePair(['mako', 'flint']), preparePair(['sable', 'mako'])], all = await Promise.all(past)
  assert.deepEqual(all.slice(0, 2).map((f) => f()), [false, false]); assert.ok(all[2]()); assert.deepEqual(stand(), ['sable', 'mako']); assert.deepEqual(asked.slice(-2).sort(), ['mako', 'sable']); assert.ok(asked.length <= 3); assert.ok(cast.every((h) => h.body.disposed === 0))
})

test('a body that is given up while it is made ready is thrown away only afterwards', async () => {
  const vesper = actor('vesper'); let go
  const { cast, preparePair } = ring((id) => (id === 'vesper' ? vesper : actor(id)), () => new Promise((done) => { go = done })), soon = () => new Promise((done) => setTimeout(done))
  const given = preparePair(['sable', 'vesper']); await soon()
  assert.ok((await preparePair(['mako', 'sable']))()); await soon()
  assert.equal(vesper.body.disposed, 0, 'still in the hands of ready()'); go(); assert.equal((await given)(), false); await soon(); assert.equal(vesper.body.disposed, 1); assert.deepEqual(cast.map((h) => h.id), ['mako', 'sable'])
})
