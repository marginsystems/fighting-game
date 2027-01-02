import { present } from './present.ts'
import { isRecord } from '../src/data.ts'
import type { GameSocket } from '../src/game/online.ts'
import type { SearchSign } from '../src/ui/contracts.ts'
import type { TestContext } from 'node:test'
import test from 'node:test'
import assert from 'node:assert/strict'
import { table } from './table.ts'

interface Line {
  socket: GameSocket
  sent: Record<string, unknown>[]
}

const NOTICE = 3000
const both = [
  { name: 'Ann', fighter: 'sable' },
  { name: 'Ben', fighter: 'mako' },
]

function lone(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let time = 1000
  t.mock.method(performance, 'now', () => time)
  const lines: Line[] = [],
    marks: string[] = [],
    host = {
      room() {},
      connect() {
        const sent: Line['sent'] = [],
          socket = {
            readyState: 1,
            onopen: null as GameSocket['onopen'],
            send(raw: string) {
              const data: unknown = JSON.parse(raw)
              assert.ok(isRecord(data))
              sent.push(data)
            },
            close() {
              this.readyState = 3
            },
          }
        lines.push({ socket, sent })
        setImmediate(() => socket.onopen?.(new Event('open')))
        return Promise.resolve({ socket, ticket: 't' })
      },
    },
    visit = {
      guide: true,
      mark() {},
      ready() {},
      begin: (kind: string, seats: { quick?: boolean } = {}) => {
        if (kind !== 'demo') marks.push(seats.quick ? 'public ' + kind : kind)
      },
      input() {},
      tick() {},
      result() {},
      choose() {},
      count() {},
      finish() {},
      queue: () => void marks.push('queue'),
      paired: () => void marks.push('paired'),
      cancel: (at?: string) => void marks.push('cancel ' + at),
      start() {},
      rep() {},
      use() {},
    },
    p = table({ host, visit })
  let sign: SearchSign | null = null
  p.ui.search = (d) => {
    sign = d
  }
  p.ui.lobby = (d) => {
    p.ui.open = 'lobby'
    p.sent.lobby = d
  }
  p.g.preparePair = (ids) =>
    Promise.resolve(() => {
      p.world.cast.forEach((actor, i) => {
        actor.id = ids[i]
      })
      return true
    })
  const wait = async () => {
      for (let i = 0; i < 8; i++) await p.soon()
    },
    open = (mode: string) => lines.filter((l) => l.socket.readyState === 1 && l.sent[0]?.mode === mode),
    tell = (mode: string, d: object) =>
      present(present(open(mode).at(-1)).socket.onmessage)(new MessageEvent('message', { data: JSON.stringify(d) }))
  return {
    ...p,
    lines,
    marks,
    wait,
    open,
    tell,
    pass(ms: number) {
      time += ms
      t.mock.timers.tick(ms)
    },
    get sign() {
      p.run(1 / 60)
      return sign
    },
    ladder: () => [p.g.flow.run?.rung, p.g.flow.run?.streak],
    async hall() {
      await p.enter('online')
      p.until(() => p.g.flow.meets, 5)
      await wait()
      tell('world', { t: 'floor', id: 'me', players: [] })
    },
    async search() {
      p.tap('Space')
      await wait()
      tell('quick', { t: 'waiting', code: '' })
      time += 1000
    },
    async spar() {
      p.tap('Space')
      await wait()
      p.until(() => p.g.flow.kind === 'ladder' && p.g.match.phase === 'fight', 12)
    },
  }
}

test('while the search goes on the computer is there to fight, and the clock runs through it', async (t) => {
  const p = lone(t)
  await p.hall()
  assert.equal(p.sign, null)
  await p.search()
  assert.equal(p.g.flow.look().action, 'search')
  assert.deepEqual(p.sign, { what: 'search', name: '', seconds: 1 })
  await p.spar()
  assert.equal(p.open('world').length, 0, 'nobody stands idle in the hall')
  assert.equal(p.open('quick').length, 1)
  p.pass(64000)
  assert.deepEqual(p.sign, { what: 'search', name: '', seconds: 65 })
  assert.ok(!p.marks.includes('paired'), 'the computer is not an opponent who was found')
  p.g.act('pause')
  assert.equal(p.sent.pause.searching, true)
  p.g.act('find')
  p.g.act('resume')
  assert.equal(p.sign, null)
  assert.equal(p.open('quick').length, 0)
  assert.equal(p.marks.at(-1), 'cancel solo')
  assert.equal(p.g.flow.kind, 'ladder')
})

