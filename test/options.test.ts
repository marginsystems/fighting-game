import test from 'node:test'
import assert from 'node:assert/strict'
import { parseOptions } from '../tools/options.ts'

test('numeric options accept explicit zero and reject blank or non-finite values', () => {
  const options = { seconds: 3, title: 'take' }
  for (const bad of ['', '  ', '\t', 'NaN', 'Infinity']) {
    assert.throws(() => parseOptions(['--seconds', bad], options), /number for --seconds/)
    assert.equal(options.seconds, 3)
  }
  parseOptions(['--title', '', '--seconds', '0'], options)
  assert.deepEqual(options, { seconds: 0, title: '' })
})
