import type { CameraShot } from './shots.ts'
import type { CinemaWorld } from './scene.ts'
import { clamp, smooth } from '../math.ts'
import { orbit } from './shots.ts'

export function canCircle(
  {
    stage,
    director,
  }: {
    stage: Pick<CinemaWorld['stage'], 'place'>
    director: Pick<CinemaWorld['director'], 'calm'> & { cam: Pick<CinemaWorld['director']['cam'], 'aspect'> }
  },
  reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,
): boolean {
  return !reduce && (stage?.place ?? 'foundry') === 'foundry' && director.calm >= 0.5 && director.cam.aspect >= 1.55
}

export function passes(x: number, seconds: number, circle: boolean): CameraShot {
  if (!circle)
    return orbit([x, 1.1, 0], -58 + seconds * 30, -6 + seconds * 2.2, 3.55 - seconds * 0.16, 38, 5 - seconds * 1.8)
  const t = clamp(seconds / 2.7)
  const turn = -118 + 324 * (0.78 * t + 0.22 * smooth(0, 1, t))
  const high = smooth(0.42, 0.84, t)
  return orbit(
    [x, 1.04 + high * 0.05, 0],
    turn,
    -4 + 37 * high,
    3.8 - 0.28 * Math.sin(Math.PI * t),
    40 + 3 * high,
    2 - 4 * t,
  )
}
