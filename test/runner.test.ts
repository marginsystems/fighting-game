// @ts-nocheck
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createEvents } from '../src/events.ts'
import { createCinema } from '../src/cinema/index.ts'
import { Director } from '../src/view/camera.ts'
import { Animator } from '../src/anim/animator.ts'
import { Match } from '../src/sim/match.ts'
import { createGame } from '../src/game/game.ts'
import * as MAKO from '../src/anim/mako.ts'
import * as SABLE from '../src/anim/sable.ts'
import * as SK from '../src/fighter/sable/skeleton.ts'
import * as MK from '../src/fighter/mako/skeleton.ts'

const art = (m) => Object.values(m).find((x) => x?.bones && x?.index),
  any = () => new Proxy(() => {}, { get: (_, k) => (k === 'then' ? undefined : any()), apply: () => undefined })
const scene = (len) => () => ({
  len,
  a: [
    [0, {}],
    [20, { root: [0.1, 0, 0] }],
  ],
  b: [
    [0, {}],
    [20, { root: [-0.1, 0, 0] }],
  ],
  shots: [[0, () => ({ eye: [0, 1, 4], at: [0.6, 1, 0] })]],
})
function stand(list, table) {
  const events = createEvents(),
    make = (who, a, c) => ({
      who,
      anim: new Animator(art(a), c),
      clock: 0,
      cycle: 0,
      face: 0,
      body: { group: new THREE.Group(), where: () => [0, 1, 0] },
    }),
    cast = [make('sable', SK, SABLE), make('mako', MK, MAKO)],
    world = { cast, director: new Director(), scene: new THREE.Scene(), stage: any(), fx: any(), post: null }
  const m = new Match('sable', 'mako', events),
    cinema = createCinema({ world, events, list, table, flashes: {} })
  m.start(1)
  m.fight()
  cinema.update(1 / 60, 1 / 60, m, 1)
  return { events, m, cinema }
}

test('a name nobody knows plays nothing and leaves the running scene alone', async () => {
  const { m, cinema } = stand({ short: scene(30) })
  let over = false
  cinema.play('short', 0, m).then(() => {
    over = true
  })
  cinema.update(1 / 60, 1 / 60, m, 1)
  assert.equal(cinema.active, 'short')
  await cinema.play('nobody', 0, m)
  assert.equal(cinema.active, 'short')
  assert.equal(over, false)
  for (let i = 0; i < 40; i++) cinema.update(1 / 60, 1 / 60, m, 1)
  await null
  assert.ok(over)
  assert.equal(cinema.active, null)
  assert.equal(cinema.own, false)
})

test('a throw torn loose ends its scene at once, also before its first picture', () => {
  for (const pictures of [0, 1, 6]) {
    const { events, m, cinema } = stand({ throwSable: scene(74) })
    m.cinema = { id: 'throwSable', t: 0 }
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
  m.cinema = { id: 'throwSable', t: 0 }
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
  m.cinema = { id: 'throwSable', t: 0 }
  events.send('cinema', { id: 'throwSable', side: 0, x: 0, face: 1, len: 74 })
  for (let i = 0; i < 74; i++) {
    m.cinema.t++
    cinema.update(1 / 60, 1 / 60, m, 1)
  }
  const last = cinema.over[1]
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
      assert.equal(cinema.over[0].blend, 8, 'the other one melts out of the scene')
    }
    o.pf = o.f
    o.f++
  }
  o.go('rise')
  cinema.update(1 / 60, 1 / 60, m, 1)
  assert.equal(cinema.over[1], undefined)
})

function play(list) {
  const events = createEvents(),
    make = (who, a, c) => ({
      who,
      anim: new Animator(art(a), c),
      clock: 0,
      cycle: 0,
      face: 0,
      body: { group: new THREE.Group(), where: () => [0, 1, 0], hurt() {} },
    }),
    cast = [make('sable', SK, SABLE), make('mako', MK, MAKO)]
  const world = {
      cast,
      director: new Director(),
      scene: new THREE.Scene(),
      stage: any(),
      fx: any(),
      post: null,
      update() {},
      render() {},
      reset() {},
    },
    cinema = createCinema({ world, events, list, flashes: {} })
  const game = createGame({
    world,
    ui: any(),
    audio: any(),
    events,
    input: { read: () => 0, update() {}, dispose() {} },
    players: 2,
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
  cinema.play('short', 0, m).then(() => {
    over = true
  })
  let n = 0
  for (; n < 200 && cinema.own; n++) game.tick(1 / 60)
  await null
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
    await null
  }
  assert.equal(m.phase, 'ending')
  assert.ok(m.done)
})
