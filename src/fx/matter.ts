import type { MatterOptions, Floor, Shower } from './material.ts'
import { SOOT, RUST, scatter } from './material.ts'
import { createPlumes, type Plumes } from './plumes.ts'
import { WISP, ROLL } from './smoke.ts'
import { SWEAT, BLOOD } from './liquid.ts'
import { clamp, lerp, smooth } from '../math.ts'
export { SOOT, ASH, STEAM, PALE } from './material.ts'
export type Gore = 'full' | 'low' | 'off'
export interface Matter extends Plumes {
  bell: () => number
  gore: Gore
  paved: string | undefined
  wet: boolean
  shower(x: number, y: number, z: number, dx: number, dy: number, b: Shower, options?: ShowerOptions): void
  fan(x: number, y: number, z: number, dx: number, dy: number, n: number, long: number, speed: number): void
  grind(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    n: number,
    secs: number,
    speed: number,
    cold?: number,
    wide?: number,
  ): void
  rail(x: number, y: number, s: number, p: number): void
  shed(x: number, y: number, s: number, p: number): void
  embers(x: number, y: number, z: number, dx: number, dy: number, n: number, size: number, cold?: number): void
  slag(x: number, y: number, z: number, dx: number, dy: number, power: number, n: number): void
  whip(
    kind: number,
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    n: number,
    speed: number,
    options?: WhipOptions,
  ): void
  sweat(x: number, y: number, z: number, dx: number, dy: number, n: number, speed: number): void
  blood(x: number, y: number, z: number, dx: number, dy: number, n: number, speed: number, hard: number): void
  spurt(x: number, y: number, z: number, dx: number, dy: number, dz: number, k: number): void
  hang(x: number, y: number, z: number, dx: number, dy: number, wet: number): void
  spit(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    fx: number,
    fy: number,
    fz: number,
    vx: number,
    vy: number,
    n: number,
    speed: number,
    red: number,
    step: number,
  ): void
  stream(x: number, y: number, z: number, dx: number, dy: number, dz: number, n: number, t: number, clock: number): void
  spray(dx: number, dy: number, a: number, b: number, to: number[]): number[]
}
interface ShowerOptions {
  n?: number
  cold?: number
  back?: boolean
  fork?: number
  spread?: number
}
interface WhipOptions {
  arcs?: number
  wide?: number
  size?: number
  loose?: number
  up?: number
}
export function createMatter(options: MatterOptions): Matter {
  const { sparks, smoke, liquid, splash, stones, r, few } = options,
    floor: Floor = { paved: options.paved, wet: false },
    way = scatter()
  let gore: Gore = 'full'
  const finger = new Float32Array(16)
  const bell = () => (r() + r() + r() - 1.5) / 1.5,
    round = () => r() * 6.283
  const held = (t: number) => lerp(1, 0.26, smooth(0.045, 0.12, t)),
    passed = (t: number) => {
      let s = Math.min(t, 0.045)
      for (let a = 0.045; a < t; a += 0.01) s += held(a + 0.005) * Math.min(0.01, t - a)
      return s
    }

  const m: Matter = {
    ...createPlumes(options, floor, bell, round),
    bell,
    set gore(v: Gore) {
      gore = v
    },
    get gore() {
      return gore
    },
    set paved(v) {
      floor.paved = v
    },
    get paved() {
      return floor.paved
    },
    set wet(v) {
      floor.wet = v
    },
    get wet() {
      return floor.wet
    },
    shower(
      x: number,
      y: number,
      z: number,
      dx: number,
      dy: number,
      b: Shower,
      { n = 1, cold = 0, back = false, fork = 0.22, spread = 1 }: ShowerOptions = {},
    ) {
      const fine = Math.round(b.fine * n * few),
        long = Math.round(b.long * n),
        fat = clamp((b.power ?? 1.1) * 1.3 - 0.3, 0.12, 1),
        tilt = clamp(0.55 - (b.power ?? 1.1) * 0.5, 0, 0.4),
        t1 = bell() * 0.5,
        t2 = bell() * 0.8,
        r1 = round(),
        r2 = round(),
        hand = 0.035 + 0.055 * Math.min(b.power ?? 1.1, 1.5)
      for (let i = 0; i < fine + long; i++) {
        const big = i >= fine,
          k = r()
        let a: number, q: number
        const w = big ? 1.8 : 1
        if (k < (big ? 0.2 : 0.28)) {
          a = Math.abs(t1 + bell() * 0.22 * w) * spread
          q = r1 + bell() * 0.6 * w
        } else if (k < (big ? 0.36 : 0.5)) {
          a = Math.abs(t2 + bell() * 0.18 * w) * spread
          q = r2 + bell() * 0.6 * w
        } else if (k < (big ? 0.9 : 0.76)) {
          a = Math.abs(bell()) * (big ? 0.85 : 1.15) * spread
          q = round()
        } else if (k < (big ? 0.98 : 0.93)) {
          a = 1.15 + bell() * 0.7
          q = round()
        } else {
          a = 1.6 + r() * 1.3
          q = round()
        }
        const [wx, wy, out] = way(dx, dy, back ? Math.PI - a : a, q)
        const wz = out + tilt
        const slow = a > 1 && spread < 1.5 ? 0.3 + r() * 0.35 : 1,
          s = b.speed * slow * (big ? 0.28 + r() ** 1.3 * 1.2 : 0.14 + 0.98 * r() ** 1.35),
          drag = big ? 8 + r() * 3 : 6 + r() * 6,
          life = (big ? 0.16 + r() * 0.34 : 0.12 + r() ** 2 * 0.8) * b.life,
          thick = big ? 0.0022 + r() ** 3 * 0.0062 * fat : 0.0011 + r() * r() * r() * 0.0032,
          wait = r() * r() * 0.045 - 0.013,
          o = big ? 0.05 + r() * r() * 0.45 * slow : 0.02 + r() * 0.1
        const c = round(),
          h = hand * Math.sqrt(r()),
          px = x - dy * Math.cos(c) * h,
          py = y + dx * Math.cos(c) * h,
          pz = z + Math.sin(c) * h * 0.7
        sparks.add(
          px + wx * o,
          py + wy * o,
          pz + wz * o + tilt * 0.12,
          wx * s,
          wy * s + (big ? 0 : r() * 0.8),
          wz * s,
          life,
          thick,
          drag,
          big ? 0.026 + r() * 0.04 : 0.011 + r() * 0.018,
          big ? 0.88 + r() * 0.24 : 0.66 + r() * 0.42,
          cold,
          wait,
        )
        if (!big && life > 0.22 && r() < fork)
          sparks.fork(px, py, pz, wx * s, wy * s, wz * s, life, drag, 4 + Math.floor(r() * 4), 0.95, cold)
      }
    },
    fan(x: number, y: number, z: number, dx: number, dy: number, n: number, long: number, speed: number) {
      const a0 = Math.atan2(dy, dx)
      for (let i = 0; i < 8; i++) {
        finger[i * 2] = a0 + ((i - 3.5) / 3.5) * 0.95 + bell() * 0.16
        finger[i * 2 + 1] = 0.3 + r() * 0.7
      }
      for (let i = 0; i < (n + long) * few; i++) {
        const big = i < long * few,
          k = ((r() * 8) | 0) * 2,
          loose = r() < 0.26,
          a = loose ? a0 + (r() * 2 - 1) * 1.45 : finger[k] + bell() * 0.08,
          t = bell() * 0.45,
          v = speed * (loose ? 0.25 + r() * 0.5 : finger[k + 1]) * (big ? 0.75 + r() * 0.5 : 0.12 + 0.95 * r() ** 1.3),
          o = 0.03 + r() * (big ? 0.12 : 0.05),
          c = Math.cos(a),
          s = Math.sin(a)
        sparks.add(
          x + c * o,
          y + s * o,
          z + t * o,
          c * v,
          s * v,
          t * v,
          big ? 0.16 + r() * 0.26 : 0.1 + r() ** 1.7 * 0.75,
          big ? 0.0026 + r() * r() * 0.0042 : 0.0013 + r() ** 3 * 0.0038,
          big ? 8 : 7 + r() * 5,
          big ? 0.026 + r() * 0.03 : 0.01 + r() * 0.018,
          0.82 + r() * 0.3,
          r() < 0.3 ? 0.15 : 0.55 + r() * 0.45,
          r() ** 2 * 0.035 - 0.022,
          undefined,
          0.14,
        )
      }
    },
    grind(
      x: number,
      y: number,
      z: number,
      dx: number,
      dy: number,
      n: number,
      secs: number,
      speed: number,
      cold = 0.8,
      wide = 0.05,
    ) {
      const a0 = Math.atan2(dy, dx)
      for (let i = 0; i < 4; i++) {
        finger[i * 2] = a0 + (i - 1.5) * 0.52 + bell() * 0.22
        finger[i * 2 + 1] = bell() * 0.55
        finger[8 + i * 2] = ((i - 1.5) * 0.7 + bell() * 0.35) * wide
        finger[9 + i * 2] = bell() * 1.6 * wide
      }
      for (let i = 0; i < n * few; i++) {
        const u = r() ** 1.35,
          t = u * secs,
          k = ((r() * 4) | 0) * 2,
          loose = r() < 0.3,
          a = loose ? a0 + bell() * 1.7 : finger[k] + finger[k + 1] * u + bell() * 0.1,
          f = held(t),
          tilt = bell() * 0.5,
          big = r() < 0.16
        const v = (speed * (loose ? 0.1 + r() * 0.45 : 0.25 + r() ** 1.4 * 0.85) * (1 - u * 0.3)) / f,
          life = (0.07 + r() ** 1.5 * 0.22) * f,
          o = 0.015 + r() * 0.05,
          root = loose ? bell() * wide * 1.3 : finger[8 + k] + finger[9 + k] * u
        sparks.add(
          x - dy * root + Math.cos(a) * o,
          y + dx * root + Math.sin(a) * o,
          z + 0.03 + tilt * o,
          Math.cos(a) * v,
          Math.sin(a) * v,
          tilt * v,
          life,
          big ? 0.0034 + r() * 0.0034 : 0.001 + r() ** 3 * 0.0044,
          (7 + r() * 4) / f,
          (0.03 * f) / Math.min(f * 2.4, 1),
          (big ? 0.9 + r() * 0.24 : 0.62 + r() ** 1.5 * 0.5) - u * 0.1,
          r() < 0.5 * (1 - u) ? cold : 0,
          passed(t),
          9.8 / f,
          0,
        )
      }
    },
    rail(x: number, y: number, s: number, p: number) {
      for (let i = 0; i < 16; i++) finger[i] = i < 8 ? r() ** 1.5 : 0.22 + r() ** 1.3 * 0.78
      const at = (o: number, t: number) => {
          t = clamp(t, 0, 6.99)
          const i = t | 0,
            f = t - i
          return lerp(finger[o + i], finger[o + i + 1], f * f * (3 - 2 * f))
        },
        n = 210 * p * few,
        long = 34 * few
      for (let i = 0; i < n + long; i++) {
        const big = i < long
        let a = 0,
          t = 0
        for (let k = 0; k < 4; k++) {
          a = 0.62 + bell() * (r() < 0.3 ? 2.0 : 1.05)
          t = ((a + 1.6) / 4.4) * 7
          if (r() < at(0, t) + 0.06) break
        }
        const v = 29 * at(8, t) * (big ? 0.5 + r() * 0.65 : 0.1 + 0.95 * r() ** 1.6),
          dz = bell() * 0.85 + 0.12,
          l = Math.hypot(1, dz),
          dx = (s * Math.sin(a) * v) / l,
          dy = (Math.cos(a) * v) / l,
          vz = (dz * v) / l,
          o = r() * 0.006,
          pz = bell() * 0.26,
          py = y - r() ** 3 * 0.16
        const life = big ? 0.16 + r() * 0.34 : 0.14 + r() ** 2 * 0.72,
          drag = big ? 5 + r() * 3 : 3.5 + r() * 5
        sparks.add(
          x + dx * o,
          py + dy * o,
          pz + vz * o,
          dx,
          dy,
          vz,
          life,
          big ? 0.002 + r() ** 3 * 0.005 : 0.0011 + r() ** 3 * 0.0032,
          drag,
          big ? 0.022 + r() * 0.03 : 0.01 + r() * 0.018,
          big ? 0.88 + r() * 0.22 : 0.68 + r() * 0.38,
          r() < 0.15 ? 0.3 : 0,
          r() * r() * 0.05 - 0.012,
        )
        if (!big && life > 0.24 && r() < 0.3)
          sparks.fork(x + dx * o, py + dy * o, pz + vz * o, dx, dy, vz, life, drag, 3 + Math.floor(r() * 4), 0.95, 0)
      }
      for (let i = 0; i < 7; i++) {
        const post = i < 2,
          z = i === 0 ? -0.75 : i === 1 ? 0.92 : bell() * 1.7,
          oy = post ? y : y * (i % 2 ? 0.88 : 0.65),
          wait = 0.012 + Math.abs(z) * 0.055 + r() * 0.03,
          lean = bell() * 0.9,
          m = (post ? 26 : 5 + r() * 9) * p * few
        for (let k = 0; k < m; k++) {
          const a = lean + bell() * (r() < 0.35 ? 1.9 : 0.55),
            v = (post ? 13 : 10) * (0.08 + r() ** 1.7),
            dz = bell() * 0.9
          sparks.add(
            x - s * 0.02,
            oy + bell() * 0.05,
            z + bell() * (post ? 0.22 : 0.13),
            -s * Math.sin(a) * v,
            Math.cos(a) * v,
            dz * v,
            0.1 + r() ** 2 * 0.6,
            0.0009 + r() ** 3 * 0.003,
            3 + r() * 5,
            0.01 + r() * 0.02,
            0.7 + r() * 0.4,
            r() < 0.3 ? 0.5 : 0,
            wait + r() * 0.035,
          )
        }
      }
      for (let i = 0; i < 80 * p * few; i++) {
        const v = 0.8 + r() ** 1.8 * 4.6,
          a = 0.3 + r() * 1.5,
          b = bell() * 0.8,
          k = Math.cos(b) * v,
          z = bell() * 1.7
        sparks.add(
          x - s * 0.03,
          i % 3 ? y + bell() * 0.03 : y * 0.65,
          z,
          -s * Math.cos(a) * k,
          Math.sin(a) * k,
          Math.sin(b) * v,
          0.4 + r() * 0.8,
          0.0013 + r() ** 3 * 0.0034,
          1.1 + r() * 1.3,
          0.014 + r() * 0.022,
          0.9 + r() * 0.2,
          0,
          Math.abs(z) * 0.05 + r() ** 2 * 0.1,
          undefined,
          0.2,
        )
      }
    },
    shed(x: number, y: number, s: number, p: number) {
      for (let i = 0; i < 80 * p * few; i++) {
        const u = r(),
          z = bell() * 2.0,
          vx = -s * (0.2 + u * u * 2.6),
          vy = 0.4 + r() * 2.2,
          vz = bell() * 0.5
        liquid.add(
          SWEAT,
          x - s * 0.03,
          y + 0.03,
          z,
          vx,
          vy,
          vz,
          vx * 0.98,
          vy * 0.98,
          vz * 0.98,
          0.0009 + r() ** 3 * 0.0028,
          0.9 + r() * 0.6,
          0,
          Math.abs(z) * 0.04 + r() * 0.03,
          r() < 0.3,
          0.2,
        )
      }
      for (let i = 0; i < 60 * p; i++) {
        const big = r() ** 2.6,
          u = r(),
          z = bell() * 1.5,
          body = Math.abs(z) < 0.75,
          out = (body ? 0.5 - u * 2.4 : 0.3 + u * u * 4.4) * (1 - big * 0.5)
        stones.add(
          x - s * r() * 0.08,
          i % 3 ? y : y * 0.65,
          z,
          -s * out,
          (0.2 + r() * 2.7) * (body ? 0.8 : 1),
          bell() * 1.2 + z * 0.5,
          0.0032 + big * 0.0095,
          2.4 + r(),
          { flat: 0.1 + r() * 0.22, rust: r() < 0.75, steel: 1, wait: Math.abs(z) * 0.05 + r() ** 3 * 0.16 },
        )
      }
      for (let i = 0; i < 12 * p; i++) {
        const z = (i / 12 - 0.5) * 3.0 + bell() * 0.3,
          near = 1 - Math.min(Math.abs(z) / 2.0, 1),
          low = i % 3 === 2,
          k = 0.5 + r() * 0.9
        smoke.add(
          i % 4 ? WISP : ROLL,
          x - s * (0.02 + r() * 0.1),
          (low ? y * 0.65 : y) + 0.02,
          z,
          -s * (0.1 + r() * 0.7),
          (low ? -0.3 : -0.1) - r() * 1.2,
          bell() * 0.4,
          0.55 + r() * 0.55,
          0.07 + near * 0.06,
          (0.2 + 0.22 * near) * k,
          1.571 + bell() * 0.4,
          bell() * 0.5,
          (0.6 + 0.5 * near) * (0.6 + r() * 0.6),
          ...RUST,
          0,
          {
            drag: 2.2,
            lift: -1.2,
            grow: 4.5,
            wait: Math.abs(z) * 0.05 + r() * 0.03,
            long: 1.6 + r() * 0.6,
            flip: r() < 0.5,
            from: (r() * 3) | 0,
          },
        )
      }
    },
    embers(x: number, y: number, z: number, dx: number, dy: number, n: number, size: number, cold = 0) {
      for (let i = 0; i < n * few; i++) {
        const [wx, wy, wz] = way(dx, dy, r() < 0.7 ? Math.abs(bell()) * 1.1 : r() * 3, round())
        const s = size * (1.5 + r() ** 1.5 * 13)
        sparks.add(
          x + wx * 0.06 + bell() * 0.09,
          y + wy * 0.06 + bell() * 0.09,
          z + wz * 0.06 + bell() * 0.07,
          wx * s,
          wy * s + r() * 0.8,
          wz * s,
          0.2 + r() ** 1.8 * 1.1,
          0.0009 + r() ** 4 * 0.0072,
          5.5 + r() * 5,
          0.012 + r() * 0.012,
          0.5 + r() ** 2.2 * 0.5,
          cold,
          r() * 0.03,
          1.0,
        )
      }
    },
    slag(x: number, y: number, z: number, dx: number, dy: number, power: number, n: number) {
      for (let i = 0; i < n; i++) {
        const [wx, wy, wz] = way(dx, dy, r() < 0.7 ? Math.abs(bell()) * 1.0 : 1.3 + bell() * 0.5, round())
        const s = (1.4 + r() ** 1.4 * 5.0) * (0.6 + power * 0.45)
        sparks.drop(
          x + wx * 0.05,
          y + wy * 0.05,
          z + wz * 0.05,
          wx * s,
          wy * s + 1.0 + r() * 2.0,
          wz * s,
          0.85 + r() * 1.6,
          0.0036 + r() * r() * 0.008,
          1.0 + r() * 0.14,
          r() * 0.03,
        )
      }
    },
    whip(
      kind: number,
      x: number,
      y: number,
      z: number,
      dx: number,
      dy: number,
      n: number,
      speed: number,
      { arcs = 4, wide = 1, size = 1, loose = 0.35, up = 0.5 }: WhipOptions = {},
    ) {
      n *= few
      const red = kind === BLOOD
      for (let a = 0; a < arcs; a++) {
        const a0 = bell() * 0.75 * wide,
          turn = (0.35 + r() * 0.75) * (r() < 0.5 ? -1 : 1) * wide,
          b0 = bell() * 0.9,
          b1 = b0 + bell() * 0.9,
          v0 = 0.25 + r() * 0.35,
          v1 = 0.5 + r() * 0.55,
          wave = round(),
          m = ((n * (1 - loose)) / arcs) * (0.6 + r() * 0.8),
          cord = Math.max(2, Math.round(m * (red ? 0.11 : 0.24))),
          late = r() * 0.015,
          open = red ? 0.03 : 0.008
        let wx = 0,
          wy = 0,
          wz = 0
        const fling = (t: number, k: number) => {
          const g = a0 + turn * t,
            h = b0 + (b1 - b0) * t,
            c = Math.cos(g),
            s = Math.sin(g),
            v = speed * k * lerp(v0, v1, t) * (1 + 0.13 * Math.sin(t * 7 + wave))
          wx = (dx * c - dy * s) * Math.cos(h) * v
          wy = (dy * c + dx * s) * Math.cos(h) * v + up
          wz = Math.sin(h) * 0.75 * v
        }
        for (let i = 0; i < m; i++) {
          const long = i < cord,
            t = long ? (i + r() * 0.4) / cord : r(),
            k = 1 + bell() * (long ? 0.015 : 0.07),
            o = 0.02 + r() * 0.03
          fling(t, k)
          const tx = wx,
            ty = wy,
            tz = wz
          if (long) fling(t + (0.6 + r()) / Math.max(cord, red ? 8 : 16), k)
          const f = long ? 1 : 0.985
          liquid.add(
            kind,
            x + dx * o + bell() * (long ? open : 0.02),
            y + dy * o + bell() * (long ? open * 1.25 : 0.03),
            z + bell() * (long ? open + 0.007 : 0.05),
            wx,
            wy,
            wz,
            tx * f,
            ty * f,
            tz * f,
            size *
              (long
                ? (red ? 0.0005 + r() ** 3 * 0.002 : 0.0014 + r() * r() * 0.0018) * (1.3 - t * 0.6)
                : red
                  ? 0.0007 + r() ** 5 * 0.0036
                  : 0.0006 + r() ** 4 * 0.0029),
            0.6 + r() * 0.9,
            long ? (red ? 4 : 7) + r() * 6 : 0,
            late + r() * 0.006,
            red || r() < 0.3,
            long ? 0.35 : 0.2,
          )
        }
      }
      for (let i = 0; i < n * loose; i++) {
        const [wx, wy, wz] = way(dx, dy, Math.abs(bell()) * 1.05 * wide, round())
        const k = r(),
          s = speed * (0.1 + k ** 1.5 * 1.0),
          o = r() * 0.06
        liquid.add(
          kind,
          x + wx * o,
          y + wy * o + bell() * 0.04,
          z + bell() * 0.06,
          wx * s,
          wy * s + up,
          wz * s,
          wx * s * 0.985,
          wy * s * 0.985 + up,
          wz * s * 0.985,
          size * (red ? 0.0007 + (r() * 0.75 + k * 0.25) ** 6 * 0.0044 : 0.0006 + r() ** 5 * 0.0028),
          0.5 + r() * 0.8,
          0,
          r() * 0.03,
          red || r() < 0.3,
          0.2,
        )
      }
    },
    sweat(x: number, y: number, z: number, dx: number, dy: number, n: number, speed: number) {
      this.whip(SWEAT, x, y, z, dx, dy, n, speed, { arcs: 2 + ((n / 45) | 0), size: 1.4, loose: 0.5, up: 0.9 })
    },
    blood(x: number, y: number, z: number, dx: number, dy: number, n: number, speed: number, hard: number) {
      if (gore === 'off') {
        for (let i = 0; i < n * 3; i++) {
          const [wx, wy, wz] = way(dx, dy, Math.abs(bell()) * 0.8, round())
          const s = speed * (0.4 + r())
          sparks.add(x, y, z, wx * s, wy * s + r(), wz * s, 0.15 + r() * 0.35, 0.0024, 4, 0.022, 0.9)
        }
        smoke.add(WISP, x, y, z + 0.1, dx * 1.6, dy * 1.6, 0.1, 0.6, 0.08, 0.34, round(), r() - 0.5, 0.3, ...SOOT)
        return
      }
      if (gore === 'low') n = Math.ceil(n * 0.4)
      const last = hard > 1.85 && gore !== 'low',
        sheets = n > 19 ? 4 : n > 11 ? 3 : n > 5 ? 2 : 1
      for (let i = 0; i < sheets; i++) {
        const main = last && i < 2
        const [wx, wy, wz] = way(dx, dy, i ? 0.25 + r() * 0.45 : r() * 0.2, round())
        const o = i ? 0.035 : 0
        splash.add(
          BLOOD,
          x + dx * 0.02 + bell() * o,
          y + dy * 0.02 + bell() * o,
          z + 0.04 + bell() * o,
          wx,
          wy,
          wz,
          (2.2 + Math.min(speed, 12) * 0.3) * hard * (i ? 0.6 + r() * 0.3 : 0.9 + r() * 0.25),
          {
            wide: main ? 0.95 + r() * 0.35 : 0.55 + r() * 0.55,
            turn: main ? 0.35 : 1,
            which: i ? -1 : r() < 0.3 ? 4 : -1,
            wait: i * 0.012 - (hard - 1) * 0.045,
            life: main ? 0.75 + r() * 0.25 : 0.45 + r() * 0.25,
            pace: main ? 0.5 + r() * 0.2 : 0.65 + r() * 0.55,
            stain: i > 1 ? 0 : (0.07 + Math.min(n, 22) * 0.01) * (i ? 0.55 : 1) * (0.8 + r() * 0.4),
          },
        )
      }
      this.whip(BLOOD, x, y, z, dx, dy, Math.min(n, 16) * 18, Math.min(speed, 13), {
        arcs: 1 + Math.round(Math.min(n, 12) / 5),
        size: 1.5,
        loose: 0.6,
      })
    },
    spurt(x: number, y: number, z: number, dx: number, dy: number, dz: number, k: number) {
      if (gore === 'off') return this.blood(x, y, z, dx, dy, Math.round(3 + k * 13), 3 + k * 6, 1)
      k = Math.min(gore === 'low' ? k * 0.4 : k, 1.4)
      const l = Math.hypot(dx, dy, dz) || 1
      dx /= l
      dy /= l
      dz /= l
      const w = Math.hypot(dx, dz),
        sx = w > 0.05 ? -dz / w : 1,
        sz = w > 0.05 ? dx / w : 0,
        tx = -sz * dy,
        ty = sz * dx - sx * dz,
        tz = sx * dy,
        hard = 3.8 + k * 2.8,
        jets = 2 + Math.round(k),
        n = Math.round((9 + k * 6) * few),
        lean = bell() * 0.8,
        cl = Math.cos(lean),
        sl = Math.sin(lean),
        pushes = Math.round((3 + k * 3) * Math.max(few, 0.6))
      for (let i = 0; i < pushes; i++) {
        const a = bell() * (0.1 + i * 0.07),
          b = bell() * (0.1 + i * 0.07)
        splash.add(
          BLOOD,
          x,
          y,
          z,
          dx + sx * a + tx * b,
          dy + ty * b,
          dz + sz * a + tz * b,
          hard * (1.08 - i * 0.13) * (0.85 + r() * 0.3),
          {
            wide: 0.22 + r() * r() * 0.34,
            turn: 0.5,
            wait: i * (0.026 + r() * 0.018),
            life: 0.5 + r() * 0.3,
            pace: 0.66 + r() * 0.44,
            stain: i ? 0 : 0.05 + k * 0.06,
          },
        )
      }
      for (let j = 0; j < jets; j++) {
        const at = ((j + 0.2 + r() * 0.6) / jets) * 2 - 1,
          o = at * (0.04 + k * 0.04),
          px = x + o * (sx * cl + tx * sl),
          py = y + o * ty * sl,
          pz = z + o * (sz * cl + tz * sl),
          v0 = hard * (0.55 + r() * 0.6),
          a0 = at * 0.16 + bell() * 0.14,
          b0 = bell() * 0.16,
          wa = round(),
          wb = round(),
          last = 0.05 + k * 0.04 + r() * 0.03,
          thick = 0.0018 + k * 0.0012 + r() * 0.0014
        for (let i = 0; i < n; i++) {
          const t = i / n,
            v = v0 * (0.62 + 0.38 * Math.abs(Math.sin(t * 9 + wa))) * (1 - t * 0.5),
            a = a0 + 0.1 * Math.sin(t * 9 + wa),
            b = b0 + 0.1 * Math.sin(t * 8 + wb),
            ux = dx + sx * a + tx * b,
            uy = dy + ty * b,
            uz = dz + sz * a + tz * b,
            wait = t * last + r() * 0.002,
            tail = 0.74 + r() * 0.14
          liquid.add(
            BLOOD,
            px,
            py,
            pz,
            ux * v,
            uy * v + 0.25,
            uz * v,
            ux * v * tail,
            uy * v * tail + 0.25,
            uz * v * tail,
            thick * (0.6 + r() * 0.8) * (1.15 - t * 0.5),
            0.55 + r() * 0.8,
            2.5 + r() * 5,
            wait,
            true,
            0.3,
          )
          for (let q = r() < 0.5 ? 2 : 1; q > 0; q--) {
            const f = v * (0.45 + r() * 0.85),
              g = bell() * 0.3,
              u = bell() * 0.3,
              vx = (ux + sx * g + tx * u) * f,
              vy = (uy + ty * u) * f,
              vz = (uz + sz * g + tz * u) * f
            liquid.add(
              BLOOD,
              px,
              py,
              pz,
              vx,
              vy + 0.25,
              vz,
              vx * 0.985,
              vy * 0.985 + 0.25,
              vz * 0.985,
              0.0008 + r() ** 4 * 0.0044,
              0.5 + r() * 0.8,
              0,
              wait,
              r() < 0.5,
              0.2,
            )
          }
        }
      }
    },
    hang(x: number, y: number, z: number, dx: number, dy: number, wet: number) {
      this.whip(SWEAT, x, y, z, dx, dy + 0.25, 190 * wet, 4.6, { arcs: 6, size: 1.5, wide: 1.4, loose: 0.4, up: 0.7 })
      this.embers(x, y, z, dx, dy, 70, 0.42)
    },
    spit(ax, ay, az, bx, by, bz, fx, fy, fz, vx, vy, n, speed, red, step) {
      if (gore === 'off') red = 0
      else if (gore === 'low') red *= 0.4
      const l = Math.hypot(fx, fy, fz) || 1
      fx /= l
      fy /= l
      fz /= l
      const w = Math.hypot(fx, fz) || 1,
        sx = -fz / w,
        sz = fx / w,
        tx = -sz * fy,
        ty = sz * fx - sx * fz,
        tz = sx * fy
      for (n = Math.floor(n * few + r()); n > 0; n--) {
        const k = r(),
          long = r() < 0.22,
          kind = r() < red ? BLOOD : SWEAT,
          a = Math.abs(bell()) * (long ? 0.42 : 0.7),
          q = round(),
          c = Math.cos(a),
          p = Math.sin(a) * Math.cos(q),
          t = Math.sin(a) * Math.sin(q) * 0.8,
          s = speed * (1 - a * 0.45) * (0.16 + r() ** 1.5 * 1.0),
          e = long ? 0.8 + r() * 0.15 : 0.975 + r() * 0.024
        const dx = (fx * c + sx * p + tx * t) * s,
          dy = (fy * c + ty * t) * s,
          dz = (fz * c + sz * p + tz * t) * s,
          u = (r() - 0.5) * 0.8
        liquid.add(
          kind,
          ax + (bx - ax) * k + bell() * 0.012,
          ay + (by - ay) * k + bell() * 0.008,
          az + (bz - az) * k + bell() * 0.012,
          dx + vx,
          dy + vy + 0.2,
          dz,
          dx * e + vx,
          dy * e + vy + 0.2 + (long ? u : 0),
          dz * e,
          (kind === BLOOD ? 2 : 1.3) * (long ? 0.0012 + r() * r() * 0.0016 : 0.0009 + r() ** 3 * 0.0026),
          0.5 + r() * 0.8,
          long ? 4 + r() * 6 : 0,
          k * step,
          kind === BLOOD,
          long ? 0.6 + r() * 0.6 : 0.5,
        )
      }
    },
    stream(x: number, y: number, z: number, dx: number, dy: number, dz: number, n: number, t: number, clock: number) {
      const flat = Math.hypot(dx, dy) > 0.3,
        l = flat ? Math.hypot(dx, dy) : Math.hypot(dx, dz) || 1,
        ux = flat ? -dy / l : dz / l,
        uy = flat ? dx / l : 0,
        uz = flat ? 0 : -dx / l,
        vx = dy * uz - dz * uy,
        vy = dz * ux - dx * uz,
        vz = dx * uy - dy * ux
      const sway = Math.sin(clock * 23 + x * 9) * 0.1 + Math.sin(clock * 51 + y * 7) * 0.07,
        nod = Math.sin(clock * 31 + z * 5) * 0.08
      for (let i = 0; i < n; i++) {
        const k = r(),
          kind = k < 0.46 ? 0 : k < 0.86 ? 1 : 2,
          a = Math.abs(bell()) * (kind === 0 ? 0.2 : kind === 1 ? 0.95 : 1.9),
          q = r() * 6.283,
          sa = Math.sin(a),
          ca = Math.cos(a),
          e = Math.cos(q) * sa + sway * ca,
          f = Math.sin(q) * sa + nod * ca,
          gx = dx * ca + ux * e + vx * f,
          gy = dy * ca + uy * e + vy * f,
          gz = dz * ca + uz * e + vz * f
        const s = kind === 0 ? 5 + 15 * r() ** 1.4 : kind === 1 ? 2 + 10 * r() ** 1.7 : 0.6 + r() * 2.6,
          drag = kind === 0 ? 2.2 + r() * 2.4 : kind === 1 ? 4 + r() * 6 : 1.4,
          life = kind === 0 ? 0.14 + r() ** 2 * 0.52 : kind === 1 ? 0.11 + r() ** 1.5 * 0.52 : 0.3 + r() * 0.8,
          o = r() * r() * 0.1,
          px = x + bell() * 0.035 + gx * o,
          py = y + bell() * 0.035 + gy * o,
          pz = z + bell() * 0.03 + gz * o,
          wait = r() * t
        sparks.add(
          px,
          py,
          pz,
          gx * s,
          gy * s,
          gz * s,
          life,
          kind === 0 ? 0.0012 + r() ** 3 * 0.0046 : 0.0009 + r() ** 3 * 0.0026,
          drag,
          kind === 0 ? 0.018 + r() * 0.016 : 0.014 + r() * 0.012,
          kind === 0 ? 0.86 + r() * 0.28 : 0.62 + r() ** 1.6 * 0.46,
          0,
          wait,
        )
        if (kind === 0 && life > 0.24 && r() < 0.2)
          sparks.fork(px, py, pz, gx * s, gy * s, gz * s, life, drag, 4 + Math.floor(r() * 3), 0.95, 0)
        if (r() < 0.012)
          sparks.drop(x, y, z, gx * s * 0.4, gy * s * 0.4 + 1, gz * s * 0.4, 1.4, 0.004 + r() * r() * 0.005)
      }
    },
    spray(dx: number, dy: number, a: number, b: number, to: number[]) {
      const [wx, wy, wz] = way(dx, dy, a, b)
      to[0] = wx
      to[1] = wy
      to[2] = wz
      return to
    },
  }
  return m
}
