// A single continuous camera move for the five passes of Thousand Cuts.
// Only Foundry has room on the far side. Decide once, before staging the pair.
import { clamp, smooth } from '../math.js'
import { orbit } from './shots.js'

export function canCircle({ stage, director }, reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
  return !reduce && (stage?.place ?? 'foundry') === 'foundry' && director.calm >= .5 && director.cam.aspect >= 1.55
}

export function passes(x, seconds, circle) {
  if (!circle) return orbit([x, 1.10, 0], -58 + seconds * 30, -6 + seconds * 2.2, 3.55 - seconds * .16, 38, 5 - seconds * 1.8)
  // The five contact holds stop the action. Let the lens keep moving through
  // them in real time, lifting over the rail to look down on the last pass.
  const t = clamp(seconds / 2.7)
  const turn = -118 + 324 * (.78 * t + .22 * smooth(0, 1, t))
  const high = smooth(.42, .84, t)
  return orbit([x, 1.04 + high * .05, 0], turn, -4 + 37 * high,
    3.8 - .28 * Math.sin(Math.PI * t), 40 + 3 * high, 2 - 4 * t)
}
