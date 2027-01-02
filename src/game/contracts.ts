import type { Audio } from '../audio/index.ts'
import type { CinemaWorld } from '../cinema/scene.ts'
import type { Cinema } from '../cinema/index.ts'
import type { Events } from '../events.ts'
import type { Fighter } from '../sim/fighter.ts'
import type { Match } from '../sim/match.ts'
import type { MatchOptions } from '../sim/types.ts'
import type { UI } from '../ui/index.ts'
import type { World } from '../view/world.ts'
import type { createArenas } from './arenas.ts'
import type { Input } from './input.ts'
import type { ArcadeHost } from './online.ts'
import type { Memory, Bookmark } from './settings.ts'
import type { createShots } from './shots.ts'
import type { createBoxes } from './training.ts'
import type { Visit } from './visits.ts'

export interface Controller {
  read(self: Fighter, other: Fighter, match: Match): number
}

export interface Bout {
  who: string[]
  rules?: MatchOptions
  hands?: (Controller | null)[]
  free?: boolean
  floor?: boolean
}

type Support<T, K extends keyof T, Extra extends keyof T> = Pick<T, K> & Partial<Pick<T, Extra>>

export type GameInput = Support<
  Input,
  'active' | 'together' | 'device' | 'deviceFor' | 'read' | 'label' | 'keys' | 'touch' | 'change' | 'clear',
  'rumble' | 'update' | 'on' | 'shake'
>

export type GameAudio = Partial<
  Pick<Audio, 'muted' | 'music' | 'slow' | 'arena' | 'ahead' | 'volume' | 'setMuted' | 'update'>
>

export interface GameUI extends Support<
  UI,
  'open' | 'lobby' | 'result' | 'versus',
  | 'onAction'
  | 'warm'
  | 'rest'
  | 'letters'
  | 'arena'
  | 'set'
  | 'rate'
  | 'toast'
  | 'update'
  | 'floor'
  | 'call'
  | 'close'
  | 'coach'
  | 'held'
  | 'corners'
  | 'cover'
  | 'drill'
  | 'finishers'
  | 'hush'
  | 'letterbox'
  | 'opponent'
  | 'pause'
  | 'profile'
  | 'prompt'
  | 'resultLine'
  | 'school'
  | 'search'
  | 'select'
  | 'skip'
  | 'title'
  | 'training'
> {
  hud: Support<UI['hud'], 'show' | 'set' | 'combo', 'fresh' | 'gone'>
  touch?: Pick<UI['touch'], 'show' | 'on'>
}

type GameStage = Omit<CinemaWorld['stage'], 'crowd'> & Pick<World['stage'], 'slam' | 'wall'>

export interface GameWorld
  extends
    Omit<CinemaWorld, 'stage' | 'reset' | 'blood'>,
    Support<
      World,
      'room' | 'laying' | 'blood' | 'reset' | 'enter' | 'update' | 'wander' | 'render',
      | 'roster'
      | 'light'
      | 'harden'
      | 'deepen'
      | 'kindle'
      | 'open'
      | 'preparePair'
      | 'cancelPair'
      | 'soon'
      | 'thin'
      | 'hold'
      | 'melt'
      | 'arrive'
      | 'sketch'
      | 'ahead'
      | 'size'
      | 'where'
      | 'listen'
      | 'awaited'
      | 'others'
    > {
  stage: GameStage | (GameStage & { crowd(name: string, amount: number): void })
  fx: CinemaWorld['fx'] & Pick<World['fx'], 'clear' | 'shots' | 'block' | 'parry' | 'wall' | 'burst'>
  guests?: World['guests'] | null
}

export interface GameOptions {
  world: GameWorld
  shots?: ReturnType<typeof createShots>
  ui: GameUI
  audio: GameAudio
  events: Events
  host?: ArcadeHost | null
  visit?: Visit | null
  input?: GameInput
  memory?: Memory
  page?: { readonly hidden: boolean; addEventListener(name: 'visibilitychange', onChange: () => void): void } | null
  cinema?: Cinema | null
  bookmark?: Bookmark
  reload?: () => void
}

export interface GameSession extends Pick<GameWorld, 'cancelPair' | 'melt' | 'soon'> {
  preparePair?: World['preparePair']
  host: ArcadeHost | null
  visit: Visit | null
  roster: string[]
  readonly match: Match
  readonly pair: string[]
  readonly free: boolean
  readonly size: number
  readonly bookmark: Bookmark
  readonly arenas: ReturnType<typeof createArenas>
  paused: boolean
  intro: boolean
  settled(): void
  idle(who: () => string[]): void
  reload(): void
  begin(options: Bout): void
  alone(): Promise<void>
  tap(side: number, bit: number): void
}

export interface FlowOptions extends Pick<GameOptions, 'ui' | 'audio' | 'events'> {
  game: GameSession
  input: GameInput
  memory: Memory
  shots: ReturnType<typeof createShots>
  boxes: ReturnType<typeof createBoxes>
  cinema: Cinema
  face: (side: number) => number | undefined
  score?: (value: number) => void
}
