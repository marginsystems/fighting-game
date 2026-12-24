// The working foundry: beds that never stop, the machines one sees, and now and then something far away, left or right. Nothing in it follows a beat.
//          seconds between two of them (least, most), level, how far it wanders to the sides
const FAR = { hammer: [9, 17, -8, .5], clang: [5, 13, -7, .8], steam: [8, 19, -5, .8], hoist: [16, 34, -6, .7], groan: [18, 40, -6, .6], pour: [24, 50, -5, .4], thunder: [38, 80, -2, .3] }
// the beds lie where the stage has their machines: the gear train on the left, the furnace on the right, the rain everywhere
const BEDS = { works: -.32, furnace: .34, rain: 0 }

export function createPlace(M) {
  const next = {}, beds = {}, ram = { y: 1, top: 0, up: true, at: -9 }; let on = false
  return {
    beds,
    start(t) { if (on) return; on = true; for (const [name, pan] of Object.entries(BEDS)) beds[name] = M.play(name, { at: t, group: 'place', loop: true, rise: 1.6, from: M.r() * 8, pan }); for (const [name, [a, b]] of Object.entries(FAR)) next[name] = t + 1.5 + M.r() * (a + b) / 2 },
    // plan everything that begins before `until`
    run(until) { if (!on) return; for (const [name, [a, b, db, side]] of Object.entries(FAR)) while (next[name] < until) { M.play(name, { at: next[name], group: 'place', db: db + (M.r() - .5) * 4, rate: .92 + M.r() * .16, pan: (M.r() * 2 - 1) * side }); next[name] += a + (b - a) * M.r() } },
    // the steam hammer of the stage: steam lifts it, it hangs, it falls. The blow is heard in the picture in which the ram lands. centre: where the camera looks, in metres. mine: a scene uses it and has its own sound
    machines(stage, t, centre = 0, mine = false) {
      const y = stage?.props?.hammer?.height; if (!(y >= 0)) return; next.hammer = Infinity          // from now on the one in the picture is the one that is heard
      const x = stage.layout?.hammer?.at?.[0] ?? 3, side = Math.max(-1, Math.min(1, (x - centre * .5) / 5)) * .75; ram.top = Math.max(ram.top, y)
      if (y < .02 && ram.y >= .02 && ram.top > .3) { if (!mine) M.play('hammer', { at: t, group: 'place', db: -8.5 + (ram.top - .85) * 14, rate: .97 + M.r() * .06, pan: side }); Object.assign(ram, { top: 0, up: false, at: t }) }
      else if (!ram.up && y > .03 && t - ram.at > .7) { ram.up = true; if (!mine) M.play('steam', { at: t, group: 'place', db: -9, rate: 1.1 + M.r() * .1, pan: side }) }
      ram.y = y
    },
    // the finisher that stops the rain in the air
    rain(v, t, time = .5) { M.level(beds.rain, v, t, time) },
    level(name, v, t, time) { M.level(beds[name], v, t, time) },
  }
}
