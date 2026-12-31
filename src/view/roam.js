// The picture of the hall while nobody fights: bodies that walk any way they like, and a camera that goes along with me.
import { clamp, lerp } from '../math.js'
import { Gait, mocapWardrobe, rigWardrobe } from '../anim/roam/gait.js'
import { skeleton } from '../../ranger/skeleton.js'
import { floorAt } from '../game/roam.js'
import { second } from './skills.js'

const SCENE = /^(cinema|held)$/, STANDS = /^(idle|walk|crouch)$/
const ease = (x) => x * x * (3 - 2 * x)

/* One body at its place in the hall. man: { x, y, z, yaw, speed, turn, dance }, f: the fighter of the match that plays its blows, a: how far between two steps.
   While that one stands, the body wears the gait, and a blow melts out of it and back into it */
export function walk(h, man, f, { a, df, dt, real, foe = null }) {
  if (SCENE.test(f.state)) f = Object.create(f, { state: { value: 'idle' } })
  if (h.face !== 1) { if (h.face) h.anim.flip(); h.face = 1 }
  if (!h.roams) {
    const wear = h.mocap ? mocapWardrobe(h.anim) : rigWardrobe(h.body.skeleton || skeleton)
    h.roams = { gait: new Gait(wear), wear, w: STANDS.test(f.state) ? 1 : 0, went: 0 }
  }
  const own = h.roams, { body } = h, p = { x: 0, y: lerp(f.prevY, f.y, a), ...second(h.choose(h, f, a, df, foe, 0), f, h.anim.clips) }; p.x = 0
  own.w = clamp(own.w + (STANDS.test(f.state) ? real / .3 : -real / .11)); own.gait.step(real, man.speed, own.wear.leg, man); own.went += man.speed * dt
  h.clip = p.name; h.place = 0; h.anim.lane = 0; body.lane?.(0); h.anim.play({ look: 0, ...p, df, dt, x: 0 }); h.seen = true; const w = ease(own.w)
  if (h.mocap) own.wear.wear(own.gait, h.anim.P, h.anim.D, w); else own.wear.wear(own.gait, h.anim.rig, w)
  body.went = own.went; body.shape?.(f, 1, a, dt, df, 0, false); body.put(0); h.x = man.x; const g = body.group; g.position.set(man.x, man.y, man.z); g.rotation.y = man.yaw; g.userData.floor = floorAt(man.x, man.z)
  if (body.shape) body.setPose(dt, real); else body.setPose(h.anim.rig, 1, dt); g.updateMatrixWorld(true)
}
// back into the lane of a fight
export function settle(h) { const g = h.body.group; g.rotation.y = 0; g.position.y = g.position.z = 0; g.userData.floor = 0; g.visible = true; h.body.went = undefined; if (h.roams) h.roams.w = 1 }

// Follows softly from the front, a little above. It never leaves the hall: near its wall the camera stays and looks further down
const spring = (s, to, dt, w) => { const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * w * w - 2 * w * s.v) * h; s.x += s.v * h } return s.x }
export function createEye(cam) {
  const X = { x: 0, v: 0 }, Y = { x: 0, v: 0 }, Z = { x: 0, v: 0 }, D = { x: 0, v: 0 }; let me = null, fresh = true
  const far = () => { const asp = cam.aspect; return asp < .8 ? 9.8 : asp < 1.2 ? 6.6 : 5.7 }          // held upright there has to be room for somebody beside me
  return {
    cut(man) { me = man; fresh = true }, follow(man) { me = man },
    look(real) {
      const tall = cam.aspect < .8, fov = tall ? 48 : 38, to = [me.x + (me.vx || 0) * .28, me.y, me.z + (me.vz || 0) * .12]; if (fresh) { fresh = false; [X, Y, Z].forEach((s, i) => { s.x = to[i]; s.v = 0 }); D.x = far(); D.v = 0 }
      const x = clamp(spring(X, to[0], real, 4.6), -11.6, 11.6), y = spring(Y, to[1], real, 5), z = spring(Z, to[2], real, 4.6), d = spring(D, far(), real, 3), ez = Math.min(z + d, 12.1), near = z + d - ez
      return { eye: [x * .985, y + 1.92 + near * .32, ez], at: [x, y + (tall ? .5 : .98), z], fov, roll: 0 }
    },
  }
}
