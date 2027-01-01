import type { Kit } from './foresight-kit.ts'
import type { Blows } from './foresight-blows.ts'
import type { Bit, Bits } from './foresight-bits.ts'
import type { LightOptions } from './uniforms.ts'
import { PLATINUM, GOLD } from './foresight-kit.ts'
import { FREE } from './foresight-bits.ts'
import { MOTE } from './foresight-motes.ts'
import { SHOCK, BREATH } from './warp.ts'
import { WISP } from './smoke.ts'
import { PALE } from './material.ts'
import { Well, SHADOW } from './foresight-well.ts'

export interface HorizonState {
  x: number
  y: number
  z: number
  size: number
  glow: number
  pull: number
  spin: number
  roll: number
  tilt: number
  hand: number[]
  charge: number
  floor: number
  dim: number
  hush: number
  lit: number
  body: number[]
}

export type Horizon = ReturnType<typeof horizon>
export const createHorizon = (K: Kit, B: Blows, wake: () => void): Horizon => horizon(K, B, wake)

const ORBIT = 40,
  PI = Math.PI,
  KEY: LightOptions = { key: 4200, flick: 0.06 },
  PALM: LightOptions = { key: 4201 },
  FILL: LightOptions = { key: 4202 },
  RIM: LightOptions = { key: 4203 },
  FLICK: LightOptions = { flick: 0.1 }

