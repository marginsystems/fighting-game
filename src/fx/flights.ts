import type { EventMap } from '../events.ts'
import type { LiveShot } from '../sim/types.ts'
import type { Effects, Flight, Missile } from './context.ts'
import type { VisibleImpact, Blow } from './blows.ts'
import type { Locate } from './uniforms.ts'
import { lerp } from '../math.ts'
import { HOT, FIRE } from './blows.ts'
import { BURST, ROLL } from './smoke.ts'
import { FAN, GLINT } from './flash.ts'
import { SHOCK, PUNCH } from './warp.ts'
import { SIZE } from './fire.ts'
import { ARROW } from './craft.ts'
import { DUSTY, ASH } from './material.ts'

import type { Launch, Projectile } from './emission.ts'
type Contact = Pick<EventMap['burst'], 'x' | 'y'> & Pick<VisibleImpact, 'by' | 'look'>

export interface FlightMethods {
  burst(e: EventMap['burst']): void
  shoot(e: Launch): void
  casts(side: number, shot: Pick<LiveShot, 'ball' | 'r'> | null | undefined, from?: number): void
  arc(side: number, where: Locate, k: number, dir: number, signature: boolean): void
  bolts: Effects['lightning']['draw']
  craft: Effects['craft']
  forge: Effects['forge']
  deck: Effects['deck']
  coals: Effects['coals']
  haul(side: number, where: Locate): void
  draw(side: number, where: Locate, k: number, dir: number): void
  gather(side: number, where: Locate, k: number, radius: number, hot: boolean, dir: number): void
  charge(side: number, a: number[], b: number[], k: number, radius?: number, hot?: boolean, dir?: number): void
  shots(list: readonly Projectile[], a?: number): void
}
export interface Flights {
  methods: FlightMethods
  stop: (e: Contact, went: number, by?: number) => Flight | null
  burning: (e: Contact, ball: Flight | null) => Missile | null
  sized: (b: Blow, ball: Missile | null) => Blow
}

