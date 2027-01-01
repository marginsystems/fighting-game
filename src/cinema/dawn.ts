import type { FlashSpec, FlashFrame } from './scene.ts'
import { cam, go, out } from './shots.ts'
import { add, mix3, smooth } from '../math.ts'

export const flashMage = (s: FlashFrame): FlashSpec => ({
  len: 33,
  melt: 8,
  grade: { sat: 0.9, con: 1.07, vig: 0.4 },
  each(t: number, h) {
    h.primed = 0.62 * smooth(4, 30, t)
  },
  look: (u: number) => {
    const h = s.p('head', [0.04, 0.07, 0]),
      hands = mix3(s.p('handL'), s.p('handR'), 0.5),
      at = mix3(h, hands, 0.3)
    return go(
      cam([h[0] + 0.86, h[1] - 0.34, 0.98], add(at, [0, 0.01, 0]), 34, -5, h),
      cam([h[0] + 0.66, h[1] - 0.2, 0.78], add(at, [0, 0.03, 0]), 30, -2, h),
      out(u),
    )
  },
})