function horizon(K: Kit, { core, punch, quake }: Blows, wake: () => void) {
  const { ctx, r, bell, many, some, mood, S, M, both, shape, shards, dust, spike, glint, haze, snap, web, blade } = K,
    { light, warp, out } = ctx,
    well = new Well(ctx.group, warp, ctx.quality === 'low'),
    s: HorizonState = {
      x: 0,
      y: 2,
      z: 0,
      size: 0,
      glow: 1,
      pull: 0,
      spin: 1,
      roll: 0.3,
      tilt: 0.17,
      hand: [0, 1, 0],
      charge: 0,
      floor: 0,
      dim: 0,
      hush: 0,
      lit: 0,
      body: [0, 1, 0],
    }
  let on = false,
    warming = false,
    clock = 0,
    owed = 0,
    owedGlass = 0,
    owedHand = 0,
    owedDust = 0,
    flare = 0,
    calm = 1,
    idle = 0

  const frame = (a: number, d: number, h: number, o: number[]) => {
    const c = Math.cos(s.roll),
      n = Math.sin(s.roll),
      px = Math.cos(a) * d,
      pz = Math.sin(a) * d,
      py = h - pz * Math.sin(s.tilt) * 1.6
    o[0] = s.x + px * c + py * n
    o[1] = s.y - px * n + py * c
    o[2] = s.z + pz * 0.7
    return o
  }
  const at = [0, 0, 0]

  function catchUp(b: Bit, wait = 0) {
    const dx = b.x - s.x,
      dy = b.y - s.y,
      dz = (b.z - s.z) / 0.7,
      c = Math.cos(s.roll),
      n = Math.sin(s.roll),
      px = dx * c - dy * n,
      py = dx * n + dy * c
    b.ox = Math.max(0.05, Math.hypot(px, dz))
    b.oy = Math.atan2(dz, px)
    b.oz = py + dz * Math.sin(s.tilt) * 1.6
    b.kx = b.ky = b.kz = 0
    b.vx = b.vy = b.vz = 0
    b.drag = wait > 0 ? 6 : 1e-3
    b.hold = b.age + 30
    b.after = -1
    b.tag = ORBIT
    b.fall = 0
    b.bend = wait
    b.pull = 0
    b.slip = 0.6 + r() * 0.8
    b.drop = b.size
    b.quick = 1
  }
  function release(b: Bit) {
    b.bend = 0
    b.solid = 1
    b.slip = 3
    b.drop = 5
  }

  function feed(glass: boolean, far: number, low: boolean) {
    const a = r() * 6.283,
      d = far * (0.7 + r() * 0.6),
      bits = glass ? S : M
    frame(a, d, bell() * 0.5, at)
    if (low) {
      at[0] = s.x + bell() * 2.4
      at[1] = 0.05 + r() * 0.2
      at[2] = s.z + 0.4 + bell() * 1.2
    }
    at[1] = Math.max(0.05, at[1])
    const b = bits.add(at[0], at[1], at[2], 0, 0, 0, glass ? 0.05 + r() ** 2 * 0.09 : 0.007 + r() ** 3 * 0.011, 0.5)
    if (glass) {
      shape(b, 1.2)
      b.grow = 0.25
    } else {
      b.kind = MOTE
      b.tail = 0.05
      b.power = 0.6 + r() * 0.9
      b.grow = 0.2
      b.thick = 1
    }
    b.heat = b.keep = 0.75 + r() * 0.3
    catchUp(b)
  }

  function orbit(bits: Bits, glass: boolean, dt: number) {
    const inner = Math.max(0.04, s.size * 1.5)
    for (let i = 0; i < bits.n; i++) {
      const b = bits.list[i]
      if (b.tag !== ORBIT) continue
      b.solid = calm
      if (b.bend > 0) {
        b.bend = Math.max(0, b.bend - dt)
        if (b.bend === 0) {
          const keep = b.slip,
            size = b.drop
          catchUp(b)
          b.slip = keep
          b.drop = size
        }
        continue
      }
      const pull = s.pull * b.slip,
        near = Math.max(b.ox, 0.15)
      b.oy += (dt * (0.5 + 1.6 * pull) * (0.6 + 0.5 * s.spin)) / Math.pow(near + 0.25, 1.2)
      b.ox -= dt * pull * (0.25 + 0.55 / (near + 0.4)) * (0.6 + near * 0.5)
      b.oz *= Math.exp(-dt * (1.2 + pull * 2.5))
      frame(b.oy, Math.max(b.ox, 0), b.oz, at)
      at[1] = Math.max(0.03, at[1])
      if (dt > 1e-5) {
        b.vx = (at[0] - b.x) / dt
        b.vy = (at[1] - b.y) / dt
        b.vz = (at[2] - b.z) / dt
      }
      const lead = glass ? 0 : dt
      b.x = at[0] - b.vx * lead
      b.y = at[1] - b.vy * lead
      b.z = at[2] - b.vz * lead
      const u = Math.min(1, Math.max(0, (b.ox - inner) / 1.6)),
        hot = 1 - u
      b.heat = b.keep = Math.max(b.keep, 0.55 + hot * 0.75)
      if (glass) {
        b.size = b.drop * Math.min(1, 0.1 + Math.max(0, b.ox - inner) * 1.4)
        b.kind = 1
        b.dx = b.vx
        b.dy = b.vy
        b.dz = b.vz
        const l = Math.hypot(b.dx, b.dy, b.dz)
        if (l > 1e-4) {
          b.dx /= l
          b.dy /= l
          b.dz /= l
        } else b.dx = 1
        b.wide = Math.max(0.12, b.wide - dt * hot * 0.5)
        b.vx = b.vy = b.vz = 0
        b.turn += b.spin * dt * 0.6
      } else {
        b.size = b.drop * Math.min(1, 0.2 + Math.max(0, b.ox - inner) * 2)
      }
      if (b.ox <= inner) {
        release(b)
        b.hold = 0
        b.life = 1e-3
        b.after = 0
        b.tag = FREE
        b.vx = b.vy = b.vz = 0
      }
    }
  }

  function hold(next: HorizonState) {
    wake()
    if (next.hush > 0 && s.hush <= 0) sweep()
    Object.assign(s, next)
    on = true
    warming = false
    idle = 0
  }

  function sweep() {
    for (const bits of [S, M])
      for (let i = 0; i < bits.n; i++) {
        const b = bits.list[i]
        if (b.tag === ORBIT) {
          if (b.bend > 0) b.bend = 1e-4
        } else {
          b.wait = b.hold = 0
          b.after = Math.max(b.after, 0)
          b.life = 0
        }
      }
  }

  function gather(bits: Bits, glass: boolean, from: number, wait: number) {
    for (let i = from; i < bits.n; i++) {
      const b = bits.list[i]
      if (b.tag === ORBIT || (!glass && b.kind !== MOTE)) continue
      const { vx, vy, vz, drag } = b
      catchUp(b, wait * (0.5 + r()))
      Object.assign(b, { vx, vy, vz, drag })
      if (!glass) b.tail = 0.05
    }
  }

  function strike(x: number, y: number, z: number, dx: number, dy: number, k: number) {
    wake()
    const a = Math.atan2(dy, dx),
      s0 = S.n,
      m0 = M.n
    mood.free = 0.5
    core(x, y, z, a, k)
    punch(x, y, z, a, k, 0.6, 1.3)
    snap(x, y, z + 0.3, a, 0.7, 5, 0.6 * k, 0.9)
    web(x, y, z + 0.25, a, 1.6, 3, 0.4 * k, 0.006, 0.14, 1, 1, 0.9)
    shards(x, y, z, {
      n: 16 * k,
      a,
      spread: 0.9,
      reach: 1.1,
      size: 0.1,
      hold: 0.1,
      kick: 4,
      life: 0.6,
      heat: 1.3,
      keep: 0.8,
      from: 0.2,
      long: 1.2,
      even: 0.4,
    })
    gather(S, true, s0, 0.08)
    dust(
      x,
      y,
      z,
      { n: 80 * k, a, spread: 1, reach: 1.3, size: 0.008, hold: 0.1, life: 0.6, heat: 1.3, from: 0.15, drag: 12 },
      MOTE,
      0.05,
      1.2,
    )
    gather(M, false, m0, 0.08)
    mood.free = 0
    if (k < 1.2)
      out.shower(x, y, z, dx, dy, { fine: 50, long: 6, speed: 18, life: 0.35, power: 0.8 }, { cold: 0.25, spread: 0.7 })
    light(x - dx * 0.2, y + 0.15, z + 1, PLATINUM, 3.2 * k, 5, 18)
    light(x + dx * 0.4, y + 0.3, z + 0.8, GOLD, 2.6 * k, 5, 10)
    flare = Math.min(1.2, flare + 0.5 * k)
  }

  function appear(x: number, y: number, z: number) {
    wake()
    dust(
      x,
      y,
      z,
      { n: 60, a: PI / 2, spread: 3, reach: 0.7, size: 0.007, hold: 0, life: 0.4, drag: 10, from: 0.3, free: 0.5 },
      MOTE,
      0.04,
      0.9,
    )
    light(x, y, z + 0.6, GOLD, 1.6, 3.5, 10)
  }

  function open() {
    wake()
    const { x, y, z } = s
    glint(x, y, z + 0.2, 1.1, 0.3, 1.1, -s.roll).free = 1
    warp.add(SHOCK, x, y, z, 0, 0, 0, 0.6, 2.6, 0.3, 1.1)
    web(x, y, z + 0.1, 0, PI, 7, 0.9, 0.007, 0.3, 1, 1, 0.9)
    for (let i = some(24); i > 0; i--) feed(true, 1.6, i % 3 === 0)
    for (let i = many(120); i > 0; i--) feed(false, 1.6, false)
    light(x, y, z + 0.8, GOLD, 5, 7, 5)
    flare = 1
  }

  function clench(x: number, y: number, z: number, dir: number) {
    wake()
    for (let i = many(50); i > 0; i--) {
      const a = (dir > 0 ? 0 : PI) + bell() * 3.4,
        v = 0.6 + r() * 1.4,
        m = M.add(
          x + Math.cos(a) * 0.05,
          y + Math.sin(a) * 0.05,
          z - 0.05 - r() * 0.1,
          Math.cos(a) * v,
          Math.sin(a) * v,
          -r(),
          0.0025 + r() * 0.003,
          0.25 + r() * 0.2,
        )
      m.kind = MOTE
      m.slip = 10
      m.drop = 0
      m.tail = 0.025
      m.heat = 1.3
      m.keep = 0.9
      m.power = 1
      m.grow = 0.01
      m.thick = 1
      m.free = 1
    }
    const g = haze(x, y, z - 0.25, 0.32, 0.3, 1.4, 0, 1)
    g.heat = 1
    g.free = 1
    glint(x + dir * 0.04, y + 0.03, z + 0.08, 0.16, 0.14, 0.9, 0.4).free = 1
    warp.add(SHOCK, x, y, z, 0, 0, 0, 0.3, 0.1, 0.9, 0.7)
    light(x + dir * 0.3, y + 0.2, z - 0.3, PLATINUM, 2.5, 3, 12)
    flare = 1.2
  }

  function shatter(points: number[][]) {
    wake()
    if (!points.length) return
    const n = some(90)
    for (let i = 0; i < n; i++) {
      const p = points[i % points.length],
        q = points[(i * 7 + 3) % points.length],
        u = r() * 0.35,
        x = p[0] + (q[0] - p[0]) * u + bell() * 0.1,
        y = p[1] + (q[1] - p[1]) * u + bell() * 0.1,
        z = p[2] + (q[2] - p[2]) * u + bell() * 0.1,
        b = S.add(x, y, z, 0, 0, 0, i % 5 ? 0.04 + r() * 0.06 : 0.1 + r() * 0.05, 0.5)
      shape(b, 1.1)
      b.grow = 0.02
      b.heat = 1.35
      b.keep = 0.9
      b.cool = 3
      catchUp(b, 0.04 + r() * 0.25)
      b.slip = 1.3 + r() * 1.2
      b.vx = bell() * 1.6
      b.vy = bell() * 1.6
      b.vz = bell() * 1.2
    }
    for (let i = many(160); i > 0; i--) {
      const p = points[i % points.length],
        b = M.add(p[0] + bell() * 0.15, p[1] + bell() * 0.15, p[2] + bell() * 0.15, 0, 0, 0, 0.006 + r() * 0.008, 0.5)
      b.kind = MOTE
      b.tail = 0.06
      b.power = 0.8 + r() * 0.8
      b.heat = 1.3
      b.keep = 0.9
      b.thick = 1
      catchUp(b, 0.03 + r() * 0.25)
      b.slip = 1.4 + r() * 1.4
      b.vx = bell() * 2
      b.vy = bell() * 2
      b.vz = bell() * 1.5
    }
    const c = points[0]
    web(c[0], c[1], c[2] + 0.3, 0, PI, 6, 0.7, 0.007, 0.2, 1, 1.2, 0.9)
    warp.add(SHOCK, c[0], c[1], c[2], 0, 0, 0, 0.35, 0.3, 2.2, 1)
    light(c[0], c[1], c[2] + 1, PLATINUM, 4, 6, 10)
    flare = 1.2
  }

  function swallow() {
    both(ORBIT, (b) => {
      release(b)
      b.tag = FREE
      b.hold = 0
      b.after = 0
      b.life = 0.05
      b.vx = b.vy = b.vz = 0
    })
    glint(s.x, s.y, s.z + 0.1, 0.35, 0.5, 0.8, -s.roll).free = 1
  }

  function burst() {
    wake()
    const { x, y, z } = s
    mood.free = 0.4
    glint(x, y, z + 0.2, 1.5, 0.25, 1.0, -s.roll).free = 1
    haze(x, y, z - 0.3, 1.2, 0.25, 0.5, -s.roll, 0.6).heat = 0.9
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * 2 * PI + bell() * 0.35,
        far = 0.35 + r() * 0.4
      blade(x + Math.cos(t) * far, y + Math.sin(t) * far, z + 0.2, t, 0.5 + r() * 0.8, 0.03 + r() * 0.025, 0.22, 0.9)
      spike(
        x + Math.cos(t) * 0.6,
        y + Math.sin(t) * 0.6,
        z,
        Math.cos(t + 0.3),
        Math.sin(t + 0.3),
        0,
        0.02,
        0.25,
        1,
        0.9,
      )
    }
    const all = { a: PI / 2, spread: PI, deep: 1.2, clumps: 9 }
    shards(x, y, z, {
      ...all,
      n: 80,
      reach: 2.8,
      size: 0.15,
      hold: 0.14,
      kick: 9,
      life: 0.9,
      drop: 6,
      heat: 1.2,
      keep: 0.75,
      long: 1.3,
      from: 0.3,
      drag: 10,
      even: 0.4,
    })
    dust(
      x,
      y,
      z,
      { ...all, n: 360, reach: 3.4, size: 0.011, hold: 0, life: 0.9, drag: 7, drop: 2, from: 0.3, heat: 1.2 },
      MOTE,
      0.06,
      1,
    )
    dust(
      x,
      y,
      z,
      { ...all, n: 160, reach: 2.4, size: 0.008, hold: 0, life: 1.8, drag: 4, drop: 0.3, from: 0.6, heat: 1 },
      MOTE,
      0.03,
      0.8,
    )
    mood.free = 0
    warp.add(SHOCK, x, y, z, 0, 0, 0, 0.6, 0.4, 5, 1.6)
    warp.add(SHOCK, x, y, z, 1, 0.2, 0, 0.45, 0.3, 3.6, 1.1)
    warp.add(BREATH, x, y, z, 0, 1, 0, 1.4, 1, 2.2, 1.0, 1)
    out.shower(x, y, z, 1, 0.2, { fine: 80, long: 10, speed: 20, life: 0.7, power: 0.8 }, { cold: 0.3, spread: 3 })
    quake(x, Math.min(z, -0.2), 1, 0.8)
    out.floor(x, 0, 1, 6, 0.5, 7, 0.4, PALE)
    out.floor(x, 0, -1, 6, 0.5, 7, 0.4, PALE)
    light(x, y, z + 1.4, PLATINUM, 2.5, 8, 12)
    light(x, y + 0.3, z + 0.5, GOLD, 3.5, 9, 4, FLICK)
  }

  function update(dt: number, real: number) {
    if (warming && (idle += real) > (well.ready ? 1 : 20)) clear()
    if (!on) return
    idle += real
    if (idle > 0.5) {
      clear()
      return
    }
    flare *= Math.exp(-real * 5)
    calm = s.hush > 0 ? 0 : Math.min(1, calm + real * 5)
    const [bx, by, bz] = s.body,
      side = Math.sign(s.x - bx) || 1
    well.u.uBack.value.set(s.hand[0], s.hand[1], s.hand[2], s.hush > 0 ? 0.5 + 0.5 * s.charge + flare * 0.8 : 0)
    if (s.lit > 0) {
      light(bx + side * 1.1, by + 0.9, bz + 1.6, PLATINUM, 7 * s.lit, 5, 14, FILL)
      light(bx - side * 0.7, by + 0.8, bz - 0.8, GOLD, 6 * s.lit, 3.5, 14, RIM)
    }
    clock += dt * s.spin
    const size = s.size,
      seen = size > 0.004 && s.hush <= 0
    well.show(seen)
    well.dim(s.x, s.y, -0.9, s.dim)
    if (size <= 0.004 && s.pull > 1) drop()
    if (seen) {
      const { uAt, uLook, uGlow, uLens } = well.u
      uAt.value.set(s.x, s.y, s.z, size / SHADOW)
      uLook.value.set(s.roll, s.tilt, 0, 0)
      uGlow.value.set(clock, s.glow * (1 + flare * 0.4), Math.min(1, size * 30), 0.3)
      uLens.value.set(Math.min(1, size * 6) * 0.7, 0.4 * Math.min(s.pull, 1.5), 0, 0)
      light(s.x, s.y - 0.1, s.z + 0.5, GOLD, (2 + 5 * size) * s.glow * (1 + flare * 0.5), 7, 12, KEY)
    }
    if (s.charge > 0.01) {
      const [hx, hy, hz] = s.hand
      if (s.hush > 0) light(hx + side * 0.25, hy + 0.25, hz - 0.45, GOLD, 2.2 * s.charge, 2.5, 12, PALM)
      else light(hx, hy, hz + 0.4, GOLD, 1.4 * s.charge, 2.5, 12, PALM)
      owedHand += dt * 70 * s.charge * K.few
      for (; owedHand >= 1; owedHand--) {
        const a = r() * 6.283,
          d = (0.25 + r() * 0.25) * (s.hush > 0 ? 0.7 : 1),
          ox = Math.cos(a) * d,
          oy = Math.sin(a) * d,
          oz = s.hush > 0 ? -0.1 - r() * 0.2 : bell() * 0.3,
          m = M.add(hx + ox, hy + oy, hz + oz, -ox * 4 - oy * 2, -oy * 4 + ox * 2, -oz * 4, 0.004 + r() * 0.005, 0.28)
        m.slip = 2
        m.drop = 0
        m.tail = 0.05
        m.heat = 1.2
        m.keep = 1
        m.power = 1
        m.grow = 0.08
        m.thick = 1
      }
    }
    if (seen && s.pull > 0.01 && dt > 0) {
      owed += dt * 100 * Math.min(s.pull, 1) * K.few
      for (; owed >= 1; owed--) feed(false, 1.2 + size * 2, r() < s.floor * 0.6)
      owedGlass += dt * 30 * Math.min(s.pull, 1) * (0.4 + 0.6 * K.few)
      for (; owedGlass >= 1; owedGlass--) if (S.n < S.room * 0.42) feed(true, 1.3 + size * 2, r() < s.floor * 0.5)
      owedDust += dt * 7 * s.floor
      for (; owedDust >= 1; owedDust--) {
        const x = s.x + bell() * 2.2,
          z = s.z + 0.3 + bell()
        ctx.smoke.add(
          WISP,
          x,
          0.15,
          z,
          (s.x - x) * 1.2,
          1.2 + r(),
          (s.z - z) * 0.8,
          1.1,
          0.3,
          0.7,
          r() * 6,
          bell() * 2,
          0.16,
          ...PALE,
          0,
          {
            drag: 1.2,
            flip: r() < 0.5,
            from: (r() * 4) | 0,
          },
        )
      }
    }
    orbit(S, true, dt)
    orbit(M, false, dt)
  }

  function clear() {
    if (on) drop()
    on = warming = false
    well.dim(0, 0, 0, 0)
    flare = owed = owedGlass = owedHand = owedDust = 0
    calm = 1
    well.u.uBack.value.w = 0
    s.hush = 0
    well.show(false)
  }
  function drop() {
    both(ORBIT, (b) => {
      release(b)
      b.tag = FREE
      b.after = 0
      b.life = 1e-3
    })
  }

  return {
    hold,
    open,
    strike,
    appear,
    clench,
    shatter,
    swallow,
    burst,
    update,
    clear,
    live: () => on || warming,
    warm() {
      warming = true
      idle = 0
      well.u.uAt.value.set(1000, 1, 0, 0.05)
      well.show(true)
      well.dim(1000, 1, 0, 0.5)
    },
    dispose() {
      clear()
      well.dispose()
    },
  }
}
