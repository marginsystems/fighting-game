import type { EventMap, Events } from '../events.ts'
import type { Match } from '../sim/match.ts'
import type { LiveShot } from '../sim/types.ts'
import type { World } from '../view/world.ts'
import type { SceneOverrides } from '../cinema/overrides.ts'
export type { World }
import type { Director } from '../view/camera.ts'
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
  over: SceneOverrides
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
