import { setImmediate } from 'node:timers/promises'
import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import { apart } from './threads.ts'

const pipes = () => [process.stdout.listenerCount('unpipe'), process.stderr.listenerCount('unpipe')]
const LEVELS = [1, 2, 3, 4, 5],
  EACH = 400,
  TABLES = ['recorded', 'free']

const play = async () => {
  await setImmediate()
  const baseline = pipes(),
    workers = TABLES.map((name) => LEVELS.map((level) => apart('share', { level, n: EACH, free: name === 'free' }))),
    started = pipes(),
    results = await Promise.all(workers.map((row) => Promise.all(row)))
  return { baseline, started, finished: pipes(), results }
}

let cup: Awaited<ReturnType<typeof play>>
before(async () => {
  cup = await play()
})

test('concurrent matches do not attach a pipe to the test runner for each worker', () => {
  assert.deepEqual(cup.started, cup.baseline)
  assert.deepEqual(cup.finished, cup.baseline)
})

for (const [k, name] of TABLES.entries())
  for (const [i, level] of LEVELS.entries())
    test(`level ${level} is close to even (${name})`, () => {
      const w = cup.results[k][i]
      assert.ok(w >= 0.425 && w <= 0.575, `Mako wins ${(w * 100).toFixed(1)}%`)
    })
for (const [k, name] of TABLES.entries())
  test(`all levels together: neither side wins more than 55 percent (${name})`, () => {
    const w = cup.results[k].reduce((sum, x) => sum + x, 0) / LEVELS.length
    assert.ok(w >= 0.45 && w <= 0.55, `Mako wins ${(w * 100).toFixed(1)}%`)
  })