test('a second press right after the first does not start a fight', async (t) => {
  const p = lone(t)
  await p.hall()
  p.tap('Space')
  p.tap('Space')
  await p.wait()
  assert.equal(p.g.flow.kind, 'world')
  assert.equal(p.g.flow.look().action, 'search')
  p.key('Backspace')
  assert.equal(p.g.flow.look().action, 'find')
})

test('an opponent who is found is announced, and the ladder waits until the duel is over', async (t) => {
  const p = lone(t)
  await p.hall()
  await p.search()
  await p.spar()
  const run = present(p.g.flow.run)
  run.won()
  p.tell('quick', { t: 'match', side: 0, players: both })
  await p.wait()
  assert.deepEqual(p.sign, { what: 'found', name: 'Ben', seconds: 3 })
  assert.equal(p.g.flow.kind, 'ladder', 'three seconds to let go')
  p.pass(NOTICE)
  await p.wait()
  assert.equal(p.g.flow.place, 'lobby')
  assert.match(present(present(p.sent.lobby).message), /Ben/)
  assert.equal(p.sign, null)
  p.tell('quick', { t: 'start' })
  assert.equal(p.g.flow.kind, 'online')
  assert.equal(p.g.flow.run, null)
  assert.deepEqual(p.marks.slice(-2), ['paired', 'public online'])
  let tick = 0
  const feed = (fn: () => boolean) => {
    for (; !fn(); tick += 2) {
      assert.ok(tick < 9000, 'it never happened: ' + fn.toString())
      p.tell('quick', {
        t: 'frames',
        tick,
        frames: [
          [0, 0],
          [0, 0],
        ],
      })
      p.g.tick(1 / 30)
    }
  }
  for (const round of [1, 2]) {
    feed(() => p.g.match.phase === 'fight' && p.g.match.round === round)
    p.g.match.time = 1
    p.g.match.f[1].hp = 100
    feed(() => p.g.match.phase === 'ending')
  }
  feed(() => p.g.flow.place === 'result')
  assert.equal(present(p.sent.result).ladder, 'Fight 2')
  const load = p.g.preparePair
  p.g.preparePair = () => Promise.reject(new Error('Download failed'))
  p.g.act('continueFight')
  await p.wait()
  assert.equal(p.g.flow.place, 'result')
  assert.match(present(p.ui.toasted), /could not load/)
  p.g.preparePair = load
  p.g.act('continueFight')
  await p.wait()
  p.until(() => p.g.flow.kind === 'ladder' && p.g.match.phase === 'fight', 12)
  assert.deepEqual(p.ladder(), [1, 1])
  assert.equal(p.g.flow.connected, false)
})

test('an opponent who leaves again costs nothing but a moment, and the search goes on', async (t) => {
  const p = lone(t)
  await p.hall()
  await p.search()
  await p.spar()
  const m = p.g.match
  p.tell('quick', { t: 'match', side: 1, players: both })
  await p.wait()
  p.tell('quick', { t: 'leave' })
  await p.wait()
  assert.equal(p.g.match, m, 'the fight goes on')
  assert.match(present(p.ui.toasted), /Still searching/)
  assert.equal(present(p.sign).what, 'search')
  p.pass(NOTICE)
  await p.wait()
  assert.equal(p.g.flow.kind, 'ladder')
  p.tell('quick', { t: 'match', side: 1, players: both })
  await p.wait()
  p.pass(NOTICE)
  await p.wait()
  assert.equal(p.g.flow.place, 'lobby')
  p.tell('quick', { t: 'leave' })
  await p.wait()
  assert.equal(present(p.sent.lobby).status, 'Back to the ladder')
  assert.match(present(present(p.sent.lobby).message), /Still searching/)
  p.until(() => p.g.flow.kind === 'ladder' && p.g.match.phase === 'fight', 12)
  assert.equal(p.open('quick').length, 1)
  assert.equal(present(p.g.flow.run).rung, 0)
})

