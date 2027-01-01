import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim/match.ts'
import { beginMove } from '../src/sim/attack.ts'
import { bowOf, carryOn, caught, chained, slipped } from '../src/anim/mocap/carry.ts'
import { Balls, press } from '../src/anim/mocap/apart.ts'
import { Aim } from '../src/anim/mocap/aim.ts'
import { Player } from '../src/anim/mocap/player.ts'
import { choose, type TakeState } from '../src/anim/mocap/choose.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { bones, take, cue } from './take-fixtures.ts'

function ring() {
  const m = new Match('grok', 'mako', { send() {} }, { finishers: false })
  m.start(1)
  m.fight()
  const [g, o] = m.f
  g.x = g.prevX = -0.5
  o.x = o.prevX = 0.5
  return { m, g, o }
}

test('a swing Grok caught drifts on a little and never jumps back', () => {
  const { m, g, o } = ring()
  beginMove(m, g, 'bS')
  for (let i = 0; i < 3; i++) m.step(0, 0)
  beginMove(m, o, 'A')
  for (let i = 0; i < 30 && !o.stall; i++) m.step(0, 0)
  assert.ok(caught(o, g))
  assert.ok(!caught(o, o))
  const h: TakeState = { anim: { clips: {}, score: {}, takes: {} }, clock: 0, cycle: 0 }
  let t = 9
  for (let i = 0; i < 40; i++) {
    const next = carryOn(h, o, 9, 9, 1)
    assert.ok(next >= t && next - t < 0.5)
    t = next
  }
  assert.ok(t > 10 && t < 13, String(t))
})

test('whoever takes the blows of the super stays upright', (t) => {
  t.mock.method(console, 'warn', () => {})
  const { m, g, o } = ring(),
    score = SCORE.mako,
    takes = Object.fromEntries(
      [score.idle, score.hitHigh, score.hitMid, score.hitCrouch].flat().map((c) => [cue(c).take, take(60)]),
    ),
    h: TakeState = { anim: new Player(bones, takes, score), clock: 0, cycle: 0 }
  o.go('hit')
  Object.assign(o, { level: 'mid', heavy: 0, crouched: true, stunAll: 40 })
  assert.match(choose(h, o, 1, 1, g).name, /^hitCrouch/)
  beginMove(m, g, 'T5')
  o.count++
  assert.ok(chained(o, g))
  assert.match(choose(h, o, 1, 1, g).name, /^hitHigh/)
  beginMove(m, g, 'T6')
  assert.ok(chained(o, g), 'the last blow finds the same stance')
  assert.ok(bowOf(g, 0.38) <= 0.1)
  beginMove(m, g, 'C')
  assert.ok(!chained(o, g))
  assert.equal(bowOf(g, 0.38), 0.38)
})

test('a drive is aimed at the place where the rules stop it', () => {
  const { m, g, o } = ring(),
    aim = new Aim([])
  o.x = 1.2
  beginMove(m, g, 'T')
  const path = aim.path(g, o),
    end = path[path.length - 1][0]
  assert.ok(o.x - end < 1.1 && o.x - end > 0.85, String(o.x - end))
})

test('the limb of a caught blow passes beside him, the trunk does not', () => {
  const names = ['Hips', 'Spine1', 'Neck', 'RightArm', 'RightForeArm', 'RightHand'],
    index = new Map(names.map((n, i) => [n, i])),
    make = (reach: number) =>
      new Balls({
        index,
        P: [
          [0, 1, 0],
          [0, 1.15, 0],
          [0, 1.5, 0],
          [0, 1.4, 0],
          [reach / 2, 1.3, 0],
          [reach, 1.3, 0],
        ],
      }),
    a = make(0.1).put(0, 1),
    b = make(0.7).put(0.7, -1)
  assert.ok(press(a, b, 1) > 0)
  b.slipped = slipped(['RightHand', 'RightForeArm'])
  assert.equal(press(a, b, 1), 0)
  assert.ok(press(a, b.put(0.2, -1), 1) > 0)
})
