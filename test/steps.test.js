// Steps with the page going on in between: what a step waits for comes back to it, also when it fails.
import test from 'node:test'
import assert from 'node:assert/strict'
import { through } from '../src/fighter/actor/steps.js'

test('a step gets what it waited for, and the end gives the result', async () => {
  const at = []; assert.equal(await through((function* () { yield; at.push(yield Promise.resolve(7)); return at[0] + 1 })()), 8); assert.deepEqual(at, [7])
})

test('when what a step waits for fails, it can clean up, and the failure goes on', async () => {
  let clean = 0; await assert.rejects(through((function* () { try { yield Promise.reject(new Error('the card is gone')) } finally { clean++ } })()), /gone/); assert.equal(clean, 1)
  assert.equal(await through((function* () { try { yield Promise.reject(new Error('no')) } catch { yield } return 'another way' })()), 'another way')
})
