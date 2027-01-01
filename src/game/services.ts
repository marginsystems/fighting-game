import type { EventMap, Events } from '../events.ts'
import type { Match } from '../sim/match.ts'
import type { LiveShot } from '../sim/types.ts'
import type { Walker } from './roam.ts'
import type { Guest } from './floor.ts'
import type { CameraShot } from '../cinema/shots.ts'
import type { Director } from '../view/camera.ts'
import type { pairLoader } from '../fighter/roster.ts'
import type * as THREE from 'three'

export interface Audio {
  readonly muted: boolean
  readonly ready: Promise<void>
  readonly context: AudioContext | null
  wake(): void
  setMuted(on: boolean): void
  volume(kind: string, amount: number): void
  music(name?: string | null): void
  pause(on?: boolean): void
  say(name: string): void
  duck(amount?: number, seconds?: number): void
  slow(k: number): void
  update(match: Match | null, real: number, stage?: GameStage): void
  ahead(id: string): void
  arena(id: string): Promise<void>
}

interface Projection {
  active: string | null
  over: object
  own: boolean
  pace: number
  gore: number
  readonly clock: number
  scenes(): string[]
  has(id: string): boolean
  now(): object | null
  play(id: string, side: number, m: Match): Promise<unknown>
  warm(m: Match, draw: (fraction: number) => void | Promise<void>, only?: string[] | null): Promise<void>
  settle(): void
  skip(): void
  stop(blendOut?: number): void
  update(dt: number, real: number, m?: Match | null, a?: number): void
  flashing(real: number, m: Match | null): void
}
export type Cinema = Omit<Projection, 'clock' | 'warm' | 'scenes' | 'settle' | 'flashing'> &
  Partial<Pick<Projection, 'clock' | 'warm' | 'scenes' | 'settle' | 'flashing'>>

export interface Stage {
  dispose(): void
}
interface GameStage {
  slam(e: EventMap['slam']): void
  wall(e: { side: number; y: number; power: number }): void
  reset?(): void
}
interface Body {
  hurt(e: { at: number[]; dir: number; power: number; kind: string }): void
  wounds?: { warm(on: boolean): void }
  inside?: { preload(limit: number): Promise<void> }
  kindled?: boolean
}
interface Presented {
  presentation?: string
  who?: string
}
interface Effects {
  warm?(gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera): void
  clear(all: boolean): void
  shots(list: LiveShot[], a: number): void
  hit(e: EventMap['hit'] & Presented & { stormReady: boolean; power: number }): void
  block(e: EventMap['block'] & Presented): void
  parry(e: EventMap['parry'] & Presented): void
  slam(e: EventMap['slam']): void
  wall(e: EventMap['wall'] & { power: number }): void
  dust(e: { x: number; z: number; dir: number; power: number; kind: string }): void
  burst(e: EventMap['burst']): void
  shoot?(e: EventMap['shot']): void
  gore?: boolean
}
interface Ahead {
  everywhere(scene: THREE.Object3D): () => void
  lamps(scene: THREE.Scene, cam: THREE.Camera): void
  dry(f: () => void | Promise<void>): Promise<void>
  ready(said: (share: number) => void, only: null, every: number, draw: () => boolean | void): Promise<void>
  playing(): void
}
interface Guests {
  live: { readonly size: number }
  drop(): void
  clear(): void
  head(g: Guest): number[]
  most: number
}
type Loader = ReturnType<typeof pairLoader>
export interface World extends Pick<Loader, 'preparePair' | 'soon' | 'thin' | 'hold' | 'waiting'> {
  cancelPair: Loader['cancel']
  guests: Guests
  room: number
  blood: boolean
  laying: number
  awaited: boolean
  others: Guest[] | null
  readonly hasMage: boolean
  readonly recorded: boolean
  readonly taped: boolean
  roster: string[]
  harden(): Promise<void>
  kindle(): boolean
  melt(seconds?: number): void
  arrive(id: string, wanted?: () => boolean, said?: (fraction: number) => void): Promise<Stage | null>
  enter(next: Stage, id: string): void
  sketch(): void
  gl: THREE.WebGLRenderer & { drawn: number }
  scene: THREE.Scene
  stage: Stage
  fx: Effects
  director: Director
  cast: { id: string; who: string; body: Body }[]
  mocap: boolean
  light: boolean
  ahead: Ahead
  size(w: number, h: number, ratio?: number, k?: number): void
  where(side: number, bone: string): number[] | undefined
  reset(m: Match): void
  listen(events: Events): void
  update(m: Match, a: number, df: number, dt: number, real: number, over?: object): CameraShot
  wander(m: Match, me: Walker & { vx?: number }, a: number, df: number, dt: number, real: number): void
  render(target?: THREE.WebGLRenderTarget | null): void
  dispose(): void
}

export interface SceneWorld {
  scene: THREE.Scene
  gl?: THREE.WebGLRenderer
  director: Director
  cast: World['cast']
  stage: GameStage
  fx: Effects
  mocap: boolean
  hasMage?: boolean
  recorded?: boolean
  taped?: boolean
}
