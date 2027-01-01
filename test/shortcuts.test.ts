import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { frameSeconds, shortcut } from '../dev/page.ts'

test('preview shortcuts run immediately and report thrown and rejected errors once', async (t) => {
  const reported: unknown[] = [],
    thrown = new Error('missing move'),
    rejected = new Error('missing asset')
  t.mock.method(console, 'error', (error: unknown) => reported.push(error))
  let called = false
  shortcut(undefined)
  shortcut(() => {
    called = true
  })
  assert.ok(called)
  shortcut(() => {
    throw thrown
  })
  shortcut(() => Promise.reject(rejected))
  await setImmediate()
  assert.deepEqual(reported, [thrown, rejected])
})

test('preview frames cannot reverse after loading or jump forward after a pause', () => {
  assert.equal(frameSeconds(100, 1300), 0)
  assert.equal(frameSeconds(1300, 1300), 0)
  assert.equal(frameSeconds(1316, 1300), 0.016)
  assert.equal(frameSeconds(2300, 1316), 0.05)
})
