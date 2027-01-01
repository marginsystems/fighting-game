import { silentWorld } from '../dev/audio/silent.ts'
import type { SceneList } from '../src/cinema/scene.ts'
import type { TapeData } from '../src/game/replay.ts'
import { present } from './present.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createCinema } from '../src/cinema/index.ts'
import { createEvents } from '../src/events.ts'
import { Match } from '../src/sim/match.ts'
import { IN } from '../src/sim/limits.ts'
import { table } from './table.ts'

const machines = ['gears', 'furnace', 'breaker']
const arena = ['cuts', 'steelmill', 'lastlight', 'throwSable', 'throwMako', 'enter_sable', 'enter_mako']

function director(mocap: boolean, list?: SceneList) {
  const events = createEvents()
  const world = silentWorld(['sable', 'mako'])
  world.mocap = mocap
  world.stage.place = 'night-market'
  const cinema = createCinema({ world, events, list })
  const match = new Match('sable', 'mako', events)
  match.start()
  return { world, cinema, events, match }
}

for (const mocap of [false, true]) {
  const cast = mocap ? 'recorded' : 'free'
  for (const place of ['night-market', 'crossing'])
    test(place + ' gates machine shots for the ' + cast + ' cast only in this arena', async () => {
      const { cinema, world, match } = director(mocap)
      world.stage.place = place
      for (const id of machines) {
        assert.equal(cinema.has(id), false)
        assert.ok(!cinema.scenes().includes(id))
        await cinema.play(id, 0, match)
        assert.equal(cinema.now(), null)
        assert.equal(cinema.own, false)
      }
      for (const id of arena) assert.equal(cinema.has(id), true, id)
      assert.equal(cinema.has('win_sable'), true)
      assert.equal(cinema.has('win_mako'), mocap, 'only the free victory uses the hammer')
      match.finisher = 'gears'
      cinema.update(0, 0, match)
      assert.equal(cinema.has('win_sable'), !mocap, 'recorded poses would hide the fallen fighter')
      assert.equal(match.finisher, 'gears')
      for (const place of ['shrine', 'foundry', undefined]) {
        world.stage.place = place
        for (const id of [...machines, ...arena, 'win_sable', 'win_mako']) assert.equal(cinema.has(id), true, id)
      }
      world.hasMage = true
      assert.equal(cinema.has('cuts'), false)
    })

  test('Night Market warmup and event playback skip machinery for the ' + cast + ' cast', async () => {
    const make = () => ({ len: 60, shots: [] })
    const list: SceneList = { cuts: make, lastlight: make }
    for (const id of machines) list[id] = () => assert.fail('built a machine for ' + id)
    const { cinema, events, match } = director(mocap, list)
    const warmed = new Set()
    let progress = 0
    await cinema.warm(match, (share) => {
      if (cinema.active) {
        warmed.add(cinema.active)
        progress = share
      }
    })
    assert.deepEqual([...warmed], ['cuts', 'lastlight'])
    assert.equal(progress, 1)
    events.send('cinema', { id: 'lastlight', side: 0, x: 0, face: 1, len: 60 })
    assert.equal(cinema.active, 'lastlight')
    for (const id of machines) {
      events.send('cinema', { id, side: 1, x: 0, face: -1, len: 60 })
      await cinema.play(id, 1, match)
      assert.equal(cinema.active, 'lastlight', 'a rejected request leaves the current shot alone')
    }
  })
}

function choice(side: number, tape?: TapeData) {
  const { g, world } = table({ cinema: undefined })
  world.stage.place = 'night-market'
  if (tape) assert.ok(g.flow.watch(tape))
  else g.flow.show()
  const m = g.match
  m.start()
  m.phase = 'daze'
  m.match = true
  m.winner = side
  const loser = m.f[1 - side]
  loser.beaten = true
  loser.go('daze')
  return g
}

function step(game: ReturnType<typeof choice>, left = 0, right = 0) {
  const { flow, match, cinema } = game
  flow.step(match, left, right)
  if (flow.player) [left, right] = flow.player.keys()
  else flow.record(left, right)
  match.step(left, right)
  flow.after(match)
  assert.equal(cinema.active, null)
  assert.equal(cinema.own, false)
}

for (const [id, side, key] of [
  ['gears', 0, IN.Y],
  ['furnace', 1, IN.X],
  ['breaker', 1, IN.Y],
] as const) {
  test('selecting ' + id + ' records and replays an arena fall', () => {
    const game = choice(side)
    const m = game.match
    step(game, side ? 0 : key, side ? key : 0)
    for (let i = 1; i < 30; i++) step(game)
    assert.equal(m.finisher, id)
    assert.ok(m.done)
    assert.equal(m.f[1 - side].state, 'float')
    const tape = present(game.flow.tape)
    assert.deepEqual(
      tape.marks.map(([, what]) => what),
      ['fall'],
    )
    const replay = choice(side, tape)
    for (let i = 0; i < tape.steps; i++) step(replay)
    const result = (m: Match) => [m.phase, m.done, m.finisher, m.winner, ...m.f.map((f) => [f.state, f.x, f.y])]
    assert.deepEqual(result(replay.match), result(m))
  })
}

test('online choices and tapes with a finished mark still settle on the confirmed step', () => {
  const game = choice(0)
  game.match.online = true
  step(game, IN.Y)
  assert.equal(game.match.finisher, 'gears')
  step(game)
  assert.ok(game.match.done)
  const tape = present(game.flow.tape)
  assert.deepEqual(tape.marks, [[1, 'finished']])
  const replay = choice(0, tape)
  step(replay)
  step(replay)
  assert.equal(replay.match.finisher, 'gears')
  assert.ok(replay.match.done)
  assert.equal(replay.match.f[1].state, 'down')
})
