// @ts-nocheck
const BENDS = {
  counter: { k: 0.3, hold: 0.16, back: 0.24 },
  super: { k: 0.55, hold: 0.05, back: 0.35 },
  ko: { k: 0.13, hold: 0.85, back: 0.75 },
  last: { k: 0.15, hold: 0.5, back: 0.45 },
  finish: { k: 0.3, hold: 0.5, back: 0.6 },
}

export function createPace() {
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
      const b = typeof why === 'object' ? why : BENDS[why]
      if (!b || (k < b.k && hold > b.hold)) return
      from = k = b.k
      hold = b.hold
      back = b.back
      t = 0
    },
    update(real) {
      if (hold > 0) {
        hold -= real
        return k
      }
      if (k < 1) {
        t += real
        const u = Math.min(1, t / back)
        k = from + (1 - from) * u * u * (3 - 2 * u)
      }
      return k
    },
    reset() {
      from = k = 1
      hold = t = 0
    },
  }
}
