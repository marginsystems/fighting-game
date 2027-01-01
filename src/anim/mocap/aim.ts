import type { Fighter } from '../../sim/fighter.ts'
import type { Animator } from '../animator.ts'
import type { Player } from './player.ts'
import type { RecordedClip } from './types.ts'
import type { Vec3, Quat } from '../../math.ts'
import type { Apart } from './apart.ts'
import type { Match } from '../../sim/match.ts'
import { BACK, Balls, gap, nearest, press, room, split } from './apart.ts'
import { clamp, qmul, rot, RAD } from '../../math.ts'
import { hurtBox, blowBox } from '../../sim/boxes.ts'
import { bowOf, caught, lastBlow } from './carry.ts'
import { arrived } from '../../sim/lesson.ts'
import { EDGE, DT } from '../../sim/limits.ts'

export interface MeetTarget {
  x: number
  n: number
  guarded: boolean
}
interface ContactBody {
  balls: Balls
  face: number
  clip?: string
  through?(f: Fighter, o: Fighter): boolean
  raise?(g: Balls, other: Balls, f: Fighter): void
}
interface RecordedBody extends ContactBody {
  anim: Player
  strikes?: never
  ghost?: never
  body?: { meet?: never; where(bone: string): number[] }
}
interface CustomBody extends ContactBody {
  anim: Pick<Animator, 'clips'> & { stoop?: Player['stoop'] }
  strikes(f: Fighter): string[]
  ghost(f: Fighter): Balls
  body?: { meet(f: Fighter, other: Balls, dir: number, target: MeetTarget): number }
}
type AimBody = RecordedBody | CustomBody
type Position = [x: number, y: number, time: number]

const LEAD = 12,
  FAR = 0.9,
  FAST = 0.085,
  HIGH = 0.35,
  SOFT = 0.05

export const limbs = (c: Pick<RecordedClip, 'each' | 'strikes'> | undefined, n: number): string[] =>
  c?.each?.[n] || c?.strikes || []
export const blows = (h: AimBody, f: Fighter, n: number): string[] =>
  h.strikes ? h.strikes(f) : h.clip && h.clip === f.move ? limbs(h.anim.clips[h.clip], n) : []
const behind = (h: ContactBody, f: Fighter, o: Fighter, balls: Balls): number =>
  h.through?.(f, o) || caught(o, f) || lastBlow(o, f) ? balls.core : balls.list.length

const ROOM = 0.22,
  STEP = 0.045,
  FLESH = 0.04
function make(apart: Apart, i: number, face: number, deep: number, n: number, df: number, places: number[]) {
  if (deep <= 0) return
  const go = Math.min(Math.min(deep, ROOM) * Math.min(1, df / n), STEP * df),
    dir = i ? -face : face,
    give = split(i ? [0.35, 0.65] : [0.65, 0.35], places, dir, EDGE + 0.1)
  apart.ahead.fill(true)
  apart.off[0] -= dir * go * give[0]
  apart.off[1] += dir * go * give[1]
}

export class Aim {
  declare cast: AimBody[]
  declare known: Map<AimBody, Map<string, Balls>>
  declare at: (Vec3 | null)[]
  constructor(cast: AimBody[]) {
    this.cast = cast
    this.known = new Map(cast.map((h) => [h, new Map<string, Balls>()]))
    this.clear()
  }
  clear(): void {
    this.at = [null, null]
  }

  ghost(i: number, id: string, t: number): Balls {
    const key = id + ':' + t,
      actor = this.cast[i],
      known = this.known.get(actor)
    if (!known || actor.ghost) throw new Error('Missing recorded fighter')
    const cached = known.get(key)
    if (cached) return cached
    const M = actor.anim,
      c = M.clips[id],
      q = new Float32Array(M.n * 4),
      hip: Vec3 = [0, 0, 0],
      P: Vec3[] = [],
      R: Quat[] = []
    M.read(c, M.picture(c, t), q, hip)
    hip[2] += M.lane || 0
    if (c.how === 'air') hip[1] = M.tall * 0.985 + (c.lift || 0) + (c.rise ? c.rise(clamp(t, 0, c.end)) : 0)
    for (let b = 0; b < M.n; b++) {
      const up = M.bones[b].up,
        k = b * 4,
        l: Quat = [q[k], q[k + 1], q[k + 2], q[k + 3]],
        h = (-(c.tilt || 0) * RAD) / 2
      if (up < 0) {
        P[b] = hip
        R[b] = h ? qmul([0, 0, Math.sin(h), Math.cos(h)], l) : l
      } else {
        R[b] = qmul(R[up], l)
        const v = rot(R[up], M.t[b])
        P[b] = [P[up][0] + v[0], P[up][1] + v[1], P[up][2] + v[2]]
      }
    }
    const g = new Balls({ index: M.index, P })
    known.set(key, g)
    return g
  }

