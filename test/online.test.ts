import { connection } from './connection.ts'
import { present } from './present.ts'
import { isRecord } from '../src/data.ts'
import type { ParentReply } from '../src/game/visits.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { arcadeHost, duel, frameStream, roomCode } from '../src/game/online.ts'
import { RULES } from '../src/game/replay.ts'
import { IN } from '../src/sim/limits.ts'
import { table } from './table.ts'

const code = 'XYA8K3DP'
const players = [
  { name: 'Captain', fighter: 'sable', x: 'captain' },
  { name: 'Cadet', fighter: 'mako' },
]
function arcade() {
  const link = connection('ticket')
  const rooms: string[] = [],
    saved: string[] = []
  const host = {
    room: (room: string) => rooms.push(room),
    connect: link.connect,
    profile: (action: string, fighter?: string) => {
      saved.push(action)
      return Promise.resolve(fighter ? { handle: 'Cadet', fighter } : null)
    },
  }
  const t = table({ host })
  t.g.preparePair = (ids) =>
    Promise.resolve(() => {
      if (t.g.pair[0] !== ids[0]) t.world.cast.reverse()
      return true
    })
  t.ui.lobby = (d) => {
    t.ui.open = 'lobby'
    t.sent.lobby = d
  }
  return {
    ...t,
    get socket() {
      return link.socket
    },
    saved,
    host,
    rooms,
    packets: link.packets,
    receive: link.receive,
    open: link.open,
  }
}

test('an invite carries only a room code and the parent must be the Arcade', async () => {
  assert.equal(roomCode(' xya8k3dp '), code)
  assert.equal(roomCode('bad/room'), '')
  let listener: (reply: ParentReply) => void = () => assert.fail('No listener'),
    req: Record<string, unknown> = {}
  const parent = {
    postMessage(d: unknown) {
      assert.ok(isRecord(d))
      req = d
    },
  }
  const WebSocket = class {
    readyState = 1
    declare url: string
    close() {}
    send() {}
    constructor(url: string) {
      this.url = url
    }
  }
  const win = {
    parent,
    WebSocket,
    location: { hostname: 'games.example' },
    addEventListener(_k: string, f: (reply: ParentReply) => void) {
      listener = f
    },
    removeEventListener() {},
  }
  const request = present(arcadeHost(win)).connect()
  const data = { ...req, ok: true, ticket: 'untrusted', server: 'wss://example.com' }
  listener({ source: parent, origin: 'https://example.com', data })
  listener({ source: {}, origin: 'https://openwebarcade.com', data })
  listener({
    source: parent,
    origin: 'https://openwebarcade.com',
    data: { ...data, server: 'wss://rt.openwebarcade.com/v1/last-rites' },
  })
  assert.equal((await request).socket.url, 'wss://rt.openwebarcade.com/v1/last-rites')
})

test('stream tolerates duplicate and overlapping frames, rejects gaps and bounded backlog overflow', () => {
  const q = frameStream(),
    result: number[][] = []
  const block = {
    tick: 0,
    frames: [
      [1, 2],
      [4, 8],
    ],
  }
  assert.ok(q.add(block) && q.add(block))
  assert.ok(!q.add({ tick: 3, frames: [[0, 0]] }))
  assert.ok(!q.add({ tick: 2, frames: [[4096, 0]] }))
  assert.ok(!q.add({ tick: 2, frames: Array(10801).fill([0, 0]) }))
  assert.ok(
    q.add({
      tick: 1,
      frames: [
        [4, 8],
        [16, 32],
      ],
    }),
  )
  q.read(0.2, (...row) => result.push(row))
  assert.deepEqual(result, [...block.frames, [16, 32]])
})

test('private rooms support both seats, delayed loads and confirmed combat across different draw rates', async (t) => {
  const seats = [arcade(), arcade()]
  for (const [side, a] of seats.entries()) {
    t.after(() => a.g.act('title'))
    await a.friend(players[side].fighter)
    a.g.act('connect', { mode: side ? 'join' : 'create', code: side ? code : undefined })
    await a.soon()
    a.open()
    assert.equal(a.packets[0].fighter, players[side].fighter)
    if (!side) {
      a.receive({ t: 'waiting', code })
      assert.equal(a.rooms.at(-1), code)
    }
    a.receive({ t: 'match', side, players })
    assert.equal(a.packets.length, 1)
    await a.soon()
    assert.equal(present(a.packets.at(-1)).t, 'ready')
    const player = present(a.sent.versus)[0]
    assert.ok(typeof player !== 'string')
    assert.match(present(player.line), /X @captain/)
    a.receive({ t: 'start' })
    a.run(0.1)
    assert.equal(a.g.match.phase, 'off')
    a.g.tap(side, IN.A)
    a.run(1 / 60)
    assert.equal(present(a.packets.at(-1)).keys, IN.A)
    assert.equal(a.ui.last?.localSide, side)
    a.g.act('pause')
    assert.equal(a.g.paused, false)
    a.g.act('continueOnline')
    assert.equal(a.ui.open, null)
  }
  for (let tick = 0; tick < 300; tick += 2) {
    const frames = [tick, tick + 1].map((i) => [i < 128 ? IN.R : i % 15 ? 0 : IN.A, i < 110 ? IN.L : 0])
    for (const [side, a] of seats.entries()) {
      a.receive({ t: 'frames', tick, frames })
      if (side) a.g.tick(1 / 30)
      else a.run(1 / 30)
    }
  }
  assert.deepEqual(seats[0].g.flow.tape, seats[1].g.flow.tape)
  assert.equal(seats[0].g.match.phase, 'fight')
  assert.ok(seats[0].g.match.f[1].hp < seats[0].g.match.f[1].max)
  for (const a of seats) {
    a.receive({ t: 'leave' })
    assert.match(a.g.flow.look().text, /left/)
    assert.equal(a.g.flow.kind, 'world')
    assert.equal(a.g.pair[0], players[a === seats[0] ? 0 : 1].fighter)
    await a.soon()
    a.open()
    assert.equal(present(a.packets.at(-1)).mode, 'world')
  }
})

