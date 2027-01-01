// @ts-nocheck
import { WISP, BURST, ROLL, FLAME } from './smoke.ts'
import { SWEAT, BLOOD } from './liquid.ts'
import { clamp, lerp, smooth } from '../math.ts'

export const DUSTY = [0.151, 0.141, 0.126],
  SOOT = [0.081, 0.076, 0.069],
  ASH = [0.102, 0.0965, 0.089],
  STEAM = [0.8, 0.84, 0.9],
  SWEATY = [0.22, 0.213, 0.2],
  HIDE = [0.133, 0.117, 0.097],
  GREY = [0.18, 0.182, 0.187],
  PALE = [0.195, 0.186, 0.17],
  RUST = [0.205, 0.158, 0.114],
  SPRAY = [0.235, 0.262, 0.3]
const LIES = {
  stone: [
    [0.152, 0.176, 0.205],
    [0.112, 0.13, 0.15],
  ],
  wood: [
    [0.4, 0.305, 0.215],
    [0.31, 0.235, 0.165],
  ],
}
const JET = [0.35, 1, 1, 0.95, 0.28, 0.8, 0.45, -0.85, 0.75, -0.8, 0.62, 0.6]

export function createMatter({ sparks, smoke, liquid, splash, stones, r, few, paved }) {
  let gore = 'full',
    wet = false,
    wx = 0,
    wy = 0,
    wz = 0
  const finger = new Float32Array(16)
  const way = (dx, dy, a, b) => {
    const c = Math.cos(a),
      s = Math.sin(a),
      u = Math.cos(b) * s,
      w = Math.sin(b) * s
    wx = dx * c - dy * u
    wy = dy * c + dx * u
    wz = w * 0.75
  }
  const bell = () => (r() + r() + r() - 1.5) / 1.5,
    round = () => r() * 6.283
  const facing = (dx, dy) => {
    const f = dx < 0 ? -1 : 1
    return Math.atan2(dy * f, dx * f)
  }

  const lies = (tint) => {
      const own = LIES[paved]
      return !own ? tint : tint === PALE ? own[0] : tint === DUSTY ? own[1] : tint
    },
    bite = () => (paved === 'stone' ? 0.22 : paved === 'wood' ? 0 : 1)

  const held = (t) => lerp(1, 0.26, smooth(0.045, 0.12, t)),
    passed = (t) => {
      let s = Math.min(t, 0.045)
      for (let a = 0.045; a < t; a += 0.01) s += held(a + 0.005) * Math.min(0.01, t - a)
      return s
    }

  const m = {
    bell,
    set gore(v) {
      gore = v
    },
    get gore() {
      return gore
    },
    set paved(v) {
      paved = v
    },
    get paved() {
      return paved
    },
    set wet(v) {
      wet = v
    },
    get wet() {
      return wet
    },
    shower(x, y, z, dx, dy, b, { n = 1, cold = 0, back = false, fork = 0.22, spread = 1 } = {}) {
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
        let a, q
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
        way(dx, dy, back ? Math.PI - a : a, q)
        wz += tilt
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
    fan(x, y, z, dx, dy, n, long, speed) {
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
    grind(x, y, z, dx, dy, n, secs, speed, cold = 0.8, wide = 0.05) {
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
    rail(x, y, s, p) {
      for (let i = 0; i < 16; i++) finger[i] = i < 8 ? r() ** 1.5 : 0.22 + r() ** 1.3 * 0.78
      const at = (o, t) => {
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
    shed(x, y, s, p) {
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
    embers(x, y, z, dx, dy, n, size, cold = 0) {
      for (let i = 0; i < n * few; i++) {
        way(dx, dy, r() < 0.7 ? Math.abs(bell()) * 1.1 : r() * 3, round())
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
    slag(x, y, z, dx, dy, power, n) {
      for (let i = 0; i < n; i++) {
        way(dx, dy, r() < 0.7 ? Math.abs(bell()) * 1.0 : 1.3 + bell() * 0.5, round())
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
    whip(kind, x, y, z, dx, dy, n, speed, { arcs = 4, wide = 1, size = 1, loose = 0.35, up = 0.5 } = {}) {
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
        const fling = (t, k) => {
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
        way(dx, dy, Math.abs(bell()) * 1.05 * wide, round())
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
    sweat(x, y, z, dx, dy, n, speed) {
      this.whip(SWEAT, x, y, z, dx, dy, n, speed, { arcs: 2 + ((n / 45) | 0), size: 1.4, loose: 0.5, up: 0.9 })
    },
    blood(x, y, z, dx, dy, n, speed, hard) {
      if (gore === 'off') {
        for (let i = 0; i < n * 3; i++) {
          way(dx, dy, Math.abs(bell()) * 0.8, round())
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
        way(dx, dy, i ? 0.25 + r() * 0.45 : r() * 0.2, round())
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
    spurt(x, y, z, dx, dy, dz, k) {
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
    hang(x, y, z, dx, dy, wet) {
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
    jet(x, y, z, dx, dy, size, heat, solid, tint = DUSTY, late = 0, stay = 1) {
      const f = dx < 0,
        a = facing(dx, dy),
        small = size < 0.4,
        life = (small ? 0.1 + size * 0.14 : 0.27 + size * 0.2 + Math.max(size - 1.5, 0) * 0.35) * stay
      if (tint === DUSTY) tint = ASH
      if (small) solid *= 0.6
      smoke.add(
        BURST,
        x - dx * size * 0.1,
        y - dy * size * 0.1,
        z - 0.45,
        dx * 2.4,
        dy * 2.4 + 0.1,
        0,
        life,
        size * (small ? 0.7 : 1.1),
        size * (small ? 2.0 : 1.45),
        a + bell() * 0.14,
        0,
        solid,
        ...tint,
        heat,
        {
          flip: f,
          drag: 5,
          lift: 0.25,
          grow: small ? 6 : 20,
          from: 1,
          real: small,
          long: 1.15,
          hold: heat > 2,
          wait: late,
        },
      )
      if (size > 0.5)
        for (let i = 0; i < 7; i++) {
          const s = i % 2 ? -1 : 1,
            k = i < 5 ? 0 : 1,
            off = k ? 0.95 : i / 4
          way(dx, dy, s * (k ? 0.75 + r() * 0.35 : 0.08 + i * 0.13 + r() * 0.14), 0)
          const o = size * (k ? 0.16 : 0.1 + r() * 0.3),
            v = 3.6 - off * 1.4
          smoke.add(
            BURST,
            x + wx * o,
            y + wy * o,
            z - 0.3 - i * 0.06,
            wx * v,
            wy * v,
            0,
            life * (0.7 + r() * 0.4),
            size * (0.5 - off * 0.2),
            size * (0.92 - off * 0.42 + r() * 0.3),
            facing(wx, wy) + bell() * 0.35,
            0,
            solid * 0.85,
            ...tint,
            heat * (k ? 0.3 : 1 - off * 0.4 - r() * 0.15),
            {
              flip: wx < 0,
              drag: 5,
              lift: 0.3,
              grow: 15,
              from: ((r() * 3) | 0) + (off > 0.6 ? 2 : 0),
              wait: late + o * 0.022,
              long: 1.1 + off * 0.7 + r() * 0.25,
              hold: heat > 2,
            },
          )
        }
      if (size > 0.4)
        smoke.add(
          WISP,
          x + dx * size * 0.2,
          y + dy * size * 0.2,
          z + 0.28,
          dx * 2.4,
          dy * 2.4 + 0.2,
          0,
          0.26 + size * 0.12,
          size * 0.1,
          size * 0.46,
          round(),
          bell(),
          solid * 0.22,
          ...tint,
          0,
          { flip: f, drag: 5, lift: 0.25, grow: 9 },
        )
    },
    lick(x, y, z, dx, dy, size, life, heat) {
      for (let i = 0; i < 3; i++) {
        way(dx, dy, i ? (i % 2 ? -1 : 1) * (0.45 + r() * 0.55) : r() * 0.2, 0)
        const k = size * (i ? 0.5 + r() * 0.25 : 1)
        smoke.add(
          FLAME,
          x + wx * 0.04,
          y + wy * 0.04,
          z + 0.2 + i * 0.03,
          wx * 1.7,
          wy * 1.7 + 0.15,
          0,
          life * (i ? 0.75 + r() * 0.35 : 1.15),
          k * 0.42,
          k,
          facing(wx, wy) + bell() * 0.3,
          0,
          0.42,
          ...ASH,
          heat * (i ? 0.85 : 1),
          { flip: wx < 0, drag: 7, lift: 0.35, grow: 12, from: i ? 2 : 1, real: true, near: 0.25, long: 1.35 },
        )
      }
    },
    rags(x, y, z, dx, dy, n, size, solid, tint = ASH) {
      if (tint === DUSTY) tint = ASH
      for (let i = 0; i < n; i++) {
        const k = r(),
          a = k < 0.55 ? Math.abs(bell()) * 0.9 : k < 0.9 ? 1.15 + bell() * 0.5 : 2.2 + bell() * 0.5
        way(dx, dy, a, round())
        const s = size * (1.6 + r() * r() * 8.5),
          front = wz > 0.25,
          big = 0.5 + r() * 1.0
        const puff = i % 3 > 0
        smoke.add(
          puff ? BURST : WISP,
          x + wx * 0.08,
          y + wy * 0.08,
          z + wz * 0.1 + (front ? 0.25 : -0.25),
          wx * s,
          wy * s,
          wz * s,
          0.38 + r() * 0.55,
          0.1 * size * big,
          (0.3 + r() * 0.32) * size * big,
          puff || r() < 0.5 ? facing(wx, wy) + bell() * 0.8 : round(),
          bell() * (puff ? 0.8 : 2.4),
          solid * (0.5 + r() * 0.6) * (front ? 0.28 : 1),
          ...tint,
          puff && i % 2 && !front && n > 6 ? 0.7 : 0,
          {
            drag: 5.5 + r() * 3,
            lift: 0.1 + r() * 0.18,
            flip: wx < 0,
            wait: r() * 0.02,
            grow: 6,
            from: puff ? (5 + r() * 5) | 0 : (r() * 5) | 0,
          },
        )
      }
    },
    plates(x, y, s, p, tint = RUST) {
      for (let j = 0; j < 4; j++) {
        const a = JET[j * 3] + bell() * 0.22,
          b = JET[j * 3 + 1] + bell() * 0.22,
          l = Math.hypot(a, b),
          k = JET[j * 3 + 2] * (0.75 + r() * 0.5) * p,
          dx = (s * a) / l,
          dy = b / l,
          n = j < 2 ? 4 : 3
        for (let i = 0; i < n; i++) {
          const far = (i + 0.4 + r() * 0.5) / n,
            lean = bell() * 0.35,
            vx = (dx - dy * lean) * k * (1.5 + far * 8.5),
            vy = (dy + dx * lean) * k * (1.5 + far * 8.5),
            puff = i % 3 !== 1
          smoke.add(
            puff ? BURST : WISP,
            x + dx * 0.05,
            y + dy * 0.06,
            i % 2 ? 0.1 + r() * 0.16 : -0.1 - r() * 0.3,
            vx,
            vy,
            bell() * 0.7,
            0.24 + r() * 0.24,
            0.08,
            (0.24 + far * 0.32) * (0.7 + k * 0.4) * (0.8 + r() * 0.4),
            facing(vx, vy) + bell() * 0.4,
            bell() * 0.8,
            (1.05 - far * 0.45) * (i % 2 ? 0.62 : 1),
            ...tint,
            0,
            {
              flip: vx < 0,
              drag: 6 + r() * 2,
              lift: 0.1,
              grow: 11,
              from: puff ? (2 + r() * 5) | 0 : (r() * 4) | 0,
              wait: far * 0.012,
              long: 1.25 + r() * 0.5,
            },
          )
        }
      }
    },
    squeeze(x, y, z, dir, hard) {
      smoke.add(
        BURST,
        x,
        y,
        z - 0.25,
        -dir * 0.8,
        0.4,
        0,
        0.16 + hard * 0.08,
        0.12,
        0.22 + hard * 0.26,
        facing(-dir, 0.4) + bell() * 0.3,
        0,
        0.5,
        ...GREY,
        0.5 + hard,
        { flip: dir > 0, drag: 5, grow: 9, from: 2 },
      )
      for (let i = 0; i < 4; i++) {
        const s = i % 2 ? -1 : 1,
          vx = -dir * (0.5 + r() * 1.3),
          vy = s * (1.2 + hard * 2.2) * (0.7 + r() * 0.6),
          back = i < 2
        smoke.add(
          i < 3 ? BURST : WISP,
          x - dir * 0.05,
          y + s * 0.06,
          z + (back ? -0.2 : 0.1),
          vx,
          vy,
          bell() * 0.5,
          0.24 + hard * 0.22,
          0.08,
          (0.24 + hard * 0.34) * (back ? 1 : 0.7) * (0.8 + r() * 0.4),
          facing(vx, vy) + bell() * 0.3,
          0,
          back ? 0.85 : 0.4,
          ...GREY,
          0,
          { flip: vx < 0, drag: 5.5, lift: 0.15, grow: 10, from: (2 + r() * 4) | 0, long: 1.25 + r() * 0.5 },
        )
      }
    },
    mist(x, y, z, dx, dy, n, size, solid) {
      for (let i = 0; i < n; i++)
        smoke.add(
          WISP,
          x + dx * 0.1,
          y + bell() * 0.08,
          z + (i % 2 ? 0.3 : -0.25),
          dx * (2 + r() * 6.0),
          dy * 3 + r() * 0.7,
          bell() * 0.5,
          0.32 + r() * 0.32,
          size * 0.35,
          size * (0.8 + r() * 0.7),
          round(),
          bell() * 2,
          solid,
          ...SWEATY,
          0,
          { drag: 6, grow: 7 },
        )
    },
    skid(q, ax, az, bx, bz, f, s, t, nails = 1) {
      const k = clamp((s - 0.7) / 3.3, 0, 1),
        way = Math.hypot(bx - ax, bz - az) * Math.min(1, 6 / s)
      q.dust += way * (12 + 34 * k) * Math.max(few, 0.6) * (wet ? 0.45 : 1)
      q.fire += way * 460 * k * few * nails * bite()
      q.wet += way * (wet ? 330 : 80) * few
      for (; q.dust >= 1; q.dust--) {
        const u = r(),
          front = r() < 0.4,
          torn = r() < 0.55,
          v = Math.min(s, 6) * (0.35 + r() ** 1.5 * 1.35)
        smoke.add(
          torn ? WISP : ROLL,
          ax + (bx - ax) * u + f * r() * 0.14,
          0,
          az + (bz - az) * u + (front ? 0.06 + r() * 0.08 : -0.1 - r() * 0.14),
          f * v,
          0,
          (front ? 1 : -1) * (0.1 + r() * 0.8) * (0.4 + k),
          0.3 + r() ** 2 * 0.75,
          0.06 + r() * 0.06,
          (0.24 + r() ** 1.7 * 0.5) * (0.55 + k * 0.65) * (torn ? 1 : 1.25),
          0,
          0,
          Math.min((front ? 0.6 : 1.7) * (paved ? 1.2 : 1) * (0.35 + k * 0.75) * (0.6 + r() * 0.6), 1.15) *
            (wet ? 0.55 : 1),
          ...(wet ? SPRAY : lies(PALE)),
          0,
          { low: true, flip: f < 0, drag: 5.5 + r() * 2, grow: 8, from: torn ? 3 : (r() * 4) | 0, wait: u * t },
        )
      }
      for (; q.fire >= 1; q.fire--) {
        const u = r(),
          h = r(),
          long = h > 0.88,
          g = r() < 0.85 ? f : -f,
          a = 0.04 + r() ** 1.7 * 0.85,
          b = bell() * 0.9,
          v = (long ? 5 + r() * 8 : 0.5 + h ** 3 * 7) * (0.5 + k * 0.7),
          c = Math.cos(a) * v
        sparks.add(
          ax + (bx - ax) * u + bell() * 0.05,
          0.012 + r() * 0.015,
          az + (bz - az) * u + bell() * 0.05,
          g * Math.cos(b) * c,
          Math.sin(a) * v,
          Math.sin(b) * c,
          long ? 0.14 + r() * 0.26 : 0.07 + r() ** 2.4 * 0.6,
          long ? 0.0016 + r() ** 2 * 0.0032 : 0.0007 + r() ** 4 * 0.003,
          long ? 3 + r() * 2 : 2.2 + r() * 4.5,
          long ? 0.016 + r() * 0.03 : 0.006 + r() ** 1.5 * 0.02,
          long ? 0.8 + r() * 0.28 : 0.46 + r() ** 1.5 * 0.58,
          0,
          u * t,
        )
      }
      for (; q.wet >= 1; q.wet--) {
        const u = r(),
          a = 0.1 + r() * r() * 1.0,
          b = bell() * 1.1,
          v = (0.8 + r() ** 1.5 * 3.2) * (0.5 + k * 0.8),
          c = Math.cos(a) * v
        liquid.add(
          SWEAT,
          ax + (bx - ax) * u + bell() * 0.04,
          0.015,
          az + (bz - az) * u + bell() * 0.05,
          f * Math.cos(b) * c,
          Math.sin(a) * v,
          Math.sin(b) * c,
          f * Math.cos(b) * c * 0.97,
          Math.sin(a) * v * 0.97,
          Math.sin(b) * c * 0.97,
          0.0009 + r() ** 4 * 0.0022,
          0.3 + r() * 0.5,
          0,
          u * t,
          false,
          0.3,
        )
      }
    },
    press(x, z, f, big) {
      if (wet) {
        m.gush(x, z, f, 0.55 * big, 0.52 + big * 0.18, 0.06)
        m.gush(x, z, -f, 0.3 * big, 0.44 + big * 0.14, 0.06)
      }
      for (let i = wet ? 5 : 0; i < 5; i++) {
        const s = i < 3 ? f : -f,
          torn = r() < 0.5,
          v = (1.6 + r() * 3.6) * big * (s === f ? 1 : 0.7),
          front = r() < 0.35,
          size = (0.24 + r() * 0.3) * big
        smoke.add(
          torn ? WISP : ROLL,
          x + s * (0.06 + r() * 0.1),
          0,
          z + (front ? 0.08 : -0.12) + bell() * 0.06,
          s * v,
          0,
          (front ? 1 : -1) * r() * 1.1,
          0.36 + r() * 0.4,
          size * 0.3,
          size * (torn ? 1.1 : 1.45),
          0,
          0,
          Math.min((front ? 0.55 : 1.5) * (0.6 + r() * 0.6) * big, 1.15),
          ...lies(PALE),
          0,
          { low: true, flip: s < 0, drag: 6 + r() * 2, grow: 9, from: torn ? 3 : (r() * 3) | 0, wait: r() * 0.015 },
        )
      }
      for (let i = 0; i < 26 * big * few * Math.min(bite() * 5, 1); i++) {
        const s = r() < 0.65 ? f : -f,
          a = 0.15 + r() ** 1.5 * 1.1,
          b = bell() * 1.3,
          v = (0.8 + r() ** 1.6 * 3.6) * big,
          c = Math.cos(a) * v
        sparks.add(
          x + s * r() * 0.1,
          0.012,
          z + bell() * 0.06,
          s * Math.cos(b) * c,
          Math.sin(a) * v,
          Math.sin(b) * c,
          0.12 + r() ** 2 * 0.5,
          0.0008 + r() ** 3 * 0.0026,
          3 + r() * 3,
          0.012 + r() * 0.016,
          (paved ? 0.12 : 0.42) + r() ** 1.5 * (paved ? 0.3 : 0.5),
          0,
          r() * 0.02,
        )
      }
    },
    gush(x, z, s, n, big, wide = 0.1) {
      for (let i = 0; i < 4.2 * n * Math.max(few, 0.5); i++) {
        const a = 0.14 + r() ** 1.3 * 0.95,
          b = bell() * 0.8,
          c = Math.cos(a),
          v = (3.4 + r() * 6.4) * big * (1.15 - a * 0.4)
        splash.add(
          SWEAT,
          x + s * (wide * r() * 1.2 + r() * 0.1),
          0.012,
          z + bell() * 0.22 + 0.04,
          s * Math.cos(b) * c,
          Math.sin(a),
          Math.sin(b) * c,
          v,
          {
            wide: 0.34 + r() * 0.5,
            which: r() < 0.3 ? 4 : -1,
            turn: 0.8,
            life: 0.34 + r() * 0.36,
            pace: 0.8 + r() * 0.5,
            wait: r() * 0.04,
          },
        )
      }
      for (let i = 0; i < 74 * n * few; i++) {
        const far = r() < 0.6,
          a = (far ? 0.1 : 0.45) + r() ** 1.5 * 0.8,
          b = bell() * 1.2,
          v = (0.9 + r() ** 1.7 * (far ? 6.6 : 3.8)) * big,
          c = Math.cos(a) * v,
          long = r() < 0.24,
          e = long ? 0.9 + r() * 0.06 : 0.98,
          vx = s * Math.cos(b) * c,
          vy = Math.sin(a) * v,
          vz = Math.sin(b) * c
        liquid.add(
          SWEAT,
          x + s * wide * r() * 1.2 + bell() * 0.08,
          0.015,
          z + bell() * 0.32,
          vx,
          vy,
          vz,
          vx * e,
          vy * e,
          vz * e,
          0.0011 + r() ** 3 * 0.004,
          0.34 + r() * 0.5,
          long ? 4 + r() * 4 : 0,
          r() * 0.035,
          false,
          0.3,
        )
      }
      for (let i = 0; i < 4 * n * Math.max(few, 0.6); i++) {
        const u = r(),
          torn = r() < 0.7,
          front = r() < 0.3,
          k = (0.2 + r() * 0.3) * (0.5 + big * 0.5),
          v = (1.2 + 6.5 * u) * big
        smoke.add(
          torn ? WISP : ROLL,
          x + s * wide * r(),
          0,
          z + (front ? 0.1 : -0.14) + bell() * 0.08,
          s * v,
          0,
          bell() * v * 0.25,
          0.24 + r() * 0.26,
          k * 0.35,
          k * (torn ? 1.9 : 2.2),
          0,
          0,
          (front ? 0.3 : 0.72) * (0.5 + r() * 0.6),
          ...SPRAY,
          0,
          {
            low: true,
            flip: s < 0,
            drag: 5.5 + r() * 2,
            wait: r() * 0.03,
            grow: 9,
            from: torn ? 3 : (1 + r() * 3) | 0,
            long: 1.1 + r() * 0.6,
          },
        )
      }
    },
    surge(x, z, big, wide = 0.1, tint = PALE) {
      if (wet) {
        for (const s of [-1, 1])
          m.gush(x, z, s, (1.5 + r() * 0.8) * Math.min(big, 1.4), 0.8 + big * 0.62, Math.max(wide, 0.34))
        return
      }
      tint = lies(tint)
      for (let j = 0; j < 2; j++) {
        const s = j ? 1 : -1,
          far = (0.7 + r() * 0.55) * big,
          gap = 0.25 + r() * 0.5
        for (let i = 0; i < 9; i++) {
          const u = (i + r()) / 9,
            a = bell() * (0.95 - u * 0.6),
            c = Math.cos(a),
            t = Math.sin(a),
            v = (1.3 + 9.5 * u) * far,
            torn = r() < 0.5 - u * 0.2,
            high = !torn && r() < 0.38,
            k = (0.2 + 0.2 * u + r() ** 2 * 0.24) * big * (Math.abs(u - gap) < 0.1 ? 0.5 : 1),
            shade = 0.8 + r() * 0.34
          smoke.add(
            torn ? WISP : ROLL,
            x + s * wide * (wide > 0.2 ? 0.2 + r() * 0.8 : c),
            0,
            z + t * 0.22 - 0.08,
            s * c * v,
            0,
            t * v * 0.45,
            0.42 + r() * 0.35 + 0.2 * u,
            k * 0.35,
            k * (torn ? 1.9 : 2.3),
            0,
            0,
            (t > 0.25 ? 0.7 : 1.5) * (0.55 + 0.45 * u + r() * 0.4),
            tint[0] * shade,
            tint[1] * shade,
            tint[2] * shade,
            0,
            {
              low: true,
              flip: s < 0,
              drag: 5.3 + r() * 1.5,
              wait: r() * 0.02,
              grow: 8,
              from: torn ? 3 : (r() * 3) | 0,
              long: high ? 1 + r() * 0.15 : 1.3 + r() * 0.4 + u * 0.4,
            },
          )
        }
        for (let i = 0; i < 3; i++) {
          const a = 0.45 + r() * 0.75,
            v = 2.2 + r() * 2.6,
            dx = s * Math.cos(a),
            dy = Math.sin(a)
          smoke.add(
            BURST,
            x + s * (wide + r() * 0.22),
            0.04,
            z - 0.2 - r() * 0.25,
            dx * v,
            dy * v,
            0,
            0.42 + r() * 0.3,
            0.16 * big,
            (0.42 + r() * 0.34) * big,
            facing(dx, dy) + bell() * 0.3,
            0,
            1.1,
            ...tint,
            0,
            { drag: 5, lift: -0.4, grow: 9, flip: s < 0, from: (2 + r() * 3) | 0, long: 1.2, wait: r() * 0.02 },
          )
        }
      }
    },
    floor(x, z, dir, n, size, speed, solid, tint = DUSTY) {
      if (wet) {
        const k = Math.min(n * size * 0.22, 0.8),
          f = Math.min(0.34 + speed * 0.13, 1)
        if (dir) m.gush(x, z, dir, k, f)
        m.gush(x, z, -dir || 1, k * (dir ? 0.3 : 0.6), f * (dir ? 0.7 : 1))
        if (!dir) m.gush(x, z, -1, k * 0.6, f)
        return
      }
      tint = lies(tint)
      for (let i = 0; i < n; i++) {
        const d = dir ? (r() < 0.8 ? dir : -dir) : r() < 0.5 ? 1 : -1,
          s = speed * (0.4 + r() ** 1.3 * 1.1),
          k = size * (0.7 + r() * r() * 1.1),
          front = r() < 0.3,
          torn = size < 0.34 || r() < 0.35
        smoke.add(
          torn ? WISP : ROLL,
          x + d * r() * size * 1.1 + bell() * 0.1,
          0.0,
          z + (front ? 0.3 + r() * 0.25 : -0.25 - r() * 0.45),
          d * s * 2.2,
          0,
          bell() * 0.8,
          0.36 + r() * r() * 0.6,
          k * 0.4,
          k * (torn ? 2.0 : 2.7),
          0,
          0,
          Math.min(solid * (front ? 0.55 : 1.8) * (torn ? 0.9 : 1) * (0.55 + r() * 0.6), 1),
          ...tint,
          0,
          { low: true, flip: d < 0, drag: 5.5 + r() * 2, wait: r() * 0.02, grow: 8, from: torn ? 3 : (r() * 4) | 0 },
        )
      }
    },
    stream(x, y, z, dx, dy, dz, n, t, clock) {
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
    spray(dx, dy, a, b, to) {
      way(dx, dy, a, b)
      to[0] = wx
      to[1] = wy
      to[2] = wz
      return to
    },
  }
  return m
}
