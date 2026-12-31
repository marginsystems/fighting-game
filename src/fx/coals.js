// The burning coals that Wren strikes out of the floor with her heel: they fly off it, roll into a strip, catch, and burn low until somebody has trodden on them, a body lies on them or their time is over.
// Nothing here needs a program of its own: the lumps are the slag of the castings (forge.js), what glows between them is the bed under the torn floor (deck.js).
import * as THREE from 'three'
import { irons, lump } from './forge.js'
import { WISP, BURST, FLAME } from './smoke.js'
import { SHOCK, BREATH } from './warp.js'
import { SOOT, ASH, STEAM } from './matter.js'
import { clamp, lerp, smooth } from '../math.js'

const MANY = 40, DEEP = .25, FLY = .11, GLOW = [1, .47, .15]          // MANY: lumps of one strip, DEEP: half as deep as it is, FLY: seconds from the heel to their place
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler()

export class Coals {
  constructor(shared) { this.lumps = irons(shared, lump(), MANY * 2, 2.6, 'fx coals'); this.meshes = [this.lumps]; this.n = 0 }
  begin() { this.n = 0 }
  put(x, y, z, a, b, size, heat, seed) { M.compose(P.set(x, y, z), Q.setFromEuler(E.set(a, b, 0)), S.setScalar(size)); this.lumps.setMatrixAt(this.n, M); this.lumps.fade.setXYZW(this.n++, .95, heat, seed, 0) }
  flush() { const { lumps } = this; lumps.count = this.n; lumps.visible = this.n > 0; if (this.n) lumps.instanceMatrix.needsUpdate = lumps.fade.needsUpdate = true }
  clear() { this.n = 0; this.lumps.visible = false }
  dispose() { const m = this.lumps; m.geometry.dispose(); m.material.dispose(); m.dispose?.(); m.removeFromParent() }
}

