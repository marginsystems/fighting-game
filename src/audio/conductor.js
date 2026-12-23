// Brings the parts of the sound together. Everything takes the time it happens at, so a live fight and a rendered film sound the same.
import { createFight } from './fight.js'
import { createPlace } from './place.js'

// pace, seconds it holds, seconds to come back: as in src/game/game.js
const SLOW = { ko: [.12, .9, 1.1], counter: [.35, .12, .25], super: [.4, .5, .3], finish: [.3, .8, .8] }

export function createStageSound(M) {
  const fight = createFight(M), place = createPlace(M); let steered = false, pace = 1
  const S = {
    fight, place, M,
    start(t) { place.start(t) },
    music() {}, say() {},
    slow(k, t) { steered = true; if (Math.abs(k - pace) < .015 && k !== 1) return; if (k === pace) return; pace = k; M.pace(k, t, k < 1 ? .06 : .12) },
    hear(name, e, t) {
      fight.on[name]?.(e, t)
      if (name === 'slow' && SLOW[e.why] && !(steered && e.why !== 'super')) { const [k, hold, back] = SLOW[e.why]; M.pace(k, t, .07); M.pace(1, t + hold, back) }
      if (name === 'super') for (const [g, db] of [['place', -14], ['crowd', -10], ['music', -9], ['body', -8]]) M.duck(g, db, t, .55, .5)
    },
    update(m, t, stage) { place.run(t + .4); if (m) fight.steps(m, t, stage) },
  }
  return S
}
