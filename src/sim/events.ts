import type { FighterId, Force, Level, MoveId } from './types.ts'

interface At {
  x: number
  y: number
}
interface OfSide {
  side: number
}
export interface HitEvent extends At, OfSide {
  z?: number
  placed?: boolean
  dmg: number
  by: number
  kind: Force
  combo: number
  dir: number
  move?: string | null
  last?: boolean
  armor?: boolean
  opener?: boolean
  counter?: boolean
  punish?: boolean
  level?: Level
  launch?: boolean
  slam?: boolean
  air?: boolean
  dead?: boolean
  stone?: boolean
  hot?: boolean
  source?: string
  signature?: boolean
  ball?: boolean
  floor?: boolean
  scene?: string
  n?: number
}
interface RoundKnockout extends OfSide, At {
  by: number
  fallen: number[]
  match: boolean
  double: boolean
}
export interface EventMap {
  fight: object
  extra: object
  round: { n: number; final: boolean }
  finish: OfSide
  finisher: OfSide & { id: string; name: string }
  timeup: { by: number; match: boolean }
  ko: RoundKnockout
  win: OfSide & { perfect: boolean; presentation?: string }
  entrance: OfSide
  heal: OfSide
  slow: { why: string; side?: number }
  swing: OfSide & {
    who: FighterId
    kit: FighterId
    move: string
    id: MoveId
    x: number
    y: number
    level?: Force
    special: boolean
    hot: boolean
  }
  swingPause: OfSide & { frame: number; next: number; wait: number }
  super: OfSide & { who: FighterId; kit: FighterId; x: number; name?: string }
  charge: OfSide & { x: number; look: string; time: number }
  grow: OfSide & At & { kit: FighterId; id: MoveId }
  hit: HitEvent
  block: At & OfSide & { by: number; kind: Force; dir: number; move: string | null }
  parry: At & OfSide & { by?: number; move?: string | null; tech?: boolean; read?: 'new' | 'known' }
  miss: At & OfSide
  throw: At & OfSide
  combo: OfSide & { hits: number; dmg?: number }
  dash: OfSide & { x: number; dir: number }
  jump: OfSide & { x: number; wall: boolean }
  land: OfSide & { x: number; heavy?: boolean; fall?: boolean }
  slam: At & OfSide & { power: number }
  wall: At & OfSide & { dir: number }
  tow: OfSide & { from: number; by: number }
  haul: OfSide & { x: number; face: number; reach: number; hot: boolean }
  shot: At &
    OfSide & { look: string; hot: boolean; dir: number; signature: boolean; ball?: boolean; r?: number; sent?: boolean }
  burst: At & { look: string; small?: boolean; ball?: boolean; why?: string; dir?: number }
  vanish: OfSide & { x: number; dir: number; hot: boolean }
  appear: OfSide & { x: number; from: number; dir: number; hot: boolean }
  statue: OfSide & { x: number; face: number; hot: boolean }
  crumble: OfSide & { x: number; face: number; why: string; hot: boolean }
  petrify: At & OfSide & { by: number; from: number; time: number; hot: boolean }
  chip: At & OfSide & { dir: number }
  mark: OfSide & { x: number; id: number; hot: boolean }
  drop: OfSide & { x: number; id: number; hot: boolean; time: number }
  crash: At & OfSide & { id: number; hot: boolean; on: string }
  coals: OfSide & { x0: number; x1: number; face: number; hot: boolean; lit: number; time: number }
  quench: OfSide & { x0: number; x1: number; hot: boolean; why: string }
  scorch: OfSide & { by: number; x: number; dir: number; hot: boolean; dmg?: number; lies?: boolean; left?: number }
  cinema: OfSide & { id: string; x: number; face: number; len: number }
  cinemaEnd: OfSide & { id: string; tech?: boolean; own?: boolean }
  cue: { name: string; x: number; again?: boolean }
  replay: { on: boolean }
  ui: { name: string }
}
export type EventName = keyof EventMap
export type Listener<K extends EventName> = (data: EventMap[K], name: K) => void
export type AnyEvent = EventMap[EventName]
export type GameEvent = { [K in EventName]: [name: K, data: EventMap[K]] }[EventName]
export type HeardEvent = { [K in EventName]: [data: EventMap[K], name: K] }[EventName]
export type TapedEvent = { [K in EventName]: { t: number; name: K; data: EventMap[K] } }[EventName]
export type Sender = Pick<Events, 'send'>

export interface Events {
  on<K extends EventName>(name: K, fn: Listener<K>): () => boolean
  on(name: '*', fn: (...event: HeardEvent) => void): () => boolean
  send<K extends EventName>(name: K, data: EventMap[K]): void
  tape(on: boolean): void
  at(t: number): void
  log: TapedEvent[]
}
type Observer = (...event: HeardEvent) => void
type Subscription<K extends EventName> = [K, Listener<K>] | ['*', Observer]

function wildcard<K extends EventName>(pair: Subscription<K>): pair is ['*', Observer] {
  return pair[0] === '*'
}

function subscribe<T>(channel: Set<T>, fn: T) {
  channel.add(fn)
  return () => channel.delete(fn)
}

function heard<K extends EventName>(name: K, data: EventMap[K]): HeardEvent
function heard(name: EventName, data: AnyEvent): [AnyEvent, EventName] {
  return [data, name]
}

export function named(...event: HeardEvent): GameEvent
export function named(data: AnyEvent, name: EventName): [EventName, AnyEvent] {
  return [name, data]
}

function entry<K extends EventName>(t: number, name: K, data: EventMap[K]): TapedEvent
function entry(t: number, name: EventName, data: AnyEvent) {
  return { t, name, data }
}

export function createEvents(): Events {
  const all: { [K in EventName]?: Set<Listener<K>> } = {},
    observers = new Set<Observer>(),
    log: TapedEvent[] = []
  let taping = false,
    clock = 0
  return {
    on<K extends EventName>(...pair: Subscription<K>) {
      if (wildcard(pair)) return subscribe(observers, pair[1])
      const [name, fn] = pair
      const channel = all[name] ?? new Set<Listener<K>>()
      if (!all[name]) Object.assign(all, { [name]: channel })
      return subscribe(channel, fn)
    },
    send<K extends EventName>(name: K, data: EventMap[K]) {
      if (taping) log.push(entry(clock, name, data))
      const local: Set<Listener<K>> | undefined = all[name]
      if (local) for (const fn of local) fn(data, name)
      if (observers.size) {
        const event = heard(name, data)
        for (const fn of observers) fn(...event)
      }
    },
    tape(on: boolean) {
      taping = on
      if (on) log.length = 0
    },
    at(t: number) {
      clock = t
    },
    log,
  }
}
export type { At }
export type { OfSide }
