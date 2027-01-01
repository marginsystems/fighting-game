import type { Vec3 } from '../math.ts'
import type { Sole, Floor, MatterOptions } from './material.ts'
import { clamp } from '../math.ts'
import { scatter, DUSTY, ASH, PALE, RUST, SPRAY, GREY, SWEATY } from './material.ts'
import { WISP, BURST, ROLL, FLAME } from './smoke.ts'
import { SWEAT } from './liquid.ts'
const LIES: Record<string, Vec3[]> = {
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
export interface Plumes {
  jet(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    size: number,
    heat: number,
    solid: number,
    tint?: Vec3,
    late?: number,
    stay?: number,
  ): void
  lick(x: number, y: number, z: number, dx: number, dy: number, size: number, life: number, heat: number): void
  rags(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    n: number,
    size: number,
    solid: number,
    tint?: Vec3,
  ): void
  plates(x: number, y: number, s: number, p: number, tint?: Vec3): void
  squeeze(x: number, y: number, z: number, dir: number, hard: number): void
  mist(x: number, y: number, z: number, dx: number, dy: number, n: number, size: number, solid: number): void
  skid(q: Sole, ax: number, az: number, bx: number, bz: number, f: number, s: number, t: number, nails?: number): void
  press(x: number, z: number, f: number, big: number): void
  gush(x: number, z: number, s: number, n: number, big: number, wide?: number): void
  surge(x: number, z: number, big: number, wide?: number, tint?: Vec3): void
  floor(x: number, z: number, dir: number, n: number, size: number, speed: number, solid: number, tint?: Vec3): void
}

export function createPlumes(
  { smoke, sparks, liquid, splash, r, few }: MatterOptions,
  floor: Floor,
  bell: () => number,
  round: () => number,
): Plumes {
  const way = scatter()
  const facing = (dx: number, dy: number) => {
    const f = dx < 0 ? -1 : 1
    return Math.atan2(dy * f, dx * f)
  }

  const lies = (tint: Vec3) => {
      const own = LIES[floor.paved ?? '']
      return !own ? tint : tint === PALE ? own[0] : tint === DUSTY ? own[1] : tint
    },
    bite = () => (floor.paved === 'stone' ? 0.22 : floor.paved === 'wood' ? 0 : 1)
  const m = {
    jet(
      x: number,
      y: number,
      z: number,
      dx: number,
      dy: number,
      size: number,
      heat: number,
      solid: number,
      tint: Vec3 | undefined = DUSTY,
      late = 0,
      stay = 1,
    ) {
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
          const [wx, wy] = way(dx, dy, s * (k ? 0.75 + r() * 0.35 : 0.08 + i * 0.13 + r() * 0.14), 0)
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
    lick(x: number, y: number, z: number, dx: number, dy: number, size: number, life: number, heat: number) {
      for (let i = 0; i < 3; i++) {
        const [wx, wy] = way(dx, dy, i ? (i % 2 ? -1 : 1) * (0.45 + r() * 0.55) : r() * 0.2, 0)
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
    rags(x: number, y: number, z: number, dx: number, dy: number, n: number, size: number, solid: number, tint = ASH) {
      if (tint === DUSTY) tint = ASH
      for (let i = 0; i < n; i++) {
        const k = r(),
          a = k < 0.55 ? Math.abs(bell()) * 0.9 : k < 0.9 ? 1.15 + bell() * 0.5 : 2.2 + bell() * 0.5
        const [wx, wy, wz] = way(dx, dy, a, round())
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
    plates(x: number, y: number, s: number, p: number, tint = RUST) {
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
    squeeze(x: number, y: number, z: number, dir: number, hard: number) {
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
    mist(x: number, y: number, z: number, dx: number, dy: number, n: number, size: number, solid: number) {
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
    skid(q: Sole, ax: number, az: number, bx: number, bz: number, f: number, s: number, t: number, nails = 1) {
      const k = clamp((s - 0.7) / 3.3, 0, 1),
        way = Math.hypot(bx - ax, bz - az) * Math.min(1, 6 / s)
      q.dust += way * (12 + 34 * k) * Math.max(few, 0.6) * (floor.wet ? 0.45 : 1)
      q.fire += way * 460 * k * few * nails * bite()
      q.wet += way * (floor.wet ? 330 : 80) * few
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
          Math.min((front ? 0.6 : 1.7) * (floor.paved ? 1.2 : 1) * (0.35 + k * 0.75) * (0.6 + r() * 0.6), 1.15) *
            (floor.wet ? 0.55 : 1),
          ...(floor.wet ? SPRAY : lies(PALE)),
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
    press(x: number, z: number, f: number, big: number) {
      if (floor.wet) {
        m.gush(x, z, f, 0.55 * big, 0.52 + big * 0.18, 0.06)
        m.gush(x, z, -f, 0.3 * big, 0.44 + big * 0.14, 0.06)
      }
      for (let i = floor.wet ? 5 : 0; i < 5; i++) {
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
          (floor.paved ? 0.12 : 0.42) + r() ** 1.5 * (floor.paved ? 0.3 : 0.5),
          0,
          r() * 0.02,
        )
      }
    },
    gush(x: number, z: number, s: number, n: number, big: number, wide = 0.1) {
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
    surge(x: number, z: number, big: number, wide = 0.1, tint = PALE) {
      if (floor.wet) {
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
    floor(x: number, z: number, dir: number, n: number, size: number, speed: number, solid: number, tint = DUSTY) {
      if (floor.wet) {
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
  }
  return m
}
