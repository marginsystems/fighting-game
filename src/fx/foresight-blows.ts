import type { Kit } from './foresight-kit.ts'
import type { LightOptions } from './uniforms.ts'
import { PLATINUM, GOLD } from './foresight-kit.ts'
import { CATCH, FREE } from './foresight-bits.ts'
import { MOTE, DROP } from './foresight-motes.ts'
import { SHOCK, PUNCH, BREATH } from './warp.ts'
import { PALE, GREY } from './material.ts'

const PI = Math.PI,
  SOFT: LightOptions = { flick: 0.08 },
  DEEP: LightOptions = { flick: 0.12 },
  FORMS = [0, 1, 2, 4, 5, 0, 1, 0, 2, 4, 5, 1]

export type Blows = ReturnType<typeof blows>
export const createBlows = (K: Kit): Blows => blows(K)

function blows(K: Kit) {
  const {
      ctx,
      r,
      bell,
      many,
      some,
      room,
      mood,
      behind,
      S,
      both,
      shape,
      place,
      shards,
      dust,
      spike,
      streak,
      spikes,
      glint,
      snap,
      haze,
      crack,
      web,
    } = K,
    { light, warp, out, stones } = ctx
  const way = (dir: number, up: number) => (dir > 0 ? up : PI - up)

  function lamp(x: number, y: number, z: number, dx: number, p: number) {
    light(x, Math.max(y, 0.6) + 0.1, z + 1.0, PLATINUM, 1.0 + p * 1.8, 3.5 + p * 2, 22 - p * 6)
    light(x + dx * 0.4, Math.max(y, 0.6) + 0.3, z + 0.8, GOLD, 0.6 + p * 2.5, 4 + p * 2.5, 14 - p * 7, SOFT)
    if (p > 0.7) light(x + dx * 0.8, y + 0.4, z - 0.9, GOLD, 6.5 * p, 8, 5, DEEP)
  }
  function core(x: number, y: number, z: number, a: number, p: number) {
    const dx = Math.cos(a),
      dy = Math.sin(a)
    glint(x, y, z + 0.2, 0.22 + p * 0.3, 0.06 + p * 0.04, 0.8 + p * 0.22, a + bell() * 0.2)
    spikes(
      x + dx * 0.05,
      y + dy * 0.05,
      z - 0.1,
      a,
      0.6,
      6 + p * 10,
      0.3 + p * 0.65,
      0.009 + p * 0.012,
      0.08 + p * 0.06,
    )
    spikes(
      x,
      y,
      z - 0.15,
      a + (r() < 0.5 ? 1 : -1) * (1.2 + r() * 0.5),
      0.3,
      3 + p * 2,
      0.15 + p * 0.3,
      0.008 + p * 0.006,
      0.08,
    )
    haze(x + dx * 0.12 * p, y + dy * 0.12 * p, z - 0.25, 0.18 + p * 0.32, 0.08 + p * 0.06, 0.45 + p * 0.35, a, 0.55)
    warp.add(SHOCK, x, y, z, dx, dy, 0, 0.1 + p * 0.1, 0.1, 0.45 + p * 1.0, 0.4 + p * 0.5)
    if (p > 0.55) warp.add(PUNCH, x, y, z, dx, dy, 0, 0.1, 0.3 * p + 0.1, 0.6 * p + 0.1, 0.5 * p)
  }
  function punch(x: number, y: number, z: number, a: number, p: number, spread = 0.55, reach = 1.4) {
    const dx = Math.cos(a),
      dy = Math.sin(a),
      free = Math.max(mood.free, 0.5)
    haze(x + dx * 0.15 * p, y + dy * 0.15 * p, z - 0.2, 0.2 + 0.26 * p, 0.08, 0.5 + 0.4 * p, a, 0.6).heat = 0.85
    for (let j = many(3 + 5 * p); j > 0; j--) {
      const t = a + bell() * spread * 1.6,
        l = (0.3 + r() ** 1.5 * 0.75) * (0.4 + 0.6 * p) * Math.min(1.2, reach / 1.4),
        f = 0.08 + r() * 0.15
      spike(
        x + Math.cos(t) * f,
        y + Math.sin(t) * f,
        z - 0.1 - r() * 0.25,
        Math.cos(t) * l,
        Math.sin(t) * l,
        bell() * 0.2,
        (0.01 + r() * 0.014) * (0.6 + 0.4 * p),
        0.1 + r() * 0.08,
        0.9 + r() * 0.3,
        1.2,
      ).free = free
    }
    dust(
      x,
      y,
      z,
      {
        free,
        n: 30 + 110 * p,
        a,
        spread: spread * 1.2,
        reach: reach * (0.4 + 0.6 * p),
        size: 0.007 + 0.002 * p,
        hold: 0,
        life: 0.22 + 0.12 * p,
        drag: 13,
        drop: 4,
        heat: 1.3,
        keep: 0.75,
        clumps: 5,
        from: 0.12,
      },
      MOTE,
      0.055,
      1.2,
    )
    shards(x, y, z, {
      free,
      n: 4 + 10 * p,
      a,
      spread: spread * 1.2,
      reach: reach * 0.8 * (0.4 + 0.6 * p),
      size: 0.045 + 0.035 * p,
      hold: 0,
      life: 0.3,
      drag: 16,
      drop: 5,
      heat: 1.3,
      keep: 0.78,
      long: 1.4,
      even: 0.35,
      from: 0.12,
    })
  }
  function normal(x: number, y: number, z: number, dir: number, up: number, p: number) {
    const a = way(dir, up)
    core(x, y, z, a, p)
    punch(x, y, z, a, p, 0.6, 1.2)
    shards(x, y, z, {
      n: 6 + p * 22,
      a,
      spread: 0.8 + p * 0.3,
      reach: 0.3 + p * 0.6,
      size: 0.06 + p * 0.07,
      keep: 0.75,
      hold: 0.05 + p * 0.1,
      kick: 3 + p * 4,
      life: 0.25 + p * 0.3,
      long: 1.2,
      clumps: 4,
      even: 0.3,
      from: 0.15,
    })
    dust(
      x,
      y,
      z,
      {
        n: 10 + p * 50,
        a,
        spread: 0.8,
        reach: 0.3 + p * 0.8,
        size: 0.006 + p * 0.003,
        hold: 0,
        life: 0.25 + p * 0.35,
        drag: 14,
        drop: 4,
        heat: 1.1,
      },
      MOTE,
      0.04,
    )
    if (p > 0.5) {
      web(x, y, z + 0.1, a, 0.8, 2 + ((p * 1.5) | 0), 0.2 + p * 0.25, 0.005 + p * 0.003, 0.1 + p * 0.05)
      dust(
        x,
        y,
        z,
        {
          n: 24 * p,
          a,
          spread: 1.2,
          reach: 0.5 * p + 0.2,
          size: 0.007,
          hold: 0.15,
          kick: 1.5,
          life: 0.5,
          drop: 1.5,
          heat: 0.95,
          keep: 0.6,
        },
        MOTE,
        0.03,
        0.8,
      )
    }
    if (p > 0.9) {
      out.floor(x + dir * 0.25, 0, dir, 4, 0.35, 3, 0.45, PALE)
      out.rags(x, y, z - 0.3, Math.cos(a), Math.sin(a), 3, 0.9, 0.3, GREY)
    }
    lamp(x, y, z, dir, p)
  }

  function caught(
    x: number,
    y: number,
    z: number,
    dir: number,
    how: string,
    known: boolean,
    side: number,
    own = x - dir * 0.5,
    foe = x + dir * 0.5,
    crown = 1.7,
  ) {
    const k = known ? 1.2 : 1,
      tag = CATCH + side,
      shot = how === 'rBack',
      hold = shot ? 0.4 : 1.8,
      keep = known ? 0.95 : 0.82,
      low = how === 'rHop'
    const back = way(-dir, low ? 1.0 : 0.75),
      fwd = way(dir, low ? 1.1 : 0.6)
    web(x, y, z + 0.2, PI / 2, PI, known ? 6 : 5, 0.65 * k, 0.007 * k, 0.16, low ? 1.4 : 0.75, low ? 0.6 : 1.2, 1)
    snap(x, y, z + 0.3, PI / 2 - dir * 0.25, low ? 1.3 : 0.95, 7, 0.85 * k, 1.05 * k)
    if (!low) snap(x, y, z + 0.3, -PI / 2 + dir * 0.3, 0.5, 3, 0.45 * k, 0.8 * k)
    haze(x, y, z - 0.3, 0.5 * k, 0.12, 0.8, PI / 2, 0.6).heat = 0.8
    spikes(x, y, z - 0.15, back, 0.8, 13 * k, 0.9 * k, 0.017, 0.14, 1.1)
    spikes(x, y, z - 0.15, fwd, 0.8, 11 * k, 0.8 * k, 0.016, 0.13, 1.1)
    dust(
      x,
      y,
      z,
      {
        n: 80 * k,
        a: way(dir, 1.2),
        spread: 1.6,
        reach: 1.1,
        from: 0.15,
        size: 0.008,
        hold: 0,
        life: 0.3,
        drag: 12,
        free: 0.8,
        heat: 1.25,
      },
      MOTE,
      0.05,
      1.1,
    )
    const count = some(known ? 14 : 11),
      top = Math.max(crown, y + 0.3),
      ahead = shot ? x + dir * 0.2 : foe,
      shift = (r() * 12) | 0
    for (let i = 0; i < count; i++) {
      const group = Math.floor(i / 3),
        groups = Math.ceil(count / 3),
        u = Math.min(0.999, Math.max(0, (group + 0.5 + bell() * 0.7) / groups)),
        hero = i % 3 === 0,
        size = (hero ? 0.15 + r() * 0.05 : 0.06 + r() * 0.07) * k
      let tx: number, ty: number
      if (shot) {
        const a = -0.9 + u * 2.6,
          d = 0.5 + r() * 0.5
        tx = x + dir * (0.2 + Math.cos(a) * d * 0.7)
        ty = Math.max(0.3, y + 0.45 + Math.sin(a) * d)
      } else if (low) {
        const v = u
        if (v < 0.3) {
          tx = own - dir * (0.2 + r() * 0.4) + dir * 0.3
          ty = top + 0.15 + r() * 0.35
        } else {
          tx = ahead + dir * (0.35 + (v - 0.3) * 0.9 + r() * 0.2) * k
          ty = 0.35 + (1 - v) * 1.9 + r() * 0.3
        }
      } else if (u < 0.25) {
        tx = own - dir * (r() * 0.45) + dir * 0.25
        ty = top + 0.2 + r() * 0.4 * k
      } else if (u < 0.55) {
        tx = x + dir * (r() * 0.7 - 0.2)
        ty = top + 0.15 + r() * 0.55 * k
      } else {
        const v = (u - 0.55) / 0.45
        tx = ahead + dir * (0.3 + v * 0.5 + r() * 0.3) * k
        ty = top + 0.25 - v * (low ? 1.5 : 1.3) + bell() * 0.2
      }
      const tz = -0.3 - r() * 0.5 - (hero ? 0.1 : 0),
        lead = low ? 0.5 : 0.3,
        b = place(
          x + (tx - x) * lead,
          y + (ty - y) * lead,
          -0.25,
          tx,
          ty,
          tz,
          size,
          hold,
          tag,
          FORMS[(i + shift) % 12],
          15 + r() * 5,
        )
      b.wait = 0
      b.grow = 0.015
      b.heat = known ? 1.35 : 1.25
      b.keep = keep * (hero ? 1 : 0.7 + r() * 0.4)
      b.spin *= 0.6
      b.ox = (own + foe) / 2
      b.oy = 1.0
      b.oz = 0
    }
    const common = { hold, tag, kick: 4, life: 0.5, heat: 1.2, keep, drag: 12, deep: 0.6, from: 0.2 }
    const was = mood.back
    mood.back = 0.3
    dust(
      x,
      y,
      z,
      { ...common, n: 140 * k, a: way(dir, 1.1), spread: 1.6, reach: 1.35 * k, size: 0.007, clumps: 6, even: 0.45 },
      MOTE,
      0.04,
      0.95,
    )
    dust(
      x,
      y,
      z,
      { ...common, n: 30 * k, a: back, spread: 0.8, reach: 1.0 * k, size: 0.007, clumps: 4, drop: 9 },
      DROP,
      0.02,
      1.0,
    )
    mood.back = was
    for (let i = 0; i < S.n; i++) {
      const b = S.list[i]
      if (b.tag !== tag || b.size < 0.13 || r() < 0.4) continue
      glint(
        b.x + b.vx / b.drag,
        b.y + b.vy / b.drag,
        b.z + b.vz / b.drag,
        0.1 + r() * 0.08,
        0.2,
        0.7,
        bell() * 0.5,
      ).wait = 0.2 + r() * 0.35
    }
    if (shot)
      both(tag, (b) => {
        b.kx = dir * (5 + r() * 6)
        b.ky = bell() * 1.5 - 0.5
        b.kz = -0.5
        b.hold += r() * 0.1
        b.life = 0.4
      })
    light(x, Math.max(y, 0.7) + 0.1, z + 1.1, PLATINUM, 2.5 * k, 6, 18)
    light(x + dir * 0.2, Math.max(y, 0.7) + 0.3, z - 0.8, GOLD, 7.5 * k, 8, 6)
    light(x, Math.max(y, 0.7) + 0.2, z + 0.9, GOLD, 1.1 * k, 4.5, 2.2)
    warp.add(SHOCK, x, y, z, -dir, 0.2, 0, 0.22, 0.2, 1.8 * k, 1.1)
    warp.add(PUNCH, x, y, z, -dir, 0, 0, 0.12, 0.5, 0.8 * k, 0.8)
    warp.add(BREATH, x, y, z - 0.6, 0, 1, 0, 0.8, 0.8, 1.2 * k, 0.7)
  }

  function loose(side: number, x: number, dir: number, up: number, speed: number) {
    both(CATCH + side, (b) => {
      const ahead = (b.x - x) * dir,
        v = speed * (0.5 + r() * 0.6)
      b.tag = FREE
      b.pull = 0
      b.hold = b.age + r() * 0.08 + 1e-4
      b.quick = 0.7
      b.free = mood.free
      b.slip = 4
      b.heat = Math.max(b.heat, 1.1)
      b.keep = 0.72
      b.spin *= 1.6
      b.kz = -1 - r() * 1.5
      if (ahead < 0.1) {
        b.kx = -dir * (0.6 + r() * 1.4) + dir * v * 0.1
        b.ky = 0.8 + r() * 1.6
        b.drop = 3
        b.life = 0.3 + r() * 0.2
        b.fade = 0.9
      } else {
        const free = K.room(b.x, dir, v * 0.25)
        b.kx = dir * v * (1 - Math.abs(up) * 0.5) * (0.4 + 0.6 * free)
        b.ky = up * v * 0.8 * free + (b.y - 1.1) * 1.5 * (free < 1 && b.y > 1.1 ? 0.4 : 1) + bell()
        b.drop = 5
        b.life = 0.4 + r() * 0.3
      }
    })
  }

  function column(x: number, y: number, z: number, dir: number, p: number, gap = 0) {
    const a = way(dir, 1.25),
      dx = Math.cos(a),
      dy = Math.sin(a),
      cx0 = x + dir * (0.3 + gap)
    core(x, y, z, a, p)
    punch(x + dir * 0.1, y, z, a, p, 0.35, 1.8)
    for (let i = 0; i < 3; i++) {
      const h = i * 0.5 * p
      shards(cx0 + dx * h + dir * i * 0.08, Math.max(0.25, y - 0.5) + dy * h, z, {
        keep: 0.78,
        n: 12 * p,
        a: a + bell() * 0.1,
        spread: 0.24,
        reach: 0.9 + i * 0.45,
        size: 0.12 * p,
        hold: 0.14 + i * 0.04,
        kick: 6,
        life: 0.45,
        long: 1.8,
        from: 0.15,
        late: i * 0.03,
        wait: 0.03,
        drop: 4,
        clumps: 3,
        even: 0.4,
      })
    }
    dust(
      cx0,
      Math.max(0.1, y - 0.8),
      z,
      {
        n: 90 * p,
        a,
        spread: 0.22,
        reach: 2.2 * p,
        size: 0.008,
        hold: 0,
        life: 0.55,
        drag: 10,
        drop: 1.5,
        from: 0.2,
        wait: 0.12,
      },
      MOTE,
      0.05,
    )
    dust(
      cx0,
      y - 0.4,
      z,
      {
        n: 45 * p,
        a,
        spread: 0.3,
        reach: 1.7 * p,
        size: 0.008,
        hold: 0.25,
        kick: 2,
        life: 0.6,
        drop: -0.3,
        from: 0.25,
      },
      MOTE,
      0.03,
      0.8,
    )
    for (let i = many(4 * p); i > 0; i--) {
      const ox = bell() * 0.4,
        l = (0.6 + r() * 1.0) * p
      streak(
        cx0 + ox,
        Math.max(0.1, y - 0.8) + r() * 0.6,
        -0.3 - r() * 0.3,
        dx * l + ox * 0.4,
        dy * l,
        0.012 + r() * 0.014,
        0.16 + r() * 0.1,
        1.1,
        -dir * (0.08 + r() * 0.08),
      )
    }
    haze(cx0 + dx * 0.6, y + 0.5, z - 0.5, 1.0 * p, 0.2, 0.45, a, 0.3)
    out.floor(x, 0, 0, 5, 0.4, 3, 0.45, PALE)
    warp.add(SHOCK, x + dx * 0.6, y + 0.8, z, dx, dy, 0, 0.22, 0.3, 1.5 * p, 0.9)
    warp.add(BREATH, x, y + 0.8, z - 0.6, 0, 1, 0, 0.8, 0.6, 1.2, 1, 1)
    lamp(x, y + 0.3, z, dir, p)
  }

  function cone(x: number, y: number, z: number, dir: number, p: number, gap = 0) {
    const a = way(dir, 0.25),
      cx = x + dir * (0.2 + gap)
    core(x, y, z, a, p)
    punch(x, y, z, a, p, 0.4, 1.6)
    shards(cx, y, z, {
      keep: 0.78,
      n: 34 * p,
      a,
      spread: 0.5,
      reach: 1.3 * p,
      size: 0.12 * p,
      hold: 0.12,
      kick: 7,
      life: 0.42,
      long: 1.6,
      deep: 0.5,
      clumps: 4,
      even: 0.45,
      from: 0.2,
    })
    spikes(cx + dir * 0.1, y, z - 0.2, a, 0.4, 14 * p, 1.2 * p, 0.016, 0.15, 1.05)
    dust(
      cx,
      y,
      z,
      { n: 70 * p, a, spread: 0.45, reach: 1.5 * p, size: 0.008, hold: 0, life: 0.4, drag: 12, drop: 3, deep: 0.4 },
      MOTE,
      0.05,
    )
    web(x, y, z + 0.1, a, 0.7, 3, 0.4 * p, 0.006, 0.11)
    haze(cx + dir * 0.6, y + 0.15, z - 0.5, 0.75 * p, 0.16, 0.5, a, 0.4)
    warp.add(PUNCH, x + dir * 0.4, y, z, dir, 0.2, 0, 0.14, 0.5, 0.9, 1.0)
    lamp(x, y, z, dir, p)
  }

  function blast(x: number, y: number, z: number, dir: number, p: number) {
    const a = way(dir, 0.06),
      fit = room(x, dir, 3.2 * p)
    core(x, y, z, a, p)
    punch(x, y, z, a, p, 0.3, 2.2)
    for (let i = 0; i < 4; i++) {
      const cx = x + dir * (0.3 + i * 0.6 * p * fit)
      shards(cx, y + bell() * 0.15 + (1 - fit) * i * 0.25, z, {
        keep: 0.85,
        heat: 1.3,
        n: 19 * p,
        a: a + dir * (1 - fit) * 0.6,
        spread: 0.26 + i * 0.05 + (1 - fit) * 0.6,
        reach: (0.8 + i * 0.2) * (0.5 + 0.5 * fit),
        size: 0.14 * p * (1 - i * 0.1),
        hold: 0.14 + i * 0.05,
        kick: 8 * fit,
        life: 0.45,
        long: 1.8,
        from: 0.25,
        late: i * 0.03,
        wait: 0.03,
        drop: 3.5,
        clumps: 3,
        even: 0.35,
      })
      if (i < 3) warp.add(SHOCK, cx + dir * 0.3, y, z, dir, 0, 0, 0.16 + i * 0.05, 0.2, 1.0 + i * 0.25, 0.9 - i * 0.15)
    }
    for (let i = many(6 * p); i > 0; i--) {
      const s = i % 2 ? 1 : -1,
        oy = s * (0.12 + r() * 0.3),
        l = (0.8 + r() * 1.2) * p * fit
      streak(
        x + dir * (0.3 + r() * 0.5) * fit,
        y + oy,
        -0.3 - r() * 0.3,
        dir * l,
        oy * 0.6,
        0.014 + r() * 0.016,
        0.18 + r() * 0.1,
        1.25,
        -s * dir * (0.04 + r() * 0.05),
      )
    }
    dust(
      x,
      y,
      z,
      {
        n: 170 * p,
        a,
        spread: 0.25,
        reach: 2.8 * p,
        size: 0.009,
        hold: 0,
        life: 0.55,
        drag: 9,
        drop: 2,
        from: 0.3,
        wait: 0.1,
        heat: 1.3,
        keep: 0.75,
      },
      MOTE,
      0.055,
      1.2,
    )
    dust(
      x + dir * 0.5 * fit,
      y,
      z,
      { n: 55 * p, a, spread: 0.35, reach: 2.0 * p, size: 0.008, hold: 0.3, kick: 2, life: 0.6, drop: 1.5, from: 0.3 },
      MOTE,
      0.03,
      0.8,
    )
    haze(x + dir * 1.0 * fit, y, z - 0.5, 1.2 * p * (0.5 + 0.5 * fit), 0.22, 0.6, a, 0.3)
    out.floor(x + dir * 0.4, 0, dir, 7, 0.45, 6 * fit, 0.5, PALE)
    warp.add(PUNCH, x + dir * 0.8 * fit, y, z, dir, 0, 0, 0.18, 0.6, 1.3, 1.0)
    lamp(x, y, z, dir, p)
    light(x + dir * 1.6 * fit, y, z + 0.6, GOLD, 3 * p, 6, 7)
  }

  function quake(x: number, z: number, dir: number, p: number, late = 0) {
    ctx.crack(x, z, r() * 6.3, 0.9 * p, 1.4, 0.7)
    for (let i = 0; i < 5; i++) {
      let t = (i / 5) * 6.283 + bell() * 0.5,
        px = x,
        pz = z
      const L = (0.5 + r() * 0.9) * p
      for (let j = 0; j < 4; j++) {
        t += bell() * 0.7
        const l = (L / 4) * (0.6 + r() * 0.8),
          dx = Math.cos(t) * l * 1.3,
          dz = Math.sin(t) * l * 0.8
        const c = crack(px, 0.02, pz, dx, 0, dz, 0.009 * (1 - j * 0.2), 0.5 + r() * 0.4, late + j * 0.025, 0.7)
        c.cool = 2.5
        c.heat = 0.95
        c.keep = 0.5
        px += dx
        pz += dz
      }
    }
    for (let s = -1; s <= 1; s += 2) {
      const w = s === dir ? 1.2 : 0.7
      shards(x + s * 0.2, 0.12, z, {
        keep: 0.7,
        n: 13 * p * w,
        a: way(s, 0.8),
        spread: 0.45,
        reach: 0.9 * p,
        size: 0.12 * p,
        hold: 0.12,
        kick: 4.5,
        life: 0.55,
        drop: 11,
        from: 0.3,
        long: 1.2,
        late,
        even: 0.3,
      })
      dust(
        x,
        0.06,
        z,
        {
          n: 65 * p,
          a: way(s, 0.35),
          spread: 0.3,
          reach: 1.7 * p,
          size: 0.008,
          hold: 0,
          life: 0.5,
          drag: 9,
          drop: 5,
          from: 0.2,
          late,
        },
        MOTE,
        0.05,
      )
      for (let i = many(3 * p); i > 0; i--) {
        const t = way(s, 0.3 + r() * 0.8),
          l = (0.4 + r() * 0.7) * p
        spike(
          x + s * 0.15,
          0.06,
          z + behind(0.5) - 0.2,
          Math.cos(t) * l,
          Math.sin(t) * l,
          bell() * 0.3,
          0.01 + r() * 0.012,
          0.14 + r() * 0.1,
          0.85,
        ).wait = late
      }
    }
    for (let i = 0; i < 3 * p; i++) {
      const ox = (r() - 0.4) * 1.5 * p,
        b = S.add(
          x + ox,
          0.02,
          z - 0.25 - r() * 0.4,
          ox * 1.6 + bell() * 0.3,
          0.8,
          bell() * 0.4,
          0.1 + r() * 0.1 * p,
          0.4,
        )
      shape(b, 1, i % 2 ? 1 : 2)
      b.form = -(i % 2 ? 2 : 3)
      S.hang(b, 0.08 + r() * 0.1, 0.25 + r() * 0.2, FREE, 20)
      b.glass = 0.3
      b.spin = 0
      b.tilt = 0.2
      b.heat = 1.05
      b.keep = 0.65
      b.drop = 0.8
      b.fade = 1
      b.grow = 0.07
      b.free = mood.free
      b.wait = late + Math.abs(ox) * 0.08
    }
    for (let i = 0; i < 14 * p; i++) {
      const t = r() * 6.283,
        s = 0.8 + r() * 3
      stones.add(
        x + Math.cos(t) * 0.2,
        0.03,
        z + Math.sin(t) * 0.2,
        Math.cos(t) * s,
        2 + r() * 4 * p,
        Math.sin(t) * s * 0.7,
        0.006 + r() ** 2 * 0.025,
        2.0,
        { flat: 0.3 + r() * 0.3, steel: r() < 0.5 ? 1 : 0, wait: late },
      )
    }
    out.floor(x, 0, 0, 6, 0.45, 4, 0.5, PALE)
    light(x, 0.4, z + 0.7, GOLD, 2.4 * p, 5, 6)
    warp.add(SHOCK, x, 0.2, z, dir * 0.3, 1, 0, 0.22, 0.3, 1.8 * p, 0.8)
  }

  function axe(x: number, y: number, z: number, dir: number, p: number, gap = 0) {
    const a = way(dir, -1.2),
      dx = Math.cos(a),
      dy = Math.sin(a),
      cx = x + dir * (0.15 + gap)
    core(x, y, z, a, p)
    punch(x, y, z, a, p, 0.35, 1.4)
    shards(cx, y + 0.3, z, {
      keep: 0.78,
      n: 20 * p,
      a,
      spread: 0.35,
      reach: Math.max(0.4, y * 0.75),
      size: 0.12 * p,
      hold: 0.1,
      kick: 8,
      life: 0.45,
      long: 1.7,
      from: 0.2,
      drop: 10,
      even: 0.3,
    })
    for (let i = many(4 * p); i > 0; i--) {
      const ox = bell() * 0.35,
        l = Math.min(0.5 + r() * 0.8, y + 0.4),
        t = a + bell() * 0.15
      streak(
        cx + ox - dir * 0.15,
        y + 0.3 + r() * 0.5,
        -0.3 - r() * 0.3,
        Math.cos(t) * l,
        Math.sin(t) * l,
        0.012 + r() * 0.014,
        0.13 + r() * 0.1,
        1.1,
        -dir * (0.1 + r() * 0.08),
      )
    }
    dust(
      cx,
      y + 0.4,
      z,
      {
        n: 45 * p,
        a,
        spread: 0.3,
        reach: Math.min(1.3, y + 0.3),
        size: 0.008,
        hold: 0,
        life: 0.4,
        drag: 10,
        from: 0.2,
      },
      MOTE,
      0.05,
    )
    haze(cx + dx * 0.3, Math.max(0.4, y + dy * 0.3), z - 0.5, 0.75, 0.16, 0.4, a, 0.35)
    quake(x + dir * 0.3, 0, dir, p, 0.07)
    lamp(x, y, z, dir, p)
  }

  return { normal, caught, loose, column, cone, blast, axe, quake, core, punch, lamp, way }
}
