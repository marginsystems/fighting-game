import type { HitEvent } from '../events.ts'
import type { CastMember } from '../fighter/cast.ts'
import type { Post } from './post.ts'
import type { Vec3 } from '../math.ts'
import type { Camera } from 'three'
import type { Vector3 } from 'three'
import type { Events } from '../events.ts'
import * as THREE from 'three'
import { clamp } from '../math.ts'

const POWER = { light: 0.42, solid: 0.72, heavy: 1.08, crush: 1.35, lash: 0.5 }

export class Feel {
  private readonly w: {
    cast: (Pick<CastMember, 'face' | 'anim'> & Partial<Pick<CastMember, 'body'>>)[]
    post: { u: Pick<Post['u'], 'uBlow' | 'uBlowAt'> }
  }
  declare at: Vec3
  declare v: Vector3
  declare zoom: number
  declare split: number
  declare lines: number
  declare flash: number
  screen?: [number, number]
  constructor(world: Feel['w']) {
    this.w = world
    this.v = new THREE.Vector3()
    this.clear()
  }
  clear(): void {
    this.zoom = this.split = this.lines = this.flash = 0
    this.at = [0, 1, 0]
    this.apply(0)
  }

  listen(events: Events): void {
    const w = this.w,
      cast = w.cast,
      back = (e: Pick<HitEvent, 'dir'>, side: number) => ((e.dir || 1) * (cast[side].face || 1) < 0 ? 1 : -1),
      swap = (e: HitEvent) => ((e.combo || 0) % 2 ? 1 : -1)
    events.on('hit', (e) => {
      const p = POWER[e.kind] || 0.6,
        a = cast[e.side],
        b = cast[e.by],
        s = back(e, e.side),
        t = swap(e)
      this.at = [e.x, e.y, 0]
      const k = e.launch ? 'up' : e.slam || e.level === 'over' ? 'down' : e.level
      if (a?.body && 'jolt' in a.body)
        a.body.jolt(k, e.armor ? p * 0.3 : p, s, e.z !== undefined && Math.abs(e.z) > 0.09 ? -Math.sign(e.z) : t)
      else if (a && !e.armor) {
        a.anim.kick(
          k === 'high'
            ? {
                head: [t * 20 * p, -24 * p * s, t * 9 * p],
                neck: [t * 6 * p, -9 * p * s],
                chest: [t * 9 * p, -8 * p * s, t * 4 * p],
                waist: [t * 5 * p, -3 * p * s],
                arms: [16 * p, 12 * p],
                armsL: [20 * p, -10 * p],
                root: [-0.018 * p * s, 0],
              }
            : k === 'up'
              ? {
                  head: [t * 8 * p, -30 * p, 0],
                  neck: [0, -10 * p],
                  chest: [t * 6 * p, -17 * p, 0],
                  arms: [30 * p, 14 * p],
                  armsL: [34 * p, -12 * p],
                  legs: [14 * p, -12 * p],
                }
              : k === 'down'
                ? {
                    head: [t * 6 * p, 24 * p, 0],
                    chest: [0, 17 * p, 0],
                    root: [0, -0.07 * p],
                    arms: [-18 * p, 0],
                    armsL: [-18 * p, 0],
                  }
                : k === 'low'
                  ? {
                      turn: [t * 6 * p, 5 * p, t * 6 * p],
                      root: [-0.01 * p * s, -0.05 * p],
                      chest: [0, 7 * p, -t * 6 * p],
                      head: [0, 8 * p, 0],
                      arms: [12 * p, 8 * p],
                      armsL: [12 * p, -8 * p],
                    }
                  : {
                      chest: [t * 5 * p, 14 * p * s, 0],
                      waist: [0, 8 * p * s],
                      head: [t * 5 * p, 14 * p * s, 0],
                      root: [-0.034 * p * s, -0.022 * p],
                      arms: [-14 * p, 0],
                      armsL: [-12 * p, 0],
                    },
        )
      } else if (a) a.anim.kick({ chest: [t * 5 * p, -5 * p * s, 0], head: [t * 6 * p, -5 * p * s, 0] })
      if (b && !(b.body && 'jolt' in b.body) && !e.scene && e.move !== 'shot')
        b.anim.kick({
          chest: [-5 * p, -3 * p, 0],
          root: [-0.02 * p, -0.01 * p],
          head: [0, 4 * p, 0],
          arms: [0, 0, -0.05 * p],
          armsL: [0, 0, -0.05 * p],
        })
      const hard = clamp((p - 0.5) / 0.85)
      if (hard > 0) {
        this.zoom = Math.max(this.zoom, 0.13 + 0.36 * hard)
        this.split = Math.max(this.split, 0.08 + 0.14 * hard)
      }
      if (e.counter || e.punish || e.last || e.hot) {
        this.lines = Math.max(this.lines, e.last ? 1 : 0.8)
        this.zoom = Math.max(this.zoom, 0.52)
      }
    })
    events.on('block', (e) => {
      const p = POWER[e.kind] || 0.6,
        a = cast[e.side],
        b = cast[e.by],
        s = back(e, e.side)
      if (a && 'brace' in a.anim) a.anim.brace(p, false)
      if (a?.body && 'jolt' in a.body) a.body.jolt('block', p, s, 1)
      else
        a?.anim.kick({
          chest: [0, -9 * p * s, 0],
          head: [0, -6 * p * s, 0],
          root: [-0.03 * p * s, -0.022 * p],
          arms: [6 * p, 0, -0.07 * p],
          armsL: [6 * p, 0, -0.07 * p],
        })
      if (e.move !== 'shot' && !(b?.body && 'jolt' in b.body))
        b?.anim.kick({
          chest: [-8 * p, -5 * p, 0],
          root: [-0.03 * p, 0],
          arms: [0, 0, -0.09 * p],
          armsL: [0, 0, -0.09 * p],
        })
    })
    events.on('parry', (e) => {
      this.at = [e.x, e.y, 0]
      this.split = Math.max(this.split, 0.16)
      this.zoom = Math.max(this.zoom, 0.3)
      const guard = cast[e.side]?.anim
      if (e.read) {
        this.lines = Math.max(this.lines, e.read === 'known' ? 0.8 : 0.45)
        this.split = Math.max(this.split, 0.3)
      }
      if (!e.tech && !e.read && guard && 'brace' in guard) guard.brace(1, true)
      if (!e.read) cast[e.side]?.anim.kick({ chest: [10, 4, 0], root: [0.03, -0.02], arms: [18, 10], armsL: [18, -10] })
      if (e.move !== 'shot')
        cast[1 - e.side]?.anim.kick({
          chest: [-14, -14, 0],
          head: [0, -10, 0],
          root: [-0.05, 0],
          arms: [16, 20, -0.14],
          armsL: [16, -20, -0.14],
        })
    })
    events.on('land', (e) => {
      if (e.fall) return
      const p = e.heavy ? 1 : 0.5
      cast[e.side]?.anim.kick({
        root: [0, -0.1 * p],
        chest: [0, 15 * p, 0],
        waist: [0, 6 * p],
        head: [0, 9 * p, 0],
        arms: [-18 * p, 0],
        armsL: [-18 * p, 0],
      })
    })
    events.on('super', () => {
      this.lines = 1
    })
  }

  update(real: number, cam: Camera): void {
    this.v.set(...this.at).project(cam)
    this.screen = [clamp(this.v.x * 0.5 + 0.5, -0.2, 1.2), clamp(this.v.y * 0.5 + 0.5, -0.2, 1.2)]
    this.apply(real)
  }
  apply(real: number): void {
    const u = this.w.post.u,
      off = (x: number, t: number) => {
        const y = x * Math.exp(-real / t)
        return y < 0.004 ? 0 : y
      }
    if (!u.uBlow) return
    if (this.screen) u.uBlowAt.value.set(...this.screen)
    u.uBlow.value.set(this.zoom, this.split, this.lines, this.flash * 0.5)
    this.zoom = off(this.zoom, 0.034)
    this.split = off(this.split, 0.06)
    this.lines = off(this.lines, 0.07)
    this.flash = off(this.flash, 0.07)
  }
}
