import type { Fighter } from '../sim/fighter.ts'
import type { Move } from '../sim/types.ts'
import { chance, type Chance } from '../math.ts'

const ODDS = [0, 0.03, 0.06, 0.09, 0.12, 0.15],
  REST = [0, 600, 480, 420, 380, 340],
  GLIMPSE = 3

export const readable = (d: Move | null | undefined): boolean => {
  const h = d?.hits[0]
  return !!d && !!h && !d.super && !d.grab && !d.gone && !h.cinema && !h.haul && h.level !== 'floor'
}

export class Hunch {
  private readonly r: Chance
  private readonly step: number
  private judged = -1
  private until = 0
  constructor(seed: number, step: number) {
    this.r = chance(seed + 131)
    this.step = step
  }
  used(now: number): void {
    this.until = now + REST[this.step]
  }
  get odds(): number {
    return ODDS[this.step]
  }
  feels(me: Fighter, foe: Fighter, now: number, met: Record<string, number>, far: (id: string) => number): boolean {
    const d = foe.state === 'attack' ? foe.def : null
    if (!d || !me.d.moves.bS?.reads || foe.count === this.judged || foe.f < GLIMPSE) return false
    this.judged = foe.count
    if (now < this.until || !me.free || !readable(d)) return false
    const key = d.id.replace('+', ''),
      known = me.learned.includes(key),
      left = d.hits[0].from - foe.f
    if (left < (known ? 2 : 5) || left > 24 || Math.abs(foe.x - me.x) > Math.min(2.2, far(d.id) + 0.1)) return false
    const seen = Math.min(4, met[d.id] ?? 0)
    if (this.r() >= this.odds * (1 + seen * 0.35) + (known ? 0.15 : 0)) return false
    this.used(now)
    return true
  }
}
