import test from 'node:test'
import assert from 'node:assert/strict'
import { silentWorld, silentUI, silentInput } from '../dev/audio/silent.ts'
import type { SceneList, SceneSpec } from '../src/cinema/scene.ts'
import type { RunningScene, ScenePlans } from '../src/sim/types.ts'
import { present } from './present.ts'
import { createEvents } from '../src/events.ts'
import { fitsCast } from '../src/cinema/runner.ts'
import { createCinema } from '../src/cinema/index.ts'
import { Match } from '../src/sim/match.ts'
import { createGame } from '../src/game/game.ts'
const throwing = (): RunningScene => ({
  id: 'throwSable',
  t: 0,
  len: 74,
  by: 0,
  dmg: 0,
  x: 0,
  face: 1,
  gap: 1.2,
  k: 0,
  scale: 1,
})
const scene = (len: number) => (): SceneSpec => ({
  len,
  a: [
    [0, {}],
    [20, { root: [0.1, 0, 0] }],
  ],
  b: [
    [0, {}],
    [20, { root: [-0.1, 0, 0] }],
  ],
  shots: [[0, () => ({ eye: [0, 1, 4], at: [0.6, 1, 0], fov: 35, roll: 0 })]],
})
function stand(list: SceneList, table?: ScenePlans) {
  const events = createEvents(),
    world = silentWorld(['sable', 'mako'])
  const m = new Match('sable', 'mako', events),
    cinema = createCinema({ world, events, list, table, flashes: {} })
  m.start(1)
  m.fight()
  cinema.update(1 / 60, 1 / 60, m, 1)
  return { events, m, cinema, world }
}

test('a scene needs compatible performers on both sides', () => {
  const free = { mocap: false },
    recorded = { mocap: true }
  assert.ok(fitsCast([free, free]))
  assert.ok(fitsCast([recorded, recorded]))
  for (const pair of [
    [free, recorded],
    [recorded, free],
  ]) {
    assert.equal(fitsCast(pair), false)
  }
})

test('a missing loser track cannot replay the preceding scene on knockdown', async () => {
  const next = scene(74)()
  delete next.b
  const { events, m, cinema, world } = stand(
    { previous: scene(20), throwSable: () => next },
    { throwSable: { len: 74, hits: [], end: { own: 0, gap: 1.2, lie: true } } },
  )
  const previous = cinema.play('previous', 0, m)
  const loser = world.cast[1]
  assert.ok(!loser.mocap && !loser.tape)
  assert.ok(loser.anim.overrides.scene)
  cinema.stop()
  await previous
  m.cinema = throwing()
  events.send('cinema', { id: 'throwSable', side: 0, x: 0, face: 1, len: 74 })
  assert.equal(loser.anim.overrides.scene, undefined)
  m.cinema.t = 74
  cinema.update(1 / 60, 1 / 60, m, 1)
  m.cinema = null
  m.f[1].go('down', { kick: true })
  cinema.update(1 / 60, 1 / 60, m, 1)
  assert.equal(cinema.active, null)
  assert.notEqual(cinema.over[1]?.name, 'scene')
})

test('a name nobody knows plays nothing and leaves the running scene alone', async () => {
  const { m, cinema } = stand({ short: scene(30) })
  let over = false
  const finished = cinema.play('short', 0, m).then(() => {
    over = true
  })
  cinema.update(1 / 60, 1 / 60, m, 1)
  assert.equal(cinema.active, 'short')
  await cinema.play('nobody', 0, m)
  assert.equal(cinema.active, 'short')
  assert.equal(over, false)
  for (let i = 0; i < 40; i++) cinema.update(1 / 60, 1 / 60, m, 1)
  await finished
  assert.ok(over)
  assert.equal(cinema.active, null)
  assert.equal(cinema.own, false)
})

test('a throw torn loose ends its scene at once, also before its first picture', () => {
  for (const pictures of [0, 1, 6]) {
    const { events, m, cinema } = stand({ throwSable: scene(74) })
    m.cinema = throwing()
    events.send('cinema', { id: 'throwSable', side: 0, x: 0, face: 1, len: 74 })
    assert.equal(cinema.active, 'throwSable')
    for (let i = 0; i < pictures; i++) {
      m.cinema.t++
      cinema.update(1 / 60, 1 / 60, m, 1)
    }
    events.send('cinemaEnd', { id: 'throwSable', side: 0, tech: true })
    m.cinema = null
    assert.equal(cinema.active, null)
    assert.equal(cinema.now(), null)
    for (let i = 0; i < 4; i++) cinema.update(1 / 60, 1 / 60, m, 1)
    assert.deepEqual(cinema.over, [])
    assert.equal(cinema.pace, 1)
  }
})

