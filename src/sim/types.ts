export type Span = [from: number, to: number]
export type Box = [x0: number, y0: number, x1: number, y1: number]
export type Level = 'high' | 'mid' | 'low' | 'over' | 'floor'
export type Force = 'light' | 'solid' | 'lash' | 'heavy' | 'crush'
export type FighterId = string
export type MoveId = string
export type Facing = number

export interface Impact {
  level: Level
  kind: Force
  dmg: number
  stop: number
  stun: number
  guard: number
  push: number
  j?: number
  hop?: number
  haul?: number
  bounce?: number
  trip?: Span | null
  launch?: Span
  slam?: Span
  wall?: boolean
  spin?: boolean
  noKill?: boolean
}

export interface Hit extends Impact {
  from: number
  to: number
  box: Box
  meet?: number
  hold?: boolean
  cinema?: string | null
  fit?: number | Record<FighterId, number>
}

export interface Shot extends Omit<Impact, 'level'> {
  level?: Level
  at: number
  x: number
  y: number
  v: number
  r: number
  life: number
  look: string
  ball?: boolean
  climb?: [height: number, speed: number] | null
  ahead?: number
  tough?: number
  signature?: boolean
  sent?: Partial<LiveShot> | null
}

export interface LiveShot extends Shot {
  side: number
  who: FighterId
  hot: boolean
  prevX: number
  dir: Facing
  t: number
  id: number
  source?: string
  gone?: boolean
  past?: boolean
}

export interface Drop extends Impact {
  mark: number
  at: number
  fall: number
  wide: number
}

export interface LiveDrop extends Drop {
  side: number
  who: FighterId
  hot: boolean
  x: number
  y: number
  prevY: number
  t: number
  k: number
  of: Drop
  by: number
  id: number
  gone?: boolean
  past?: boolean
}

export interface StatuePlan {
  at: number
  life: number
  stun: number
  tough?: number
}

export interface Statue extends StatuePlan {
  side: number
  x: number
  prevX: number
  to: number
  face: Facing
  hot: boolean
  t: number
  clear: boolean
}

export interface CoalsPlan {
  at: number
  from: number
  to: number
  lit: number
  life: number
  touches: number
  dmg: number
  stun: number
}

export interface Coals extends CoalsPlan {
  side: number
  hot: boolean
  x0: number
  x1: number
  t: number
  left: number
  wait: number
}

export interface Move {
  id: MoveId
  clip: string
  hot: boolean
  hits: Hit[]
  shots: Shot[]
  total: number
  name?: string
  motion?: string
  chain?: MoveId[]
  next?: MoveId
  one?: MoveId
  each?: boolean
  keep?: [at: number, id: MoveId] | null
  charged?: Move
  step?: number
  pace?: [from: number, to: number, speed: number][]
  drive?: [from: number, to: number, speed: number][]
  loose?: [from: number, to: number, height: number][]
  duck?: [from: number, to: number, height: number][]
  drops?: Drop[]
  statue?: StatuePlan
  reads?: Span
  then?: [at: number, id: MoveId]
  answers?: boolean
  follows?: boolean
  coals?: CoalsPlan
  rise?: [at: number, up: number, forward: number]
  dive?: [at: number, forward: number, down: number]
  armor?: [from: number, to: number, blows: number, against?: Force]
  invulnerable?: Span
  gone?: Span
  behind?: number
  lash?: Span
  low?: boolean
  leap?: boolean
  chase?: boolean
  air?: boolean
  special?: boolean
  super?: boolean
  signature?: boolean
  grab?: boolean
  firm?: boolean
  whole?: boolean
  again?: boolean
  evade?: boolean
  quake?: boolean
  quakeAt?: number
  near?: number
  lag?: number
  cost?: number
  hand?: number
  retreat?: number
  at?: Span
  reach?: number
  dmg?: number
  cinema?: string
  noKill?: boolean
}
export type MoveDraft = Omit<Move, 'id' | 'clip' | 'hot' | 'hits' | 'shots'> &
  Partial<Pick<Move, 'id' | 'clip' | 'hot' | 'hits' | 'shots'>>

export interface Kit<M = Move> {
  name: string
  walk: number
  back: number
  start: number
  dash: number
  dashF: number
  backF: number
  jump: number
  drift: number
  gravity: number
  wide: number
  tall: number
  low: number
  chin: number
  weight: number
  hp: number
  throwReach: number
  wallJump?: boolean
  front?: number
  presentation?: string
  moves: Record<MoveId, M>
}
export type KitDraft = Kit<MoveDraft>
export type Kits = Record<FighterId, Kit>

interface SceneEnd {
  own?: number
  gap: number
  lie?: boolean
  fall?: Span
  y?: number
}
export interface ScenePlan {
  len: number
  hits: [at: number, share: number][]
  end: SceneEnd
  tech?: number
}
export type ScenePlans = Record<string, ScenePlan>

export interface Finisher {
  id: string
  name: string
  keys: string[]
}

export type FighterState =
  | 'idle'
  | 'walk'
  | 'crouch'
  | 'dash'
  | 'backdash'
  | 'squat'
  | 'jump'
  | 'land'
  | 'attack'
  | 'guard'
  | 'hit'
  | 'float'
  | 'wall'
  | 'down'
  | 'rise'
  | 'daze'
  | 'held'
  | 'cinema'
export type Phase = 'off' | 'ready' | 'fight' | 'ending' | 'daze' | 'finisher' | 'between'

export interface Stroke {
  hand: number
  span: number
  origin: number
  total: number
  serial: number
  entry: number
  linked: boolean
  at: number
  compact: boolean
  impact: number
}

export interface Rules {
  fighters?: Kits
  meets?: boolean
  scenes?: ScenePlans
}
export interface MatchOptions extends Rules {
  rounds?: number
  time?: number
  training?: boolean
  hp?: [number, number]
  finishers?: boolean
  guidedFinish?: boolean
}

export interface RunningScene {
  id: string
  t: number
  len: number
  by: number
  dmg: number
  firm?: boolean
  x: number
  face: Facing
  gap: number
  k: number
  scale: number
}
