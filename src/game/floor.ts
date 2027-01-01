import type { FloorAction, FloorMessage, FloorPlayer, FloorPosition, FloorState } from './online.ts'
import type { FloorDisplay, FloorTag } from '../ui/contracts.ts'
import type { Fighter } from '../sim/fighter.ts'
import { Match } from '../sim/match.ts'
import { DT } from '../sim/limits.ts'
import { CINEMA_RECORDED } from '../sim/moves.ts'
import { createReport, Trace, type Walker } from './roam.ts'

const PACK = 6,
  DELAY = 9,
  LONG = 45,
  LOST = 1.1,
  HIGH = 3.9,
  AWAY = 6,
  STILL = 0.25,
  NEWS = 2.6
const mute = { send() {} },
  plain = (f: Fighter) => f.state === 'idle' && !f.vx

type InputFrame = [keys: number] | [keys: number, x: number, d: number]

export class Shadow {
  declare line: InputFrame[]
  declare kit: string
  declare f: Fighter
  declare foe: Fighter
  declare m: Match
  declare wait: boolean
  declare held: number
  declare quiet: number
  declare left: number
  declare a: number
  declare df: number
  declare falls: boolean
  declare gone: boolean
  declare up?: boolean
  constructor(kit: string, [x, d]: [number, number] | undefined = [-3, 2], partner = 'mako') {
    this.m = new Match(kit, partner, mute, { training: true, rounds: 1e9, finishers: false, scenes: CINEMA_RECORDED })
    this.m.start(1)
    this.m.full = true
    this.m.fight()
    this.kit = kit
    this.f = this.m.f[0]
    this.foe = this.m.f[1]
    this.line = []
    this.wait = true
    this.held = this.quiet = 0
    this.left = 0
    this.a = 1
    this.df = 0
    this.falls = false
    this.gone = false
    this.stand(x, d)
  }
  stand(x: number, d: number): void {
    const { f, foe } = this
    f.x = f.prevX = x
    foe.x = foe.prevX = d
    if (plain(f)) f.face = d < x ? -1 : 1
  }
  ghost(): Shadow {
    const s = new Shadow(this.kit, [this.f.x, this.foe.x])
    s.f.y = s.f.prevY = this.f.y
    s.f.face = this.f.face
    return s
  }
  drop(y = HIGH): void {
    this.f.go('jump', { y, prevY: y, vx: 0, vy: 0, vy0: 0, top: HIGH, jumpX: 0 })
    this.falls = true
  }
  leap(): void {
    this.line.length = 0
    this.falls = true
    this.up = true
    this.f.go('jump', { y: Math.max(this.f.y, 0.01), vx: 0, vy: Math.sqrt(2.3 * this.f.d.gravity * HIGH), jumpX: 0 })
    this.f.vy0 = this.f.vy
  }
  hear({ x, d, k }: FloorAction): void {
    if (this.up) return
    let first = true
    for (let i = 0; i < k.length; i += 2)
      for (let n = Math.min(k[i + 1], LONG); n > 0 && this.line.length <= 300; n--) {
        this.line.push(first ? [k[i], x, d] : [k[i]])
        first = false
      }
    if (this.line.length > 300) this.line.splice(0, this.line.length - 60)
  }
  one([keys, x, d]: InputFrame): void {
    const { f, foe } = this
    if (x !== undefined && d !== undefined) {
      const off = x - f.x
      if (Math.abs(off) > LOST) {
        f.x = x
      } else f.x += off * 0.3
      if (foe.state !== 'cinema') foe.x = d
    }
    this.count(keys)
  }
  count(keys: number): void {
    this.foe.invincible = 9
    this.m.step(keys, 0)
  }
  step(real: number): void {
    this.left += real
    let n = Math.floor(this.left / DT + 1e-6)
    this.left -= n * DT
    this.df = 0
    if (this.falls) {
      for (; n > 0; n--) {
        this.count(0)
        this.df++
      }
      this.a = this.left / DT
      if (this.up) this.gone = this.f.y > HIGH - 0.3 || (this.f.vy <= 0 && this.f.y > 0)
      else if (this.f.state !== 'jump') this.falls = false
      return
    }
    const { line } = this
    if (this.wait && line.length && (line.length >= DELAY || (this.held += real) > 0.3)) {
      this.wait = false
      this.held = 0
    }
    if (line.length > LONG) n++
    this.a = this.left / DT
    for (; n > 0; n--) {
      if (!this.wait && line.length) {
        this.one(line.shift()!)
        this.quiet = 0
      } else {
        if (!this.wait) {
          this.wait = true
          this.held = 0
        }
        if (!plain(this.f) && (this.quiet += DT) < STILL) {
          this.a = 1
          return
        }
        this.count(0)
      }
      this.df++
    }
  }
}

