import type { TestContext } from 'node:test'
import assert from 'node:assert/strict'
import type { GameSocket } from '../src/game/online.ts'
import type { SearchSign } from '../src/ui/contracts.ts'
import { isRecord } from '../src/data.ts'
import { present } from './present.ts'
import { table, type Table } from './table.ts'

interface Line {
  socket: GameSocket
  sent: Record<string, unknown>[]
}

interface Lone extends Table {
  lines: Line[]
  marks: string[]
  wait(): Promise<void>
  open(mode: string): Line[]
  tell(mode: string, d: object): void
  pass(ms: number): void
  readonly sign: SearchSign | null
  ladder(): (number | undefined)[]
  hall(): Promise<void>
  search(): Promise<void>
  spar(): Promise<void>
  beat(): void
  back(): Promise<void>
}

export function lone(t: TestContext): Lone {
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
    beat() {
      for (const round of [1, 2]) {
        p.until(() => p.g.match.phase === 'fight' && p.g.match.round === round, 30)
        p.g.match.f[1].hp = 0
        p.g.match.time = 1
      }
      p.until(() => p.g.flow.place === 'result', 60)
    },
    async back() {
      p.g.act('world')
      await wait()
      p.until(() => p.g.flow.meets, 5)
      await wait()
      tell('world', { t: 'floor', id: 'me', players: [] })
      p.run(0.2)
    },
  }
}
