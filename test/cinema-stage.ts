import { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import type { CinemaMember, CinemaWorld } from '../src/cinema/scene.ts'
import type { Props, Slam } from '../src/stage/options.ts'
import type { CameraTarget } from '../src/view/camera.ts'
import type { Vec3 } from '../src/math.ts'
import { classic } from '../src/cinema/scene.ts'
import { createCinema } from '../src/cinema/index.ts'
import { piecesOf } from '../src/cinema/pieces.ts'
import { createEvents } from '../src/events.ts'
import { Director } from '../src/view/camera.ts'
import { choose } from '../src/anim/choose.ts'
import { Animator } from '../src/anim/animator.ts'
import { beginMove } from '../src/sim/attack.ts'
import { Match } from '../src/sim/match.ts'
import { DT, EDGE } from '../src/sim/limits.ts'
import * as MAKO from '../src/anim/mako.ts'
import * as SABLE from '../src/anim/sable.ts'
import * as SK from '../src/fighter/sable/skeleton.ts'
import * as MK from '../src/fighter/mako/skeleton.ts'

type StandIn = ReturnType<typeof classic>
type Cuts = NonNullable<StandIn['body']['cuts']>
const opened = new WeakSet<Cuts>()
const pending = new Map<ReturnType<typeof createCinema>, Promise<void>>()
afterEach(async () => {
  try {
    for (const [cinema, done] of pending) {
      cinema.stop(0)
      await done
    }
  } finally {
    pending.clear()
  }
})

export function make(who: string, id = who, face = 0, position: Vec3 = [0, 1, 0]): StandIn {
  const body: StandIn['body'] = {
    group: new THREE.Group(),
    where: () => position,
    hurt() {},
    cuts: null,
    slice(planes = []) {
      if (!planes.length) return (body.cuts = null)
      const cuts: Cuts = {
        planes,
        pieces: [],
        land: null,
        line() {
          return this
        },
        open() {
          opened.add(this)
          return this
        },
        heal() {
          body.cuts = null
        },
      }
      body.cuts = cuts
      return cuts
    },
  }
  return {
    who,
    id,
    face,
    body,
    clock: 0,
    cycle: 0,
    mocap: false,
    anim: who === 'sable' ? new Animator(SK.skeleton, SABLE) : new Animator(MK.skeleton, MAKO),
    choose,
    bone: (name) => body.where(name),
  }
}

export const fx: CinemaWorld['fx'] = { hit() {}, slam() {}, dust() {} }
export const RULES: Partial<Record<string, [string, string, number]>> = {
  lastlight: ['sable', 'T', 1.2],
  steelmill: ['mako', 'T', 1.2],
  throwSable: ['sable', 'G', 0.85],
  throwMako: ['mako', 'G', 1],
}
export const ENDS = { cuts: 'sable', breaker: 'mako', furnace: 'mako', gears: 'sable' },
  OWN: Record<string, string> = {
    ...ENDS,
    enter_sable: 'sable',
    enter_mako: 'mako',
    win_sable: 'sable',
    win_mako: 'mako',
  }

interface Stage {
  cinema: ReturnType<typeof createCinema>
  cast: StandIn[]
  m: Match
  tick: (real: number) => void
  director: Director
  face: number
  f: Match['f'][number]
  o: Match['f'][number]
  slams: Slam[]
}
export function stage(id: string, side: number, x: number, fps = 60, props: Props = {}): Stage {
  const events = createEvents()
  const [who, move, gap] = RULES[id] || [OWN[id], null, 1.6],
    first = who || 'sable',
    cast = side
      ? [make(first === 'sable' ? 'mako' : 'sable'), make(first)]
      : [make(first), make(first === 'sable' ? 'mako' : 'sable')],
    director = new Director(),
    scene = new THREE.Scene()
  const slams: Slam[] = [],
    world: CinemaWorld = {
      cast,
      director,
      scene,
      mocap: false,
      stage: {
        props,
        slam(e = {}) {
          slams.push(e)
        },
      },
      fx,
      post: null,
    },
    m = new Match(cast[0].who, cast[1].who, events),
    cinema = createCinema({ world, events })
  m.start(1)
  m.fight()
  const f = m.f[side],
    o = m.f[1 - side],
    face = side ? -1 : 1
  f.x = f.prevX = x * face
  o.x = o.prevX = Math.min(x + gap, EDGE) * face
  f.face = face
  o.face = -face
  f.meter = 3
  let left = 0
  const tick = (real: number) => {
    const pace = m.stop > 0 ? 1 : cinema.pace
    left = Math.min(left + real * pace, DT * 5)
    while (left >= DT) {
      left -= DT
      if (cinema.own) continue
      m.step(0, 0)
    }
    const a = left / DT,
      dt = m.stop > 0 ? 0 : real * pace,
      over = (cinema.update(dt, real, m, a), cinema.over),
      still = m.stop > 0 ? 1 : a,
      spots: CameraTarget[] = []
    cast.forEach((h, i) => {
      const q = m.f[i]
      if (q.face !== h.face) {
        if (h.face) h.anim.flip()
        h.face = q.face
      }
      const override = over[i]
      assert.ok(!override?.tape)
      const p = {
        x: q.prevX + (q.x - q.prevX) * still,
        y: q.prevY + (q.y - q.prevY) * still,
        df: dt * 60,
        dt,
        ...(override || choose(h, q, still, dt * 60)),
      }
      h.anim.play({ ...p, x: p.x * q.face })
      spots.push({ x: p.x, y: p.y, vx: q.vx, vy: q.vy })
    })
    over.fix?.(cast, spots)
    director.update(real, spots[0], spots[1])
  }
  if (move) {
    beginMove(m, f, move)
    for (let i = 0; i < 400 && !cinema.active; i++) tick(1 / fps)
  } else pending.set(cinema, cinema.play(id, side, m))
  return { cinema, cast, m, tick, director, face, f, o, slams }
}

export const apart = (id: string, h: CinemaMember): boolean => {
  if (id !== 'cuts') return piecesOf(h).open
  const cuts = classic(h).body.cuts
  return !!cuts && opened.has(cuts)
}
