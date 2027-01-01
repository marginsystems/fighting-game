import type { Kit } from './foresight-kit.ts'
import type { Blows } from './foresight-blows.ts'
import type { Bit } from './foresight-bits.ts'
import type { LightOptions } from './uniforms.ts'
import { PLATINUM, GOLD } from './foresight-kit.ts'
import { LESSON, FUSE } from './foresight-bits.ts'
import { MOTE } from './foresight-motes.ts'
import { SHOCK, BREATH } from './warp.ts'
import { PALE, GREY } from './material.ts'
import { BLOW } from './blows.ts'

const PI = Math.PI,
  UPS = [0.15, 0.35, 0.6, -0.15, 0.5],
  AIMS = [1.0, 2.2, 0.6, 2.6, 1.6],
  FLICK: LightOptions = { flick: 0.1 }

type Lessons = ReturnType<typeof lessons>
export const createLessons = (K: Kit, B: Blows): Lessons => lessons(K, B)

function lessons(K: Kit, { core, lamp, way, quake }: Blows) {
  const { ctx, r, bell, many, mood, S, M, both, shards, dust, spike, spikes, glint, haze, fling, snap, blade, web } = K,
    { light, warp, out } = ctx

  function lesson(
    x: number,
    y: number,
    z: number,
    dir: number,
    i: number,
    side: number,
    fx: number,
    fy: number,
    clear: boolean,
  ) {
    const a = way(dir, UPS[i % 5]),
      dx = Math.cos(a),
      dy = Math.sin(a),
      tag = LESSON + side,
      quick = { free: 0.8, quick: 1 }
    core(x, y, z, a, 1.1)
    if (i === 0) {
      snap(x, y, z + 0.4, a + dir * 0.15, 0.85, 8, 0.95, 1.2)
      blade(x - dir * 0.05, y + 0.08, z + 0.4, way(dir, 1.9), 0.35, 0.025, 0.12, 0.8)
      web(x, y, z + 0.35, a, 2.2, 5, 0.6, 0.007, 0.16, 1, 1, 1.1)
      dust(
        x,
        y,
        z + 0.3,
        {
          ...quick,
          n: 90,
          from: 0.25,
          a,
          spread: 1.3,
          reach: 1.3,
          size: 0.01,
          hold: 0,
          life: 0.3,
          drag: 12,
          heat: 1.3,
        },
        MOTE,
        0.05,
        1.3,
      )
    } else if (!clear) snap(x, y, z + 0.3, a, 0.65, 5, 0.7, 1)
    else glint(x, y, z + 0.25, 0.75, 0.12, 1.2, a + 0.3)
    haze(x + dx * 0.2, y + dy * 0.2, z - 0.3, 0.5, 0.09, 1.0, a, 0.6).heat = 0.85
    for (let j = many(7); j > 0; j--) {
      const t = a + bell() * 0.85,
        l = 0.5 + r() ** 1.5 * 0.8
      spike(
        x + Math.cos(t) * 0.15,
        y + Math.sin(t) * 0.15,
        z - 0.05 - r() * 0.2,
        Math.cos(t) * l,
        Math.sin(t) * l,
        bell() * 0.2,
        0.014 + r() * 0.016,
        0.12 + r() * 0.08,
        1 + r() * 0.3,
        1.35,
      ).free = 0.8
    }
    dust(
      x,
      y,
      z,
      {
        ...quick,
        n: 180,
        from: 0.1,
        a,
        spread: 0.55,
        reach: 1.5,
        size: 0.009,
        hold: 0,
        life: 0.28,
        drag: 13,
        drop: 3,
        heat: 1.2,
        keep: 0.7,
        clumps: 5,
      },
      MOTE,
      0.055,
      1.35,
    )
    shards(x, y, z, {
      ...quick,
      from: 0.15,
      n: 20,
      a,
      spread: 0.6,
      reach: 1.2,
      size: 0.08,
      hold: 0,
      life: 0.3,
      drag: 16,
      drop: 4,
      heat: 1.3,
      keep: 0.8,
      long: 1.6,
      even: 0.3,
    })
    out.shower(
      x,
      y,
      z - (clear ? 0.3 : 0),
      dx,
      dy,
      { fine: 60, long: 8, speed: 20, life: 0.4, power: 0.8 },
      { cold: 0.25, spread: 0.7 },
    )
    light(x - dir * 0.2, y + 0.15, z + 1.1, PLATINUM, 4, 5, 20)
    light(x + dir * 0.5, y + 0.3, z + 0.9, GOLD, 3, 5, 12)
    const before = S.n,
      held = {
        hold: 8,
        tag,
        kick: 6,
        life: 0.6,
        heat: 1.1,
        keep: 0.62 + i * 0.03,
        deep: 0.5,
        clumps: 5,
        long: 1.0,
        drag: 14,
        even: 0.5,
      }
    const was = mood.back
    mood.back = 0.35
    shards(fx, fy, z, {
      ...held,
      n: 11,
      a: way(dir, AIMS[i % 5]),
      spread: 0.8,
      reach: 1.5,
      size: 0.13,
      from: 0.3,
    })
    shards(fx, fy, z, { ...held, n: 7, a: PI / 2, spread: 1.3, reach: 1.35, size: 0.1, from: 0.3 })
    for (let j = before; j < S.n; j++) {
      const b = S.list[j]
      b.z = Math.min(b.z, -0.35) - r() * 0.3
      b.vz = Math.min(b.vz, 0) * 0.4
      b.glass = 0.9 + r() * 0.1
      b.wide *= 1.25
    }
    dust(
      fx,
      fy,
      z,
      {
        n: 50,
        a: PI / 2,
        spread: 1.6,
        reach: 1.5,
        size: 0.008,
        hold: 8,
        tag,
        kick: 6,
        life: 0.6,
        heat: 1.05,
        keep: 0.65,
        drag: 10,
        even: 0.5,
      },
      MOTE,
      0.04,
    )
    mood.back = was
    both(tag, (b) => {
      b.ox = fx
      b.oy = fy
      b.oz = 0
      b.keep = Math.min(0.85, b.keep + 0.02)
    })
    lamp(x, y, z, dir, 0.9)
  }

  function flourish(x: number, y: number, z: number, dir: number) {
    const a = way(dir, 0.2),
      dx = Math.cos(a),
      dy = Math.sin(a),
      go = { free: 0.6, quick: 1 }
    mood.free = 0.6
    glint(x, y, z + 0.2, 0.7, 0.16, 1.1, a)
    haze(x + dx * 0.3, y + dy * 0.3, z - 0.2, 0.7, 0.18, 1.0, a, 0.55).heat = 0.85
    for (let j = many(7); j > 0; j--) {
      const t = a + bell() * 0.9,
        l = 0.5 + r() ** 1.5 * 1.0
      spike(
        x,
        y,
        z + bell() * 0.3,
        Math.cos(t) * l,
        Math.sin(t) * l,
        bell() * 0.3,
        0.012 + r() * 0.016,
        0.16 + r() * 0.12,
        1 + r() * 0.4,
        1.3,
      )
    }
    shards(x, y, z, {
      ...go,
      n: 50,
      a,
      spread: 0.75,
      reach: 1.7,
      size: 0.14,
      hold: 0.25,
      kick: 6,
      life: 0.5,
      heat: 1.2,
      keep: 0.8,
      long: 1.6,
      clumps: 6,
      even: 0.3,
      deep: 0.8,
    })
    dust(
      x,
      y,
      z,
      {
        ...go,
        n: 260,
        a,
        spread: 0.8,
        reach: 2.0,
        size: 0.01,
        hold: 0,
        life: 0.7,
        drag: 9,
        drop: 2.5,
        heat: 1.35,
        keep: 0.8,
        clumps: 7,
      },
      MOTE,
      0.06,
      1.3,
    )
    dust(
      x,
      y,
      z,
      {
        ...go,
        n: 120,
        a,
        spread: 1.1,
        reach: 1.6,
        size: 0.009,
        hold: 0.3,
        kick: 1.5,
        life: 0.6,
        drop: 1,
        heat: 1.2,
        keep: 0.8,
      },
      MOTE,
      0.04,
      1.1,
    )
    out.shower(x, y, z, dx, dy, { fine: 70, long: 8, speed: 18, life: 0.6, power: 0.85 }, { cold: 0.2, spread: 0.9 })
    light(x + dir * 0.6, y + 0.2, z + 0.9, GOLD, 4, 6, 6)
    mood.free = 0
  }

  function fuse(x: number, y: number, z: number, dir: number, side: number) {
    core(x, y, z, way(dir, 0.15), 0.8)
    both(LESSON + side, (b) => {
      b.tag = FUSE + side
      b.pull = 0
      b.vx = b.vy = b.vz = 0
      b.hold = b.age + 3
      b.shake = 0.01
    })
    light(x, y, z + 1, PLATINUM, 3, 6, 12)
  }
  function tremble(side: number, k: number) {
    for (let j = 0; j < 2; j++) {
      const B = j ? M : S
      for (let i = 0; i < B.n; i++) {
        const b = B.list[i]
        if (b.tag !== FUSE + side) continue
        b.shake = 0.006 + 0.022 * k * k
        b.heat = Math.max(b.heat, 0.7 + 0.2 * k)
      }
    }
  }

  function finale(x: number, y: number, z: number, dir: number, side: number) {
    const a = way(dir, 0.15),
      tag = FUSE + side,
      aimAt = (b: Bit) => {
        b.ox = x
        b.oy = y
        b.oz = z
        b.shake = 0
      }
    mood.free = 0.6
    mood.back = 0.35
    both(tag, aimAt)
    fling(tag, dir, 0.2, 3, 9, 0.08, 0.55)
    const go = { free: 0.6, drop: 5 }
    glint(x + dir * 0.5, y + 0.15, z - 0.8, 0.9, 0.16, 0.7, 0.1)
    const cut = way(dir, 0.62)
    for (let s = 0; s < 2; s++) {
      const t = cut + s * PI,
        far = s ? 0.45 : 0.4
      blade(x + Math.cos(t) * far, y + Math.sin(t) * far, z + 0.4, t, s ? 0.7 : 1.15, s ? 0.035 : 0.055, 0.22, 1.1)
      blade(
        x + Math.cos(t) * 0.6 - Math.sin(t) * 0.12,
        y + Math.sin(t) * 0.6 + Math.cos(t) * 0.12,
        z + 0.35,
        t,
        s ? 0.35 : 0.6,
        0.02,
        0.18,
        0.8,
      ).wait = 0.03
    }
    for (let i = 0; i < 6; i++) {
      const t = way(dir, -0.4 + i * 0.55 + bell() * 0.3),
        far = 0.7 + r() * 0.3
      spikes(x + Math.cos(t) * far, y + Math.sin(t) * far, z - 0.6, t, 0.22, 6, i < 4 ? 1.6 : 1.1, 0.024, 0.22, 0.85)
    }
    const before = S.n
    shards(x, y, z, {
      ...go,
      n: 40,
      a,
      spread: 1.1,
      reach: 2.6,
      size: 0.17,
      hold: 0.12,
      kick: 10,
      life: 0.55,
      heat: 1.2,
      keep: 0.75,
      deep: 0.8,
      clumps: 7,
      long: 1.25,
      from: 0.7,
      wait: 0.06,
      drag: 12,
      even: 0.5,
    })
    shards(x, y, z, {
      ...go,
      n: 20,
      a: PI / 2,
      spread: 1.8,
      reach: 2.3,
      size: 0.13,
      hold: 0.14,
      kick: 8,
      life: 0.5,
      heat: 1.1,
      keep: 0.7,
      deep: 1,
      clumps: 6,
      long: 1.4,
      from: 0.7,
      wait: 0.08,
      drag: 12,
      even: 0.55,
    })
    for (let j = before; j < S.n; j++) {
      S.list[j].cool = 5
      S.list[j].grow = 0.08
    }
    dust(
      x,
      y,
      z,
      {
        ...go,
        n: 300,
        a,
        spread: 1.3,
        reach: 3.2,
        size: 0.01,
        hold: 0,
        life: 0.6,
        drag: 9,
        drop: 3,
        wait: 0.1,
        clumps: 9,
        from: 0.7,
        heat: 1.15,
        keep: 0.7,
      },
      MOTE,
      0.05,
      0.9,
    )
    dust(
      x,
      y,
      z,
      {
        ...go,
        n: 140,
        a: PI / 2,
        spread: 2.2,
        reach: 2.4,
        size: 0.009,
        hold: 0,
        life: 0.55,
        drop: 2,
        drag: 9,
        clumps: 9,
        from: 0.7,
        wait: 0.1,
        heat: 1.1,
        keep: 0.7,
      },
      MOTE,
      0.05,
      0.9,
    )
    haze(x + dir * 1.1, y, z - 0.9, 1.4, 0.22, 0.45, a, 0.5)
    out.shower(x + dir * 0.5, y, z - 0.5, Math.cos(a), Math.sin(a), BLOW.heavy, {
      n: 0.35,
      cold: 0.3,
      spread: 1.1,
      fork: 0.3,
    })
    out.slag(x + dir * 0.3, y, z - 0.3, dir, 0.4, 1.3, 10)
    out.rags(x + dir * 0.5, y, z - 0.6, dir, 0.2, 4, 1.6, 0.3, GREY)
    quake(x + dir * 0.3, 0, dir, 0.9)
    out.surge(x + dir * 0.3, -0.3, 0.5)
    out.floor(x + dir * 0.5, 0, dir, 8, 0.5, 7, 0.5, PALE)
    mood.free = mood.back = 0
    light(x, y + 0.2, z + 1.4, PLATINUM, 3.5, 9, 12)
    light(x + dir, y + 0.5, z + 1.0, GOLD, 3.5, 9, 4.5, FLICK)
    light(x + dir * 1.2, y + 0.8, z - 1.6, GOLD, 11, 12, 4, FLICK)
    warp.add(SHOCK, x, y, z, dir, 0.2, 0, 0.35, 0.5, 3.4, 1.2)
    warp.add(SHOCK, x, y, z, -dir, 0.3, 0, 0.28, 0.4, 2.4, 0.8)
    warp.add(BREATH, x + dir, y + 0.5, z - 0.7, 0, 1, 0, 1.2, 1, 1.8, 1.0, 1)
  }

  return { flourish, lesson, fuse, tremble, finale }
}
