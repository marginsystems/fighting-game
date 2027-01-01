import test from 'node:test'
import assert from 'node:assert/strict'
import { createRate } from '../src/game/rate.ts'

type Rate = ReturnType<typeof createRate>

const ranOf = (rate: Rate) => rate.ran

const run = (rate: Rate, fps: number, seconds: number, plays = true) => {
  const said: number[] = []
  for (let i = 0; i < Math.round(fps * seconds); i++) {
    const now = rate.tick(1 / fps, plays)
    if (now != null) said.push(now)
  }
  return said
}

test('a number every half second, and afterwards the average and the slowest half second', () => {
  const rate = createRate()
  assert.equal(ranOf(rate), null)
  assert.deepEqual([...new Set(run(rate, 60, 4))], [60])
  assert.deepEqual(rate.ran, { mean: 60, low: 60 })
  assert.ok(run(rate, 30, 2).includes(30))
  const ran = ranOf(rate)
  assert.ok(ran && ran.low === 30 && ran.mean > 45 && ran.mean < 58)
  rate.clear()
  assert.equal(ranOf(rate), null)
  run(rate, 50, 2)
  assert.equal(ranOf(rate), null, 'too short to say anything')
})

test('menus and a page that stood still say nothing about the machine', () => {
  const rate = createRate()
  run(rate, 60, 4)
  assert.deepEqual(run(rate, 5, 9, false), [])
  for (let i = 0; i < 40; i++) {
    run(rate, 60, 0.3)
    assert.equal(rate.tick(2, true), null)
  }
  assert.deepEqual(rate.ran, { mean: 60, low: 60 })
})