export function createFlights(ctx: Effects): Flights {
  const {
    r,
    few,
    sparks,
    smoke,
    flash,
    stones,
    trails,
    steel,
    warp,
    shots,
    sent,
    W,
    out,
    bell,
    crack,
    light,
    lightning,
    spray,
    fire,
    craft,
    deck,
    forge,
    coals,
  } = ctx
  const met = { both: false, other: false, x: 0, y: 0 }
  function stop(e: Contact, went: number, by = e.by) {
    let ball = null,
      n = 0,
      sides = 0
    met.other = false
    met.x = met.y = 0
    for (const s of shots.values())
      if ((by ?? s.side) === s.side && Math.abs(s.x - e.x) < 1 && Math.abs(s.y - e.y) < 1) {
        s.went = went
        n++
        sides |= 1 << s.side
        met.x += s.x
        met.y += s.y
        if (s.look !== 'fire' && s.look !== 'arrow') met.other = true
        else if (!ball || s.r > ball.r) ball = s
      }
    met.both = sides === 3
    met.x /= n || 1
    met.y /= n || 1
    return ball
  }
  function burning(e: Contact, ball: Flight | null) {
    const q = sent[e.by ?? -1]
    return ball || (/^(fire|arrow)$/.test(e.look ?? q?.look ?? '') ? q : null)
  }
  const sized = (b: Blow, ball: Missile | null) => {
    if (!ball) return b
    const k = (ball.r / SIZE) * (ball.hot ? 1.15 : 1)
    return {
      ...b,
      core: b.core * k,
      fan: b.fan * k,
      jet: b.jet * k,
      lick: (b.lick ?? 0) * k,
      lamp: b.lamp * k,
      embers: Math.round(b.embers * k),
    }
  }
  const left = [0, 0, 0],
    right = [0, 0, 0],
    palm = (where: Locate, s: string, to: number[]) => {
      const h = where('hand' + s),
        f = where('fore' + s)
      if (!h || !f) return false
      const l = Math.hypot(h[0] - f[0], h[1] - f[1], h[2] - f[2]) || 1
      for (let i = 0; i < 3; i++) to[i] = h[i] + ((h[i] - f[i]) / l) * 0.09
      return true
    }
  function spill(q: Flight) {
    const [on, more, up, high] = q.went < 0 ? [-3.6, -3.4, 2.2, 3.2] : q.went ? [2.6, 3, 1.2, 2.6] : [6, 2.6, 0.2, 0.8],
      far = q.went > 0 ? 0.34 : 0
    for (let i = -1; i < 2; i++) {
      const v = q.dir * (on + r() * more)
      steel.drop(
        q.x + q.dir * (far - Math.abs(i) * 0.1),
        q.y + i * 0.085,
        far ? -0.26 - r() * 0.1 : 0.16 + i * 0.06,
        v,
        up + r() * high,
        far ? -0.3 - r() * 1.4 : (i < 1 ? 1 : -1) * (1.6 + r() * 1.6),
        -q.dir * (q.spin + i * 1.9),
        -Math.sign(v) * (18 + r() * 20),
        0.5 + i * 0.35,
        i ? 1.9 : 2.5,
        i ? 0.5 : 0.62,
      )
    }
  }
  function wave(x: number, dir: number, id: number) {
    const tall = 0.55 + r() * r() * 0.75
    smoke.add(
      BURST,
      x,
      0.03,
      -0.16 - r() * 0.12,
      dir * (1.4 + r()),
      1.6 + r() * 1.6,
      0,
      0.34 + r() * 0.22,
      0.26 * tall,
      tall,
      dir * (1.15 + bell() * 0.35),
      0,
      0.9,
      ...ASH,
      3.4,
      { flip: dir < 0, drag: 5, lift: 0.4, grow: 11, from: 1, long: 1.25 },
    )
    if (r() < 0.6)
      smoke.add(
        BURST,
        x - dir * 0.1,
        0.05,
        -0.34,
        dir * 0.5,
        1.0 + r(),
        0,
        0.6 + r() * 0.4,
        0.2,
        0.55 + r() * 0.45,
        dir * (1.4 + bell() * 0.5),
        0,
        0.7,
        ...ASH,
        0,
        { flip: dir < 0, drag: 4, lift: 0.3, grow: 7, from: 6 },
      )
    if (r() < 0.7)
      smoke.add(
        ROLL,
        x,
        0,
        (r() < 0.4 ? 0.3 : -0.34) + bell() * 0.1,
        dir * 1.8,
        0,
        bell() * 0.5,
        0.45 + r() * 0.4,
        0.2,
        0.5 + r() * 0.35,
        0,
        0,
        0.5,
        ...DUSTY,
        0,
        { low: true, flip: dir < 0 },
      )
    crack(x, 0, dir > 0 ? 0 : 3.14, 0.3, 1.5, 0.7)
    if (r() < 0.5)
      flash.add(FAN, x, 0.1, 0.05, dir * 0.5, 0.87, 0, 0.06, 0.22, 0.42, 0.7, 1, 0.62, 0.3, 0.3, bell() * 0.4)
    for (let i = 0; i < 4; i++)
      stones.add(x, 0.03, bell() * 0.15, dir * (0.6 + r() * 2.0), 1.6 + r() * 2.8, bell(), 0.006 + r() * 0.016, 2)
    for (let i = 0; i < 14 * few; i++)
      sparks.add(
        x,
        0.03,
        bell() * 0.1,
        dir * (0.5 + r() * 5),
        1 + r() ** 1.5 * 7,
        bell() * 1.6,
        0.12 + r() * r() * 0.5,
        0.0014 + r() * 0.0018,
        4.5,
        0.012 + r() * 0.012,
        0.8 + r() * 0.3,
      )
    light(x, 0.55, 0.3, FIRE, 2.4, 5, 8, { key: 900 + (id % 90) })
  }
  const methods = {
    burst(e: EventMap['burst']) {
      const soft = e.look === 'lightning' && lightning.near(e.x, e.y)
      if (soft || e.ball) {
        const over = soft && soft.left < 0.1
        stop(e, -1)
        lightning.pop(e.x, e.y, soft ? soft.r : 0.25, over ? 0.45 : 1)
        if (!over) {
          spray(e.x, e.y, 30)
          warp.add(SHOCK, e.x, e.y, 0.08, 1, 0, 0, 0.12, 0.1, 0.7, 0.7)
        }
        return
      }
      if (e.look === 'lightning') {
        stop(e, -1)
        lightning.discharge(e, 0.7)
        return
      }
      const ball = stop(e, -1)
      if (ball) {
        if (met.both) fire.meet(met.x, met.y, 0.1, ball.r, ball.hot)
        else fire.fade(ball.x, ball.y, 0.1, ball.dir, ball.r)
        if (!met.other) return
      }
      if (e.look === 'wave') {
        out.floor(e.x, 0, 0, 5, 0.34, 1.4, 0.44)
        for (let i = 0; i < 3; i++)
          smoke.add(
            BURST,
            e.x + bell() * 0.12,
            0.04,
            -0.2 - i * 0.06,
            bell() * 0.8,
            1.8 + r(),
            0,
            0.5,
            0.3,
            0.75 + r() * 0.4,
            1.57 + bell() * 0.5,
            0,
            0.85,
            ...ASH,
            2.6,
            { flip: r() < 0.5, drag: 5, grow: 12, from: 1, long: 1.2, wait: i * 0.02 },
          )
        for (let i = 0; i < 12; i++)
          stones.add(e.x, 0.03, bell() * 0.3, bell() * 2.2, 1.4 + r() * 2.8, bell(), 0.006 + r() * 0.014, 2)
        light(e.x, 0.6, -0.5, FIRE, 3.5, 6, 8)
        return
      }
      const k = e.small ? 0.6 : 1,
        a = r() * 6.283,
        dx = Math.cos(a),
        dy = Math.abs(Math.sin(a))
      for (let i = 0; i < 40 * k * few; i++) {
        out.spray(dx, dy, i % 3 ? Math.abs(bell()) * 0.7 : r() * 3, r() * 6.283, W)
        const s = 2 + r() ** 1.4 * 11
        sparks.add(
          e.x,
          e.y,
          0.1,
          W[0] * s,
          W[1] * s,
          W[2] * s,
          0.06 + r() * r() * 0.26,
          0.0014 + r() * 0.0016,
          6 + r() * 2,
          0.012 + r() * 0.014,
          1,
          0.8,
          0,
          5,
        )
      }
      flash.add(FAN, e.x, e.y, 0.3, dx, dy, 0, 0.07, 0.24 * k, 0.4 * k, 1.1, 0.8, 0.9, 1, 0.5)
      light(e.x, e.y, 0.5, [0.75, 0.87, 1], 0.7 * k, 3, 18)
      warp.add(SHOCK, e.x, e.y, 0.1, dx, dy, 0, 0.1, 0.05, 0.45 * k, 0.8)
    },
    shoot({ side, look, r: radius, hot, x, y, dir = side ? -1 : 1, signature, ball }: Launch) {
      const q = sent[side]
      if (!q) return
      q.look = look
      q.hot = !!hot
      q.r = look === 'arrow' ? ARROW : radius || (hot ? SIZE * 1.3 : SIZE)
      if (ball) lightning.leave(x, dir, radius || 0.25)
      else if (look === 'lightning' && Number.isFinite(x) && Number.isFinite(y))
        lightning.discharge({ x, y, dir }, signature ? 0.68 : 0.44)
    },
    casts(side: number, shot: Pick<LiveShot, 'ball' | 'r'> | null | undefined, from = 0) {
      if (sent[side]) Object.assign(sent[side], { round: shot?.ball ? shot.r : 0, from })
    },
    arc(side: number, where: Locate, k: number, dir: number, signature: boolean) {
      if (!palm(where, 'L', left) || !palm(where, 'R', right)) return
      lightning.charge(side, left, right, k, dir, signature, signature ? 0 : sent[side]?.round, sent[side]?.from)
    },
    bolts: lightning.draw,
    craft,
    forge,
    deck,
    coals,
    haul(side: number, where: Locate) {
      const h = where('handR')
      if (!h || !palm(where, 'R', right)) return
      for (let i = 0; i < 3; i++) right[i] = (right[i] + h[i]) / 2
      forge.haul(side, right)
    },
    draw(side: number, where: Locate, k: number, dir: number) {
      if (!palm(where, 'L', left) || !palm(where, 'R', right)) return
      craft.draw(side, left, right, k, dir)
    },
    gather(side: number, where: Locate, k: number, radius: number, hot: boolean, dir: number) {
      if (!palm(where, 'L', left) || !palm(where, 'R', right)) return
      fire.charge(side, left, right, k, radius, hot, dir)
    },
    charge(side: number, a: number[], b: number[], k: number, radius?: number, hot?: boolean, dir?: number) {
      fire.charge(side, a, b, k, radius, hot, dir)
    },
    shots(list: readonly Projectile[], a = 1) {
      steel.begin()
      for (const s of shots.values()) s.seen = false
      for (const s of list) {
        if (s.look === 'lightning') {
          sent[s.side].look = s.look
          continue
        }
        let q = shots.get(s.id)
        if (!q) {
          q = {
            seen: true,
            x: s.x,
            y: s.y,
            dir: s.dir,
            look: s.look,
            spin: r() * 6,
            back: 0.3,
            way: 0.08,
            step: 0,
            side: s.side,
            went: 0,
            r: s.look === 'arrow' ? ARROW : s.r || SIZE,
            hot: !!s.hot,
            v: s.v || 6,
          }
          shots.set(s.id, q)
          if (s.look === 'arrow') {
            methods.shoot(s)
            q.x = s.prevX ?? s.x
            craft.born(s)
          } else if (s.look === 'fire') {
            methods.shoot(s)
            q.x = s.prevX ?? s.x
            fire.born(s.id, s.side, q.x, s.y, s.dir, q.r, q.hot, q.v)
          } else if (s.look !== 'wave') warp.add(PUNCH, s.x, s.y, 0.1, s.dir, 0, 0, 0.12, 0.1, 0.3, 0.8)
        }
        q.seen = true
        q.went = 0
        const x = s.look === 'fire' || s.look === 'arrow' ? lerp(s.prevX ?? s.x, s.x, a) : s.x,
          moved = Math.abs(x - q.x),
          t = moved / Math.max(s.v || 6, 1)
        if (s.look === 'fire') fire.fly(s.id, x, s.y, moved, q.v)
        else if (s.look === 'arrow') craft.fly(s.id, x, s.y, moved, q.v)
        else if (s.look === 'wave') {
          q.step += moved
          while (q.step > 0.17) {
            q.step -= 0.17
            wave(x - s.dir * q.step, s.dir, s.id)
          }
        } else {
          const back = t * 52
          q.spin += back
          if (moved > 0.001) {
            q.back = back * 0.6
            q.way = moved * 0.6
          }
          for (let i = -1; i < 2; i++) {
            const y = s.y + i * 0.085,
              z = 0.12 + i * 0.05,
              a = q.spin + i * 1.9,
              bx = x - s.dir * Math.abs(i) * 0.1
            steel.fly(
              bx,
              y,
              z,
              s.dir * q.way,
              0,
              0,
              -s.dir * a,
              -s.dir * q.back,
              0.5 + i * 0.35,
              i ? 1.9 : 2.5,
              i ? 0.5 : 0.62,
            )
            if (moved > 0.001) {
              trails.add(
                2000 + (s.id % 50) * 4 + i,
                bx,
                y,
                z,
                i ? 1.0 : 1.6,
                i ? 0.02 : 0.034,
                0.13,
                0.82,
                1.7,
                1.02,
                0.52,
              )
              if (r() < 0.45)
                sparks.add(
                  bx,
                  y,
                  z,
                  -s.dir * (1 + r() * 2.5),
                  bell() * 0.9,
                  bell() * 0.6,
                  0.18 + r() * 0.3,
                  0.0026,
                  3.2,
                  0.03,
                  0.9,
                )
            }
            if (Math.cos(a) > 0.93 && moved > 0.001)
              flash.add(GLINT, bx, y, z + 0.05, 1, 0, 0, 0.05, 0.11, 0.18, 1.3, 0.85, 0.93, 1, 0.3, a)
          }
          light(x, s.y, 0.42, HOT, 0.62, 3.2, 14, { key: 900 + (s.id % 50) })
          if (moved > 0.001 && r() < 0.5) warp.add(PUNCH, x - s.dir * 0.1, s.y, 0.1, s.dir, 0, 0, 0.1, 0.16, 0.22, 0.7)
        }
        q.x = x
        q.y = s.y
      }
      steel.thrown = steel.n
      for (const [id, s] of shots)
        if (!s.seen) {
          shots.delete(id)
          if (s.look === 'fire') fire.gone(id, s.went, s.v)
          else if (s.look === 'arrow') craft.gone(id)
          else if (s.look !== 'wave') spill(s)
        }
    },
  }
  return { methods, stop, burning, sized }
}