  path(f: Fighter, o?: Fighter): Position[] {
    const d = f.state === 'attack' ? f.def : null,
      first = d?.hits[0],
      out: Position[] = []
    let { x, y, vx, vy, carry = 0 } = f,
      was = f.seen ?? 0,
      t = f.f
    for (let k = 0; k < LEAD; k++) {
      if (d) {
        const old = was,
          at = (e: number) => old < e && t >= e
        was = t
        if (!d.air && !d.rise) vx = 0
        vx += carry
        carry *= 0.86
        if (d.step && first && t >= 2 && t <= first.from) vx += (f.face * d.step * 60) / (first.from - 1)
        const ahead = o ? (o.x - x) * f.face : 0,
          there = !!o && arrived(d, ahead, o.y)
        if (!there) for (const [a, b, v] of d.drive || []) if (t >= a && t <= b) vx = f.face * v
        if (d.rise && at(d.rise[0])) {
          vy = d.rise[1]
          vx = f.face * d.rise[2]
          y = Math.max(y, 0.01)
        }
        if (d.dive) {
          if (at(d.dive[0])) {
            vx = f.face * d.dive[1]
            vy = d.dive[2]
          } else if (t < d.dive[0]) {
            vx *= 0.8
            vy = Math.max(vy, 0) * 0.8
          }
        }
      }
      if (y > 0 || vy > 0) {
        if (!(d?.dive && t >= d.dive[0]))
          vy -= f.d.gravity * DT * (f.state === 'float' ? 0.92 + Math.min(0.6, f.juggle * 0.06) : 1)
        y += vy * DT
        if (y <= 0) y = vy = vx = 0
      }
      x = clamp(x + vx * DT, -EDGE, EDGE)
      out.push([x, y, t])
      t++
    }
    return out
  }