test('rematch waits for a fresh ready exchange and rejects a missing first tick', async () => {
  const a = arcade()
  let starts = 0,
    ended = ''
  const d = duel(
    a.host,
    { roster: ['sable', 'mako'], mode: 'create', fighter: 'sable' },
    {
      load() {},
      start() {
        starts++
      },
      end(message) {
        ended = message
      },
    },
  )
  await a.soon()
  a.open()
  assert.equal(a.packets[0].rules, RULES)
  assert.ok(RULES.length <= 16)
  for (let n = 0; n < 2; n++) {
    if (n) {
      d.result()
      d.rematch()
      assert.equal(present(a.packets.at(-1)).t, 'rematch')
    }
    a.receive({ t: 'match', side: 0, players })
    await a.soon()
    a.receive({ t: 'start' })
    d.input(IN.A)
    assert.equal(present(a.packets.at(-1)).seq, 0)
  }
  assert.equal(starts, 2)
  a.receive({ t: 'frames', tick: 1, frames: [[1, 2]] })
  assert.match(ended, /lost/)
})

test('a build with Wren and Bram meets them, one without them asks for a reload', async () => {
  const pair = [
    { name: 'Captain', fighter: 'wren' },
    { name: 'Cadet', fighter: 'bram' },
  ]
  for (const roster of [
    ['sable', 'mako', 'wren', 'bram'],
    ['sable', 'mako'],
  ]) {
    const a = arcade()
    let loads = 0,
      ended = ''
    const d = duel(
      a.host,
      { roster, mode: 'create', fighter: present(roster.at(-1)) },
      {
        load() {
          loads++
        },
        end(message) {
          ended = message
        },
      },
    )
    await a.soon()
    a.open()
    a.receive({ t: 'match', side: 1, players: pair })
    await a.soon()
    assert.equal(loads, roster.length > 2 ? 1 : 0)
    if (roster.length > 2) assert.equal(present(a.packets.at(-1)).t, 'ready')
    else assert.match(ended, /Reload/)
    d.close()
  }
})

test('sign-up is optional, and cancel during connection closes the late socket', async () => {
  const a = arcade()
  a.g.start()
  a.g.act('play', { mode: 'online' })
  await a.soon()
  a.until(() => a.g.flow.place === 'fight')
  a.g.act('pause')
  a.g.act('select')
  await a.soon()
  a.g.act('saveFighter', { fighter: 'mako' })
  await a.soon()
  assert.deepEqual(a.saved, ['status', 'save'])
  a.g.act('pick', { p1: 'mako' })
  await a.soon()
  a.until(() => a.g.flow.place === 'fight')
  a.g.act('pause')
  a.g.act('friend')
  a.g.act('connect', { mode: 'create' })
  a.g.act('cancelOnline')
  await a.soon()
  assert.equal(a.socket.readyState, 3)
  assert.equal(a.g.flow.place, 'lobby')
  assert.equal(a.g.flow.connected, false)
})

test('from the open world into the training and back', async () => {
  const a = arcade()
  await a.enter('online', 'sable')
  a.until(() => a.g.flow.place === 'fight')
  assert.equal(a.g.flow.kind, 'world')
  a.g.act('pause')
  a.g.act('title')
  await a.soon()
  assert.equal(a.socket.readyState, 3, 'nobody stays behind in the hall')
  a.g.act('play', { mode: 'training' })
  a.g.act('pick', { p1: 'sable', p2: 'mako', mode: 'training' })
  await a.soon()
  a.until(() => a.g.flow.place === 'fight' && a.g.match.phase === 'fight')
  assert.equal(a.g.flow.kind, 'training')
  assert.ok(a.ui.bars && !a.g.flow.connected)
  a.g.act('pause')
  assert.equal(a.sent.pause.training, true)
  a.g.act('title')
  a.g.act('play', { mode: 'online' })
  await a.soon()
  a.until(() => a.g.flow.place === 'fight')
  assert.equal(a.g.flow.kind, 'world')
})

test('replay reports a missing pair synchronously and waits for the browser load', async () => {
  const { g } = arcade()
  g.start()
  const tape = { ...g.flow.tape, pair: ['mako', 'sable'], who: ['mako', 'sable'] }
  assert.equal(g.flow.watch(tape), false)
  const prepare = g.preparePair
  g.preparePair = () => Promise.reject(new Error('unavailable'))
  assert.equal(await g.flow.loadReplay(tape), false)
  g.preparePair = prepare
  assert.equal(await g.flow.loadReplay(JSON.stringify(tape)), true)
  assert.deepEqual(g.pair, tape.pair)
})
