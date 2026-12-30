// What a blow does beyond its clip: bodies snap and spring back, the picture jolts for a moment. Only looks, no rules.
import * as THREE from 'three'
import { clamp } from '../math.js'

const POWER = { light: .42, solid: .72, heavy: 1.08, crush: 1.35, lash: .5 }

export class Feel {
  constructor(world) { this.w = world; this.v = new THREE.Vector3(); this.clear() }
  clear() { this.zoom = this.split = this.lines = this.flash = 0; this.at = [0, 1, 0]; this.apply(0) }

  listen(events) {
    const w = this.w, cast = w.cast, back = (e, side) => ((e.dir || 1) * (cast[side].face || 1) < 0 ? 1 : -1), swap = (e) => ((e.combo || 0) % 2 ? 1 : -1)
    events.on('hit', (e) => {
      const p = POWER[e.kind] || .6, a = cast[e.side], b = cast[e.by], s = back(e, e.side), t = swap(e); this.at = [e.x, e.y, 0]
      const k = e.launch ? 'up' : e.slam || e.level === 'over' ? 'down' : e.level
      if (a?.body?.jolt) a.body.jolt(k, e.armor ? p * .3 : p, s, Math.abs(e.z || 0) > .09 ? -Math.sign(e.z) : t)          // a body with springs of its own
      else if (a && !e.armor) {
        a.anim.kick(k === 'high' ? { head: [t * 20 * p, -24 * p * s, t * 9 * p], neck: [t * 6 * p, -9 * p * s], chest: [t * 9 * p, -8 * p * s, t * 4 * p], waist: [t * 5 * p, -3 * p * s], arms: [16 * p, 12 * p], armsL: [20 * p, -10 * p], root: [-.018 * p * s, 0] }
          : k === 'up' ? { head: [t * 8 * p, -30 * p, 0], neck: [0, -10 * p], chest: [t * 6 * p, -17 * p, 0], arms: [30 * p, 14 * p], armsL: [34 * p, -12 * p], legs: [14 * p, -12 * p] }
            : k === 'down' ? { head: [t * 6 * p, 24 * p, 0], chest: [0, 17 * p, 0], root: [0, -.07 * p], arms: [-18 * p, 0], armsL: [-18 * p, 0] }
              : k === 'low' ? { turn: [t * 6 * p, 5 * p, t * 6 * p], root: [-.01 * p * s, -.05 * p], chest: [0, 7 * p, -t * 6 * p], head: [0, 8 * p, 0], arms: [12 * p, 8 * p], armsL: [12 * p, -8 * p] }
                : { chest: [t * 5 * p, 14 * p * s, 0], waist: [0, 8 * p * s], head: [t * 5 * p, 14 * p * s, 0], root: [-.034 * p * s, -.022 * p], arms: [-14 * p, 0], armsL: [-12 * p, 0] })
      } else if (a) a.anim.kick({ chest: [t * 5 * p, -5 * p * s, 0], head: [t * 6 * p, -5 * p * s, 0] })
      // the one who strikes feels it too, if it was a hand or a foot and not a thrown thing
      if (b && !b.body?.jolt && !e.scene && e.move !== 'shot') b.anim.kick({ chest: [-5 * p, -3 * p, 0], root: [-.02 * p, -.010 * p], head: [0, 4 * p, 0], arms: [0, 0, -.05 * p], armsL: [0, 0, -.05 * p] })
      const hard = clamp((p - .5) / .85); if (hard > 0) { this.zoom = Math.max(this.zoom, .13 + .36 * hard); this.split = Math.max(this.split, .08 + .14 * hard) }
      if (e.counter || e.punish || e.last || e.hot) { this.lines = Math.max(this.lines, e.last ? 1 : .8); this.zoom = Math.max(this.zoom, .52) }
    })
    events.on('block', (e) => {
      const p = POWER[e.kind] || .6, a = cast[e.side], b = cast[e.by], s = back(e, e.side)
      a?.anim.brace?.(p, false)
      if (a?.body?.jolt) a.body.jolt('block', p, s); else a?.anim.kick({ chest: [0, -9 * p * s, 0], head: [0, -6 * p * s, 0], root: [-.03 * p * s, -.022 * p], arms: [6 * p, 0, -.07 * p], armsL: [6 * p, 0, -.07 * p] })
      if (e.move !== 'shot' && !b?.body?.jolt) b?.anim.kick({ chest: [-8 * p, -5 * p, 0], root: [-.03 * p, 0], arms: [0, 0, -.09 * p], armsL: [0, 0, -.09 * p] })
    })
    events.on('parry', (e) => {
      this.at = [e.x, e.y, 0]; this.split = Math.max(this.split, .16); this.zoom = Math.max(this.zoom, .3)
      if (!e.tech) cast[e.side]?.anim.brace?.(1, true)
      cast[e.side]?.anim.kick({ chest: [10, 4, 0], root: [.03, -.02], arms: [18, 10], armsL: [18, -10] })
      if (e.move !== 'shot') cast[1 - e.side]?.anim.kick({ chest: [-14, -14, 0], head: [0, -10, 0], root: [-.05, 0], arms: [16, 20, -.14], armsL: [16, -20, -.14] })
    })
    events.on('land', (e) => { if (e.fall) return; const p = e.heavy ? 1 : .5; cast[e.side]?.anim.kick({ root: [0, -.10 * p], chest: [0, 15 * p, 0], waist: [0, 6 * p], head: [0, 9 * p, 0], arms: [-18 * p, 0], armsL: [-18 * p, 0] }) })
    events.on('super', () => { this.lines = 1 })
  }

  // where the blow is on the screen, and how much is left of the jolt
  update(real, cam) { this.v.set(...this.at).project(cam); this.screen = [clamp(this.v.x * .5 + .5, -.2, 1.2), clamp(this.v.y * .5 + .5, -.2, 1.2)]; this.apply(real) }
  apply(real) {
    const u = this.w.post.u, off = (x, t) => { const y = x * Math.exp(-real / t); return y < .004 ? 0 : y }
    if (!u.uBlow) return; if (this.screen) u.uBlowAt.value.set(...this.screen); u.uBlow.value.set(this.zoom, this.split, this.lines, this.flash * .5)
    this.zoom = off(this.zoom, .034); this.split = off(this.split, .06); this.lines = off(this.lines, .07); this.flash = off(this.flash, .07)
  }
}

