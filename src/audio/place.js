// Where the fight is: beds that never stop, the machines one sees, and now and then something far away, left or right. Nothing in it follows a beat.
import { activeStage } from '../stage/choice.js'

//          seconds between two of them (least, most), level, how far it wanders to the sides
const FOUNDRY = { hammer: [9, 17, -8, .5], clang: [5, 13, -7, .8], steam: [8, 19, -5, .8], hoist: [16, 34, -6, .7], groan: [18, 40, -6, .6], pour: [24, 50, -5, .4], thunder: [38, 80, -2, .3] }
// the beds lie where the stage has their machines: the gear train on the left, the furnace on the right, the rain everywhere
const HALL = { works: -.32, furnace: .34, rain: 0 }
// Night Market shares the crowd, rain and wet footsteps with the hall.
// Leave space for the front row and the fight between distant rolls.
const STORM = { thunder: [24, 58, -4, .64] }, STREET = { rain: 0 }
// the Shrine: the spring falls left of the middle and turns the wheel next to it, the birds sit on the lanterns and in the trees
const FOREST = { bird: [7, 17, -3, .85], leaves: [9, 22, -2, .7] }, SPRING = { falls: -.14, mill: -.04, forest: 0 }
export const outdoors = (M) => !!M.has?.('falls')         // only the list of the Shrine has it, see bank.js

export function createPlace(M) {
  const wild = outdoors(M), market = !wild && activeStage() === 'night-market'
  const rail = !wild && activeStage() === 'crossing'
  let joint = 0
  // A 12 m rail and 2.4 m axle spacing at the freight car's 24 m/s.
  // Advance by absolute audio time to keep the spacing in offline replays.
  function wheels(until) {
    while (joint < until) {
      M.play('latch', { at: joint, rate: .74, last: .14, db: -17, low: 1900, pan: -.15, group: 'place' })
      M.play('latch', { at: joint + .1, rate: .67, last: .13, db: -20, low: 1400, pan: .09, group: 'place' })
      joint += .5
    }
  }
  const FAR = rail ? {} : wild ? FOREST : market ? STORM : FOUNDRY, BEDS = rail ? {} : wild ? SPRING : market ? STREET : HALL
  const next = {}, beds = {}, ram = { y: 1, top: 0, up: true, at: -9 }; let on = false, still = 0, song = null
  return {
    beds,
    start(t) { if (on) return; on = true
      if (rail) {
        joint = t + .15
        beds.works = M.play('works', { at: t, group: 'place', loop: true, rise: 1, rate: .72, low: 690, db: -3 })
        beds.wind = M.play('rain', { at: t, group: 'place', loop: true, rise: 1, rate: .55, low: 1320, db: -6 })
        return
      }
      for (const [name, pan] of Object.entries(BEDS)) beds[name] = M.play(name, { at: t, group: 'place', loop: true, rise: 1.6, from: M.r() * 8, pan }); for (const [name, [a, b]] of Object.entries(FAR)) next[name] = t + 1.5 + M.r() * (a + b) / 2 },
    // plan everything that begins before `until`
    run(until) { if (!on) return; if (rail) return wheels(until); for (const [name, [a, b, db, side]] of Object.entries(FAR)) while (next[name] < until) { if (name === 'bird' && next.bird < still) { next.bird = still + M.r() * 5; continue } const h = M.play(name, { at: next[name], group: 'place', db: db + (M.r() - .5) * 4, rate: .92 + M.r() * .16, pan: (M.r() * 2 - 1) * side }); if (name === 'bird') song = h; next[name] += a + (b - a) * M.r() } },
    // after a heavy blow the birds listen for a while before one of them dares again. That also ends the one that sings or is already planned
    hush(t, time = 6) { if (!wild || !on) return; still = Math.max(still, t + time); if (song && song.end > t) M.stop(song, t, .15); song = null; M.level(beds.forest, .25, t, .3); M.level(beds.forest, 1, still, 5) },
    // the steam hammer of the stage: steam lifts it, it hangs, it falls. In the Shrine it is a stone that the wheel lifts. The blow is heard in the picture in which the ram lands. centre: where the camera looks, in metres. mine: a scene uses it and has its own sound
    machines(stage, t, centre = 0, mine = false) {
      if (market || rail) return
      const y = stage?.props?.hammer?.height; if (!(y >= 0)) return; next.hammer = Infinity          // from now on the one in the picture is the one that is heard
      const x = stage.layout?.hammer?.at?.[0] ?? 3, side = Math.max(-1, Math.min(1, (x - centre * .5) / 5)) * .75; ram.top = Math.max(ram.top, y)
      if (y < .02 && ram.y >= .02 && ram.top > .3) { if (!mine) M.play('hammer', { at: t, group: 'place', db: -8.5 + (ram.top - .85) * 14, rate: (wild ? .78 : .97) + M.r() * .06, pan: side, low: wild ? 1100 : 0 }); Object.assign(ram, { top: 0, up: false, at: t }) }
      else if (!ram.up && y > .03 && t - ram.at > .7) { ram.up = true; if (!mine && !wild) M.play('steam', { at: t, group: 'place', db: -9, rate: 1.1 + M.r() * .1, pan: side }) }
      ram.y = y
    },
    // the finisher that stops the rain in the air
    rain(v, t, time = .5) { M.level(beds.rain || beds.falls, v, t, time) },
    level(name, v, t, time) { M.level(beds[name], v, t, time) },
  }
}
