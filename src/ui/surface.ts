import type { Device } from '../game/keys.ts'
import type { Profile } from '../game/online.ts'
import type { Finisher } from '../sim/types.ts'
import type {
  Act,
  ArenaState,
  CallData,
  Coach,
  CornerRow,
  DrillProgress,
  FinisherOptions,
  FloorDisplay,
  Lobby,
  Matchup,
  Pause,
  Result,
  School,
  Selection,
  TrainingFrame,
  UIConfig,
  VersusPlayer,
} from './contracts.ts'

import type { HudState, Seat } from './contracts.ts'
export interface Touch {
  readonly usable: boolean
  readonly on: boolean
  read(): number
  show(want?: boolean, force?: boolean): void
  free(left: number, top: number, right: number, bottom: number): boolean
  stop: HTMLElement
  calm(on?: boolean, reason?: string): void
  hall(value: boolean): void
  ready(bars?: number | true): void
  size(w: number, h: number): void
  dispose(): void
}
export interface HudControls {
  show(on?: boolean): void
  fresh(): void
  gone(): void
  tag(side: Seat, word: string): void
  combo(side: Seat, hits: number, damage?: number): void
  set(state: HudState): void
}
export interface UI {
  box: HTMLElement
  ready: Promise<void>
  config: UIConfig
  readonly open: string | null
  touch: Touch
  onAction: Act
  onScreen?: () => void
  lockMenu(on: boolean): void
  warm(): Promise<void>
  hud: HudControls
  update(real: number): void
  call(name: string, data?: CallData | number): Promise<void>
  hush(): void
  letterbox(on?: boolean): Promise<void>
  corners(side: number, rows: CornerRow[]): void
  prompt(text: string): Promise<void>
  toast(text: string, seconds?: number): Promise<void>
  title(data?: { best?: number }): void
  school(data?: School): void
  opponent(state: 'idle' | 'ready' | 'search'): void
  coach(data: Coach | null): void
  arena(state: ArenaState): void
  lobby(data: Lobby): void
  profile(profile: Profile | null): void
  select(data?: Selection): void
  versus: {
    (a: VersusPlayer, b: VersusPlayer, options?: Matchup): Promise<boolean>
    skip(): void
  }
  skip(on: boolean, device?: Device): void
  pause(data?: Pause): void
  moves(who: string): void
  settings(values?: Partial<UIConfig>): void
  options(values?: Partial<UIConfig>): void
  result(data: Partial<Result>): void
  resultLine(text: string): void
  set(values: Partial<UIConfig>): void
  rate(n: number | null): void
  drill(progress: DrillProgress | null): void
  floor(display: FloorDisplay | null, device: Device): void
  training(data: boolean | TrainingFrame): void
  finishers: {
    (items?: Finisher[], options?: FinisherOptions): Promise<void>
    remaining(fraction: number): void
    step(id: string, n: number, done?: boolean): void
  }
  cover(): Promise<void>
  close(): Promise<void>
  sound(state: boolean | { on: boolean }): void
  dispose(): void
}
