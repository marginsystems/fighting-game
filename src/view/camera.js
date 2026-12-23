// The camera operator. In a fight it stays calm and keeps both in the frame; a blow nudges it; scenes give it exact shots.
import * as THREE from 'three'
import { RAD, clamp, lerp, smooth, chance } from '../math.js'

const KEYS = ['yaw', 'pitch', 'd', 'fov', 'roll']
const spring = (s, to, dt, w, z = 1) => { const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let i = 0; i < n; i++) { s.v += ((to - s.x) * w * w - 2 * z * w * s.v) * h; s.x += s.v * h } return s.x }
const S = (x = 0) => ({ x, v: 0 })

export class Director {
  constructor(aspect = 16 / 9) {
    this.cam = new THREE.PerspectiveCamera(24, aspect, .1, 400); this.x = S(0); this.y = S(1.1); this.d = S(7.4); this.push = S(0); this.kickX = S(0); this.kickY = S(0); this.tilt = S(0)
    this.trauma = 0; this.t = 0; this.rand = chance(77); this.shot = null; this.mix = 0; this.now = { at: [0, 1, 0], yaw: 0, pitch: 2, d: 7.4, fov: 24, roll: 0 }; this.calm = 1; this.last = null; this.pan = [0, 0]; this.screen = [.5, .5]
  }
  reset(a, b) { this.fight(a, b, 1, true); for (const s of [this.push, this.kickX, this.kickY, this.tilt]) { s.x = 0; s.v = 0 } this.trauma = 0; this.shot = null; this.mix = 0 }

  // where the calm camera wants to be for these two
  fight(a, b, dt, now = false) {
    const asp = this.cam.aspect, tall = asp < 1, fov = tall ? 32 : 24, th = Math.tan(fov * RAD / 2), tw = th * asp
    const gap = Math.abs(a.x - b.x), high = Math.max(a.y, b.y), need = (gap / 2 + (tall ? .72 : 1.18)) / tw, up = (high + 2.35) / (1.62 * th)
    const d = clamp(Math.max(need, high > .25 ? Math.min(up, 9) : 0), tall ? 6 : 6.1, tall ? 15 : 10.6), hh = d * th, x = clamp((a.x + b.x) / 2, -3.35, 3.35), y = hh * (tall ? .52 : .70) + Math.max(0, high - .9) * .28
    if (now) { Object.assign(this.x, { x, v: 0 }); Object.assign(this.y, { x: y, v: 0 }); Object.assign(this.d, { x: d, v: 0 }) } else { spring(this.x, x, dt, 7.5); spring(this.d, d, dt, d > this.d.x ? 6.5 : 3.2); spring(this.y, y, dt, 6) }
    return { at: [this.x.x, this.y.x, 0], yaw: 0, pitch: 2.2, d: this.d.x, fov, roll: 0 }
  }

  // a blow: a short push in, a nudge along its way, a little roll, a tremble. Everything returns by itself
  blow(dir, power) { const p = power * this.calm; this.push.v += 1.35 * p; this.kickX.v += dir * 1.5 * p; this.tilt.v += -dir * 9 * p; this.trauma = Math.min(1, this.trauma + .30 * p) }
  quake(power) { const p = power * this.calm; this.kickY.v -= 1.9 * p; this.trauma = Math.min(1, this.trauma + .42 * p) }

