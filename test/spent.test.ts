import test from 'node:test'
import assert from 'node:assert/strict'
import { createPurse } from '../src/game/spent.ts'

test('the time of a picture is told as averages, and the drawing is taken out of the code', () => {
  const purse = createPurse()
  for (const ms of [10, 20, 30]) {
    purse.add('turn', ms + 10)
    purse.add('code', ms)
    purse.add('draw', ms / 2)
  }
  purse.add('card', 41)
  assert.deepEqual(purse.take(), { turn: 30, code: 10, draw: 10, card: 41 })
  assert.deepEqual(purse.take(), { turn: 0, code: 0, draw: 0, card: 0 }, 'every half second starts anew')
})

test('a page that slept says nothing about the machine', () => {
  const purse = createPurse()
  purse.add('turn', 16)
  purse.add('turn', 5000)
  purse.add('turn', NaN)
  assert.equal(purse.take().turn, 16)
})
