// Turns "what the fighter is doing" into a finished pose: plays clips, melts from one into the next, keeps feet from sliding.
import { N, IX, Rig } from './rig.js'
import { Clip, makePoses } from './clip.js'
import { clamp, lerp, smooth } from '../math.js'

const ROUND = ['yaw', 'spin', 'tip', 'hy', 'cy', 'wy', 'ftR', 'ftL', 'ayR', 'ayL', 'kyR', 'kyL'].map((c) => IX[c])     // angles that may have gone all the way round
const near = (d) => d - Math.round(d / 360) * 360
// Little springs on top of every pose: what a blow does to the one who gives it and the one who takes it. [stiffness, damping], per step of the rules
const SPRING = new Map(); const spring = (list, k, z) => { for (const c of list) SPRING.set(IX[c], [k, z]) }
spring(['x'], .30, .5); spring(['y'], .33, .40); spring(['yaw', 'pitch', 'roll'], .29, .36); spring(['wy', 'wp', 'wr'], .34, .32); spring(['cy', 'cp', 'cr'], .40, .28); spring(['ny', 'np', 'nr'], .46, .28); spring(['hy', 'hp', 'hr'], .52, .26); spring(['apR', 'apL', 'ayR', 'ayL', 'kpR', 'kpL'], .34, .24); spring(['arR', 'arL'], .42, .30); spring(['hfR', 'hfL'], .5, .22)
const LOOSE = new Set(['wy', 'wp', 'wr', 'cy', 'cp', 'cr', 'ny', 'np', 'nr', 'hy', 'hp', 'hr', 'apR', 'apL', 'ayR', 'ayL', 'asR', 'asL', 'hfR', 'hfL', 'hdR', 'hdL'].map((c) => IX[c]))      // these swing a little past their goal when a pose melts into the next
const PART = { root: ['x', 'y', 'z'], turn: ['yaw', 'pitch', 'roll'], waist: ['wy', 'wp', 'wr'], chest: ['cy', 'cp', 'cr'], neck: ['ny', 'np', 'nr'], head: ['hy', 'hp', 'hr'], arms: ['apR', 'ayR', 'arR'], armsL: ['apL', 'ayL', 'arL'], legs: ['kpR', 'kpL'], hands: ['hfR', 'hfL'] }
const F = ['R', 'L'].map((s) => ({ s, x: IX['fx' + s], y: IX['fy' + s], z: IX['fz' + s], km: IX['km' + s], kr: IX['kr' + s], kp: IX['kp' + s], ky: IX['ky' + s] }))

export class Animator {
  constructor(art, lib) {
    this.rig = new Rig(art); this.poses = makePoses(lib.POSES); this.lib = lib
    this.clips = {}; for (const [n, d] of Object.entries(lib.CLIPS)) this.clips[n] = new Clip({ name: n, ...d }, this.poses)
    this.raw = new Float32Array(N); this.v = new Float32Array(this.poses.stance); this.off = new Float32Array(N); this.was = new Float32Array(N)
    this.sum = new Float32Array(N); this.push = new Float32Array(N); this.fast = new Float32Array(N); this.look = 0; this.key = null; this.age = 1; this.blend = 1; this.bx = 0; this.by = 0
    this.feet = [0, 1].map(() => ({ on: false, x: 0, z: 0, step: 0, fx: 0, fz: 0 }))
  }
  cut() { this.key = null; for (const f of this.feet) f.on = false; this.off.fill(0); this.push.fill(0); this.fast.fill(0); this.look = 0 }
  // A knock: how far each part is thrown at most, e.g. { chest: [turn, lean, tilt], head: [...], root: [x, y] }. The springs bring it back
  kick(parts) { for (const [part, list] of Object.entries(parts)) list.forEach((a, i) => { if (!a) return; const c = IX[PART[part][i]], [k, z] = SPRING.get(c) || [.3, .4]; this.fast[c] += a * k * Math.exp(z * 1.3) }) }
  swing(df) {
    for (let left = df; left > 1e-4; left -= .5) { const h = Math.min(.5, left); for (const [c, [k, z]] of SPRING) { if (!this.push[c] && !this.fast[c]) continue; this.fast[c] += (-k * k * this.push[c] - 2 * z * k * this.fast[c]) * h; this.push[c] += this.fast[c] * h; if (Math.abs(this.push[c]) + Math.abs(this.fast[c]) < 1e-4) this.push[c] = this.fast[c] = 0 } }
  }
  // The fighter turned round: the same pose, told from the other side, so that the turn itself can be drawn
  flip() {
    const v = this.v; for (const c of ['yaw', 'hy', 'ftR', 'ftL', 'ayR', 'ayL', 'kyR', 'kyL']) v[IX[c]] = 180 - v[IX[c]]
    for (const c of ['x', 'fxR', 'fxL', 'spin', 'tip', 'pitch']) v[IX[c]] *= -1
    this.push.fill(0); this.fast.fill(0)
    this.bx = -this.bx; for (const f of this.feet) { f.x *= -1; f.fx *= -1 } this.key = 'flip'
  }

