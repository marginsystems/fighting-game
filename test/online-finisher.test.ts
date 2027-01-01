import { connection } from './connection.ts'
import { present } from './present.ts'
import type { Match } from '../src/sim/match.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { table } from './table.ts'
import { silentWorld } from '../dev/audio/silent.ts'
import { IN } from '../src/sim/limits.ts'

const code = 'KRB4XP3D'
const roster = ['sable', 'mako']
const players = roster.map((fighter, i) => ({ name: 'Player' + i, fighter }))

interface Finish {
  id: string
  side: number
  tick: number
  frame: number
}
interface Log {
  hz: number
  sceneRate: number
  hits: number
  ko: number
  frames: number
  missed: number
  cues: number
  finisher?: Finish
  start?: number
  duration?: number
  firstMiss?: number
  doneFrame?: number
  winFrame?: number
}
function seat(side: number, hz: number, sceneRate: number) {
  const { connect, open, receive, packets } = connection('mock')
  const host = { room() {}, connect }
  const world = silentWorld(roster)
  world.roster = roster
  world.preparePair = (ids) =>
    Promise.resolve(() => {
      if (world.cast[0].who !== ids[0]) world.cast.reverse()
      return true
    })
  const kept = { 'last-rites': JSON.stringify({ v: 1, settings: { sound: false } }) }
  const p = table({ world, host, kept, cinema: undefined })
  const { g, events } = p
  assert.equal(p.audio.muted, true)
  p.ui.lobby = (d) => {
    p.ui.open = 'lobby'
    p.sent.lobby = d
  }

  let seconds = 0
  const log: Log = { hz, sceneRate, hits: 0, ko: 0, frames: 0, missed: 0, cues: 0 }
  const snapshots: unknown[][] = []
  const cinema = g.cinema
  const update = cinema.update.bind(cinema)
  cinema.update = (dt, real, match, alpha) => update(cinema.own ? dt * sceneRate : dt, real, match, alpha)
  events.on('hit', () => log.hits++)
  events.on('ko', () => log.ko++)
  events.on('finisher', ({ id, side }) => {
    log.finisher = { id, side, tick: g.match.tick, frame: log.frames }
    log.start = seconds
  })
  events.on('cue', () => {
    if (cinema.own) log.cues++
  })
  events.on('cinemaEnd', (e) => {
    if (e.own) log.duration = +(seconds - present(log.start)).toFixed(3)
  })
  events.on('win', () => {
    log.winFrame = log.frames
  })

  function observe() {
    const net = present(g.flow.net),
      read = net.read.bind(net)
    net.read = (dt, step) =>
      read(dt, (a, b) => {
        const m = g.match,
          tick = m.tick
        log.frames++
        step(a, b)
        if (m.tick !== tick + 1) {
          log.missed++
          log.firstMiss ??= log.frames
        }
        if (m.done) log.doneFrame ??= log.frames
        snapshots.push([
          a,
          b,
          m.tick,
          present(g.flow.tape).steps,
          m.phase,
          m.round,
          m.p,
          m.time,
          m.stop,
          m.match,
          m.winner,
          m.finisher,
          m.done,
          ...m.f.map((f) => [f.hp, f.meter, f.wins, f.state, f.f, f.x, f.y, f.face, f.input, f.dead, f.beaten]),
        ])
      })
  }
  async function join() {
    await p.friend(roster[side])
    g.act('connect', { mode: side ? 'join' : 'create', code: side ? code : undefined })
    await p.soon()
    open()
    assert.equal(packets[0].fighter, roster[side])
    if (!side) receive({ t: 'waiting', code })
    receive({ t: 'match', side, players })
    await p.soon()
    assert.equal(present(packets.at(-1)).t, 'ready')
    receive({ t: 'start' })
    assert.ok(g.flow.net)
    observe()
  }
  function feed(tick: number, pair: number[]) {
    receive({ t: 'frames', tick, frames: [pair] })
    const draws = Math.floor(((tick + 1) * hz) / 60) - Math.floor((tick * hz) / 60)
    for (let i = 0; i < draws; ++i) {
      seconds += 1 / hz
      g.tick(1 / hz)
    }
  }
  return { g, sent: p.sent, join, feed, receive, snapshots, log }
}

function command(m: Match, tick: number, winner: number, choice: number) {
  const me = m.f[winner],
    rival = m.f[1 - winner]
  if (m.phase === 'fight') return (me.x < rival.x ? IN.R : IN.L) | (tick % 8 < 3 ? IN.C : 0)
  if (m.phase === 'daze') return choice
  if (m.finisher) return [IN.D, IN.L, IN.R, IN.L][tick % 4]
  return 0
}

for (const [id, winner, choice, first, second] of [
  ['cuts', 0, IN.X, [120, 1], [30, 0.69]],
  ['breaker', 1, IN.Y, [30, 0.8], [144, 1]],
  ['gears', 0, IN.Y, [60, 1], [24, 1]],
  ['furnace', 1, IN.X, [24, 1], [90, 1]],
] as const)
  test(id + ' online at ' + first[0] + ' and ' + second[0] + ' Hz', async (t) => {
    const errors = t.mock.method(console, 'error')
    const seats = [seat(0, first[0], first[1]), seat(1, second[0], second[1])]
    const [a, b] = seats
    t.after(() => {
      for (const p of seats) p.g.act('title')
    })
    await Promise.all(seats.map((p) => p.join()))
    const stream = []
    for (let tick = 0; tick < 9000 && !seats.every((p) => p.sent.result); tick++) {
      const keys = command(a.g.match, tick, winner, choice)
      const pair = winner ? [0, keys] : [keys, 0]
      stream.push(pair)
      for (const p of seats) p.feed(tick, pair)
      if (id === 'cuts' && a.sent.result && b.g.flow.connected) b.receive({ t: 'leave' })
    }
    for (const p of seats) {
      t.diagnostic(JSON.stringify({ ...p.log, result: p.sent.result?.rounds }))
      assert.equal(p.log.ko, 2)
      assert.ok(p.log.hits > 4)
      assert.ok(present(p.log.duration) > 1 && p.log.cues > 0)
      assert.equal(p.log.finisher?.id, id)
      assert.equal(present(p.log.finisher).side, winner)
      assert.ok(p.log.doneFrame && p.log.winFrame && p.sent.result)
      assert.equal(p.sent.result.winnerSide, winner)
      assert.deepEqual(p.sent.result.rounds, winner ? [0, 2] : [2, 0])
    }
    if (id === 'cuts') assert.ok(present(b.sent.result).alone, 'no rematch without a rival')
    assert.equal(errors.mock.callCount(), 0, 'client logged a game error')
    assert.deepEqual(a.log.finisher, b.log.finisher)
    assert.deepEqual(present(a.sent.result).rows, present(b.sent.result).rows)
    const common = Math.min(a.log.frames, b.log.frames)
    for (let i = 0; i < common; i++) {
      assert.deepEqual(a.snapshots[i].slice(0, 2), stream[i], 'server order at pair ' + (i + 1))
      assert.deepEqual(a.snapshots[i], b.snapshots[i], 'divergent combat at pair ' + (i + 1))
    }
    for (const p of seats) assert.equal(p.log.missed, 0, 'confirmed pair discarded')
    assert.equal(a.log.doneFrame, b.log.doneFrame, 'finisher resolved on different server ticks')
    t.diagnostic('Compared ' + common + ' paired steps and all result rows')
  })
