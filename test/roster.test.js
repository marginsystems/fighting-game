import test from 'node:test'
import assert from 'node:assert/strict'
import { ROSTER, styleOf, installedRoster, pairLoader } from '../src/fighter/roster.js'

const actor = (id) => ({ id, body: { disposed: 0, dispose() { this.disposed++ } } })
function ring(load = actor) {
  const cast = ['sable', 'mako'].map(actor)
  const loader = pairLoader(cast, load, (next, retired) => {
    cast.splice(0, 2, ...next)
    for (const h of retired) h.body.dispose()
  })
  return { cast, ...loader }
}

test('only installed bodies are listed, while combat always uses the two original styles', () => {
  assert.deepEqual(installedRoster(null), ['sable', 'mako'])
  assert.deepEqual(installedRoster({ fighters: { flint: { file: 'flint.glb' } } }), ['sable', 'mako', 'flint'])
  // a build from before Wren and Bram shows neither of them, one that has them shows all six
  const old = { sable: { file: 'a' }, mako: { file: 'b' }, vesper: { file: 'c' }, flint: { file: 'd' } }
  assert.deepEqual(installedRoster({ fighters: old }), ['sable', 'mako', 'vesper', 'flint'])
  assert.deepEqual(installedRoster({ fighters: { ...old, wren: {}, bram: { takes: 'e' } } }), ['sable', 'mako', 'vesper', 'flint'])
  assert.deepEqual(installedRoster({ fighters: { ...old, wren: { file: 'e' }, bram: { file: 'f' } } }), [...ROSTER])
  assert.deepEqual(ROSTER.map(styleOf), ['sable', 'mako', 'sable', 'mako', 'sable', 'mako'])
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
