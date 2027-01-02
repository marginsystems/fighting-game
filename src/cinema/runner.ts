import type { CinemaMember, Scene, SceneSpec, RecordedSpec, FlashSpec, RecordedFlash, ShotMemory } from './scene.ts'
import type { Opening } from './opener.ts'
import type { SceneClip } from './overrides.ts'
import type { TakePlan, Level } from './takes.ts'
import type { TrackPlan } from './track.ts'
import type { Span } from '../sim/types.ts'
import { Track } from './track.ts'
import { TakeTrack } from './takes.ts'
import { classic, recorded } from './scene.ts'

type SceneTrack = Track | TakeTrack | null
export interface Running extends Scene {
  d: SceneSpec | RecordedSpec
  len: number
  tracks: SceneTrack[]
  shot: number
  hold: number
  held: number
  cued: number
  blow: number
  r: number
  mem: ShotMemory
  tall?: number[] | null
  push: number
  moveAt: number
  from: number
  room?: Span | null
  go: number
  leap?: boolean
  rush?: boolean
  over?: boolean
  film(): void
  open: Opening | null
  done?: (() => void) | null
}
export interface Flash {
  side: number
  t: number
  d: FlashSpec | RecordedFlash
  key: string
}
export interface Fallen {
  i: number
  over: SceneClip
  x: number
  at: number | null
}

function isTake(plan: TrackPlan | TakePlan): plan is TakePlan {
  return Array.isArray(plan) && plan.length > 0 && 'take' in plan[0][1]
}
export function fitsCast(cast: readonly Pick<CinemaMember, 'mocap' | 'tape'>[]): boolean {
  return cast.every((h) => h.tape === undefined && h.mocap === cast[0].mocap)
}

export function install(
  h: CinemaMember,
  name: 'scene' | 'flash',
  plan: TrackPlan | TakePlan | undefined,
  m: number,
  level?: Level,
  planted?: boolean,
): SceneTrack {
  if (!plan) {
    if (h.tape === undefined) {
      if ('tracks' in h.anim) delete h.anim.tracks[name]
      else if (h.anim.overrides) delete h.anim.overrides[name]
    }
    return null
  }
  if (isTake(plan)) {
    const anim = recorded(h).anim
    const track = new TakeTrack(anim, plan, level, planted)
    anim.tracks[name] = track
    return track
  }
  const anim = h.tape === undefined ? classic(h).anim : h.anim
  const track = Array.isArray(plan)
    ? new Track(anim.poses, plan, { m })
    : new Track(anim.poses, plan.keys, { m, ...plan })
  anim.overrides[name] = track
  return track
}

export function hush(s: Running): () => void {
  const { cue, sweat, blood, sparks, hit, dust, slam, kick, inkFor, world } = s
  const quiet = () => {}
  s.cue = s.sweat = s.blood = s.sparks = s.hit = s.dust = s.slam = s.kick = s.inkFor = quiet
  s.hold = 0
  s.held = 1e9
  const muted = quietFx(world.fx)
  s.world = new Proxy(world, {
    get(target, name): unknown {
      if (name === 'fx') return muted
      return Reflect.get(target, name)
    },
  })
  return () => {
    Object.assign(s, { cue, sweat, blood, sparks, hit, dust, slam, kick, inkFor, world })
  }
}

interface Rain {
  rain?(freeze?: number, options?: { amount?: number; red?: number }): void
}
export function quietFx<T extends Rain>(fx: T): T {
  return new Proxy(fx, {
    get: (target, name) => (name === 'rain' && target.rain ? target.rain.bind(target) : () => {}),
  })
}
