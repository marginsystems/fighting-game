import type { Fighter } from '../../sim/fighter.ts'
import type { TakeState } from './choose.ts'
import { clamp, lerp, smooth } from '../../math.ts'
import { draws, teaches } from '../../sim/lesson.ts'

const THROUGH = 2.5,
  OVER = 20,
  BOW = 0.1,
  REEL = 0.45

export const LEAVING = 8,
  RISING = 9

export function drawn(h: TakeState, f: Fighter, foe: Fighter | undefined, freeze: number): boolean {
  if (!foe || foe === f || foe.state !== 'attack' || f.state !== 'float') return false
  if (h.drawn !== f.count && freeze <= 0 && draws(foe, f) && (foe.def?.hits[0].from ?? 0) - foe.f <= RISING)
    h.drawn = f.count
  return h.drawn === f.count && teaches(foe.def)
}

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

export function lastBlow(f: Fighter, foe?: Fighter): boolean {
  const d = foe && foe !== f && foe.state === 'attack' ? foe.def : null
  return teaches(d) && !d?.then
}

export function reels(h: TakeState, f: Fighter, foe: Fighter | undefined, t: number, freeze: number): boolean {
  if (f.state !== 'float' || !lastBlow(f, foe) || foe?.landed !== 'hit') return false
  if (freeze > 0 && t < 2 && h.left !== f.count) h.reeled = f.count
  if (h.reeled === f.count && freeze <= 0) h.left = f.count
  return h.reeled === f.count && h.left !== f.count
}

export const reelOf = (give: number): number => REEL * smooth(0, 2.7, give)

export function drawnTo(foe: Fighter | undefined, y: number): number {
  const left = (foe?.def?.hits[0].from ?? 0) - (foe?.f ?? 0)
  return y * clamp(left / RISING) * 0.6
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

export const ARMS: string[] = ['Left', 'Right'].flatMap((side) => WHOLE.Hand.map((p) => side + p))