test('from the hall one comes back to the hall when the opponent leaves before the start', async (t) => {
  const p = lone(t)
  await p.hall()
  await p.search()
  p.tell('quick', { t: 'match', side: 1, players: both })
  await p.wait()
  assert.equal(p.g.flow.look().text, 'Get ready')
  p.pass(NOTICE)
  await p.wait()
  assert.equal(p.g.flow.place, 'lobby')
  assert.equal(p.open('world').length, 0)
  p.tell('quick', { t: 'leave' })
  await p.wait()
  assert.equal(p.g.flow.kind, 'world')
  assert.equal(p.open('world').length, 1)
  assert.equal(p.open('quick').length, 1)
  assert.match(p.g.flow.look().text, /Still searching/)
})

test('the line of a search that ends comes back by itself', async (t) => {
  const p = lone(t)
  await p.hall()
  await p.search()
  p.pass(300000)
  await p.wait()
  p.tell('quick', { t: 'error', code: 'timeout' })
  assert.equal(p.open('quick').length, 0)
  p.run(0.2)
  await p.wait()
  assert.equal(p.open('quick').length, 1, 'five minutes are the limit of the server, not of the player')
  assert.deepEqual(p.sign, { what: 'search', name: '', seconds: 301 })
  p.tell('quick', { t: 'not for a search' })
  assert.equal(present(p.sign).what, 'lost')
  p.run(0.6)
  await p.wait()
  p.tell('quick', { t: 'waiting', code: '' })
  assert.equal(present(p.sign).what, 'search')
  assert.equal(p.marks.filter((m) => m === 'queue').length, 1)
})

test('a search that is refused says why and stops', async (t) => {
  const p = lone(t)
  await p.hall()
  await p.search()
  for (let i = 0; i < 3; i++) {
    p.tell('quick', { t: 'error', code: 'busy' })
    p.run(2)
    await p.wait()
  }
  assert.equal(p.sign, null)
  assert.match(present(p.ui.toasted), /already connected/)
  assert.equal(p.g.flow.look().action, 'find')
})

test('whoever searches in the hall can still be met there, and then leaves the queue', async (t) => {
  const p = lone(t)
  await p.hall()
  await p.search()
  p.tell('world', { t: 'came', player: { id: 'b', name: 'Ben', fighter: 'mako', at: [1, 1, 0, 0, 0] } })
  p.run(0.1)
  assert.equal(p.g.flow.look().what, 'near')
  p.tap('Space')
  assert.deepEqual(present(present(p.open('world')[0]).sent.at(-1)), { t: 'ask', to: 'b' })
  p.key('Backspace')
  assert.equal(p.g.flow.look().what, 'near')
  assert.equal(p.open('quick').length, 1, 'Back takes the challenge back, not the search')
  p.tell('world', { t: 'match', side: 0, players: both })
  await p.wait()
  assert.equal(p.open('quick').length, 0)
  assert.equal(p.sign, null)
  p.tell('world', { t: 'start' })
  assert.deepEqual(p.marks.slice(-2), ['paired', 'public online'])
})

test('a page that is left gives its place back and takes it again', async (t) => {
  const p = lone(t)
  await p.hall()
  await p.search()
  await p.spar()
  p.pass(90000)
  const { seconds } = present(p.sign)
  p.page.hidden = true
  for (const f of p.page.listeners.visibilitychange) f()
  assert.equal(p.open('quick').length, 0)
  p.page.hidden = false
  for (const f of p.page.listeners.visibilitychange) f()
  await p.wait()
  assert.equal(p.open('quick').length, 1)
  assert.deepEqual(p.marks.slice(-2), ['cancel solo', 'queue'])
  assert.equal(present(p.sign).seconds, seconds, 'the clock tells the whole wait')
  p.g.act('title')
  assert.equal(p.open('quick').length, 0)
})