interface FloorRecorder {
  step(keys: number, m: Match): void
  reset(): void
}
export function createRecorder(send: (message: Extract<FloorMessage, { t: 'do' }>) => void): FloorRecorder {
  let x = 0,
    d = 0,
    k: number[] = [],
    n = 0,
    calm = true
  const round = (v: number) => Math.round(v * 1000) / 1000
  function out() {
    if (!n) return
    send({ t: 'do', x: round(x), d: round(d), k })
    k = []
    n = 0
  }
  return {
    step(keys: number, m: Match) {
      const f = m.f[0],
        still = !keys && plain(f)
      if (still && calm && !n) return
      if (!n) {
        x = f.x
        d = m.f[1].x
      }
      const l = k.length
      if (l && k[l - 2] === keys) k[l - 1]++
      else k.push(keys, 1)
      if (++n >= PACK) {
        calm = k.length === 2 && still
        out()
      }
    },
    reset() {
      k = []
      n = 0
      calm = true
    },
  }
}

const clock = () => performance.now() / 1000
export interface Guest {
  id: string
  name: string
  kit: string
  handle?: string
  rules?: string
  shadow: Shadow
  trace: Trace
  silent: number
  asks: number
  away: boolean
}
interface FloorTransport {
  say(message: FloorMessage): void
  ask(id: string): void
  unask(): void
  yes(id: string): void
  no(id: string): void
}
interface FloorOptions {
  net: FloorTransport
  ring: (guest: Guest) => void
  partner: (kit: string) => string
}
export interface FloorView extends FloorDisplay {
  tags: (FloorTag & { g: Guest })[]
}

