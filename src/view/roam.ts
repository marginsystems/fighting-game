import type { CameraShot } from '../cinema/shots.ts'
import type { Walker } from '../game/roam.ts'
import type { CastMember } from '../fighter/cast.ts'
import { Fighter } from '../sim/fighter.ts'
import type { PerspectiveCamera } from 'three'
import { clamp, lerp, ease } from '../math.ts'
import { Gait, mocapWardrobe, rigWardrobe } from '../anim/roam/gait.ts'
import { skeleton } from '../../ranger/skeleton.ts'
import { floorAt } from '../game/roam.ts'
import { spring } from './camera.ts'
import { second, pick } from './skills.ts'

const SCENE = /^(cinema|held)$/,
  STANDS = /^(idle|walk|crouch)$/
interface WalkOptions {
  a: number
  df: number
  dt: number
  real: number
  foe: Fighter
}

export function walk(h: CastMember, man: Walker, f: Fighter, { a, df, dt, real, foe }: WalkOptions): void {
  if (SCENE.test(f.state)) {
    const idle: unknown = Object.create(f, { state: { value: 'idle' } })
    if (idle instanceof Fighter) f = idle
  }
  if (h.face !== 1) {
    if (h.face) h.anim.flip()
    h.face = 1
  }
  if (!h.roams) {
    const w = STANDS.test(f.state) ? 1 : 0
    if (h.mocap) {
      const wear = mocapWardrobe(h.anim)
      h.roams = { gait: new Gait(wear), wear, w, went: 0 }
    } else {
      const wear = rigWardrobe(h.tape ? skeleton : h.body.skeleton)
      h.roams = { gait: new Gait(wear), wear, w, went: 0 }
    }
  }
  const own = h.roams,
    { body } = h,
    p = { y: lerp(f.prevY, f.y, a), ...second(pick(h, f, a, df, foe, 0), f, h.anim.clips) }
  own.w = clamp(own.w + (STANDS.test(f.state) ? real / 0.3 : -real / 0.11))
  own.gait.step(real, man.speed, own.wear.leg, man)
  own.went += man.speed * dt
  h.clip = p.name
  h.place = 0
  if (h.mocap) h.anim.lane = 0
  if ('lane' in body) body.lane(0)
  h.anim.play({ look: 0, ...p, df, dt, x: 0 })
  h.seen = true
  const w = ease(own.w)
  if (h.mocap) h.roams?.wear.wear(own.gait, h.anim.P, h.anim.D, w)
  else h.roams?.wear.wear(own.gait, h.anim.rig, w)
  body.went = own.went
  if ('shape' in body) body.shape(f, 1, a, dt, df, 0, false)
  if ('put' in body) body.put(0)
  h.x = man.x
  const g = body.group
  g.position.set(man.x, man.y, man.z)
  g.rotation.y = man.yaw
  g.userData.floor = floorAt(man.x, man.z)
  if (h.tape) h.body.setPose(dt, real)
  else if (h.mocap) h.body.setPose(h.anim.rig, 1, dt)
  else h.body.setPose(h.anim.rig, 1, dt)
  g.updateMatrixWorld(true)
}
export function settle(h: CastMember): void {
  const g = h.body.group
  g.rotation.y = 0
  g.position.y = g.position.z = 0
  g.userData.floor = 0
  g.visible = true
  h.body.went = undefined
  if (h.roams) h.roams.w = 1
}

type Follow = Pick<Walker, 'x' | 'y' | 'z'> & { vx?: number; vz?: number }

interface Eye {
  cut(man: Follow): void
  follow(man: Follow): void
  look(this: void, real: number): CameraShot
}
export function createEye(cam: Pick<PerspectiveCamera, 'aspect'>): Eye {
  const X = { x: 0, v: 0 },
    Y = { x: 0, v: 0 },
    Z = { x: 0, v: 0 },
    D = { x: 0, v: 0 }
  let me: Follow | null = null,
    fresh = true
  const far = () => {
    const asp = cam.aspect
    return asp < 0.8 ? 9.8 : asp < 1.2 ? 6.6 : 5.7
  }
  return {
    cut(man) {
      me = man
      fresh = true
    },
    follow(man) {
      me = man
    },
    look(real: number) {
      if (!me) throw new Error('A roaming camera needs a subject')
      const tall = cam.aspect < 0.8,
        fov = tall ? 48 : 38,
        to = [me.x + (me.vx || 0) * 0.28, me.y, me.z + (me.vz || 0) * 0.12]
      if (fresh) {
        fresh = false
        ;[X, Y, Z].forEach((s, i) => {
          s.x = to[i]
          s.v = 0
        })
        D.x = far()
        D.v = 0
      }
      const x = clamp(spring(X, to[0], real, 4.6), -11.6, 11.6),
        y = spring(Y, to[1], real, 5),
        z = spring(Z, to[2], real, 4.6),
        d = spring(D, far(), real, 3),
        ez = Math.min(z + d, 12.1),
        near = z + d - ez
      return { eye: [x * 0.985, y + 1.92 + near * 0.32, ez], at: [x, y + (tall ? 0.5 : 0.98), z], fov, roll: 0 }
    },
  }
}
