import type { Play } from '../animator.ts'
import type { Span } from '../../sim/types.ts'

export interface Take {
  name: string
  n: number
  p: Float32Array
  q: Float32Array
}
export type Takes = Record<string, Take>

export interface Crouch {
  top?: number
  tilt?: number
  bow?: number
  back?: number
  arms?: number
}

export type Curve = (frame: number) => number
type Height = 'floor' | 'air' | 'low'
export interface Cue {
  take: string
  keys?: Span[]
  hit?: [start: number, peak: number, end: number]
  stay?: Span
  loop?: boolean
  gait?: [start: number, back: number]
  steady?: number
  rate?: number
  swing?: [from: number, to: number, steps: number]
  go?: boolean | 'home'
  soft?: number
  how?: Height
  rise?: Span[]
  strikes?: string[]
  each?: string[][]
  tilt?: number
  fall?: boolean
  roll?: number
  tip?: Span[]
  drag?: number
  blend?: number
  settle?: number
  afterRise?: number
  afterLow?: number
  afterSweep?: number
  afterJump?: number
  recover?: number
  turn?: Span[]
  legs?: { take: string; keys: Span[]; on?: Span[] }
  shock?: boolean
  stiff?: number
  low?: Crouch
  narrow?: number
  fist?: string
  lift?: number
  free?: boolean
}
export type Score = Record<string, Cue | Cue[]>
export interface Travel {
  long: number
  at(frame: number): [forward: number, sideways: number]
  steps: number[]
}
export interface RecordedClip extends Omit<Cue, 'take' | 'turn' | 'tip' | 'rise'> {
  name: string
  take: Take
  strikes: string[]
  map: Curve
  end: number
  rise?: Curve
  turn?: Curve
  tip?: Curve
  calm?: Curve
  rest?: number
  way: Travel
}

export type Freedom = [trunk: number, head: number, left: number, right: number]
export interface PlayTake extends Pick<Play, 'name' | 'key' | 't' | 'df' | 'blend' | 'contact' | 'look' | 'y'> {
  pic?: number
  atStrike?: boolean
  tuck?: boolean
  how?: Height
  wind?: [forward: number, vertical: number] | null
  free?: Freedom | null
  fell?: number
  steps?: boolean
}

export type Placement = [x: number, z: number, heading: number, originX: number, originZ: number]
export interface TrackSample {
  clip: RecordedClip
  take: string
  pic: number
  pic2: number
  key: string
  melt: number
  how: Height
  y: number
  go: Placement
  planted: boolean
}
export interface TakePlayerTrack {
  at(t: number): TrackSample
}
export interface SavedPose {
  P: Float32Array
  D: Float32Array
}
