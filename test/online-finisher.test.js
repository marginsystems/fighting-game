import test from 'node:test'
import assert from 'node:assert/strict'
import { table } from './table.js'
import { silentWorld } from '../src/audio/silent.js'
import { IN } from '../src/sim/match.js'

const code = 'KRB4XP3D'
const roster = ['sable', 'mako']
const players = roster.map((fighter, i) => ({ name: 'Player' + i, fighter }))

function seat(side, hz, sceneRate) {
  const packets = []
  let socket
  const connect = async () => {
    socket = {
      readyState: 1,
      send(raw) { packets.push(JSON.parse(raw)) },
      close() { this.readyState = 3 },
    }
    return { socket, ticket: 'mock' }
  }
  const receive = d => socket.onmessage({ data: JSON.stringify(d) })
  const host = { room() {}, connect }
  const world = silentWorld(roster)
  world.roster = roster
  world.preparePair = async ids => () => {
    if (world.cast[0].who !== ids[0]) world.cast.reverse()
    return true
  }
  // table's default cinema is null. Pass undefined to use createGame's real
  // cinematic director and silentWorld's public skeletons, takes and props.
  const kept = { 'last-rites': JSON.stringify({ v: 1, settings: { sound: false } }) }
  const p = table({ world, host, kept, cinema: undefined })
  const { g, events } = p
  assert.equal(p.audio.muted, true)
  p.ui.lobby = d => { p.ui.open = 'lobby'; p.sent.lobby = d }

  let seconds = 0
  const log = { hz, sceneRate, hits: 0, ko: 0, frames: 0, missed: 0, cues: 0 }
  const snapshots = []
  const cinema = g.cinema
  const update = cinema.update.bind(cinema)
  cinema.update = (dt, real, match, alpha) =>
    update(cinema.own ? dt * sceneRate : dt, real, match, alpha)
  events.on('hit', () => log.hits++)
  events.on('ko', () => log.ko++)
  events.on('finisher', ({ id, side }) => {
    log.finisher = { id, side, tick: g.match.tick, frame: log.frames }
    log.start = seconds
  })
  events.on('cue', () => { if (cinema.own) log.cues++ })
  events.on('cinemaEnd', e => { if (e.own) log.duration = +(seconds - log.start).toFixed(3) })
  events.on('win', () => { log.winFrame = log.frames })

  function observe() {
    const net = g.flow.net, read = net.read.bind(net)
    // Count each confirmed pair at the entrance to onlineSteps, even if the
    // game returns before calling Match.step. Compare snapshots by this index.
    net.read = (dt, step) => read(dt, (a, b) => {
      const m = g.match, tick = m.tick
      log.frames++
      step(a, b)
      if (m.tick !== tick + 1) {
        log.missed++
        log.firstMiss ??= log.frames
      }
      if (m.done) log.doneFrame ??= log.frames
      snapshots.push([a, b, m.tick, g.flow.tape.steps, m.phase, m.round, m.p, m.time,
        m.stop, m.match, m.winner, m.finisher, m.done, ...m.f.map(f =>
          [f.hp, f.meter, f.wins, f.state, f.f, f.x, f.y, f.face, f.input, f.dead, f.beaten])])
    })
  }
  async function join() {
    await p.friend(roster[side])
    g.act('connect', { mode: side ? 'join' : 'create', code: side ? code : undefined })
    await p.soon()
    socket.onopen()
    assert.equal(packets[0].fighter, roster[side])
    if (!side) receive({ t: 'waiting', code })
    receive({ t: 'match', side, players })
    await p.soon()
    assert.equal(packets.at(-1).t, 'ready')
    receive({ t: 'start' })
    assert.ok(g.flow.net)
    observe()
  }
  function feed(tick, pair) {
    receive({ t: 'frames', tick, frames: [pair] })
    // Each browser sees real elapsed time in its own draw increments.
    const draws = Math.floor((tick + 1) * hz / 60) - Math.floor(tick * hz / 60)
    for (let i = 0; i < draws; ++i) { seconds += 1 / hz; g.tick(1 / hz) }
  }
  return { g, sent: p.sent, join, feed, receive, snapshots, log }
}

function command(m, tick, winner, choice) {
  // Walk toward the rival, striking hard until a genuine second KO. Choose
  // the prompted finisher, then vary held direction to expose skipped pairs.
  const me = m.f[winner], rival = m.f[1 - winner]
  if (m.phase === 'fight') return (me.x < rival.x ? IN.R : IN.L) | (tick % 8 < 3 ? IN.C : 0)
  if (m.phase === 'daze') return choice
  if (m.finisher) return [IN.D, IN.L, IN.R, IN.L][tick % 4]
  return 0
}

for (const [id, winner, choice, first, second] of [
  ['cuts', 0, IN.X, [120, 1], [30, .69]],
  ['breaker', 1, IN.Y, [30, .8], [144, 1]],
  ['gears', 0, IN.Y, [60, 1], [24, 1]],
  ['furnace', 1, IN.X, [24, 1], [90, 1]],
]) test(id + ' online at ' + first[0] + ' and ' + second[0] + ' Hz', async t => {
  const errors = t.mock.method(console, 'error')
  const seats = [seat(0, ...first), seat(1, ...second)]
  const [a, b] = seats
  t.after(() => { for (const p of seats) p.g.act('title') })
  await Promise.all(seats.map(p => p.join()))
  const stream = []
  for (let tick = 0; tick < 9000 && !seats.every(p => p.sent.result); tick++) {
    const keys = command(a.g.match, tick, winner, choice)
    const pair = winner ? [0, keys] : [keys, 0]
    stream.push(pair)
    for (const p of seats) p.feed(tick, pair)
    // A faster rival can leave before our own film has finished.
    if (id === 'cuts' && a.sent.result && b.g.flow.connected) b.receive({ t: 'leave' })
  }
  for (const p of seats) {
    t.diagnostic(JSON.stringify({ ...p.log, result: p.sent.result?.rounds }))
    assert.equal(p.log.ko, 2)
    assert.ok(p.log.hits > 4)
    assert.ok(p.log.duration > 1 && p.log.cues > 0)
    assert.equal(p.log.finisher?.id, id)
    assert.equal(p.log.finisher.side, winner)
    assert.ok(p.log.doneFrame && p.log.winFrame && p.sent.result)
    assert.equal(p.sent.result.winnerSide, winner)
    assert.deepEqual(p.sent.result.rounds, winner ? [0, 2] : [2, 0])
  }
  if (id === 'cuts') assert.ok(b.sent.result.alone, 'no rematch without a rival')
  assert.equal(errors.mock.callCount(), 0, 'client logged a game error')
  assert.deepEqual(a.log.finisher, b.log.finisher)
  assert.deepEqual(a.sent.result.rows, b.sent.result.rows)
  // Results open on a draw boundary. One browser can read an extra tick or
  // two after combat is over. Both must observe every common pair identically.
  const common = Math.min(a.log.frames, b.log.frames)
  for (let i = 0; i < common; i++) {
    assert.deepEqual(a.snapshots[i].slice(0, 2), stream[i], 'server order at pair ' + (i + 1))
    assert.deepEqual(a.snapshots[i], b.snapshots[i], 'divergent combat at pair ' + (i + 1))
  }
  for (const p of seats) assert.equal(p.log.missed, 0, 'confirmed pair discarded')
  assert.equal(a.log.doneFrame, b.log.doneFrame, 'finisher resolved on different server ticks')
  t.diagnostic('Compared ' + common + ' paired steps and all result rows')
})
