import type { Action as Button, Device, KeyMap } from '../game/keys.ts'
import type { Profile } from '../game/online.ts'
import type { Ran } from '../game/rate.ts'
import type { Setting, Settings } from '../game/settings.ts'
import type { FrameData } from '../sim/frames.ts'

export interface Training {
  drill: 'all' | '1' | '2' | '3' | '4' | '5' | 'off'
  dummy: 'stand' | 'crouch' | 'jump' | 'throw' | 'replay' | 'fight'
  guard: 'never' | 'after' | 'always' | 'mixed'
  refill: boolean
  meter: boolean
  boxes: boolean
  numbers: boolean
}

export type Labels = Record<string, string>
export interface UIConfig extends Settings, Training {
  combos: readonly string[]
  online: boolean
  ran: Ran | null
  size: number
  light: boolean
  slow: boolean
  lasts: boolean
  keys: KeyMap[]
  pad: Labels
  touch: Labels
}

export interface Selection {
  p1?: string
  p2?: string
  mode?: string
  mirror?: boolean
}

export interface Connection {
  mode: 'join' | 'create'
  code?: string
}

type Command =
  | 'pause'
  | 'resume'
  | 'restart'
  | 'reset'
  | 'record'
  | 'rematch'
  | 'title'
  | 'select'
  | 'school'
  | 'skip'
  | 'hint'
  | 'moves'
  | 'settings'
  | 'renew'
  | 'light'
  | 'resumeDrill'
  | 'watchLesson'
  | 'continueFight'
  | 'freePractice'
  | 'applyLesson'
  | 'changeStudent'
  | 'find'
  | 'spar'
  | 'world'
  | 'friend'
  | 'refuse'
  | 'cancelOnline'
  | 'continueOnline'
  | 'editProfile'

export type Action =
  | [what: Command]
  | [what: 'play', data: { mode: string }]
  | [what: 'lesson' | 'arena' | 'meet' | 'finisher', data: { id: string }]
  | [what: 'hover' | 'pick', data: Selection & { p1: string; side?: number }]
  | [what: 'back', data: { from: string }]
  | [what: 'touch', data: { held: number }]
  | [what: 'saveFighter', data: { fighter: string }]
  | [what: 'connect', data: Connection]
  | [what: 'set', data: { name: Setting; value: Settings[Setting] }]
  | [what: 'train', data: { name: keyof Training; value: Training[keyof Training] }]
  | [what: 'bind', data: { player: number; button: Button; code: string }]

export type Act = (...args: Action) => void

export type Seat = number | 'p1' | 'p2'
export interface HudPlayer {
  who: string
  name: string
  role?: string
  key?: string
  hp: number
  meter: number
  wins: number
}
export interface HudState {
  time: number | null
  round?: number
  training?: boolean
  localSide?: number
  p1: HudPlayer
  p2: HudPlayer
}

export interface CallData {
  side?: Seat
  n?: number
  name?: string
  who?: string
  text?: string
}

export interface ArenaState {
  here: string
  wish: string | null
  share: number
}

export interface CornerRow {
  id: string
  keys: string[]
}

export interface FloorTag {
  id: string
  name: string
  near: boolean
  away: boolean
  hot: boolean
  cpu?: boolean
  at?: number[]
}

export interface SearchSign {
  what: 'search' | 'lost' | 'room' | 'found'
  name: string
  seconds: number
}

export interface FloorDisplay {
  head: string
  tip: string
  what: string
  action?: 'search' | 'find' | 'join'
  id: string
  name: string
  text: string
  goal?: string
  room?: boolean
  long?: boolean
  tags: FloorTag[]
}

export interface DrillProgress {
  who: string
  face: number
  index: number
  at: number
  of: number
  note: string
  won: boolean
  device?: Device
}

export interface Passed {
  id: string
  attempts: number
}

export interface Coach extends Passed {
  state: string
  name: string
  wins: number
  speed: number
  line: string
  why: string
}

export interface Topic {
  id: string
  name: string
  why: string
}

export interface School {
  lessons?: readonly Topic[]
  passed?: Passed | null
  cleared?: string[]
  applied?: string[]
  resume?: boolean
  ladder?: boolean
  who?: string
}

export interface Pause {
  who?: string
  training?: boolean
  online?: boolean
  searching?: boolean
  room?: boolean
  device?: Device
}

export interface Lobby {
  fighter?: string
  profile?: Profile | null
  status?: string
  code?: string
  invite?: string | null
  message?: string
  leaving?: boolean
  friend?: boolean
}

export type VersusPlayer = string | { who: string; name?: string; line?: string }
export interface Matchup {
  hold?: number
  ladder?: { fight: number; total: number } | null
}

export interface FinisherOptions {
  face?: number
  player?: number
  device?: Device
  time?: number
  restore?: boolean
  teach?: boolean
}

export type TrainingFrame = Partial<FrameData> & { who: string; foe?: string; recover?: number }

export interface Advice {
  id: string
  text: string
  why: string
}

export interface Result {
  who: string
  winner?: string
  winnerSide: number
  title?: string
  line?: string
  rounds: number[]
  names: string[]
  rows: [label: string, p1: number, p2: number][]
  streak?: number
  best?: number
  at?: number
  online?: boolean
  alone?: boolean
  public?: boolean
  ladder?: string
  hall?: boolean
  next?: string
  note?: string
  lesson?: string
  practice?: string
  tip?: Advice | null
}
