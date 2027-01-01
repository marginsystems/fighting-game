import type { CastMember, RecordedMember, FreeMember } from '../fighter/cast.ts'
import type { Director } from '../view/camera.ts'
import type { Post } from '../view/post.ts'
import type { SoundStage } from '../audio/place.ts'
import type { EventMap } from '../events.ts'
import type { Group } from 'three'
import type { createGears } from '../stage/gears.ts'
import type { createFurnace } from '../stage/furnace.ts'
import type { createHammer } from '../stage/hammer.ts'
import type { createFlood } from '../stage/flood.ts'
import type { createCrane } from '../stage/crane.ts'
import type { Fx } from '../fx/index.ts'
import type { Scene as StageScene, WebGLRenderer } from 'three'
import type { Again } from './again.ts'
import type { Match } from '../sim/match.ts'
import type { Force, Span } from '../sim/types.ts'
import type { Vec3 } from '../math.ts'

import type { Touch } from './touch.ts'
import type { CameraShot } from './shots.ts'
import type { TrackPlan, TrackKey } from './track.ts'
import type { Level, TakePlan } from './takes.ts'
import type { Chain, Seam, blade } from './props.ts'
import type { Crane, Hammer, Pedal, Porthole } from './machines.ts'
import type { Drops } from './drops.ts'
import type { Pieces } from './recorded_pieces.ts'

type FreeBody = FreeMember['body']
type StandIn = Partial<FreeBody> & Pick<FreeBody, 'group' | 'where' | 'hurt'>
interface Voice extends Omit<FreeMember, 'body'> {
  body: StandIn
}
export type CinemaMember = CastMember | Voice
export type CinemaFx = Partial<Fx> & Pick<Fx, 'hit' | 'slam' | 'dust'>
interface Props {
  gears?: NonNullable<ReturnType<typeof createGears>>['api']
  hammer?: NonNullable<ReturnType<typeof createHammer>>['api']
  furnace?: NonNullable<ReturnType<typeof createFurnace>>['api']
  crane?: NonNullable<ReturnType<typeof createCrane>>['api']
  flood?: NonNullable<ReturnType<typeof createFlood>>['api']
}
interface CinemaStage extends Omit<SoundStage, 'props'> {
  place?: string
  mood?(name?: string, amount?: number): void
  group?: Group
  props: Props
  crowd?(name: string, amount: number): void
  reset?(): void
  slam(e: Omit<EventMap['slam'], 'side'> & { z?: number }): void
  wall(e: { side: number; y: number; power: number }): void
}
export interface CinemaWorld {
  scene: StageScene
  director: Director
  cast: CinemaMember[]
  stage: CinemaStage
  fx: CinemaFx
  post?: Post | null
  gl?: WebGLRenderer
  mocap: boolean
  recorded?: boolean
  hasMage?: boolean
  blood?: boolean
  taped?: boolean
  skills?: { state(i: number, craft: number[]): boolean } | null
  again?: Again
  releaseCast?(): void
  reset?(m: Match): void
}

export type Knife = ReturnType<typeof blade>
export interface SceneKit {
  knife?: Knife
  knives?: Knife[]
  chain?: Chain
  seam?: Seam
  drops?: Drops
  port?: Porthole
  flask?: Crane
  hammer?: Hammer
  pedal?: Pedal
  pieces?: Pieces
  skin?: Pieces
  steel?: Pieces
  arms?: Pieces
  t?: number
  run?: number
  x?: number
  wait?: number
  one?: boolean
  two?: boolean
  up?: boolean | 'gone'
  whole?: string | null
}

export type Cut = 0 | { slide: number; gap: number; light: number }
type Actor = 'a' | 'b'

