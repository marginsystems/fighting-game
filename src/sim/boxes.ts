import type { Fighter } from './fighter.ts'
import type { Match } from './match.ts'
import type { Box, Impact, Hit } from './types.ts'
import { clamp } from './scalar.ts'
import { NEAR, CRANE, JUGGLE } from './limits.ts'
import { away } from './fighter.ts'

export function isInvulnerable(f: Fighter): boolean {
  const span = f.def?.invulnerable
  return !!span && f.f >= span[0] && f.f <= span[1]
}

export const isUnstoppable = (f: Fighter): boolean => !!f.def?.super || isInvulnerable(f)

export function liftOf(f: Fighter): [from: number, to: number, height: number] | undefined {
  return f.state === 'attack' && f.y <= 0 ? f.def!.loose?.find(([a, b]) => f.f >= a && f.f <= b) : undefined
}

function duckOf(f: Fighter): [from: number, to: number, height: number] | undefined {
  return f.state === 'attack' && f.y <= 0 ? f.def!.duck?.find(([a, b]) => f.f >= a && f.f <= b) : undefined
}

export function passesUnder(h: Pick<Partial<Impact>, 'level'>, o: Fighter): boolean {
  return h.level === 'low' && (liftOf(o)?.[2] ?? 0) > 0
}

export function hurtBox(match: Match, f: Fighter, shot?: boolean): Box | null {
  const w = match.meets ? f.d.front! + NEAR : f.d.wide * 1.15,
    t = f.d.tall,
    fly = match.meets ? w * 1.3 : f.d.wide * 1.5
  if (
    f.state === 'down' ||
    f.state === 'rise' ||
    f.state === 'held' ||
    f.state === 'cinema' ||
    f.dead ||
    away(f) ||
    (f.beaten && match.phase !== 'daze')
  )
    return null
  if (f.state === 'float' || f.state === 'wall')
    return f.juggle >= JUGGLE ? null : [f.x - fly, f.y + 0.05, f.x + fly, f.y + t * 0.82]
  if (f.y > 0) return [f.x - w, f.y + t * (shot && !f.move ? 0.42 : 0.2), f.x + w, f.y + t]
  const low =
    f.state === 'crouch' ||
    (f.def?.low && !(f.def.leap && f.f > f.def.hits[0].from)) ||
    ((f.state === 'guard' || f.state === 'hit') && f.crouched)
  return [f.x - w, liftOf(f)?.[2] ?? 0, f.x + w, duckOf(f)?.[2] ?? (low ? f.d.low : t)]
}

export function blowBox(f: Fighter, h: Hit): Box {
  const x0 = f.x + f.face * h.box[0],
    x1 = f.x + f.face * h.box[2]
  return [Math.min(x0, x1), f.y + h.box[1], Math.max(x0, x1), f.y + h.box[3]]
}

export function findHit(match: Match, f: Fighter, o: Fighter): { h: Hit; x: number; y: number } | null {
  if (f.state !== 'attack' || f.stall > 0) return null
  const d = f.def!
  while (d.hits[f.hitDone] && f.f > d.hits[f.hitDone].to) f.hitDone++
  const h = d.hits[f.hitDone]
  if (!h || f.f < h.from) return null
  const b = hurtBox(match, o)
  if (!b) return null
  const a = blowBox(f, h)
  if (a[2] < b[0] || a[0] > b[2] || a[3] < b[1] || a[1] > b[3]) return null
  if ((h.level === 'high' && b[3] < f.y + h.box[1] + 0.05) || passesUnder(h, o)) return null
  const tip = f.x + f.face * (h.box[2] - 0.12),
    front = o.x - f.face * o.d.wide * 0.75,
    x = f.face > 0 ? clamp(tip, front, Math.max(front, o.x)) : clamp(tip, Math.min(front, o.x), front)
  return {
    h,
    x,
    y: h.meet
      ? clamp(f.y + h.meet, b[1] + 0.05, b[3] - 0.1)
      : clamp((Math.max(a[1], b[1]) + Math.min(a[3], b[3])) / 2, b[1], b[3]),
  }
}

interface CombatBoxes {
  hurt: Box | null
  hits: Box[]
  grab: Box | null
  shots: Box[]
}
export function allBoxes(match: Match, side: number): CombatBoxes {
  const f = match.f[side],
    d = f.def,
    hits: Box[] = []
  if (d) for (const h of d.hits) if (f.f >= h.from && f.f <= h.to) hits.push(blowBox(f, h))
  return {
    hurt: hurtBox(match, f),
    hits,
    grab:
      d?.grab && f.f >= d.at![0] && f.f <= d.at![1]
        ? [
            Math.min(f.x, f.x + f.face * (d.reach || f.d.throwReach)),
            0.6,
            Math.max(f.x, f.x + f.face * (d.reach || f.d.throwReach)),
            1.5,
          ]
        : null,
    shots: [
      ...match.shots.filter((s) => s.side === side).map((s): Box => [s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r]),
      ...match.drops
        .filter((s) => s.side === side && s.k >= 0)
        .map((s): Box => [s.x - s.wide, s.y, s.x + s.wide, s.y + CRANE.tall]),
      ...match.coals.filter((s) => s?.side === side && s.t >= s.lit).map((s): Box => [s!.x0, 0, s!.x1, 0.12]),
    ],
  }
}
