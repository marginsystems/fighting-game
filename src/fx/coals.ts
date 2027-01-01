import type { Debris } from './emission.ts'
import type { FxUniforms, FadingMesh } from './uniforms.ts'
import type { Deck } from './deck.ts'
import type { Forge } from './forge.ts'
import type { EventMap } from '../events.ts'
import * as THREE from 'three'
import { irons, lump } from './forge.ts'
import { WISP, BURST, FLAME } from './smoke.ts'
import { SHOCK, BREATH } from './warp.ts'
import { SOOT, ASH, STEAM } from './matter.ts'
import { clamp, lerp, smooth } from '../math.ts'

const MANY = 40,
  DEEP = 0.25,
  FLY = 0.11,
  GLOW = [1, 0.47, 0.15]
const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(),
  E = new THREE.Euler()

export class Coals {
  declare meshes: FadingMesh[]
  declare lumps: FadingMesh
  declare n: number
  constructor(shared: FxUniforms) {
    this.lumps = irons(shared, lump(), MANY * 2, 2.6, 'fx coals')
    this.meshes = [this.lumps]
    this.n = 0
  }
  begin(): void {
    this.n = 0
  }
  put(x: number, y: number, z: number, a: number, b: number, size: number, heat: number, seed: number): void {
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(a, b, 0)), S.setScalar(size))
    this.lumps.setMatrixAt(this.n, M)
    this.lumps.fade.setXYZW(this.n++, 0.95, heat, seed, 0)
  }
  flush(): void {
    const { lumps } = this
    lumps.count = this.n
    lumps.visible = this.n > 0
    if (this.n) lumps.instanceMatrix.needsUpdate = lumps.fade.needsUpdate = true
  }
  clear(): void {
    this.n = 0
    this.lumps.visible = false
  }
  dispose(): void {
    const m = this.lumps
    m.geometry.dispose()
    m.material.dispose()
    m.dispose?.()
    m.removeFromParent()
  }
}