test('a scene of the rules is over when the rules say so, even when they stopped in the same step', () => {
  const { events, m, cinema } = stand({ throwSable: scene(74) })
  m.cinema = throwing()
  events.send('cinema', { id: 'throwSable', side: 0, x: 0, face: 1, len: 74 })
  m.cinema = null
  cinema.update(1 / 60, 1 / 60, m, 0)
  assert.equal(cinema.active, null)
})

test('who a scene leaves on the floor lies there as it laid them down, from the very picture it ends in until they get up', () => {
  const { events, m, cinema } = stand(
      { throwSable: scene(74) },
      { throwSable: { len: 74, hits: [], end: { own: 0, gap: 1.2, lie: true } } },
    ),
    o = m.f[1]
  m.cinema = throwing()
  events.send('cinema', { id: 'throwSable', side: 0, x: 0, face: 1, len: 74 })
  for (let i = 0; i < 74; i++) {
    m.cinema.t++
    cinema.update(1 / 60, 1 / 60, m, 1)
  }
  const last = present(cinema.over[1])
  assert.ok(!last.tape)
  assert.equal(last.name, 'scene')
  assert.ok(last.t > 72)
  m.cinema = null
  o.go('down', { kick: true })
  m.f[0].go('land')
  for (let i = 0; i < 20; i++) {
    cinema.update(1 / 60, 1 / 60, m, 1)
    const q = cinema.over[1]
    assert.equal(q?.name, 'scene', `picture ${i}`)
    assert.equal(q.key, last.key)
    assert.ok(q.t >= last.t)
    if (!i) {
      assert.equal(cinema.active, null)
      const first = present(cinema.over[0])
      assert.ok(!first.tape)
      assert.equal(first.blend, 8, 'the other one melts out of the scene')
    }
    o.pf = o.f
    o.f++
  }
  o.go('rise')
  cinema.update(1 / 60, 1 / 60, m, 1)
  assert.equal(cinema.over[1], undefined)
})

function play(list: SceneList) {
  const events = createEvents(),
    world = silentWorld(['sable', 'mako']),
    cinema = createCinema({ world, events, list, flashes: {} })
  const game = createGame({
    world,
    ui: { ...silentUI(), open: 'title' },
    audio: {},
    events,
    input: silentInput(),
    cinema,
  })
  game.start()
  game.match.fight()
  return { events, game, m: game.match, cinema }
}

test('a scene with its own clock does not wait for the stop of a blow, and the rules wait for the scene', async () => {
  const { game, m, cinema } = play({ short: scene(30) })
  game.tick(1 / 60)
  m.stop = 34
  const time = m.time
  let over = false
  const finished = cinema.play('short', 0, m).then(() => {
    over = true
  })
  let n = 0
  for (; n < 200 && cinema.own; n++) game.tick(1 / 60)
  await finished
  assert.ok(over, 'the scene ends')
  assert.ok(n >= 29 && n <= 32, `after ${n} pictures`)
  assert.equal(m.time, time)
  let steps = 0
  while (m.stop > 0 && steps < 60) {
    game.tick(1 / 60)
    steps++
  }
  assert.ok(steps >= 30 && steps <= 36, `the stop of 34 steps ends after ${steps}`)
  for (let i = 0; i < 24; i++) game.tick(1 / 60)
  assert.ok(m.time < time, 'the fight goes on')
})

test('a finisher plays its scene and then ends the match', async () => {
  const { events, game, m, cinema } = play({ cuts: scene(40) })
  game.tick(1 / 60)
  m.winner = 0
  m.phase = 'finisher'
  m.p = 0
  events.send('finisher', { id: 'cuts', side: 0, name: '' })
  assert.equal(cinema.active, 'cuts')
  for (let i = 0; i < 38; i++) game.tick(1 / 60)
  assert.equal(m.phase, 'finisher')
  for (let i = 0; i < 6; i++) {
    game.tick(1 / 60)
    await Promise.resolve()
  }
  assert.equal(m.phase, 'ending')
  assert.ok(m.done)
})
