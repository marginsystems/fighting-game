import test from 'node:test'
import assert from 'node:assert/strict'
import type { CinemaMember } from '../src/cinema/scene.ts'
import type { Vec3 } from '../src/math.ts'
import { Animator } from '../src/anim/animator.ts'
import * as SABLE from '../src/anim/sable.ts'
import { Player } from '../src/anim/mocap/player.ts'
import { SCORE } from '../src/anim/mocap/score.ts'
import { silentWorld } from '../dev/audio/silent.ts'
import { createCinema } from '../src/cinema/index.ts'
import { createEvents } from '../src/events.ts'
import { Match } from '../src/sim/match.ts'
import { IN } from '../src/sim/limits.ts'
import { endFinisher, finishersIn, startDaze } from '../src/sim/ending.ts'
import { CINEMA, CINEMA_RECORDED, FINISHERS, finishersOf } from '../src/sim/moves.ts'
import { skeleton } from '../ranger/skeleton.ts'
import { twice } from './flow-round.ts'
import { duel } from './duel.ts'
import { present } from './present.ts'
import { recordedActor } from './recorded-actor.ts'
import { table } from './table.ts'
import { one, type JointSpec } from './take-fixtures.ts'

const ids = (list: { id: string }[]) => list.map((f) => f.id)

function dazed(side = 0, scenes = CINEMA_RECORDED) {
  const pair = side ? ['ranger', 'grok'] : ['grok', 'ranger'],
    m = new Match(pair[0], pair[1], { send() {} }, { scenes })
  m.start(1)
  m.fight()
  m.winner = side
  startDaze(m, side ? 0.6 : -0.6, side ? -0.6 : 0.6)
  return m
}

const LIST: JointSpec[] = [
  ['Hips', -1, [0, 1, 0]],
  ['Spine', 0, [0, 1.1, 0]],
  ['Spine1', 1, [0, 1.2, 0]],
  ['Spine2', 2, [0, 1.3, 0]],
  ['Neck', 3, [0, 1.5, 0]],
  ['Head', 4, [0, 1.6, 0]],
]
for (const [s, z] of [
  ['Left', -1],
  ['Right', 1],
] as const) {
  const n = LIST.length
  LIST.push(
    [s + 'Arm', 3, [0, 1.45, z * 0.18]],
    [s + 'ForeArm', n, [0.1, 1.2, z * 0.2]],
    [s + 'Hand', n + 1, [0.3, 1.3, z * 0.2]],
    [s + 'UpLeg', 0, [0, 0.95, z * 0.1]],
    [s + 'Leg', n + 3, [0.02, 0.52, z * 0.1]],
    [s + 'Foot', n + 4, [0, 0.09, z * 0.1]],
  )
}
function grok(): CinemaMember {
  const bones = LIST.map(([name, up, p]) => ({ name, up, p, q: one })),
    n = 30,
    q = new Float32Array(n * bones.length * 4).map((_, i) => (i % 4 === 3 ? 1 : 0)),
    p = new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
    idle = present([SCORE.grok.idle].flat()[0].take),
    h = recordedActor('mako', new Player(bones, { [idle]: { name: idle, n, q, p } }, SCORE.grok))
  Object.assign(h.body, { xray() {}, face() {} })
  return Object.assign(h, { id: 'grok' })
}
function mage(): CinemaMember {
  const h = silentWorld(['sable']).cast[0],
    anim = new Animator(skeleton, SABLE)
  Object.assign(h, { id: 'ranger', anim, tape: {} })
  Object.assign(h.body, { where: (bone: string): Vec3 => anim.rig.at(bone) })
  return h
}
function stage(side = 0, early = false) {
  const events = createEvents(),
    world = silentWorld(['sable', 'mako'])
  const cast = side ? [mage(), grok()] : [grok(), mage()],
    meet = () => {
      world.cast.splice(0, 2, ...cast)
      world.hasMage = true
    }
  if (!early) meet()
  const cinema = createCinema({ world, events })
  if (early) meet()
  const m = dazed(side)
  cinema.update(0, 0, m)
  return { cast, cinema, events, m }
}

test('every input of Grok against Dawn Mage leads to EVENT HORIZON, and one card is offered', () => {
  assert.deepEqual(ids(finishersOf('grok', 'ranger')), ['horizon', 'horizon'])
  assert.deepEqual(
    finishersOf('grok', 'ranger').map((f) => f.keys),
    FINISHERS.mako.map((f) => f.keys),
  )
  assert.deepEqual(ids(finishersOf('grok', 'ranger', (id) => id === 'horizon')), ['horizon'])
  assert.equal(
    finishersOf('grok', 'ranger', () => false),
    FINISHERS.mako,
  )
  assert.equal(finishersOf('mako', 'ranger'), FINISHERS.mako)
  assert.equal(finishersOf('ranger', 'grok'), FINISHERS.sable)
  for (const side of [0, 1]) {
    const face = side ? -1 : 1,
      back = face > 0 ? IN.L : IN.R,
      fwd = face > 0 ? IN.R : IN.L
    for (const keys of [[IN.X], [IN.Y], [IN.D, 0, IN.D, 0, IN.S], [back, 0, fwd, 0, IN.C]]) {
      const m = dazed(side)
      for (const k of keys) m.step(side ? 0 : k, side ? k : 0)
      assert.equal(m.finisher, 'horizon', `${side} ${keys.join()}`)
      assert.equal(m.tick, keys.length)
      endFinisher(m)
      assert.ok(m.done && m.f[1 - side].dead)
    }
  }
})