  update(m: Match, apart: Apart, df: number): void {
    apart.going.fill(false)
    apart.ahead.fill(false)
    for (let i = 0; i < 2; i++) {
      const f = m.f[i],
        o = m.f[1 - i],
        h = this.cast[i],
        e = this.cast[1 - i],
        move = f.state === 'attack' ? f.def : null,
        b = move?.hits[f.hitDone]
      this.at[i] = null
      if (
        (!h.strikes && h.clip !== f.move) ||
        f.state !== 'attack' ||
        (f.hitDone && f.f > (move?.hits[f.hitDone - 1]?.to ?? 0) + 5)
      )
        h.anim.stoop?.(0)
      if (
        !move ||
        !b ||
        move.quakeAt ||
        b.from - f.f > LEAD ||
        !blows(h, f, f.hitDone).length ||
        (o.x - f.x) * f.face <= 0
      )
        continue
      const mine = this.path(f, f.kit === 'grok' ? o : undefined),
        his = this.path(o),
        was = [f.x, f.y, o.x, o.y]
      let n = 0,
        blow = f.hitDone
      try {
        for (let k = 0; k < LEAD && !n; k++) {
          const t = mine[k][2],
            b = move.hits.find((h, j) => j >= f.hitDone && t <= h.to)
          if (!b) break
          blow = move.hits.indexOf(b)
          if (t < b.from) continue
          ;[f.x, f.y] = mine[k]
          ;[o.x, o.y] = his[k]
          const box = hurtBox(m, o),
            a = blowBox(f, b)
          if (
            box &&
            a[2] >= box[0] &&
            a[0] <= box[2] &&
            a[3] >= box[1] &&
            a[1] <= box[3] &&
            !(b.level === 'high' && box[3] < f.y + b.box[1] + 0.05)
          )
            n = k + 1
        }
      } finally {
        ;[f.x, f.y, o.x, o.y] = was
      }
      if (!n) {
        if (!f.hitDone) h.anim.stoop?.(0)
        continue
      }
      const strikes = blows(h, f, blow),
        parts = behind(h, f, o, e.balls),
        [ax, ay, t] = mine[n - 1],
        [bx, by] = his[n - 1],
        side = (k: number) => apart.off[k] + apart.reach[k],
        up = (g: Balls, y: number) => {
          if (y) for (let k = 1; k < g.xyz.length; k += 4) g.xyz[k] += y
        }
      const ghost = h.ghost ? h.ghost(f) : h.clip && this.ghost(i, h.clip, t)
      if (!ghost) continue
      const g = ghost.put(ax + side(i), h.face)
      up(g, apart.high(i, ay))
      e.balls.put(bx + side(1 - i), e.face)
      up(e.balls, apart.high(1 - i, by) - apart.high(1 - i, o.y))
      h.raise?.(g, e.balls, f)
      let { gap: left, at } = gap(g, e.balls, f.face, strikes, 0.75, parts)
      const flies = by > 0.02,
        jumps = ay > 0.02
      if (flies || (jumps && !(left < FAR))) {
        const way = nearest(g, e.balls, f.face, strikes)
        if (!way || Math.abs(way[0]) > FAR) continue
        const k = Math.min(1, df / n),
          shift = (s: number, v: number) => {
            const l = clamp(clamp(v, -HIGH - apart.lift[s], HIGH - apart.lift[s]) * k, -SOFT * df, SOFT * df)
            apart.lift[s] += l
            apart.going[s] = true
            return l
          }
        h.anim.stoop?.(0)
        if (flies) shift(1 - i, way[1] * (jumps ? -0.75 : -1))
        if (jumps) shift(i, way[1] * (flies ? 0.25 : 1))
        this.at[i] = way[2]
        apart.going[i] = true
        apart.reach[i] +=
          clamp(Math.min(way[0], Math.max(0, room(g, e.balls, f.face, strikes))) * k, -FAST * df, FAST * df) * f.face
        continue
      }
      if (!(left < FAR)) {
        if (!h.anim.stoop) continue
        const A = g.xyz,
          B = e.balls.xyz
        let tip = -1,
          top = 0
        for (let k = 0; k < A.length; k += 4)
          if (strikes.includes(g.list[k / 4][4]) && (tip < 0 || (A[k] - A[tip]) * f.face > 0)) tip = k
        for (let k = 0; k < B.length; k += 4) top = Math.max(top, B[k + 1] + B[k + 3])
        if (A[tip + 1] < 0.5) continue
        const deep = bowOf(f, clamp(A[tip + 1] - top + 0.13, 0, 0.38))
        h.anim.stoop(deep, strikes, n)
        for (let k = 0; k < A.length; k += 4) if (strikes.includes(g.list[k / 4][4])) A[k + 1] -= deep
        const again = gap(g, e.balls, f.face, strikes, 0.3, parts)
        left = again.gap
        at = again.at
        if (!(left < FAR)) continue
      }
      if (left < -0.01) {
        const push = (g: Balls, v: number) => {
            for (let k = 0; k < g.xyz.length; k += 4) g.xyz[k] += v
          },
          give = split(
            o.state === 'attack' ? [0.5, 0.5] : i ? [0.65, 0.35] : [0.35, 0.65],
            [0, 1].map((k) => (k === i ? ax : bx) + side(k)),
            i ? -f.face : f.face,
            EDGE + 0.1,
          )
        let deep = 0
        for (let k = 0; k < 12; k++) {
          const most = press(g, e.balls, f.face)
          if (most < 0.01) break
          deep += most
          push(g, -f.face * most * give[i])
          push(e.balls, f.face * most * give[1 - i])
        }
        at = gap(g, e.balls, f.face, strikes, 0.75, parts).at || at
        if (!h.raise && move.hits.length === 1)
          make(
            apart,
            i,
            f.face,
            Math.min(deep, -left - FLESH),
            n,
            df,
            [0, 1].map((k) => (k === i ? ax : bx) + side(k)),
          )
      }
      this.at[i] = at
      apart.going[i] = true
      const gone = apart.reach[i] * f.face,
        all = Math.min(left, Math.max(0, room(g, e.balls, f.face, strikes, parts)))
      const close = h.body?.meet?.(f, e.balls, f.face, {
        x: ax + side(i) + f.face * (all > 0.004 ? all : left < -0.01 && gone > 0 ? -Math.min(-left, gone) : 0),
        n,
        guarded: !h.through?.(f, o),
      })
      if (close !== undefined && close > 0)
        make(
          apart,
          i,
          f.face,
          close,
          n,
          df,
          [0, 1].map((k) => (k === i ? ax : bx) + side(k)),
        )
      if (all > 0.004) apart.reach[i] += Math.min(all * Math.min(1, df / n), FAST * df) * f.face
      else if (left < -0.01 && gone > 0) apart.reach[i] -= Math.min(-left, gone, BACK * df) * f.face
    }
  }
}