export interface CoalsState {
  strike(side: number, at: number[], face: number, hot: boolean, t: number): void
  lay(side: number, e: Heat): void
  hold(side: number, steps: number): void
  scorch(e: EventMap['scorch']): void
  quench(side: number, why: string, x: number): void
  update(t: number): void
  forget(far: number): void
  clear(): void
}
type Heat = Omit<EventMap['coals'], 'side'>
export function createCoals(
  coals: Coals,
  beds: Deck['beds'],
  toss: Forge['toss'],
  { smoke, sparks, stones, warp, out, light, r, few, low }: Debris,
): CoalsState {
  const bell = out.bell,
    round = () => r() * 6.283,
    flame = { drag: 1.6, lift: 1.5, grow: 2.6, from: 1, long: 1.7, flip: false },
    puff = { drag: 4.2, lift: 0.7, grow: 6, from: 1, near: 0, flip: false },
    wisp = { drag: 2.2, lift: 1.1, grow: 3, from: 1, near: 0, flip: false }
  const rows = [0, 1].map(() => ({
    on: false,
    x0: 0,
    x1: 0,
    face: 1,
    hot: false,
    t: 0,
    lit: 0.2,
    time: 2.5,
    end: -1,
    fast: 1,
    held: false,
    seed: 0,
    fire: 0,
    left: 0,
    breath: 0,
    heel: [0, 0.06, 0.1],
    bits: Array.from({ length: MANY }, () => ({
      u: 0,
      z: 0,
      size: 0.1,
      a: 0,
      b: 0,
      spin: 0,
      high: 0,
      late: 0,
      seed: 0,
      hop: 0,
    })),
  }))
  const tongue = (x: number, y: number, z: number, up: number, size: number, heat: number, life: number) => {
    flame.flip = r() < 0.5
    flame.from = r() * 4
    const b = bell()
    smoke.add(
      FLAME,
      x,
      y,
      z,
      b * 0.22,
      up,
      0,
      life,
      size,
      size * 1.7,
      1.57 + b * 0.24,
      0,
      0.2,
      SOOT[0],
      SOOT[1],
      SOOT[2],
      heat,
      flame,
    )
  }

  return {
    strike(side: number, at: number[], face: number, hot: boolean, t: number) {
      const q = rows[side]
      for (let i = 0; i < 3; i++) q.heel[i] = at[i]
      q.heel[1] = Math.max(0.04, q.heel[1] - 0.06)
      const n = t * (hot ? 3200 : 2400) * few
      for (let i = r() < n % 1 ? -1 : 0; i < (n | 0); i++) {
        const v = 2 + r() ** 1.6 * 11,
          a = r() ** 1.6 * 0.9
        sparks.add(
          at[0] + bell() * 0.05,
          0.02 + r() * 0.03,
          at[2] + bell() * 0.05,
          face * Math.cos(a) * v,
          Math.sin(a) * v * 0.8,
          bell() * v * 0.3,
          0.1 + r() * r() * 0.45,
          0.0012 + r() ** 3 * 0.0032,
          4 + r() * 3,
          0.02,
          0.74 + r() * 0.32,
        )
      }
      for (let i = 0; i < t * 95; i++)
        tongue(
          at[0] - face * r() * 0.3,
          0.07 + r() * 0.08,
          at[2] + 0.06 + bell() * 0.06,
          0.4 + r() * 0.8,
          0.18 + r() * 0.14,
          2.8 + r(),
          0.16 + r() * 0.18,
        )
      light(at[0], 0.3, 0.5, [1, 0.62, 0.28], hot ? 2.6 : 2.0, 2.6, 16, { key: 4430 + side, flick: 0.3 })
    },
    lay(side: number, { x0, x1, face, hot, lit, time }: Heat) {
      const q = rows[side],
        wide = x1 - x0
      Object.assign(q, {
        on: true,
        x0,
        x1,
        face,
        hot,
        t: 0,
        lit,
        time,
        end: -1,
        fast: 1,
        seed: r(),
        fire: 0,
        left: 0,
        breath: 0.3,
      })
      q.heel[0] = clamp(q.heel[0], Math.min(x0, x1) - 1, Math.max(x0, x1) + 1)
      const n = Math.min(MANY, Math.round(wide * (low ? 13 : 19)))
      q.bits.forEach((b, i) => {
        const big = i % 4 === 0
        Object.assign(b, {
          size: i < n ? (big ? 0.1 + r() * 0.06 : 0.045 + r() * 0.055) : 0,
          u: (i + 0.5 + bell() * 0.5) / n,
          z: (r() * 2 - 1) * DEEP * 0.85,
          a: round(),
          b: round(),
          spin: 6 + r() * 14,
          high: 0.1 + r() * 0.42,
          late: r() * 0.045,
          seed: r(),
          hop: r(),
        })
      })
      for (let i = 0; i < 80 * few; i++) {
        const u = r(),
          v = 3 + r() * 9
        sparks.add(
          q.heel[0],
          0.05,
          q.heel[2] + bell() * 0.1,
          face * v,
          0.5 + r() * 3.2,
          bell() * 1.1,
          0.14 + r() * 0.4,
          0.0012 + r() ** 3 * 0.0034,
          3 + u * 3,
          0.02,
          0.76 + r() * 0.3,
        )
      }
      for (let i = 0; i < (low ? 5 : 11); i++)
        sparks.drop(
          q.heel[0],
          0.06,
          bell() * 0.1,
          face * (1.5 + r() * 5),
          1 + r() * 2.2,
          bell() * 0.8,
          0.5 + r() * 0.7,
          0.0026 + r() ** 2 * 0.004,
          1.05,
          r() * 0.05,
        )
    },
    hold(side: number, steps: number) {
      const q = rows[side]
      if (q.on && q.end < 0) {
        q.t = Math.max(q.t, steps / 60)
        q.held = true
      }
    },
    scorch({ x, dir, hot, lies }: EventMap['scorch']) {
      const p = hot ? 1.25 : 1,
        wide = lies ? 0.55 : 0.12
      for (let i = 0; i < (low ? 7 : 15) * (lies ? 1.5 : 1); i++)
        tongue(
          x + bell() * wide,
          0.1 + r() * 0.26,
          0.12 + r() * 0.14,
          1.0 + r() * 2.1,
          0.24 + r() * 0.2,
          (2.6 + r() * 1.4) * p,
          0.18 + r() * 0.26,
        )
      for (let i = 0; i < 120 * few * p; i++) {
        const a = 1.57 + bell() * (lies ? 1.3 : 0.9),
          v = 1.5 + r() ** 1.6 * 9
        sparks.add(
          x + bell() * wide,
          0.04,
          bell() * 0.16,
          Math.cos(a) * v + dir * 1.4,
          Math.sin(a) * v,
          bell() * v * 0.35,
          0.14 + r() * r() * 0.7,
          0.0012 + r() ** 3 * 0.0036,
          3 + r() * 3,
          0.018,
          0.72 + r() * 0.34,
        )
      }
      for (const s of [-1, 1]) {
        puff.flip = s < 0
        puff.from = (r() * 2) | 0
        smoke.add(
          BURST,
          x + s * wide,
          0.1,
          -0.14,
          s * (0.6 + r() * 0.6),
          0.7 + r() * 0.6,
          0,
          0.6,
          0.12,
          0.42,
          s * 1.2,
          0,
          0.5,
          ASH[0],
          ASH[1],
          ASH[2],
          0.8,
          puff,
        )
      }
      light(x, 0.45, 0.55, [1, 0.6, 0.26], 3.8 * p, 4, 7, { flick: 0.16 })
      warp.add(SHOCK, x, 0.2, 0, 0, 1, 0, 0.16, 0.15, 0.8, 0.5 * p)
    },
    quench(side: number, why: string, x: number) {
      const q = rows[side]
      if (!q.on || q.end >= 0) return
      q.end = 0
      q.fast = why === 'time' ? 1 : why === 'end' || why === 'floor' ? 3.4 : 2.1
      if (why !== 'used' && why !== 'body') return
      const at = x > q.x0 - 0.3 && x < q.x1 + 0.3 ? x : (q.x0 + q.x1) / 2
      for (const b of q.bits) {
        if (!b.size || b.hop > 0.45) continue
        const px = lerp(q.x0, q.x1, b.u),
          d = px - at,
          k = Math.exp(-d * d * 3)
        if (k < 0.3) continue
        toss(px, 0.06, b.z, Math.sign(d || 0.1) * (0.6 + r() * 2) * k, 1 + r() * 2.2 * k, bell() * 1.2, b.size, 0.85, r)
        b.size = 0
      }
      for (let i = 0; i < 16 * few; i++)
        stones.add(
          at + bell() * 0.3,
          0.03,
          bell() * 0.2,
          bell() * 1.6,
          1 + r() * 2,
          bell(),
          0.004 + r() * r() * 0.012,
          1.6,
          { flat: 0.4, steel: 0.1 },
        )
      for (let i = 0; i < (low ? 2 : 4); i++) {
        wisp.flip = r() < 0.5
        smoke.add(
          WISP,
          lerp(q.x0, q.x1, r()),
          0.08,
          -0.05,
          bell() * 0.2,
          0.8 + r() * 0.5,
          0,
          0.9 + r() * 0.5,
          0.1,
          0.42 + r() * 0.2,
          round(),
          bell(),
          0.26,
          STEAM[0],
          STEAM[1],
          STEAM[2],
          0,
          wisp,
        )
      }
    },
    update(t: number) {
      coals.begin()
      rows.forEach((q, side) => {
        const bed = beds[side]
        if (!q.on) {
          bed.heat = bed.crust = 0
          return
        }
        if (q.end >= 0) {
          q.end += t * q.fast
          if (q.end > 1.3) {
            q.on = false
            bed.heat = bed.crust = 0
            return
          }
        }
        if (q.held) q.held = false
        else q.t += t
        const out_ = q.end < 0 ? 1 : 1 - smooth(0, 0.9, q.end),
          gone = q.end < 0 ? 1 : 1 - smooth(0.55, 1.3, q.end),
          caught = smooth(q.lit * 0.55, q.lit + 0.1, q.t),
          low_ = 1 - 0.3 * smooth(q.time * 0.55, q.time, q.t),
          heat = (0.63 + 0.17 * caught) * low_ * out_ * (q.hot ? 1.04 : 1) + 0.16 * Math.exp(-q.t * 9),
          wide = q.x1 - q.x0,
          mid = (q.x0 + q.x1) / 2,
          n = q.bits.length
        for (let i = 0; i < n; i++) {
          const b = q.bits[i]
          if (!b.size) continue
          const w = q.t - b.late,
            u = clamp(w / FLY),
            x = lerp(q.x0, q.x1, b.u),
            rest = b.size * 0.24,
            hop = w > FLY ? Math.abs(Math.sin((w - FLY) * 17)) * Math.exp(-(w - FLY) * 13) * b.hop * 0.1 : 0,
            y = lerp(q.heel[1], rest, u) + Math.sin(u * Math.PI) * b.high + hop,
            roll = b.spin * (Math.min(w, FLY) + (1 - Math.exp(-Math.max(0, w - FLY) * 9)) * 0.1)
          if (w <= 0) continue
          const beat = 0.94 + 0.1 * Math.sin(q.t * (3 + b.seed * 5) + b.seed * 40) * caught
          coals.put(
            lerp(q.heel[0], x, u),
            y - (1 - gone) * b.size * 0.6,
            lerp(q.heel[2], b.z, u),
            b.a + roll,
            b.b + roll * 0.3,
            b.size * (0.35 + 0.65 * gone) * (gone > 0.01 ? 1 : 0) + 1e-4,
            heat * beat,
            b.seed,
          )
        }
        const there = smooth(FLY * 0.9, FLY * 2.2, q.t)
        bed.x = mid
        bed.wide = wide / 2 - 0.04
        bed.deep = DEEP
        bed.heat = there * heat * 0.92
        bed.crust = there * 0.05 * gone
        bed.seed = q.seed
        light(mid, 0.34, 0.36, GLOW, (0.7 + 1.9 * caught) * there * heat * (q.hot ? 1.25 : 1), 2.2 + wide * 0.9, 10, {
          key: 4420 + side,
          flick: 0.2,
        })
        if (q.end >= 0 || t <= 0) return
        q.fire += t * wide * (10 + 50 * caught * low_) * (low ? 0.5 : 1) * (q.hot ? 1.3 : 1)
        while (q.fire > 1) {
          q.fire--
          const b = q.bits[(r() * n) | 0]
          if (!b.size || q.t < FLY + b.late) continue
          const big = r() ** 2
          tongue(
            lerp(q.x0, q.x1, b.u) + bell() * 0.04,
            0.07 + b.size * 0.4 + big * 0.05,
            b.z + 0.03,
            0.1 + 0.42 * caught * (0.3 + big),
            (0.17 + 0.2 * big) * (0.6 + 0.5 * caught) * (q.hot ? 1.15 : 1),
            2.3 + r() * 1.3,
            0.2 + r() * 0.3,
          )
        }
        q.left += t * wide * (4 + 13 * caught) * few
        while (q.left > 1) {
          q.left--
          sparks.add(
            lerp(q.x0, q.x1, r()),
            0.05,
            bell() * DEEP * 0.7,
            bell() * 0.35,
            0.6 + r() * 1.5,
            bell() * 0.2,
            0.35 + r() * 0.6,
            0.0011 + r() ** 3 * 0.002,
            0.8,
            0.014,
            0.68 + r() * 0.3,
            0,
            0,
            -0.4,
          )
        }
        if (!low && r() < t * 3.2 * wide * caught) {
          wisp.flip = r() < 0.5
          smoke.add(
            WISP,
            lerp(q.x0, q.x1, r()),
            0.22,
            -0.16 + bell() * 0.1,
            bell() * 0.12,
            0.6 + r() * 0.4,
            0,
            0.9 + r() * 0.6,
            0.08,
            0.34 + r() * 0.2,
            round(),
            bell(),
            0.2,
            SOOT[0],
            SOOT[1],
            SOOT[2],
            0.2,
            wisp,
          )
        }
        q.breath -= t
        if (q.breath < 0 && caught > 0.5) {
          q.breath = 0.55
          warp.add(BREATH, mid + bell() * wide * 0.3, 0.42, -0.1, 0, 1, 0, 0.9, 0.3, 0.62, 0.55, 1)
        }
      })
      coals.flush()
    },
    forget(far: number) {
      for (const q of rows) if (q.on && q.x0 > far) q.on = false
    },
    clear() {
      for (const q of rows) {
        q.on = false
        q.end = -1
      }
      for (const b of beds) b.heat = b.crust = b.wide = 0
      coals.clear()
    },
  }
}
