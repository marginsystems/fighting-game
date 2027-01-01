import type { Fighter } from '../../sim/fighter.ts'
import type { TakeState } from './choose.ts'
import { clamp, lerp } from '../../math.ts'
import { teaches } from '../../sim/lesson.ts'

const THROUGH = 2.5,
  OVER = 20,
  BOW = 0.1

export function caught(f: Fighter, foe?: Fighter): boolean {
  const d = foe && foe !== f && foe.state === 'attack' ? foe.def : null
  return f.stall > 0 && f.turned && !!d?.follows && !d.super
}

export function carryOn(h: TakeState, f: Fighter, held: number, shown: number, df: number): number {
  const room = Math.max(0, Math.min(THROUGH, (f.def?.total ?? 0) - 2 - held))
  h.overrun = clamp((h.overrun ?? 0) + df / OVER)
  h.carried = Math.max(shown, lerp(held, held + room, 1 - (1 - h.overrun) ** 2))
  return h.carried
}

export function chained(f: Fighter, foe?: Fighter): boolean {
  const d = foe && foe !== f && foe.state === 'attack' ? foe.def : null
  return teaches(d)
}

export const bowOf = (f: Fighter, deep: number): number => (f.def?.super && f.def.follows ? Math.min(deep, BOW) : deep)

const WHOLE: Record<string, string[]> = {
  Hand: ['Arm', 'ForeArm', 'Hand'],
  ForeArm: ['Arm', 'ForeArm', 'Hand'],
  Foot: ['UpLeg', 'Leg', 'Foot'],
  Leg: ['UpLeg', 'Leg', 'Foot'],
}
export function slipped(strikes: string[]): string[] {
  const all = new Set<string>()
  for (const s of strikes) {
    const [, side, part] = /^(Left|Right)(\w+)$/.exec(s) ?? []
    for (const p of WHOLE[part] ?? []) all.add(side + p)
  }
  return [...all]
}
