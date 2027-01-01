import type { Craft, Projectile } from './emission.ts'
import type { Locate } from './uniforms.ts'
import type { Vec3 } from '../math.ts'
import { BURST, WISP, ROLL } from './smoke.ts'
import { PUNCH, BREATH } from './warp.ts'
import { CORE } from './flash.ts'
import { DUST } from './marks.ts'
import { SOOT, ASH, PALE } from './matter.ts'
import { lerp, smooth } from '../math.ts'

export const ARROW = 0.15
const GLOW = [1, 0.5, 0.17],
  DEPTH = 0.1,
  LONG = 0.92,
  STONE: Vec3 = [0.205, 0.197, 0.182]
const PARTS: [string, number][] = [
  ['head', 1],
  ['chest', 1.6],
  ['root', 1.5],
  ['handR', 0.5],
  ['handL', 0.5],
  ['foreR', 0.7],
  ['foreL', 0.7],
  ['shinR', 0.9],
  ['shinL', 0.9],
  ['footR', 0.6],
  ['footL', 0.6],
]

const CLOUD: Vec3 = [0.15, 0.138, 0.124]

export interface CraftState {
  ashes(where: Locate, t: number, k: number, come: boolean, dir: number): void
  vanish(where: Locate, dir: number, hot: boolean): void
  appear(x: number, dir: number, hot: boolean): void
  draw(side: number, a: number[], b: number[], k: number, dir: number): void
  born(s: Projectile): void
  fly(id: number, x: number, y: number, moved: number, v: number): void
  gone(id: number): void
  statue(x: number, _dir: number): void
  crumble(x: number, dir: number, p: number, struck: boolean): void
  chip(x: number, y: number, dir: number): void
  crust(where: Locate, p: number, dir: number): void
  update(t: number, real: number): void
  clear(): void
}