test('the plans of the scenes change nothing in the rules while Dawn Mage is in the ring', () => {
  const play = (scenes: typeof CINEMA) => {
    const seen: unknown[] = []
    duel(
      { who: 'grok', seed: 11, level: 5 },
      { who: 'ranger', seed: 23, level: 5 },
      {
        rules: { scenes },
        watch: (m) => seen.push([m.tick, m.stop, ...m.f.flatMap((f) => [f.x, f.y, f.hp, f.meter, f.state])]),
      },
    )
    return seen
  }
  assert.deepEqual(play(CINEMA), play(CINEMA_RECORDED))
})

test('only EVENT HORIZON and the victory after it are open with Dawn Mage, also when she came later', () => {
  for (const early of [false, true]) {
    const { cinema, m } = stage(0, early),
      open = () =>
        ['horizon', 'win_grok', 'furnace', 'breaker', 'enter_grok', 'steelmill'].filter((id) => cinema.has(id))
    assert.deepEqual(open(), ['horizon'])
    assert.deepEqual(ids(finishersIn(m, (id) => cinema.has(id))), ['horizon'])
    m.finisher = 'horizon'
    assert.deepEqual(open(), ['horizon', 'win_grok'])
  }
})

for (const side of [0, 1])
  test(`Dawn Mage is lifted, struck six times, turned and gone, with Grok on side ${side}`, (t) => {
    t.mock.method(console, 'warn', () => {})
    const { cast, cinema, events, m } = stage(side),
      she = cast[1 - side],
      words: string[] = []
    assert.ok(!she.mocap)
    const { anim } = she,
      { rig } = anim,
      way = () => rig.at('chest', [1, 0, 0])[0] - rig.at('chest')[0]
    events.on('cue', (e) => words.push(e.name))
    void cinema.play('horizon', side, m)
    let high = 0,
      before = 0,
      after = 0
    for (let i = 0; i < 1200 && cinema.active; i++) {
      const dt = cinema.pace / 60
      cinema.update(dt, 1 / 60, m)
      cast.forEach((h, n) => {
        const clip = present(cinema.over[n])
        assert.ok(!clip.tape)
        h.face = clip.face ?? 1
        const x = clip.x ?? 0
        h.anim.play({ ...clip, df: dt * 60, x: x * h.face })
      })
      cinema.over.fix?.(cast, [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ])
      for (const p of rig.p) assert.ok(p.every(Number.isFinite))
      const at = cinema.clock
      if (at > 100 && at < 118) high = Math.max(high, rig.at('root')[1] - rig.stand)
      if (at > 164 && at < 172) before = way()
      if (at > 198 && at < 206) after = way()
      if (at >= 0) assert.equal(she.body.group.visible, at < 282, `at ${at}`)
    }
    assert.equal(cast[side].face, side ? -1 : 1)
    assert.equal(she.face, side ? 1 : -1)
    assert.ok(high > 0.4, `lifted ${high}`)
    assert.ok(before > 0.3 && after < -0.3, `turned from ${before} to ${after}`)
    assert.equal(words.filter((w) => w === 'boom').length, 6)
    m.finisher = 'horizon'
    void cinema.play('win_grok', side, m)
    cinema.update(1 / 60, 1 / 60, m)
    assert.equal(she.body.group.visible, false, 'gone in the victory too')
    cinema.stop(0)
    assert.equal(she.body.group.visible, true)
  })

test('the card, both buttons and a skip reach the result, and she is back for the rematch', async (t) => {
  t.mock.method(console, 'warn', () => {})
  for (const how of ['card', 'X', 'Y', 'skip']) {
    const world = silentWorld(['mako', 'sable']),
      errors = t.mock.method(console, 'error')
    world.cast.splice(0, 2, grok(), mage())
    world.hasMage = world.recorded = true
    world.roster = ['grok', 'ranger']
    world.preparePair = () => Promise.resolve(() => true)
    const o = table({ world, roster: ['grok', 'ranger'], cinema: undefined }),
      { g, ui, until, run } = o
    g.start()
    g.begin({ who: ['grok', 'ranger'] })
    g.act('play', { mode: 'versus' })
    g.act('pick', { p1: 'grok', p2: 'ranger' })
    await o.soon()
    assert.equal(g.match.scenes, CINEMA_RECORDED)
    await twice(o)
    until(() => ui.offer, 8)
    assert.deepEqual(ids(present(ui.offer).list), ['horizon'])
    if (how === 'X' || how === 'Y') g.tap(0, how === 'X' ? IN.X : IN.Y)
    else g.act('finisher', { id: 'horizon' })
    run(0.1)
    assert.equal(g.match.finisher, 'horizon', how)
    assert.equal(g.cinema.active, 'horizon')
    if (how === 'skip') g.cinema.skip()
    until(() => g.cinema.active === 'win_grok', 20)
    until(() => ui.open === 'result', 12)
    assert.equal(world.cast[1].body.group.visible, false, 'she stays away on the result screen')
    g.act('rematch')
    await o.soon()
    until(() => g.match.phase === 'fight', 12)
    assert.equal(world.cast[1].body.group.visible, true)
    assert.equal(errors.mock.callCount(), 0)
    g.act('title')
  }
})
