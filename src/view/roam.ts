// @ts-nocheck
import { clamp, lerp } from '../math.ts'
import { Gait, mocapWardrobe, rigWardrobe } from '../anim/roam/gait.ts'
import { skeleton } from '../../ranger/skeleton.ts'
import { floorAt } from '../game/roam.ts'
import { second } from './skills.ts'

const SCENE = /^(cinema|held)$/,
  STANDS = /^(idle|walk|crouch)$/
const ease = (x) => x * x * (3 - 2 * x)

export function walk(h, man, f, { a, df, dt, real, foe = null }) {
  if (SCENE.test(f.state)) f = Object.create(f, { state: { value: 'idle' } })
  if (h.face !== 1) {
    if (h.face) h.anim.flip()
    h.face = 1
  }
  if (!h.roams) {
    const wear = h.mocap ? mocapWardrobe(h.anim) : rigWardrobe(h.body.skeleton || skeleton)
    h.roams = { gait: new Gait(wear), wear, w: STANDS.test(f.state) ? 1 : 0, went: 0 }
  }
  const own = h.roams,
    { body } = h,
    p = { x: 0, y: lerp(f.prevY, f.y, a), ...second(h.choose(h, f, a, df, foe, 0), f, h.anim.clips) }
  p.x = 0
  own.w = clamp(own.w + (STANDS.test(f.state) ? real / 0.3 : -real / 0.11))
  own.gait.step(real, man.speed, own.wear.leg, man)
  own.went += man.speed * dt
  h.clip = p.name
  h.place = 0
  h.anim.lane = 0
  body.lane?.(0)
  h.anim.play({ look: 0, ...p, df, dt, x: 0 })
  h.seen = true
  const w = ease(own.w)
  if (h.mocap) own.wear.wear(own.gait, h.anim.P, h.anim.D, w)
  else own.wear.wear(own.gait, h.anim.rig, w)
  body.went = own.went
  body.shape?.(f, 1, a, dt, df, 0, false)
  body.put(0)
  h.x = man.x
  const g = body.group
  g.position.set(man.x, man.y, man.z)
  g.rotation.y = man.yaw
  g.userData.floor = floorAt(man.x, man.z)
  if (body.shape) body.setPose(dt, real)
  else body.setPose(h.anim.rig, 1, dt)
  g.updateMatrixWorld(true)
}
export function settle(h) {
  const g = h.body.group
  g.rotation.y = 0
  g.position.y = g.position.z = 0
  g.userData.floor = 0
  g.visible = true
  h.body.went = undefined
  if (h.roams) h.roams.w = 1
}

const spring = (s, to, dt, w) => {
  const n = Math.max(1, Math.ceil(dt / 0.008)),
    h = dt / n
  for (let i = 0; i < n; i++) {
    s.v += ((to - s.x) * w * w - 2 * w * s.v) * h
    s.x += s.v * h
  }
  return s.x
}
export function createEye(cam) {
  const X = { x: 0, v: 0 },
    Y = { x: 0, v: 0 },
    Z = { x: 0, v: 0 },
    D = { x: 0, v: 0 }
  let me = null,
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
    look(real) {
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
