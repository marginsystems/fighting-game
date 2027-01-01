import { present } from './present.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cheers } from '../src/anim/mocap/choose.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { JUMPS } from '../ranger/jumps.ts'

type Round = Parameters<typeof cheers>[0]
const round = (o: Partial<Round> = {}): Round => ({
  done: false,
  phase: 'ending',
  winner: 0,
  match: false,
  late: false,
  p: 60,
  f: [
    { state: 'idle', f: 40 },
    { state: 'down', f: 30 },
  ],
  ...o,
})

test('only the winner of the round cheers, and only over somebody who lies there', () => {
  assert.equal(cheers(round(), 0), true)
  assert.equal(cheers(round(), 1), false)
  assert.equal(cheers(round({ winner: -1 }), 0), false, 'nobody won')
  assert.equal(cheers(round({ phase: 'fight' }), 0), false)
  assert.equal(
    cheers(
      round({
        f: [
          { state: 'idle', f: 40 },
          { state: 'float', f: 30 },
        ],
      }),
      0,
    ),
    false,
    'the beaten one still falls',
  )
  assert.equal(
    cheers(
      round({
        late: true,
        f: [
          { state: 'idle', f: 40 },
          { state: 'idle', f: 30 },
        ],
      }),
      0,
    ),
    true,
    'the time was over and both stand',
  )
})
test('the cheer waits for the replay and leaves the end of the match to its scene', () => {
  assert.equal(cheers(round(), 0, { due: true }), false)
  assert.equal(cheers(round(), 0, { due: false }), true)
  assert.equal(cheers(round({ match: true }), 0), false)
  const last = { match: true, done: true, p: 110 }
  assert.equal(cheers(round(last), 0, null, false), true, 'a pair without scenes')
  assert.equal(cheers(round({ ...last, p: 90 }), 0, null, false), false, 'the camera is not there yet')
})
test('every fighter has a gesture that fits between the replay and the walk back', () => {
  for (const [who, s] of Object.entries(SCORE)) {
    assert.ok(s.won && !Array.isArray(s.won) && s.won.stay, who)
    const k = s.won.keys
    assert.ok(k, who)
    assert.ok(present(k.at(-1))[0] >= 60 && present(k.at(-1))[0] <= 110, who)
    assert.ok(s.won.stay[0] < s.won.stay[1] && s.won.stay[1] <= present(k.at(-1))[0], who)
    k.slice(1).forEach((x, i) => assert.ok(x[0] > k[i][0] && x[1] > k[i][1], who))
  }
  assert.ok(JUMPS.won && JUMPS.champion)
})
test('every fighter has a move for the camera before the match, no longer than the camera stays', () => {
  for (const [who, s] of Object.entries(SCORE)) {
    assert.ok(s.enter && !Array.isArray(s.enter), who)
    const k = s.enter.keys
    assert.ok(k, who)
    assert.equal(k[0][0], 0)
    assert.ok(present(k.at(-1))[0] <= 76, who)
    k.slice(1).forEach((x, i) => assert.ok(x[0] > k[i][0] && x[1] > k[i][1], who))
  }
  assert.ok(JUMPS.enter)
})
