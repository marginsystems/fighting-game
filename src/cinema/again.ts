import { surfaceOf } from '../fx/blows.ts'
import type { Events, HitEvent } from '../events.ts'
import type { Vec3 } from '../math.ts'
import type { Span } from '../sim/types.ts'
import type { Match } from '../sim/match.ts'
import type { SceneOverrides } from './overrides.ts'
import type { CinemaWorld, CinemaMember, Grade, FilmShot } from './scene.ts'
import type { BestView, ReplayPose, ReplayCut, Moment } from './best_view.ts'
import { isMageFrame } from '../view/replay.ts'
import { clamp, lerp, smooth } from '../math.ts'
import { bestView, bodyOf } from './best_view.ts'

interface Options {
  world: CinemaWorld
  events: Events
  lens: (real: number, view: FilmShot) => void
  grade: (look: Grade, k: number) => void
  keep: () => void
  cutBlur: () => void
  edge: number
}
interface Frame {
  T: number
  two: ReplayPose[]
}
interface Blow {
  T: number
  x: number
  y: number
  dir: number
  side: number
  e: HitEvent
  down?: number
}
interface Shot {
  c: ReplayCut
  spot: Vec3
  view: BestView
}
interface Playback {
  plan: Shot[]
  cut: number
  t: number
  hit: boolean
  fresh: boolean
  c: ReplayCut
  spot: Vec3
}
export interface Again {
  readonly on: boolean
  readonly due: boolean
  pace: number
  over: SceneOverrides
  fresh?: boolean
  view?: BestView
  now(): number
  record(df: number, held?: number): void
  ask(wanted?: boolean): void
  ready(m: Match, dt: number, real?: number): boolean
  start(): void
  next(): void
  update(dt: number): void
  stop(): void
  clear(): void
}
const KEEP = 240,
  WAIT = 14,
  WORD = 1.9,
  POOR = 4.2
export const CUTS: ReplayCut[] = [
  {
    from: -20,
    to: 9,
    cue: 'whip',
    pace: [
      [-20, 0.9],
      [-5, 0.8],
      [-1.5, 0.16],
      [5, 0.16],
      [9, 0.5],
    ],
    fov: 36,
    roll: -3,
    open: 5,
    az: [0, 14, 28, 42, 56, 68, 80],
    el: [-13, -5, 4, 14, 25],
    want: [46, -9],
  },
  {
    from: -4,
    to: 30,
    cue: 'boom',
    pace: [
      [-4, 0.4],
      [-1, 0.15],
      [7, 0.17],
      [18, 0.8],
      [30, 1],
    ],
    fov: 26,
    roll: 2,
    open: 6,
    az: [-80, -66, -52, -38, -24, -10, 4],
    el: [-9, 0, 9, 18, 28],
    want: [-36, 2],
  },
  {
    fall: true,
    from: -19,
    to: 13,
    cue: 'land',
    pace: [
      [-19, 0.9],
      [-5, 0.5],
      [0, 0.3],
      [5, 0.35],
      [13, 0.9],
    ],
    fov: 30,
    roll: -2,
    open: 5,
    az: [-70, -58, -46, -34, -22, -10, 10, 24, 38],
    el: [1, 4, 8],
    want: [-46, 2],
  },
]
const along = (k: Span[], t: number) => {
  let i = 0
  while (i < k.length - 2 && k[i + 1][0] <= t) i++
  const [a, x] = k[i],
    [b, y] = k[i + 1]
  return lerp(x, y, smooth(0, 1, clamp((t - a) / (b - a))))
}

