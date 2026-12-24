// How fast time runs. A counter, a super and a knock-out bend it, then it runs back to normal by itself. last: the blow before a finisher, shorter, the choice waits
//   k: 1 = normal. hold: true seconds it stays slow. back: seconds until it is normal again
const BENDS = { counter: { k: .34, hold: .10, back: .28 }, super: { k: .55, hold: .05, back: .35 }, ko: { k: .13, hold: .85, back: .75 }, last: { k: .15, hold: .5, back: .45 }, finish: { k: .3, hold: .5, back: .6 } }

export function createPace() {
  let from = 1, k = 1, hold = 0, back = 1, t = 0
  return {
    get k() { return k },
    bend(why) { const b = typeof why === 'object' ? why : BENDS[why]; if (!b || (k < b.k && hold > b.hold)) return; from = k = b.k; hold = b.hold; back = b.back; t = 0 },
    // real: true seconds since the last picture
    update(real) {
      if (hold > 0) { hold -= real; return k }
      if (k < 1) { t += real; const u = Math.min(1, t / back); k = from + (1 - from) * u * u * (3 - 2 * u) }
      return k
    },
    reset() { from = k = 1; hold = t = 0 },
  }
}