export interface Scene {
  id: string
  side: number
  m: Match
  own: boolean
  face: number
  x: number
  t: number
  dt: number
  real: number
  gap: number
  A: Touch
  B: Touch
  who: string
  foe: string
  world: CinemaWorld
  gore: number
  key: string
  kit: SceneKit
  first?: boolean
  off: number
  cutAge?: number
  sparked?: number
  next?: number
  last?: number[]
  kicked?: number[]
  free?: number
  inkFor: (sec: number) => void
  cut(k: Cut, at?: Vec3, angle?: number): void
  w(p: number[]): Vec3
  way(d: number[]): Vec3
  p(q: Actor, bone: string, off?: number[]): Vec3
  body(q: Actor): Voice['body'] | RecordedMember['body']
  cue: (name: string, x?: number, more?: { db?: number; time?: number }) => void
  mood(name: string, k: number): void
  sweat: (p: number[], d: number[], power?: number) => void
  blood: (p: number[], d: number[], power?: number) => void
  sparks: (p: number[], d: number[], amount?: number, sec?: number) => void
  hit: (p: number[], kind?: Force, power?: number, dir?: number) => void
  dust: (p: number[], power?: number, dir?: number) => void
  slam: (p: number[], power?: number) => void
  kick: (power: number, dir?: number) => void
  feel(q: Actor, name: string, k?: number): void
  xray(q: Actor, k: number, bone?: string): void
}

export function recorded(h: CinemaMember): RecordedMember {
  if (h.mocap === false) throw new Error('Expected a recorded fighter')
  return h
}

export function classic(h: CinemaMember): Voice {
  if (h.mocap || h.tape !== undefined) throw new Error('Expected a classic fighter')
  return h
}

export interface ShotMemory {
  h?: Vec3
  a?: Vec3
  z?: Vec3
  angle?: number
  from?: number
}

interface ShotFrame {
  s: Scene
  t: number
  r: number
  u: number
  real: number
  mem: ShotMemory
}
export interface FilmShot extends CameraShot {
  open?: number
  lamp?: number
  hard?: boolean
}
export type Shot = [frame: number, look: (k: ShotFrame) => FilmShot, span?: 'both']
export interface Opener {
  clip: string
  step: number
  limb: string
  from: Span
  far: number
  lift?: number
  yields?: number
}
export type Grade = Partial<
  Record<'exp' | 'sat' | 'con' | 'vig' | 'glow' | 'zoom' | 'fringe' | 'flash' | 'fade' | 'lines', number>
>
export type Sequence<T> = [frame: number, value: T, cut?: 'cut'][]
export type Cue = [frame: number, send: (s: Scene) => void]
export interface SceneSpec<T = TrackPlan> {
  a?: T
  b?: T
  len?: number
  level?: Level
  planted?: boolean
  shots: Shot[]
  move?: number
  moveAt?: number
  near?: number
  room?: Span
  glide?: Span
  dash?: Span
  stay?: boolean
  wide?: boolean
  lamp?: number
  enter?: number
  leave?: number
  melt?: number
  mood?: string
  deep?: number
  opens?: Opener
  pace?: Sequence<number>
  holds?: Span[]
  grade?: Sequence<Grade>
  cues?: Cue[]
  blows?: { at(s: Scene): Vec3; dir?: number; kind?: Force }[]
  start?(s: Scene): void
  stop?(s: Scene): void
  each?(s: Scene, t: number, real: number): void
  fix?(s: Scene, t: number): void
  stand?(s: Scene): number
}

export type RecordedSpec = SceneSpec<TakePlan>
export type SceneList = Record<string, (s: Scene) => SceneSpec | RecordedSpec>

export interface FlashFrame {
  x: number
  face: number
  w(p: number[]): Vec3
  p(bone: string, off?: number[]): Vec3
}
export interface FlashSpec<T = TrackKey[]> {
  len: number
  grade: Grade
  melt?: number
  a?: T
  look(u: number, s: FlashFrame): FilmShot
  each?(t: number, h: CinemaMember): void
}
export type RecordedFlash = FlashSpec<TakePlan>
export type FlashList = Record<string, (s: FlashFrame) => FlashSpec | RecordedFlash>