export interface Floor {
  guests: Map<string, Guest>
  readonly asked: Guest | null | undefined
  readonly near: Guest | null | undefined
  readonly asking: Guest | null
  enter(state: FloorState): void
  clear(): void
  again(): void
  came: (p: FloorPlayer) => void
  gone: (id: string) => void
  at: (d: FloorPosition & { id: string }) => void
  did: (d: FloorAction & { id: string }) => void
  askedBy: (id: string, ms: number) => void
  unasked: (id: string) => void
  refused: (id: string, why: string) => void
  meet(id?: string): 'yes' | 'ask' | null
  refuse(): boolean
  step: (keys: number, m: Match) => void
  readonly people: Walker[]
  look(off?: string): FloorView
  update(real: number, me: Walker): void
}
export function createFloor({ net, ring, partner }: FloorOptions): Floor {
  const guests = new Map<string, Guest>()
  let gone = 0,
    told = 0,
    stood: [number, number] | null = null
  const record = createRecorder((message) => net.say(message)),
    report = createReport((message) => net.say(message))
  let asked: string | null = null,
    near: string | null = null,
    news = '',
    fresh = 0
  const add = (p: FloorPlayer) => {
    if (p && typeof p.id === 'string' && !guests.has(p.id))
      guests.set(p.id, {
        id: p.id,
        name: p.name,
        handle: p.x,
        kit: p.fighter,
        rules: p.rules,
        shadow: new Shadow(p.fighter, undefined, partner(p.fighter)),
        trace: new Trace(p.at),
        away: false,
        silent: 0,
        asks: 0,
      })
  }
  const note = (text: string) => {
    news = text
    fresh = NEWS
  }
  const asking = () => {
    let first: Guest | null = null
    for (const g of guests.values()) if (g.asks > 0 && (!first || g.asks < first.asks)) first = g
    return first
  }
  return {
    guests,
    get asked() {
      return asked ? guests.get(asked) : null
    },
    get near() {
      return near ? guests.get(near) : null
    },
    get asking() {
      return asking()
    },
    enter({ players }: FloorState) {
      this.clear()
      players.forEach(add)
      record.reset()
      report.reset()
    },
    clear() {
      guests.clear()
      asked = near = null
      news = ''
    },
    again() {
      record.reset()
      report.reset()
    },
    came(p: FloorPlayer) {
      add(p)
      if (guests.has(p?.id)) note(`${p.name} is here`)
    },
    gone(id: string) {
      const g = guests.get(id)
      if (!g) return
      guests.delete(id)
      if (asked === id) {
        asked = null
        note(`${g.name} left`)
      }
      if (near === id) near = null
    },
    at(d: FloorPosition & { id: string }) {
      const g = guests.get(d.id)
      if (g) {
        g.silent = 0
        g.trace.hear(d.p, d.s, clock())
      }
    },
    did(d: FloorAction & { id: string }) {
      const g = guests.get(d.id)
      if (g) {
        g.silent = 0
        g.shadow.hear(d)
      }
    },
    askedBy(id: string, ms: number) {
      const g = guests.get(id)
      if (!g) return
      g.asks = ms / 1000
      ring(g)
    },
    unasked(id: string) {
      const g = guests.get(id)
      if (g) g.asks = 0
    },
    refused(id: string, why: string) {
      const g = guests.get(id)
      if (asked !== id) return
      asked = null
      if (g)
        note(
          why === 'late'
            ? `${g.name} did not answer`
            : why === 'version'
              ? `${g.name} has another version. Reload to fight`
              : `${g.name} said not now`,
        )
    },
    meet(id?: string) {
      const by = id ? guests.get(id) : asking()
      if (by && by.asks > 0) {
        net.yes(by.id)
        return 'yes'
      }
      const to = id ? by : near ? guests.get(near) : null
      if (!to || asked === to.id) return null
      asked = to.id
      net.ask(to.id)
      return 'ask'
    },
    refuse() {
      const by = asking()
      if (by) {
        by.asks = 0
        net.no(by.id)
        return true
      }
      if (asked) {
        asked = null
        net.unask()
        return true
      }
      return false
    },
    step: (keys: number, m: Match) => record.step(keys, m),
    get people() {
      return [...guests.values()].map((g) => g.trace.now)
    },
    look(off = ''): FloorView {
      const by = asking(),
        to = asked ? guests.get(asked) : null,
        n = guests.size + 1,
        one = by || to || (near ? guests.get(near) : null)
      return {
        head: fresh > 0 && news ? news : off || n < 2 ? 'Open world' : `${n} fighters here`,
        tip: gone < 5 ? 'walk' : told < 9 ? 'play' : '',
        what: off ? 'off' : by ? 'asked' : to ? 'wait' : one ? 'near' : 'alone',
        id: one?.id || '',
        name: one?.name || '',
        text: off,
        tags: [...guests.values()].map((g) => ({
          id: g.id,
          name: g.name,
          near: g.id === one?.id,
          away: g.away,
          hot: g.asks > 0 || g.id === asked,
          g,
        })),
      }
    },
    update(real: number, me: Walker) {
      const now = clock()
      report.step(real, me, now)
      fresh -= real
      if (gone >= 5) told += real
      let best = 1e9
      if (stood) gone += Math.min(0.3, Math.hypot(me.x - stood[0], me.z - stood[1]))
      stood = [me.x, me.z]
      const had = near
      near = null
      for (const g of guests.values()) {
        g.silent += real
        if (g.asks > 0) g.asks = Math.max(0, g.asks - real)
        g.shadow.step(real)
        const p = g.trace.step(now, real)
        g.away = g.silent > AWAY
        const far = Math.hypot(p.x - me.x, p.z - me.z) + (g.away ? 40 : 0) - (g.id === had ? 0.5 : 0)
        if (far < best) {
          best = far
          near = g.id
        }
      }
    },
  }
}
