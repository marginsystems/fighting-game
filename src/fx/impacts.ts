import type { EventMap } from '../events.ts'
import type { Effects } from './context.ts'
import type { Motion } from './motion.ts'
import type { Flights } from './flights.ts'
import type { Hit, Block, VisibleImpact, Blow, Surface } from './blows.ts'
import { BLOW, THIN, STUFF, WEARS, VOLT, HOT, FIRE, LOW } from './blows.ts'
import { clamp, lerp, smooth } from '../math.ts'
import { CORE, FAN } from './flash.ts'
import { SWEAT } from './liquid.ts'
import { DUST } from './marks.ts'
import { SHOCK, PUNCH, BREATH } from './warp.ts'
import { GREY, PALE } from './material.ts'

export interface Impacts {
  hit(e: Hit): void
  ko(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    head: number[],
    again: boolean | undefined,
    face: boolean,
    volt?: boolean,
    what?: Surface,
  ): void
  block(e: Block): void
  parry(e: EventMap['parry'] & VisibleImpact): void
  dust(event: Dust): void
  slam(e: { x: number; z?: number; power: number }): void
  wall(e: Omit<EventMap['wall'], 'side'> & VisibleImpact): void
}
interface Dust {
  x: number
  z?: number
  dir?: number
  power?: number
  kind?: string
}
export function createImpacts(ctx: Effects, motion: Motion, flights: Flights): Impacts {
  const {
      r,
      few,
      lamps,
      sparks,
      smoke,
      flash,
      stones,
      marks,
      steel,
      warp,
      last,
      heads,
      down,
      broke,
      W,
      out,
      bell,
      crack,
      light,
      lightning,
      spray,
      fire,
      sent,
    } = ctx,
    { slid, driven, struck, below, mouth, room, aside, flown, methods } = motion,
    { stop, burning, sized } = flights
  const electric = (e: VisibleImpact) => e.move === 'shot' && (e.look ?? sent[e.by ?? -1]?.look) === 'lightning'

  function blow(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    b: Blow,
    what: Surface,
    head: number[] | null,
    volt: boolean,
  ) {
    const s = STUFF[what],
      p = b.power,
      c = room(x, y, z)
    const lump = bell() * 0.3
    for (let i = 0; i < (p > 0.8 ? 3 : 1); i++) {
      const s = b.core * c * (p > 0.8 ? [0.46, 0.34, 0.24][i] : 1),
        far = i * 0.3 * b.core * c,
        lean = i ? lump * i + bell() * 0.1 : 0
      flash.add(
        CORE,
        x + dx * far - dy * lean,
        y + dy * far + dx * lean,
        z + 0.1,
        dx,
        dy,
        0,
        (0.045 + p * 0.035) * (1 - i * 0.22),
        s,
        s * 1.35,
        1,
        volt ? 0.8 - i * 0.26 : 1,
        volt ? 0.92 - i * 0.14 : 0.95 - i * 0.15,
        volt ? 1 : 0.84 - i * 0.28,
        0.5,
        bell() * 0.6,
      )
    }
    flash.add(
      FAN,
      x,
      y,
      z + 0.05,
      dx,
      dy,
      0,
      0.045 + p * 0.03,
      b.fan * 0.55 * c,
      b.fan * c,
      0.8,
      volt ? 0.5 : 1,
      volt ? 0.74 : 0.8,
      volt ? 1 : 0.55,
      0.45,
      bell() * 0.3,
    )
    out.shower(x, y, z, dx, dy, b, { n: s.sparks, cold: s.cold })
    if (!volt) out.slag(x, y, z, dx, dy, p, Math.round(b.slag * s.slag))
    if (b.embers) out.embers(x, y, z, dx, dy, Math.round(b.embers * s.sparks * c * c), 0.5 + p * 0.5, s.cold * 0.5)
    out.jet(x, y, z, dx, dy, b.jet, b.heat, 0.56 + p * 0.4, s.tint, 0, b.stay)
    if (b.rags)
      out.rags(
        x,
        y,
        z,
        dx,
        dy,
        Math.round(b.rags * (few < 1 ? Math.min(1, s.torn) : s.torn)),
        b.jet * 0.95,
        0.5,
        s.tint,
      )
    if (b.lick) out.lick(x, y, z, dx, dy, b.lick, b.lick * 1.25, b.heat * 1.15)
    if (p > 0.9)
      out.grind(x + dx * 0.04, y + dy * 0.04, z + 0.06, dx, dy, 130 * p * s.sparks * c, 0.15 * p, 24, s.cold, 0.13)
    if (s.sweat) out.sweat(x + dx * 0.06, y, z, dx, dy + 0.1, Math.round(b.sweat * s.sweat * c), 5 + p * 8)
    if (s.sweat > 0.5 && p > 0.5)
      out.mist(x, y, z, dx * (0.5 + p * 0.5), dy, Math.round(1 + p * 2), 0.16 + p * 0.16, 0.05)
    if (head) {
      if (p > 0.5 && what !== 'hull') mouth(head, dx, p, false)
    } else if (b.blood * s.blood >= 1)
      out.blood(x + dx * 0.05, y, z + 0.06, dx, dy + 0.12, Math.round(b.blood * s.blood), 3 + p * p * 10, 1 + p * 0.65)
    if (b.dust) out.floor(x + dx * 0.25, 0, dx, b.dust, 0.16 + p * 0.3, 1.0 + p * 3.2, 0.36 + p * 0.34, PALE)
    const over = Math.max(y, 0.6)
    light(
      x + dx * 0.3 * p,
      over + 0.12 + p * 0.33,
      z + 0.62 + p * 0.34,
      volt ? VOLT : [1, 0.66 - 0.16 * p, 0.34 - 0.16 * p],
      b.lamp * (1.1 + p * p * 4.6),
      3.5 + p * 2.5,
      b.fade,
      { flick: p * 0.1 },
    )
    light(x - dx * 0.06, over + 0.06, z + 0.9, volt ? [0.66, 0.84, 1] : [1, 0.82, 0.58], b.lamp * 3.6, 3.4, 26)
    if (b.jet > 0.7)
      light(x + dx * b.jet * 0.4, y + dy * b.jet * 0.4 + 0.3, z - 0.5, volt ? VOLT : FIRE, b.lamp * 18, 9, 3.6, {
        flick: 0.16,
      })
    if (p >= 1)
      light(x + dx * 1.3, Math.max(y + dy + 0.3, 1.2), z - 2.3, volt ? VOLT : FIRE, b.lamp * 13, 9, 4.2, {
        flick: 0.16,
      })
    warp.add(SHOCK, x, y, z, dx, dy, 0, 0.1 + p * 0.09, b.bend * 0.2, b.bend * 1.25, 0.35 + p * 0.6)
    if (p >= 0.6) warp.add(PUNCH, x, y, z, dx, dy, 0, 0.09, b.bend * 0.35, b.bend * 0.5, 0.7 * p)
    if (b.jet > 0.7)
      warp.add(
        BREATH,
        x + dx * b.jet * 0.55,
        y + dy * b.jet * 0.5 + 0.35,
        z - 0.7,
        0,
        1,
        0,
        1.1,
        0.4 + b.jet * 0.2,
        0.8 + b.jet * 0.35,
        0.8,
        1,
      )
  }
  return {
    hit(e: Hit) {
      const bolt = electric(e),
        volt = bolt || (e.presentation === 'ranger' && e.move !== 'shot')
      if (bolt && e.ball) {
        lightning.shock(e.side ?? -1, 0.8)
        lightning.pop(e.x, e.y, 0.28, 1.1)
        spray(e.x, e.y, 26)
      }
      smoke.volt = sparks.volt = volt
      if (bolt && e.armor) {
        lightning.discharge(e, 0.56)
        out.shower(e.x, e.y, 0.16, e.dir, 0.15, BLOW.solid, { n: 0.4 })
        warp.add(SHOCK, e.x, e.y, 0.08, e.dir, 0.08, 0, 0.12, 0.13, 0.48, 0.82)
        smoke.volt = sparks.volt = false
        return
      }
      const ball = e.move === 'shot' && !bolt ? burning(e, stop(e, e.armor ? -1 : 1)) : null,
        final = !e.armor && (e.dead || (e.last && e.kind === 'crush')),
        kind = final ? 'crush' : ball ? 'fire' : BLOW[e.kind] ? e.kind : 'solid',
        b = sized((e.scene || e.again ? THIN : BLOW)[kind], final ? null : ball),
        dir = Math.sign(e.dir || (e.by === 1 ? -1 : 1)),
        x = e.x,
        y = Math.max(e.y, 0.12),
        z = e.z ?? 0.1
      let up = e.launch ? 1.55 : e.slam ? -1.0 : e.level === 'high' ? 0.16 : e.level === 'low' ? 0.22 : 0.1
      if (final && up > 0) up = Math.max(up, lerp(0.75, 0.2, smooth(0.4, 1.4, y)))
      const l = Math.hypot(1, up),
        dx = dir / l,
        dy = up / l
      if (e.armor) {
        if (ball) fire.split(x, y, z, dir, ball.r, ball.hot)
        else stop(e, -1)
        out.shower(x, y, z, -dx, 0.2, BLOW.solid, { n: 0.9, cold: 0.7 })
        flash.add(
          FAN,
          x,
          y,
          z + 0.2,
          -dx,
          0.3,
          0,
          0.09,
          0.4,
          0.6,
          1.1,
          volt ? 0.5 : 1,
          volt ? 0.74 : 0.88,
          volt ? 1 : 0.72,
          0.5,
        )
        light(x - dx * 0.2, y, z + 0.4, volt ? VOLT : HOT, 0.7, 4, 14)
        warp.add(SHOCK, x, y, z, -dx, 0, 0, 0.12, 0.1, 0.7, 0.8)
        smoke.volt = sparks.volt = false
        return
      }
      if (e.kind === 'lash') steel.strike()
      struck(e.side ?? -1)
      driven(e, dir)
      const what = e.what && STUFF[e.what] ? e.what : (e.who && e.level && WEARS[e.who]?.[e.level]) || 'skin',
        head = below(x, y, e.side ?? -1),
        dry = what === 'hull'
      if (e.scene || e.again) aside(x, z, dir)
      blow(x, y, z, dx, dy, b, what, head, volt)
      if (ball) fire.splash(x, y, z, dir, ball.r, ball.hot)
      if (volt && !e.scene) lightning.strike(x, y, z, dir, b.power)
      if (e.stormReady && !final && !e.scene) lightning.ready(x, y, dir)
      if (e.counter && !final) {
        flash.add(
          FAN,
          x,
          y,
          z + 0.2,
          dx,
          dy,
          0,
          0.075,
          b.fan * 0.9,
          b.fan * 1.45,
          0.9,
          volt ? 0.5 : 1,
          volt ? 0.74 : 0.84,
          volt ? 1 : 0.6,
          0.6,
          0.5,
        )
        out.shower(x, y, z, dx, dy, b, { n: 0.7, spread: 1.3 })
        if (b.power > 0.8 && !dry) out.hang(x, y, z, dx, dy, STUFF[what].sweat * room(x, y, z))
      }
      if (e.scene && !final && !dry && b.power >= 0.6) out.hang(x, y, z, dx, dy, 0.5 * b.power * room(x, y, z))
      if (final) this.ko(x, y, z, dx, dy, heads[e.side ?? -1], e.again, !head, volt, what)
      flown()
      smoke.volt = sparks.volt = false
    },
    ko(
      x: number,
      y: number,
      z: number,
      dx: number,
      dy: number,
      head: number[],
      again: boolean | undefined,
      face: boolean,
      volt = false,
      what: Surface = 'skin',
    ) {
      const b = BLOW.crush,
        c = room(x, y, z),
        dry = what === 'hull',
        bare = STUFF[what].blood > 0,
        wet = bare ? 1 : STUFF[what].sweat
      out.shower(x, y, z, dx, dy, b, { n: 0.7, fork: 0.4, spread: 1.2 })
      if (!volt) out.slag(x, y, z, dx, dy, 1.3, 26)
      out.rags(x, y, z, dx, dy, 14, 1.5, 0.5)
      if (dry) out.embers(x, y, z, dx, dy, 70, 0.42)
      else {
        out.sweat(x, y, z, dx, dy + 0.15, Math.round(90 * c * wet), 13)
        out.hang(x, y, z, dx, dy, c * wet)
      }
      if (!dry && head && head[1] > -1) mouth(head, dx, 1.2, true)
      if (face && bare) out.blood(x, y, z + 0.05, dx, dy + 0.2, Math.round(22 * Math.sqrt(STUFF[what].blood)), 14, 1.9)
      flash.add(
        FAN,
        x,
        y,
        z - 0.3,
        dx,
        dy,
        0,
        0.11,
        1.7,
        2.7,
        1,
        volt ? 0.46 : 1,
        volt ? 0.72 : 0.78,
        volt ? 1 : 0.5,
        0,
      )
      flash.add(
        CORE,
        x + dx * 0.1,
        y + dy * 0.1,
        z + 0.12,
        dx,
        dy,
        0,
        0.08,
        0.3 * c,
        0.46 * c,
        1,
        volt ? 0.58 : 1,
        volt ? 0.84 : 0.8,
        volt ? 1 : 0.55,
        0.5,
        bell() * 0.3,
      )
      out.jet(x + dx * 0.55, y + dy * 0.55, z - 0.25, dx, dy, again ? 1.0 : 2.3, 5, 0.55, undefined, 0.035)
      if (!again) out.surge(x + dx * 0.1, z, 0.82, 0.3)
      light(x - dx * 0.2, y + 0.2, z + 1.0, volt ? VOLT : HOT, 3.8, 8, 3.2)
      light(x + dx * 1.1, y + 0.8, z - 1.4, volt ? VOLT : FIRE, 11, 11, 4.5)
      warp.add(SHOCK, x, y, z, dx, dy, 0, 0.34, 0.4, 3.0, 1.35)
      for (let i = 0; i < 260 * few; i++) {
        const a = r() < 0.8 ? Math.abs(bell()) * 1.1 : 0.9 + r() * 1.3
        out.spray(dx, dy, a, r() * 6.283, W)
        const v = (1.5 + r() ** 1.3 * 17) * (1 - Math.min(a, 2) * 0.38),
          q = r() * 6.283,
          h = Math.sqrt(r()) * 0.16
        sparks.add(
          x + W[0] * 0.08 - dy * Math.cos(q) * h,
          y + W[1] * 0.08 + dx * Math.cos(q) * h,
          z + W[2] * 0.08 + Math.sin(q) * h,
          W[0] * v,
          W[1] * v + r() * 1.2,
          W[2] * v,
          0.3 + r() ** 1.5 * 0.9,
          0.0024 + r() ** 3 * 0.0085,
          6 + r() * 4,
          0.022,
          0.8 + r() * 0.3,
          0,
          r() * 0.02,
          0.8,
          0.06,
        )
      }
      sparks.volt = false
      if (lamps.open < 0.5)
        for (let i = 0; i < 240 * few; i++) {
          const px = x + bell() * 4.6,
            py = 1.5 + r() * 2.4,
            pz = -1.9 + r() * 2.5,
            wait = r() * 0.05
          if (i % 7 === 0)
            sparks.drop(
              px,
              py + 0.6,
              pz,
              bell() * 0.5,
              -2 - r() * 4,
              bell() * 0.4,
              1.4 + r(),
              0.0032 + r() * r() * 0.0062,
              1.05,
              wait,
              2,
            )
          else
            sparks.add(
              px,
              py,
              pz,
              dx * 0.5 + bell() * 0.9,
              -1.6 - r() ** 1.5 * 7,
              bell() * 0.5,
              0.25 + r() * 0.7,
              0.0022 + r() ** 3 * 0.007,
              0.9,
              0.03 + r() * 0.03,
              0.82 + r() * 0.28,
              0,
              wait,
              6,
              0.06,
            )
        }
    },
    block(e: Block) {
      const bolt = electric(e),
        volt = (sparks.volt = bolt || (e.presentation === 'ranger' && e.move !== 'shot'))
      driven(e, Math.sign(e.dir || 1))
      if (bolt) lightning.discharge(e, 0.55)
      const ball = e.move === 'shot' && !bolt ? burning(e, stop(e, -1)) : null,
        dir = Math.sign(e.dir || 1),
        hard = BLOW[e.kind]?.power ?? 0.6,
        top = clamp((hard - 0.9) / 0.3, 0, 1) + (e.move === 'T' ? 0.6 : 0),
        x = e.x,
        y = e.y,
        z = (e.z ?? 0.1) + 0.08,
        up = 0.25 + bell() * 0.5,
        l = Math.hypot(1, up)
      if (ball) {
        fire.split(x, y, z, dir, ball.r, ball.hot)
        out.squeeze(x, y, z, dir, hard * 0.7)
        if (e.what !== 'hull') out.sweat(x + dir * 0.1, y + 0.04, z, dir * 0.55, 0.6, 14, 5)
        return
      }
      out.shower(
        x,
        y,
        z,
        -dir / l,
        up / l,
        {
          fine: 26 + 90 * hard + 50 * top,
          long: 2 + 9 * hard + 14 * top,
          speed: 9 + 11 * hard + 5 * top,
          life: 0.45 + hard * 0.2 + top * 0.15,
        },
        { cold: 0.55, spread: 1.15, fork: 0.3 },
      )
      out.shower(
        x,
        y,
        z,
        -dir * 0.5,
        0.87,
        { fine: 30 + 80 * hard, long: 0, speed: 7 + hard * 4, life: 0.42 },
        { cold: 0.35, spread: 1.7, fork: 0.1 },
      )
      flash.add(
        FAN,
        x,
        y,
        z + 0.1,
        -dir,
        0.2,
        0,
        0.06 + hard * 0.03,
        0.22 + hard * 0.26,
        0.38 + hard * 0.38,
        1.1,
        volt ? 0.5 : 0.96,
        volt ? 0.74 : 0.95,
        volt ? 1 : 0.92,
        0.5,
        bell() * 0.6,
      )
      flash.add(
        CORE,
        x,
        y,
        z,
        -dir,
        0.25,
        0,
        0.055 + hard * 0.03,
        0.16 + hard * 0.14,
        0.24 + hard * 0.18,
        1.05,
        0.92,
        0.95,
        1,
        0.5,
        bell() * 0.5,
      )
      const secs = 0.03 + hard * 0.115,
        wide = 0.05 + hard * 0.05
      for (const s of [1, -1]) {
        const lean = 0.2 + r() * 0.45,
          k = Math.hypot(lean, 1)
        out.grind(
          x,
          y + s * 0.03,
          z + 0.02,
          (-dir * lean) / k,
          s / k,
          (s > 0 ? 95 : 60) * (0.35 + hard),
          secs,
          (s > 0 ? 13 : 10) + hard * 7,
          0.6,
          wide,
        )
      }
      if (hard > 0.5)
        for (let i = 1; i < 3; i++)
          flash.add(
            CORE,
            x + bell() * 0.03,
            y + bell() * 0.05,
            z,
            -dir,
            0.25,
            0,
            secs * 0.32,
            (0.08 + hard * 0.07) * (1.1 - i * 0.2),
            (0.11 + hard * 0.1) * (1.1 - i * 0.2),
            1,
            volt ? 0.55 : 1,
            volt ? 0.78 : 0.92,
            volt ? 1 : 0.8,
            0.5,
            bell() * 0.9,
            0,
            secs * i * 0.32,
            1,
          )
      out.embers(x, y, z, -dir / l, up / l, 20 + 70 * hard, 0.34 + hard * 0.4, 0.3)
      if (e.what !== 'hull')
        out.sweat(x + dir * 0.1, y + 0.04, z, dir * 0.55, 0.6, Math.round(16 + 44 * hard), 4 + hard * 5)
      out.squeeze(x, y, z, dir, hard + top * 0.35)
      if (top > 0.3) {
        for (const q of [1, -1]) {
          const lean = 0.15 + r() * 0.55,
            k = Math.hypot(1, lean)
          out.grind(
            x + dir * 0.08,
            y + q * (0.05 + r() * 0.1),
            z + 0.04,
            dir / k,
            (q * lean) / k,
            62 * top,
            0.05 + r() * 0.03,
            15 + top * 5,
            0.45,
            0.1 + r() * 0.05,
          )
        }
        const s = slid[e.side ?? -1]
        if (s) s.load = Math.min(0.7 + top * 0.22, 1.05)
      }
      if (hard > 0.5 && !volt) out.slag(x, y, z, -dir, 0.4, 0.5, Math.round(hard * 9 + top * 6))
      if (hard > 0.9) out.floor(x + dir * 0.35, 0, dir, 5, 0.28, 1.9, 0.4)
      light(x - dir * 0.15, y, z + 0.4, volt ? [0.66, 0.84, 1] : [1, 0.86, 0.66], 0.4 + hard * 0.9, 3.4, 18)
      light(x - dir * 0.3, y + 0.2, z + 0.3, volt ? VOLT : HOT, 0.5 + hard * 1.1, 3.2, 8, { flick: 0.25 })
      warp.add(SHOCK, x, y, z, -dir, 0, 0, 0.1, 0.06, 0.3 + hard * 0.34, 0.5 + hard * 0.4)
      sparks.volt = false
    },
    parry(e: EventMap['parry'] & VisibleImpact) {
      const ball = e.move === 'shot' ? burning(e, stop(e, -1, 1 - e.side)) : (stop(e, -1, 1 - e.side), null),
        x = e.x,
        y = e.y,
        z = (e.z ?? 0.1) + 0.1,
        k = e.tech ? 0.7 : 1,
        me = heads[e.side] ?? heads[0],
        you = heads[1 - e.side] ?? heads[1],
        dir = me[1] > -1 && you[1] > -1 && me[0] !== you[0] ? Math.sign(you[0] - me[0]) : e.side === 0 ? 1 : -1,
        a = 0.32 + r() * 0.3,
        dx = dir * Math.cos(a),
        dy = Math.sin(a)
      if (e.read) return
      if (electric(e)) lightning.discharge({ x, y, dir }, 0.8)
      if (ball) fire.split(x, y, z, -dir, ball.r, ball.hot)
      flash.add(CORE, x, y, z, dx, dy, 0, 0.085, 0.26 * k, 0.44 * k, 1.15, 0.88, 0.94, 1, 0.6, bell() * 0.4)
      flash.add(FAN, x, y, z + 0.1, dx, dy, 0, 0.09, 0.6 * k, 0.95 * k, 1.3, 0.82, 0.92, 1, 0.6)
      flash.add(FAN, x, y, z + 0.1, -dy * dir, dx * dir, 0, 0.06, 0.24 * k, 0.4 * k, 0.9, 0.82, 0.92, 1, 0.6)
      out.fan(x, y, z, dx, dy, 290 * k, 38 * k, 31)
      out.shower(
        x,
        y,
        z,
        -dx,
        -dy * 0.3,
        { fine: 34 * k, long: 3 * k, speed: 13, life: 0.55 },
        { cold: 0.6, spread: 1.2, fork: 0.4 },
      )
      const secs = 0.23 * (e.tech ? 0.72 : 1)
      out.grind(x, y, z, dx, dy, 320 * k, secs, 21)
      for (let i = 1; i < 5; i++)
        flash.add(
          CORE,
          x + bell() * 0.03,
          y + bell() * 0.03,
          z,
          dx,
          dy,
          0,
          secs * 0.27,
          0.17 * k * (1.12 - i * 0.14),
          0.28 * k * (1.12 - i * 0.14),
          1,
          1,
          0.92 - i * 0.03,
          0.8 - i * 0.08,
          0.6,
          bell() * 0.9,
          0,
          secs * (i * 0.2 - 0.04),
          1,
        )
      light(x + dx * 0.05, y + 0.05, z + 0.45, [1, 0.84, 0.6], 1.1 * k, 4, 7, { flick: 0.45 })
      out.slag(x, y, z, dx, dy, 0.8, 6)
      out.rags(x, y, z, dx, dy, 5, 0.8, 0.5, GREY)
      light(x - dx * 0.1, y, z + 0.6, [0.92, 0.95, 1], 1.6 * k, 6, 12)
      light(x + dx * 0.3, y, z - 0.9, [1, 0.9, 0.76], 4 * k, 7, 14)
      warp.add(SHOCK, x, y, z, dx, dy, 0, 0.2, 0.15, 1.7 * k, 1.25)
      warp.add(SHOCK, x, y, z, -dx, -dy, 0, 0.14, 0.1, 0.9 * k, 0.8)
    },
    dust({ x, z = 0, dir = 0, power = 0.5, kind = 'land' }: Dust) {
      if (power < 0.15) return
      if (power > 0.8 && kind === 'land' && !(ctx.now - broke.t < 0.25 && Math.hypot(broke.x - x, broke.z - z) < 1.2)) {
        const gap = (h?: number[]) => (h ? Math.hypot(h[0] - x, h[2] - z) : 9),
          side = gap(last[1].hip) < gap(last[0].hip) ? 1 : 0,
          h = last[side].hip
        if (h && gap(h) < 0.9 && heads[side][1] - h[1] < 0.45) {
          if (h[1] > LOW) {
            down[side].left = 0.14
            down[side].x = x
          } else methods.thud({ x: h[0], z: h[2] })
          return
        }
      }
      const n = Math.round((kind === 'dash' ? 3 : 4) + power * 4)
      out.floor(x, z, dir, n, 0.2 + power * 0.2, 0.9 + power * 1.5, 0.26 + power * 0.2)
      if (power > 0.8) {
        for (let i = 0; i < 6; i++)
          stones.add(
            x + bell() * 0.2,
            0.02,
            z + bell() * 0.2,
            bell() * 1.6,
            0.8 + r() * 1.4,
            bell() * 1.2,
            0.005 + r() * 0.008,
            1.4,
          )
        if (!out.wet) marks.add(DUST, x, z, r() * 6, 0.55, 1.3, 9, 0.5)
      }
    },
    slam(e: { x: number; z?: number; power: number }) {
      const x = e.x,
        z = e.z ?? 0,
        p = e.power ?? 1
      out.surge(x, z, 0.65 + p * 0.35)
      broke.x = x
      broke.z = z
      broke.t = ctx.now
      for (const d of down) if (Math.abs(d.x - x) < 0.8) d.left = 0
      for (let i = 0; i < 36 * p; i++) {
        const slab = i < 6,
          a = r() * 6.283,
          s = (0.5 + r() ** 1.4 * 3.4) * (slab ? 0.5 : 1),
          c = Math.cos(a),
          t = Math.sin(a)
        stones.add(
          x + c * 0.18,
          0.02,
          z + t * 0.16,
          c * s,
          slab ? 1.5 + r() * 1.7 * p : 1.3 + r() * 3.9 * p,
          t * s * 0.7,
          slab ? 0.018 + r() * 0.022 : 0.0035 + r() * r() * 0.015,
          2.6 + r(),
          { flat: slab ? 0.2 + r() * 0.18 : 0.3 + r() * 0.5, steel: r() < 0.4 ? 1 : 0, rust: !slab && r() < 0.3 },
        )
      }
      for (let j = 0; j < 2; j++) {
        const s = j ? 1 : -1,
          lean = [0.05 + r() * 0.12, 0.25 + r() * 0.25, 0.65 + r() * 0.5],
          pace = [0.75 + r() * 0.5, 0.35 + r() * 0.75, 0.25 + r() * 0.55]
        for (let i = 0; i < 46 * p * few * (out.wet ? 0.4 : 1); i++) {
          const f = r() < 0.5 ? 0 : r() < 0.6 ? 1 : 2,
            a = lean[f] + bell() * 0.16,
            v = (1.5 + r() ** 1.5 * 13) * pace[f],
            dz = bell() * 0.45
          sparks.add(
            x + s * r() * 0.3,
            0.02 + r() * 0.03,
            z + bell() * 0.2,
            s * Math.cos(a) * v,
            Math.abs(Math.sin(a)) * v + 0.3,
            dz * v,
            0.1 + r() ** 1.7 * 0.6,
            0.0013 + r() ** 3 * 0.0042,
            4 + r() * 3,
            0.012 + r() * 0.022,
            0.78 + r() * 0.34,
            0,
            r() * 0.02,
          )
        }
        out.whip(SWEAT, x + s * 0.1, 0.03, z + 0.05, s * 0.8, 0.6, Math.round(70 * p), 5.2 + r() * 2, {
          arcs: 3,
          wide: 0.8,
          size: 1.25,
          loose: 0.5,
          up: 0.8,
        })
      }
      out.slag(x, 0.08, z, 0, 1, 0.7, Math.round(8 * p))
      if (p > 0.8) crack(x + bell() * 0.12, z, r() * 6.3, 0.72 * p, 1.35, 0)
      if (!out.wet) marks.add(DUST, x, z, r() * 6.3, 1.05 * p, 1.3, 40, 0.7)
      light(x, 0.22, z + 0.42, HOT, 1.1 * p, 3.2, 13)
      light(x, 0.55, z - 0.9, HOT, 2.2 * p, 5, 9)
      warp.add(SHOCK, x, 0.15, z, 0, 1, 0, 0.2, 0.2, 1.6 * p, 0.6)
    },
    wall(e: Omit<EventMap['wall'], 'side'> & VisibleImpact) {
      const s = Math.sign(e.dir || e.x || 1),
        x = s * Math.min(Math.abs(e.x) + 0.44, 5.24),
        p = e.power ?? 1,
        high = e.y > 2.1,
        y = high ? e.y - 0.4 : 1.06
      out.rail(x, y, s, high ? 0.7 : 1)
      out.slag(x - s * 0.05, y, 0.05, -s * 0.5, 0.8, 1.1, 20)
      out.embers(x, y, 0, -s * 0.3, 0.9, 40, 0.8)
      out.shed(x, y, s, high ? 0.5 : 1)
      out.plates(x, y, s, 1)
      out.floor(x - s * 0.15, 0, -s, 6, 0.32, 2.8, 0.4)
      out.sweat(x - s * 0.25, e.y + 0.35, 0.1, s * 0.5, 0.8, 60, 7)
      for (let i = 0; i < 2; i++) {
        const k = i ? 1 : 0.5 + r() * 0.3,
          z = 0.02 + (i - 0.5) * 0.34 + bell() * 0.08,
          a = 0.35 + bell() * 0.7,
          late = i ? 0 : 0.012
        flash.add(
          CORE,
          x,
          y,
          z,
          s * a,
          0.94,
          0,
          0.05 + r() * 0.025,
          0.27 * k,
          0.42 * k,
          1.2,
          1,
          0.93,
          0.82,
          0.5,
          0,
          0,
          late,
        )
        flash.add(
          FAN,
          x,
          y,
          z,
          s * (a + 0.15),
          0.89,
          0,
          0.06 + r() * 0.03,
          0.55 * k,
          1.15 * k,
          1,
          1,
          0.84,
          0.62,
          0.45,
          0,
          0,
          late,
        )
      }
      out.grind(x, y, 0.05, -s * 0.3, 0.95, 110 * p, 0.11, 15, 0.35, 0.3)
      if (!high) out.grind(x, y * 0.65, 0.28, -s * 0.25, 0.97, 60 * p, 0.07, 12, 0.35, 0.24)
      light(x - s * 0.02, y + 0.1, 0.4, [1, 0.86, 0.68], 1.7 * p, 4.5, 14)
      light(x + s * 0.1, y + 0.3, -0.55, HOT, 8 * p, 7, 8)
      warp.add(SHOCK, x, y, 0, -s, 0.2, 0, 0.2, 0.2, 1.8 * p, 1)
    },
  }
}
