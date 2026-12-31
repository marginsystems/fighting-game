// The short stop at the start of Dawn Mage's super: the lens goes to her face, and the storm gathers between her hands under it.
import { cam, go, out } from './shots.js'
import { add, mix3, smooth } from '../math.js'

// the pose is the clip `flash` of her own rig (ranger/jumps.js). charge: how far the storm has come when the cast begins, it grows on from there (src/view/world.js)
export const flashMage = (s) => ({
  len: 33, melt: 8, grade: { sat: .9, con: 1.07, vig: .4 },
  each(t, h) { h.primed = .62 * smooth(4, 30, t) },
  look: (u) => {
    const h = s.p('head', [.04, .07, 0]), hands = mix3(s.p('handL'), s.p('handR'), .5), at = mix3(h, hands, .30)
    return go(cam([h[0] + .86, h[1] - .34, .98], add(at, [0, .01, 0]), 34, -5, h), cam([h[0] + .66, h[1] - .20, .78], add(at, [0, .03, 0]), 30, -2, h), out(u))
  },
})
