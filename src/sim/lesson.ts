import type { Fighter } from './fighter.ts'
import type { Move } from './types.ts'
import { clamp } from './scalar.ts'
import { DT, EDGE } from './limits.ts'

const REACH = 2.6,
  BEHIND = -0.5,
  KEEP = 0.95,
  MOST = 6

export const teaches = (d: Move | null | undefined): boolean => !!d?.super && (!!d.then || !!d.follows)

export function arrived(d: Move, ahead: number, high: number): boolean {
  if (!d.near) return false
  return ahead < d.near && (teaches(d) ? ahead >= BEHIND : high < 1 && ahead > 0)
}

export function setDown(f: Fighter, o: Fighter): void {
  o.y = o.vy = o.top = 0
  o.juggle = o.bounceV = 0
  o.bounced = false
  o.face = -f.face
  const want = f.x + f.face * KEEP
  if ((o.x - want) * f.face < 0) {
    o.x = clamp(want, -EDGE, EDGE)
    f.x = o.x - f.face * KEEP
  }
}

export function draws(f: Fighter, o: Fighter): boolean {
  const d = f.def
  if (!d || !teaches(d) || f.landed || o.state !== 'float' || o.dead) return false
  const ahead = (o.x - f.x) * f.face
  return f.f <= d.hits[0].from && ahead <= REACH && ahead >= BEHIND
}

export function drawDown(f: Fighter, o: Fighter): void {
  const d = f.def
  if (!d || !draws(f, o)) return
  const left = d.hits[0].from - f.f
  const pull = o.d.gravity * (0.92 + Math.min(0.6, o.juggle * 0.06)),
    time = Math.max(2, left) * DT
  o.vy = clamp((0.15 - o.y) / time, -MOST, MOST) + pull * DT
  o.vx = clamp(((f.x + f.face * KEEP - o.x) / time) * 0.5, -MOST, MOST)
}
