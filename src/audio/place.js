// The working foundry: beds that never stop, and now and then something far away, left or right. Nothing in it follows a beat.
//          seconds between two of them (least, most), level, how far it wanders to the sides
const FAR = { hammer: [9, 17, -8, .5], clang: [5, 13, -7, .8], steam: [8, 19, -5, .8], hoist: [16, 34, -6, .7], groan: [18, 40, -6, .6], pour: [24, 50, -5, .4], thunder: [38, 80, -2, .3] }

export function createPlace(M) {
  const next = {}, beds = {}; let on = false
  return {
    beds,
    start(t) { if (on) return; on = true; for (const [name, db] of [['furnace', 0], ['rain', 0], ['works', 0]]) beds[name] = M.play(name, { at: t, group: 'place', loop: true, db, rise: 1.6, from: M.r() * 8 }); for (const [name, [a, b]] of Object.entries(FAR)) next[name] = t + 1.5 + M.r() * (a + b) / 2 },
    // plan everything that begins before `until`
    run(until) { if (!on) return; for (const [name, [a, b, db, side]] of Object.entries(FAR)) while (next[name] < until) { M.play(name, { at: next[name], group: 'place', db: db + (M.r() - .5) * 4, rate: .92 + M.r() * .16, pan: (M.r() * 2 - 1) * side }); next[name] += a + (b - a) * M.r() } },
    // the finisher that stops the rain in the air
    rain(v, t, time = .5) { M.level(beds.rain, v, t, time) },
    level(name, v, t, time) { M.level(beds[name], v, t, time) },
  }
}
