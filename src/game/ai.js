// A simple opponent: walks in, swings, sometimes blocks. The same seed gives the same choices.
import { IN } from '../sim/match.js'
import { chance } from '../math.js'
export function createAI(seed = 5) {
  const r = chance(seed); let now = 0, left = 0
  return { read(me, foe) {
    if (--left > 0) return now
    const fwd = me.face > 0 ? IN.R : IN.L, back = me.face > 0 ? IN.L : IN.R, gap = Math.abs(foe.x - me.x), p = r(); left = 6 + Math.floor(r() * 14)
    if (foe.state === 'attack' && gap < 1.7 && p < .5) return (now = back | (r() < .3 ? IN.D : 0))
    if (gap > 1.5) return (now = p < .12 ? IN.S : p < .2 ? IN.U | fwd : fwd)
    now = p < .22 ? IN.A : p < .42 ? IN.B : p < .56 ? IN.C : p < .66 ? IN.D | IN.B : p < .74 ? IN.D | IN.C : p < .82 ? fwd | IN.S : p < .88 ? IN.T : back; left = Math.min(left, 9); return now
  } }
}