  /* A shot list: [[time, { at, yaw, pitch, d, fov, roll, on }, ease], ...]. Places count from `x`, with +x toward the opponent (`face`).
     ease: 'io' (default), 'lin', 'in', 'out', 'cut'. on: [side, bone] adds the place of a bone. blend: seconds to come from the fight camera, 0 = cut */
  play(keys, { x = 0, face = 1, blend = 0, where } = {}) { this.shot = { keys, x, face, blend, where, t: 0 }; this.mix = blend ? 0 : 1; this.out = null; return this.shot }
  stop(blend = .5) { if (this.shot) { this.out = { s: this.shot, blend }; this.shot = null } }
  pose(k, s) { const [on, bone] = k.on || [], b = on != null && s.where ? s.where(on, bone) : [s.x, 0, 0], a = k.at || [0, 1, 0]; return { at: [b[0] + a[0] * s.face, b[1] + a[1], b[2] + a[2]], yaw: (k.yaw || 0) * s.face, pitch: k.pitch ?? 2, d: k.d ?? 6, fov: k.fov ?? 24, roll: (k.roll || 0) * s.face } }
  read(s) {
    const k = s.keys, t = s.t; let i = 0; while (i < k.length - 1 && k[i + 1][0] <= t) i++
    const A = { ...k[0][1] }; for (let j = 1; j <= i; j++) Object.assign(A, k[j][1])
    const a = this.pose(A, s); if (i >= k.length - 1 || k[i + 1][2] === 'cut') return a
    const B = { ...A, ...k[i + 1][1] }; if (!k[i + 1][1].on && k[i + 1][1].on !== undefined) delete B.on
    const b = this.pose(B, s), u = (t - k[i][0]) / (k[i + 1][0] - k[i][0]), e = k[i + 1][2] || 'io', w = e === 'lin' ? u : e === 'in' ? u ** 2.2 : e === 'out' ? 1 - (1 - u) ** 2.4 : e === 'snap' ? 1 - (1 - u) ** 5 : smooth(0, 1, u)
    return this.blendPose(a, b, w)
  }
  blendPose(a, b, w) { const o = { at: a.at.map((x, i) => lerp(x, b.at[i], w)) }; for (const k of KEYS) o[k] = lerp(a[k], b[k], w); return o }

  update(real, a, b) {
    this.t += real; let p = this.fight(a, b, real)
    if (this.shot) { const s = this.shot; this.mix = s.blend ? Math.min(1, this.mix + real / s.blend) : 1; const q = this.read(s); p = this.mix < 1 ? this.blendPose(p, q, smooth(0, 1, this.mix)) : q }
    else if (this.out) { const o = this.out; this.mix = Math.max(0, this.mix - real / Math.max(.01, o.blend)); if (this.mix <= 0) this.out = null; else p = this.blendPose(p, this.read(o.s), smooth(0, 1, this.mix)) }
    this.now = p
    const zoom = spring(this.push, 0, real, 13, .62), kx = spring(this.kickX, 0, real, 17, .5), ky = spring(this.kickY, 0, real, 19, .42), roll = spring(this.tilt, 0, real, 14, .5)
    this.trauma = Math.max(0, this.trauma - real * 2.6); const tr = this.trauma * this.trauma, n = (f, s) => Math.sin(this.t * f + s) * .6 + Math.sin(this.t * f * 1.73 + s * 2.1) * .4
    const c = this.cam, yaw = p.yaw * RAD, pit = p.pitch * RAD, d = p.d * (1 - clamp(zoom, -.1, .16)), k = p.d / 7
    const sx = (kx * .45 + tr * n(61, 1) * .075) * k, sy = (ky * .4 + tr * n(53, 4) * .075) * k
    c.fov = p.fov; c.position.set(p.at[0] + Math.sin(yaw) * Math.cos(pit) * d + sx * Math.cos(yaw), Math.max(.09, p.at[1] + Math.sin(pit) * d + sy), p.at[2] + Math.cos(yaw) * Math.cos(pit) * d - sx * Math.sin(yaw))
    c.up.set(0, 1, 0); c.lookAt(p.at[0] + sx * .8, p.at[1] + sy * .8, p.at[2]); c.rotateZ((p.roll + roll * .5 + tr * n(37, 2) * .5) * RAD); c.updateProjectionMatrix(); c.updateMatrixWorld()
    return p
  }
  // where a place of the world is on the screen, 0..1
  toScreen(x, y, z = 0) { const v = this.v || (this.v = new THREE.Vector3()); v.set(x, y, z).project(this.cam); return [v.x * .5 + .5, v.y * .5 + .5] }
}