// beds: two places in the bed of the floor (deck.js). toss: throws a lump of slag that flies and rolls by itself
export function createCoals(coals, beds, toss, { smoke, sparks, stones, warp, out, light, r, few, low }) {
  const bell = out.bell, round = () => r() * 6.283, flame = { drag: 1.6, lift: 1.5, grow: 2.6, from: 1, long: 1.7, flip: false }, puff = { drag: 4.2, lift: .7, grow: 6, from: 1, near: 0, flip: false }, wisp = { drag: 2.2, lift: 1.1, grow: 3, from: 1, near: 0, flip: false }
  // t: seconds since they left the heel. end: seconds since it was over, below 0 before it. fast: how quickly they go out then
  const rows = [0, 1].map(() => ({ on: false, x0: 0, x1: 0, face: 1, hot: false, t: 0, lit: .2, time: 2.5, end: -1, fast: 1, held: false, seed: 0, fire: 0, left: 0, breath: 0, heel: [0, .06, .1], bits: Array.from({ length: MANY }, () => ({ u: 0, z: 0, size: .1, a: 0, b: 0, spin: 0, high: 0, late: 0, seed: 0, hop: 0 })) }))
  const tongue = (x, y, z, up, size, heat, life) => { flame.flip = r() < .5; flame.from = r() * 4; const b = bell(); smoke.add(FLAME, x, y, z, b * .22, up, 0, life, size, size * 1.7, 1.57 + b * .24, 0, .20, SOOT[0], SOOT[1], SOOT[2], heat, flame) }

  return {
    // her heel on the steel, once per picture while it scrapes: at is where
    strike(side, at, face, hot, t) {
      const q = rows[side]; for (let i = 0; i < 3; i++) q.heel[i] = at[i]; q.heel[1] = Math.max(.04, q.heel[1] - .06); const n = t * (hot ? 3200 : 2400) * few
      for (let i = r() < n % 1 ? -1 : 0; i < (n | 0); i++) { const v = 2 + r() ** 1.6 * 11, a = r() ** 1.6 * .9; sparks.add(at[0] + bell() * .05, .02 + r() * .03, at[2] + bell() * .05, face * Math.cos(a) * v, Math.sin(a) * v * .8, bell() * v * .30, .10 + r() * r() * .45, .0012 + r() ** 3 * .0032, 4 + r() * 3, .020, .74 + r() * .32) }
      for (let i = 0; i < t * 95; i++) tongue(at[0] - face * r() * .30, .07 + r() * .08, at[2] + .06 + bell() * .06, .4 + r() * .8, .18 + r() * .14, 2.8 + r(), .16 + r() * .18); light(at[0], .30, .5, [1, .62, .28], hot ? 2.6 : 2.0, 2.6, 16, { key: 4430 + side, flick: .3 })
    },
    lay(side, { x0, x1, face, hot, lit, time }) {
      const q = rows[side], wide = x1 - x0; Object.assign(q, { on: true, x0, x1, face, hot, t: 0, lit, time, end: -1, fast: 1, seed: r(), fire: 0, left: 0, breath: .3 }); q.heel[0] = clamp(q.heel[0], Math.min(x0, x1) - 1, Math.max(x0, x1) + 1)
      const n = Math.min(MANY, Math.round(wide * (low ? 13 : 19))); q.bits.forEach((b, i) => { const big = i % 4 === 0; Object.assign(b, { size: i < n ? (big ? .10 + r() * .06 : .045 + r() * .055) : 0, u: (i + .5 + bell() * .5) / n, z: (r() * 2 - 1) * DEEP * .85, a: round(), b: round(), spin: 6 + r() * 14, high: .10 + r() * .42, late: r() * .045, seed: r(), hop: r() }) })
      for (let i = 0; i < 80 * few; i++) { const u = r(), v = 3 + r() * 9; sparks.add(q.heel[0], .05, q.heel[2] + bell() * .1, face * v, .5 + r() * 3.2, bell() * 1.1, .14 + r() * .4, .0012 + r() ** 3 * .0034, 3 + u * 3, .020, .76 + r() * .3) } for (let i = 0; i < (low ? 5 : 11); i++) sparks.drop(q.heel[0], .06, bell() * .1, face * (1.5 + r() * 5), 1 + r() * 2.2, bell() * .8, .5 + r() * .7, .0026 + r() ** 2 * .0040, 1.05, r() * .05)
    },
    // as long as they burn they go with the steps of the rules: nobody is burned by coals that look cold, and none look hot that are not
    hold(side, steps) { const q = rows[side]; if (q.on && q.end < 0) { q.t = Math.max(q.t, steps / 60); q.held = true } },
    // somebody has a foot on them, or lies on them
    scorch({ x, dir, hot, lies }) {
      const p = hot ? 1.25 : 1, wide = lies ? .55 : .12; for (let i = 0; i < (low ? 7 : 15) * (lies ? 1.5 : 1); i++) tongue(x + bell() * wide, .10 + r() * .26, .12 + r() * .14, 1.0 + r() * 2.1, .24 + r() * .20, (2.6 + r() * 1.4) * p, .18 + r() * .26)
      for (let i = 0; i < 120 * few * p; i++) { const a = 1.57 + bell() * (lies ? 1.3 : .9), v = 1.5 + r() ** 1.6 * 9; sparks.add(x + bell() * wide, .04, bell() * .16, Math.cos(a) * v + dir * 1.4, Math.sin(a) * v, bell() * v * .35, .14 + r() * r() * .7, .0012 + r() ** 3 * .0036, 3 + r() * 3, .018, .72 + r() * .34) }
      for (const s of [-1, 1]) { puff.flip = s < 0; puff.from = r() * 2 | 0; smoke.add(BURST, x + s * wide, .10, -.14, s * (.6 + r() * .6), .7 + r() * .6, 0, .6, .12, .42, s * 1.2, 0, .5, ASH[0], ASH[1], ASH[2], .8, puff) } light(x, .45, .55, [1, .60, .26], 3.8 * p, 4, 7, { flick: .16 }); warp.add(SHOCK, x, .2, 0, 0, 1, 0, .16, .15, .8, .5 * p)
    },
    // why: 'time' they are cold, 'used' a foot has scattered them, 'body' somebody lies on them, 'floor' there is no floor any more, 'old' there are new ones, 'end' a scene or the end of the round
    quench(side, why, x) {
      const q = rows[side]; if (!q.on || q.end >= 0) return; q.end = 0; q.fast = why === 'time' ? 1 : why === 'end' || why === 'floor' ? 3.4 : 2.1; if (why !== 'used' && why !== 'body') return
      const at = x > q.x0 - .3 && x < q.x1 + .3 ? x : (q.x0 + q.x1) / 2; for (const b of q.bits) { if (!b.size || b.hop > .45) continue; const px = lerp(q.x0, q.x1, b.u), d = px - at, k = Math.exp(-d * d * 3); if (k < .3) continue; toss(px, .06, b.z, Math.sign(d || .1) * (.6 + r() * 2) * k, 1 + r() * 2.2 * k, bell() * 1.2, b.size, .85, r); b.size = 0 }
      for (let i = 0; i < 16 * few; i++) stones.add(at + bell() * .3, .03, bell() * .2, bell() * 1.6, 1 + r() * 2, bell(), .004 + r() * r() * .012, 1.6, { flat: .4, steel: .1 })
      for (let i = 0; i < (low ? 2 : 4); i++) { wisp.flip = r() < .5; smoke.add(WISP, lerp(q.x0, q.x1, r()), .08, -.05, bell() * .2, .8 + r() * .5, 0, .9 + r() * .5, .10, .42 + r() * .2, round(), bell(), .26, STEAM[0], STEAM[1], STEAM[2], 0, wisp) }
    },
    // once per picture. t: slowed seconds
    update(t) {
      coals.begin(); rows.forEach((q, side) => {
        const bed = beds[side]; if (!q.on) { bed.heat = bed.crust = 0; return } if (q.end >= 0) { q.end += t * q.fast; if (q.end > 1.3) { q.on = false; bed.heat = bed.crust = 0; return } } if (q.held) q.held = false; else q.t += t
        const out_ = q.end < 0 ? 1 : 1 - smooth(0, .9, q.end), gone = q.end < 0 ? 1 : 1 - smooth(.55, 1.3, q.end), caught = smooth(q.lit * .55, q.lit + .10, q.t), low_ = 1 - .30 * smooth(q.time * .55, q.time, q.t), heat = (.63 + .17 * caught) * low_ * out_ * (q.hot ? 1.04 : 1) + .16 * Math.exp(-q.t * 9), wide = q.x1 - q.x0, mid = (q.x0 + q.x1) / 2, n = q.bits.length
        for (let i = 0; i < n; i++) {
          const b = q.bits[i]; if (!b.size) continue; const w = q.t - b.late, u = clamp(w / FLY), x = lerp(q.x0, q.x1, b.u), rest = b.size * .24, hop = w > FLY ? Math.abs(Math.sin((w - FLY) * 17)) * Math.exp(-(w - FLY) * 13) * b.hop * .10 : 0, y = lerp(q.heel[1], rest, u) + Math.sin(u * Math.PI) * b.high + hop, roll = b.spin * (Math.min(w, FLY) + (1 - Math.exp(-Math.max(0, w - FLY) * 9)) * .10)
          if (w <= 0) continue; const beat = .94 + .10 * Math.sin(q.t * (3 + b.seed * 5) + b.seed * 40) * caught; coals.put(lerp(q.heel[0], x, u), y - (1 - gone) * b.size * .6, lerp(q.heel[2], b.z, u), b.a + roll, b.b + roll * .3, b.size * (.35 + .65 * gone) * (gone > .01 ? 1 : 0) + 1e-4, heat * beat, b.seed)
        }
        const there = smooth(FLY * .9, FLY * 2.2, q.t); bed.x = mid; bed.wide = wide / 2 - .04; bed.deep = DEEP; bed.heat = there * heat * .92; bed.crust = there * .05 * gone; bed.seed = q.seed
        light(mid, .34, .36, GLOW, (.7 + 1.9 * caught) * there * heat * (q.hot ? 1.25 : 1), 2.2 + wide * .9, 10, { key: 4420 + side, flick: .20 }); if (q.end >= 0 || t <= 0) return
        // small tongues, never where nothing lies: they grow from the lumps
        q.fire += t * wide * (10 + 50 * caught * low_) * (low ? .5 : 1) * (q.hot ? 1.3 : 1); while (q.fire > 1) { q.fire--; const b = q.bits[r() * n | 0]; if (!b.size || q.t < FLY + b.late) continue; const big = r() ** 2; tongue(lerp(q.x0, q.x1, b.u) + bell() * .04, .07 + b.size * .4 + big * .05, b.z + .03, .10 + .42 * caught * (.3 + big), (.17 + .20 * big) * (.6 + .5 * caught) * (q.hot ? 1.15 : 1), 2.3 + r() * 1.3, .20 + r() * .30) }
        q.left += t * wide * (4 + 13 * caught) * few; while (q.left > 1) { q.left--; sparks.add(lerp(q.x0, q.x1, r()), .05, bell() * DEEP * .7, bell() * .35, .6 + r() * 1.5, bell() * .2, .35 + r() * .6, .0011 + r() ** 3 * .0020, .8, .014, .68 + r() * .3, 0, 0, -.4) }
        if (!low && r() < t * 3.2 * wide * caught) { wisp.flip = r() < .5; smoke.add(WISP, lerp(q.x0, q.x1, r()), .22, -.16 + bell() * .1, bell() * .12, .6 + r() * .4, 0, .9 + r() * .6, .08, .34 + r() * .2, round(), bell(), .20, SOOT[0], SOOT[1], SOOT[2], .2, wisp) }
        q.breath -= t; if (q.breath < 0 && caught > .5) { q.breath = .55; warp.add(BREATH, mid + bell() * wide * .3, .42, -.1, 0, 1, 0, .9, .30, .62, .55, 1) }
      })
      coals.flush()
    },
    // the strip that was only laid to be drawn once, a kilometre away. Real ones stay
    forget(far) { for (const q of rows) if (q.on && q.x0 > far) q.on = false },
    clear() { for (const q of rows) { q.on = false; q.end = -1 } for (const b of beds) b.heat = b.crust = b.wide = 0; coals.clear() },
  }
}