export function createCraft({
  strokes,
  smoke,
  sparks,
  stones,
  flash,
  warp,
  marks,
  out,
  light,
  r,
  few,
  low,
}: Craft): CraftState {
  const bell = out.bell,
    round = () => r() * 6.283
  const bows = [0, 1].map((side) => ({
    side,
    on: 0,
    k: 0,
    asked: 9,
    dir: 1,
    way: [1, 0],
    grip: [0, 0, 0],
    nock: [0, 0, 0],
    tip: [0, 0, 0],
    up: [0, 1, 0],
    loose: 9,
    seed: r(),
    owed: 0,
    lamp: { key: 4200 + side, flick: 0.12 },
  }))
  const arrow = (i: number, id: number | null = null) => ({
    id,
    side: 0,
    x: 0,
    y: 0,
    dir: 1,
    v: 9,
    off: [0, 0, 0],
    flown: 0,
    gone: 0,
    seed: r(),
    step: 0,
    tail: [0, 0, 0],
    bend: [0, 0, 0],
    head: [0, 0, 0],
    lamp: { key: 4210 + i, flick: 0.12 },
    back: { key: 4220 + i, flick: 0.14 },
  })
  const arrows = Array.from({ length: 6 }, (_, i) => arrow(i))
  const A = [0, 0, 0],
    B = [0, 0, 0],
    C = [0, 0, 0],
    rag = { drag: 2.4, lift: 0.8, grow: 3, from: 2, near: 0, flip: false },
    dusty = { drag: 3.6, lift: 0.1, grow: 5, from: 0, near: 0, flip: false, low: true }
  const ember = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    fat = 1,
    fall = 1.6,
  ) =>
    sparks.add(x, y, z, vx, vy, vz, life, (0.0015 + r() ** 3 * 0.0042) * fat, 2.2, 0.026, 0.74 + r() * 0.32, 0, 0, fall)
  const dark = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    life: number,
    s0: number,
    s1: number,
    solid: number,
    tint: number[] = SOOT,
  ) => {
    rag.flip = r() < 0.5
    rag.from = (r() * 4) | 0
    smoke.add(
      WISP,
      x,
      y,
      z,
      vx,
      vy,
      bell() * 0.3,
      life,
      s0,
      s1,
      round(),
      bell() * 1.4,
      solid,
      tint[0],
      tint[1],
      tint[2],
      0,
      rag,
    )
  }
  const dust = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    life: number,
    s0: number,
    s1: number,
    solid: number,
    tint: number[] = PALE,
  ) => {
    dusty.flip = r() < 0.5
    dusty.from = (r() * 3) | 0
    dusty.low = y < 0.3
    smoke.add(
      y < 0.3 ? ROLL : BURST,
      x,
      y,
      z,
      vx,
      vy,
      bell() * 0.3,
      life,
      s0,
      s1,
      y < 0.3 ? 0 : round(),
      0,
      solid,
      tint[0],
      tint[1],
      tint[2],
      0,
      dusty,
    )
  }
  const chunk = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    flat = 0.5,
  ) => stones.add(x, y, z, vx, vy, vz, size, life, { flat: flat + r() * 0.35 })

  return {
    ashes(where: Locate, t: number, k: number, come: boolean, dir: number) {
      const n = t * 60 * (0.4 + 0.6 * k)
      for (const [bone, share] of PARTS) {
        const p = where(bone)
        if (!p) continue
        let many = 4.2 * n * share * few
        many = Math.floor(many) + (r() < many % 1 ? 1 : 0)
        for (let i = 0; i < many; i++) {
          const x = bell() * 0.13,
            y = bell() * 0.14,
            z = bell() * 0.13
          if (come) {
            const l = 0.16 + r() * 0.14,
              R = 2.4 + r() * 2.2,
              q = -5,
              v = q / (1 - Math.exp(-q * l))
            sparks.add(
              p[0] + x * R - dir * 0.25,
              Math.max(0.03, p[1] + y * R + 0.1),
              p[2] + z * R,
              (-x * R + dir * 0.25) * v,
              (-y * R - 0.1) * v,
              -z * R * v,
              l,
              0.0014 + r() ** 3 * 0.0036,
              q,
              0.03,
              0.78 + r() * 0.28,
              0,
              0,
              0,
            )
          } else
            ember(
              p[0] + x,
              p[1] + y,
              p[2] + z,
              x * 5 + bell() * 0.8 - dir * 0.3,
              0.9 + r() * r() * 3.6,
              z * 5,
              0.25 + r() * r() * 0.95,
              1.15,
              -0.9,
            )
        }
        if (r() < n * 0.3 * share && !low)
          dark(
            p[0] + bell() * 0.1,
            p[1] + bell() * 0.1,
            p[2] - 0.06,
            bell() * 0.5 - dir * 0.2,
            0.5 + r() * 0.8,
            0.5 + r() * 0.5,
            0.1 + r() * 0.07,
            0.34 + r() * 0.3,
            0.5,
            r() < 0.5 ? SOOT : ASH,
          )
      }
      const c = where('chest')
      if (c) light(c[0], c[1], c[2] + 0.5, GLOW, 1.7 * (come ? k : 1), 4.2, 9)
    },
    vanish(where: Locate, dir: number, hot: boolean) {
      let x = 0,
        y = 0
      for (const [bone, share] of PARTS) {
        const p = where(bone)
        if (!p) continue
        if (bone === 'chest') {
          x = p[0]
          y = p[1]
        }
        const m = Math.round(15 * share * few * (hot ? 1.4 : 1))
        for (let i = 0; i < m; i++)
          ember(
            p[0] + bell() * 0.14,
            p[1] + bell() * 0.15,
            p[2] + bell() * 0.14,
            dir * (0.2 + r() * 1.7) + bell() * 1.3,
            0.5 + r() * r() * 4.2,
            bell() * 1.2,
            0.3 + r() * r() * 1.2,
            1.2,
            -0.5,
          )
        for (let i = 0; i < (low ? 1 : share > 0.8 ? 3 : 1); i++)
          dark(
            p[0] + bell() * 0.09,
            p[1] + bell() * 0.12,
            p[2] - 0.04 + bell() * 0.1,
            dir * (0.25 + r() * 0.7) + bell() * 0.25,
            0.25 + r() * 0.7,
            0.62 + r() * 0.6,
            0.13 + share * 0.05,
            0.4 + r() * 0.34,
            0.68,
            i % 2 ? ASH : SOOT,
          )
        for (let i = 0; i < (low ? 1 : share > 1 ? 7 : share > 0.8 ? 5 : 2); i++)
          dark(
            p[0] + bell() * 0.05,
            p[1] + bell() * 0.07 + 0.02,
            p[2] + bell() * 0.05,
            dir * (0.06 + r() * 0.22),
            0.05 + r() * 0.22,
            0.62 + r() * 0.48,
            0.13 + share * 0.05,
            0.25 + r() * 0.15,
            1,
            i % 3 ? CLOUD : SOOT,
          )
        if (share > 0.6) {
          rag.flip = r() < 0.5
          smoke.add(
            BURST,
            p[0],
            p[1],
            p[2] - 0.02,
            dir * (0.2 + r() * 0.5),
            0.2 + r() * 0.4,
            0,
            0.46 + r() * 0.22,
            0.15 + share * 0.07,
            0.36 + share * 0.1,
            round(),
            bell(),
            0.8,
            SOOT[0],
            SOOT[1],
            SOOT[2],
            0.1,
            rag,
          )
        }
      }
      for (let i = 0; i < 4; i++)
        dust(
          x + bell() * 0.3,
          0.04,
          bell() * 0.2,
          (i % 2 ? 1 : -1) * (0.6 + r()),
          0,
          0.5 + r() * 0.4,
          0.14,
          0.44 + r() * 0.2,
          0.4,
          ASH,
        )
      flash.add(CORE, x, y, 0.1, dir * 0.3, 0.95, 0, 0.075, 0.2, 0.34, 0.8, 1, 0.74, 0.4, 0.5, bell())
      light(x, y + 0.1, 0.55, GLOW, 2.6 * (hot ? 1.3 : 1), 5, 7)
      warp.add(PUNCH, x, y, 0.1, 0, 1, 0, 0.16, 0.5, 0.25, 0.9, 1)
      warp.add(BREATH, x, y + 0.5, -0.3, 0, 1, 0, 0.8, 0.4, 0.8, 0.8, 1)
    },
    appear(x: number, dir: number, hot: boolean) {
      for (let i = 0; i < (low ? 3 : 7); i++) {
        const y = 0.25 + r() * 1.4
        dark(
          x + bell() * 0.22,
          y,
          -0.05 + bell() * 0.1,
          bell() * 1.6,
          0.2 + r() * 0.6,
          0.45 + r() * 0.4,
          0.16,
          0.48 + r() * 0.3,
          0.58,
          i % 2 ? ASH : SOOT,
        )
      }
      for (let i = 0; i < 46 * few; i++) {
        const a = round(),
          s = 1 + r() * r() * 4.5
        ember(
          x + Math.cos(a) * 0.1,
          0.3 + r() * 1.35,
          bell() * 0.2,
          Math.cos(a) * s,
          Math.sin(a) * s * 0.6 + 0.4,
          bell() * s * 0.4,
          0.14 + r() * r() * 0.6,
          1.1,
          1,
        )
      }
      for (const s of [-1, 1])
        for (let i = 0; i < 2; i++)
          dust(x + s * 0.1, 0.04, bell() * 0.2, s * (1.3 + r()), 0, 0.45 + r() * 0.3, 0.13, 0.42 + r() * 0.2, 0.42, ASH)
      light(x, 1.05, 0.55, GLOW, 2.2 * (hot ? 1.3 : 1), 4.6, 8)
      warp.add(PUNCH, x, 1, 0.1, dir, 0, 0, 0.14, 0.2, 0.7, 1, 1)
    },

    draw(side: number, a: number[], b: number[], k: number, dir: number) {
      const q = bows[side],
        lead = (a[0] - b[0]) * dir >= 0 ? a : b,
        rear = lead === a ? b : a
      q.asked = 0
      q.dir = dir
      q.k = k
      q.loose = 9
      for (let i = 0; i < 3; i++) {
        q.grip[i] = lead[i]
        q.nock[i] = rear[i]
      }
      let dx = lead[0] - rear[0],
        dy = lead[1] - rear[1]
      const l = Math.hypot(dx, dy) || 1
      if (l < 0.22 || dx * dir < 0.1) {
        dx = dir
        dy = -0.12
      } else {
        dx /= l
        dy /= l
      }
      q.way[0] = dx
      q.way[1] = dy
      q.up[0] = -dy * dir
      q.up[1] = dx * dir
      q.up[2] = -0.2
    },
    born(s: Projectile) {
      const q = arrows.find((o) => o.id === null) || arrows.reduce((o, p) => (p.flown > o.flown ? p : o))
      const w = bows[s.side],
        held = w.asked < 5,
        x = s.prevX ?? s.x
      Object.assign(q, {
        id: s.id,
        side: s.side,
        x,
        y: s.y,
        dir: s.dir,
        v: s.v ?? 9,
        flown: 0,
        gone: 0,
        step: 0,
        seed: r(),
      })
      q.off[0] = 0
      q.off[1] = held ? w.grip[1] + (w.way[1] || 0) * 0.3 - s.y : 0
      q.off[2] = held ? w.grip[2] - DEPTH : 0
      w.loose = 0
      const hx = held ? w.grip[0] : x,
        hy = held ? w.grip[1] : s.y
      warp.add(PUNCH, hx, hy, 0.1, s.dir, 0, 0, 0.13, 0.12, 0.42, 1, 1)
      flash.add(CORE, hx + s.dir * 0.1, hy, 0.14, s.dir, 0, 0, 0.05, 0.14, 0.26, 1, 1, 0.84, 0.52, 0.5, 0)
      light(hx + s.dir * 0.2, hy, 0.5, GLOW, 2.0, 4.5, 9)
      for (let i = 0; i < 26 * few; i++) {
        const v = q.v * (0.15 + r() ** 1.6 * 0.8)
        ember(
          hx,
          hy + bell() * 0.05,
          DEPTH + bell() * 0.05,
          s.dir * v,
          bell() * v * 0.22 + 0.2,
          bell() * v * 0.18,
          0.1 + r() * r() * 0.45,
        )
      }
    },
    fly(id: number, x: number, y: number, moved: number, v: number) {
      const q = arrows.find((o) => o.id === id)
      if (!q) return
      q.x = x
      q.y = y
      q.flown += moved
      q.step += moved
      const near = Math.exp(-q.flown / 0.42),
        hy = y + q.off[1] * near,
        hz = DEPTH + q.off[2] * near
      while (q.step > 0.05) {
        q.step -= 0.05
        const X = x - q.dir * (q.step + r() * 0.3)
        if (!low || r() < 0.5)
          ember(
            X,
            hy + bell() * 0.035,
            hz + bell() * 0.05,
            q.dir * v * (0.04 + r() * 0.22),
            bell() * 0.5 + 0.15,
            bell() * 0.4,
            0.16 + r() * r() * 0.7,
            0.9,
            2.4,
          )
      }
      if (!low && moved > 0 && r() < moved * 3.4)
        dark(
          x - q.dir * (LONG * 0.9),
          hy + 0.03,
          hz - 0.08,
          q.dir * v * 0.06,
          0.22 + r() * 0.3,
          0.5 + r() * 0.4,
          0.05,
          0.24 + r() * 0.16,
          0.36,
        )
      if (hy < 0.5 && moved > 0 && r() < moved * 1.5)
        dust(
          x - q.dir * LONG,
          0.03,
          hz + bell() * 0.12,
          q.dir * (0.5 + r()),
          0,
          0.4 + r() * 0.3,
          0.07,
          0.24 + r() * 0.12,
          0.26,
        )
    },
    gone(id: number) {
      const q = arrows.find((o) => o.id === id)
      if (q) {
        q.id = null
        q.gone = 0.07
      }
    },

    statue(x: number, _dir: number) {
      for (let i = 0; i < (low ? 4 : 9); i++)
        dust(
          x + bell() * 0.2,
          i < 5 ? 0.04 : 0.4 + r() * 1.1,
          bell() * 0.16,
          (i % 2 ? 1 : -1) * (0.5 + r() * 1.1),
          i < 5 ? 0 : -0.35,
          0.45 + r() * 0.45,
          0.12,
          0.4 + r() * 0.26,
          0.42,
        )
      for (let i = 0; i < 12; i++)
        chunk(
          x + bell() * 0.22,
          0.3 + r() * 1.3,
          0.1 + bell() * 0.16,
          bell() * 0.9,
          0.3 + r() * 0.8,
          0.3 + bell() * 0.6,
          0.004 + r() * r() * 0.012,
          1.8,
        )
      marks.add(DUST, x, 0, round(), 0.5, 1.2, 14, 0.5)
    },
    crumble(x: number, dir: number, p: number, struck: boolean) {
      for (let i = 0; i < (low ? 9 : 16); i++) {
        const h = 0.55 + r() * 0.95
        chunk(
          x + bell() * 0.12,
          h,
          bell() * 0.1,
          dir * (0.3 + r() * 1.7) * p + bell() * 0.7,
          0.2 + r() * 1.5 * p,
          bell() * 0.8,
          i < 4 ? 0.085 + r() * 0.035 : 0.045 + r() * 0.035,
          2.8 + r() * 1.6,
          0.62,
        )
      }
      const y = 1.02
      for (let i = 0; i < 46; i++) {
        const h = r() * 1.62,
          big = i < 12
        chunk(
          x + bell() * 0.2,
          h,
          bell() * 0.18,
          dir * (0.4 + r() * 2.6) * p + bell() * 1.2,
          0.4 + r() * 2.0 * p,
          bell() * 1.3,
          big ? 0.026 + r() * 0.03 : 0.006 + r() * r() * 0.018,
          2.4 + r() * 1.6,
          0.55,
        )
      }
      for (let i = 0; i < (low ? 6 : 13); i++) {
        const h = 0.1 + r() * 1.5
        dust(
          x + bell() * 0.2,
          h,
          bell() * 0.2,
          dir * (0.3 + r() * 1.5) * p + bell() * 0.8,
          bell() * 0.4,
          0.55 + r() * 0.65,
          0.18 + r() * 0.08,
          0.55 + r() * 0.45,
          0.55,
          i % 3 ? PALE : STONE,
        )
      }
      out.surge(x, 0, 0.55 + p * 0.25, 0.34)
      marks.add(DUST, x, 0, round(), 0.85, 1.3, 30, 0.7)
      if (struck) {
        flash.add(CORE, x, y, 0.16, dir || 1, 0.2, 0, 0.05, 0.13, 0.22, 0.9, 1, 0.92, 0.78, 0.5, bell())
        warp.add(PUNCH, x, y, 0.1, dir || 1, 0, 0, 0.12, 0.15, 0.6, 0.9)
      }
    },
    chip(x: number, y: number, dir: number) {
      for (let i = 0; i < 16; i++)
        chunk(
          x,
          y + bell() * 0.1,
          0.1 + bell() * 0.1,
          -dir * (0.4 + r() * 2.6),
          0.3 + r() * 2.2,
          bell() * 1.2,
          0.005 + r() * r() * 0.018,
          2.2,
        )
      for (let i = 0; i < 4; i++)
        dust(x, y + bell() * 0.1, 0.05, -dir * (0.6 + r()), 0.2, 0.4 + r() * 0.3, 0.1, 0.34 + r() * 0.16, 0.5)
    },
    crust(where: Locate, p: number, dir: number) {
      for (const [bone, share] of PARTS) {
        const q = where(bone)
        if (!q) continue
        const n = Math.round((p > 0 ? 3.4 : 1.4) * share)
        for (let i = 0; i < n; i++)
          chunk(
            q[0] + bell() * 0.1,
            q[1] + bell() * 0.1,
            q[2] + 0.08 + bell() * 0.08,
            dir * r() * 2.6 * p + bell() * (0.5 + p),
            0.2 + r() * (0.7 + 1.9 * p),
            0.3 + bell() * 1.0,
            0.006 + r() * r() * (p > 0 ? 0.024 : 0.012),
            2.0 + r(),
          )
        if (r() < 0.75 * share)
          dust(q[0], q[1], q[2], dir * r() * p + bell() * 0.5, 0.1, 0.4 + r() * 0.35, 0.11, 0.34 + r() * 0.2, 0.42)
      }
    },

    update(t: number, real: number) {
      for (const q of bows) {
        q.asked += real * 60
        if (q.loose < 9) q.loose += t
        const want = q.asked < 2.5 ? 1 : 0,
          was = q.on
        q.on = want ? Math.min(1, q.on + t * 9) : Math.max(0, q.on - real * 5.5)
        if (!(q.on > 0)) continue
        const g = q.grip,
          out_ = smooth(0, 0.42, want ? Math.min(q.k * 1.15, q.on) : q.on),
          pull = smooth(0.22, 0.88, q.k),
          hum = q.loose < 0.4 ? Math.sin(q.loose * 95) * Math.exp(-q.loose * 13) * 0.05 : 0,
          heat = (want ? 0.55 + 0.45 * smooth(0.1, 0.8, q.k) : q.on) * (was > 0 ? 1 : 0.5),
          [wx, wy] = q.way,
          S = 0.66 * (1 - 0.1 * pull)
        for (const s of [1, -1]) {
          const back = 0.1 + 0.2 * pull,
            H = S * out_ * (s > 0 ? 1.05 : 0.95)
          for (let i = 0; i < 3; i++) {
            const d = i === 0 ? wx : i === 1 ? wy : 0
            A[i] = g[i]
            B[i] = g[i] + q.up[i] * s * H * 0.62 + d * (0.075 - 0.02 * pull)
            C[i] = g[i] + q.up[i] * s * H - d * back
          }
          strokes.add(A, B, C, 0.021, 0.008, heat, { flow: 1.1, seed: q.seed + s * 0.31 })
          if (out_ > 0.9 && (want || q.on > 0.5)) {
            for (let i = 0; i < 3; i++) {
              const d = i === 0 ? wx : i === 1 ? wy : 0,
                rest = g[i] - d * (0.11 + hum)
              A[i] = want && q.loose > 8 ? lerp(rest, q.nock[i], smooth(0.25, 0.5, q.k)) : rest
              B[i] = (A[i] + C[i]) / 2
            }
            strokes.add(A, B, C, 0.0045, 0.0045, heat * 0.62, { flow: 0.3, seed: q.seed + s * 0.77 })
          }
        }
        if (want && q.k > 0.34) {
          const n = smooth(0.34, 0.62, q.k),
            L = 0.3 + 0.5 * n
          for (let i = 0; i < 3; i++) {
            const d = i === 0 ? wx : i === 1 ? wy : 0
            q.tip[i] = g[i] + d * 0.24
            A[i] = q.tip[i] - d * L * n
            B[i] = (A[i] + q.tip[i]) / 2
          }
          strokes.add(A, B, q.tip, 0.01, 0.017, 0.35 + 0.65 * n, { flow: -1.6, kind: 1, seed: q.seed })
        }
        q.owed += t * 34 * few * heat
        while (q.owed > 1) {
          q.owed--
          const s = bell(),
            H = S * out_ * s
          ember(
            g[0] + q.up[0] * H,
            g[1] + q.up[1] * H,
            g[2] + bell() * 0.04,
            bell() * 0.5,
            0.5 + r() * 1.4,
            bell() * 0.4,
            0.18 + r() * r() * 0.6,
            0.85,
            -0.6,
          )
        }
        light(g[0] + q.dir * 0.05, Math.max(g[1], 0.6), g[2] + 0.42, GLOW, 1.9 * heat * out_, 4, 12, q.lamp)
      }
      for (const q of arrows) {
        const live = q.id !== null
        if (!live && !(q.gone > 0)) continue
        if (!live) q.gone -= real
        const near = Math.exp(-q.flown / 0.42),
          before = Math.exp(-Math.max(0, q.flown - LONG) / 0.42),
          L = Math.min(LONG, 0.42 + q.flown),
          heat = live ? 1 : Math.max(0, q.gone / 0.07)
        q.head[0] = q.x + q.dir * 0.06
        q.head[1] = q.y + q.off[1] * near
        q.head[2] = DEPTH + q.off[2] * near
        q.tail[0] = q.x - q.dir * L
        q.tail[1] = q.y + q.off[1] * before + 0.015
        q.tail[2] = DEPTH + q.off[2] * before
        for (let i = 0; i < 3; i++) q.bend[i] = (q.head[i] + q.tail[i]) / 2
        strokes.add(q.tail, q.bend, q.head, 0.012, 0.024, heat, { flow: -q.v * 0.55, kind: 1, seed: q.seed })
        if (live) {
          light(q.head[0] - q.dir * 0.15, Math.max(q.head[1] + 0.16, 0.42), q.head[2] + 0.4, GLOW, 2.3, 4.2, 13, q.lamp)
          if (!low) light(q.head[0] - q.dir * 0.3, Math.max(q.head[1], 0.5), -0.85, GLOW, 5, 5.5, 13, q.back)
        }
      }
    },
    clear() {
      for (const q of bows) {
        q.on = 0
        q.asked = 9
        q.loose = 9
      }
      for (const q of arrows) {
        q.id = null
        q.gone = 0
      }
      strokes.clear()
    },
  }
}
