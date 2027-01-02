import { Vector4, Vector2 } from 'three'
import type { BoneTransform } from '../src/anim/bones.ts'
import type { TakeState } from '../src/anim/mocap/choose.ts'
import type { Score, Takes } from '../src/anim/mocap/types.ts'
import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { table } from './table.ts'
import { IN } from '../src/sim/limits.ts'
import { Fighter } from '../src/sim/fighter.ts'
import { createEvents } from '../src/events.ts'
import { createPace } from '../src/game/pace.ts'
import { Feel } from '../src/view/feel.ts'
import { choose } from '../src/anim/mocap/choose.ts'
import { Player } from '../src/anim/mocap/player.ts'
import { SCORE } from '../src/anim/mocap/score.ts'

for (const who of ['sable', 'mako'])
  test(who + ' can chase with a one-step Up tap during launcher hit stop', async () => {
    for (const response of ['tap', 'cancel', 'block', 'none']) {
      const { g, enter, until, audio } = table()
      audio.setMuted(true)
      await enter('training', who)
      until(() => g.match.phase === 'fight', 3)
      const m = g.match,
        [a, b] = m.f
      if (response === 'block') g.act('train', { name: 'guard', value: 'always' })
      a.x = a.prevX = -0.4
      b.x = b.prevX = 0.4
      g.tap(0, IN.D | IN.C)
      until(() => m.stop > 0, 1)
      assert.equal(b.state, response === 'block' ? 'guard' : 'float')
      if (response !== 'none') g.tap(0, IN.U)
      g.tick(1 / 60)
      if (response === 'cancel') g.tap(0, IN.D)
      until(() => !m.stop, 1)
      g.tick(1 / 60)
      assert.equal(a.state, response === 'tap' ? 'squat' : 'attack', response)
      if (response === 'tap') {
        until(() => a.state === 'jump', 0.3)
        assert.ok(a.vy > 0 && a.vx > 0 && !(a.input & IN.U))
      }
    }
  })

test('a heavy counter returns control to normal speed in under half a second after hit stop', () => {
  for (const hz of [30, 60, 120]) {
    const pace = createPace()
    pace.bend('counter')
    assert.ok(pace.k < 0.5)
    for (let i = 0; i < hz / 2; i++) pace.update(1 / hz)
    assert.equal(pace.k, 1)
  }
})

function actor(state: Fighter['state']) {
  const score: Score = {},
    takes: Takes = {}
  for (const id of ['idle', 'A', 'guard', 'guardLow', 'hitHigh', 'float']) {
    const move = SCORE.sable[id]
    score[id] = move
    for (const { take } of [move].flat()) {
      const n = 120
      takes[take] = {
        name: take,
        n,
        p: Float32Array.from({ length: n * 3 }, (_, i) => Number(i % 3 === 1)),
        q: Float32Array.from({ length: n * 4 }, (_, i) => Number(i % 4 === 3)),
      }
    }
  }
  const anim = new Player([{ name: 'Hips', up: -1, p: [0, 1, 0], q: [0, 0, 0, 1] }], takes, score)
  const h: TakeState = { anim, clock: 0, cycle: 0 }
  const f = new Fighter('sable', 0)
  Object.assign(f, {
    state,
    count: 0,
    pf: 1,
    f: 1,
    face: 1,
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vy: 1,
    vy0: 1,
    level: 'high',
  })
  return { f, h, pose: (freeze: number) => choose(h, f, 1, freeze ? 0 : 1, undefined, freeze) }
}

test('both guard heights start on the first frozen frame, settle at equal times and never rewind', () => {
  for (const low of [true, false])
    for (const hz of [30, 60, 120]) {
      const { pose, f, h } = actor('guard')
      f.crouched = low
      let last = 0,
        first
      for (let i = 0; i < hz / 10; i++) {
        const p = pose(1 / hz)
        first ??= p.t
        assert.equal(p.name, low ? 'guardLow' : 'guard')
        assert.ok(p.t > last && p.contact && present(p.reactionStep) > 0)
        last = p.t
      }
      assert.ok(Math.abs(last - 5 * (1 - Math.exp(-3))) < 1e-6)
      for (let i = 0; i < 16; i++) {
        const p = pose(0)
        assert.ok(p.t >= last)
        last = p.t
        f.f++
      }
      assert.equal(last, 15)
      f.count++
      f.f = 1
      assert.equal(pose(1 / hz).t, first)
      assert.equal(h.clock, 16)
    }
})

test('the first freeze frame drives both hurt reactions and a parried limb stays on its mark before recovery', () => {
  for (const state of ['hit', 'float'] as const) {
    const { pose, h } = actor(state)
    const p = pose(1 / 60)
    assert.ok(p.contact && present(h.give) > 0 && present(p.reactionStep) > 0)
  }
  const { pose, f } = actor('attack')
  Object.assign(f, { move: 'A', seen: 5, f: 9, stall: 16 })
  assert.equal(pose(1 / 60).t, 5)
  let prev = 5
  for (let i = 0; i < 13; i++) {
    const p = pose(1 / 60)
    assert.ok(p.t >= prev && p.t <= 8)
    prev = p.t
  }
  assert.equal(prev, 8)
  f.stall = 0
  assert.equal(pose(1 / 60).reactionStep, undefined)
})

test('recorded hands compress on block and sweep on parry, without kicking a distant projectile owner', () => {
  const bones: BoneTransform[] = ['Hips', 'LeftForeArm', 'LeftHand', 'RightForeArm', 'RightHand'].map((name, i) => ({
    name,
    up: [-1, 0, 1, 0, 3][i],
    p: [0, 1 + (i ? (i % 2 ? 0.25 : 0.55) : 0), 0],
    q: [0, 0, 0, 1],
  }))
  const n = 3,
    q = Float32Array.from({ length: n * bones.length * 4 }, (_, i) => +(i % 4 === 3))
  const cast = [1, -1].map((face) => ({
    face,
    anim: new Player(
      bones,
      { idle: { name: 'idle', n, p: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), q } },
      { idle: { take: 'idle' } },
    ),
  }))
  const events = createEvents()
  new Feel({ cast, post: { u: { uBlow: { value: new Vector4() }, uBlowAt: { value: new Vector2() } } } }).listen(events)
  for (const name of ['block', 'parry'] as const) {
    const a = cast[0].anim,
      b = cast[1].anim
    b.cut()
    b.play({ name: 'idle', key: 'idle', t: 0 })
    events.send(name, { side: 1, by: 0, kind: 'heavy', dir: 1, move: 'shot', x: 0, y: 1 })
    b.play({ name: 'idle', key: 'guard', t: 1, contact: true, df: 1 })
    assert.equal(b.age, 1)
    assert.ok(name === 'block' ? b.push.lead[1] < 0 : b.push.lead[2] > 0)
    assert.ok(b.P[2].some((v, i) => Math.abs(v - bones[2].p[i]) > 0.005))
    assert.ok(
      Object.values(a.fast)
        .flat()
        .every((v) => v === 0),
    )
  }
})
