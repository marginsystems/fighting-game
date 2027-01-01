import type { MatchOptions } from '../src/sim/types.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { offerFinisher, typedKeys } from '../src/sim/ending.ts'
import { Match } from '../src/sim/match.ts'
import { CHOOSE, IN } from '../src/sim/limits.ts'
import { FINISHERS } from '../src/sim/moves.ts'

function prompt(side = 0, rules: MatchOptions = { guidedFinish: true }) {
  const m = new Match('sable', 'mako', { send() {} }, rules)
  m.start()
  m.winner = side
  m.f[side].trail.push(['down', m.beat])
  m.f[1 - side].go('daze', { beaten: true })
  offerFinisher(m)
  assert.deepEqual(typedKeys(m), [0, 0])
  const press = (key: number) => m.step(side ? 0 : key, side ? key : 0)
  const wait = (frames: number) => {
    for (let i = 0; i < frames; i++) press(0)
  }
  return { m, press, wait, moves: FINISHERS[m.f[side].who] }
}

for (const side of [0, 1]) {
  test(`player ${side + 1} can finish either sequence on the last step of the prompt`, () => {
    const back = side ? IN.R : IN.L,
      forward = side ? IN.L : IN.R
    for (const [index, steps] of [
      [0, [IN.D, IN.D, IN.S]],
      [1, [back, forward, IN.C]],
    ] as const) {
      const { m, press, wait, moves } = prompt(side)
      press(steps[0])
      wait(120)
      assert.deepEqual(typedKeys(m), index ? [0, 1] : [1, 0])
      press(steps[1])
      wait(CHOOSE - m.p - 1)
      assert.deepEqual(typedKeys(m), index ? [0, 2] : [2, 0])
      press(steps[2])
      assert.equal(m.finisher, moves[index].id)
      assert.equal(typedKeys(m)[index], 3)
    }
  })
}

test('a wrong direction breaks the command and a fresh suffix works', () => {
  const { m, press, wait } = prompt()
  press(IN.D)
  press(IN.R)
  assert.deepEqual(typedKeys(m), [0, 0])
  press(IN.D)
  assert.deepEqual(typedKeys(m), [1, 0])
  wait(1)
  press(IN.D)
  assert.deepEqual(typedKeys(m), [2, 0])
  press(IN.S)
  assert.equal(m.finisher, 'cuts')
})

test('interrupted commands cannot skip an unrelated press to finish', () => {
  const { m, press } = prompt()
  press(IN.D)
  press(IN.R)
  press(IN.D)
  press(IN.S)
  assert.equal(m.finisher, null)
  assert.deepEqual(typedKeys(m), [0, 0])
})

test('a partial command cannot extend the deadline or block a direct choice', () => {
  for (const key of [0, IN.X, IN.Y]) {
    const { m, press, wait } = prompt()
    press(IN.D)
    wait(CHOOSE - 2)
    press(key)
    assert.equal(m.finisher, key === IN.X ? 'cuts' : key === IN.Y ? 'gears' : null)
    assert.equal(m.phase, key ? 'finisher' : 'ending')
  }
})

test('old tapes retain the 50-step window and allow intervening directions', () => {
  for (const settings of [{}, { guidedFinish: false }]) {
    const { m, press, wait } = prompt(0, settings)
    press(IN.D)
    wait(50)
    assert.deepEqual(typedKeys(m), [1, 0])
    wait(1)
    assert.deepEqual(typedKeys(m), [0, 0])
    press(IN.D)
    press(IN.R)
    press(IN.D)
    press(IN.S)
    assert.equal(m.finisher, 'cuts')
  }
})
