import type { Kit } from './foresight-kit.ts'
import type { Blows } from './foresight-blows.ts'
import type { Sweeps, Swing } from './foresight-swing.ts'
import { FREE, HOLD } from './foresight-bits.ts'
import { MOTE } from './foresight-motes.ts'
import { SHOCK, PUNCH } from './warp.ts'
import { PALE } from './material.ts'

export type Airs = ReturnType<typeof airs>
export const createAirs = (K: Kit, B: Blows, W: Sweeps): Airs => airs(K, B, W)

function airs(K: Kit, { core, punch, lamp, way, quake }: Blows, { trace }: Sweeps) {
  const {
      ctx,
      r,
      bell,
      some,
      mood,
      S,
      M,
      both,
      place,
      shards,
      dust,
      spike,
      streak,
      glint,
      haze,
      web,
      snap,
      blade,
      crack,
    } = K,
    { warp, out } = ctx

  function hang(x: number, y: number, z: number, a: number, n: number, reach: number) {
    dust(
      x,
      y,
      z,
      {
        n,
        a,
        spread: 1.1,
        reach,
        size: 0.007,
        hold: 0.22,
        kick: 0.8,
        life: 0.6,
        drop: 0.8,
        heat: 1,
        keep: 0.65,
        from: 0.2,
        even: 0.4,
      },
      MOTE,
      0.02,
      0.85,
    )
  }

  function knee(x: number, y: number, z: number, dir: number, p: number) {
    const a = way(dir, 0.55)
    core(x, y, z, a, p)
    punch(x, y, z, a, p * 0.8, 0.7, 0.9)
    const n = some(4)
    for (let i = 0; i < n; i++) {
      const t = way(dir, -0.5 + (i / Math.max(1, n - 1)) * 1.9 + bell() * 0.2),
        d = 0.45 + r() * 0.25
      const b = place(
        x,
        y,
        -0.2,
        x + Math.cos(t) * d,
        y + Math.sin(t) * d,
        -0.3 - r() * 0.3,
        0.06 + r() * 0.04,
        0.16 + r() * 0.08,
        FREE,
        [2, 1, 0, 5][i % 4],
      )
      b.drop = 3
      b.life = 0.35
      b.kx *= 0.5
      b.ky *= 0.5
    }
    hang(x, y, z, a, 30, 0.6)
    lamp(x, y, z, dir, p * 0.8)
  }

  function kick(x: number, y: number, z: number, dir: number, p: number, path: Swing | null) {
    const a = way(dir, 0.2)
    core(x, y, z, a, p * 0.95)
    punch(x, y, z, a, p * 0.85, 0.45, 1.2)
    if (path) trace(path, dir, 0.6)
    for (let s = -1; s <= 1; s += 2)
      shards(x + dir * 0.25, y + s * 0.1, z, {
        n: 10 * p,
        a: way(dir, 0.2 + s * 0.55),
        spread: 0.25,
        reach: 0.8,
        size: 0.1,
        hold: 0.18,
        kick: 3.5,
        life: 0.45,
        drop: 3,
        long: 1.5,
        clumps: 2,
        even: 0.5,
        from: 0.15,
        keep: 0.72,
      })
    web(x, y, z + 0.05, a, 0.9, 2, 0.35, 0.006, 0.12)
    hang(x + dir * 0.2, y, z, a, 40, 0.9)
    lamp(x, y, z, dir, p * 0.9)
  }

  function hammer(x: number, y: number, z: number, dir: number, p: number, path: Swing | null) {
    const a = way(dir, -1.05)
    core(x, y, z, a, p * 0.95)
    punch(x, y, z, a, p * 0.85, 0.5, 1.2)
    if (path) trace(path, dir, 0.6)
    const n = some(6)
    for (let i = 0; i < n; i++) {
      const u = i / Math.max(1, n - 1),
        t = way(dir, 1.3 - u * 2.5),
        d = 0.55 + r() * 0.3
      const b = place(
        x,
        y,
        -0.2,
        x + Math.cos(t) * d + dir * 0.15,
        y + Math.sin(t) * d,
        -0.35 - r() * 0.35,
        i % 2 ? 0.08 : 0.12 + r() * 0.03,
        0.1 + (1 - u) * 0.08,
        FREE,
        [2, 0, 3, 1][i % 4],
      )
      b.kx = dir * (1 + r() * 2)
      b.ky = -6 - r() * 4
      b.drop = 12
      b.life = 0.4
      b.slip = 2
    }
    dust(
      x,
      y,
      z,
      { n: 50, a, spread: 0.4, reach: 1.1, size: 0.008, hold: 0, life: 0.35, drag: 10, drop: 10 },
      MOTE,
      0.05,
    )
    warp.add(PUNCH, x, y - 0.3, z, dir * 0.3, -1, 0, 0.12, 0.4, 0.8, 0.8)
    lamp(x, y, z, dir, p * 0.9)
  }

  function charge(x: number, y: number, z: number, dir: number, side: number) {
    const n = some(3),
      tag = HOLD + side
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n - 0.5,
        tx = x + u * 1.5 + dir * 0.1,
        ty = y + 0.35 + Math.abs(u) * 0.5 + r() * 0.15,
        b = place(
          tx + u * 0.6,
          ty + 0.4,
          -0.8,
          tx,
          ty,
          -0.4 - r() * 0.3,
          i % 2 ? 0.09 : 0.12,
          0.5,
          tag,
          i % 2 ? 4 : 1,
          16,
        )
      b.dx = dir * 0.15 - u * 0.5
      b.dy = -1
      b.dz = 0
      b.kind = 1
      b.spin *= 0.3
      b.grow = 0.08
      b.kx = dir * 1.5
      b.ky = -9
      b.drop = 14
      b.life = 0.3
      b.shake = 0.006
    }
    glint(x + dir * 0.2, y - 0.3, z + 0.2, 0.35, 0.14, 0.8, 1.4)
    warp.add(SHOCK, x, y, z, 0, -1, 0, 0.18, 1.1, 0.5, 0.6)
  }

  function dive(x: number, y: number, z: number, dir: number, side: number) {
    both(HOLD + side, (b) => {
      b.tag = FREE
      b.hold = b.age + r() * 0.06 + 1e-4
      b.kx = dir * (1 + r())
      b.ky = -10 - r() * 4
      b.slip = 1.5
    })
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 0.35 + bell() * 0.1
      streak(x + off - dir * 0.15, y + 0.9 + r() * 0.3, z - 0.4, dir * 0.2, -1.1, 0.016, 0.18, 0.9, dir * 0.06)
    }
  }

  function verdict(x: number, y: number, z: number, dir: number, p: number) {
    const a = way(dir, -1.3),
      was = mood.free
    mood.free = 0.4
    core(x, y, z, a, p)
    punch(x, y, z, a, p, 0.35, 1.6)
    web(x, y, z + 0.05, -Math.PI / 2, 1.5, 4, 0.6, 0.007, 0.16, 1.3, 0.6, 1)
    const n = some(9)
    for (let i = 0; i < n; i++) {
      const u = (i + r() * 0.6) / n - 0.5,
        edge = Math.abs(u) * 2,
        tx = x + dir * 0.2 + u * 1.3,
        ty = y - 0.75 + edge * 0.75 + bell() * 0.12,
        b = place(
          x + u * 0.3,
          y + 0.1,
          -0.2,
          tx,
          ty,
          -0.3 - r() * 0.35,
          0.16 - edge * 0.07,
          0.08 + edge * 0.08,
          FREE,
          [1, 4, 2, 1][i % 4],
          18,
        )
      b.dx = u * 0.6 + dir * 0.15
      b.dy = -1
      b.kind = 1
      b.kx = u * 3 + dir
      b.ky = -8 - r() * 4
      b.drop = 14
      b.slip = 2
      b.life = 0.45
      b.heat = 1.35
      b.keep = 0.9
    }
    for (let i = 0; i < 4; i++) {
      const off = (i - 1.5) * 0.22 + 0.15 * dir + bell() * 0.06,
        s = spike(x + off, y + 0.5 + r() * 0.3, -0.35, dir * 0.12 + off * 0.2, -0.9, 0, 0.022, 0.18, 1.1, 1.2)
      s.dy = Math.max(-0.8, 0.1 - s.y)
      s.bend = off * 0.15
      s.wait = i * 0.015
    }
    dust(
      x,
      y,
      z,
      { n: 110, a, spread: 0.4, reach: 1.5, size: 0.009, hold: 0, life: 0.4, drag: 9, drop: 10, from: 0.15, heat: 1.3 },
      MOTE,
      0.055,
      1.2,
    )
    haze(x + dir * 0.1, y - 0.3, z - 0.5, 0.8, 0.18, 0.6, a, 0.4)
    mood.free = was
    warp.add(SHOCK, x, y, z, dir * 0.2, -1, 0, 0.2, 0.3, 1.5, 0.9)
    lamp(x, y, z, dir, p)
  }

  function land(x: number, dir: number, p: number) {
    mood.free = 0.3
    quake(x, 0, dir, p)
    mood.free = 0
  }

  function grip(x: number, y: number, z: number, dir: number, side: number, hold: number) {
    const n = some(7),
      tag = HOLD + side
    snap(x, y, z + 0.3, way(dir, 0.5), 1.0, 5, 0.5, 0.8)
    web(x, y, z + 0.2, way(dir, 0.3), 1.6, 4, 0.45, 0.007, 0.2, 1, 1, 1)
    for (let i = 0; i < n; i++) {
      const t = way(dir, -0.7 + (i / Math.max(1, n - 1)) * 3.0 + bell() * 0.15),
        c = Math.cos(t),
        s = Math.sin(t),
        d = 0.5 + r() * 0.25,
        depth = (i % 3 === 0 ? 0.35 : -0.45) + bell() * 0.2,
        b = place(
          x + c * (d + 0.6),
          y + s * (d + 0.6),
          z + depth,
          x + c * d,
          y + s * d,
          z + depth,
          i % 3 ? 0.08 + r() * 0.03 : 0.13 + r() * 0.03,
          hold,
          tag,
          [0, 1, 5, 2, 4][i % 5],
          10,
        )
      b.ox = c * d
      b.oy = s * d
      b.oz = depth
      b.grow = 0.1
      b.wait = i * 0.025
      b.spin *= 0.6
      b.heat = 1.35
      b.keep = 0.95
      b.kx = c * 2
      b.ky = s * 2
    }
  }

  function carry(x: number, y: number, z: number, side: number, dt: number) {
    const k = Math.min(1, dt * 10),
      tag = HOLD + side
    for (let i = 0; i < S.n; i++) {
      const b = S.list[i]
      if (b.tag !== tag || b.age < 0.15) continue
      const turn = b.age * 0.9,
        c = Math.cos(turn),
        s = Math.sin(turn),
        ox = b.ox * c - b.oz * s,
        oz = b.ox * s + b.oz * c
      b.x += (x + ox - b.x) * k
      b.y += (Math.max(0.2, y + b.oy) - b.y) * k
      b.z += (z + oz - b.z) * k
      b.shake = Math.min(0.014, b.age * 0.01)
      if (dt > 0 && r() < dt * 5) trailDown(b.x, b.y, b.z + 0.3, 0, 1)
    }
  }

  function trailDown(x: number, y: number, z: number, vx: number, vy: number) {
    const m = M.add(
      x + bell() * 0.3,
      y + bell() * 0.25,
      z - 0.3,
      vx * 0.2,
      vy * 0.2,
      0,
      0.008 + r() * 0.008,
      0.3 + r() * 0.25,
    )
    m.slip = 5
    m.drop = 2
    m.tail = 0.04
    m.heat = 1.15
    m.power = 1.2
    m.thick = 1
  }

  function toss(x: number, y: number, z: number, dir: number, p: number) {
    const a = way(dir, 0.75),
      was = mood.free
    mood.free = 0.4
    core(x, y, z, a, p * 0.9)
    punch(x, y, z, a, p * 0.6, 0.5, 1.1)
    web(x, y, z + 0.1, a, 1.3, 3, 0.4, 0.006, 0.14)
    const n = some(7)
    for (let i = 0; i < n; i++) {
      const u = i / Math.max(1, n - 1),
        t = 2.2 - u * 2.0,
        tx = x + dir * (0.5 + Math.cos(t) * 0.6),
        ty = y + 0.1 + Math.sin(t) * 0.7,
        b = place(
          x,
          y,
          -0.2,
          tx,
          ty,
          -0.35 - r() * 0.3,
          i % 3 ? 0.08 + r() * 0.03 : 0.14,
          0.12 + u * 0.12,
          FREE,
          [1, 0, 4, 2][i % 4],
          16,
        )
      b.wait = u * 0.05
      b.dx = dir * Math.sin(t)
      b.dy = -Math.cos(t)
      b.kx = dir * (2.5 + r() * 2.5)
      b.ky = 2.5 - u * 3
      b.drop = 10
      b.life = 0.55
    }
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 0.2,
        s = streak(x - dir * 0.1, y - 0.45 + off, -0.35, dir * 0.9, 0.8, 0.022 - i * 0.004, 0.24, 1.2, -dir * 0.18)
      s.wait = 0.03 + i * 0.03
    }
    dust(
      x,
      y,
      z,
      { n: 70, a, spread: 0.5, reach: 1.3, size: 0.008, hold: 0, life: 0.55, drag: 8, drop: 8 },
      MOTE,
      0.045,
      1.1,
    )
    mood.free = was
    out.floor(x, 0, dir, 4, 0.35, 3, 0.4, PALE)
    lamp(x, y, z, dir, p)
  }

  function slam(x: number, z: number, dir: number, side: number) {
    both(HOLD + side, (b) => {
      b.tag = FREE
      b.hold = b.age + 1e-4
      b.kx = (b.x - x) * 5 + bell() * 1.5
      b.ky = 2.5 + r() * 2.5
      b.kz = (b.z - z) * 2
      b.drop = 12
      b.slip = 3.5
      b.life = 0.6
      b.free = 0.6
      b.heat = 1.35
    })
    mood.free = 0.6
    snap(x, 0.2, z + 0.35, Math.PI / 2 - dir * 0.3, 1.0, 7, 0.8, 1.0)
    for (let i = 0; i < 5; i++) {
      let t = (i / 5) * 6.283 + bell() * 0.4,
        px = x,
        pz = z
      for (let j = 0; j < 4; j++) {
        t += bell() * 0.6
        const l = 0.2 + r() * 0.2,
          c = crack(px, 0.02, pz, Math.cos(t) * l * 1.3, 0, Math.sin(t) * l, 0.012 * (1 - j * 0.18), 0.7, j * 0.02, 1.1)
        c.cool = 2.5
        px += c.dx
        pz += c.dz
      }
    }
    for (let s = -1; s <= 1; s += 2) {
      shards(x + s * 0.3, 0.2, z, {
        n: 20,
        a: way(s, 0.6),
        spread: 0.45,
        reach: 0.85,
        size: 0.13,
        hold: 0.12,
        kick: 3.5,
        life: 0.65,
        drop: 12,
        from: 0.25,
        heat: 1.35,
        keep: 0.85,
        even: 0.4,
      })
      dust(
        x,
        0.1,
        z,
        {
          n: 80,
          a: way(s, 0.5),
          spread: 0.45,
          reach: 1.7,
          size: 0.01,
          hold: 0,
          life: 0.55,
          drag: 9,
          drop: 6,
          heat: 1.3,
        },
        MOTE,
        0.05,
        1.25,
      )
      blade(x + s * 0.4, 0.1, z - 0.3, way(s, 0.15), 0.9, 0.035, 0.2, 1).wait = 0.02
      blade(x + s * 0.3, 0.12, z + 0.3, way(s, 0.45), 0.6, 0.025, 0.16, 0.9).wait = 0.03
    }
    haze(x, 0.4, z - 0.4, 1.0, 0.22, 0.7, 0, 0.5)
    mood.free = 0
    warp.add(SHOCK, x, 0.2, z, dir * 0.3, 1, 0, 0.24, 0.3, 2.0, 1.0)
    lamp(x, 0.6, z, dir, 1.1)
  }

  return { knee, kick, hammer, charge, dive, verdict, land, grip, carry, trailDown, toss, slam }
}