export function createAgain({ world, events, lens, grade, keep, cutBlur, edge }: Options): Again {
  const { cast, director } = world,
    ring: Frame[] = []
  let head = 0,
    T = 0,
    blow: Blow | null = null,
    wait = 0,
    since = 0,
    run: Playback | null = null,
    of = ''
  const slot = (h: CinemaMember): ReplayPose => {
    if (h.tape) return { ...h.tape.slot(), x: 0, y: 0, face: 1, craft: [0, 0], gone: false }
    if (h.mocap === false) throw new Error('A replay needs a recorded pose')
    return {
      P: new Float32Array(h.anim.P.length * 3),
      D: new Float32Array(h.anim.P.length * 4),
      x: 0,
      y: 0,
      face: 1,
      craft: [0, 0],
      gone: false,
    }
  }
  const find = (t: number): [Frame, Frame, number] => {
    let a: Frame | null = null,
      b: Frame | null = null
    for (const r of ring) {
      if (r.T <= t && (!a || r.T > a.T)) a = r
      if (r.T > t && (!b || r.T < b.T)) b = r
    }
    a ||= b
    b ||= a
    if (!a || !b) throw new Error('Empty replay buffer')
    return [a, b, a === b ? 0 : (t - a.T) / (b.T - a.T)]
  }

  events.on('hit', (e) => {
    if (e.last && !e.scene && world.taped) blow = { T, x: e.x, y: e.y, dir: e.dir || 1, side: e.side, e: { ...e } }
  })
  const names = (h: CinemaMember) => {
    if (h.tape) return h.tape.index
    if (h.mocap === false) throw new Error('A replay needs a recorded pose')
    return h.anim.index
  }
  const again: Again = {
    get on() {
      return !!run
    },
    get due() {
      return !!(wait && blow)
    },
    pace: 1,
    over: [],
    now: () => (run ? (run.t - run.c.from) / (run.c.to - run.c.from) : 0),
    record(df: number, held = 0) {
      const who = cast.map((h) => h.id || h.who).join('/')
      if (who !== of) {
        of = who
        this.clear()
      }
      if (!world.taped || run || !cast[0].seen) return
      T += held > 0 ? held * 20 : df
      const last = ring[(head + KEEP - 1) % KEEP]
      if (last && T - last.T < 0.3) return
      const r = (ring[head] ||= { T: 0, two: cast.map(slot) })
      head = (head + 1) % KEEP
      r.T = T
      cast.forEach((h, i) => {
        const o = r.two[i]
        if (h.tape) {
          if (!isMageFrame(o)) throw new Error('Invalid mage frame')
          h.tape.keep(o)
        } else {
          if (h.mocap === false) return
          const { P, D } = h.anim
          for (let b = 0; b < P.length; b++) {
            o.P.set(P[b], b * 3)
            o.D.set(D[b], b * 4)
          }
          o.x = h.body.group.position.x
          o.y = h.body.group.position.y
        }
        o.face = h.face
        o.gone = !!world.skills?.state(i, o.craft)
      })
    },
    ask(wanted = true) {
      if (!blow || !world.taped) return
      since = 0
      if (wanted) wait = WAIT
      else blow = null
    },
    ready(m: Match, dt: number, real = dt) {
      if (!wait || !blow || run) return false
      since += real
      if (m.phase !== 'ending') {
        wait = 0
        blow = null
        return false
      }
      const f = m.f[blow.side]
      if (f.state === 'down') {
        blow.down ??= T
        wait = Math.max(0.001, wait - dt * 60)
      }
      if (wait > 0.001 || since < WORD) return false
      wait = 0
      return ring.length > 30
    },
    start() {
      const b = blow,
        plan: Shot[] = []
      if (!b) return
      let not: number[] | null = null
      for (let c of CUTS) {
        let spot: Vec3 = [b.x, b.y, 0]
        const moments: Moment[] = []
        if (c.fall) {
          if (b.down === undefined) continue
          const at = b.down - b.T
          if (!(at > 26 && at < 130)) continue
          c = { ...c, mark: at, from: c.from + at, to: c.to + at, pace: c.pace.map(([t, k]) => [t + at, k]) }
          spot = bodyOf(names(cast[b.side]), find(b.T + at)[0].two[b.side]).hips
        }
        for (let k = 0; k < 9; k++) {
          const t = c.from + ((c.to - c.from) * k) / 8,
            r = find(b.T + t)[0],
            [a, o] = [1 - b.side, b.side].map((i) => ({
              ...bodyOf(names(cast[i]), r.two[i]),
              skirt: cast[i].who === 'sable' || cast[i].id === 'ranger',
            }))
          moments.push({ t, a, b: o })
        }
        const view = bestView({
          moments,
          hit: spot,
          dir: b.dir,
          cut: { ...c, whole: b.y < 0.75 },
          aspect: Math.max(0.6, director.cam.aspect),
          edge,
          not,
        })
        not = view.way
        plan.push({ c, spot, view })
      }
      const bar = Math.min(POOR, plan.map((p) => p.view.score).sort((p, q) => q - p)[1])
      run = {
        plan: plan.filter((p) => p.view.score >= bar),
        cut: -1,
        t: 0,
        hit: false,
        fresh: false,
        spot: plan[0].spot,
        c: plan[0].c,
      }
      keep()
      events.send('replay', { on: true })
      this.next()
    },
    next() {
      const current = run,
        b = blow
      if (!current || !b) return
      const shot = current.plan[++current.cut]
      if (!shot) return this.stop()
      const { c, spot, view: best } = shot
      again.view = best
      current.c = c
      current.t = c.from
      current.hit = false
      current.spot = spot
      cutBlur()
      director.film(() => {
        const u = clamp((current.t - c.from) / (c.to - c.from)),
          view = {
            focus: spot,
            eye: best.eye(u),
            at: best.at(u),
            fov: c.fov,
            roll: c.roll * b.dir,
            open: c.open,
            hard: current.fresh,
          }
        current.fresh = false
        lens(1 / 60, view)
        return view
      }, 0)
      current.fresh = true
    },
    update(dt: number) {
      if (!run || !blow) return
      run.t += dt * 60
      if (run.t >= run.c.to) {
        this.next()
        if (!run) return
      }
      const { c } = run
      this.pace = along(c.pace, run.t)
      if (!run.hit && c.fall && c.mark !== undefined && run.t >= c.mark) {
        run.hit = true
        world.fx.dust({ x: run.spot[0], z: run.spot[2], dir: blow.dir, power: 1.1 })
        director.quake(0.6)
        events.send('cue', { name: c.cue, x: run.spot[0], again: true })
      }
      if (!run.hit && !c.fall && run.t >= 0) {
        run.hit = true
        const { e } = blow
        world.fx.hit({
          ...e,
          z: 0.1,
          power: 1.1,
          who: cast[e.side].who,
          what: surfaceOf(cast[e.side], e.level),
          again: true,
        })
        director.quake(0.45)
        events.send('cue', { name: c.cue, x: blow.x, again: true })
      }
      grade({ sat: 0.92, con: 1.12, vig: 0.42 }, 1)
      const [a, b, k] = find(blow.T + run.t)
      this.over = cast.map((_, i) => {
        const p = a.two[i],
          q = b.two[i],
          w = p.face === q.face ? k : 0
        return {
          tape: [p, q, w],
          x: lerp(p.x, q.x, w),
          y: lerp(p.y, q.y, w),
          face: p.face,
          craft: p.craft,
          gone: p.gone || q.gone,
        }
      })
    },
    stop() {
      if (!run) return
      events.send('replay', { on: false })
      run = null
      blow = null
      this.over = []
      this.pace = 1
      cutBlur()
      director.stop(0)
      this.fresh = true
    },
    clear() {
      ring.length = 0
      head = 0
      blow = null
      wait = 0
      if (run) this.stop()
    },
  }
  return again
}
