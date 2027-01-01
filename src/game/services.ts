import type { EventMap } from '../events.ts'
import type { Match } from '../sim/match.ts'
import type { LiveShot } from '../sim/types.ts'
import type { CastMember, FreeMember } from '../fighter/cast.ts'
import type { SoundStage } from '../audio/place.ts'
import type { World } from '../view/world.ts'
import type { SceneOverrides } from '../cinema/overrides.ts'
export type { World }
import type { Director } from '../view/camera.ts'
import type * as THREE from 'three'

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
interface GameStage extends SoundStage {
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
type FreeBody = FreeMember['body']
type StandIn = Partial<FreeBody> & Pick<FreeBody, 'group' | 'where' | 'hurt'>
interface Voice extends Omit<FreeMember, 'body'> {
  body: StandIn
}
export type CinemaMember = CastMember | Voice
export interface SceneWorld {
  scene: THREE.Scene
  gl?: THREE.WebGLRenderer
  director: Director
  cast: CinemaMember[]
  post?: World['post'] | null
  stage: GameStage
  fx: Effects
  mocap: boolean
  hasMage?: boolean
  recorded?: boolean
  taped?: boolean
}
