import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/sim/match.ts'
import { keysOf } from '../src/sim/frames.ts'
import { IN } from '../src/sim/limits.ts'
import type { MatchOptions } from '../src/sim/types.ts'
import { createEvents, type EventMap, type EventName, type TapedEvent } from '../src/events.ts'

interface Ear {
  heard: TapedEvent[]
  send: ReturnType<typeof createEvents>['send']
  of: <K extends EventName>(name: K) => EventMap[K][]
}
export function ear(): Ear {
  const events = createEvents()
  events.tape(true)
  const heard = events.log
  return {
    heard,
    send: events.send.bind(events),
    of<K extends EventName>(name: K): EventMap[K][] {
      const matching = (event: TapedEvent): event is TapedEvent & { name: K; data: EventMap[K] } => event.name === name
      const found: EventMap[K][] = []
      for (const event of heard) if (matching(event)) found.push(event.data)
      return found
    },
  }
}

export interface RingOptions extends MatchOptions {
  side?: number
  gap?: number
  at?: number | null
  meter?: number
}
export interface Ring {
  ev: Ear
  m: Match
  me: Match['f'][number]
  o: Match['f'][number]
  step: (a?: number, b?: number) => void
  press: (id: string, b?: number) => void
  back: () => number
  fwd: () => number
}
export type Buttons = (frame: number) => number
export type Reply = (frame: number, r: Ring) => number
export interface SpecialOptions extends RingOptions {
  id?: string
  foe?: string
  b?: Reply
}

export function ring(
  who: string,
  foe: string,
  { side = 0, gap = 2, at = null, meter = 0, training = false, ...rules }: RingOptions = {},
): Ring {
  const ev = ear(),
    m = new Match(side ? foe : who, side ? who : foe, ev, { training, ...rules })
  m.start(1)
  m.fight()
  const me = m.f[side],
    o = m.f[1 - side],
    s = side ? 1 : -1,
    x = at ?? (s * gap) / 2
  me.x = me.prevX = x
  o.x = o.prevX = x - s * gap
  me.face = -s
  o.face = s
  me.meter = meter
  ev.heard.length = 0
  const step = (a = 0, b = 0) => (side ? m.step(b, a) : m.step(a, b))
  return {
    ev,
    m,
    me,
    o,
    step,
    press: (id: string, b = 0) => step(keysOf(id, me.face), b),
    back: () => (o.face > 0 ? IN.L : IN.R),
    fwd: () => (o.face > 0 ? IN.R : IN.L),
  }
}
export const until = (r: Ring, done: () => unknown, a: Buttons = () => 0, b: Buttons = () => 0, most = 240): number => {
  let n = 0
  while (!done()) {
    assert.ok(n < most, 'it never happened')
    n++
    r.step(a(n), b(n))
  }
  return n
}
export const both = (name: string, fn: (side: number) => void): void => {
  for (const side of [0, 1]) test(`${name} (${side ? 'from the right' : 'from the left'})`, () => fn(side))
}
