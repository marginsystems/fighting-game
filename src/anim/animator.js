// Turns "what the fighter is doing" into a finished pose: plays clips, melts from one into the next, keeps feet from sliding, swings skirts and streamers.
import { N, IX, Rig } from './rig.js'
import { Clip, makePoses } from './clip.js'
import { clamp, lerp, smooth, rot, qinv, qz, qx, qmul, sub, dot } from '../math.js'

const ROUND = ['yaw', 'spin', 'tip', 'hy', 'cy', 'wy', 'ftR', 'ftL', 'ayR', 'ayL', 'kyR', 'kyL'].map((c) => IX[c])     // angles that may have gone all the way round
const near = (d) => d - Math.round(d / 360) * 360
const F = ['R', 'L'].map((s) => ({ x: IX['fx' + s], y: IX['fy' + s], z: IX['fz' + s], km: IX['km' + s] }))

export class Animator {
  constructor(art, lib) {
    this.rig = new Rig(art); this.poses = makePoses(lib.POSES); this.lib = lib
    this.clips = {}; for (const [n, d] of Object.entries(lib.CLIPS)) this.clips[n] = new Clip({ name: n, ...d }, this.poses)
    this.raw = new Float32Array(N); this.v = new Float32Array(this.poses.stance); this.off = new Float32Array(N); this.was = new Float32Array(N)
    this.key = null; this.age = 1; this.blend = 1; this.bx = 0; this.by = 0
    this.feet = [0, 1].map(() => ({ on: false, x: 0, z: 0, step: 0, fx: 0, fz: 0 }))
    this.flap = this.rig.petals.map((i) => ({ i, a: 0, v: 0, s: 0, sv: 0, need: 0 })); this.lastP = null; this.vel = [0, 0, 0]
  }
  cut() { this.key = null; this.lastP = null; for (const f of this.feet) f.on = false; this.off.fill(0) }
  // The fighter turned round: the same pose, told from the other side, so that the turn itself can be drawn
  flip() {
    const v = this.v; for (const c of ['yaw', 'hy', 'ftR', 'ftL', 'ayR', 'ayL', 'kyR', 'kyL']) v[IX[c]] = 180 - v[IX[c]]
    for (const c of ['x', 'fxR', 'fxL', 'spin', 'tip', 'pitch']) v[IX[c]] *= -1
    this.bx = -this.bx; for (const f of this.feet) { f.x *= -1; f.fx *= -1 } this.key = 'flip'; if (this.lastP) this.lastP[0] *= -1; this.vel[0] *= -1
  }

  /* name: clip, t: frame (may be broken), key: a new value starts a new action, blend: frames to melt out of the old pose, df: frames passed since last time
     x, y: place in the fighter's own direction, slide: feet may slip (pushed back) */
  play({ name, t, key, blend = 5, df = 1, x = 0, y = 0, slide = false, dt = 1 / 60, tune }) {
    const clip = this.clips[name]; if (!clip) throw new Error(`no clip ${name}`)
    clip.at(t, this.raw); if (tune) tune(this.raw, IX)
    if (key !== this.key) {
      if (this.key !== null && blend > 0) { for (let i = 0; i < N; i++) this.off[i] = this.v[i] - this.raw[i]; for (const i of ROUND) this.off[i] = near(this.off[i]); this.off[IX.x] += this.bx - x; this.off[IX.y] += this.by - y; for (const c of F) this.off[c.x] += this.bx - x; this.age = 0; this.blend = blend } else { this.off.fill(0); this.age = 1; this.blend = 1 }
      this.key = key
    } else this.age += df
    this.bx = x; this.by = y
    const u = clamp(this.age / this.blend, 0, 1), w = (1 - u) * (1 - u) * (1 + 2 * u)
    for (let i = 0; i < N; i++) this.v[i] = this.raw[i] + this.off[i] * w
    this.plant(x, y, df, slide)
    this.rig.solve(this.v, x, y); this.swing(dt)
    return this.rig
  }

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

  // hinged pieces around the hips: gravity, the pull of the hips, and thighs that push them open
  swing(dt) {
    const r = this.rig, rootI = r.ix.get('root'), P = r.p[rootI], Q = r.q[rootI], inv = qinv(Q)
    if (!this.lastP) { this.lastP = P.slice(); this.vel = [0, 0, 0]; this.lastQ = Q }
    const h = clamp(dt, 1 / 240, 1 / 30), vel = [0, 1, 2].map((i) => clamp((P[i] - this.lastP[i]) / h, -9, 9)), acc = [0, 1, 2].map((i) => clamp((vel[i] - this.vel[i]) / h, -90, 90))
    this.vel = vel; this.lastP = P.slice()
    const turn = 2 * Math.acos(clamp(Math.abs(dot4(Q, this.lastQ)), 0, 1)) / h; this.lastQ = Q
    const g = rot(inv, [-acc[0] * .10 - vel[0] * 1.1, -9.8 - acc[1] * .10 - vel[1] * 1.2, -acc[2] * .10])
    const legs = ['R', 'L'].map((s) => { const a = r.p[r.ix.get('thigh' + s)], b = r.p[r.ix.get('shin' + s)]; return { a: rot(inv, sub(a, P)), d: rot(inv, sub(b, a)) } })
    const n = dt > 1 / 45 ? 3 : 2, k = h / n
    for (const f of this.flap) {
      const b = r.bones[f.i], rest = r.rest[f.i] || [0, 0, 0, 1], out = rot(rest, [1, 0, 0]), side = rot(rest, [0, 0, 1])
      let need = -.02
      for (const l of legs) {
        const mid = [l.a[0] + l.d[0] * .45, 0, l.a[2] + l.d[2] * .45], m = Math.hypot(mid[0], mid[2]) || 1, close = (mid[0] * out[0] + mid[2] * out[2]) / m
        const s = dot(l.d, out), a = Math.atan2(s, Math.max(-l.d[1], -.2)); need = Math.max(need, a * smooth(.45, .92, close) + (close > .3 ? .02 : 0))
      }
      const go = dot(g, out), dn = -g[1], sd = dot(g, side)
      for (let j = 0; j < n; j++) {
        const want = clamp(Math.atan2(go, Math.max(dn, .5)), -.1, 2.2) * .8 + Math.min(1.1, turn * turn * .0028)
        f.v += ((want - f.a) * 95 - f.v * 9) * k; f.a += f.v * k
        if (f.a < need) { f.a = lerp(f.a, need, .75); if (f.v < 0) f.v *= -.1 }
        f.sv += ((clamp(sd * .05, -.5, .5) - f.s) * 80 - f.sv * 7) * k; f.s += f.sv * k
      }
      f.a = clamp(f.a, -.12, 2.3); r.child(b.name, qmul(qz(f.a), qx(clamp(-f.s, -.5, .5))))
    }
  }
}
const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
