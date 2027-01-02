import test from 'node:test'
import assert from 'node:assert/strict'
import { choose, type TakeState } from '../src/anim/mocap/choose.ts'
import { Player } from '../src/anim/mocap/player.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { calmed, replants } from '../src/anim/mocap/steady.ts'
import { crownSize } from '../src/cinema/recorded_crown.ts'
import { TakeTrack } from '../src/cinema/takes.ts'
import { createStageSound } from '../src/audio/conductor.ts'
import { CINEMA_RECORDED } from '../src/sim/moves.ts'
import { body, cue, danced, fixture, joint } from './take-fixtures.ts'
import { desk, fighting, impact } from './sound.ts'
import { present } from './present.ts'

test('only Grok moves with the steadier body', () => {
  for (const [who, score] of Object.entries(SCORE)) assert.equal(!!cue(score.idle).steady, who === 'grok', who)
  assert.deepEqual(calmed([1, 0.5, 1, 0], 0.5), [0.5, 0.25, 0.5, 0])
  assert.deepEqual(calmed([1, 0.5, 1, 0], undefined), [1, 0.5, 1, 0])
  assert.equal(calmed(null, 0.5), null)
})

test('a steady fighter steps back into the stance after guarding', () => {
  assert.ok(replants('idle', 'attack') && replants('crouch', 'guard'))
  assert.ok(!replants('idle', 'float') && !replants('A3', 'idle'))
  const anim = new Player(body, { a: danced(20, 0.95) }, { idle: { take: 'a', loop: true, steady: 0.5 } }),
    h: TakeState = { anim, clock: 0, cycle: 0 },
    f = fixture({ x: 0, prevX: 0, face: 1, count: 1, state: 'guard' })
  choose(h, f, 1, 1, f)
  f.state = 'idle'
  f.count++
  const out = choose(h, f, 1, 1, f)
  assert.ok(out.steps)
  assert.deepEqual(out.free, [0.4, 0.5, 0.5, 0.5])
})

test('a planted foot stays where it is while the body is carried, then steps after it', () => {
  const M = new Player(body, { a: danced(20, 0.95, () => 0.4) }, { idle: { take: 'a', loop: true, steady: 0.5 } }),
    tread = present(M.tread),
    foot = joint(M, 'LeftFoot')
  let x = 0
  const go = (dx: number, state = 'attack') => {
    x += dx
    M.play({ name: 'idle', t: 0, key: 'idle', blend: 0, df: 1 })
    tread.follow(M, x, 1, 1, state)
    return [x + M.P[foot][0], M.P[foot][1]]
  }
  const [start, low] = go(0)
  for (let i = 0; i < 5; i++) go(0.01)
  assert.ok(Math.abs(go(0)[0] - start) < 0.005, 'held')
  let top = low
  for (let i = 0; i < 60; i++) top = Math.max(top, go(0)[1])
  assert.ok(top > low + 0.01, 'lifted')
  assert.ok(Math.abs(go(0)[0] - (start + x)) < 0.01, 'caught up')
  for (let i = 0; i < 10; i++) go(0.03, 'walk')
  assert.ok(Math.abs(go(0, 'walk')[0] - (start + x)) < 0.01, 'walking is left alone')
  go(3)
  assert.ok(Math.abs(go(0)[0] - (start + x)) < 0.01, 'a jump across the floor resets it')
  assert.equal(new Player(body, { a: danced(20, 0.85) }, { idle: { take: 'a' } }).tread, null)
})

test('in a kick the kicking leg is free and the other one does not hop', () => {
  const M = new Player(
      body,
      { a: danced(20, 0.95, () => 0.4) },
      { idle: { take: 'a', loop: true, steady: 0.5 }, C: { take: 'a', strikes: ['RightFoot'] } },
    ),
    tread = present(M.tread)
  for (let i = 0; i < 20; i++) {
    M.play({ name: 'C', t: i, key: 'C1', blend: 0, df: 1 })
    tread.follow(M, i * 0.02, 1, 1, 'attack')
    assert.equal(tread.feet[1].off, 0)
    assert.equal(tread.feet[0].up, 0)
  }
  assert.ok(tread.feet[0].off < -0.05 && tread.feet[0].off > -0.18)
})

test('a planted scene keeps the body on its spot', () => {
  const M = new Player(body, { a: danced(20, 0.95, () => 0.4) }, { idle: { take: 'a', loop: true, steady: 0.5 } }),
    tread = present(M.tread)
  M.tracks.scene = new TakeTrack(M, [[0, { take: 'a' }]], null, true)
  M.play({ name: 'scene', t: 0, key: 'scene1', blend: 0, df: 1 })
  assert.ok(tread.anchored)
  M.play({ name: 'idle', t: 0, key: 'idle', blend: 8, df: 1 })
  assert.ok(!tread.anchored && M.settle)
})

test('Grok sounds like a machine and nobody calls him Mako', () => {
  const M = desk(),
    show = createStageSound(M),
    m = fighting('grok')
  show.update(m, 1)
  M.played.length = 0
  show.hear('hit', impact({ kind: 'heavy', level: 'mid' }), 2)
  for (const n of ['hull_big', 'steel', 'sparks']) assert.ok(M.played.includes(n), M.played.join())
  show.hear('win', { side: 1, perfect: false }, 10)
  assert.ok(!M.played.some((n) => n.startsWith('mako_') || n === 'call_makowins'), M.played.join())
  assert.ok(M.played.includes('crane'))
})

test('scenes against Grok tear steel and spill no blood', () => {
  const heard = (foe: string) => {
    const M = desk(),
      show = createStageSound(M),
      m = fighting(foe)
    m.scenes = CINEMA_RECORDED
    show.update(m, 1)
    show.hear('finisher', { id: 'gears', name: 'gears', side: 0 }, 2)
    M.played.length = 0
    show.hear('cue', { name: 'whip', x: 0 }, 3)
    show.hear('cue', { name: 'gore', x: 0 }, 4)
    show.scene.update(m, 8)
    return M.played
  }
  const flesh = heard('mako'),
    steel = heard('grok')
  assert.ok(flesh.includes('gore') && flesh.includes('splash') && flesh.includes('rubber_big'), flesh.join())
  assert.ok(!steel.some((n) => n === 'gore' || n === 'splash' || n === 'rubber_big'), steel.join())
  assert.ok(steel.includes('hull_big') && steel.includes('debris'), steel.join())
})

test('the small black hole of the victory opens over the hand and is gone when the fist closes', () => {
  assert.equal(crownSize(10), 0)
  assert.ok(crownSize(60) > 0.05 && crownSize(90) > crownSize(60))
  assert.ok(crownSize(98) < crownSize(90))
  assert.equal(crownSize(100), 0)
})