  /* name: clip, t: frame (may be broken), key: a new value starts a new action, blend: frames to melt out of the old pose, df: frames passed since last time
     x, y: place in the fighter's own direction, slide: feet may slip (pushed back), look: degrees up to the eyes of the opponent, contact: moves on in this very step, a new action normally begins with the picture of the old one */
  play({ name, t, key, blend = 5, df = 1, x = 0, y = 0, slide = false, look = 0, tune, contact = false }) {
    const clip = this.clips[name]; if (!clip) throw new Error(`no clip ${name}`)
    clip.at(t, this.raw); if (tune) tune(this.raw, IX)
    if (key !== this.key) {
      if (this.key !== null && blend > 0) { for (let i = 0; i < N; i++) this.off[i] = this.v[i] - this.raw[i]; for (const i of ROUND) this.off[i] = near(this.off[i]); this.off[IX.x] += this.bx - x; this.off[IX.y] += this.by - y; for (const c of F) this.off[c.x] += this.bx - x; this.lift(x, y); this.age = contact ? df : 0; this.blend = blend } else { this.off.fill(0); this.age = 1; this.blend = 1 }
      this.key = key
    } else this.age += df
    this.bx = x; this.by = y
    const u = this.age / this.blend, k = Math.min(1, u), w = (1 - k) * (1 - k) * (1 + 2 * k), l = u > 2.4 ? 0 : Math.exp(-3.1 * u) * Math.cos(3.1 * u)
    for (let i = 0; i < N; i++) this.v[i] = this.raw[i] + this.off[i] * (LOOSE.has(i) ? l : w)
    this.plant(x, y, df, slide)
    // on top: the eyes follow the opponent, and the springs of the last knocks. They are not part of the pose, so the next clip does not start from them
    const o = this.sum; o.set(this.v); this.look += (look - this.look) * (1 - Math.exp(-.16 * df)); o[IX.hp] -= this.look * .62; o[IX.np] -= this.look * .30; o[IX.cp] -= this.look * .12
    this.swing(df); for (const c of SPRING.keys()) o[c] += this.push[c]
    this.px = x; this.py = y; return this.rig.solve(o, x, y)
  }
  // a foot that leaves the floor with this clip, or comes back to it, goes on from the place where it is now
  lift(x, y) {
    const { off, raw, v } = this
    for (const c of F) { const free = v[c.km] > .5; if (free === raw[c.km] > .5) continue; const [r, up, side, fx, fy, fz] = this.rig.leg(c.s, v); if (free) { off[c.x] = fx - x - raw[c.x]; off[c.y] = fy - y - raw[c.y]; off[c.z] = fz - raw[c.z] } else { off[c.kr] = r - raw[c.kr]; off[c.kp] = near(up - raw[c.kp]); off[c.ky] = near(side - raw[c.ky]) } }
  }
  again() { return this.rig.solve(this.sum, this.px, this.py) }

  // a foot that stands stays where it is. When the body moves on, the foot takes a small step after it
  plant(x, y, df, slide) {
    const v = this.v
    F.forEach((c, k) => {
      const f = this.feet[k], tx = x + v[c.x], tz = v[c.z]
      if (y > .02 || v[c.y] > .012 || v[c.km] > .05) { f.on = false; f.step = 0; return }
      if (!f.on || slide) { f.on = true; f.x = tx; f.z = tz; f.step = 0; return }
      const err = Math.hypot(tx - f.x, tz - f.z)
      if (f.step <= 0 && err > .085) { f.step = 1e-4; f.fx = f.x; f.fz = f.z; f.time = clamp(8 - err * 6, 4, 8) }
      if (err > .75) { f.x = tx; f.z = tz; f.step = 0 }
      if (f.step > 0) {
        f.step = Math.min(1, f.step + df / f.time); const s = smooth(0, 1, f.step); f.x = lerp(f.fx, tx, s); f.z = lerp(f.fz, tz, s); v[c.y] += Math.sin(Math.PI * f.step) * clamp(err * .22, .015, .06)
        if (f.step >= 1) f.step = 0
      }
      v[c.x] = f.x - x; v[c.z] = f.z
    })
  }
}
