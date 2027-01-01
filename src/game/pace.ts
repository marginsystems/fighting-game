import { ease, lerp } from '../math.ts'

interface Bend {
  k: number
  hold: number
  back: number
}

interface Pace {
  readonly k: number
  bend(why: string | Bend): void
  update(real: number): number
  reset(): void
}

const BENDS: Partial<Record<string, Bend>> = {
  counter: { k: 0.3, hold: 0.16, back: 0.24 },
  read: { k: 0.3, hold: 0.2, back: 0.28 },
  known: { k: 0.24, hold: 0.3, back: 0.32 },
  super: { k: 0.55, hold: 0.05, back: 0.35 },
  ko: { k: 0.13, hold: 0.85, back: 0.75 },
  last: { k: 0.15, hold: 0.5, back: 0.45 },
  finish: { k: 0.3, hold: 0.5, back: 0.6 },
}

export function createPace(): Pace {
  let from = 1,
    k = 1,
    hold = 0,
    back = 1,
    t = 0
  return {
    get k() {
      return k
    },
    bend(why) {
      const b = typeof why === 'object' ? why : Object.hasOwn(BENDS, why) ? BENDS[why] : undefined
      if (!b || (k < b.k && hold > b.hold)) return
      from = k = b.k
      hold = b.hold
      back = b.back
      t = 0
    },
    update(real: number) {
      if (hold > 0) {
        hold -= real
        return k
      }
      if (k < 1) {
        t += real
        const u = Math.min(1, t / back)
        k = lerp(from, 1, ease(u))
      }
      return k
    },
    reset() {
      from = k = 1
      hold = t = 0
    },
  }
}
