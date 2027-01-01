import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim/match.ts'
import { beginMove } from '../src/sim/attack.ts'
import { draws } from '../src/sim/lesson.ts'
import { choose, type TakeState } from '../src/anim/mocap/choose.ts'
import { Player } from '../src/anim/mocap/player.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { LEAVING, lastBlow } from '../src/anim/mocap/carry.ts'
import { body, bones, cue, danced, fixture, joint, take } from './take-fixtures.ts'
import { present } from './present.ts'

const close = (a: number | undefined, b: number) => assert.ok(Math.abs(present(a) - b) < 1e-6, `${a} differs from ${b}`)

function ring() {
  const m = new Match('grok', 'mako', { send() {} }, { finishers: false })
  m.start(1)
  m.fight()
  const [g, o] = m.f
  g.x = g.prevX = -0.5
  o.x = o.prevX = 0.5
  g.meter = 3
  const score = SCORE.mako,
    takes = Object.fromEntries(
      [score.idle, score.hitHigh, score.hitHigh2, score.float, score.floatTrip]
        .flat()
        .map((c) => [cue(c).take, take(60)]),
    ),
    h: TakeState = { anim: new Player(bones, takes, score), clock: 0, cycle: 0 }
  return { m, g, o, h }
}

test('a walk of its own starts where its feet stand and turns back on the same foot', () => {
  const anim = new Player(
      bones,
      { idle: take(40), fore: take(33), back: take(33) },
      {
        idle: { take: 'idle' },
        walkF: { take: 'fore', gait: [0.7, 0] },
        walkB: { take: 'back', gait: [0.6, 0] },
      },
    ),
    h: TakeState = { anim, clock: 0, cycle: 0 },
    f = fixture({ x: 0, prevX: 0, face: 1, count: 0, state: 'idle' })
  anim.clips.walkF.way.long = 0.8
  anim.clips.walkB.way.long = -0.8
  const step = (dir: number, far: number) => {
    if (dir !== f.walkDir) f.count++
    f.state = dir ? 'walk' : 'idle'
    f.walkDir = dir
    f.prevX = f.x
    f.x += dir * far
    return choose(h, f, 1, 1, f)
  }
  step(0, 0)
  const first = step(1, 0.08)
  close(first.pic, 0.8 * 32)
  assert.ok(first.steps)
  close(step(-1, 0).pic, 0.2 * 32)
  close(step(1, 0).pic, 0.8 * 32)
  assert.ok(step(0, 0).steps)
  close(step(-1, 0).pic, 0.6 * 32)
})

test('only Grok walks with a gait of his own and jumps with his guard up', () => {
  for (const [who, score] of Object.entries(SCORE)) {
    assert.equal(!!cue(score.walkF).gait, who === 'grok', who)
    assert.equal(!!cue(score.walkB).gait, who === 'grok', who)
  }
  for (const name of ['squat', 'jumpN', 'jumpF', 'jumpB', 'land', 'landHard', 'reach'])
    assert.notEqual(cue(SCORE.grok[name]).take, cue(SCORE.mako[name]).take, name)
})

test('a foot that has to travel into the next pose is lifted on the way', () => {
  const peak = (steps: boolean) => {
    const M = new Player(
        body,
        { a: danced(20, 0.95), b: danced(20, 0.95, () => 0.3) },
        { idle: { take: 'a' }, b: { take: 'b' } },
      ),
      foot = joint(M, 'LeftFoot')
    M.play({ name: 'idle', t: 0, key: 'a', blend: 0, df: 1 })
    M.play({ name: 'idle', t: 0, key: 'a', blend: 0, df: 1 })
    let top = -Infinity
    for (let i = 0; i < 16; i++) {
      M.play({ name: 'b', t: i, key: 'b', blend: 10, df: 1, steps })
      top = Math.max(top, M.P[foot][1])
    }
    return [top, M.P[foot][1]]
  }
  const [plain, rest] = peak(false),
    [lifted, after] = peak(true)
  assert.ok(lifted > plain + 0.03, `${lifted} over ${plain}`)
  close(after, rest)
})

test('the last blow of the super holds the foe upright while the fight stands still', (t) => {
  t.mock.method(console, 'warn', () => {})
  const { m, g, o, h } = ring()
  beginMove(m, g, 'T5')
  assert.ok(!lastBlow(o, g))
  beginMove(m, g, 'T6')
  assert.ok(lastBlow(o, g) && !lastBlow(g, o))
  for (let i = 0; i < 40 && !g.landed; i++) m.step(0, 0)
  assert.equal(o.state, 'float')
  const held = choose(h, o, 1, 0, g, 1 / 60)
  assert.match(held.name, /^hitHigh2/)
  assert.equal(held.how, 'floor')
  const gone = choose(h, o, 1, 1, g, 0)
  assert.match(gone.name, /^float/)
  assert.equal(gone.blend, LEAVING)
  assert.match(choose(h, o, 1, 0, g, 1 / 60).name, /^float/, 'a later stop does not stand them up again')
})

test('a foe drawn down by the super gets up before the first blow', (t) => {
  t.mock.method(console, 'warn', () => {})
  const { m, g, o, h } = ring()
  beginMove(m, g, 'dC')
  for (let i = 0; i < 30 && !g.landed; i++) m.step(0, 0)
  for (let i = 0; i < 20; i++) m.step(0, 0)
  assert.match(choose(h, o, 1, 1, g).name, /^float/)
  beginMove(m, g, 'T')
  for (let i = 0; i < 80 && g.f < 6; i++) m.step(0, 0)
  assert.ok(draws(g, o))
  assert.match(choose(h, o, 1, 0, g, 1 / 60).name, /^float/, 'not while the super is announced')
  const up = choose(h, o, 1, 1, g)
  assert.match(up.name, /^hitHigh:/)
  assert.ok(present(up.y) < o.y)
  o.x = g.x + 4
  assert.ok(!draws(g, o))
})
